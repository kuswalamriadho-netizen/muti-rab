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
    ambilPaguAnggaran().then((h) => {
      if (nomorPermintaan.current === nomor) setHasil(h);
    });
    const fokus = () => segarkan();
    window.addEventListener("focus", fokus);
    return () => {
      nomorPermintaan.current++;
      window.removeEventListener("focus", fokus);
    };
  }, [segarkan]);
  return { ...hasil, segarkan };
}
