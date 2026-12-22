"use client";

// Halaman Monitoring RAB Bendahara/Waka/Kepala Sekolah (menu
// Laporan diganti nama 22 Desember 2026) dan Laporan Staf/Guru.
// Cakupan data: Waka bidangnya sendiri (terkunci), Bendahara dan
// Kepala Sekolah semua bidang, Staf/Guru miliknya. Cetak per RAB
// di tiap baris, Cetak Semua RAB dan Export Excel mengikuti filter.

import { useEffect, useMemo, useState } from "react";
import AppShell from "./AppShell";
import KopSekolah from "./KopSekolah";
import { LinkCetakPengajuan } from "./CetakPengajuan";
import { Ikon } from "./icons";
import {
  BadgeStatus, BarisKosong, CariFilter, JudulKartu, Kartu, KartuRingkasan,
  PilihFilter, Tabel, kelasTombolKedua, kelasTombolUtama,
} from "./ui";
import { DAFTAR_BIDANG, DAFTAR_STATUS, DAFTAR_TAHUN_ANGGARAN, TAHUN_ANGGARAN } from "@/lib/data";
import { formatRupiah, formatTanggal, kunciBulanWib } from "@/lib/format";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { PesanError } from "./ui";
import { ambilPejabat, labelSumberPengajuan, type DaftarPejabat } from "@/lib/data-pengajuan";
import { catatCetakLaporan } from "@/lib/data-laporan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { ambilProfilLogin } from "@/lib/auth";
import type { Bidang, Role } from "@/lib/types";

export default function LaporanPage({
  peran, judul, breadcrumb, keterangan, tampilkanBidang = true,
  kolomBidang = "Bidang", tampilkanCatatan = false, bolehCetak = true, bolehExport = false,
}: {
  peran: Role; judul: string; breadcrumb: string; keterangan: string;
  tampilkanBidang?: boolean; kolomBidang?: string;
  tampilkanCatatan?: boolean; bolehCetak?: boolean; bolehExport?: boolean;
}) {
  const [periode, setPeriode] = useState("Semua Periode");
  const [tahunAnggaran, setTahunAnggaran] = useState(TAHUN_ANGGARAN);
  const [bidang, setBidang] = useState("Semua Bidang");
  const [status, setStatus] = useState("Semua Status");
  const [cari, setCari] = useState("");
  // Monitoring RAB untuk Bendahara/Waka/Kepala Sekolah; menu guru
  // tetap Laporan dengan tampilan lama.
  const monitoring = peran !== "Staf/Guru";
  const [tanggalCetak, setTanggalCetak] = useState("");
  // Data pengajuan asli dari database (RLS membatasi cakupannya per
  // peran); prop data hanya cadangan contoh bila database belum terbaca.
  const { daftar: dataDb, sumber: sumberPengajuan } =
    usePengajuan([], tahunAnggaran);
  const { daftar: daftarPagu, sumber: sumberPagu } = usePaguAnggaran();
  const [sibuk, setSibuk] = useState(false);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [namaSaya, setNamaSaya] = useState("-");
  const [nbmSaya, setNbmSaya] = useState("-");
  const [pejabat, setPejabat] = useState<DaftarPejabat | null>(null);
  const [bidangProfil, setBidangProfil] = useState<string | undefined>(undefined);
  useEffect(() => {
    setTanggalCetak(formatTanggal(new Date().toISOString()));
    ambilPejabat().then(setPejabat);
    // Kartu Pengajuan Terverifikasi di Rincian Anggaran membuka
    // halaman ini dengan ?status=Terverifikasi.
    const statusParam = new URLSearchParams(window.location.search).get("status");
    if (statusParam && DAFTAR_STATUS.includes(statusParam as typeof DAFTAR_STATUS[number]))
      setStatus(statusParam);
    const profil = ambilProfilLogin();
    if (profil?.bidang) setBidangProfil(profil.bidang);
    if (profil) { setNamaSaya(profil.nama); setNbmSaya(profil.nbm ?? "-"); }
  }, []);

  // Pilihan tahun anggaran dan periode diturunkan dari data nyata,
  // bukan daftar terkunci, supaya filter tidak menyesatkan.
  const daftarTahun = useMemo(
    () => [...new Set([...DAFTAR_TAHUN_ANGGARAN,
      ...dataDb.map((r) => r.tahunAnggaran).filter(Boolean)])].sort().reverse(),
    [dataDb],
  );
  const daftarPeriode = useMemo(() => {
    const bulan = [...new Set(dataDb.map((r) => kunciBulanWib(r.tanggalPengajuan)).filter((b) => /^\d{4}-\d{2}$/.test(b)))].sort().reverse();
    return bulan.map((b) => ({
      nilai: b,
      label: new Date(`${b}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" }),
    }));
  }, [dataDb]);

  const hasil = useMemo(
    () =>
      dataDb.filter(
        (r) =>
          // Waka terkunci bidangnya sendiri walau filter bidang
          // tidak ditampilkan sebagai pilihan bebas.
          (peran !== "Waka" || !bidangProfil || r.bidang === bidangProfil) &&
          r.judulKegiatan.toLowerCase().includes(cari.trim().toLowerCase()) &&
          (bidang === "Semua Bidang" || r.bidang === bidang) &&
          (status === "Semua Status" || r.status === status) &&
          (tahunAnggaran === "Semua Tahun Anggaran" || r.tahunAnggaran === tahunAnggaran) &&
          (periode === "Semua Periode" || kunciBulanWib(r.tanggalPengajuan) === periode),
      ),
    [dataDb, bidang, status, periode, tahunAnggaran, cari, peran, bidangProfil],
  );
  const labelPeriode = periode === "Semua Periode"
    ? periode
    : daftarPeriode.find((p) => p.nilai === periode)?.label ?? periode;
  const tahunTampil = tahunAnggaran;

  const totalTerverifikasi = hasil
    .filter((r) => r.status === "Terverifikasi")
    .reduce((s, r) => s + r.totalBiaya, 0);

  const siapAksi = sumberPengajuan === "supabase" && sumberPagu === "supabase" && !sibuk;
  const catatDulu = async (jenis: string) => {
    if (!siapAksi) {
      setPesanError("Data database belum terbaca; cetak/export dinonaktifkan.");
      return false;
    }
    setSibuk(true); setPesanError(null);
    const tercatat = await catatCetakLaporan({
      idRAB: null, jenisLaporan: jenis,
      periode: `${labelPeriode} — ${cakupan} — Tahun Anggaran ${tahunTampil} — Status ${status}${cari.trim() ? ` — Cari ${cari.trim()}` : ""}`,
    });
    if (!tercatat) {
      setSibuk(false);
      setPesanError("Riwayat laporan gagal dicatat, aksi dibatalkan. Periksa SQL 20 lalu coba lagi.");
      return false;
    }
    return true;
  };
  const exportExcel = async () => {
    if (!(await catatDulu(monitoring ? "Export Excel Monitoring RAB" : "Export Excel Rekapitulasi Pengajuan RAB"))) return;
    try {
      const { unduhExcelLaporan } = await import("@/lib/export-excel");
      const bidangEfektif = bidangCetak;
      const cakupanFile =
        peran === "Waka" ? `Waka_${(bidangEfektif ?? "Bidang").replaceAll(" ", "_")}`
        : peran === "Staf/Guru" ? "Staf_Guru"
        : bidangEfektif ? `Bidang_${bidangEfektif.replaceAll(" ", "_")}`
        : "Semua_Bidang";
      const akhiranStatus = status === "Semua Status" ? "" : `_${status.replaceAll(" ", "_")}`;
      await unduhExcelLaporan(hasil,
        `${monitoring ? "Monitoring_RAB" : "Laporan_RAB"}_${cakupanFile}_${tahunTampil.replace("/", "-")}${akhiranStatus}.xlsx`);
    } catch {
      setPesanError("Export Excel gagal dibuat.");
    } finally { setSibuk(false); }
  };

  const dariLaporan =
    peran === "Bendahara" ? "bendahara-laporan"
    : peran === "Waka" ? "waka-laporan"
    : peran === "Staf/Guru" ? "staf-laporan"
    : "kepala-sekolah-laporan";

  const kolom = [
    "Kode RAB", "Judul Kegiatan",
    ...(tampilkanBidang ? [kolomBidang] : []),
    ...(peran === "Staf/Guru" ? [] : ["Pengaju"]),
    "Kegiatan Sumber", "Tanggal", "Total Biaya", "Status",
    ...(tampilkanCatatan ? ["Catatan Waka"] : []),
    ...(bolehCetak ? ["Aksi"] : []),
  ];

  const bidangCetak =
    bidang !== "Semua Bidang" ? bidang : peran === "Waka" ? (bidangProfil ?? dataDb[0]?.bidang) : undefined;
  const cakupan =
    peran === "Staf/Guru" ? "Pengajuan Saya"
    : bidangCetak ? `Bidang ${bidangCetak}`
    : "Semua Bidang";
  const totalKeseluruhan = hasil.reduce((s, r) => s + r.totalBiaya, 0);
  const jumlahTerverifikasi = hasil.filter((r) => r.status === "Terverifikasi").length;
    const tandaTanganCetak =
    peran === "Waka"
      ? [
          { peran: "Mengetahui,", jabatan: `WAKA ${bidangCetak ?? ""}`, nama: (bidangCetak ? pejabat?.wakaBidang[bidangCetak as Bidang]?.nama : undefined) ?? (bidangCetak ? `Waka ${bidangCetak}` : "-"), nbm: (bidangCetak ? pejabat?.wakaBidang[bidangCetak as Bidang]?.nbm : undefined) ?? "-" },
          { peran: `Pekanbaru, ${tanggalCetak}`, jabatan: "Bendahara", nama: pejabat?.bendahara?.nama ?? "-", nbm: pejabat?.bendahara?.nbm ?? "-" },
        ]
      : peran === "Staf/Guru"
        ? [
            { peran: "Mengajukan,", jabatan: "Pengaju", nama: namaSaya, nbm: nbmSaya },
            { peran: `Pekanbaru, ${tanggalCetak}`, jabatan: "Bendahara", nama: pejabat?.bendahara?.nama ?? "-", nbm: pejabat?.bendahara?.nbm ?? "-" },
          ]
        : [
            { peran: "Mengetahui,", jabatan: "Kepala Sekolah", nama: pejabat?.kepalaSekolah?.nama ?? "-", nbm: pejabat?.kepalaSekolah?.nbm ?? "-" },
            { peran: `Pekanbaru, ${tanggalCetak}`, jabatan: "Bendahara", nama: pejabat?.bendahara?.nama ?? "-", nbm: pejabat?.bendahara?.nbm ?? "-" },
          ];
  const sisaPagu = daftarPagu
    .filter((p) => p.statusPagu === "Disetujui"
      && (tahunAnggaran === "Semua Tahun Anggaran" || p.tahunAnggaran === tahunAnggaran)
      && (!bidangCetak || p.bidang === bidangCetak))
    .reduce((total, p) => total + p.sisaPagu, 0);
  const metaCetak: [string, string][] = [
    ["Periode", labelPeriode],
    ["Jumlah Pengajuan", `${hasil.length} pengajuan`],
    ["Status", status],
    ["Total Biaya Terverifikasi", formatRupiah(totalTerverifikasi)],
    ["Bidang / Waka Tujuan", bidangCetak ?? "Semua Bidang"],
    ["Total Sisa Pagu", formatRupiah(sisaPagu)],
  ];

  const cetakRekap = async () => {
    if (!(await catatDulu(monitoring ? "Monitoring RAB Rekapitulasi Pengajuan" : "Laporan Rekapitulasi Pengajuan RAB"))) return;
    setSibuk(false);
    window.print();
  };

  return (
    <AppShell peran={peran} judul={judul} breadcrumb={breadcrumb}>
      {bolehCetak ? (
        <section className="lembar-laporan hidden bg-white text-black print:block">
          <KopSekolah />
          <div className="mt-7 text-center">
            <h2 className="text-[19px] font-extrabold uppercase tracking-wide">
              Laporan Rekapitulasi Pengajuan RAB
            </h2>
            <p className="mt-1.5 text-[13.5px] font-bold text-[#333]">
              {cakupan} — Tahun Anggaran {tahunTampil}
            </p>
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-x-12 gap-y-2 text-[13.5px]">
            {metaCetak.map(([label, nilai]) => (
              <div key={label} className="flex gap-2">
                <dt className="w-44 shrink-0 font-bold">{label}</dt>
                <dd>: {nilai}</dd>
              </div>
            ))}
          </dl>
          <table className="tabel-data mt-6 w-full border-collapse text-[12.5px] text-black">
            <thead>
              <tr className="bg-white text-left">
                {["No", "Kode RAB", "Judul Kegiatan", "Pengaju", "Bidang / Waka Tujuan", "Kegiatan Sumber", "Tanggal", "Status", "Total Biaya"].map((h) => (
                  <th key={h} className={`border border-black px-2.5 py-2.5 font-bold uppercase tracking-wide ${h === "No" ? "text-center" : ""} ${h === "Total Biaya" ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {hasil.map((r, i) => (
                <tr key={r.idRAB} className="bg-white">
                  <td className="border border-black px-2.5 py-2.5 text-center">{i + 1}</td>
                  <td className="whitespace-nowrap border border-black px-2.5 py-2.5">{r.kodeRAB}</td>
                  <td className="border border-black px-2.5 py-2.5">{r.judulKegiatan}</td>
                  <td className="border border-black px-2.5 py-2.5">{r.pengaju}</td>
                  <td className="border border-black px-2.5 py-2.5">{r.bidang}</td>
                  <td className="border border-black px-2.5 py-2.5">{r.kegiatanSumber ? `${r.kegiatanSumber} (${r.semesterKegiatanSumber ?? "-"})` : "-"}</td>
                  <td className="whitespace-nowrap border border-black px-2.5 py-2.5">{formatTanggal(r.tanggalPengajuan)}</td>
                  <td className="border border-black px-2.5 py-2.5 font-extrabold uppercase tracking-wide">{r.status}</td>
                  <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">{formatRupiah(r.totalBiaya)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-white font-extrabold uppercase">
                <td colSpan={8} className="border border-black px-2.5 py-2.5 text-right">
                  Total Seluruh Status (bukan realisasi)
                </td>
                <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">
                  {formatRupiah(totalKeseluruhan)}
                </td>
              </tr>
              <tr className="bg-white font-extrabold uppercase">
                <td colSpan={8} className="border border-black px-2.5 py-2.5 text-right">
                  Total Biaya Terverifikasi
                </td>
                <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">
                  {formatRupiah(totalTerverifikasi)}
                </td>
              </tr>
            </tfoot>
          </table>
          <div className="mx-10 mt-10 grid grid-cols-2 gap-16 text-center text-[12.5px]">
            {tandaTanganCetak.map((t) => (
              <div key={t.jabatan}>
                <p>{t.peran}</p>
                <p>{t.jabatan}</p>
                <div className="h-[72px]" />
                <p className="font-bold underline">{t.nama}</p>
                <p className="mt-0.5">NBM. {t.nbm}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <div className="no-print space-y-6">
      <p className="-mt-2 text-sm text-[#5F7166]">{keterangan} — {labelSumberPengajuan(sumberPengajuan)}</p>
      {pesanError ? <PesanError pesan={pesanError} /> : null}

      {monitoring ? (
        <div className="no-print grid gap-5 sm:grid-cols-3">
          <KartuRingkasan label="Total Pengajuan Tampil" nilai={`${hasil.length} RAB`} ikon="file" indeksWarna={3} />
          <KartuRingkasan label="Total Nilai RAB" nilai={formatRupiah(totalKeseluruhan)} ikon="chart" indeksWarna={1} />
          <KartuRingkasan label="Terverifikasi" nilai={`${jumlahTerverifikasi} pengajuan`} ikon="check" indeksWarna={0} />
        </div>
      ) : (
        <>
          <Kartu className="no-print">
            <JudulKartu judul="Filter Laporan" keterangan="Saring laporan berdasarkan periode, tahun anggaran, bidang, dan status." />
            <div className="flex flex-wrap items-end gap-4">
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold text-[#0F2E24]">Periode</span>
                <select value={periode} onChange={(e) => setPeriode(e.target.value)}
                  className="h-[42px] rounded-xl border border-[#DCE8DF] bg-white px-3 text-sm outline-none focus:border-[#0B6B4F]">
                  <option value="Semua Periode">Semua Periode</option>
                  {daftarPeriode.map((p) => <option key={p.nilai} value={p.nilai}>{p.label}</option>)}
                </select>
              </label>
              <PilihFilter label="Tahun Anggaran" nilai={tahunAnggaran} onChange={setTahunAnggaran}
                opsi={["Semua Tahun Anggaran", ...daftarTahun]} />
              {tampilkanBidang ? (
                <PilihFilter label={kolomBidang} nilai={bidang} onChange={setBidang}
                  opsi={["Semua Bidang", ...DAFTAR_BIDANG]} />
              ) : null}
              <PilihFilter label="Status" nilai={status} onChange={setStatus}
                opsi={["Semua Status", ...DAFTAR_STATUS]} />
            </div>
          </Kartu>
          <div className="no-print grid gap-5 sm:grid-cols-3">
            <KartuRingkasan label="Jumlah Pengajuan" nilai={String(hasil.length)} ikon="file" indeksWarna={1} />
            <KartuRingkasan label="Total Biaya Terverifikasi" nilai={formatRupiah(totalTerverifikasi)} ikon="check" indeksWarna={0} />
            <KartuRingkasan label="Total Sisa Pagu" nilai={formatRupiah(sisaPagu)} ikon="wallet" indeksWarna={2} />
          </div>
        </>
      )}

      <Kartu className="print:border-0 print:p-0 print:shadow-none">
        <JudulKartu judul={monitoring ? "Daftar RAB yang Sudah Diajudan" : "Daftar Laporan Pengajuan RAB"}
          keterangan={monitoring
            ? peran === "Waka"
              ? `Waka hanya melihat RAB bidangnya sendiri (${bidangProfil ?? "bidang Anda"}). Cetak Semua RAB dan Export Excel mengikuti filter.`
              : "Semua bidang. Cetak Semua RAB dan Export Excel mengikuti filter."
            : `Tahun Anggaran ${tahunTampil} — SMK Muhammadiyah 3 Terpadu Pekanbaru`}
          kanan={
            bolehCetak || bolehExport ? (
              <div className="no-print flex flex-wrap gap-2">
                {bolehCetak ? (
                  <button type="button" onClick={() => void cetakRekap()} disabled={!siapAksi} className={kelasTombolUtama}>
                    <Ikon nama="printer" className="h-[18px] w-[18px]" /> {monitoring ? "Cetak Semua RAB" : "Cetak PDF"}
                  </button>
                ) : null}
                {bolehExport ? (
                  <button type="button" onClick={() => void exportExcel()} disabled={!siapAksi} className={kelasTombolKedua}>
                    <Ikon nama="download" className="h-[18px] w-[18px]" /> Export Excel
                  </button>
                ) : null}
              </div>
            ) : (
              <span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">Hanya Melihat</span>
            )
          } />
        {monitoring ? (
          <>
            <div className="no-print mb-4 flex flex-wrap items-end gap-4">
              <CariFilter label="Cari Judul Kegiatan" nilai={cari} onChange={setCari}
                placeholder="Cari RAB..." />
              <PilihFilter label="Status" nilai={status} onChange={setStatus}
                opsi={["Semua Status", ...DAFTAR_STATUS]} />
              {peran === "Waka" ? (
                <PilihFilter label="Bidang / Waka" nilai={bidangProfil ?? "Bidang Anda"}
                  onChange={() => undefined} nonaktif
                  opsi={[bidangProfil ?? "Bidang Anda"]} />
              ) : (
                <PilihFilter label="Bidang / Waka" nilai={bidang} onChange={setBidang}
                  opsi={["Semua Bidang", ...DAFTAR_BIDANG]} />
              )}
              <PilihFilter label="Tahun Anggaran" nilai={tahunAnggaran} onChange={setTahunAnggaran}
                opsi={["Semua Tahun Anggaran", ...daftarTahun]} />
            </div>
            <p className="no-print mb-4 rounded-xl bg-[#E6F4EC] px-4 py-2.5 text-[13px] font-bold text-[#0B6B4F]">
              Filter aktif: {cakupan} • {status} • {tahunTampil}
              {cari.trim() ? ` • Cari “${cari.trim()}”` : ""} → Cetak Semua
              mencetak {hasil.length} RAB yang tampil
            </p>
          </>
        ) : null}
        <Tabel kolom={kolom}>
          {hasil.length === 0 ? <BarisKosong kolom={kolom.length} /> : null}
          {hasil.map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              {tampilkanBidang ? <td>{r.bidang}</td> : null}
              {peran === "Staf/Guru" ? null : <td>{r.pengaju}</td>}
              <td>{r.kegiatanSumber ? `${r.kegiatanSumber} (${r.semesterKegiatanSumber ?? "-"})` : "-"}</td>
              <td className="whitespace-nowrap">{formatTanggal(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
              <td><BadgeStatus status={r.status} /></td>
              {tampilkanCatatan ? <td className="min-w-[180px] text-[13px] text-[#5F7166]">{r.catatanWaka}</td> : null}
              {bolehCetak ? (
                <td className="no-print whitespace-nowrap">
                  <LinkCetakPengajuan idRAB={r.idRAB} dari={dariLaporan} />
                </td>
              ) : null}
            </tr>
          ))}
        </Tabel>
        {monitoring ? (
          <>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#06392B] px-5 py-4 text-white">
              <span>
                <span className="block text-sm font-extrabold uppercase">
                  Total {hasil.length} RAB hasil filter
                </span>
                <span className="block text-xs text-white/75">
                  Cetak Semua RAB = satu PDF rekap semua baris yang tampil
                </span>
              </span>
              <span className="whitespace-nowrap text-lg font-extrabold tabular-nums">
                {formatRupiah(totalKeseluruhan)}
              </span>
            </div>
            <p className="mt-3 text-[13px] text-[#5F7166]">
              Tombol Cetak di tiap baris = PDF satu RAB saja, lengkap
              dengan rincian itemnya. Export Excel mengikuti filter yang
              sama (Rekap Pengajuan + Rincian Item).
            </p>
          </>
        ) : (
          <p className="mt-3 text-[13px] text-[#5F7166]">Menampilkan {hasil.length} pengajuan.</p>
        )}
      </Kartu>
      </div>
    </AppShell>
  );
}
