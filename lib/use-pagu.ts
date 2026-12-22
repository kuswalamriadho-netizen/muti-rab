"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ambilPaguAnggaran, type HasilPagu } from "./data-pagu";

export function usePaguAnggaran(): HasilPagu & { segarkan: () => void } {
  const [hasil, setHasil] = useState<HasilPagu>({ daftar: [], sumber: "memuat" });
  const nomorPermintaan = useRef(0);
  const segarkan = useCallback(() => {
    const nomor = ++nomorPermintaan.current;
    ambilPaguAnggaran(true).then((h) => {
      if (nomorPermintaan.current === nomor) setHasil(h);
    });
  }, []);
  useEffect(() => {
    const nomor = ++nomorPermintaan.current;
    const refNomor = nomorPermintaan;
    ambilPaguAnggaran().then((h) => {
      if (nomorPermintaan.current === nomor) setHasil(h);
    });
    const fokus = () => { if (document.visibilityState === "visible") segarkan(); };
    window.addEventListener("focus", fokus);
    document.addEventListener("visibilitychange", fokus);
    return () => {
      refNomor.current++;
      window.removeEventListener("focus", fokus);
      document.removeEventListener("visibilitychange", fokus);
    };
  }, [segarkan]);
  return { ...hasil, segarkan };
}
