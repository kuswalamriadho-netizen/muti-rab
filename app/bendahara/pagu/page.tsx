"use client";

// Rincian Anggaran Terpakai Bendahara: monitoring rincian uang
// terpakai setiap Waka/bidang dan kegiatan, rekap, rincian RAB
// terverifikasi pembentuk terpakai, cetak PDF/Excel. Bendahara
// tidak menetapkan pagu dan tidak memverifikasi apa pun.

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import KopSekolah from "@/components/KopSekolah";
import { Ikon } from "@/components/icons";
import {
  BadgeStatus, BadgeStatusPagu, JudulKartu, Kartu, KartuRingkasan,
  PesanError, PilihFilter, ProgressPagu, Tabel, kelasTombolKedua, kelasTombolUtama,
} from "@/components/ui";
import { DAFTAR_BIDANG, TAHUN_ANGGARAN } from "@/lib/data";
import { ambilSemuaKegiatanHasil, labelSumberPagu } from "@/lib/data-pagu";
import { ambilNotifikasiSayaHasil } from "@/lib/data-notifikasi";
import { catatCetakLaporan } from "@/lib/data-laporan";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { usePengajuan } from "@/lib/use-pengajuan";
import { formatRupiah, formatTanggal } from "@/lib/format";
import type { KegiatanAlokasiPagu } from "@/lib/types";

export default function RincianTerpakaiBendahara() {
  const { daftar, sumber } = usePaguAnggaran();
  const { daftar: daftarPengajuan, sumber: sumberPengajuan } = usePengajuan();
  const [kegiatan, setKegiatan] = useState<KegiatanAlokasiPagu[]>([]);
  const [belumDibaca, setBelumDibaca] = useState(0);
  const [errorKegiatan, setErrorKegiatan] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [filterBidang, setFilterBidang] = useState("Semua Bidang");
  const [filterSemester, setFilterSemester] = useState("Semua Semester");
  const [filterKegiatan, setFilterKegiatan] = useState("Semua Kegiatan");
  const [idRincian, setIdRincian] = useState<number | null>(null);
  const [tanggalCetak, setTanggalCetak] = useState("");

  useEffect(() => {
    setTanggalCetak(formatTanggal(new Date().toISOString()));
    ambilNotifikasiSayaHasil("Bendahara", 1, 0).then((h) => setBelumDibaca(h.totalBelumDibaca));
  }, []);
  useEffect(() => {
    if (daftar.length > 0) ambilSemuaKegiatanHasil(daftar).then((hasil) => {
      setKegiatan(hasil.kegiatan); setErrorKegiatan(hasil.error);
    });
  }, [daftar]);

  const kegiatanDisetujui = useMemo(
    () => kegiatan.filter((k) => k.statusPagu === "Disetujui"), [kegiatan]);
  const hasil = kegiatanDisetujui.filter((k) =>
    (filterBidang === "Semua Bidang" || k.bidang === filterBidang)
    && (filterSemester === "Semua Semester" || k.semester === filterSemester)
    && (filterKegiatan === "Semua Kegiatan"
      || String(k.idKegiatan) === filterKegiatan));
  const terverifikasi = daftarPengajuan.filter((r) => r.status === "Terverifikasi");
  const pengajuanHasil = terverifikasi.filter((r) =>
    hasil.some((k) => k.idKegiatan && k.idKegiatan === r.idKegiatanSumber)
    || (!r.idKegiatanSumber
      && (filterBidang === "Semua Bidang" || r.bidang === filterBidang)
      && filterKegiatan === "Semua Kegiatan"));
  const kegiatanRincian = kegiatan.find((k) => k.idKegiatan === idRincian);
  const rincianRAB = kegiatanRincian
    ? terverifikasi.filter((r) => r.idKegiatanSumber === kegiatanRincian.idKegiatan)
    : [];
  const totalAnggaran = hasil.reduce((s, k) => s + k.anggaranKegiatan, 0);
  const totalTerpakai = hasil.reduce((s, k) => s + k.totalTerpakaiKegiatan, 0);
  const totalSisa = hasil.reduce((s, k) => s + k.sisaAnggaranKegiatan, 0);

  const siapAksi = sumber === "supabase" && sumberPengajuan === "supabase"
    && !errorKegiatan && !sibuk;
  const catatDulu = async (jenis: string) => {
    if (!siapAksi) { setPesanError("Data database belum terbaca; aksi dinonaktifkan."); return false; }
    setSibuk(true); setPesanError(null);
    const tercatat = await catatCetakLaporan({ idRAB: null, jenisLaporan: jenis,
      periode: `${filterBidang} — ${filterSemester} — ${filterKegiatan}` });
    if (!tercatat) {
      setSibuk(false);
      setPesanError("Riwayat laporan gagal dicatat, aksi dibatalkan. Periksa SQL 20.");
      return false;
    }
    return true;
  };
  const cetakPDF = async () => {
    if (!(await catatDulu("Rekap Rincian Terpakai per Kegiatan"))) return;
    setSibuk(false); window.print();
  };
  const exportExcel = async () => {
    if (!(await catatDulu("Export Excel Rekap Terpakai per Kegiatan"))) return;
    try {
      const { unduhExcelRekapKegiatan } = await import("@/lib/export-excel");
      await unduhExcelRekapKegiatan(hasil, pengajuanHasil,
        `Rekap_Terpakai_per_Kegiatan_${filterBidang.replaceAll(" ", "_")}.xlsx`);
    } catch { setPesanError("Export Excel gagal dibuat."); }
    finally { setSibuk(false); }
  };

  return (
    <AppShell peran="Bendahara" judul="Rincian Anggaran Terpakai"
      breadcrumb="Beranda / Rincian Terpakai • Monitoring semua bidang">
      <section className="lembar-laporan hidden bg-white text-black print:block">
        <KopSekolah />
        <div className="mt-7 text-center">
          <h2 className="text-[19px] font-extrabold uppercase tracking-wide">
            Rekap Rincian Anggaran Terpakai per Kegiatan
          </h2>
          <p className="mt-1.5 text-[13.5px] font-bold text-[#333]">
            {filterBidang} — {filterSemester} — Tahun Anggaran {TAHUN_ANGGARAN}
          </p>
          <p className="text-[13px]">Dicetak {tanggalCetak} oleh Bendahara</p>
        </div>
        <table className="tabel-data mt-6 w-full border-collapse text-[12.5px] text-black">
          <thead><tr className="bg-white text-left">
            {["No", "Bidang / Waka", "Kegiatan", "Semester", "Anggaran", "Terpakai", "Sisa"].map((h) => (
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
            <td colSpan={4} className="border border-black px-2.5 py-2.5 text-right">Total</td>
            <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">{formatRupiah(totalAnggaran)}</td>
            <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">{formatRupiah(totalTerpakai)}</td>
            <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">{formatRupiah(totalSisa)}</td>
          </tr></tfoot>
        </table>
      </section>

      <div className="no-print space-y-6">
        <p className="-mt-2 text-sm text-[#5F7166]">
          Bendahara memonitoring rincian terpakai setiap Waka dan kegiatan,
          mengelola pengguna, merekap anggaran, dan mencetak laporan.
          Pagu disusun Waka dan disetujui Kepala Sekolah. {labelSumberPagu(sumber)}.
        </p>
        {belumDibaca > 0 ? (
          <Link href="/bendahara/notifikasi"
            className="block rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] px-5 py-3.5 text-sm font-bold text-[#92400E] hover:bg-[#FEF3C7]">
            {belumDibaca} notifikasi
            belum dibaca — Lihat Notifikasi →
          </Link>
        ) : null}
        {errorKegiatan ? <PesanError pesan={errorKegiatan} /> : null}
        {pesanError ? <PesanError pesan={pesanError} /> : null}
        <Kartu>
          <JudulKartu judul="Filter Rekap"
            keterangan="Rekap, cetak PDF, dan Export Excel mengikuti filter ini."
            kanan={(
              <div className="flex gap-2">
                <button type="button" onClick={() => void exportExcel()} disabled={!siapAksi} className={kelasTombolKedua}>
                  <Ikon nama="download" className="h-[18px] w-[18px]" /> Export Excel
                </button>
                <button type="button" onClick={() => void cetakPDF()} disabled={!siapAksi} className={kelasTombolUtama}>
                  <Ikon nama="printer" className="h-[18px] w-[18px]" /> Cetak PDF
                </button>
              </div>
            )} />
          <div className="flex flex-wrap items-end gap-4">
            <PilihFilter label="Bidang / Waka" nilai={filterBidang}
              onChange={setFilterBidang} opsi={["Semua Bidang", ...DAFTAR_BIDANG]} />
            <PilihFilter label="Semester" nilai={filterSemester}
              onChange={setFilterSemester} opsi={["Semua Semester", "Ganjil", "Genap"]} />
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold text-[#0F2E24]">Kegiatan</span>
              <select value={filterKegiatan} onChange={(e) => setFilterKegiatan(e.target.value)}
                className="h-[42px] rounded-xl border border-[#DCE8DF] bg-white px-3 text-sm outline-none focus:border-[#0B6B4F]">
                <option value="Semua Kegiatan">Semua Kegiatan</option>
                {kegiatanDisetujui.map((k) => (
                  <option key={k.idKegiatan} value={String(k.idKegiatan)}>
                    {k.namaKegiatan} — {k.bidang} — {k.semester}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Kartu>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <KartuRingkasan label="Anggaran Kegiatan" nilai={formatRupiah(totalAnggaran)} ikon="wallet" indeksWarna={0} />
          <KartuRingkasan label="Sudah Terpakai" nilai={formatRupiah(totalTerpakai)} ikon="chart" indeksWarna={1} />
          <KartuRingkasan label="Sisa Anggaran" nilai={formatRupiah(totalSisa)} ikon="calculator" indeksWarna={2} />
          <KartuRingkasan label="Kegiatan Terpantau" nilai={String(hasil.length)} ikon="file" indeksWarna={3} />
        </div>
        <Kartu>
          <JudulKartu judul="Rekap Terpakai per Waka dan Kegiatan"
            keterangan={`Anggaran, pemakaian, dan sisa tiap kegiatan Tahun Anggaran ${TAHUN_ANGGARAN}`} />
          <Tabel kolom={["Bidang / Waka", "Kegiatan", "Semester", "Anggaran", "Terpakai", "Sisa", "Persentase", "Status Pagu", "Aksi"]}>
            {hasil.length === 0 ? (
              <tr><td colSpan={9} className="py-6 text-center text-sm text-[#5F7166]">
                Belum ada kegiatan yang cocok dengan filter. Kegiatan tampil
                setelah Waka menyusun alokasinya.
              </td></tr>
            ) : null}
            {hasil.map((k) => (
              <tr key={k.idKegiatan ?? `${k.bidang}-${k.namaKegiatan}`}
                className={k.idKegiatan === idRincian ? "bg-[#E6F4EC]" : undefined}>
                <td className="font-semibold text-[#0F2E24]">{k.bidang}</td>
                <td className="font-semibold text-[#0F2E24]">{k.namaKegiatan}</td>
                <td>{k.semester}</td>
                <td className="text-right tabular-nums">{formatRupiah(k.anggaranKegiatan)}</td>
                <td className="text-right tabular-nums">{formatRupiah(k.totalTerpakaiKegiatan)}</td>
                <td className="text-right font-semibold tabular-nums">{formatRupiah(k.sisaAnggaranKegiatan)}</td>
                <td><ProgressPagu persen={k.anggaranKegiatan > 0 ? Math.round((k.totalTerpakaiKegiatan / k.anggaranKegiatan) * 100) : 0} /></td>
                <td>{k.statusPagu ? <BadgeStatusPagu status={k.statusPagu} /> : "-"}</td>
                <td>
                  <button type="button" onClick={() => setIdRincian(k.idKegiatan ?? null)}
                    className="rounded-lg bg-[#E6F4EC] px-3 py-1.5 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
                    Rincian
                  </button>
                </td>
              </tr>
            ))}
          </Tabel>
        </Kartu>
        {kegiatanRincian ? (
          <Kartu>
            <JudulKartu judul={`Rincian Terpakai ${kegiatanRincian.namaKegiatan}`}
              keterangan={`Bidang ${kegiatanRincian.bidang}, Semester ${kegiatanRincian.semester} — RAB terverifikasi yang memakai anggaran kegiatan ini. Total terpakai ${formatRupiah(kegiatanRincian.totalTerpakaiKegiatan)}.`} />
            <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Pengaju", "Tanggal", "Total Biaya", "Status"]}>
              {rincianRAB.length === 0 ? (
                <tr><td colSpan={6} className="py-6 text-center text-sm text-[#5F7166]">
                  Belum ada RAB terverifikasi yang memakai anggaran kegiatan ini.
                </td></tr>
              ) : null}
              {rincianRAB.map((r) => (
                <tr key={r.idRAB}>
                  <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
                  <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
                  <td>{r.pengaju}</td>
                  <td className="whitespace-nowrap">{formatTanggal(r.tanggalPengajuan)}</td>
                  <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
                  <td><BadgeStatus status={r.status} /></td>
                </tr>
              ))}
            </Tabel>
          </Kartu>
        ) : null}
      </div>
    </AppShell>
  );
}
