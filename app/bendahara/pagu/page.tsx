"use client";

// Rincian Anggaran Terpakai Bendahara: Bendahara hanya memonitoring
// semua bidang, mengelola pengguna, dan melihat rincian anggaran
// yang sudah terpakai. Bendahara tidak menetapkan/mengedit pagu
// (itu alokasi Waka yang disetujui Kepala Sekolah) dan tidak
// memverifikasi RAB maupun pagu.

import AppShell from "@/components/AppShell";
import {
  BadgeStatus, BadgeStatusPagu, JudulKartu, Kartu, KartuRingkasan,
  ProgressPagu, Tabel,
} from "@/components/ui";
import { DAFTAR_BIDANG, pengajuanRAB } from "@/lib/data";
import { labelSumberPagu, paguBidangDari, totalDari } from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { usePengajuan } from "@/lib/use-pengajuan";
import { formatRupiah, formatTanggal } from "@/lib/format";

export default function RincianTerpakaiBendahara() {
  const { daftar, sumber } = usePaguAnggaran();
  const { totalPagu, totalTerpakai, totalSisaPagu } = totalDari(daftar);
  const { daftar: daftarPengajuan } = usePengajuan(pengajuanRAB);
  const terverifikasi = daftarPengajuan.filter((r) => r.status === "Terverifikasi");

  return (
    <AppShell peran="Bendahara" judul="Rincian Anggaran Terpakai"
      breadcrumb="Beranda / Rincian Terpakai • Monitoring semua bidang">
      <p className="-mt-2 text-sm text-[#5F7166]">
        Bendahara memonitoring anggaran semua bidang dan mengelola pengguna.
        Pagu disusun Waka tiap bidang dan disetujui Kepala Sekolah; halaman ini
        hanya menampilkan rincian yang sudah terpakai. {labelSumberPagu(sumber)}.
      </p>
      <div className="grid gap-5 sm:grid-cols-3">
        <KartuRingkasan label="Pagu Disetujui" nilai={formatRupiah(totalPagu)} ikon="wallet" indeksWarna={0} />
        <KartuRingkasan label="Sudah Terpakai" nilai={formatRupiah(totalTerpakai)} ikon="chart" indeksWarna={1}
          keterangan={totalPagu === 0 && totalTerpakai > 0
            ? "Riwayat pengajuan terverifikasi; pagu belum disusun Waka" : undefined} />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(totalSisaPagu)} ikon="calculator" indeksWarna={2} />
      </div>

      <Kartu>
        <JudulKartu judul="Rincian Terpakai per Bidang"
          keterangan="Pagu, pemakaian, dan sisa pagu seluruh bidang Waka Tahun Anggaran 2026/2027" />
        <Tabel kolom={["Bidang", "Pagu Disetujui", "Sudah Terpakai", "Sisa Pagu", "Persentase Terpakai", "Status Pagu"]}>
          {DAFTAR_BIDANG.map((b) => {
            const p = paguBidangDari(daftar, b, sumber);
            return (
              <tr key={b}>
                <td className="font-semibold text-[#0F2E24]">{b}</td>
                <td className="text-right tabular-nums">{formatRupiah(p.statusPagu === "Disetujui" ? p.jumlahPagu : 0)}</td>
                <td className="text-right tabular-nums">{formatRupiah(p.totalTerpakai)}</td>
                <td className="text-right font-semibold tabular-nums">{formatRupiah(p.sisaPagu)}</td>
                <td><ProgressPagu persen={p.jumlahPagu > 0 ? Math.round((p.totalTerpakai / p.jumlahPagu) * 100) : 0} /></td>
                <td><BadgeStatusPagu status={p.statusPagu} /></td>
              </tr>
            );
          })}
        </Tabel>
      </Kartu>

      <Kartu>
        <JudulKartu judul="Rincian Pengajuan Terverifikasi"
          keterangan="Pengajuan RAB yang sudah terverifikasi Waka dan memakai pagu bidangnya" />
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Bidang", "Pengaju", "Tanggal", "Total Biaya", "Status"]}>
          {terverifikasi.length === 0 ? (
            <tr><td colSpan={7} className="py-6 text-center text-sm text-[#5F7166]">
              Belum ada pengajuan terverifikasi.
            </td></tr>
          ) : null}
          {terverifikasi.map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.bidang}</td>
              <td>{r.pengaju}</td>
              <td className="whitespace-nowrap">{formatTanggal(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                {formatRupiah(r.totalBiaya)}
              </td>
              <td><BadgeStatus status={r.status} /></td>
            </tr>
          ))}
        </Tabel>
      </Kartu>
    </AppShell>
  );
}
