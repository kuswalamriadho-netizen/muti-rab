"use client";

// Laporan Waka: bidang mengikuti profil akun yang login.

import { useMemo } from "react";
import LaporanPage from "@/components/LaporanPage";
import { pengajuanRAB } from "@/lib/data";
import { paguBidangAtauKosong } from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { useBidangWaka } from "@/lib/use-profil";

export default function LaporanWaka() {
  const bidang = useBidangWaka();
  const namaBidang = bidang ?? "Bidang Anda";
  const { daftar, sumber } = usePaguAnggaran();
  const dummyBidang = useMemo(
    () => pengajuanRAB.filter((r) => r.bidang === bidang),
    [bidang],
  );
  return (
    <LaporanPage
      peran="Waka"
      judul={`Laporan Pengajuan RAB Bidang ${namaBidang}`}
      breadcrumb="Beranda / Laporan"
      keterangan={`Rekapitulasi pengajuan Rancangan Anggaran Biaya khusus Bidang ${namaBidang}.`}
      data={dummyBidang}
      tampilkanBidang={false}
      tampilkanCatatan
      sisaPagu={paguBidangAtauKosong(daftar, bidang, sumber).sisaPagu}
      bolehCetak
      bolehExport
    />
  );
}
