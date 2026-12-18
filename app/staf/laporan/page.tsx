import LaporanPage from "@/components/LaporanPage";
import { pengajuanSaya } from "@/lib/data";
import { ambilPaguAnggaran, totalDari } from "@/lib/data-pagu";

// Data pagu diambil dari Supabase saat halaman dibuka.
export const dynamic = "force-dynamic";

export default async function LaporanStaf() {
  const { daftar } = await ambilPaguAnggaran();
  const sisa = totalDari(daftar).totalSisaPagu;
  return (
    <LaporanPage
      peran="Staf/Guru"
      judul="Laporan Pengajuan RAB"
      breadcrumb="Beranda / Laporan • Pengajuan RAB saya"
      keterangan="Saring rekapitulasi pengajuan RAB milik Anda berdasarkan periode, tahun anggaran, bidang tujuan, dan status."
      data={pengajuanSaya}
      kolomBidang="Bidang Tujuan"
      tampilkanCatatan
      sisaPagu={sisa}
      bolehCetak
      bolehExport
    />
  );
}
