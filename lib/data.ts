// Data contoh (dummy) untuk tahap frontend.
// Di tahap backend/database nanti, data ini diganti data asli dari Supabase.

import type { Bidang, PaguAnggaran, PengajuanRAB, Pengguna, StatusRAB } from "./types";

export const TAHUN_ANGGARAN = "2026/2027";

export const DAFTAR_BIDANG: Bidang[] = [
  "Sarana Prasarana",
  "Ismuba",
  "Kesiswaan",
  "Kurikulum",
  "Humas",
];

export const DAFTAR_STATUS: StatusRAB[] = [
  "Draft",
  "Diajukan",
  "Terverifikasi",
  "Revisi",
  "Ditolak",
  "Ditarik Pengaju",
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
  "Pemeliharaan",
  "Pengadaan",
  "Kegiatan",
  "Operasional",
  "Pelatihan",
];

export const DAFTAR_KELOMPOK_ITEM = [
  "Bahan",
  "Jasa",
  "Pengerjaan",
  "Konsumsi",
  "Transportasi",
  "Dan Lain-Lain",
];

export const paguAnggaran: PaguAnggaran[] = [
  { idPagu: 1, tahunAnggaran: TAHUN_ANGGARAN, bidang: "Sarana Prasarana", jumlahPagu: 35000000, totalTerpakai: 29750000, sisaPagu: 5250000, statusPagu: "Disetujui" },
  { idPagu: 2, tahunAnggaran: TAHUN_ANGGARAN, bidang: "Ismuba", jumlahPagu: 15000000, totalTerpakai: 8250000, sisaPagu: 6750000, statusPagu: "Disetujui" },
  { idPagu: 3, tahunAnggaran: TAHUN_ANGGARAN, bidang: "Kesiswaan", jumlahPagu: 18000000, totalTerpakai: 10800000, sisaPagu: 7200000, statusPagu: "Disetujui" },
  { idPagu: 4, tahunAnggaran: TAHUN_ANGGARAN, bidang: "Kurikulum", jumlahPagu: 22000000, totalTerpakai: 7700000, sisaPagu: 14300000, statusPagu: "Disetujui" },
  { idPagu: 5, tahunAnggaran: TAHUN_ANGGARAN, bidang: "Humas", jumlahPagu: 9000000, totalTerpakai: 6500000, sisaPagu: 2500000, statusPagu: "Disetujui" },
];

export const totalPagu = paguAnggaran.reduce((s, p) => s + p.jumlahPagu, 0); // 99.000.000
export const totalTerpakai = paguAnggaran.reduce((s, p) => s + p.totalTerpakai, 0); // 63.000.000
export const totalSisaPagu = paguAnggaran.reduce((s, p) => s + p.sisaPagu, 0); // 36.000.000

export function paguBidang(bidang: Bidang): PaguAnggaran {
  return paguAnggaran.find((p) => p.bidang === bidang) ?? paguAnggaran[4];
}

export const pengguna: Pengguna[] = [
  { idPengguna: 1, nip: "19720514 200003 1 004", nbm: "1 158 643", nama: "Muswardi, M.T.", username: "muswardi.kepsek", role: "Kepala Sekolah", bidang: null, isAktif: true },
  { idPengguna: 2, nip: "19810822 200604 2 011", nbm: "1 143 139", nama: "Isdarita, S.M.", username: "isdarita.bendahara", role: "Bendahara", bidang: null, isAktif: true },
  { idPengguna: 3, nip: "19780311 200501 1 008", nbm: "1 102 315", nama: "Ir. Budi Santoso, M.T.", username: "budi.sarpras", role: "Waka", bidang: "Sarana Prasarana", isAktif: true },
  { idPengguna: 4, nip: "19850903 201001 1 012", nbm: "1 118 204", nama: "Ust. Ahmad Fauzi, S.Pd.I.", username: "fauzi.ismuba", role: "Waka", bidang: "Ismuba", isAktif: true },
  { idPengguna: 5, nip: "19841219 200902 2 006", nbm: "1 121 476", nama: "Siti Aminah, M.Pd.", username: "aminah.kesiswaan", role: "Waka", bidang: "Kesiswaan", isAktif: true },
  { idPengguna: 6, nip: "19820725 200801 1 009", nbm: "1 109 358", nama: "Dedi Kurniawan, M.Pd.", username: "dedi.kurikulum", role: "Waka", bidang: "Kurikulum", isAktif: true },
  { idPengguna: 7, nip: "19791130 200501 1 003", nbm: "1 097 621", nama: "Drs. Ahmad Hidayat, M.Pd.", username: "ahmad.humas", role: "Waka", bidang: "Humas", isAktif: true },
  { idPengguna: 8, nip: "19900317 201503 2 005", nbm: "1 245 810", nama: "Rina Marlina, S.Kom.", username: "rina.guru", role: "Staf/Guru", bidang: null, isAktif: true },
  { idPengguna: 9, nip: "19920608 201903 1 007", nbm: "1 260 437", nama: "Fajar Ramadhan, S.Pd.", username: "fajar.guru", role: "Staf/Guru", bidang: null, isAktif: true },
  { idPengguna: 10, nip: "19881102 201402 2 004", nbm: "1 238 592", nama: "Dewi Lestari, S.E.", username: "dewi.staf", role: "Staf/Guru", bidang: null, isAktif: false },
];

const detail = (rows: [string, string, number, string, number][]) =>
  rows.map(([kelompok, uraian, volume, satuan, hargaSatuan], i) => ({
    idDetail: i + 1, kelompok, uraian, volume, satuan, hargaSatuan, subtotal: volume * hargaSatuan,
  }));

export const pengajuanRAB: PengajuanRAB[] = [
  { idRAB: 26, kodeRAB: "RAB-2026-026", judulKegiatan: "Workshop Media Pembelajaran Digital", unitJurusan: "TJKT (Teknik Jaringan Komputer dan Telekomunikasi)", kategori: "Pelatihan", tahunAnggaran: TAHUN_ANGGARAN, bidang: "Kurikulum", pengaju: "Rina Marlina, S.Kom.", tanggalPengajuan: "2026-12-14", status: "Draft", totalBiaya: 2150000, catatanWaka: "-", detail: detail([["Konsumsi", "Konsumsi peserta workshop", 50, "Paket", 25000], ["Jasa", "Sewa proyektor tambahan", 2, "Unit", 450000]]) },
  { idRAB: 24, kodeRAB: "RAB-2026-024", judulKegiatan: "Publikasi PPDB Gelombang 1", unitJurusan: "Umum / Tata Usaha", kategori: "Kegiatan", tahunAnggaran: TAHUN_ANGGARAN, bidang: "Humas", pengaju: "Rina Marlina, S.Kom.", tanggalPengajuan: "2026-12-12", status: "Diajukan", totalBiaya: 3250000, catatanWaka: "Menunggu pemeriksaan Waka Humas", detail: detail([["Jasa", "Iklan media sosial PPDB", 1, "Paket", 1500000], ["Bahan", "Cetak baliho PPDB", 5, "Lembar", 350000]]) },
  { idRAB: 22, kodeRAB: "RAB-2026-022", judulKegiatan: "Pelatihan Jurnalistik Siswa", unitJurusan: "Umum / Tata Usaha", kategori: "Pelatihan", tahunAnggaran: TAHUN_ANGGARAN, bidang: "Kesiswaan", pengaju: "Rina Marlina, S.Kom.", tanggalPengajuan: "2026-12-11", status: "Revisi", totalBiaya: 1600000, catatanWaka: "Perjelas rincian konsumsi dan kurangi volume cetak modul.", detail: detail([["Bahan", "Cetak modul jurnalistik", 40, "Eksemplar", 20000], ["Konsumsi", "Konsumsi pelatihan", 40, "Paket", 20000]]) },
  { idRAB: 21, kodeRAB: "RAB-2026-021", judulKegiatan: "Dokumentasi & Liputan Media Sekolah", unitJurusan: "Umum / Tata Usaha", kategori: "Operasional", tahunAnggaran: TAHUN_ANGGARAN, bidang: "Humas", pengaju: "Rina Marlina, S.Kom.", tanggalPengajuan: "2026-12-10", status: "Diajukan", totalBiaya: 1450000, catatanWaka: "Menunggu pemeriksaan Waka Humas", detail: detail([["Jasa", "Sewa kamera dokumentasi", 2, "Hari", 500000], ["Transportasi", "Transportasi liputan", 3, "Paket", 150000]]) },
  { idRAB: 19, kodeRAB: "RAB-2026-019", judulKegiatan: "Pengadaan Souvenir Kunjungan Industri", unitJurusan: "Umum / Tata Usaha", kategori: "Kegiatan", tahunAnggaran: TAHUN_ANGGARAN, bidang: "Humas", pengaju: "Rina Marlina, S.Kom.", tanggalPengajuan: "2026-12-05", status: "Ditolak", totalBiaya: 2150000, catatanWaka: "Belum menjadi prioritas bidang Humas semester ini.", detail: detail([["Bahan", "Souvenir kunjungan industri", 100, "Buah", 21500]]) },
  { idRAB: 15, kodeRAB: "RAB-2026-015", judulKegiatan: "Cetak Brosur & Spanduk PPDB", unitJurusan: "Umum / Tata Usaha", kategori: "Pengadaan", tahunAnggaran: TAHUN_ANGGARAN, bidang: "Humas", pengaju: "Rina Marlina, S.Kom.", tanggalPengajuan: "2026-12-04", status: "Terverifikasi", totalBiaya: 2750000, catatanWaka: "Pengajuan disetujui, rincian biaya sesuai kebutuhan promosi PPDB dan masih dalam sisa pagu Bidang Humas.", detail: detail([["Bahan", "Cetak brosur PPDB ukuran A5 full color", 500, "Lembar", 3500], ["Bahan", "Cetak spanduk PPDB ukuran 3 x 1 meter", 4, "Buah", 175000], ["Jasa", "Desain dan finishing materi promosi", 1, "Paket", 300000]]) },
  { idRAB: 14, kodeRAB: "RAB-2026-014", judulKegiatan: "Publikasi & Dokumentasi PPDB Gelombang 1", unitJurusan: "Umum / Tata Usaha", kategori: "Pengadaan", tahunAnggaran: TAHUN_ANGGARAN, bidang: "Humas", pengaju: "Rina Marlina, S.Kom.", tanggalPengajuan: "2026-12-12", status: "Diajukan", totalBiaya: 2250000, catatanWaka: "Menunggu pemeriksaan Waka Humas", detail: detail([["Bahan", "Cetak Spanduk PPDB (3x1 m)", 6, "Lembar", 125000], ["Bahan", "Cetak Brosur Lipat Full Color", 500, "Eksemplar", 2000], ["Jasa", "Iklan Media Sosial Lokal Pekanbaru", 1, "Paket", 500000]]) },
  { idRAB: 11, kodeRAB: "RAB-2026-011", judulKegiatan: "Pengelolaan Media Sosial & Website Sekolah", unitJurusan: "TJKT (Teknik Jaringan Komputer dan Telekomunikasi)", kategori: "Operasional", tahunAnggaran: TAHUN_ANGGARAN, bidang: "Humas", pengaju: "Rina Marlina, S.Kom.", tanggalPengajuan: "2026-11-24", status: "Terverifikasi", totalBiaya: 1950000, catatanWaka: "Disetujui.", detail: detail([["Jasa", "Langganan tools desain", 1, "Paket", 950000], ["Jasa", "Honor pengelola konten", 2, "Bulan", 500000]]) },
  { idRAB: 6, kodeRAB: "RAB-2026-006", judulKegiatan: "Rapat Koordinasi Kemitraan DUDI", unitJurusan: "MPLB (Manajemen Perkantoran dan Layanan Bisnis)", kategori: "Kegiatan", tahunAnggaran: TAHUN_ANGGARAN, bidang: "Humas", pengaju: "Rina Marlina, S.Kom.", tanggalPengajuan: "2026-11-12", status: "Terverifikasi", totalBiaya: 1800000, catatanWaka: "Disetujui.", detail: detail([["Konsumsi", "Konsumsi rapat koordinasi", 30, "Paket", 35000], ["Bahan", "Cetak undangan dan materi", 30, "Paket", 25000]]) },
  { idRAB: 23, kodeRAB: "RAB-2026-023", judulKegiatan: "Perbaikan Proyektor Ruang Kelas XII", unitJurusan: "TJKT (Teknik Jaringan Komputer dan Telekomunikasi)", kategori: "Pemeliharaan", tahunAnggaran: TAHUN_ANGGARAN, bidang: "Sarana Prasarana", pengaju: "Ir. Budi Santoso, M.T.", tanggalPengajuan: "2026-12-11", status: "Diajukan", totalBiaya: 2800000, catatanWaka: "Menunggu pemeriksaan Waka Sarana Prasarana", detail: detail([["Bahan", "Lampu proyektor pengganti", 2, "Unit", 1100000], ["Jasa", "Jasa servis proyektor", 2, "Unit", 300000]]) },
  { idRAB: 20, kodeRAB: "RAB-2026-020", judulKegiatan: "Peringatan Maulid Nabi Muhammad SAW", unitJurusan: "Umum / Tata Usaha", kategori: "Kegiatan", tahunAnggaran: TAHUN_ANGGARAN, bidang: "Ismuba", pengaju: "Ust. Ahmad Fauzi, S.Pd.I.", tanggalPengajuan: "2026-12-08", status: "Terverifikasi", totalBiaya: 3400000, catatanWaka: "Disetujui.", detail: detail([["Jasa", "Honor penceramah", 1, "Paket", 1500000], ["Konsumsi", "Konsumsi jamaah", 200, "Paket", 9500]]) },
  { idRAB: 18, kodeRAB: "RAB-2026-018", judulKegiatan: "Lomba Kreativitas Siswa Antar Kelas", unitJurusan: "Umum / Tata Usaha", kategori: "Kegiatan", tahunAnggaran: TAHUN_ANGGARAN, bidang: "Kesiswaan", pengaju: "Dewi Lestari, S.E.", tanggalPengajuan: "2026-12-06", status: "Diajukan", totalBiaya: 1950000, catatanWaka: "Menunggu pemeriksaan Waka Kesiswaan", detail: detail([["Bahan", "Hadiah lomba", 6, "Paket", 200000], ["Konsumsi", "Konsumsi panitia", 30, "Paket", 25000]]) },
  { idRAB: 16, kodeRAB: "RAB-2026-016", judulKegiatan: "Pelatihan Kurikulum Merdeka Guru", unitJurusan: "Umum / Tata Usaha", kategori: "Pelatihan", tahunAnggaran: TAHUN_ANGGARAN, bidang: "Kurikulum", pengaju: "Fajar Ramadhan, S.Pd.", tanggalPengajuan: "2026-12-03", status: "Terverifikasi", totalBiaya: 4200000, catatanWaka: "Disetujui.", detail: detail([["Jasa", "Honor narasumber", 2, "Hari", 1500000], ["Konsumsi", "Konsumsi peserta", 60, "Paket", 20000]]) },
];

export const JUMLAH_PENGAJUAN = 24; // total pengajuan tahun anggaran berjalan (data contoh)

export const pengajuanHumas = pengajuanRAB.filter((r) => r.bidang === "Humas");
export const pengajuanSaya = pengajuanRAB.filter((r) => r.pengaju === "Rina Marlina, S.Kom.");

export function wakaBidang(bidang: Bidang): Pengguna | undefined {
  return pengguna.find((u) => u.role === "Waka" && u.bidang === bidang);
}

export const KEPALA_SEKOLAH = pengguna.find((u) => u.role === "Kepala Sekolah")!;
export const BENDAHARA = pengguna.find((u) => u.role === "Bendahara")!;
export const NAMA_BENDAHARA = BENDAHARA.nama;
export const NAMA_KEPALA_SEKOLAH = KEPALA_SEKOLAH.nama;

export function penggunaByNama(nama: string): Pengguna | undefined {
  return pengguna.find((u) => u.nama === nama);
}
