// Tipe data MUTI-RAB, mengikuti ERD laporan KP.
// Nanti di tahap database, tipe ini dipetakan ke tabel Supabase/PostgreSQL.

export type Role = "Bendahara" | "Waka" | "Staf/Guru" | "Kepala Sekolah";

export type Bidang =
  | "Sarana Prasarana"
  | "Ismuba"
  | "Kesiswaan"
  | "Kurikulum"
  | "Humas";

export type StatusRAB =
  | "Draft"
  | "Diajukan"
  | "Terverifikasi"
  | "Revisi"
  | "Ditolak"
  | "Ditarik Pengaju";

export type KeputusanVerifikasi = "Setujui" | "Revisi" | "Tolak";

export interface Pengguna {
  idPengguna: number;
  nip: string;
  nbm: string;
  nama: string;
  username: string;
  role: Role;
  bidang: Bidang | null;
  isAktif: boolean;
}

// Status pagu alokasi Waka: disusun Waka (draft), diajukan ke
// Kepala Sekolah, disetujui Kepala Sekolah, atau diminta revisi.
export type StatusPagu = "Draft" | "Diajukan" | "Disetujui" | "Revisi";

export interface PaguAnggaran {
  idPagu: number;
  tahunAnggaran: string;
  bidang: Bidang;
  jumlahPagu: number;
  totalTerpakai: number;
  sisaPagu: number;
  statusPagu: StatusPagu;
  catatanVerifikasiPagu?: string | null;
}

// Satu baris rincian kebutuhan di dalam satu kegiatan alokasi;
// subtotal kegiatan adalah jumlah rincian ini, dan total pagu
// adalah jumlah subtotal semua kegiatan Waka bidang itu.
export interface DetailAlokasiPagu {
  idDetailAlokasi?: number;
  idKegiatan?: number | null;
  kebutuhan: string;
  volume: number;
  satuan: string;
  hargaSatuan: number;
  subtotal: number;
}

// Satu kegiatan dalam Alokasi Anggaran Waka (mis. Kegiatan Magang,
// Publikasi PPDB) beserta rincian kebutuhan anggarannya.
export interface KegiatanAlokasiPagu {
  idKegiatan?: number;
  namaKegiatan: string;
  urutan: number;
  rincian: DetailAlokasiPagu[];
}

export interface DetailRAB {
  idDetail: number;
  kelompok: string;
  uraian: string;
  volume: number;
  satuan: string;
  hargaSatuan: number;
  subtotal: number;
}

export interface PengajuanRAB {
  idRAB: number;
  kodeRAB: string;
  judulKegiatan: string;
  unitJurusan: string;
  kategori: string;
  tahunAnggaran: string;
  bidang: Bidang;
  pengaju: string;
  idPengguna?: number; // pemilik pengajuan di tabel pengguna (data database)
  nbmPengaju?: string | null;
  tanggalPengajuan: string; // format ISO, contoh 2026-12-12
  status: StatusRAB;
  totalBiaya: number;
  catatanWaka: string;
  // Alasan penarikan oleh pengaju (status Ditarik Pengaju, data database).
  alasanPenarikan?: string | null;
  // Keputusan verifikasi terakhir dari tabel verifikasi (data database);
  // kosong untuk data contoh / pengajuan yang belum diverifikasi.
  verifikasiTerakhir?: {
    keputusan: StatusRAB; // Terverifikasi | Revisi | Ditolak
    catatan: string;
    tanggalVerifikasi: string;
    namaWaka: string;
  } | null;
  detail: DetailRAB[];
}

export interface Verifikasi {
  idVerifikasi: number;
  idRAB: number;
  idPengguna: number; // Waka yang memverifikasi
  tanggalVerifikasi: string;
  keputusan: KeputusanVerifikasi;
  catatan: string;
}

export interface Laporan {
  idLaporan: number;
  jenisLaporan: string;
  periode: string;
  tanggalCetak: string;
}
