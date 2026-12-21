"use client";

// Dashboard Waka: bidang mengikuti profil akun yang login (bukan
// hardcode satu bidang), pagu dan daftar pengajuan bidang itu saja.

import Link from "next/link";
import { useMemo } from "react";
import AppShell from "@/components/AppShell";
import { BadgeStatus, JudulKartu, Kartu, KartuRingkasan, ProgressPagu, Tabel } from "@/components/ui";
import { pengajuanRAB } from "@/lib/data";
import { paguBidangAtauKosong } from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { labelSumberPengajuan } from "@/lib/data-pengajuan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { useBidangWaka } from "@/lib/use-profil";
import { formatRupiah, formatTanggal } from "@/lib/format";

export default function DashboardWaka() {
  const bidang = useBidangWaka();
  const namaBidang = bidang ?? "Bidang Anda";
  const { daftar, sumber } = usePaguAnggaran();
  const pagu = paguBidangAtauKosong(daftar, bidang, sumber);
  const dummyBidang = useMemo(
    () => pengajuanRAB.filter((r) => r.bidang === bidang),
    [bidang],
  );
  const { daftar: daftarBidang, sumber: sumberPengajuan } = usePengajuan(dummyBidang);
  const menunggu = daftarBidang.filter((r) => r.status === "Diajukan");
  const persen = pagu.jumlahPagu > 0 ? Math.round((pagu.totalTerpakai / pagu.jumlahPagu) * 100) : 0;
  return (
    <AppShell peran="Waka" judul={`Dashboard Waka Bidang ${namaBidang}`} breadcrumb="Beranda / Dashboard">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KartuRingkasan label="Pagu Bidang Disetujui" nilai={formatRupiah(pagu.jumlahPagu)} ikon="wallet" indeksWarna={0} />
        <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(pagu.totalTerpakai)} ikon="chart" indeksWarna={1} />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(pagu.sisaPagu)} ikon="calculator" indeksWarna={2} />
        <KartuRingkasan label="Menunggu Verifikasi" nilai={String(menunggu.length)} ikon="clock" indeksWarna={3} />
      </div>

      <Kartu>
        <JudulKartu judul={`Pemakaian Pagu Bidang ${namaBidang}`}
          keterangan={`Tahun Anggaran 2026/2027 — Status pagu: ${pagu.statusPagu}. Alokasi disusun di menu Alokasi Anggaran dan disetujui Kepala Sekolah.`} />
        <ProgressPagu persen={persen} />
        <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm text-[#5F7166]">
          <span>Terpakai: <strong className="text-[#0F2E24]">{formatRupiah(pagu.totalTerpakai)}</strong> dari {formatRupiah(pagu.jumlahPagu)}</span>
          <span>Sisa Pagu: <strong className="text-[#0B6B4F]">{formatRupiah(pagu.sisaPagu)}</strong></span>
        </div>
      </Kartu>

      <Kartu>
        <JudulKartu judul="Pengajuan Menunggu Verifikasi"
          keterangan={`Daftar pengajuan RAB Bidang ${namaBidang} yang memerlukan pemeriksaan Waka ${namaBidang} — ${labelSumberPengajuan(sumberPengajuan)}`} />
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Pengaju", "Tanggal Pengajuan", "Total Biaya", "Status", "Aksi"]}>
          {menunggu.map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.pengaju}</td>
              <td className="whitespace-nowrap">{formatTanggal(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
              <td><BadgeStatus status={r.status} /></td>
              <td>
                <Link href={`/waka/verifikasi?id=${r.idRAB}`}
                  className="inline-block rounded-lg bg-[#0B6B4F] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#084C39]">
                  Periksa
                </Link>
              </td>
            </tr>
          ))}
        </Tabel>
      </Kartu>
    </AppShell>
  );
}
