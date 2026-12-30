// Kelola Pengguna asli dari Supabase (tahap penyelesaian sistem).
//
// Daftar pengguna dibaca dari tabel pengguna (RLS: Admin membaca
// semua sesudah SQL 23). Semua perubahan profil, aktif/nonaktif,
// menambah pengguna baru,
// reset kata sandi, dan ganti username lewat API route server-side
// /api/pengguna, karena
// membuat akun Supabase Auth butuh secret key yang tidak boleh ada
// di browser; secret key dibaca server dari .env.local laptop
// pemilik sistem (SUPABASE_SERVICE_ROLE_KEY, tanpa NEXT_PUBLIC_).
// Bila database belum terbaca, data contoh tampil berlabel jujur dan
// perubahan tidak diklaim tersimpan.

import { DAFTAR_BIDANG } from "./data";
import { peranDariRoleDb, roleDbDariPeran, roleDbValid } from "./auth-logika";
import { ambilSemuaBaris, supabase } from "./supabase";
import { ambilTokenAksesSegarTerkoordinasi } from "./auth";
import type { Bidang, Pengguna, Role } from "./types";

export type SumberDataPengguna = "memuat" | "supabase" | "dummy";

export interface HasilPengguna {
  daftar: Pengguna[];
  sumber: SumberDataPengguna;
}

export function labelSumberPengguna(sumber: SumberDataPengguna): string {
  if (sumber === "supabase") return "Data pengguna asli dari database Supabase";
  if (sumber === "memuat") return "Memuat data pengguna dari database…";
  return "Data pengguna belum bisa dibaca dari database; aksi dinonaktifkan";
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

function petakanBaris(b: BarisPengguna): Pengguna {
  if (!roleDbValid(b.role)) throw new Error(`Role pengguna tidak dikenal: ${b.role}`);
  if (b.role === "waka" && !(DAFTAR_BIDANG as string[]).includes(b.bidang ?? ""))
    throw new Error("Bidang Waka tidak dikenal.");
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
  const cadangan: HasilPengguna = { daftar: [], sumber: "dummy" };
  if (!supabase) return cadangan;
  try {
    const token = await ambilTokenAksesSegarTerkoordinasi();
    if (!token) return cadangan;
    const { data, error } = await ambilSemuaBaris((dari, sampai) => supabase!
      .from("pengguna")
      .select("id_pengguna, nip, nbm, nama, username, role, bidang, is_aktif")
      .order("id_pengguna", { ascending: true }).range(dari, sampai));
    if (error || !data) return cadangan;
    const daftar = (data as BarisPengguna[]).map(petakanBaris);
    return { daftar, sumber: "supabase" };
  } catch { return cadangan; }
}


export interface MasukanProfilPengguna {
  nama: string;
  nip: string;
  nbm: string;
  role: Role;
  bidang: Bidang | null; // hanya terisi untuk Waka
}

/** Perbarui profil lewat API server (validasi + audit + cabut sesi). */
export function ubahProfilPengguna(
  idPengguna: number, masukan: MasukanProfilPengguna,
): Promise<{ berhasil: boolean; pesan: string }> {
  return panggilApiPengguna({
    aksi: "ubah-profil", idPengguna, nama: masukan.nama,
    nip: masukan.nip, nbm: masukan.nbm,
    role: roleDbDariPeran(masukan.role),
    bidang: masukan.role === "Waka" ? masukan.bidang : null,
  });
}

/** Aktif/nonaktif lewat API server (ban Auth + cabut sesi + audit). */
export function ubahAktifPengguna(
  pengguna: Pengguna,
): Promise<{ berhasil: boolean; pesan: string }> {
  return panggilApiPengguna({ aksi: "ubah-aktif", idPengguna: pengguna.idPengguna, isAktifSaatIni: pengguna.isAktif });
}

async function panggilApiPengguna(
  isi: Record<string, unknown>,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) {
    return {
      berhasil: false,
      pesan:
        "Sambungan ke database belum terpasang. Hubungi Admin, lalu muat ulang halaman ini.",
    };
  }
  try {
    const token = await ambilTokenAksesSegarTerkoordinasi();
    if (!token) {
      return {
        berhasil: false,
        pesan: "Sesi login sudah berakhir. Keluar lalu masuk lagi sebagai Admin.",
      };
    }
    const jawaban = await fetch("/api/pengguna", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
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
