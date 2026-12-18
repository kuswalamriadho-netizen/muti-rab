"use client";

// Hook data pagu untuk komponen klien: mulai dari data contoh,
// diganti data asli Supabase begitu tiba.

import { useEffect, useState } from "react";
import { paguAnggaran as paguDummy } from "./data";
import { ambilPaguAnggaran, type HasilPagu } from "./data-pagu";

export function usePaguAnggaran(): HasilPagu {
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
  return hasil;
}
