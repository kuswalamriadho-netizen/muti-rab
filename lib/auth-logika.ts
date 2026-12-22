// Logika murni tahap login MUTI-RAB (tanpa sambungan Supabase),
// dipisah supaya pemetaan username dan pencocokan role bisa diuji
// tanpa kredensial asli.
//
// Login tetap Username/NIP sesuai desain, tanpa pilihan Role:
// role ditentukan dari tabel pengguna berdasarkan akun yang login
// (authorization), bukan dipilih/dipalsukan dari form. Di belakang
// layar, username dipetakan ke email internal Supabase Auth
// "<username>@muti-rab.local".

import type { Role } from "./types";

/** Nilai role persis seperti tersimpan di tabel pengguna (database). */
export type RoleDb = "admin" | "bendahara" | "waka" | "staf_guru" | "kepala_sekolah";

/** Profil pengguna yang benar-benar login, dibaca dari tabel pengguna. */
export interface ProfilLogin {
  nama: string;
  username: string;
  role: RoleDb;
  bidang: string | null; // hanya terisi untuk Waka
  nbm: string | null;
  wajibGantiSandi?: boolean;
}

export const DOMAIN_EMAIL_INTERNAL = "muti-rab.local";

/**
 * Username yang diketik -> email internal Supabase Auth.
 * Spasi pinggir dibuang dan huruf dijadikan kecil. "bendahara"
 * maupun "bendahara@muti-rab.local" sama-sama diterima: domain
 * internal yang ikut diketik dibuang dulu, lalu dipasang lagi.
 * Email domain lain dipakai apa adanya.
 */
export function emailDariUsername(username: string): string {
  let bersih = username.trim().toLowerCase();
  if (!bersih) return "";
  const akhiranInternal = `@${DOMAIN_EMAIL_INTERNAL}`;
  if (bersih.endsWith(akhiranInternal)) {
    bersih = bersih.slice(0, -akhiranInternal.length);
  }
  if (!bersih) return "";
  return bersih.includes("@") ? bersih : `${bersih}@${DOMAIN_EMAIL_INTERNAL}`;
}

/** Role database -> label peran untuk tampilan. */
export function peranDariRoleDb(role: RoleDb): Role {
  switch (role) {
    case "admin":
      return "Admin";
    case "bendahara":
      return "Bendahara";
    case "waka":
      return "Waka";
    case "staf_guru":
      return "Staf/Guru";
    case "kepala_sekolah":
      return "Kepala Sekolah";
  }
}

/** Label peran tampilan -> role database (dipakai Kelola Pengguna). */
export function roleDbDariPeran(peran: Role): RoleDb {
  switch (peran) {
    case "Admin":
      return "admin";
    case "Bendahara":
      return "bendahara";
    case "Waka":
      return "waka";
    case "Staf/Guru":
      return "staf_guru";
    case "Kepala Sekolah":
      return "kepala_sekolah";
  }
}

/** Dashboard tujuan setelah login berhasil, mengikuti role profil. */
export function tujuanDariRoleDb(role: RoleDb): string {
  switch (role) {
    case "admin":
      return "/admin";
    case "bendahara":
      return "/bendahara";
    case "waka":
      return "/waka";
    case "staf_guru":
      return "/staf";
    case "kepala_sekolah":
      return "/kepala-sekolah";
  }
}

/**
 * Label peran untuk header: Waka disebut beserta bidangnya
 * (mis. "Waka Humas"), peran lain cukup nama perannya.
 */
export function labelPeranProfil(profil: ProfilLogin): string {
  if (profil.role === "waka" && profil.bidang) return `Waka ${profil.bidang}`;
  return peranDariRoleDb(profil.role);
}

/** Inisial lingkaran avatar dari nama, mis. "Isdarita, S.M." -> "IS". */
export function inisialDariNama(nama: string): string {
  const kata = nama
    .replace(/[^A-Za-zÀ-ÿ\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (kata.length === 0) return "?";
  if (kata.length === 1) return kata[0].slice(0, 2).toUpperCase();
  return (kata[0][0] + kata[1][0]).toUpperCase();
}

/** Memastikan nilai role dari database termasuk lima role yang dikenal. */
export function roleDbValid(nilai: unknown): nilai is RoleDb {
  return (
    nilai === "admin" ||
    nilai === "bendahara" ||
    nilai === "waka" ||
    nilai === "staf_guru" ||
    nilai === "kepala_sekolah"
  );
}

/**
 * Token perlu disegarkan bila diterbitkan sebelum penanda
 * sesi_berlaku_sejak. Ini terjadi sesudah ganti kata sandi awal:
 * tandai_sandi_diganti memajukan penanda ke waktu ganti, sedangkan
 * iat token yang sedang dipakai lebih lama, sehingga RLS
 * role_saat_ini() menjadi null dan Admin hanya melihat profilnya
 * sendiri. Token hasil refresh diterbitkan sesudah penanda.
 */
export function sesiPerluDisegarkan(
  iatToken: number | null | undefined,
  sesiBerlakuSejak: string | null | undefined,
): boolean {
  if (!iatToken || !sesiBerlakuSejak) return false;
  const penanda = Date.parse(sesiBerlakuSejak);
  if (Number.isNaN(penanda)) return false;
  return iatToken < Math.floor(penanda / 1000);
}

/**
 * Token perlu disegarkan terkoordinasi bila masa berlakunya
 * tinggal <= 90 detik (atau sudah lewat). expiresAt dalam detik
 * epoch seperti Session.expires_at Supabase.
 */
export function tokenPerluDisegarkan(
  expiresAt: number | null | undefined,
  sekarangDetik: number,
): boolean {
  if (!expiresAt) return true;
  return expiresAt - sekarangDetik <= 90;
}

/** Ambil iat (detik) dari JWT tanpa memverifikasi tanda tangan. */
export function iatDariToken(token: string): number | null {
  try {
    const bagian = token.split(".")[1];
    if (!bagian) return null;
    const json = atob(bagian.replace(/-/g, "+").replace(/_/g, "/"));
    const iat = (JSON.parse(json) as { iat?: unknown }).iat;
    return typeof iat === "number" ? iat : null;
  } catch {
    return null;
  }
}

/** Siaran keluar tab lama tidak boleh membunuh login yang lebih baru. */
export function siaranKeluarBerlaku(
  expiresPesan: number | null | undefined,
  expiresSendiri: number | null | undefined,
): boolean {
  if (!expiresSendiri) return true;
  if (!expiresPesan) return false;
  return expiresSendiri <= expiresPesan;
}
