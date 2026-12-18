"use client";

// Hook data pengajuan untuk komponen klien: mulai dari data contoh
// berlabel "memuat", diganti data asli Supabase begitu tiba, atau
// tetap data contoh berlabel jujur bila database belum bisa dibaca.

import { useCallback, useEffect, useState } from "react";
import {
  ambilPengajuan,
  type HasilPengajuan,
} from "./data-pengajuan";
import type { PengajuanRAB } from "./types";

export function usePengajuan(dummy: PengajuanRAB[]): HasilPengajuan & {
  muatUlang: () => void;
  setDaftar: (daftar: PengajuanRAB[]) => void;
} {
  const [hasil, setHasil] = useState<HasilPengajuan>({
    daftar: dummy,
    sumber: "memuat",
  });

  const muatUlang = useCallback(() => {
    ambilPengajuan(dummy).then(setHasil);
    // dummy adalah konstanta modul, aman tidak dijadikan dependensi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let aktif = true;
    ambilPengajuan(dummy).then((h) => {
      if (aktif) setHasil(h);
    });
    return () => {
      aktif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setDaftar = useCallback((daftar: PengajuanRAB[]) => {
    setHasil((h) => ({ ...h, daftar }));
  }, []);

  return { ...hasil, muatUlang, setDaftar };
}
