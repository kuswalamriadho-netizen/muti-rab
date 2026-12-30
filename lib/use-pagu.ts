"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ambilPaguAnggaran, type HasilPagu } from "./data-pagu";

export interface HasilPaguHook extends HasilPagu {
  segarkan: () => void;
  /**
   * Penanda data basi: terisi bila refresh (fokus/segarkan) gagal
   * sesudah data asli pernah terbaca. Daftar lama tetap ditampilkan
   * (tidak dikosongkan), tetapi pemanggil bisa memberi tahu pengguna
   * bahwa angka yang tampil mungkin belum yang terbaru.
   */
  basi: string | null;
}

export function usePaguAnggaran(): HasilPaguHook {
  const [hasil, setHasil] = useState<HasilPagu>({ daftar: [], sumber: "memuat" });
  const [basi, setBasi] = useState<string | null>(null);
  const nomorPermintaan = useRef(0);
  const pernahTerbacaRef = useRef(false);
  const terapkan = useCallback((h: HasilPagu) => {
    if (h.sumber === "supabase") {
      pernahTerbacaRef.current = true;
      setBasi(null);
      setHasil(h);
      return;
    }
    // Refresh gagal sesudah data asli terbaca: pertahankan data
    // lama dan beri penanda basi, jangan kosongkan daftar/kunci
    // halaman hanya karena gangguan sesaat saat kembali ke tab.
    if (pernahTerbacaRef.current) {
      setBasi(
        "Data pagu terakhir gagal disegarkan dari database; angka " +
        "yang tampil adalah data terakhir yang berhasil dibaca dan " +
        "mungkin belum yang terbaru.");
      return;
    }
    setHasil(h);
  }, []);
  const segarkan = useCallback(() => {
    const nomor = ++nomorPermintaan.current;
    ambilPaguAnggaran(true).then((h) => {
      if (nomorPermintaan.current === nomor) terapkan(h);
    }).catch(() => {
      if (nomorPermintaan.current === nomor && pernahTerbacaRef.current)
        setBasi(
          "Data pagu terakhir gagal disegarkan dari database; angka " +
          "yang tampil adalah data terakhir yang berhasil dibaca dan " +
          "mungkin belum yang terbaru.");
    });
  }, [terapkan]);
  useEffect(() => {
    const nomor = ++nomorPermintaan.current;
    const refNomor = nomorPermintaan;
    ambilPaguAnggaran().then((h) => {
      if (nomorPermintaan.current === nomor) terapkan(h);
    }).catch(() => { /* ambilPaguAnggaran menangkap error sendiri */ });
    const fokus = () => { if (document.visibilityState === "visible") segarkan(); };
    window.addEventListener("focus", fokus);
    document.addEventListener("visibilitychange", fokus);
    return () => {
      refNomor.current++;
      window.removeEventListener("focus", fokus);
      document.removeEventListener("visibilitychange", fokus);
    };
  }, [segarkan, terapkan]);
  return { ...hasil, segarkan, basi };
}
