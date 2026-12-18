// Login sungguhan MUTI-RAB lewat Supabase Auth (tahap login).
//
// Alurnya: username yang diketik dipetakan ke email internal
// "<username>@muti-rab.local", masuk dengan signInWithPassword,
// lalu profil dibaca dari tabel pengguna berdasarkan auth_user_id.
// Profil harus ada, akun harus aktif, dan role profil harus cocok
// dengan dropdown Role yang dipilih; bila tidak, sesi ditutup lagi
// (signOut) dan pesan error Bahasa Indonesia dikembalikan ke form.
//
// Profil yang lolos disimpan di localStorage supaya header/AppShell
// menampilkan nama dan peran pengguna yang benar-benar login.
// Tahap ini belum memasang route guard: membuka halaman langsung
// tanpa profil tersimpan tetap menampilkan tampilan lama (fallback).

import {
  emailDariUsername,
  labelPeranProfil,
  peranDariRoleDb,
  roleCocok,
  roleDbValid,
  tujuanDariRoleDb,
  type ProfilLogin,
} from "./auth-logika";
import { supabase } from "./supabase";
import type { Role } from "./types";

export type { ProfilLogin, RoleDb } from "./auth-logika";
export { inisialDariNama, labelPeranProfil } from "./auth-logika";

const KUNCI_PROFIL = "muti-rab-profil-login";

export type HasilMasuk =
  | { berhasil: true; profil: ProfilLogin; tujuan: string }
  | { berhasil: false; pesan: string };

interface BarisPengguna {
  nama: string;
  username: string;
  role: string;
  bidang: string | null;
  nbm: string | null;
  is_aktif: boolean;
}

const PESAN_PROFIL_BELUM_TERHUBUNG =
  "Kata sandi benar, tetapi profil pengguna belum terhubung ke akun ini. " +
  "Pastikan skrip Data_Pengguna_Awal_MUTI-RAB.sql sudah dijalankan di Supabase " +
  "dan tabel pengguna sudah diekspos di Data API, lalu coba masuk lagi.";

/** Simpan profil login agar header menampilkan pengguna yang sebenarnya. */
export function simpanProfilLogin(profil: ProfilLogin): void {
  try {
    window.localStorage.setItem(KUNCI_PROFIL, JSON.stringify(profil));
  } catch {
    // Penyimpanan browser tidak tersedia: login tetap berhasil,
    // header memakai tampilan cadangan.
  }
}

/** Baca profil login tersimpan; null bila belum login / datanya rusak. */
export function ambilProfilLogin(): ProfilLogin | null {
  try {
    const mentah = window.localStorage.getItem(KUNCI_PROFIL);
    if (!mentah) return null;
    const data = JSON.parse(mentah) as Partial<ProfilLogin>;
    if (
      typeof data.nama !== "string" ||
      typeof data.username !== "string" ||
      !roleDbValid(data.role)
    ) {
      return null;
    }
    return {
      nama: data.nama,
      username: data.username,
      role: data.role,
      bidang: typeof data.bidang === "string" ? data.bidang : null,
      nbm: typeof data.nbm === "string" ? data.nbm : null,
    };
  } catch {
    return null;
  }
}

/** Hapus profil login tersimpan (dipakai saat Keluar / login ditolak). */
export function hapusProfilLogin(): void {
  try {
    window.localStorage.removeItem(KUNCI_PROFIL);
  } catch {
    // Abaikan: tidak ada yang perlu dibersihkan bila penyimpanan gagal.
  }
}

/** Tutup sesi Supabase dan bersihkan profil tersimpan. */
export async function keluar(): Promise<void> {
  hapusProfilLogin();
  if (!supabase) return;
  try {
    await supabase.auth.signOut();
  } catch {
    // Sesi lokal sudah dibersihkan; tetap kembali ke halaman login.
  }
}

/**
 * Masuk dengan username + kata sandi + Role yang dipilih.
 * Mengembalikan profil dan dashboard tujuan bila lolos semua
 * pemeriksaan, atau pesan error Bahasa Indonesia bila ditolak.
 */
export async function masuk(
  username: string,
  kataSandi: string,
  peranDipilih: Role,
): Promise<HasilMasuk> {
  if (!username.trim() || !kataSandi) {
    return { berhasil: false, pesan: "Username/NIP dan kata sandi wajib diisi." };
  }
  if (!supabase) {
    return {
      berhasil: false,
      pesan:
        "Sambungan ke database belum terpasang. Periksa file .env.local " +
        "(alamat Supabase dan publishable key), lalu muat ulang halaman ini.",
    };
  }

  const { data: sesi, error: errorMasuk } = await supabase.auth.signInWithPassword({
    email: emailDariUsername(username),
    password: kataSandi,
  });

  if (errorMasuk || !sesi.user) {
    const pesanAsli = (errorMasuk?.message ?? "").toLowerCase();
    if (pesanAsli.includes("invalid login credentials")) {
      return {
        berhasil: false,
        pesan: "Username atau kata sandi salah. Periksa kembali, lalu coba lagi.",
      };
    }
    if (pesanAsli.includes("email not confirmed")) {
      return {
        berhasil: false,
        pesan:
          "Akun ini belum terkonfirmasi di Supabase Auth. " +
          "Hubungi Bendahara/admin untuk mengaktifkan akunnya.",
      };
    }
    if (pesanAsli.includes("rate limit") || pesanAsli.includes("too many")) {
      return {
        berhasil: false,
        pesan: "Terlalu banyak percobaan masuk. Tunggu sebentar, lalu coba lagi.",
      };
    }
    return {
      berhasil: false,
      pesan:
        "Gagal masuk karena sambungan ke server bermasalah. " +
        "Periksa koneksi internet, lalu coba lagi.",
    };
  }

  // Kata sandi benar: sekarang profilnya yang menentukan boleh masuk.
  const { data: baris, error: errorProfil } = await supabase
    .from("pengguna")
    .select("nama, username, role, bidang, nbm, is_aktif")
    .eq("auth_user_id", sesi.user.id)
    .maybeSingle();

  const tolak = async (pesan: string): Promise<HasilMasuk> => {
    await keluar();
    return { berhasil: false, pesan };
  };

  if (errorProfil || !baris) {
    // Tabel pengguna belum diekspos di Data API, skrip data pengguna
    // awal belum dijalankan, atau profil akun ini memang belum ada.
    return tolak(PESAN_PROFIL_BELUM_TERHUBUNG);
  }

  const pengguna = baris as BarisPengguna;
  if (!roleDbValid(pengguna.role)) {
    return tolak(PESAN_PROFIL_BELUM_TERHUBUNG);
  }

  const profil: ProfilLogin = {
    nama: pengguna.nama,
    username: pengguna.username,
    role: pengguna.role,
    bidang: pengguna.bidang,
    nbm: pengguna.nbm,
  };

  if (!pengguna.is_aktif) {
    return tolak(
      "Akun ini sedang nonaktif. Hubungi Bendahara untuk mengaktifkannya kembali.",
    );
  }

  if (!roleCocok(profil.role, peranDipilih)) {
    return tolak(
      `Role yang dipilih tidak cocok dengan akun ini. Akun ${profil.username} ` +
        `terdaftar sebagai ${labelPeranProfil(profil)}, silakan pilih Role ` +
        `"${peranDariRoleDb(profil.role)}" lalu masuk lagi.`,
    );
  }

  simpanProfilLogin(profil);
  return { berhasil: true, profil, tujuan: tujuanDariRoleDb(profil.role) };
}
