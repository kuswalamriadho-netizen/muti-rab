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
  Tabel, kelasTombolKedua, kelasTombolUtama,
} from "@/components/ui";
import {
  DAFTAR_BIDANG, DAFTAR_STATUS, DAFTAR_TAHUN_ANGGARAN, TAHUN_ANGGARAN,
} from "@/lib/data";
import {
  ambilPaguAnggaranTahun, ambilPembukuanKegiatan,
  ambilSemuaKegiatanHasil, labelSumberPagu, type HasilPagu,
} from "@/lib/data-pagu";
import { labelSumberPengajuan } from "@/lib/data-pengajuan";
import { ambilNotifikasiSayaHasil } from "@/lib/data-notifikasi";
import { catatCetakLaporan } from "@/lib/data-laporan";
import {
  DAFTAR_JENIS_ANGGARAN, filterKegiatanRincian, filterPengajuanRincian,
  jenisDariParam, rincianKebutuhanKegiatan, ringkasKegiatan,
  totalRincianKebutuhan, type JenisAnggaran,
  type RincianKebutuhanAnggaran,
} from "@/lib/rincian-anggaran";
import { usePengajuan } from "@/lib/use-pengajuan";
import { formatRupiah, formatTanggal, formatTanggalSingkat } from "@/lib/format";
import type {
  Bidang, KegiatanAlokasiPagu, PembukuanKegiatan, Role,
} from "@/lib/types";

const persenSatuDesimal = (nilai: number) =>
  `${nilai.toFixed(1).replace(".", ",")}%`;
// Kolom alokasi pada tabel per kebutuhan: uang bertambah hijau
// bertanda +, uang berkurang merah bertanda -, nol tampil —.
const formatMasuk = (nilai: number) =>
  nilai > 0 ? `+${formatRupiah(nilai).replace("Rp ", "")}` : "—";
const formatKeluar = (nilai: number) =>
  nilai > 0 ? `−${formatRupiah(nilai).replace("Rp ", "")}` : "—";
// Terpakai tampil merah bertanda minus seperti Pengalihan Keluar
// (keputusan Riadho 22 Desember 2026); nol tampil —. Nilai data
// dan Excel tetap angka positif.
const formatTerpakai = formatKeluar;
const formatAngka = (nilai: number) =>
  formatRupiah(nilai).replace("Rp ", "");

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
  const [pembukuanPerKegiatan, setPembukuanPerKegiatan] =
    useState<Map<number, PembukuanKegiatan[]>>(new Map());
  const [errorPembukuan, setErrorPembukuan] = useState<string | null>(null);
  const [pembukuanTerbuka, setPembukuanTerbuka] =
    useState<ReadonlySet<string>>(new Set());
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

  // Pembukuan tambahan/pengalihan semua bidang hasil baca, untuk
  // kolom Tambahan/Alokasi Masuk dan Pengalihan Keluar per
  // kebutuhan. Waka hanya bidangnya sendiri (terkunci di filter).
  useEffect(() => {
    let aktif = true;
    const disetujui = kegiatan.filter(
      (k) => k.statusPagu === "Disetujui" && k.bidang && k.idKegiatan);
    if (disetujui.length === 0) {
      setPembukuanPerKegiatan(new Map()); setErrorPembukuan(null); return;
    }
    const perBidang = new Map<Bidang, KegiatanAlokasiPagu[]>();
    for (const k of disetujui) {
      const daftar = perBidang.get(k.bidang as Bidang) ?? [];
      daftar.push(k); perBidang.set(k.bidang as Bidang, daftar);
    }
    Promise.all([...perBidang.entries()].map(
      ([bidang, daftar]) => ambilPembukuanKegiatan(bidang, daftar)))
      .then((hasilSemua) => {
        if (!aktif) return;
        const gabung = new Map<number, PembukuanKegiatan[]>();
        for (const peta of hasilSemua)
          for (const [id, daftar] of peta) gabung.set(id, daftar);
        setPembukuanPerKegiatan(gabung); setErrorPembukuan(null);
      })
      .catch(() => {
        if (!aktif) return;
        setPembukuanPerKegiatan(new Map());
        setErrorPembukuan(
          "Pembukuan tambahan/pengalihan belum bisa dibaca dari " +
          "database; kolom alokasi per kebutuhan belum lengkap dan " +
          "cetak/export dinonaktifkan.");
      });
    return () => { aktif = false; };
  }, [kegiatan]);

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

  // Rincian per kebutuhan tiap kegiatan hasil filter, lengkap
  // kolom alokasi dan pembukuannya (logika di lib/rincian-anggaran).
  const rincianPerKegiatan = useMemo(() => {
    const peta = new Map<number, RincianKebutuhanAnggaran[]>();
    for (const k of hasil) {
      if (k.idKegiatan == null) continue;
      peta.set(k.idKegiatan, rincianKebutuhanKegiatan(
        k, pembukuanPerKegiatan.get(k.idKegiatan) ?? [],
        terverifikasiHasil));
    }
    return peta;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasil, pembukuanPerKegiatan, daftarPengajuan]);
  const totalSemuaKebutuhan = totalRincianKebutuhan(
    hasil.flatMap((k) => rincianPerKegiatan.get(k.idKegiatan ?? -1) ?? []));

  const siapAksi = hasilPagu.sumber === "supabase"
    && sumberPengajuan === "supabase" && !errorKegiatan
    && !errorPembukuan && !sibuk;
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
    if (!(await catatDulu("Rekap Rincian Anggaran per Kebutuhan"))) return;
    setSibuk(false); window.print();
  };
  const exportExcel = async () => {
    if (!(await catatDulu("Export Excel Rincian Anggaran per Kebutuhan"))) return;
    try {
      const { unduhExcelRekapKegiatan } = await import("@/lib/export-excel");
      await unduhExcelRekapKegiatan(hasil, terverifikasiHasil,
        rincianPerKegiatan,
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
  const alihkanPembukuan = (kunci: string) =>
    setPembukuanTerbuka((sebelumnya) => {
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
  // Kartu Pengajuan Terverifikasi membuka Monitoring RAB (menu
  // Laporan Bendahara/Waka/Kepala Sekolah diganti nama 22 Desember
  // 2026) langsung terfilter status Terverifikasi; cakupannya
  // mengikuti peran (Waka bidangnya, Bendahara/Kepala semua bidang).
  const hrefMonitoringRAB =
    peran === "Waka" ? "/waka/laporan?status=Terverifikasi"
    : peran === "Kepala Sekolah" ? "/kepala-sekolah/laporan?status=Terverifikasi"
    : "/bendahara/laporan?status=Terverifikasi";
  const lihatRincianAnggaran = () => {
    setJenis("Semua Anggaran");
    document.getElementById("monitoring-per-kebutuhan")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <AppShell peran={peran} judul="Rincian Anggaran"
      breadcrumb={bidangTerkunci
        ? `Beranda / Rincian Anggaran • Bidang ${bidangTerkunci}`
        : "Beranda / Rincian Anggaran • Monitoring semua bidang"}>
      <section className="lembar-laporan hidden bg-white text-black print:block">
        <KopSekolah />
        <div className="mt-7 text-center">
          <h2 className="text-[19px] font-extrabold uppercase tracking-wide">
            Rekap Rincian Anggaran per Kebutuhan
          </h2>
          <p className="mt-1.5 text-[13.5px] font-bold text-[#333]">{labelFilter}</p>
          <p className="text-[13px]">Dicetak {tanggalCetak} oleh {peran}</p>
          <p className="mt-1 text-[12px]">
            Anggaran Sekarang = Anggaran Awal + Tambahan/Alokasi Masuk
            − Pengalihan Keluar; Sisa = Anggaran Sekarang − Terpakai.
          </p>
        </div>
        <table className="tabel-data mt-6 w-full border-collapse text-[11px] text-black">
          <thead><tr className="bg-white text-left">
            {["Bidang / Waka", "Kegiatan", "Kebutuhan", "Anggaran Awal", "Tambahan / Alokasi Masuk", "Pengalihan Keluar", "Anggaran Sekarang", "Terpakai", "Sisa", "% Terpakai"].map((h) => (
              <th key={h} className="border border-black px-2 py-2 font-bold uppercase">{h}</th>
            ))}
          </tr></thead>
          <tbody>
            {hasil.map((k) => {
              const daftar = rincianPerKegiatan.get(k.idKegiatan ?? -1) ?? [];
              const total = totalRincianKebutuhan(daftar);
              return (
                <Fragment key={k.idKegiatan ?? k.namaKegiatan}>
                  {daftar.map((r) => (
                    <tr key={`${k.idKegiatan}-${r.kebutuhan}`} className="bg-white">
                      <td className="border border-black px-2 py-2">{k.bidang}</td>
                      <td className="border border-black px-2 py-2">{k.namaKegiatan} • {k.semester}</td>
                      <td className="border border-black px-2 py-2">{r.kebutuhan}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(r.anggaranAwal)}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatMasuk(r.tambahanMasuk)}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatKeluar(r.pengalihanKeluar)}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(r.anggaranSekarang)}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatTerpakai(r.terpakai)}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(r.sisa)}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{persenSatuDesimal(r.persenTerpakai)}</td>
                    </tr>
                  ))}
                  <tr className="bg-white font-extrabold">
                    <td colSpan={3} className="border border-black px-2 py-2 text-right uppercase">
                      Total {k.namaKegiatan}
                    </td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(total.anggaranAwal)}</td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatMasuk(total.tambahanMasuk)}</td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatKeluar(total.pengalihanKeluar)}</td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(total.anggaranSekarang)}</td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatTerpakai(total.terpakai)}</td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(total.sisa)}</td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{persenSatuDesimal(total.persenTerpakai)}</td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
          <tfoot><tr className="bg-white font-extrabold uppercase">
            <td colSpan={3} className="border border-black px-2 py-2 text-right">{judulTotal}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(totalSemuaKebutuhan.anggaranAwal)}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatMasuk(totalSemuaKebutuhan.tambahanMasuk)}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatKeluar(totalSemuaKebutuhan.pengalihanKeluar)}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(totalSemuaKebutuhan.anggaranSekarang)}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatTerpakai(totalSemuaKebutuhan.terpakai)}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(totalSemuaKebutuhan.sisa)}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{persenSatuDesimal(totalSemuaKebutuhan.persenTerpakai)}</td>
          </tr></tfoot>
        </table>
        <p className="mt-3 text-[11.5px]">
          Catatan metode: RAB terverifikasi terikat ke kegiatan sumber,
          bukan langsung ke rincian kebutuhan. Terpakai per kebutuhan
          dihitung dari kelompok item RAB yang cocok dengan nama
          kebutuhan; item yang tidak cocok dialokasikan proporsional
          terhadap sisa anggaran kebutuhan. Total terpakai kebutuhan
          sama persis dengan total terpakai kegiatannya.
        </p>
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
        {errorPembukuan ? <PesanError pesan={errorPembukuan} /> : null}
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
              keterangan="Total dan rincian berubah mengikuti filter yang dipilih. Tabel per kebutuhan menampilkan anggaran awal, tambahan/alokasi masuk, pengalihan keluar, anggaran sekarang, terpakai, dan sisa."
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

            {/* Tiga kartu anggaran satu tombol Lihat Rincian
                Anggaran; Pengajuan Terverifikasi tombol terpisah
                Buka Monitoring RAB (desain disetujui Riadho
                22 Desember 2026). Kartu tidak diklik satu-satu. */}
            <div className="mt-5 grid items-stretch gap-4 xl:grid-cols-4">
              <div className="rounded-2xl border-2 border-[#0B6B4F] bg-[#F7FBF8] p-4 xl:col-span-3">
                <div className="grid gap-4 sm:grid-cols-3">
                  {[
                    { label: "Anggaran Masuk", nilai: formatRupiah(ringkasan.masuk), warna: "#1E9E6A" },
                    { label: `Sudah Terpakai • ${persenSatuDesimal(ringkasan.persenTerpakai)}`, nilai: formatRupiah(ringkasan.terpakai), warna: "#2563EB" },
                    { label: `Sisa Anggaran • ${persenSatuDesimal(ringkasan.persenSisa)}`, nilai: formatRupiah(ringkasan.sisa), warna: "#F59E0B" },
                  ].map((k) => (
                    <div key={k.label}
                      className="rounded-2xl border border-[#DCE8DF] bg-white px-4 py-3.5">
                      <p className="flex items-center gap-2 text-[13px] font-bold text-[#5F7166]">
                        <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: k.warna }} />
                        {k.label}
                      </p>
                      <p className="mt-1 whitespace-nowrap text-lg font-extrabold tabular-nums text-[#06392B]">{k.nilai}</p>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={lihatRincianAnggaran}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B6B4F] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#084C39] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6B4F]/40">
                  Lihat Rincian Anggaran ›
                </button>
              </div>
              <div className="flex flex-col rounded-2xl border-2 border-[#7C3AED] bg-white px-4 py-3.5">
                <p className="flex items-center gap-2 text-[13px] font-bold text-[#5F7166]">
                  <span className="h-3 w-3 shrink-0 rounded-full bg-[#7C3AED]" />
                  Pengajuan Terverifikasi
                </p>
                <p className="mt-1 whitespace-nowrap text-lg font-extrabold tabular-nums text-[#06392B]">
                  {terverifikasiHasil.length} pengajuan
                </p>
                <Link href={hrefMonitoringRAB}
                  className="mt-4 flex w-full xl:mt-auto items-center justify-center gap-2 rounded-xl bg-[#7C3AED] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#6D28D9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]/40">
                  Buka Monitoring RAB ›
                </Link>
              </div>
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

            <div id="monitoring-per-kebutuhan" className="mt-6 scroll-mt-24">
              <h3 className="text-base font-extrabold text-[#0F2E24]">
                Monitoring Perubahan Anggaran per Kebutuhan
              </h3>
              <p className="mb-3 text-[13px] text-[#5F7166]">
                {bidangTerkunci ? `Kegiatan bidang ${bidangTerkunci}` : "Kegiatan semua bidang"} Tahun Anggaran {tahun} — {labelSumberPengajuan(sumberPengajuan)}.
                Kolom alokasi langsung terlihat di tabel utama: uang
                bertambah, berkurang, terpakai, dan sisanya.
              </p>
              <p className="mb-3 rounded-xl bg-[#DDF0E6] px-4 py-2.5 text-[13px] font-bold text-[#0B6B4F]">
                Rumus: Anggaran Sekarang = Anggaran Awal +
                Tambahan/Alokasi Masuk − Pengalihan Keluar
              </p>
              <div className="overflow-x-auto rounded-xl border border-[#DCE8DF]">
                <table className="tabel-data w-full min-w-[1080px] border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#EAF4EE] text-left text-[#06392B]">
                      {["Kebutuhan", "Anggaran Awal", "Tambahan / Alokasi Masuk", "Pengalihan Keluar", "Anggaran Sekarang", "Terpakai", "Sisa", "% Terpakai", "Aksi"].map((h) => (
                        <th key={h} className="border-b border-[#CFE8D9] px-4 py-3 text-[13px] font-bold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="[&>tr]:border-b [&>tr]:border-[#EAF4EE] [&_td]:px-4 [&_td]:py-3 [&_td]:align-middle">
                    {hasil.length === 0 ? (
                      <BarisKosong kolom={9}
                        pesan="Belum ada kegiatan pagu disetujui yang cocok dengan filter." />
                    ) : null}
                    {hasil.map((k) => {
                      const daftar = rincianPerKegiatan.get(k.idKegiatan ?? -1) ?? [];
                      const total = totalRincianKebutuhan(daftar);
                      return (
                        <Fragment key={k.idKegiatan ?? k.namaKegiatan}>
                          <tr className="bg-[#0B6B4F] font-extrabold text-white hover:bg-[#0B6B4F]">
                            <td colSpan={9}>
                              {k.namaKegiatan} • Semester {k.semester}
                              {!bidangTerkunci && k.bidang ? ` • ${k.bidang}` : ""}
                              {k.statusPagu ? (
                                <span className="ml-2 align-middle">
                                  <BadgeStatusPagu status={k.statusPagu} />
                                </span>
                              ) : null}
                            </td>
                          </tr>
                          {daftar.map((r) => {
                            const kunci = `${k.idKegiatan}-${r.kebutuhan}`;
                            const iniTerbuka = pembukuanTerbuka.has(kunci);
                            return (
                              <Fragment key={kunci}>
                                <tr className="hover:bg-[#F2F8F4]">
                                  <td className="font-semibold text-[#0F2E24]">{r.kebutuhan}</td>
                                  <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(r.anggaranAwal)}</td>
                                  <td className="whitespace-nowrap text-right font-bold tabular-nums text-[#0B6B4F]">{formatMasuk(r.tambahanMasuk)}</td>
                                  <td className="whitespace-nowrap text-right font-bold tabular-nums text-[#B91C1C]">{formatKeluar(r.pengalihanKeluar)}</td>
                                  <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatAngka(r.anggaranSekarang)}</td>
                                  <td className="whitespace-nowrap text-right font-bold tabular-nums text-[#B91C1C]">{formatTerpakai(r.terpakai)}</td>
                                  <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatAngka(r.sisa)}</td>
                                  <td className="whitespace-nowrap text-right tabular-nums">{persenSatuDesimal(r.persenTerpakai)}</td>
                                  <td>
                                    <button type="button"
                                      onClick={() => alihkanPembukuan(kunci)}
                                      aria-expanded={iniTerbuka}
                                      className="whitespace-nowrap rounded-lg bg-[#E6F4EC] px-3 py-1.5 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
                                      {iniTerbuka ? "Tutup" : "Rincian"}
                                    </button>
                                  </td>
                                </tr>
                                {iniTerbuka ? (
                                  <tr>
                                    <td colSpan={9} className="bg-[#F7FBF8]">
                                      <p className="mb-2 text-[13px] font-extrabold text-[#0F2E24]">
                                        Rincian {r.kebutuhan} — {k.namaKegiatan}
                                      </p>
                                      {r.pembukuan.length === 0 ? (
                                        <p className="text-sm text-[#5F7166]">
                                          Belum ada tambahan atau pengalihan
                                          pada kebutuhan ini. Anggaran awal{" "}
                                          {formatRupiah(r.anggaranAwal)},
                                          anggaran sekarang{" "}
                                          {formatRupiah(r.anggaranSekarang)},
                                          terpakai {formatRupiah(r.terpakai)},
                                          sisa {formatRupiah(r.sisa)}.
                                        </p>
                                      ) : (
                                        <ul className="space-y-2 text-sm">
                                          <li className="flex flex-wrap justify-between gap-2">
                                            <span className="font-semibold text-[#0F2E24]">Anggaran awal</span>
                                            <span className="tabular-nums">{formatRupiah(r.anggaranAwal)}</span>
                                          </li>
                                          {r.pembukuan.map((p, j) => (
                                            <li key={`${p.idPembukuan}-${j}`}
                                              className="rounded-xl border border-[#DCE8DF] bg-white px-3.5 py-2.5">
                                              <span className="flex flex-wrap items-start justify-between gap-2">
                                                <span>
                                                  <span className="font-bold text-[#0F2E24]">{p.keterangan}</span>
                                                  <span className="block text-xs text-[#5F7166]">
                                                    {formatTanggalSingkat(p.tanggal)}
                                                    {p.alasan ? ` • Alasan: ${p.alasan}` : ""}
                                                  </span>
                                                </span>
                                                <span className={`whitespace-nowrap font-extrabold tabular-nums ${p.perubahan >= 0 ? "text-[#0B6B4F]" : "text-[#B91C1C]"}`}>
                                                  {p.perubahan >= 0
                                                    ? `+${formatAngka(p.perubahan)}`
                                                    : `−${formatAngka(-p.perubahan)}`}
                                                </span>
                                              </span>
                                              <span className="mt-1 block text-right text-xs font-semibold text-[#5F7166]">
                                                Saldo sesudah perubahan: {formatRupiah(p.saldo)}
                                              </span>
                                            </li>
                                          ))}
                                          <li className="flex flex-wrap justify-between gap-2 border-t border-[#DCE8DF] pt-2 font-bold text-[#0F2E24]">
                                            <span>Anggaran sekarang • Terpakai • Sisa</span>
                                            <span className="tabular-nums">
                                              {formatRupiah(r.anggaranSekarang)} •{" "}
                                              <span className="text-[#B91C1C]">−{formatRupiah(r.terpakai)}</span>
                                              {" "}• {formatRupiah(r.sisa)}
                                            </span>
                                          </li>
                                        </ul>
                                      )}
                                    </td>
                                  </tr>
                                ) : null}
                              </Fragment>
                            );
                          })}
                          <tr className="bg-[#F2F8F4] font-extrabold text-[#06392B]">
                            <td className="uppercase">Total {k.namaKegiatan}</td>
                            <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(total.anggaranAwal)}</td>
                            <td className="whitespace-nowrap text-right tabular-nums text-[#0B6B4F]">{formatMasuk(total.tambahanMasuk)}</td>
                            <td className="whitespace-nowrap text-right tabular-nums text-[#B91C1C]">{formatKeluar(total.pengalihanKeluar)}</td>
                            <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(total.anggaranSekarang)}</td>
                            <td className="whitespace-nowrap text-right tabular-nums text-[#B91C1C]">{formatTerpakai(total.terpakai)}</td>
                            <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(total.sisa)}</td>
                            <td className="whitespace-nowrap text-right tabular-nums">{persenSatuDesimal(total.persenTerpakai)}</td>
                            <td />
                          </tr>
                        </Fragment>
                      );
                    })}
                    {hasil.length > 0 ? (
                      <tr className="bg-[#06392B] font-extrabold text-white hover:bg-[#06392B]">
                        <td>{judulTotal}</td>
                        <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(totalSemuaKebutuhan.anggaranAwal)}</td>
                        <td className="whitespace-nowrap text-right tabular-nums">{formatMasuk(totalSemuaKebutuhan.tambahanMasuk)}</td>
                        <td className="whitespace-nowrap text-right tabular-nums">{formatKeluar(totalSemuaKebutuhan.pengalihanKeluar)}</td>
                        <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(totalSemuaKebutuhan.anggaranSekarang)}</td>
                        <td className="whitespace-nowrap text-right tabular-nums text-[#FCA5A5]">{formatTerpakai(totalSemuaKebutuhan.terpakai)}</td>
                        <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(totalSemuaKebutuhan.sisa)}</td>
                        <td className="whitespace-nowrap text-right tabular-nums">{persenSatuDesimal(totalSemuaKebutuhan.persenTerpakai)}</td>
                        <td />
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] px-4 py-3.5 text-[13px] text-[#92400E]">
                <p className="font-extrabold">Catatan rincian</p>
                <p className="mt-1">
                  RAB terverifikasi terikat ke kegiatan sumber, bukan
                  langsung ke rincian kebutuhan. Terpakai per kebutuhan
                  dihitung dari kelompok item RAB yang cocok dengan nama
                  kebutuhan; item yang kelompoknya tidak cocok ke
                  kebutuhan mana pun dialokasikan proporsional terhadap
                  sisa anggaran kebutuhan. Total terpakai semua kebutuhan
                  sama persis dengan total terpakai kegiatannya. Tombol
                  Rincian membuka tanggal, alasan, rincian asal/tujuan,
                  jumlah +/−, dan saldo sesudah tiap perubahan. Total
                  pagu bidang tetap saat pengalihan; tambahan yang
                  disetujui menambah total pagu.
                </p>
              </div>
            </div>

            <div className="mt-6 grid items-start gap-5 xl:grid-cols-2">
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
              keterangan={`Seluruh pengajuan RAB lintas bidang pada Tahun Anggaran ${tahun}; Kepala Sekolah dapat melihat dan mencetaknya di Monitoring RAB — ${labelSumberPengajuan(sumberPengajuan)}`}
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
