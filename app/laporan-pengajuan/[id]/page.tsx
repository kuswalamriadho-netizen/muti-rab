// Laporan per pengajuan RAB (satu pengajuan satu dokumen A4).
// Isi dokumen dibaca komponen klien dari database Supabase;
// halaman ini hanya meneruskan id pengajuan dan asal halamannya.

import LaporanPengajuanKlien from "@/components/LaporanPengajuanKlien";

export default async function LaporanPengajuanPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ dari?: string }>;
}) {
  const { id } = await params;
  const { dari = "bendahara-laporan" } = await searchParams;
  return <LaporanPengajuanKlien id={Number(id)} dari={dari} />;
}
