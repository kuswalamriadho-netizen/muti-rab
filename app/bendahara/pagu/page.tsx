"use client";

// Rincian Anggaran Bendahara: monitoring anggaran masuk, terpakai,
// dan sisa setiap Waka dan kegiatan, ringkasan total semua dengan
// filter, cetak PDF/Excel mengikuti filter. Bendahara tidak
// menetapkan pagu dan tidak memverifikasi apa pun.

import { Suspense } from "react";
import RincianAnggaran from "@/components/RincianAnggaran";

export default function RincianAnggaranBendahara() {
  return (
    <Suspense>
      <RincianAnggaran peran="Bendahara" tampilBannerNotifikasi
        keterangan="Bendahara memonitoring anggaran masuk, terpakai, dan sisa setiap Waka dan kegiatan, mengelola pengguna, merekap anggaran, dan mencetak laporan. Pagu disusun Waka dan disetujui Kepala Sekolah." />
    </Suspense>
  );
}
