"use client";

// Halaman laporan bersama untuk keempat peran.
// Perbedaannya hanya cakupan data dan tombol cetak/export:
// Bendahara semua bidang + cetak + export Excel, Waka bidangnya +
// cetak + export, Staf/Guru miliknya + cetak + export, Kepala Sekolah
// semua bidang + cetak + export.

import { useEffect, useMemo, useState } from "react";
import AppShell from "./AppShell";
import KopSekolah from "./KopSekolah";
import { LinkCetakPengajuan } from "./CetakPengajuan";
import { Ikon } from "./icons";
import {
  BadgeStatus, BarisKosong, JudulKartu, Kartu, KartuRingkasan,
  PilihFilter, Tabel, kelasTombolKedua, kelasTombolUtama,
} from "./ui";
import { BENDAHARA, DAFTAR_BIDANG, DAFTAR_STATUS, KEPALA_SEKOLAH, TAHUN_ANGGARAN, penggunaByNama, wakaBidang } from "@/lib/data";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { ambilPejabat, labelSumberPengajuan, type DaftarPejabat } from "@/lib/data-pengajuan";
import { catatCetakLaporan } from "@/lib/data-laporan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { ambilProfilLogin } from "@/lib/auth";
import type { Bidang, PengajuanRAB, Role } from "@/lib/types";

export default function LaporanPage({
  peran, judul, breadcrumb, keterangan, data, tampilkanBidang = true,
  kolomBidang = "Bidang", tampilkanCatatan = false, bolehCetak = true, bolehExport = false,
  sisaPagu,
}: {
  peran: Role; judul: string; breadcrumb: string; keterangan: string;
  data: PengajuanRAB[]; tampilkanBidang?: boolean; kolomBidang?: string;
  tampilkanCatatan?: boolean; bolehCetak?: boolean; bolehExport?: boolean; sisaPagu: number;
}) {
  const [periode, setPeriode] = useState("Semua Periode");
  const [tahunAnggaran, setTahunAnggaran] = useState("Semua Tahun Anggaran");
  const [bidang, setBidang] = useState("Semua Bidang");
  const [status, setStatus] = useState("Semua Status");
  const [tanggalCetak, setTanggalCetak] = useState("");
  // Data pengajuan asli dari database (RLS membatasi cakupannya per
  // peran); prop data hanya cadangan contoh bila database belum terbaca.
  const { daftar: dataDb, sumber: sumberPengajuan } = usePengajuan(data);
  const [pejabat, setPejabat] = useState<DaftarPejabat | null>(null);
  const [bidangProfil, setBidangProfil] = useState<string | undefined>(undefined);
  useEffect(() => {
    setTanggalCetak(formatTanggal(new Date().toISOString().slice(0, 10)));
    ambilPejabat().then(setPejabat);
    const profil = ambilProfilLogin();
    if (profil?.bidang) setBidangProfil(profil.bidang);
  }, []);

  // Pilihan tahun anggaran dan periode diturunkan dari data nyata,
  // bukan daftar terkunci, supaya filter tidak menyesatkan.
  const daftarTahun = useMemo(
    () => [...new Set(dataDb.map((r) => r.tahunAnggaran).filter(Boolean))].sort().reverse(),
    [dataDb],
  );
  const daftarPeriode = useMemo(() => {
    const bulan = [...new Set(dataDb.map((r) => r.tanggalPengajuan.slice(0, 7)).filter((b) => /^\d{4}-\d{2}$/.test(b)))].sort().reverse();
    return bulan.map((b) => ({
      nilai: b,
      label: new Date(`${b}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" }),
    }));
  }, [dataDb]);

  const hasil = useMemo(
    () =>
      dataDb.filter(
        (r) =>
          (bidang === "Semua Bidang" || r.bidang === bidang) &&
          (status === "Semua Status" || r.status === status) &&
          (tahunAnggaran === "Semua Tahun Anggaran" || r.tahunAnggaran === tahunAnggaran) &&
          (periode === "Semua Periode" || r.tanggalPengajuan.startsWith(periode)),
      ),
    [dataDb, bidang, status, periode, tahunAnggaran],
  );
  const labelPeriode = periode === "Semua Periode"
    ? periode
    : daftarPeriode.find((p) => p.nilai === periode)?.label ?? periode;
  const tahunTampil = tahunAnggaran === "Semua Tahun Anggaran"
    ? (daftarTahun[0] ?? TAHUN_ANGGARAN)
    : tahunAnggaran;

  const totalTerverifikasi = hasil
    .filter((r) => r.status === "Terverifikasi")
    .reduce((s, r) => s + r.totalBiaya, 0);

  const exportExcel = async () => {
    // Excel rekap + rincian item mengikuti filter yang sedang tampil.
    // Library Excel dimuat saat tombol diklik saja.
    const { unduhExcelLaporan } = await import("@/lib/export-excel");
    const bidangEfektif =
      bidang !== "Semua Bidang" ? bidang : peran === "Waka" ? (bidangProfil ?? dataDb[0]?.bidang) : undefined;
    const cakupan =
      peran === "Waka" ? `Waka_${(bidangEfektif ?? "Bidang").replaceAll(" ", "_")}`
      : peran === "Staf/Guru" ? "Staf_Guru"
      : bidangEfektif ? `Bidang_${bidangEfektif.replaceAll(" ", "_")}`
      : "Semua_Bidang";
    const akhiranStatus = status === "Semua Status" ? "" : `_${status}`;
    await unduhExcelLaporan(
      hasil,
      `Laporan_RAB_${cakupan}_${tahunTampil.replace("/", "-")}${akhiranStatus}.xlsx`,
    );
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
  const wakaCetak = bidangCetak ? wakaBidang(bidangCetak as Bidang) : undefined;
  const pengajuCetak = penggunaByNama(dataDb[0]?.pengaju ?? "");
  const tandaTanganCetak =
    peran === "Waka"
      ? [
          { peran: "Mengetahui,", jabatan: `WAKA ${bidangCetak ?? ""}`, nama: (bidangCetak ? pejabat?.wakaBidang[bidangCetak as Bidang]?.nama : undefined) ?? wakaCetak?.nama ?? (bidangCetak ? `Waka ${bidangCetak}` : "-"), nbm: (bidangCetak ? pejabat?.wakaBidang[bidangCetak as Bidang]?.nbm : undefined) ?? wakaCetak?.nbm ?? "-" },
          { peran: `Pekanbaru, ${tanggalCetak}`, jabatan: "Bendahara", nama: pejabat?.bendahara?.nama ?? BENDAHARA.nama, nbm: pejabat?.bendahara?.nbm ?? BENDAHARA.nbm },
        ]
      : peran === "Staf/Guru"
        ? [
            { peran: "Mengajukan,", jabatan: "Pengaju", nama: dataDb[0]?.pengaju ?? "-", nbm: dataDb[0]?.nbmPengaju ?? pengajuCetak?.nbm ?? "-" },
            { peran: `Pekanbaru, ${tanggalCetak}`, jabatan: "Bendahara", nama: pejabat?.bendahara?.nama ?? BENDAHARA.nama, nbm: pejabat?.bendahara?.nbm ?? BENDAHARA.nbm },
          ]
        : [
            { peran: "Mengetahui,", jabatan: "Kepala Sekolah", nama: pejabat?.kepalaSekolah?.nama ?? KEPALA_SEKOLAH.nama, nbm: pejabat?.kepalaSekolah?.nbm ?? KEPALA_SEKOLAH.nbm },
            { peran: `Pekanbaru, ${tanggalCetak}`, jabatan: "Bendahara", nama: pejabat?.bendahara?.nama ?? BENDAHARA.nama, nbm: pejabat?.bendahara?.nbm ?? BENDAHARA.nbm },
          ];
  const metaCetak: [string, string][] = [
    ["Periode", labelPeriode],
    ["Jumlah Pengajuan", `${hasil.length} pengajuan`],
    ["Status", status],
    ["Total Biaya Terverifikasi", formatRupiah(totalTerverifikasi)],
    ["Bidang / Waka Tujuan", bidangCetak ?? "Semua Bidang"],
    ["Total Sisa Pagu", formatRupiah(sisaPagu)],
  ];

  const cetakRekap = () => {
    // Catat riwayat cetak rekap di latar, lalu cetak seperti biasa.
    void catatCetakLaporan({
      idRAB: null,
      jenisLaporan: "Laporan Rekapitulasi Pengajuan RAB",
      periode: `${labelPeriode} — ${cakupan} — Tahun Anggaran ${tahunTampil}`,
    });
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
                  Total Biaya Seluruh Pengajuan
                </td>
                <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">
                  {formatRupiah(totalKeseluruhan)}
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

      <Kartu className="print:border-0 print:p-0 print:shadow-none">
        <JudulKartu judul="Daftar Laporan Pengajuan RAB"
          keterangan={`Tahun Anggaran ${tahunTampil} — SMK Muhammadiyah 3 Terpadu Pekanbaru`}
          kanan={
            bolehCetak || bolehExport ? (
              <div className="no-print flex gap-2">
                {bolehExport ? (
                  <button type="button" onClick={exportExcel} className={kelasTombolKedua}>
                    <Ikon nama="download" className="h-[18px] w-[18px]" /> Export Excel
                  </button>
                ) : null}
                {bolehCetak ? (
                  <button type="button" onClick={cetakRekap} className={kelasTombolUtama}>
                    <Ikon nama="printer" className="h-[18px] w-[18px]" /> Cetak PDF
                  </button>
                ) : null}
              </div>
            ) : (
              <span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">Hanya Melihat</span>
            )
          } />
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
        <p className="mt-3 text-[13px] text-[#5F7166]">Menampilkan {hasil.length} pengajuan.</p>
      </Kartu>
      </div>
    </AppShell>
  );
}
