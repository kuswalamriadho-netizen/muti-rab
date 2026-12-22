"use client";

// Halaman Rincian Anggaran bersama Bendahara, Waka, Kepala Sekolah
// (revisi sekolah 22 Desember 2026, desain disetujui Riadho):
// kartu ringkasan bisa diklik membuka Ringkasan Total Semua dengan
// filter Bidang/Waka, Semester, Jenis Anggaran (Semua Anggaran,
// Anggaran Masuk, Terpakai, Sisa/Tidak Terpakai, Pengajuan),
// Kegiatan, Tahun Anggaran, dan Reset Filter. Bendahara dan Kepala
// Sekolah melihat semua bidang; Waka bidangnya terkunci. Data asli
// database; bila belum terbaca aksi cetak/export dinonaktifkan.

import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import KopSekolah from "@/components/KopSekolah";
import { LinkCetakPengajuan } from "@/components/CetakPengajuan";
import { Ikon } from "@/components/icons";
import {
  BadgeStatus, BadgeStatusPagu, BarisKosong, CariFilter, JudulKartu,
  Kartu, KartuRingkasan, PesanError, PesanSukses, PilihFilter,
  ProgressPagu, Tabel, kelasTombolKedua, kelasTombolUtama,
} from "@/components/ui";
import {
  DAFTAR_BIDANG, DAFTAR_STATUS, DAFTAR_TAHUN_ANGGARAN, TAHUN_ANGGARAN,
} from "@/lib/data";
import {
  ambilPaguAnggaranTahun, ambilSemuaKegiatanHasil, labelSumberPagu,
  type HasilPagu,
} from "@/lib/data-pagu";
import { labelSumberPengajuan } from "@/lib/data-pengajuan";
import { ambilNotifikasiSayaHasil } from "@/lib/data-notifikasi";
import { catatCetakLaporan } from "@/lib/data-laporan";
import {
  DAFTAR_JENIS_ANGGARAN, filterKegiatanRincian, filterPengajuanRincian,
  jenisDariParam, ringkasKegiatan, type JenisAnggaran,
} from "@/lib/rincian-anggaran";
import { usePengajuan } from "@/lib/use-pengajuan";
import { formatRupiah, formatTanggal, formatTanggalSingkat } from "@/lib/format";
import type { Bidang, KegiatanAlokasiPagu, Role } from "@/lib/types";

const persenSatuDesimal = (nilai: number) =>
  `${nilai.toFixed(1).replace(".", ",")}%`;

export default function RincianAnggaran({
  peran, bidangTerkunci, tampilDaftarPengajuan = false,
  tampilBannerNotifikasi = false, keterangan,
}: {
  peran: Role;
  /** Terisi untuk Waka: filter bidang terkunci ke bidangnya sendiri. */
  bidangTerkunci?: Bidang | null;
  /** Kepala Sekolah: daftar pengajuan RAB Lihat/Cetak tetap tampil. */
  tampilDaftarPengajuan?: boolean;
  tampilBannerNotifikasi?: boolean;
  keterangan: string;
}) {
  const paramJenis = useSearchParams().get("jenis");
  const [jenis, setJenis] = useState<JenisAnggaran>(() => jenisDariParam(paramJenis));
  const [filterBidang, setFilterBidang] = useState(
    bidangTerkunci ?? "Semua Bidang");
  const [filterSemester, setFilterSemester] = useState("Semua Semester");
  const [filterKegiatan, setFilterKegiatan] = useState("Semua Kegiatan");
  const [tahun, setTahun] = useState(TAHUN_ANGGARAN);
  const [hasilPagu, setHasilPagu] = useState<HasilPagu>(
    { daftar: [], sumber: "memuat" });
  const [kegiatan, setKegiatan] = useState<KegiatanAlokasiPagu[]>([]);
  const [errorKegiatan, setErrorKegiatan] = useState<string | null>(null);
  const [belumDibaca, setBelumDibaca] = useState(0);
  const [sibuk, setSibuk] = useState(false);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);
  const [terbuka, setTerbuka] = useState<ReadonlySet<number>>(new Set());
  const [cari, setCari] = useState("");
  const [statusDaftar, setStatusDaftar] = useState("Semua Status");
  const [tanggalCetak, setTanggalCetak] = useState("");
  const nomorPagu = useRef(0);

  // Kartu dashboard membuka halaman ini dengan ?jenis=...; bila
  // pengguna mengklik kartu dashboard lain, jenis mengikuti.
  useEffect(() => { setJenis(jenisDariParam(paramJenis)); }, [paramJenis]);
  useEffect(() => {
    if (bidangTerkunci) setFilterBidang(bidangTerkunci);
  }, [bidangTerkunci]);
  useEffect(() => {
    setTanggalCetak(formatTanggal(new Date().toISOString()));
    if (tampilBannerNotifikasi)
      ambilNotifikasiSayaHasil(peran, 1, 0)
        .then((h) => setBelumDibaca(h.totalBelumDibaca));
  }, [peran, tampilBannerNotifikasi]);
  useEffect(() => {
    const nomor = ++nomorPagu.current;
    setHasilPagu({ daftar: [], sumber: "memuat" });
    ambilPaguAnggaranTahun(tahun).then((h) => {
      if (nomorPagu.current === nomor) setHasilPagu(h);
    });
  }, [tahun]);
  useEffect(() => {
    let aktif = true;
    if (hasilPagu.sumber !== "supabase") {
      setKegiatan([]); setErrorKegiatan(null); return;
    }
    ambilSemuaKegiatanHasil(hasilPagu.daftar).then((hasil) => {
      if (!aktif) return;
      setKegiatan(hasil.kegiatan); setErrorKegiatan(hasil.error);
    });
    return () => { aktif = false; };
  }, [hasilPagu]);

  const { daftar: daftarPengajuan, sumber: sumberPengajuan } =
    usePengajuan(undefined, tahun);

  const filter = {
    bidang: bidangTerkunci ?? filterBidang,
    semester: filterSemester, kegiatan: filterKegiatan,
  };
  const kegiatanDisetujui = useMemo(
    () => kegiatan.filter((k) => k.statusPagu === "Disetujui"
      && (!bidangTerkunci || k.bidang === bidangTerkunci)),
    [kegiatan, bidangTerkunci]);
  const hasil = useMemo(
    () => filterKegiatanRincian(kegiatan, filter, bidangTerkunci),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kegiatan, filter.bidang, filter.semester, filter.kegiatan, bidangTerkunci]);
  const pengajuanHasil = useMemo(
    () => filterPengajuanRincian(daftarPengajuan, hasil, filter, bidangTerkunci),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [daftarPengajuan, hasil, filter.bidang, filter.semester, filter.kegiatan, bidangTerkunci]);
  const terverifikasiHasil = pengajuanHasil.filter(
    (r) => r.status === "Terverifikasi");
  const ringkasan = ringkasKegiatan(hasil);
  const totalPengajuan = pengajuanHasil.length;

  const siapAksi = hasilPagu.sumber === "supabase"
    && sumberPengajuan === "supabase" && !errorKegiatan && !sibuk;
  const labelFilter = `${filter.bidang} — ${filterSemester} — ${jenis} — ${
    filterKegiatan === "Semua Kegiatan" ? "Semua Kegiatan"
      : hasil[0]?.namaKegiatan ?? "Kegiatan terpilih"} — ${tahun}`;
  const catatDulu = async (jenisLaporan: string) => {
    if (!siapAksi) {
      setPesanError("Data database belum terbaca; aksi dinonaktifkan.");
      return false;
    }
    setSibuk(true); setPesanError(null);
    const tercatat = await catatCetakLaporan({
      idRAB: null, jenisLaporan, periode: labelFilter,
    });
    if (!tercatat) {
      setSibuk(false);
      setPesanError("Riwayat laporan gagal dicatat, aksi dibatalkan. Periksa SQL 20.");
      return false;
    }
    return true;
  };
  const cetakPDF = async () => {
    if (!(await catatDulu("Rekap Rincian Anggaran per Kegiatan"))) return;
    setSibuk(false); window.print();
  };
  const exportExcel = async () => {
    if (!(await catatDulu("Export Excel Rincian Anggaran per Kegiatan"))) return;
    try {
      const { unduhExcelRekapKegiatan } = await import("@/lib/export-excel");
      await unduhExcelRekapKegiatan(hasil, terverifikasiHasil,
        `Rincian_Anggaran_${filter.bidang.replaceAll(" ", "_")}_${tahun.replace("/", "-")}.xlsx`);
    } catch { setPesanError("Export Excel gagal dibuat."); }
    finally { setSibuk(false); }
  };
  const resetFilter = () => {
    setFilterBidang(bidangTerkunci ?? "Semua Bidang");
    setFilterSemester("Semua Semester");
    setJenis("Semua Anggaran");
    setFilterKegiatan("Semua Kegiatan");
    setTahun(TAHUN_ANGGARAN);
    setCari(""); setStatusDaftar("Semua Status");
  };
  const pilihJenis = (j: JenisAnggaran) => {
    setJenis(j);
    document.getElementById("ringkasan-total-semua")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const alihkanTerbuka = (kunci: number) =>
    setTerbuka((sebelumnya) => {
      const berikutnya = new Set(sebelumnya);
      if (berikutnya.has(kunci)) berikutnya.delete(kunci);
      else berikutnya.add(kunci);
      return berikutnya;
    });

  const daftarHasil = pengajuanHasil.filter((r) =>
    (statusDaftar === "Semua Status" || r.status === statusDaftar)
    && r.judulKegiatan.toLowerCase().includes(cari.toLowerCase()));
  // Panel kanan: jenis Pengajuan menampilkan semua pengajuan hasil
  // filter, jenis lain menampilkan RAB pembentuk terpakai.
  const panelPengajuan = jenis === "Pengajuan"
    ? pengajuanHasil : terverifikasiHasil;
  const totalPanel = panelPengajuan.reduce((s, r) => s + r.totalBiaya, 0);
  const judulRingkasan = bidangTerkunci
    ? `Ringkasan Total Bidang ${bidangTerkunci}` : "Ringkasan Total Semua";
  const judulTotal = bidangTerkunci
    ? `TOTAL BIDANG ${bidangTerkunci.toUpperCase()}` : "TOTAL SEMUA";

  return (
    <AppShell peran={peran} judul="Rincian Anggaran"
      breadcrumb={bidangTerkunci
        ? `Beranda / Rincian Anggaran • Bidang ${bidangTerkunci}`
        : "Beranda / Rincian Anggaran • Monitoring semua bidang"}>
      <section className="lembar-laporan hidden bg-white text-black print:block">
        <KopSekolah />
        <div className="mt-7 text-center">
          <h2 className="text-[19px] font-extrabold uppercase tracking-wide">
            Rekap Rincian Anggaran per Kegiatan
          </h2>
          <p className="mt-1.5 text-[13.5px] font-bold text-[#333]">{labelFilter}</p>
          <p className="text-[13px]">Dicetak {tanggalCetak} oleh {peran}</p>
        </div>
        <table className="tabel-data mt-6 w-full border-collapse text-[12.5px] text-black">
          <thead><tr className="bg-white text-left">
            {["No", "Bidang / Waka", "Kegiatan", "Semester", "Anggaran Masuk", "Terpakai", "Sisa"].map((h) => (
              <th key={h} className="border border-black px-2.5 py-2.5 font-bold uppercase tracking-wide">{h}</th>
            ))}
          </tr></thead>
          <tbody>
            {hasil.map((k, i) => (
              <tr key={k.idKegiatan ?? i} className="bg-white">
                <td className="border border-black px-2.5 py-2.5 text-center">{i + 1}</td>
                <td className="border border-black px-2.5 py-2.5">{k.bidang}</td>
                <td className="border border-black px-2.5 py-2.5">{k.namaKegiatan}</td>
                <td className="border border-black px-2.5 py-2.5">{k.semester}</td>
                <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">{formatRupiah(k.anggaranKegiatan)}</td>
                <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">{formatRupiah(k.totalTerpakaiKegiatan)}</td>
                <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">{formatRupiah(k.sisaAnggaranKegiatan)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr className="bg-white font-extrabold uppercase">
            <td colSpan={4} className="border border-black px-2.5 py-2.5 text-right">{judulTotal}</td>
            <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">{formatRupiah(ringkasan.masuk)}</td>
            <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">{formatRupiah(ringkasan.terpakai)}</td>
            <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">{formatRupiah(ringkasan.sisa)}</td>
          </tr></tfoot>
        </table>
      </section>

      <div className="no-print space-y-6">
        <div className="-mt-2 flex flex-wrap items-start justify-between gap-3">
          <p className="max-w-3xl text-sm text-[#5F7166]">
            {keterangan} {labelSumberPagu(hasilPagu.sumber)}.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => void exportExcel()}
              disabled={!siapAksi} className={kelasTombolKedua}>
              <Ikon nama="download" className="h-[18px] w-[18px]" /> Export Excel
            </button>
            <button type="button" onClick={() => void cetakPDF()}
              disabled={!siapAksi} className={kelasTombolUtama}>
              <Ikon nama="printer" className="h-[18px] w-[18px]" /> Cetak PDF
            </button>
          </div>
        </div>
        {tampilBannerNotifikasi && belumDibaca > 0 ? (
          <Link href="/bendahara/notifikasi"
            className="block rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] px-5 py-3.5 text-sm font-bold text-[#92400E] hover:bg-[#FEF3C7]">
            {belumDibaca} notifikasi belum dibaca — Lihat Notifikasi →
          </Link>
        ) : null}
        {errorKegiatan ? <PesanError pesan={errorKegiatan} /> : null}
        {pesanError ? <PesanError pesan={pesanError} /> : null}
        {pesan ? <PesanSukses pesan={pesan} /> : null}

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <KartuRingkasan label="Total Anggaran Masuk" nilai={formatRupiah(ringkasan.masuk)}
            ikon="wallet" indeksWarna={0} aktif={jenis === "Anggaran Masuk"}
            onClick={() => pilihJenis("Anggaran Masuk")} />
          <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(ringkasan.terpakai)}
            ikon="chart" indeksWarna={1} aktif={jenis === "Terpakai"}
            onClick={() => pilihJenis("Terpakai")} />
          <KartuRingkasan label="Sisa Anggaran" nilai={formatRupiah(ringkasan.sisa)}
            ikon="calculator" indeksWarna={2} aktif={jenis === "Sisa / Tidak Terpakai"}
            onClick={() => pilihJenis("Sisa / Tidak Terpakai")} />
          <KartuRingkasan label="Total Pengajuan" nilai={String(totalPengajuan)}
            ikon="file" indeksWarna={3} aktif={jenis === "Pengajuan"}
            onClick={() => pilihJenis("Pengajuan")} />
        </div>

        <div id="ringkasan-total-semua" className="scroll-mt-24">
          <Kartu>
            <JudulKartu judul={judulRingkasan}
              keterangan="Total dan rincian berubah mengikuti filter yang dipilih. Klik baris kegiatan untuk membuka rincian kebutuhannya."
              kanan={<span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">{bidangTerkunci ? `Bidang ${bidangTerkunci}` : "Semua Bidang"}</span>} />
            <div className="rounded-2xl border border-[#DCE8DF] bg-[#F7FBF8] p-4">
              <p className="mb-3 text-sm font-extrabold text-[#0F2E24]">Filter Rincian</p>
              <div className="flex flex-wrap items-end gap-4">
                <PilihFilter label="Bidang / Waka" nilai={filter.bidang}
                  nonaktif={Boolean(bidangTerkunci)}
                  onChange={(v) => { setFilterBidang(v); setFilterKegiatan("Semua Kegiatan"); }}
                  opsi={bidangTerkunci ? [bidangTerkunci] : ["Semua Bidang", ...DAFTAR_BIDANG]} />
                <PilihFilter label="Semester" nilai={filterSemester}
                  onChange={setFilterSemester}
                  opsi={["Semua Semester", "Ganjil", "Genap"]} />
                <PilihFilter label="Jenis Anggaran" nilai={jenis}
                  onChange={(v) => setJenis(v as JenisAnggaran)}
                  opsi={DAFTAR_JENIS_ANGGARAN} />
                <label className="block min-w-[200px] flex-1">
                  <span className="mb-1.5 block text-[13px] font-semibold text-[#14201A]">Kegiatan</span>
                  <select value={filterKegiatan}
                    onChange={(e) => setFilterKegiatan(e.target.value)}
                    className="h-[46px] w-full rounded-xl border border-[#DCE8DF] bg-[#EEF5F0] px-4 text-sm outline-none transition focus:border-[#0B6B4F] focus:ring-2 focus:ring-[#0B6B4F]/25">
                    <option value="Semua Kegiatan">Semua Kegiatan</option>
                    {kegiatanDisetujui
                      .filter((k) => filter.bidang === "Semua Bidang" || k.bidang === filter.bidang)
                      .map((k) => (
                        <option key={k.idKegiatan} value={String(k.idKegiatan)}>
                          {k.namaKegiatan} — {k.bidang} — {k.semester}
                        </option>
                      ))}
                  </select>
                </label>
                <PilihFilter label="Tahun Anggaran" nilai={tahun}
                  onChange={setTahun} opsi={DAFTAR_TAHUN_ANGGARAN} />
                <button type="button" onClick={resetFilter}
                  className="h-[46px] rounded-xl border border-[#DC2626] bg-white px-5 text-sm font-bold text-[#DC2626] transition hover:bg-[#FEF2F2]">
                  Reset Filter
                </button>
              </div>
              <p className="mt-3 text-[13px] font-bold text-[#0B6B4F]">
                Filter aktif: {labelFilter}
                {bidangTerkunci ? " • bidang terkunci" : ""}
              </p>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: "Anggaran Masuk", nilai: formatRupiah(ringkasan.masuk), warna: "#1E9E6A", sorot: jenis === "Semua Anggaran" || jenis === "Anggaran Masuk" },
                { label: `Sudah Terpakai • ${persenSatuDesimal(ringkasan.persenTerpakai)}`, nilai: formatRupiah(ringkasan.terpakai), warna: "#2563EB", sorot: jenis === "Semua Anggaran" || jenis === "Terpakai" },
                { label: `Sisa Anggaran • ${persenSatuDesimal(ringkasan.persenSisa)}`, nilai: formatRupiah(ringkasan.sisa), warna: "#F59E0B", sorot: jenis === "Semua Anggaran" || jenis === "Sisa / Tidak Terpakai" },
                { label: "Pengajuan Terverifikasi", nilai: `${terverifikasiHasil.length} pengajuan`, warna: "#7C3AED", sorot: jenis === "Semua Anggaran" || jenis === "Pengajuan" },
              ].map((k) => (
                <div key={k.label}
                  className={`rounded-2xl border bg-[#F7FBF8] px-4 py-3.5 ${k.sorot ? "border-[#0B6B4F]" : "border-[#DCE8DF] opacity-70"}`}>
                  <p className="flex items-center gap-2 text-[13px] font-bold text-[#5F7166]">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: k.warna }} />
                    {k.label}
                  </p>
                  <p className="mt-1 whitespace-nowrap text-lg font-extrabold tabular-nums text-[#06392B]">{k.nilai}</p>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <div className="mb-1.5 flex flex-wrap justify-between gap-2 text-[13px] font-bold text-[#0F2E24]">
                <span>Pemakaian anggaran hasil filter</span>
                <span className="text-[#0B6B4F]">
                  {persenSatuDesimal(ringkasan.persenTerpakai)} terpakai • {persenSatuDesimal(ringkasan.persenSisa)} sisa
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-[#DDF0E6]">
                <div className="h-full rounded-full bg-[#2563EB] transition-all"
                  style={{ width: `${Math.min(ringkasan.persenTerpakai, 100)}%` }} />
              </div>
            </div>

            <div className="mt-6 grid items-start gap-5 xl:grid-cols-[1.6fr_1fr]">
              <div>
                <h3 className="text-base font-extrabold text-[#0F2E24]">Rincian per Kegiatan</h3>
                <p className="mb-3 text-[13px] text-[#5F7166]">
                  {bidangTerkunci ? `Kegiatan bidang ${bidangTerkunci}` : "Kegiatan semua bidang"} Tahun Anggaran {tahun} — {labelSumberPengajuan(sumberPengajuan)}
                </p>
                <Tabel kolom={["Kegiatan", "Masuk", "Terpakai", "Sisa", "%"]}>
                  {hasil.length === 0 ? (
                    <BarisKosong kolom={5}
                      pesan="Belum ada kegiatan pagu disetujui yang cocok dengan filter." />
                  ) : null}
                  {hasil.map((k, i) => {
                    const kunci = k.idKegiatan ?? i;
                    const iniTerbuka = terbuka.has(kunci);
                    const persen = k.anggaranKegiatan > 0
                      ? (k.totalTerpakaiKegiatan / k.anggaranKegiatan) * 100 : 0;
                    return (
                      <Fragment key={kunci}>
                        <tr onClick={() => alihkanTerbuka(kunci)}
                          className="cursor-pointer hover:bg-[#F2F8F4]"
                          aria-expanded={iniTerbuka}>
                          <td className="font-semibold text-[#0F2E24]">
                            <span className="mr-2 inline-block text-[#0B6B4F]">
                              {iniTerbuka ? "▾" : "▸"}
                            </span>
                            {k.namaKegiatan} • {k.semester}
                            {!bidangTerkunci ? (
                              <span className="block pl-6 text-xs font-semibold text-[#5F7166]">
                                {k.bidang} {k.statusPagu ? <>• <BadgeStatusPagu status={k.statusPagu} /></> : null}
                              </span>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(k.anggaranKegiatan)}</td>
                          <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(k.totalTerpakaiKegiatan)}</td>
                          <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(k.sisaAnggaranKegiatan)}</td>
                          <td className="whitespace-nowrap text-right tabular-nums">{persenSatuDesimal(persen)}</td>
                        </tr>
                        {iniTerbuka ? (
                          <tr>
                            <td colSpan={5} className="bg-[#F7FBF8]">
                              {k.rincian.length === 0 ? (
                                <p className="text-sm text-[#5F7166]">Belum ada rincian kebutuhan kegiatan ini.</p>
                              ) : (
                                <ul className="space-y-1.5 text-sm">
                                  {k.rincian.map((r, j) => (
                                    <li key={r.idDetailAlokasi ?? j}
                                      className="flex flex-wrap justify-between gap-2">
                                      <span className="font-semibold text-[#0F2E24]">{r.kebutuhan}</span>
                                      <span className="tabular-nums">{formatRupiah(r.jumlahAnggaran)}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              <div className="mt-2 max-w-xs"><ProgressPagu persen={Math.round(persen)} /></div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                  {hasil.length > 0 ? (
                    <tr className="bg-[#06392B] font-extrabold text-white hover:bg-[#06392B]">
                      <td>{judulTotal}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(ringkasan.masuk)}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(ringkasan.terpakai)}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(ringkasan.sisa)}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{persenSatuDesimal(ringkasan.persenTerpakai)}</td>
                    </tr>
                  ) : null}
                </Tabel>
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#0F2E24]">
                  {jenis === "Pengajuan" ? "Pengajuan Hasil Filter" : "RAB Pembentuk Terpakai"}
                </h3>
                <p className="mb-3 text-[13px] text-[#5F7166]">Mengikuti filter yang sama</p>
                <div className="overflow-hidden rounded-xl border border-[#DCE8DF]">
                  {panelPengajuan.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-[#5F7166]">
                      {jenis === "Pengajuan"
                        ? "Belum ada pengajuan yang cocok dengan filter."
                        : "Belum ada RAB terverifikasi yang memakai anggaran hasil filter."}
                    </p>
                  ) : panelPengajuan.map((r) => (
                    <div key={r.idRAB}
                      className="flex items-start justify-between gap-3 border-b border-[#EAF4EE] px-4 py-3 last:border-b-0">
                      <div className="min-w-0">
                        <p className="font-bold text-[#0F2E24]">{r.judulKegiatan}</p>
                        <p className="text-xs font-semibold text-[#0B6B4F]">
                          {r.status} • {r.bidang}
                          {r.kegiatanSumber ? ` • sumber ${r.kegiatanSumber}` : ""}
                        </p>
                        <p className="text-xs text-[#5F7166]">
                          {r.kodeRAB} • {r.pengaju} • {formatTanggalSingkat(r.tanggalPengajuan)}
                        </p>
                      </div>
                      <p className="whitespace-nowrap font-extrabold tabular-nums text-[#06392B]">
                        {formatRupiah(r.totalBiaya)}
                      </p>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-3 bg-[#EFF6FF] px-4 py-3">
                    <span className="text-sm font-bold text-[#5F7166]">
                      {jenis === "Pengajuan" ? "Total Pengajuan hasil filter" : "Total Terpakai hasil filter"}
                    </span>
                    <span className="whitespace-nowrap font-extrabold tabular-nums text-[#06392B]">
                      {formatRupiah(totalPanel)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </Kartu>
        </div>

        {tampilDaftarPengajuan ? (
          <Kartu>
            <JudulKartu judul="Daftar Pengajuan RAB"
              keterangan={`Seluruh pengajuan RAB lintas bidang pada Tahun Anggaran ${tahun}; Kepala Sekolah dapat melihat dan mencetak laporan — ${labelSumberPengajuan(sumberPengajuan)}`}
              kanan={<span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">Semua Bidang</span>} />
            <div className="mb-5 flex flex-wrap items-end gap-4">
              <CariFilter label="Cari Judul Kegiatan" nilai={cari} onChange={setCari}
                placeholder="Cari judul kegiatan" />
              <PilihFilter label="Status" nilai={statusDaftar}
                onChange={setStatusDaftar} opsi={["Semua Status", ...DAFTAR_STATUS]} />
            </div>
            <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Bidang", "Pengaju", "Tanggal", "Total Biaya", "Status", "Aksi"]}>
              {daftarHasil.length === 0 ? <BarisKosong kolom={8} /> : null}
              {daftarHasil.map((r) => (
                <tr key={r.idRAB}>
                  <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
                  <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
                  <td>{r.bidang}</td>
                  <td>{r.pengaju}</td>
                  <td className="whitespace-nowrap">{formatTanggalSingkat(r.tanggalPengajuan)}</td>
                  <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
                  <td><BadgeStatus status={r.status} /></td>
                  <td>
                    <button type="button"
                      onClick={() => setPesan(`Detail ${r.kodeRAB} — ${r.judulKegiatan}, bidang ${r.bidang}, total ${formatRupiah(r.totalBiaya)}, status ${r.status}${r.kegiatanSumber ? `, kegiatan sumber ${r.kegiatanSumber}` : ""}.`)}
                      className="rounded-lg bg-[#E6F4EC] px-3 py-1.5 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
                      Lihat
                    </button>{" "}
                    <LinkCetakPengajuan idRAB={r.idRAB} dari="kepala-sekolah-anggaran" />
                  </td>
                </tr>
              ))}
            </Tabel>
          </Kartu>
        ) : null}
      </div>
    </AppShell>
  );
}
