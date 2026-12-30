// Klien Supabase MUTI-RAB (publishable key; akses dijaga RLS).
// "Ingat saya" menentukan penyimpanan sesi: localStorage bila dicentang,
// sessionStorage bila tidak, sehingga sesi tidak hidup di komputer bersama
// sesudah tab/browser ditutup. Bendera dibaca adapter pada tiap operasi.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  identitasDariToken, penghapusanSesiBoleh, penulisanSesiBoleh,
  sesiTersimpanPerluDihapus, type IdentitasSesi,
} from "./auth-logika";

export const KUNCI_INGAT_SAYA = "muti-rab-ingat-saya";
export function ingatSayaAktif(): boolean {
  try { return window.localStorage.getItem(KUNCI_INGAT_SAYA) === "1"; }
  catch { return false; }
}
/**
 * Tetapkan pilihan ingat saya. Hanya dipanggil sesudah sign-in
 * berhasil (lib/auth.ts): memanggilnya sebelum login membuat login
 * yang gagal ikut menghapus sesi ingat-saya yang masih sah.
 * Pemanggil memasang ulang sesi hasil sign-in sesudahnya agar
 * token tersimpan di storage yang sesuai pilihan baru.
 */
export function aturIngatSaya(ingat: boolean): void {
  try {
    window.localStorage.setItem(KUNCI_INGAT_SAYA, ingat ? "1" : "0");
    if (!ingat) {
      // Bersihkan sisa sesi persisten lama; sesi login baru
      // dipasang ulang pemanggil ke sessionStorage sesudah ini.
      for (const kunci of Object.keys(window.localStorage)) {
        if (kunci.startsWith("sb-") && kunci.endsWith("-auth-token")) {
          window.localStorage.removeItem(kunci);
        }
      }
    }
  } catch { /* penyimpanan tidak tersedia */ }
}

// Penghapusan sesi yang disengaja (klik Keluar, atau guard
// membersihkan sesi yang terbukti tidak sah) ditandai lebih dulu.
// Tanpa tanda ini, pembersihan internal library sesudah operasi
// akun lama gagal (refresh sesi lama, pemulihan sesi kedaluwarsa)
// tidak boleh menghapus sesi login akun baru yang masih berlaku:
// itulah yang membuat dashboard langsung 401 sesudah ganti akun.
// Sesi yang dicabut/nonaktif tetap ditolak getUser() dan
// sesi_saya_sah() di guard, jadi tanda ini tidak melemahkan
// keamanan; ia hanya menentukan siapa yang boleh menghapus.
let penghapusanDisengajaSampai = 0;
export function tandaiPenghapusanSesiDisengaja(): void {
  penghapusanDisengajaSampai = Date.now() + 30_000;
}
export function akhiriPenghapusanSesiDisengaja(): void {
  penghapusanDisengajaSampai = 0;
}
function penghapusanDisengaja(): boolean {
  return Date.now() < penghapusanDisengajaSampai;
}

/** Identitas sesi dari isi storage Supabase (JSON sesi), bila ada. */
function identitasDariIsiStorage(
  isi: string | null,
): IdentitasSesi | null {
  if (!isi) return null;
  try {
    const sesi = JSON.parse(isi) as { access_token?: unknown };
    if (typeof sesi.access_token !== "string") return null;
    return identitasDariToken(sesi.access_token);
  } catch {
    return null;
  }
}
function kunciSesiUtama(kunci: string): boolean {
  return kunci.startsWith("sb-") && kunci.endsWith("-auth-token");
}

const penyimpananSesi = {
  getItem(kunci: string): string | null {
    try {
      // Storage utama mengikuti bendera ingat saya; storage lain
      // hanya cadangan bila utama kosong (bendera global dapat
      // berubah oleh login di tab lain). Membaca localStorage
      // lebih dulu tanpa syarat membuat sesi akun lama yang
      // persisten menutupi sesi akun baru di sessionStorage.
      const utama = ingatSayaAktif()
        ? window.localStorage : window.sessionStorage;
      const cadangan = ingatSayaAktif()
        ? window.sessionStorage : window.localStorage;
      return utama.getItem(kunci) ?? cadangan.getItem(kunci);
    } catch { return null; }
  },
  setItem(kunci: string, nilai: string): void {
    try {
      if (kunciSesiUtama(kunci)) {
        const tersimpan = identitasDariIsiStorage(
          window.localStorage.getItem(kunci)
          ?? window.sessionStorage.getItem(kunci));
        const masuk = identitasDariIsiStorage(nilai);
        // Hasil refresh akun lama yang selesai sesudah login akun
        // baru tidak boleh menimpa sesi baru di storage.
        if (!penulisanSesiBoleh(masuk, tersimpan)) return;
      }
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
      if (kunciSesiUtama(kunci)) {
        const isiLocal = window.localStorage.getItem(kunci);
        const isiSession = window.sessionStorage.getItem(kunci);
        const sekarang = Math.floor(Date.now() / 1000);
        // Hapus per storage: sesi yang masih berlaku hanya dihapus
        // bila disengaja; sesi kedaluwarsa boleh dibersihkan.
        // Menghapus kedua storage tanpa syarat membuat signOut
        // sesi lama di satu tab ikut menghapus login baru tab lain.
        if (penghapusanSesiBoleh(penghapusanDisengaja(),
          identitasDariIsiStorage(isiLocal), sekarang)) {
          window.localStorage.removeItem(kunci);
        }
        if (penghapusanSesiBoleh(penghapusanDisengaja(),
          identitasDariIsiStorage(isiSession), sekarang)) {
          window.sessionStorage.removeItem(kunci);
        }
        return;
      }
      window.localStorage.removeItem(kunci);
      window.sessionStorage.removeItem(kunci);
    } catch { /* abaikan */ }
  },
};

/**
 * Identitas sesi yang tersimpan di storage, dibaca langsung tanpa
 * getSession() supaya tidak memicu refresh token akun lama.
 */
export function bacaIdentitasSesiTersimpan(): IdentitasSesi | null {
  try {
    const urutan = ingatSayaAktif()
      ? [window.localStorage, window.sessionStorage]
      : [window.sessionStorage, window.localStorage];
    for (const storage of urutan) {
      for (const kunci of Object.keys(storage)) {
        if (!kunciSesiUtama(kunci)) continue;
        const identitas = identitasDariIsiStorage(storage.getItem(kunci));
        if (identitas?.userId || identitas?.sessionId) return identitas;
      }
    }
  } catch { /* storage tidak tersedia */ }
  return null;
}

/**
 * Hapus token tersimpan hanya bila isinya sesi yang sama persis
 * dengan sesi yang dikeluarkan. Dipakai saat sign-out macet/gagal
 * (timeout Keluar) supaya token sesi itu tidak tertinggal, tanpa
 * menghapus sesi login akun baru yang muncul di tengah proses.
 */
export function hapusSesiTersimpanBilaSama(
  identitasKeluar: IdentitasSesi | null,
): void {
  try {
    for (const storage of [window.localStorage, window.sessionStorage]) {
      for (const kunci of Object.keys(storage)) {
        if (!kunciSesiUtama(kunci)) continue;
        const tersimpan = identitasDariIsiStorage(storage.getItem(kunci));
        if (sesiTersimpanPerluDihapus(identitasKeluar, tersimpan)) {
          storage.removeItem(kunci);
        }
      }
    }
  } catch { /* storage tidak tersedia */ }
}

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
