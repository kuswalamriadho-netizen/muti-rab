// Klien Supabase MUTI-RAB (publishable key; akses dijaga RLS).
// "Ingat saya" menentukan penyimpanan sesi: localStorage bila dicentang,
// sessionStorage bila tidak, sehingga sesi tidak hidup di komputer bersama
// sesudah tab/browser ditutup. Bendera dibaca adapter pada tiap operasi.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const KUNCI_INGAT_SAYA = "muti-rab-ingat-saya";
export function ingatSayaAktif(): boolean {
  try { return window.localStorage.getItem(KUNCI_INGAT_SAYA) === "1"; }
  catch { return false; }
}
export function aturIngatSaya(ingat: boolean): void {
  try {
    window.localStorage.setItem(KUNCI_INGAT_SAYA, ingat ? "1" : "0");
    if (!ingat) {
      // Bersihkan sisa sesi persisten lama sebelum login tanpa ingat saya.
      for (const kunci of Object.keys(window.localStorage)) {
        if (kunci.startsWith("sb-") && kunci.endsWith("-auth-token")) {
          window.localStorage.removeItem(kunci);
        }
      }
    }
  } catch { /* penyimpanan tidak tersedia */ }
}
const penyimpananSesi = {
  getItem(kunci: string): string | null {
    try {
      // Baca keduanya: bendera global dapat berubah oleh login di
      // tab lain; sesi tab ini tidak boleh tiba-tiba hilang.
      return window.localStorage.getItem(kunci)
        ?? window.sessionStorage.getItem(kunci);
    } catch { return null; }
  },
  setItem(kunci: string, nilai: string): void {
    try {
      const tujuan = ingatSayaAktif()
        ? window.localStorage : window.sessionStorage;
      const lain = ingatSayaAktif()
        ? window.sessionStorage : window.localStorage;
      tujuan.setItem(kunci, nilai);
      lain.removeItem(kunci);
    } catch { /* abaikan */ }
  },
  removeItem(kunci: string): void {
    try {
      window.localStorage.removeItem(kunci);
      window.sessionStorage.removeItem(kunci);
    } catch { /* abaikan */ }
  },
};

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const supabase: SupabaseClient | null =
  url && publishableKey
    ? createClient(url, publishableKey, {
        // Refresh token dikoordinasikan lib/auth.ts antar-tab
        // (kunci + BroadcastChannel). autoRefreshToken bawaan di
        // tiap tab dapat memakai refresh token lama yang sama
        // (terutama sessionStorage hasil duplikasi tab) sehingga
        // sesi sah tercabut dan pengguna keluar saat pindah tab.
        auth: { storage: penyimpananSesi, persistSession: true,
          autoRefreshToken: false, detectSessionInUrl: false },
      })
    : null;

/** Ambil semua baris melewati batas PostgREST dengan pagination range. */
export async function ambilSemuaBaris<T>(
  // Builder PostgREST generiknya tidak selalu menyimpulkan baris T;
  // hasil runtime tetap diperiksa error/data di bawah.
  buatQuery: (dari: number, sampai: number) => PromiseLike<{
    data: unknown; error: unknown;
  }>,
  ukuranHalaman = 500,
): Promise<{ data: T[] | null; error: unknown }> {
  const semua: T[] = [];
  for (let dari = 0; ; dari += ukuranHalaman) {
    const { data, error } = await buatQuery(dari, dari + ukuranHalaman - 1);
    if (error || !data) return { data: null, error: error ?? new Error("kosong") };
    semua.push(...(data as T[]));
    if ((data as T[]).length < ukuranHalaman) return { data: semua, error: null };
  }
}
