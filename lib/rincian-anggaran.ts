// Logika filter Ringkasan Total Semua pada halaman Rincian Anggaran
// (Bendahara, Waka bidangnya sendiri, Kepala Sekolah). Murni tanpa
// akses database supaya bisa diuji otomatis.

import type { Bidang, KegiatanAlokasiPagu, PengajuanRAB } from "./types";

export type JenisAnggaran =
  | "Semua Anggaran" | "Anggaran Masuk" | "Terpakai"
  | "Sisa / Tidak Terpakai" | "Pengajuan";

export const DAFTAR_JENIS_ANGGARAN: JenisAnggaran[] = [
  "Semua Anggaran", "Anggaran Masuk", "Terpakai",
  "Sisa / Tidak Terpakai", "Pengajuan",
];

/** Nilai query ?jenis= dari kartu dashboard menjadi jenis filter. */
export function jenisDariParam(nilai: string | null | undefined): JenisAnggaran {
  switch ((nilai ?? "").toLowerCase()) {
    case "masuk": return "Anggaran Masuk";
    case "terpakai": return "Terpakai";
    case "sisa": return "Sisa / Tidak Terpakai";
    case "pengajuan": return "Pengajuan";
    default: return "Semua Anggaran";
  }
}

export interface FilterRincian {
  bidang: string; // "Semua Bidang" atau nama bidang
  semester: string; // "Semua Semester" | "Ganjil" | "Genap"
  kegiatan: string; // "Semua Kegiatan" atau id kegiatan
}

/** Kegiatan pagu disetujui yang cocok filter bidang/semester/kegiatan. */
export function filterKegiatanRincian(
  kegiatan: KegiatanAlokasiPagu[], filter: FilterRincian,
  bidangTerkunci?: Bidang | null,
): KegiatanAlokasiPagu[] {
  return kegiatan.filter((k) =>
    k.statusPagu === "Disetujui"
    && (!bidangTerkunci || k.bidang === bidangTerkunci)
    && (filter.bidang === "Semua Bidang" || k.bidang === filter.bidang)
    && (filter.semester === "Semua Semester" || k.semester === filter.semester)
    && (filter.kegiatan === "Semua Kegiatan"
      || String(k.idKegiatan) === filter.kegiatan));
}

export interface RingkasanRincian {
  masuk: number; terpakai: number; sisa: number;
  persenTerpakai: number; persenSisa: number;
}

export function ringkasKegiatan(
  kegiatan: KegiatanAlokasiPagu[],
): RingkasanRincian {
  const masuk = kegiatan.reduce((s, k) => s + k.anggaranKegiatan, 0);
  const terpakai = kegiatan.reduce((s, k) => s + k.totalTerpakaiKegiatan, 0);
  const sisa = kegiatan.reduce((s, k) => s + k.sisaAnggaranKegiatan, 0);
  const persenTerpakai = masuk > 0 ? (terpakai / masuk) * 100 : 0;
  return {
    masuk, terpakai, sisa, persenTerpakai,
    persenSisa: masuk > 0 ? (sisa / masuk) * 100 : 0,
  };
}

/**
 * Pengajuan yang cocok filter yang sama. Pengajuan terverifikasi
 * menempel ke kegiatan sumbernya; pengajuan tanpa kegiatan sumber
 * (belum terverifikasi / data lama) hanya tampil bila filter
 * kegiatan dan semester tidak mempersempit ke satu kegiatan.
 */
export function filterPengajuanRincian(
  pengajuan: PengajuanRAB[], kegiatanHasil: KegiatanAlokasiPagu[],
  filter: FilterRincian, bidangTerkunci?: Bidang | null,
): PengajuanRAB[] {
  const idKegiatanHasil = new Set(
    kegiatanHasil.map((k) => k.idKegiatan).filter(Boolean));
  return pengajuan.filter((r) => {
    if (bidangTerkunci && r.bidang !== bidangTerkunci) return false;
    if (filter.bidang !== "Semua Bidang" && r.bidang !== filter.bidang)
      return false;
    if (r.idKegiatanSumber) return idKegiatanHasil.has(r.idKegiatanSumber);
    return filter.kegiatan === "Semua Kegiatan"
      && (filter.semester === "Semua Semester"
        || r.semesterKegiatanSumber === filter.semester);
  });
}
