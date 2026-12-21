import LaporanPage from "@/components/LaporanPage";
import { pengajuanRAB } from "@/lib/data";
import { ambilPaguAnggaran, totalDari } from "@/lib/data-pagu";

// Data pagu diambil dari Supabase saat halaman dibuka.
export const dynamic = "force-dynamic";

export default async function LaporanKepalaSekolah() {
  const { daftar } = await ambilPaguAnggaran();
  return (
    <LaporanPage
      peran="Kepala Sekolah"
      judul="Laporan Pengajuan RAB"
      breadcrumb="Beranda / Laporan • Laporan semua bidang"
      keterangan="Saring, mencetak, dan mengekspor laporan RAB lintas bidang berdasarkan periode, tahun anggaran, bidang, dan status."
      data={pengajuanRAB}
      sisaPagu={totalDari(daftar).totalSisaPagu}
      bolehCetak
      bolehExport
    />
  );
}
