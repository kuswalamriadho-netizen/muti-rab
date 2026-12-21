import LaporanPage from "@/components/LaporanPage";
export default function LaporanStaf() {
  return <LaporanPage peran="Staf/Guru" judul="Laporan Pengajuan RAB" breadcrumb="Beranda / Laporan • Pengajuan RAB saya"
    keterangan="Saring rekapitulasi pengajuan RAB milik Anda berdasarkan periode, tahun anggaran, bidang tujuan, dan status." kolomBidang="Bidang Tujuan" tampilkanCatatan bolehCetak bolehExport />;
}
