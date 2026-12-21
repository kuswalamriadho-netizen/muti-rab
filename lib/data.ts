// Konstanta pilihan MUTI-RAB. Data operasional tidak lagi dibundel
// sebagai data contoh: bila database gagal dibaca, halaman menampilkan
// keadaan kosong berlabel jujur dan aksi cetak/export/keputusan dimatikan,
// supaya dokumen contoh tidak pernah tercetak seperti dokumen resmi.

import type { Bidang, PaguAnggaran, PengajuanRAB, Pengguna, StatusRAB } from "./types";

/** Tahun anggaran sekolah berjalan (Juli-Juni), bukan terkunci satu tahun. */
export function tahunAnggaranPada(tanggal = new Date()): string {
  const tahun = tanggal.getFullYear();
  const awal = tanggal.getMonth() >= 6 ? tahun : tahun - 1;
  return `${awal}/${awal + 1}`;
}
export const TAHUN_ANGGARAN = tahunAnggaranPada();
export const DAFTAR_TAHUN_ANGGARAN = (() => {
  const awal = Number(TAHUN_ANGGARAN.slice(0, 4));
  return [awal - 1, awal, awal + 1].map((t) => `${t}/${t + 1}`);
})();

export const DAFTAR_BIDANG: Bidang[] = [
  "Sarana Prasarana", "Ismuba", "Kesiswaan", "Kurikulum", "Humas",
];
export const DAFTAR_STATUS: StatusRAB[] = [
  "Draft", "Diajukan", "Terverifikasi", "Revisi", "Ditolak", "Ditarik Pengaju",
];
export const DAFTAR_UNIT_JURUSAN = [
  "TJKT (Teknik Jaringan Komputer dan Telekomunikasi)",
  "MPLB (Manajemen Perkantoran dan Layanan Bisnis)",
  "AKL (Akuntansi dan Keuangan Lembaga)",
  "TKRO (Teknik Kendaraan Ringan Otomotif)",
  "TBSM (Teknik dan Bisnis Sepeda Motor)",
  "TP (Teknik Pemesinan)",
  "Umum / Tata Usaha",
];
export const DAFTAR_KATEGORI = [
  "Pemeliharaan", "Pengadaan", "Kegiatan", "Operasional", "Pelatihan",
];
export const DAFTAR_KELOMPOK_ITEM = [
  "Bahan", "Jasa", "Pengerjaan", "Konsumsi", "Transportasi", "Dan Lain-Lain",
];

// Nama ekspor lama dipertahankan sebagai daftar kosong agar halaman lama
// tetap terkompilasi tanpa membawa data contoh/pribadi ke browser.
export const paguAnggaran: PaguAnggaran[] = [];
export const totalPagu = 0;
export const totalTerpakai = 0;
export const totalSisaPagu = 0;
export function paguBidang(bidang: Bidang): PaguAnggaran {
  return { idPagu: 0, tahunAnggaran: TAHUN_ANGGARAN, bidang,
    jumlahPagu: 0, totalTerpakai: 0, sisaPagu: 0, statusPagu: "Draft" };
}
export const pengguna: Pengguna[] = [];
export const pengajuanRAB: PengajuanRAB[] = [];
export const JUMLAH_PENGAJUAN = 0;
export const pengajuanHumas: PengajuanRAB[] = [];
export const pengajuanSaya: PengajuanRAB[] = [];
export function wakaBidang(_bidang: Bidang): Pengguna | undefined { return undefined; }
const PEJABAT_KOSONG: Pengguna = {
  idPengguna: 0, nip: "-", nbm: "-", nama: "-", username: "-",
  role: "Kepala Sekolah", bidang: null, isAktif: false,
};
export const KEPALA_SEKOLAH = PEJABAT_KOSONG;
export const BENDAHARA = { ...PEJABAT_KOSONG, role: "Bendahara" as const };
export const NAMA_BENDAHARA = "-";
export const NAMA_KEPALA_SEKOLAH = "-";
export function penggunaByNama(_nama: string): Pengguna | undefined { return undefined; }
