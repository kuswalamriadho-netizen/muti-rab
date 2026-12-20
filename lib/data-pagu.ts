// Data pagu anggaran asli dari Supabase (tahap backend pertama).
// Mengambil tabel pagu_anggaran tahun anggaran berjalan. Query yang
// berhasil tetapi kosong adalah keadaan asli (pagu belum ditetapkan)
// dan ditampilkan apa adanya berlabel database; data contoh dari
// lib/data.ts hanya cadangan bila Supabase belum terhubung/error.

import { DAFTAR_BIDANG, TAHUN_ANGGARAN, paguAnggaran as paguDummy } from "./data";
import { supabase } from "./supabase";
import type { Bidang, PaguAnggaran } from "./types";

export type SumberDataPagu = "supabase" | "dummy";

export interface HasilPagu {
  daftar: PaguAnggaran[];
  sumber: SumberDataPagu;
}

interface BarisPagu {
  id_pagu: number;
  tahun_anggaran: string;
  bidang: string;
  jumlah_pagu: number | string;
  total_terpakai: number | string;
  sisa_pagu: number | string;
}

const CADANGAN: HasilPagu = { daftar: paguDummy, sumber: "dummy" };

let janjiPagu: Promise<HasilPagu> | null = null;

export function ambilPaguAnggaran(paksaMuatUlang = false): Promise<HasilPagu> {
  if (paksaMuatUlang) janjiPagu = null;
  janjiPagu ??= (async () => {
    if (!supabase) return CADANGAN;
    try {
      const { data, error } = await supabase
        .from("pagu_anggaran")
        .select("id_pagu, tahun_anggaran, bidang, jumlah_pagu, total_terpakai, sisa_pagu")
        .eq("tahun_anggaran", TAHUN_ANGGARAN)
        .order("id_pagu", { ascending: true });
      if (error || !data) return CADANGAN;
      const daftar = (data as BarisPagu[])
        .filter((b) => (DAFTAR_BIDANG as string[]).includes(b.bidang))
        .map((b) => ({
          idPagu: b.id_pagu,
          tahunAnggaran: b.tahun_anggaran,
          bidang: b.bidang as Bidang,
          jumlahPagu: Number(b.jumlah_pagu),
          totalTerpakai: Number(b.total_terpakai),
          sisaPagu: Number(b.sisa_pagu),
        }));
      return { daftar, sumber: "supabase" as const };
    } catch {
      return CADANGAN;
    }
  })();
  return janjiPagu;
}

export function totalDari(daftar: PaguAnggaran[]) {
  return {
    totalPagu: daftar.reduce((s, p) => s + p.jumlahPagu, 0),
    totalTerpakai: daftar.reduce((s, p) => s + p.totalTerpakai, 0),
    totalSisaPagu: daftar.reduce((s, p) => s + p.sisaPagu, 0),
  };
}

export function paguBidangDari(
  daftar: PaguAnggaran[],
  bidang: Bidang,
  sumber: SumberDataPagu = "dummy",
): PaguAnggaran {
  const ada = daftar.find((p) => p.bidang === bidang);
  if (ada) return ada;
  if (sumber === "supabase") {
    // Bidang ini belum ditetapkan pagunya di database: tampil nol
    // (idPagu 0), bukan angka contoh bidang itu.
    return {
      idPagu: 0,
      tahunAnggaran: TAHUN_ANGGARAN,
      bidang,
      jumlahPagu: 0,
      totalTerpakai: 0,
      sisaPagu: 0,
    };
  }
  return paguDummy.find((p) => p.bidang === bidang) ?? paguDummy[4];
}

export function bersihCachePagu(): void {
  janjiPagu = null;
}

/**
 * Pagu bidang Waka yang login; bila bidang profil belum terbaca,
 * kembalikan pagu nol (bukan pagu bidang lain) supaya tidak ada
 * angka bidang lain yang tampil walau sesaat.
 */
export function paguBidangAtauKosong(
  daftar: PaguAnggaran[],
  bidang: Bidang | null,
  sumber: SumberDataPagu = "dummy",
): PaguAnggaran {
  if (!bidang) {
    return {
      idPagu: 0,
      tahunAnggaran: TAHUN_ANGGARAN,
      bidang: "Humas",
      jumlahPagu: 0,
      totalTerpakai: 0,
      sisaPagu: 0,
    };
  }
  return paguBidangDari(daftar, bidang, sumber);
}

export function labelSumberPagu(sumber: SumberDataPagu): string {
  return sumber === "supabase"
    ? "Data pagu asli dari database Supabase (bidang yang belum tampil berarti pagunya belum ditetapkan)"
    : "Data pagu contoh (database Supabase belum terhubung)";
}

const PESAN_PAGU_BELUM_SIAP =
  "Perubahan pagu belum bisa disimpan ke database. Pastikan skrip " +
  "Kebijakan_Penyelesaian_MUTI-RAB.sql sudah dijalankan di SQL Editor " +
  "Supabase dan Anda masuk sebagai Bendahara, lalu coba lagi.";

async function idPenggunaLogin(): Promise<number | null> {
  if (!supabase) return null;
  const { data: sesi } = await supabase.auth.getSession();
  if (!sesi.session) return null;
  const { data } = await supabase
    .from("pengguna")
    .select("id_pengguna, role, is_aktif")
    .eq("auth_user_id", sesi.session.user.id)
    .maybeSingle();
  if (!data || data.role !== "bendahara" || !data.is_aktif) return null;
  return data.id_pengguna;
}

/**
 * Tetapkan / ubah jumlah pagu satu bidang pada satu tahun anggaran.
 * Hanya kolom jumlah_pagu yang dikirim, jadi total_terpakai yang
 * sudah tercatat tidak pernah tertimpa edit pagu (database juga
 * menjaganya dengan trigger). Pagu baru dibuat bila bidang+tahun
 * itu belum ada; pagu di bawah total terpakai ditolak.
 */
export async function simpanPagu(
  tahunAnggaran: string,
  bidang: Bidang,
  jumlahPagu: number,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) {
    return {
      berhasil: false,
      pesan:
        "Sambungan ke database belum terpasang. Periksa file .env.local " +
        "(alamat Supabase dan publishable key), lalu muat ulang halaman ini.",
    };
  }
  if (!Number.isFinite(jumlahPagu) || jumlahPagu <= 0) {
    return { berhasil: false, pesan: "Jumlah pagu harus lebih besar dari nol." };
  }
  try {
    const idPengguna = await idPenggunaLogin();
    if (!idPengguna) {
      return {
        berhasil: false,
        pesan: "Hanya akun Bendahara aktif yang bisa menetapkan pagu anggaran.",
      };
    }
    const { data: lama, error: errorLama } = await supabase
      .from("pagu_anggaran")
      .select("id_pagu, jumlah_pagu, total_terpakai")
      .eq("tahun_anggaran", tahunAnggaran)
      .eq("bidang", bidang)
      .maybeSingle();
    if (errorLama) return { berhasil: false, pesan: PESAN_PAGU_BELUM_SIAP };
    if (lama && jumlahPagu < Number(lama.total_terpakai)) {
      return {
        berhasil: false,
        pesan:
          `Pagu bidang ${bidang} tidak bisa ditetapkan di bawah total ` +
          `terpakai yang sudah tercatat. Naikkan jumlah pagunya, atau ` +
          `periksa pengajuan terverifikasi bidang ini.`,
      };
    }
    const { error } = await supabase
      .from("pagu_anggaran")
      .upsert(
        {
          tahun_anggaran: tahunAnggaran,
          bidang,
          jumlah_pagu: jumlahPagu,
          id_pengguna: idPengguna,
        },
        { onConflict: "tahun_anggaran,bidang" },
      );
    if (error) {
      const asli = (error.message ?? "").toLowerCase();
      if (asli.includes("pagu_jumlah_tidak_di_bawah_terpakai")) {
        return {
          berhasil: false,
          pesan: `Pagu bidang ${bidang} tidak bisa ditetapkan di bawah total terpakai yang sudah tercatat.`,
        };
      }
      return { berhasil: false, pesan: PESAN_PAGU_BELUM_SIAP };
    }
    janjiPagu = null;
    return {
      berhasil: true,
      pesan: lama
        ? `Pagu bidang ${bidang} tahun anggaran ${tahunAnggaran} diperbarui dan tersimpan di database. Total terpakai tidak berubah.`
        : `Pagu bidang ${bidang} tahun anggaran ${tahunAnggaran} ditetapkan dan tersimpan di database.`,
    };
  } catch {
    return {
      berhasil: false,
      pesan: "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi.",
    };
  }
}

/** Hapus pagu yang belum terpakai sama sekali. */
export async function hapusPagu(
  idPagu: number,
  bidang: Bidang,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_PAGU_BELUM_SIAP };
  try {
    const idPengguna = await idPenggunaLogin();
    if (!idPengguna) {
      return {
        berhasil: false,
        pesan: "Hanya akun Bendahara aktif yang bisa menghapus pagu anggaran.",
      };
    }
    const { data: terhapus, error } = await supabase
      .from("pagu_anggaran")
      .delete()
      .eq("id_pagu", idPagu)
      .eq("total_terpakai", 0)
      .select("id_pagu");
    if (error) {
      const asli = (error.message ?? "").toLowerCase();
      if (asli.includes("foreign key") || error.code === "23503") {
        return {
          berhasil: false,
          pesan: `Pagu bidang ${bidang} tidak bisa dihapus karena sudah dipakai pengajuan RAB.`,
        };
      }
      return { berhasil: false, pesan: PESAN_PAGU_BELUM_SIAP };
    }
    if (!terhapus || terhapus.length === 0) {
      return {
        berhasil: false,
        pesan: `Pagu bidang ${bidang} tidak bisa dihapus karena sudah ada total terpakai.`,
      };
    }
    janjiPagu = null;
    return {
      berhasil: true,
      pesan: `Pagu bidang ${bidang} dihapus dari database.`,
    };
  } catch {
    return {
      berhasil: false,
      pesan: "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi.",
    };
  }
}
