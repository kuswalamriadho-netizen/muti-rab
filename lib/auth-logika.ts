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

/**
 * Identitas sesi dari klaim JWT (tanpa memverifikasi tanda tangan;
 * verifikasi tetap dilakukan Supabase Auth dan database). Dipakai
 * hanya untuk membedakan sesi lama dan sesi baru saat ganti akun,
 * bukan untuk memberi izin.
 */
export interface IdentitasSesi {
  userId: string | null;
  sessionId: string | null;
  iat: number | null;
  expiresAt: number | null;
}
export function identitasDariToken(
  token: string | null | undefined,
): IdentitasSesi {
  const kosong: IdentitasSesi = {
    userId: null, sessionId: null, iat: null, expiresAt: null,
  };
  if (!token) return kosong;
  try {
    const bagian = token.split(".")[1];
    if (!bagian) return kosong;
    const json = atob(bagian.replace(/-/g, "+").replace(/_/g, "/"));
    const klaim = JSON.parse(json) as {
      sub?: unknown; session_id?: unknown; iat?: unknown; exp?: unknown;
    };
    return {
      userId: typeof klaim.sub === "string" ? klaim.sub : null,
      sessionId: typeof klaim.session_id === "string"
        ? klaim.session_id : null,
      iat: typeof klaim.iat === "number" ? klaim.iat : null,
      expiresAt: typeof klaim.exp === "number" ? klaim.exp : null,
    };
  } catch {
    return kosong;
  }
}

/** Dua identitas menunjuk sesi login yang sama persis. */
export function sesiSama(
  a: IdentitasSesi | null | undefined,
  b: IdentitasSesi | null | undefined,
): boolean {
  if (!a || !b) return false;
  if (a.sessionId && b.sessionId) return a.sessionId === b.sessionId;
  return Boolean(a.userId && b.userId && a.userId === b.userId
    && a.iat && b.iat && a.iat === b.iat);
}

/**
 * Siaran keluar hanya berlaku untuk sesi yang sama persis dengan
 * sesi yang dikeluarkan. Membandingkan expires_at saja tidak cukup:
 * token akun lama yang baru disegarkan dapat kedaluwarsa lebih
 * lambat daripada token login akun baru, sehingga siaran keluar
 * lama ikut membunuh login baru dan dashboard menampilkan 401.
 */
export function siaranKeluarUntukSesiIni(
  pesan: IdentitasSesi | null | undefined,
  sesiSendiri: IdentitasSesi | null | undefined,
): boolean {
  if (!sesiSendiri?.userId && !sesiSendiri?.sessionId) return true;
  return sesiSama(pesan, sesiSendiri);
}

/**
 * Siaran sesi baru (login/refresh tab lain) diterapkan bila belum
 * ada sesi, atau sesinya berbeda dan tidak lebih lama dari sesi
 * sekarang. Login ganti akun pada detik yang sama (iat sama)
 * tetap diterapkan; siaran lama yang tertunda (iat lebih kecil)
 * tidak boleh menimpa login yang lebih baru.
 */
export function siaranSesiBaruDiterapkan(
  pesan: IdentitasSesi | null | undefined,
  sesiSendiri: IdentitasSesi | null | undefined,
): boolean {
  if (!pesan?.userId && !pesan?.sessionId) return false;
  if (!sesiSendiri?.userId && !sesiSendiri?.sessionId) return true;
  if (sesiSama(pesan, sesiSendiri)) return false;
  if (pesan.iat && sesiSendiri.iat) return pesan.iat >= sesiSendiri.iat;
  return true;
}

/**
 * Penulisan sesi ke storage ditolak bila isinya sesi berbeda yang
 * lebih lama dari sesi tersimpan (hasil refresh akun lama yang
 * selesai sesudah login akun baru). Sesi yang sama (refresh token
 * berotasi) dan login baru (iat sama/lebih baru) tetap ditulis.
 */
export function penulisanSesiBoleh(
  masuk: IdentitasSesi | null | undefined,
  tersimpan: IdentitasSesi | null | undefined,
): boolean {
  if (!tersimpan?.userId && !tersimpan?.sessionId) return true;
  if (!masuk?.userId && !masuk?.sessionId) return true;
  if (sesiSama(masuk, tersimpan)) return true;
  if (masuk.iat && tersimpan.iat) return masuk.iat >= tersimpan.iat;
  return true;
}

/**
 * Penghapusan sesi tersimpan hanya boleh bila disengaja (klik
 * Keluar / pembersihan sesi tidak sah oleh guard) atau sesi
 * tersimpan memang sudah kedaluwarsa. Pembersihan internal
 * library sesudah refresh akun lama gagal tidak boleh menghapus
 * sesi login akun baru yang masih berlaku; sesi yang dicabut
 * tetap ditolak getUser()/sesi_saya_sah() di guard.
 */
export function penghapusanSesiBoleh(
  disengaja: boolean,
  tersimpan: IdentitasSesi | null | undefined,
  sekarangDetik: number,
): boolean {
  if (disengaja) return true;
  if (!tersimpan?.expiresAt) return true;
  return tersimpan.expiresAt <= sekarangDetik;
}

/**
 * Keputusan guard halaman dalam dari hasil pemeriksaan sesi.
 * Klik Keluar yang disengaja bukan sesi tidak sah: selama proses
 * keluar berjalan, event SIGNED_OUT dan pemeriksaan yang selesai
 * terlambat harus diabaikan supaya kartu 401 tidak sempat muncul
 * sebelum halaman masuk terbuka. Tanpa klik Keluar, sesi yang
 * kedaluwarsa/dicabut/nonaktif ("tidak-sah") tetap 401.
 */
export function tindakanGuard(
  hasil: "sah" | "tidak-sah" | "gangguan",
  keluarDisengaja: boolean,
): "abaikan" | "401" | "coba-lagi" | "lanjut" {
  if (keluarDisengaja) return "abaikan";
  if (hasil === "tidak-sah") return "401";
  if (hasil === "gangguan") return "coba-lagi";
  return "lanjut";
}

/** Batas tunggu pemeriksaan sesi awal sebelum guard menampilkan
 *  pesan sambungan + tombol Coba Lagi (bukan "Memeriksa…" selamanya). */
export const BATAS_GANGGUAN_GUARD_MS = 10_000;
/** Batas tunggu sign-out saat Keluar; lewat batas ini pengguna
 *  tetap diarahkan ke halaman masuk dan token lokal dibersihkan. */
export const BATAS_KELUAR_MS = 5_000;

/**
 * Pesan gangguan guard hanya tampil bila pemeriksaan awal belum
 * pernah berhasil (halaman yang sudah terbuka dipertahankan saat
 * gangguan sesaat) dan pengguna tidak sedang klik Keluar.
 */
export function perluTampilGangguanGuard(
  mulaiMs: number | null | undefined,
  sekarangMs: number,
  sudahDiizinkan: boolean,
  keluarDisengaja: boolean,
): boolean {
  if (sudahDiizinkan || keluarDisengaja || !mulaiMs) return false;
  return sekarangMs - mulaiMs >= BATAS_GANGGUAN_GUARD_MS;
}

/**
 * Token tersimpan hanya boleh dihapus paksa (mis. sign-out macet)
 * bila isinya sesi yang sama persis dengan sesi yang dikeluarkan.
 * Sesi login akun baru yang muncul di tengah proses keluar tidak
 * boleh ikut terhapus.
 */
export function sesiTersimpanPerluDihapus(
  identitasKeluar: IdentitasSesi | null | undefined,
  tersimpan: IdentitasSesi | null | undefined,
): boolean {
  if (!tersimpan?.userId && !tersimpan?.sessionId) return false;
  return sesiSama(identitasKeluar, tersimpan);
}

/**
 * Hasil akhir ganti kata sandi sesudah server menerima sandi baru.
 * Kegagalan keluar otomatis sesudahnya bukan kegagalan ganti sandi:
 * pengguna harus masuk lagi dengan sandi baru, bukan mengulang
 * ganti sandi dengan sandi lama.
 */
export function hasilSetelahSandiBerhasil(
  keluarBerhasil: boolean,
  pesanServer?: string,
): { berhasil: true; pesan: string; tujuan: string; keluarGagal: boolean } {
  if (keluarBerhasil) {
    return {
      berhasil: true,
      pesan: pesanServer ?? "Kata sandi berhasil diganti. Masuk lagi.",
      tujuan: "/",
      keluarGagal: false,
    };
  }
  return {
    berhasil: true,
    pesan:
      "Kata sandi berhasil diganti, tetapi keluar otomatis gagal. " +
      "Klik Keluar atau tutup tab ini, lalu masuk lagi dengan kata sandi baru.",
    tujuan: "/",
    keluarGagal: true,
  };
}
