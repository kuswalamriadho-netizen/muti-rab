"use client";

// Halaman Notifikasi Kepala Sekolah: pagu Waka dan tambahan
// pagu yang diajukan menunggu verifikasi, terfilter status
// dibaca. Lihat Rincian membuka detail pagu/tambahan sebelum
// Setujui atau Minta Revisi di menu Verifikasi Pagu.

import AppShell from "@/components/AppShell";
import { IsiHalamanNotifikasi } from "@/components/NotifikasiPeran";

export default function NotifikasiKepalaSekolahPage() {
  return (
    <AppShell peran="Kepala Sekolah" judul="Notifikasi"
      breadcrumb="Beranda / Notifikasi • Menunggu verifikasi">
      <IsiHalamanNotifikasi peran="Kepala Sekolah"
        judulKartu="Notifikasi Kepala Sekolah"
        keterangan="Pagu dan tambahan pagu Waka yang diajukan dan menunggu verifikasi Anda." />
    </AppShell>
  );
}
