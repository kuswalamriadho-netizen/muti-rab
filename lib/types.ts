// Tipe data MUTI-RAB, mengikuti ERD laporan KP.
// Nanti di tahap database, tipe ini dipetakan ke tabel Supabase/PostgreSQL.

export type Role = "Admin" | "Bendahara" | "Waka" | "Staf/Guru" | "Kepala Sekolah";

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
  alasanPenarikanPagu?: string | null;
}

// Satu baris rincian kebutuhan di dalam satu kegiatan alokasi.
// Koreksi final: Waka langsung menetapkan jumlah anggaran tiap
// kebutuhan, tanpa volume/satuan/harga satuan (volume hanya ada
// di rincian item RAB guru). Subtotal kegiatan adalah jumlah
// rincian ini, dan total pagu adalah jumlah subtotal semua
// kegiatan Waka bidang itu.
export interface DetailAlokasiPagu {
  idDetailAlokasi?: number;
  idKegiatan?: number | null;
  kebutuhan: string;
  jumlahAnggaran: number;
}

export type SemesterKegiatan = "Ganjil" | "Genap";

// Satu kegiatan alokasi per semester: anggaran kegiatan adalah
// subtotal rinciannya (berubah bila Waka mengalihkan anggaran antar
// kegiatan), terpakai bertambah dari RAB terverifikasi yang Waka
// tetapkan memakai kegiatan ini sebagai sumber anggarannya.
export interface KegiatanAlokasiPagu {
  idKegiatan?: number;
  idPagu?: number;
  tahunAnggaran?: string;
  bidang?: Bidang;
  statusPagu?: StatusPagu;
  namaKegiatan: string;
  semester: SemesterKegiatan;
  urutan: number;
  // Anggaran saat kegiatan pertama disetujui (untuk tabel rekap:
  // anggaran awal, pengalihan/tambahan +/-, anggaran sekarang).
  anggaranAwalKegiatan?: number;
  anggaranKegiatan: number;
  totalTerpakaiKegiatan: number;
  sisaAnggaranKegiatan: number;
  rincian: DetailAlokasiPagu[];
}

export interface PengalihanAnggaran {
  idPengalihan: number;
  bidang: Bidang;
  idKegiatanAsal: number;
  idKegiatanTujuan: number;
  // Rincian kebutuhan asal/tujuan pengalihan (SQL 19); nama
  // disimpan sebagai salinan untuk pembukuan kedua sisi.
  idRincianAsal?: number | null;
  namaRincianAsal?: string | null;
  idRincianTujuan?: number | null;
  namaRincianTujuan?: string | null;
  jumlah: number;
  alasan: string;
  tanggal: string;
}

// Satu rincian kebutuhan pada satu kejadian pembukuan. Saldo
// dihitung kronologis dari kejadian ke kejadian (tambahan yang
// disetujui serta pengalihan masuk/keluar), sehingga rumus yang
// tampil adalah sebelum kejadian ini, perubahan bertanda, lalu
// sesudah kejadian ini — bukan mundur dari saldo terakhir.
export interface RincianPembukuan {
  kebutuhan: string;
  sebelum: number;
  perubahan: number;
  sesudah: number;
}

// Satu baris pembukuan di dalam rincian kegiatan dashboard Waka:
// pengalihan keluar/masuk antar kegiatan dan tambahan anggaran
// kegiatan yang sudah disetujui Kepala Sekolah. Jumlah bertanda:
// negatif mengurangi anggaran kegiatan, positif menambah.
export interface PembukuanKegiatan {
  idPembukuan: string;
  jenis: "Pengalihan Keluar" | "Pengalihan Masuk" | "Tambahan Disetujui";
  keterangan: string;
  alasan: string;
  tanggal: string;
  jumlah: number;
  // Rincian kebutuhan yang berubah pada kejadian ini, lengkap
  // saldo sebelum/perubahan/sesudah secara kronologis.
  rincianPembukuan?: RincianPembukuan[];
}

// Pengajuan tambahan pagu sesudah pagu awal disetujui Kepala
// Sekolah: kegiatan baru, atau tambahan anggaran kegiatan yang
// sudah ada. Status sama seperti pagu: Draft, Diajukan ke Kepala
// Sekolah, Disetujui, atau diminta Revisi. Edit langsung hanya
// saat Draft/Revisi.
export type JenisTambahanPagu = "Kegiatan Baru" | "Tambahan Kegiatan";

export interface RincianTambahanPagu {
  idRincianTambahan?: number;
  kebutuhan: string;
  jumlahAnggaran: number;
}

export interface PengajuanTambahanPagu {
  idTambahan: number;
  idPagu: number;
  bidang: Bidang;
  jenis: JenisTambahanPagu;
  // Kegiatan tujuan untuk tambahan kegiatan existing; untuk
  // kegiatan baru terisi sesudah tambahan disetujui.
  idKegiatan: number | null;
  namaKegiatan: string;
  semester: SemesterKegiatan;
  alasan: string;
  totalTambahan: number;
  status: StatusPagu;
  catatanVerifikasi: string | null;
  alasanPenarikan: string | null;
  tanggalPengajuan: string | null;
  rincian: RincianTambahanPagu[];
}

// Notifikasi umum semua role (SQL 17, tabel notifikasi):
// penerima ditentukan role + bidang (Waka) atau role +
// pengguna tertentu (Staf/Guru); Bendahara dan Kepala Sekolah
// menerima semua bidang. idRab/idPagu/idTambahan menunjuk data
// yang dibuka tombol Lihat Rincian. sumber "bendahara" berarti
// baris lama tabel notifikasi_bendahara (cadangan sebelum
// SQL 17 dijalankan).
export interface NotifikasiUmum {
  idNotifikasi: number;
  sumber: "umum" | "bendahara";
  penerimaRole: Role;
  penerimaBidang: Bidang | null;
  idPenerima: number | null;
  jenis: string;
  judul: string;
  pesan: string;
  bidang: Bidang | null;
  idRab: number | null;
  idPagu: number | null;
  idTambahan: number | null;
  dibacaPada: string | null;
  tanggal: string;
}

// Nama lama dipertahankan untuk kode Bendahara yang sudah ada.
export type NotifikasiBendahara = NotifikasiUmum;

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
  // Kegiatan sumber anggaran yang dipilih Waka saat menyetujui RAB;
  // guru tidak memilih kegiatan saat mengajukan.
  idKegiatanSumber?: number | null;
  kegiatanSumber?: string | null;
  semesterKegiatanSumber?: SemesterKegiatan | null;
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
