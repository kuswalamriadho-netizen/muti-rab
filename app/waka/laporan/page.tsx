"use client";
import LaporanPage from "@/components/LaporanPage";
import { useBidangWaka } from "@/lib/use-profil";
export default function MonitoringRABWaka() {
  const bidang = useBidangWaka();
  const namaBidang = bidang ?? "Bidang Anda";
  return <LaporanPage peran="Waka"
    judul={`Monitoring RAB Bidang ${namaBidang}`}
    breadcrumb="Beranda / Monitoring RAB"
    keterangan={`Daftar pengajuan RAB Bidang ${namaBidang}; cetak per RAB atau cetak semua hasil filter.`}
    tampilkanBidang={false} tampilkanCatatan bolehCetak bolehExport />;
}
