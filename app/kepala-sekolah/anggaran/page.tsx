"use client";

// Rincian Anggaran Kepala Sekolah (sebelumnya Monitoring RAB):
// ringkasan total semua bidang dengan filter yang sama seperti
// Bendahara, daftar pengajuan RAB tetap bisa dilihat dan dicetak.

import { Suspense } from "react";
import RincianAnggaran from "@/components/RincianAnggaran";

export default function RincianAnggaranKepalaSekolah() {
  return (
    <Suspense>
      <RincianAnggaran peran="Kepala Sekolah" tampilDaftarPengajuan
        keterangan="Kepala Sekolah memonitoring anggaran masuk, terpakai, dan sisa semua bidang, melihat rincian per kegiatan, serta melihat dan mencetak pengajuan RAB." />
    </Suspense>
  );
}
