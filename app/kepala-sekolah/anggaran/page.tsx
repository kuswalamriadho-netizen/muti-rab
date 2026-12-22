"use client";

// Rincian Anggaran Kepala Sekolah (sebelumnya Monitoring RAB):
// ringkasan total semua bidang dengan filter yang sama seperti
// Bendahara; daftar RAB ada di Monitoring RAB.

import { Suspense } from "react";
import RincianAnggaran from "@/components/RincianAnggaran";

export default function RincianAnggaranKepalaSekolah() {
  return (
    <Suspense>
      <RincianAnggaran peran="Kepala Sekolah"
        keterangan="Kepala Sekolah memonitoring anggaran masuk, terpakai, dan sisa semua bidang serta melihat rincian per kegiatan." />
    </Suspense>
  );
}
