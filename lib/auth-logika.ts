// Logika murni tahap login MUTI-RAB (tanpa sambungan Supabase),
// dipisah supaya pemetaan username dan pencocokan role bisa diuji
// tanpa kredensial asli.
//
// Keputusan 18 Des 2026: login tetap Username/NIP sesuai desain,
// dropdown Role di bawah Kata Sandi tetap ada. Di belakang layar,
// username dipetakan ke email internal Supabase Auth
// "<username>@muti-rab.local".

import type { Role } from "./types";

/** Nilai role persis seperti tersimpan di tabel pengguna (database). */
export type RoleDb = "bendahara" | "waka" | "staf_guru" | "kepala_sekolah";

/** Profil pengguna yang benar-benar login, dibaca dari tabel pengguna. */
export interface ProfilLogin {
  nama: string;
  username: string;
  role: RoleDb;
  bidang: string | null; // hanya terisi untuk Waka
  nbm: string | null;
}

export const DOMAIN_EMAIL_INTERNAL = "muti-rab.local";

/**
 * Username yang diketik -> email internal Supabase Auth.
 * Spasi pinggir dibuang dan huruf dijadikan kecil. Bila pengguna
 * mengetik email lengkap (mengandung "@"), dipakai apa adanya.
 */
export function emailDariUsername(username: string): string {
  const bersih = username.trim().toLowerCase();
  if (!bersih) return "";
  return bersih.includes("@") ? bersih : `${bersih}@${DOMAIN_EMAIL_INTERNAL}`;
}

/** Role database -> label peran pada dropdown Role / tampilan. */
export function peranDariRoleDb(role: RoleDb): Role {
  switch (role) {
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

/** Label peran dropdown Role -> role database. */
export function roleDbDariPeran(peran: Role): RoleDb {
  switch (peran) {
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

/** Apakah role akun cocok dengan Role yang dipilih di form login? */
export function roleCocok(roleAkun: RoleDb, peranDipilih: Role): boolean {
  return roleAkun === roleDbDariPeran(peranDipilih);
}

/** Dashboard tujuan setelah login berhasil, mengikuti role profil. */
export function tujuanDariRoleDb(role: RoleDb): string {
  switch (role) {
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

/** Memastikan nilai role dari database termasuk empat role yang dikenal. */
export function roleDbValid(nilai: unknown): nilai is RoleDb {
  return (
    nilai === "bendahara" ||
    nilai === "waka" ||
    nilai === "staf_guru" ||
    nilai === "kepala_sekolah"
  );
}
