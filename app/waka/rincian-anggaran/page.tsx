"use client";

// Rincian Anggaran Waka: menu baru berisi ringkasan total bidangnya
// sendiri (bidang terkunci mengikuti akun login) dengan filter
// semester, jenis anggaran, kegiatan, dan tahun anggaran.

import { Suspense } from "react";
import RincianAnggaran from "@/components/RincianAnggaran";
import { useBidangWaka } from "@/lib/use-profil";

export default function RincianAnggaranWaka() {
  const bidang = useBidangWaka();
  return (
    <Suspense>
      <RincianAnggaran peran="Waka" bidangTerkunci={bidang}
        keterangan="Rincian anggaran masuk, terpakai, dan sisa bidang Anda sendiri. Bidang terkunci mengikuti akun Waka yang login, tidak bisa memilih bidang lain." />
    </Suspense>
  );
}
