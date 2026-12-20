"use client";

// Hook data pagu untuk komponen klien: mulai dari data contoh,
// diganti data asli Supabase begitu tiba.

import { useCallback, useEffect, useState } from "react";
import { paguAnggaran as paguDummy } from "./data";
import { ambilPaguAnggaran, type HasilPagu } from "./data-pagu";

export function usePaguAnggaran(): HasilPagu & { segarkan: () => void } {
  const [hasil, setHasil] = useState<HasilPagu>({ daftar: paguDummy, sumber: "dummy" });
  useEffect(() => {
    let aktif = true;
    ambilPaguAnggaran().then((h) => {
      if (aktif) setHasil(h);
    });
    return () => {
      aktif = false;
    };
  }, []);
  // Baca ulang pagu dari database, mis. setelah verifikasi Waka
  // mengubah total_terpakai, supaya angka tampil segar tanpa
  // muat ulang halaman manual.
  const segarkan = useCallback(() => {
    ambilPaguAnggaran(true).then(setHasil);
  }, []);
  return { ...hasil, segarkan };
}
