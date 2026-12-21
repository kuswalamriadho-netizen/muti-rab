"use client";

// Halaman Notifikasi Staf/Guru: status pengajuan RAB sendiri
// (terverifikasi beserta kegiatan sumber, diminta revisi, atau
// ditolak) beserta catatan Waka, terfilter status dibaca.

import AppShell from "@/components/AppShell";
import { IsiHalamanNotifikasi } from "@/components/NotifikasiPeran";

export default function NotifikasiStafPage() {
  return (
    <AppShell peran="Staf/Guru" judul="Notifikasi"
      breadcrumb="Beranda / Notifikasi • Pengajuan saya">
      <IsiHalamanNotifikasi peran="Staf/Guru"
        judulKartu="Notifikasi Staf/Guru"
        keterangan="Status pengajuan RAB Anda: terverifikasi, diminta revisi, atau ditolak, beserta catatan Waka." />
    </AppShell>
  );
}
