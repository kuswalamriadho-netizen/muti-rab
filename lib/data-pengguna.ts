// Kelola Pengguna asli dari Supabase (tahap penyelesaian sistem).
//
// Daftar pengguna dibaca dari tabel pengguna (RLS: Bendahara membaca
// semua). Mengubah data profil dan aktif/nonaktif langsung ke tabel
// itu (kebijakan pengguna_bendahara_ubah). Menambah pengguna baru,
// reset kata sandi, dan ganti username lewat API route server-side
// /api/pengguna, karena
// membuat akun Supabase Auth butuh secret key yang tidak boleh ada
// di browser; secret key dibaca server dari .env.local laptop
// pemilik sistem (SUPABASE_SERVICE_ROLE_KEY, tanpa NEXT_PUBLIC_).
// Bila database belum terbaca, data contoh tampil berlabel jujur dan
// perubahan tidak diklaim tersimpan.

import { DAFTAR_BIDANG, pengguna as penggunaDummy } from "./data";
import { peranDariRoleDb, roleDbDariPeran, roleDbValid } from "./auth-logika";
import { supabase } from "./supabase";
import type { Bidang, Pengguna, Role } from "./types";

export type SumberDataPengguna = "memuat" | "supabase" | "dummy";

export interface HasilPengguna {
  daftar: Pengguna[];
  sumber: SumberDataPengguna;
}

export function labelSumberPengguna(sumber: SumberDataPengguna): string {
  if (sumber === "supabase") return "Data pengguna asli dari database Supabase";
  if (sumber === "memuat") return "Memuat data pengguna dari database…";
  return "Data pengguna contoh (database Supabase belum terhubung)";
}

interface BarisPengguna {
  id_pengguna: number;
  nip: string | null;
  nbm: string | null;
  nama: string;
  username: string;
  role: string;
  bidang: string | null;
  is_aktif: boolean;
}

function petakanBaris(b: BarisPengguna): Pengguna | null {
  if (!roleDbValid(b.role)) return null;
  return {
    idPengguna: b.id_pengguna,
    nip: b.nip ?? "-",
    nbm: b.nbm ?? "-",
    nama: b.nama,
    username: b.username,
    role: peranDariRoleDb(b.role),
    bidang:
      b.bidang && (DAFTAR_BIDANG as string[]).includes(b.bidang)
        ? (b.bidang as Bidang)
        : null,
    isAktif: b.is_aktif,
  };
}

export async function ambilPengguna(): Promise<HasilPengguna> {
  const cadangan: HasilPengguna = { daftar: penggunaDummy, sumber: "dummy" };
  if (!supabase) return cadangan;
  try {
    const { data: sesi } = await supabase.auth.getSession();
    if (!sesi.session) return cadangan;
    const { data, error } = await supabase
      .from("pengguna")
      .select("id_pengguna, nip, nbm, nama, username, role, bidang, is_aktif")
      .order("id_pengguna", { ascending: true });
    if (error || !data || data.length === 0) return cadangan;
    const daftar = (data as BarisPengguna[])
      .map(petakanBaris)
      .filter((p): p is Pengguna => p !== null);
    return daftar.length > 0 ? { daftar, sumber: "supabase" } : cadangan;
  } catch {
    return cadangan;
  }
}

async function idPenggunaLoginSendiri(): Promise<number | null> {
  if (!supabase) return null;
  const { data: sesi } = await supabase.auth.getSession();
  if (!sesi.session) return null;
  const { data } = await supabase
    .from("pengguna")
    .select("id_pengguna")
    .eq("auth_user_id", sesi.session.user.id)
    .maybeSingle();
  return data?.id_pengguna ?? null;
}

const PESAN_BELUM_SIAP =
  "Perubahan pengguna belum bisa disimpan ke database. Pastikan skrip " +
  "Kebijakan_Penyelesaian_MUTI-RAB.sql sudah dijalankan di SQL Editor " +
  "Supabase dan Anda masuk sebagai Bendahara, lalu coba lagi.";

export interface MasukanProfilPengguna {
  nama: string;
  nip: string;
  nbm: string;
  role: Role;
  bidang: Bidang | null; // hanya terisi untuk Waka
}

/** Perbarui data profil pengguna. Username diganti terpisah lewat
 *  gantiUsernamePengguna agar email internal akun Auth ikut berubah. */
export async function ubahProfilPengguna(
  idPengguna: number,
  masukan: MasukanProfilPengguna,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_BELUM_SIAP };
  try {
    // Bendahara tidak boleh menurunkan role akunnya sendiri, supaya
    // tidak terkunci dari akses pengelolaan pengguna.
    if (masukan.role !== "Bendahara" && idPengguna === (await idPenggunaLoginSendiri())) {
      return {
        berhasil: false,
        pesan:
          "Role akun Anda sendiri tidak bisa diturunkan dari Bendahara. " +
          "Minta Bendahara lain mengubahnya bila memang diperlukan.",
      };
    }
    const { data: berubah, error } = await supabase
      .from("pengguna")
      .update({
        nama: masukan.nama.trim(),
        nip: masukan.nip.trim() && masukan.nip.trim() !== "-" ? masukan.nip.trim() : null,
        nbm: masukan.nbm.trim() && masukan.nbm.trim() !== "-" ? masukan.nbm.trim() : null,
        role: roleDbDariPeran(masukan.role),
        bidang: masukan.role === "Waka" ? masukan.bidang : null,
      })
      .eq("id_pengguna", idPengguna)
      .select("id_pengguna");
    if (error) return { berhasil: false, pesan: PESAN_BELUM_SIAP };
    if (!berubah || berubah.length === 0) {
      return { berhasil: false, pesan: PESAN_BELUM_SIAP };
    }
    return {
      berhasil: true,
      pesan: `Data pengguna ${masukan.nama.trim()} diperbarui dan tersimpan di database.`,
    };
  } catch {
    return {
      berhasil: false,
      pesan: "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi.",
    };
  }
}

/** Aktifkan / nonaktifkan akun. Pengguna nonaktif ditolak login. */
export async function ubahAktifPengguna(
  pengguna: Pengguna,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_BELUM_SIAP };
  try {
    if (pengguna.isAktif && pengguna.idPengguna === (await idPenggunaLoginSendiri())) {
      return {
        berhasil: false,
        pesan: "Akun Anda sendiri tidak bisa dinonaktifkan. Minta Bendahara lain melakukannya bila memang diperlukan.",
      };
    }
    const { data: berubah, error } = await supabase
      .from("pengguna")
      .update({ is_aktif: !pengguna.isAktif })
      .eq("id_pengguna", pengguna.idPengguna)
      .select("id_pengguna");
    if (error) return { berhasil: false, pesan: PESAN_BELUM_SIAP };
    if (!berubah || berubah.length === 0) {
      return { berhasil: false, pesan: PESAN_BELUM_SIAP };
    }
    return {
      berhasil: true,
      pesan: pengguna.isAktif
        ? `Akun ${pengguna.nama} dinonaktifkan dan tersimpan di database. Akun ini tidak bisa login sampai diaktifkan kembali.`
        : `Akun ${pengguna.nama} diaktifkan kembali dan tersimpan di database.`,
    };
  } catch {
    return {
      berhasil: false,
      pesan: "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi.",
    };
  }
}

async function panggilApiPengguna(
  isi: Record<string, unknown>,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) {
    return {
      berhasil: false,
      pesan:
        "Sambungan ke database belum terpasang. Periksa file .env.local " +
        "(alamat Supabase dan publishable key), lalu muat ulang halaman ini.",
    };
  }
  try {
    const { data: sesi } = await supabase.auth.getSession();
    if (!sesi.session) {
      return {
        berhasil: false,
        pesan: "Sesi login sudah berakhir. Keluar lalu masuk lagi sebagai Bendahara.",
      };
    }
    const jawaban = await fetch("/api/pengguna", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sesi.session.access_token}`,
      },
      body: JSON.stringify(isi),
    });
    const data = (await jawaban.json().catch(() => null)) as {
      pesan?: string;
    } | null;
    if (!jawaban.ok) {
      return {
        berhasil: false,
        pesan: data?.pesan ?? "Permintaan ke server gagal. Coba lagi sebentar lagi.",
      };
    }
    return { berhasil: true, pesan: data?.pesan ?? "Berhasil." };
  } catch {
    return {
      berhasil: false,
      pesan: "Sambungan ke server terputus. Periksa koneksi internet, lalu coba lagi.",
    };
  }
}

export interface MasukanPenggunaBaru extends MasukanProfilPengguna {
  username: string;
  kataSandiAwal: string;
}

/** Buat akun Auth + baris pengguna baru lewat API route server-side. */
export function tambahPenggunaBaru(
  masukan: MasukanPenggunaBaru,
): Promise<{ berhasil: boolean; pesan: string }> {
  return panggilApiPengguna({
    aksi: "buat",
    nama: masukan.nama,
    nip: masukan.nip,
    nbm: masukan.nbm,
    username: masukan.username,
    role: roleDbDariPeran(masukan.role),
    bidang: masukan.role === "Waka" ? masukan.bidang : null,
    kataSandiAwal: masukan.kataSandiAwal,
  });
}

/** Reset kata sandi pengguna lewat API route server-side. */
export function resetKataSandiPengguna(
  idPengguna: number,
  kataSandiBaru: string,
): Promise<{ berhasil: boolean; pesan: string }> {
  return panggilApiPengguna({
    aksi: "reset",
    idPengguna,
    kataSandiBaru,
  });
}

/** Ganti username pengguna lewat API route server-side: email akun
 *  Auth dan kolom username tabel pengguna diubah sekaligus, kata
 *  sandi dan riwayat tetap karena akunnya sama. */
export function gantiUsernamePengguna(
  idPengguna: number,
  usernameBaru: string,
): Promise<{ berhasil: boolean; pesan: string }> {
  return panggilApiPengguna({
    aksi: "ganti-username",
    idPengguna,
    usernameBaru,
  });
}
