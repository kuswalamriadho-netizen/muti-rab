"use client";

// Halaman Notifikasi Bendahara: semua notifikasi pagu baru
// semester, pengalihan antar kegiatan, dan tambahan pagu yang
// disetujui Kepala Sekolah, terfilter per bidang dan status
// dibaca. Yang sudah dibaca masuk arsip dan tidak memenuhi
// dashboard. Bendahara hanya memonitoring, tanpa tombol aksi.

import AppShell from "@/components/AppShell";
import { IsiHalamanNotifikasi } from "@/components/NotifikasiPeran";

export default function NotifikasiBendaharaPage() {
  return (
    <AppShell peran="Bendahara" judul="Notifikasi"
      breadcrumb="Beranda / Notifikasi • Monitoring semua bidang">
      <IsiHalamanNotifikasi peran="Bendahara"
        judulKartu="Notifikasi Bendahara"
        keterangan="Pagu baru semester, pengalihan antar kegiatan, dan tambahan pagu yang disetujui Kepala Sekolah." />
    </AppShell>
  );
}
