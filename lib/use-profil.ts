"use client";

// Hook profil login untuk komponen klien. Profil awal dibaca dari
// salinan localStorage yang disimpan saat login (dan disegarkan
// route guard AppShell dari database), supaya halaman Waka tahu
// bidang akun yang login tanpa hardcode bidang tertentu.

import { useEffect, useState } from "react";
import { ambilProfilLogin, periksaSesiLogin, type ProfilLogin } from "./auth";
import { DAFTAR_BIDANG } from "./data";
import type { Bidang } from "./types";

export function useProfilLogin(): ProfilLogin | null {
  const [profil, setProfil] = useState<ProfilLogin | null>(null);
  useEffect(() => {
    let aktif = true;
    setProfil(ambilProfilLogin());
    periksaSesiLogin().then((segar) => { if (aktif) setProfil(segar); });
    const fokus = () => periksaSesiLogin().then((segar) => {
      if (aktif) setProfil(segar);
    });
    window.addEventListener("focus", fokus);
    return () => { aktif = false; window.removeEventListener("focus", fokus); };
  }, []);
  return profil;
}

/**
 * Bidang Waka yang sedang login, atau null bila profil belum terbaca
 * / akun bukan Waka / bidangnya tidak dikenal. Halaman Waka memakai
 * ini untuk label, pagu, dan data contoh cadangan bidangnya sendiri.
 */
export function useBidangWaka(): Bidang | null {
  const profil = useProfilLogin();
  if (!profil || profil.role !== "waka" || !profil.bidang) return null;
  return (DAFTAR_BIDANG as string[]).includes(profil.bidang)
    ? (profil.bidang as Bidang)
    : null;
}
