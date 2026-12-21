"use client";
import LaporanPage from "@/components/LaporanPage";
import { useBidangWaka } from "@/lib/use-profil";
export default function LaporanWaka() {
  const bidang = useBidangWaka();
  const namaBidang = bidang ?? "Bidang Anda";
  return <LaporanPage peran="Waka"
    judul={`Laporan Pengajuan RAB Bidang ${namaBidang}`}
    breadcrumb="Beranda / Laporan"
    keterangan={`Rekapitulasi pengajuan Rancangan Anggaran Biaya khusus Bidang ${namaBidang}.`}
    tampilkanBidang={false} tampilkanCatatan bolehCetak bolehExport />;
}
