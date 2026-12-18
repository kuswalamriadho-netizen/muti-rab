import LaporanPage from "@/components/LaporanPage";
import { pengajuanHumas } from "@/lib/data";
import { ambilPaguAnggaran, paguBidangDari } from "@/lib/data-pagu";

// Data pagu diambil dari Supabase saat halaman dibuka.
export const dynamic = "force-dynamic";

export default async function LaporanWaka() {
  const { daftar } = await ambilPaguAnggaran();
  return (
    <LaporanPage
      peran="Waka"
      judul="Laporan Pengajuan RAB Bidang Humas"
      breadcrumb="Beranda / Laporan"
      keterangan="Rekapitulasi pengajuan Rancangan Anggaran Biaya khusus Bidang Humas."
      data={pengajuanHumas}
      tampilkanBidang={false}
      tampilkanCatatan
      sisaPagu={paguBidangDari(daftar, "Humas").sisaPagu}
      bolehCetak
      bolehExport
    />
  );
}
