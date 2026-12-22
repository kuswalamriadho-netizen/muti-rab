"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ambilPengajuan, type HasilPengajuan } from "./data-pengajuan";
import type { PengajuanRAB } from "./types";

// Argumen dummy lama diabaikan demi kompatibilitas pemanggil: daftar awal
// selalu kosong berstatus memuat, tidak ada data contoh yang bisa diaksi.
// Identitas argumen tidak menjadi dependensi effect (mencegah loop fetch).
export function usePengajuan(_dummy?: PengajuanRAB[], tahunAnggaran?: string): HasilPengajuan & {
  muatUlang: () => void;
  setDaftar: (daftar: PengajuanRAB[]) => void;
} {
  const [hasil, setHasil] = useState<HasilPengajuan>({ daftar: [], sumber: "memuat" });
  const nomorPermintaan = useRef(0);
  const tahunBerhasilRef = useRef<string | undefined>(undefined);
  const muatUlang = useCallback(() => {
    const nomor = ++nomorPermintaan.current;
    ambilPengajuan([], tahunAnggaran).then((h) => {
      if (nomorPermintaan.current !== nomor) return;
      if (h.sumber === "supabase") {
        tahunBerhasilRef.current = tahunAnggaran;
        setHasil(h);
        return;
      }
      // Refresh latar (mis. kembali ke tab) yang gagal sesaat tidak
      // mengosongkan data lama tahun yang sama dan tidak mengunci
      // aksi; data baru menggantikannya begitu berhasil terbaca.
      setHasil((lama) => lama.sumber === "supabase"
        && tahunBerhasilRef.current === tahunAnggaran ? lama : h);
    }).catch(() => {
      // ambilPengajuan sudah menangkap error; jaga-jaga agar refresh
      // gagal tidak pernah mengosongkan data lama.
    });
  }, [tahunAnggaran]);
  useEffect(() => {
    const refNomor = nomorPermintaan;
    muatUlang();
    const fokus = () => { if (document.visibilityState === "visible") muatUlang(); };
    window.addEventListener("focus", fokus);
    document.addEventListener("visibilitychange", fokus);
    return () => {
      refNomor.current++;
      window.removeEventListener("focus", fokus);
      document.removeEventListener("visibilitychange", fokus);
    };
  }, [muatUlang]);
  const setDaftar = useCallback((daftar: PengajuanRAB[]) => {
    setHasil((h) => ({ ...h, daftar }));
  }, []);
  return { ...hasil, muatUlang, setDaftar };
}
