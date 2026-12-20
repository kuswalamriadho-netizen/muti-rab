"use client";

// Pagu Anggaran Waka: bidang mengikuti profil akun yang login,
// pagu dan riwayat pemakaian bidang itu saja.

import { useMemo } from "react";
import AppShell from "@/components/AppShell";
import { BadgeStatus, BarisKosong, JudulKartu, Kartu, KartuRingkasan, Tabel } from "@/components/ui";
import { pengajuanRAB } from "@/lib/data";
import { paguBidangAtauKosong } from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { usePengajuan } from "@/lib/use-pengajuan";
import { useBidangWaka } from "@/lib/use-profil";
import { formatRupiah, formatTanggal } from "@/lib/format";

export default function PaguWaka() {
  const bidang = useBidangWaka();
  const namaBidang = bidang ?? "Bidang Anda";
  const { daftar, sumber } = usePaguAnggaran();
  const pagu = paguBidangAtauKosong(daftar, bidang, sumber);
  const dummyBidang = useMemo(
    () => pengajuanRAB.filter((r) => r.bidang === bidang),
    [bidang],
  );
  const { daftar: daftarBidang } = usePengajuan(dummyBidang);
  const terverifikasi = daftarBidang.filter((r) => r.status === "Terverifikasi");
  const persen = pagu.jumlahPagu > 0 ? Math.round((pagu.totalTerpakai / pagu.jumlahPagu) * 100) : 0;
  return (
    <AppShell peran="Waka" judul={`Pagu Anggaran Bidang ${namaBidang}`} breadcrumb="Beranda / Pagu Anggaran">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KartuRingkasan label="Pagu Ditetapkan" nilai={formatRupiah(pagu.jumlahPagu)} ikon="wallet" indeksWarna={0} />
        <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(pagu.totalTerpakai)} ikon="chart" indeksWarna={1} />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(pagu.sisaPagu)} ikon="calculator" indeksWarna={2} />
        <KartuRingkasan label="Persentase Terpakai" nilai={`${persen}%`} ikon="monitor" indeksWarna={5} />
      </div>

      <Kartu>
        <JudulKartu judul="Riwayat Pemakaian Pagu"
          keterangan={`Daftar pengajuan RAB Bidang ${namaBidang} berstatus Terverifikasi pada Tahun Anggaran 2026/2027`}
          kanan={<span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">Ditetapkan oleh Bendahara</span>} />
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Pengaju", "Tanggal", "Total Biaya", "Status"]}>
          {terverifikasi.length === 0 ? <BarisKosong kolom={6} /> : null}
          {terverifikasi.map((r) => (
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
        <p className="mt-3 text-[13px] text-[#5F7166]">
          Menampilkan {terverifikasi.length} pengajuan terverifikasi. Waka hanya melihat pagu bidangnya sendiri.
        </p>
      </Kartu>
    </AppShell>
  );
}
