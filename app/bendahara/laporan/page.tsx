import LaporanPage from "@/components/LaporanPage";
import { pengajuanRAB } from "@/lib/data";
import { ambilPaguAnggaran, totalDari } from "@/lib/data-pagu";

// Data pagu diambil dari Supabase saat halaman dibuka.
export const dynamic = "force-dynamic";

export default async function LaporanBendahara() {
  const { daftar } = await ambilPaguAnggaran();
  return (
    <LaporanPage
      peran="Bendahara"
      judul="Laporan Pengajuan RAB"
      breadcrumb="Beranda / Laporan"
      keterangan="Rekapitulasi laporan pengajuan Rancangan Anggaran Biaya seluruh bidang Waka."
      data={pengajuanRAB}
      sisaPagu={totalDari(daftar).totalSisaPagu}
      bolehCetak
      bolehExport
    />
  );
}
