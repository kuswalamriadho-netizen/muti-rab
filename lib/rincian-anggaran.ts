// Logika filter Ringkasan Total Semua pada halaman Rincian Anggaran
// (Bendahara, Waka bidangnya sendiri, Kepala Sekolah). Murni tanpa
// akses database supaya bisa diuji otomatis.

import type {
  Bidang, KegiatanAlokasiPagu, PaguAnggaran, PengajuanRAB,
} from "./types";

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

/**
 * Persentase terhadap dasar anggaran. Dasar negatif (mis. baris
 * penyesuaian pengalihan lama) menghasilkan persentase negatif dan
 * tidak ditutupi menjadi nol; dasar nol tidak punya persentase
 * terdefinisi sehingga nol.
 */
export function persenDari(nilai: number, dasar: number): number {
  return dasar !== 0 ? (nilai / dasar) * 100 : 0;
}

export function ringkasKegiatan(
  kegiatan: KegiatanAlokasiPagu[],
): RingkasanRincian {
  const masuk = kegiatan.reduce((s, k) => s + k.anggaranKegiatan, 0);
  const terpakai = kegiatan.reduce((s, k) => s + k.totalTerpakaiKegiatan, 0);
  const sisa = kegiatan.reduce((s, k) => s + k.sisaAnggaranKegiatan, 0);
  return {
    masuk, terpakai, sisa,
    persenTerpakai: persenDari(terpakai, masuk),
    persenSisa: persenDari(sisa, masuk),
  };
}

/**
 * Opsi dropdown Kegiatan mengikuti bidang, semester, dan tahun
 * anggaran yang sedang dipilih (bukan hanya bidang), supaya
 * kegiatan semester/tahun lain tidak bisa terpilih lalu hilang
 * dari hasil filter.
 */
export function opsiKegiatanRincian(
  kegiatan: KegiatanAlokasiPagu[],
  filter: { bidang: string; semester: string; tahun: string },
  bidangTerkunci?: Bidang | null,
): KegiatanAlokasiPagu[] {
  return kegiatan.filter((k) =>
    k.statusPagu === "Disetujui"
    && (!bidangTerkunci || k.bidang === bidangTerkunci)
    && (filter.bidang === "Semua Bidang" || k.bidang === filter.bidang)
    && (filter.semester === "Semua Semester" || k.semester === filter.semester)
    && (!k.tahunAnggaran || k.tahunAnggaran === filter.tahun));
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

// ------------------------------------------------------------------
// Rincian per kebutuhan (revisi sekolah 22 Desember 2026 malam):
// tabel utama menampilkan Anggaran Awal, Tambahan/Alokasi Masuk,
// Pengalihan Keluar, Anggaran Sekarang, Terpakai, Sisa, dan
// persentase tiap kebutuhan, supaya uang bertambah dan berkurang
// langsung terlihat tanpa membuka pembukuan. Rumusnya:
//   Anggaran Sekarang = Anggaran Awal + Tambahan/Alokasi Masuk
//                       - Pengalihan Keluar
//   Sisa = Anggaran Sekarang - Terpakai
// Pembukuan tiap kebutuhan tetap bisa dibuka untuk tanggal,
// alasan, rincian asal/tujuan, jumlah +/-, dan saldo sesudahnya.
// ------------------------------------------------------------------

import type { PembukuanKegiatan } from "./types";

export interface PembukuanKebutuhan {
  idPembukuan: string;
  jenis: PembukuanKegiatan["jenis"];
  keterangan: string;
  alasan: string;
  tanggal: string;
  perubahan: number;
  saldo: number;
}

export interface RincianKebutuhanAnggaran {
  kebutuhan: string;
  anggaranAwal: number;
  tambahanMasuk: number;
  pengalihanKeluar: number;
  anggaranSekarang: number;
  terpakai: number;
  sisa: number;
  persenTerpakai: number;
  pembukuan: PembukuanKebutuhan[];
}

export interface TotalRincianKebutuhan {
  anggaranAwal: number;
  tambahanMasuk: number;
  pengalihanKeluar: number;
  anggaranSekarang: number;
  terpakai: number;
  sisa: number;
  persenTerpakai: number;
}

export function totalRincianKebutuhan(
  daftar: RincianKebutuhanAnggaran[],
): TotalRincianKebutuhan {
  const jumlah = (ambil: (r: RincianKebutuhanAnggaran) => number) =>
    daftar.reduce((s, r) => s + ambil(r), 0);
  const anggaranSekarang = jumlah((r) => r.anggaranSekarang);
  const terpakai = jumlah((r) => r.terpakai);
  return {
    anggaranAwal: jumlah((r) => r.anggaranAwal),
    tambahanMasuk: jumlah((r) => r.tambahanMasuk),
    pengalihanKeluar: jumlah((r) => r.pengalihanKeluar),
    anggaranSekarang, terpakai,
    sisa: jumlah((r) => r.sisa),
    persenTerpakai: persenDari(terpakai, anggaranSekarang),
  };
}

const kunciNamaKebutuhan = (nama: string) =>
  nama.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Kelompok item RAB cocok dengan kebutuhan bila namanya sama persis
 * (tidak peka huruf besar/kecil dan spasi), atau salah satu nama
 * memuat nama lain sebagai frasa utuh, misalnya kelompok
 * "Transportasi" cocok dengan kebutuhan "Uang Transportasi", dan
 * kelompok kustom "Spanduk" cocok dengan kebutuhan "Cetak Spanduk".
 */
function kelompokCocokKebutuhan(kelompok: string, kebutuhan: string): boolean {
  const k = kunciNamaKebutuhan(kelompok);
  const n = kunciNamaKebutuhan(kebutuhan);
  if (!k || !n) return false;
  if (k === n) return true;
  const frasa = (teks: string, cari: string) =>
    ` ${teks} `.includes(` ${cari} `);
  return frasa(n, k) || frasa(k, n);
}

/**
 * Bagi jumlah rupiah bulat ke beberapa baris menurut bobot, dengan
 * batas atas tiap baris (kapasitas sisa anggaran kebutuhan).
 * Kelebihan di atas kapasitas dibagikan ulang ke baris lain yang
 * masih punya kapasitas, sehingga tidak ada kebutuhan yang
 * terpakainya melebihi anggarannya selama total kegiatan cukup.
 * Pembulatan sisa terbesar menjaga total hasil persis sama dengan
 * jumlah yang dibagi. Bila jumlah melebihi total kapasitas (data
 * lama tidak konsisten), kelebihannya tetap dibagikan menurut
 * bobot supaya total kegiatan tetap persis.
 */
function bagiRupiah(
  jumlah: number, bobot: number[], kapasitas: number[],
): number[] {
  const hasil = bobot.map(() => 0);
  let sisaBagi = Math.round(jumlah);
  if (sisaBagi <= 0 || bobot.length === 0) return hasil;
  // Tahap berkapasitas: bagi menurut bobot, kunci baris yang penuh,
  // lalu bagi sisanya ke baris yang belum penuh.
  let aktif = bobot.map((_, i) => i)
    .filter((i) => kapasitas[i] > 0);
  while (sisaBagi > 0 && aktif.length > 0) {
    const totalBobot = aktif.reduce(
      (s, i) => s + Math.max(bobot[i], 0), 0);
    const jatah = new Map<number, number>();
    let terbagi = 0;
    for (const i of aktif) {
      const mentah = totalBobot > 0
        ? (sisaBagi * Math.max(bobot[i], 0)) / totalBobot
        : sisaBagi / aktif.length;
      const bulat = Math.min(Math.floor(mentah), kapasitas[i] - hasil[i]);
      jatah.set(i, bulat); terbagi += bulat;
    }
    // Sisa pembulatan diberikan satu rupiah ke baris berbobot
    // terbesar yang belum penuh.
    let sisaBulat = sisaBagi - terbagi;
    const urut = [...aktif].sort(
      (a, b) => Math.max(bobot[b], 0) - Math.max(bobot[a], 0));
    for (const i of urut) {
      if (sisaBulat <= 0) break;
      if (hasil[i] + (jatah.get(i) ?? 0) < kapasitas[i]) {
        jatah.set(i, (jatah.get(i) ?? 0) + 1); sisaBulat -= 1;
      }
    }
    let bergerak = 0;
    for (const i of aktif) {
      const tambah = jatah.get(i) ?? 0;
      hasil[i] += tambah; bergerak += tambah;
    }
    sisaBagi -= bergerak;
    const aktifBaru = aktif.filter((i) => hasil[i] < kapasitas[i]);
    if (bergerak === 0 || aktifBaru.length === aktif.length) {
      // Semua baris aktif penuh atau tidak ada yang bergerak.
      if (sisaBagi > 0 && aktifBaru.length === 0) break;
      if (bergerak === 0) break;
    }
    aktif = aktifBaru;
  }
  if (sisaBagi > 0) {
    // Total melebihi kapasitas semua kebutuhan: bagi kelebihannya
    // menurut bobot anggaran supaya total kegiatan tetap persis.
    const totalBobot = bobot.reduce((s, b) => s + Math.max(b, 0), 0);
    const mentah = bobot.map((b) => totalBobot > 0
      ? (sisaBagi * Math.max(b, 0)) / totalBobot
      : sisaBagi / bobot.length);
    const bulat = mentah.map((m) => Math.floor(m));
    let sisaBulat = sisaBagi - bulat.reduce((s, b) => s + b, 0);
    const urut = bobot.map((_, i) => i)
      .sort((a, b) => (mentah[b] - bulat[b]) - (mentah[a] - bulat[a]));
    for (const i of urut) {
      if (sisaBulat <= 0) break;
      bulat[i] += 1; sisaBulat -= 1;
    }
    bulat.forEach((b, i) => { hasil[i] += b; });
  }
  return hasil;
}

/**
 * Rincian anggaran per kebutuhan satu kegiatan.
 *
 * Anggaran sekarang tiap kebutuhan adalah jumlah rincian kegiatan
 * saat ini. Tambahan/alokasi masuk dan pengalihan keluar dihitung
 * dari pembukuan kegiatan (tambahan disetujui, pengalihan masuk,
 * pengalihan keluar) yang menyebut nama kebutuhan itu; anggaran
 * awal adalah sisanya menurut rumus di atas. Kebutuhan yang
 * barisnya sudah habis terhapus (dialihkan seluruhnya) tetap
 * tampil dengan anggaran sekarang Rp0 supaya pengalihan keluarnya
 * terlihat. Pengalihan lama tanpa nama rincian (sebelum SQL 19)
 * dan selisih lain antara jumlah rincian dengan anggaran kegiatan
 * tampil sebagai baris penyesuaian tersendiri, sehingga total
 * anggaran sekarang selalu sama persis dengan anggaran kegiatan.
 *
 * Terpakai per kebutuhan: RAB terverifikasi terikat ke kegiatan
 * sumber, bukan langsung ke rincian kebutuhan. Item RAB yang
 * kelompoknya cocok dengan nama kebutuhan dibebankan ke kebutuhan
 * itu (dibagi menurut anggaran bila cocok ke beberapa kebutuhan,
 * dibatasi anggaran kebutuhan itu); item yang kelompoknya tidak
 * cocok ke kebutuhan mana pun dan selisih total RAB terhadap
 * rincian itemnya dialokasikan proporsional terhadap sisa
 * anggaran kebutuhan. Total terpakai semua kebutuhan selalu sama
 * persis dengan total terpakai kegiatan.
 */
export function rincianKebutuhanKegiatan(
  kegiatan: KegiatanAlokasiPagu,
  pembukuan: PembukuanKegiatan[],
  pengajuanTerverifikasi: PengajuanRAB[],
): RincianKebutuhanAnggaran[] {
  interface Baris {
    kebutuhan: string;
    sekarang: number;
    masuk: number;
    keluar: number;
    pembukuan: PembukuanKebutuhan[];
    urutan: number;
  }
  const barisPerKunci = new Map<string, Baris>();
  let urutanBerikutnya = 0;
  const ambilBaris = (kebutuhan: string): Baris => {
    const kunci = kunciNamaKebutuhan(kebutuhan);
    let baris = barisPerKunci.get(kunci);
    if (!baris) {
      baris = {
        kebutuhan: kebutuhan.trim(), sekarang: 0, masuk: 0, keluar: 0,
        pembukuan: [], urutan: urutanBerikutnya++,
      };
      barisPerKunci.set(kunci, baris);
    }
    return baris;
  };
  for (const r of kegiatan.rincian) {
    ambilBaris(r.kebutuhan).sekarang += Number(r.jumlahAnggaran) || 0;
  }
  // Kejadian pembukuan bernama kebutuhan mengubah baris itu;
  // kejadian tanpa nama rincian (pengalihan lama) masuk baris
  // penyesuaian supaya uang bertambah/berkurang tetap terlihat.
  const NAMA_PENYESUAIAN = "Penyesuaian pengalihan lama tanpa rincian";
  let adaPenyesuaian = false;
  for (const kejadian of pembukuan) {
    const perubahan = kejadian.rincianPembukuan ?? [];
    if (perubahan.length === 0) {
      if (kejadian.jumlah === 0) continue;
      adaPenyesuaian = true;
      const baris = ambilBaris(NAMA_PENYESUAIAN);
      if (kejadian.jumlah > 0) baris.masuk += kejadian.jumlah;
      else baris.keluar += -kejadian.jumlah;
      baris.pembukuan.push({
        idPembukuan: kejadian.idPembukuan, jenis: kejadian.jenis,
        keterangan: kejadian.keterangan, alasan: kejadian.alasan,
        tanggal: kejadian.tanggal, perubahan: kejadian.jumlah,
        saldo: 0, // diisi sesudah anggaran awal baris diketahui
      });
      continue;
    }
    for (const p of perubahan) {
      const baris = ambilBaris(p.kebutuhan);
      if (p.perubahan > 0) baris.masuk += p.perubahan;
      else baris.keluar += -p.perubahan;
      baris.pembukuan.push({
        idPembukuan: kejadian.idPembukuan, jenis: kejadian.jenis,
        keterangan: kejadian.keterangan, alasan: kejadian.alasan,
        tanggal: kejadian.tanggal, perubahan: p.perubahan,
        saldo: p.sesudah,
      });
    }
  }
  const daftar = [...barisPerKunci.values()]
    .sort((a, b) => a.urutan - b.urutan);
  // Selisih jumlah rincian terhadap anggaran kegiatan (pengalihan
  // lama tanpa rincian dan data lama lain) menjadi anggaran
  // sekarang baris penyesuaian, supaya totalnya persis.
  const jumlahRincian = daftar
    .filter((b) => b.kebutuhan !== NAMA_PENYESUAIAN)
    .reduce((s, b) => s + b.sekarang, 0);
  const selisih = kegiatan.anggaranKegiatan - jumlahRincian;
  if (selisih !== 0 || adaPenyesuaian) {
    ambilBaris(NAMA_PENYESUAIAN).sekarang = selisih;
  }
  if (daftar.length === 0) {
    ambilBaris("Belum dirincikan").sekarang = kegiatan.anggaranKegiatan;
  }
  const barisAkhir = [...barisPerKunci.values()]
    .sort((a, b) => a.urutan - b.urutan);
  // Saldo pembukuan penyesuaian dihitung maju dari anggaran awalnya.
  for (const baris of barisAkhir) {
    if (baris.kebutuhan !== NAMA_PENYESUAIAN) continue;
    let saldo = baris.sekarang - baris.masuk + baris.keluar;
    for (const p of baris.pembukuan) {
      saldo += p.perubahan; p.saldo = saldo;
    }
  }

  // Terpakai per kebutuhan dari RAB terverifikasi kegiatan ini.
  const terpakai = barisAkhir.map(() => 0);
  const kapasitas = barisAkhir.map((b) => Math.max(b.sekarang, 0));
  const bobot = barisAkhir.map((b) => Math.max(b.sekarang, 0));
  let belumTerbagi = 0;
  const rabKegiatan = pengajuanTerverifikasi.filter((r) =>
    r.status === "Terverifikasi"
    && kegiatan.idKegiatan != null
    && r.idKegiatanSumber === kegiatan.idKegiatan);
  for (const rab of rabKegiatan) {
    let jumlahDetail = 0;
    for (const item of rab.detail) {
      const subtotal = Math.round(Number(item.subtotal) || 0);
      jumlahDetail += subtotal;
      if (subtotal <= 0) continue;
      const cocok = barisAkhir.map((b, i) => i).filter((i) =>
        barisAkhir[i].kebutuhan !== NAMA_PENYESUAIAN
        && kelompokCocokKebutuhan(item.kelompok, barisAkhir[i].kebutuhan));
      if (cocok.length === 0) { belumTerbagi += subtotal; continue; }
      const bagian = bagiRupiah(subtotal,
        cocok.map((i) => bobot[i]),
        cocok.map((i) => Math.max(kapasitas[i] - terpakai[i], 0)));
      let terbagiItem = 0;
      cocok.forEach((i, j) => { terpakai[i] += bagian[j]; terbagiItem += bagian[j]; });
      belumTerbagi += subtotal - terbagiItem;
    }
    // Selisih total RAB terhadap rincian itemnya (data lama)
    // ikut dialokasikan proporsional.
    belumTerbagi += Math.round(rab.totalBiaya) - jumlahDetail;
  }
  // Sisa terpakai kegiatan yang belum terbagi (termasuk RAB lama
  // tanpa kegiatan sumber yang terikat di total kegiatan) dibagi
  // proporsional terhadap sisa anggaran tiap kebutuhan, supaya
  // total terpakai kebutuhan sama persis dengan kegiatan.
  const targetTerpakai = Math.round(kegiatan.totalTerpakaiKegiatan);
  const sudahTerbagi = terpakai.reduce((s, t) => s + t, 0);
  const sisaBagi = targetTerpakai - sudahTerbagi;
  if (sisaBagi > 0) {
    const bagian = bagiRupiah(sisaBagi, bobot,
      barisAkhir.map((_, i) => Math.max(kapasitas[i] - terpakai[i], 0)));
    bagian.forEach((b, i) => { terpakai[i] += b; });
  } else if (sisaBagi < 0) {
    // Rincian item melebihi total terpakai kegiatan (data lama):
    // kurangi dari kebutuhan terpakai terbesar lebih dulu.
    let kurang = -sisaBagi;
    const urut = barisAkhir.map((_, i) => i)
      .sort((a, b) => terpakai[b] - terpakai[a]);
    for (const i of urut) {
      if (kurang <= 0) break;
      const potong = Math.min(terpakai[i], kurang);
      terpakai[i] -= potong; kurang -= potong;
    }
  }
  void belumTerbagi;

  return barisAkhir.map((baris, i) => ({
    kebutuhan: baris.kebutuhan,
    anggaranAwal: baris.sekarang - baris.masuk + baris.keluar,
    tambahanMasuk: baris.masuk,
    pengalihanKeluar: baris.keluar,
    anggaranSekarang: baris.sekarang,
    terpakai: terpakai[i],
    sisa: baris.sekarang - terpakai[i],
    persenTerpakai: persenDari(terpakai[i], baris.sekarang),
    pembukuan: baris.pembukuan,
  }));
}

// ------------------------------------------------------------------
// Filter Jenis Anggaran benar-benar menyaring baris kebutuhan,
// kegiatan, kartu ringkasan, cetak, dan Excel (audit 22 Desember
// 2026). Semantiknya per baris kebutuhan hasil filter
// bidang/semester/kegiatan/tahun:
//   Semua Anggaran      : semua baris.
//   Anggaran Masuk      : baris yang pernah/sedang membawa uang
//                         (anggaran awal, tambahan masuk, pengalihan
//                         keluar, atau anggaran sekarang bukan nol),
//                         termasuk baris penyesuaian negatif supaya
//                         total masuk tetap sama dengan pagu.
//   Terpakai            : baris terpakai bukan nol (negatif ikut).
//   Sisa/Tidak Terpakai : baris sisa bukan nol (sisa negatif ikut
//                         tampil, tidak ditutupi).
//   Pengajuan           : kegiatan yang punya pengajuan non-Draft
//                         hasil filter yang terikat ke kegiatan itu
//                         sebagai sumber anggaran; semua baris
//                         kebutuhan kegiatan itu tampil. Pengajuan
//                         tanpa kegiatan sumber tidak menempel ke
//                         kegiatan mana pun.
// Kegiatan hanya tampil bila punya baris yang lolos (Pengajuan:
// bila kegiatannya lolos), dan kartu ringkasan dihitung dari baris
// yang tampil, bukan dari seluruh kegiatan.
// ------------------------------------------------------------------

export function barisSesuaiJenisAnggaran(
  baris: RincianKebutuhanAnggaran, jenis: JenisAnggaran,
): boolean {
  switch (jenis) {
    case "Anggaran Masuk":
      return baris.anggaranAwal !== 0 || baris.tambahanMasuk !== 0
        || baris.pengalihanKeluar !== 0 || baris.anggaranSekarang !== 0;
    case "Terpakai": return baris.terpakai !== 0;
    case "Sisa / Tidak Terpakai": return baris.sisa !== 0;
    default: return true; // Semua Anggaran dan Pengajuan (per kegiatan)
  }
}

export interface HasilSaringJenis {
  kegiatan: KegiatanAlokasiPagu[];
  rincianPerKegiatan: Map<number, RincianKebutuhanAnggaran[]>;
}

export function saringJenisAnggaran(
  kegiatan: KegiatanAlokasiPagu[],
  rincianPerKegiatan: Map<number, RincianKebutuhanAnggaran[]>,
  pengajuanHasilFilter: PengajuanRAB[],
  jenis: JenisAnggaran,
): HasilSaringJenis {
  const idKegiatanPengajuan = jenis === "Pengajuan"
    ? new Set(pengajuanHasilFilter
      .filter((r) => r.status !== "Draft" && r.idKegiatanSumber)
      .map((r) => r.idKegiatanSumber as number))
    : null;
  const kegiatanTampil: KegiatanAlokasiPagu[] = [];
  const rincianTampil = new Map<number, RincianKebutuhanAnggaran[]>();
  for (const k of kegiatan) {
    if (k.idKegiatan == null) continue;
    if (idKegiatanPengajuan && !idKegiatanPengajuan.has(k.idKegiatan))
      continue;
    const daftar = (rincianPerKegiatan.get(k.idKegiatan) ?? [])
      .filter((r) => barisSesuaiJenisAnggaran(r, jenis));
    if (jenis !== "Pengajuan" && daftar.length === 0) continue;
    kegiatanTampil.push(k);
    rincianTampil.set(k.idKegiatan, daftar);
  }
  return { kegiatan: kegiatanTampil, rincianPerKegiatan: rincianTampil };
}

/** Kartu ringkasan dari baris kebutuhan yang tampil hasil filter. */
export function ringkasRincianKebutuhan(
  daftar: RincianKebutuhanAnggaran[],
): RingkasanRincian {
  const total = totalRincianKebutuhan(daftar);
  return {
    masuk: total.anggaranSekarang, terpakai: total.terpakai,
    sisa: total.sisa, persenTerpakai: total.persenTerpakai,
    persenSisa: persenDari(total.sisa, total.anggaranSekarang),
  };
}

// ------------------------------------------------------------------
// Rekonsiliasi pagu <-> kegiatan <-> rincian kebutuhan. Selisih
// apa pun dikembalikan sebagai pesan error; halaman menampilkan
// pesan itu dan mengunci cetak/export sampai data konsisten,
// bukan mencetak angka yang tidak klop. Pemanggil membatasi
// cakupan ke bidang hasil filter (semester/kegiatan/jenis tidak
// mempersempit rekonsiliasi karena pagu adalah total satu bidang
// satu tahun anggaran) dan hanya memanggil sesudah data terbaca.
// ------------------------------------------------------------------

const formatSelisih = (nilai: number) =>
  `Rp ${Math.round(nilai).toLocaleString("id-ID")}`;
const selisihNyata = (a: number, b: number) =>
  !Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a - b) > 0.5;

export function rekonsiliasiRincianAnggaran(
  daftarPagu: PaguAnggaran[],
  kegiatan: KegiatanAlokasiPagu[],
  rincianPerKegiatan: Map<number, RincianKebutuhanAnggaran[]>,
): string[] {
  const pesan: string[] = [];
  const paguDisetujui = daftarPagu.filter(
    (p) => p.statusPagu === "Disetujui");
  const kegiatanDisetujui = kegiatan.filter(
    (k) => k.statusPagu === "Disetujui");
  const bidangPagu = new Set(paguDisetujui.map((p) => p.bidang));

  for (const pagu of paguDisetujui) {
    const milikBidang = kegiatanDisetujui.filter(
      (k) => k.bidang === pagu.bidang);
    const jumlahKegiatan = milikBidang.reduce(
      (s, k) => s + k.anggaranKegiatan, 0);
    const terpakaiKegiatan = milikBidang.reduce(
      (s, k) => s + k.totalTerpakaiKegiatan, 0);
    const sisaKegiatan = milikBidang.reduce(
      (s, k) => s + k.sisaAnggaranKegiatan, 0);
    if (selisihNyata(pagu.jumlahPagu, jumlahKegiatan))
      pesan.push(
        `Selisih pagu bidang ${pagu.bidang}: pagu disetujui ` +
        `${formatSelisih(pagu.jumlahPagu)} tidak sama dengan total ` +
        `kegiatan ${formatSelisih(jumlahKegiatan)} ` +
        `(selisih ${formatSelisih(pagu.jumlahPagu - jumlahKegiatan)}).`);
    if (selisihNyata(pagu.totalTerpakai, terpakaiKegiatan))
      pesan.push(
        `Selisih terpakai bidang ${pagu.bidang}: terpakai pagu ` +
        `${formatSelisih(pagu.totalTerpakai)} tidak sama dengan total ` +
        `terpakai kegiatan ${formatSelisih(terpakaiKegiatan)} ` +
        `(selisih ${formatSelisih(pagu.totalTerpakai - terpakaiKegiatan)}).`);
    if (selisihNyata(pagu.sisaPagu, sisaKegiatan)
      || selisihNyata(pagu.sisaPagu, pagu.jumlahPagu - pagu.totalTerpakai))
      pesan.push(
        `Selisih sisa bidang ${pagu.bidang}: sisa pagu ` +
        `${formatSelisih(pagu.sisaPagu)} tidak sama dengan sisa ` +
        `kegiatan ${formatSelisih(sisaKegiatan)} / pagu dikurangi ` +
        `terpakai ${formatSelisih(pagu.jumlahPagu - pagu.totalTerpakai)}.`);
  }
  for (const k of kegiatanDisetujui) {
    if (!k.bidang || !bidangPagu.has(k.bidang))
      pesan.push(
        `Kegiatan ${k.namaKegiatan} berstatus pagu Disetujui tetapi ` +
        `bidangnya (${k.bidang ?? "tidak terbaca"}) tidak punya pagu ` +
        `disetujui pada tahun anggaran ini.`);
    if (selisihNyata(k.sisaAnggaranKegiatan,
      k.anggaranKegiatan - k.totalTerpakaiKegiatan))
      pesan.push(
        `Selisih sisa kegiatan ${k.namaKegiatan}: sisa tercatat ` +
        `${formatSelisih(k.sisaAnggaranKegiatan)} tidak sama dengan ` +
        `anggaran dikurangi terpakai ` +
        `${formatSelisih(k.anggaranKegiatan - k.totalTerpakaiKegiatan)}.`);
    if (k.idKegiatan == null) {
      pesan.push(
        `Kegiatan ${k.namaKegiatan} tidak punya id kegiatan sehingga ` +
        `rincian kebutuhannya tidak bisa direkonsiliasi.`);
      continue;
    }
    const daftar = rincianPerKegiatan.get(k.idKegiatan);
    if (!daftar) {
      pesan.push(
        `Rincian kebutuhan kegiatan ${k.namaKegiatan} belum terbaca ` +
        `sehingga belum bisa direkonsiliasi.`);
      continue;
    }
    const total = totalRincianKebutuhan(daftar);
    if (selisihNyata(total.anggaranSekarang, k.anggaranKegiatan))
      pesan.push(
        `Selisih rincian kegiatan ${k.namaKegiatan}: total anggaran ` +
        `sekarang kebutuhan ${formatSelisih(total.anggaranSekarang)} ` +
        `tidak sama dengan anggaran kegiatan ` +
        `${formatSelisih(k.anggaranKegiatan)}.`);
    if (selisihNyata(total.terpakai, k.totalTerpakaiKegiatan))
      pesan.push(
        `Selisih terpakai rincian kegiatan ${k.namaKegiatan}: total ` +
        `terpakai kebutuhan ${formatSelisih(total.terpakai)} tidak ` +
        `sama dengan terpakai kegiatan ` +
        `${formatSelisih(k.totalTerpakaiKegiatan)}.`);
    if (selisihNyata(total.sisa, k.sisaAnggaranKegiatan))
      pesan.push(
        `Selisih sisa rincian kegiatan ${k.namaKegiatan}: total sisa ` +
        `kebutuhan ${formatSelisih(total.sisa)} tidak sama dengan ` +
        `sisa kegiatan ${formatSelisih(k.sisaAnggaranKegiatan)}.`);
    for (const r of daftar) {
      if (selisihNyata(r.anggaranAwal + r.tambahanMasuk
        - r.pengalihanKeluar, r.anggaranSekarang)
        || selisihNyata(r.anggaranSekarang - r.terpakai, r.sisa))
        pesan.push(
          `Rumus rincian ${r.kebutuhan} pada kegiatan ` +
          `${k.namaKegiatan} tidak klop (awal + masuk - keluar ` +
          `harus sama dengan sekarang, sekarang - terpakai sama ` +
          `dengan sisa).`);
      // Baris penyesuaian pengalihan lama yang sah beranggaran
      // awal nol: seluruhnya dijelaskan pembukuan tanpa rincian.
      // Anggaran awal bukan nol berarti ada selisih rincian yang
      // tidak dijelaskan pembukuan mana pun.
      if (r.kebutuhan.startsWith("Penyesuaian pengalihan lama")
        && selisihNyata(r.anggaranAwal, 0))
        pesan.push(
          `Selisih rincian kegiatan ${k.namaKegiatan} sebesar ` +
          `${formatSelisih(r.anggaranAwal)} tidak dijelaskan ` +
          `pembukuan tambahan/pengalihan mana pun.`);
    }
  }
  const idTerlihat = new Set<number>();
  for (const k of kegiatanDisetujui) {
    if (k.idKegiatan == null) continue;
    if (idTerlihat.has(k.idKegiatan))
      pesan.push(
        `Kegiatan ${k.namaKegiatan} terbaca dobel (id kegiatan ` +
        `${k.idKegiatan}) sehingga totalnya berisiko ganda.`);
    idTerlihat.add(k.idKegiatan);
  }
  return pesan;
}
