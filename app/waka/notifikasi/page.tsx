"use client";

// Halaman Notifikasi Waka: RAB guru baru masuk ke bidangnya,
// pagu disetujui/diminta revisi, dan tambahan pagu
// disetujui/diminta revisi Kepala Sekolah, terfilter status
// dibaca. Lihat Rincian membuka detail RAB atau pagu/tambahan.

import AppShell from "@/components/AppShell";
import { IsiHalamanNotifikasi } from "@/components/NotifikasiPeran";

export default function NotifikasiWakaPage() {
  return (
    <AppShell peran="Waka" judul="Notifikasi"
      breadcrumb="Beranda / Notifikasi • Bidang Anda">
      <IsiHalamanNotifikasi peran="Waka"
        judulKartu="Notifikasi Waka"
        keterangan="RAB guru baru masuk ke bidang Anda, serta keputusan Kepala Sekolah atas pagu dan tambahan pagu bidang Anda." />
    </AppShell>
  );
}
