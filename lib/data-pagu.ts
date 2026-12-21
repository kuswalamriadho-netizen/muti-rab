// Data pagu anggaran asli dari Supabase.
//
// Aturan peran revisi 21 Desember 2026:
// - Waka menyusun Perencanaan Anggaran bidangnya sendiri per Kegiatan
//   per semester: di dalam tiap kegiatan dirincikan kebutuhan
//   beserta jumlah anggarannya langsung, tanpa volume/satuan/
//   harga satuan. Subtotal per kegiatan adalah jumlah rincian
//   itu, lalu total pagu adalah jumlah subtotal semua kegiatan.
//   Pagu dimulai dari kosong (Rp 0) dan diajukan ke Kepala
//   Sekolah. Volume/satuan/harga satuan hanya ada di RAB guru.
// - Kepala Sekolah memverifikasi pagu semua bidang (Setujui Pagu /
//   Minta Revisi dengan catatan) melihat rincian per kegiatan.
// - Bendahara hanya memonitoring dan melihat rincian terpakai;
//   Bendahara tidak menetapkan/mengedit pagu.
// - Pengajuan RAB guru hanya bisa diajukan ke bidang yang pagunya
//   berstatus Disetujui Kepala Sekolah.
//
// Query kosong adalah keadaan asli (alokasi belum disusun Waka);
// data contoh hanya cadangan bila Supabase belum terhubung/error.
// Sebelum SQL 12 (Rincian_Alokasi_Langsung_Jumlah_MUTI-RAB.sql)
// dijalankan, kolom jumlah_anggaran belum ada: rincian lama
// dibaca dari subtotal lamanya dan penyimpanan memakai cadangan
// volume 1, satuan Paket, harga_satuan = jumlah anggaran, dengan
// pesan jujur di hasil simpan. Tampilan tetap tanpa volume.
// total_terpakai adalah riwayat pengajuan terverifikasi dan tetap
// tercatat walau pagu dikosongkan; sisa pagu tampil tidak negatif.

import { DAFTAR_BIDANG, TAHUN_ANGGARAN, paguAnggaran as paguDummy } from "./data";
import { formatRupiah } from "./format";
import { supabase } from "./supabase";
import type {
  Bidang, DetailAlokasiPagu, KegiatanAlokasiPagu,
  PembukuanKegiatan,
  PaguAnggaran, SemesterKegiatan, StatusPagu,
} from "./types";

export type SumberDataPagu = "supabase" | "dummy";
export interface HasilPagu { daftar: PaguAnggaran[]; sumber: SumberDataPagu; }

interface BarisPagu {
  id_pagu: number; tahun_anggaran: string; bidang: string;
  jumlah_pagu: number | string; total_terpakai: number | string;
  sisa_pagu: number | string; status_pagu?: string | null;
  catatan_verifikasi_pagu?: string | null;
  alasan_penarikan_pagu?: string | null;
}

const CADANGAN: HasilPagu = { daftar: paguDummy, sumber: "dummy" };
const PETA_STATUS: Record<string, StatusPagu> = {
  draft: "Draft", diajukan: "Diajukan", disetujui: "Disetujui", revisi: "Revisi",
};

export function statusPaguDariDb(nilai: string | null | undefined): StatusPagu {
  return PETA_STATUS[(nilai ?? "disetujui").toLowerCase()] ?? "Disetujui";
}

/** Jumlah pagu yang sudah disetujui Kepala Sekolah (0 bila belum). */
export function paguDisetujui(p: PaguAnggaran): number {
  return p.statusPagu === "Disetujui" ? p.jumlahPagu : 0;
}

let janjiPagu: Promise<HasilPagu> | null = null;

export function ambilPaguAnggaran(paksaMuatUlang = false): Promise<HasilPagu> {
  if (paksaMuatUlang) janjiPagu = null;
  janjiPagu ??= (async () => {
    if (!supabase) return CADANGAN;
    try {
      let hasil: { data: BarisPagu[] | null; error: unknown } =
        await supabase.from("pagu_anggaran")
        .select("id_pagu, tahun_anggaran, bidang, jumlah_pagu, total_terpakai, sisa_pagu, status_pagu, catatan_verifikasi_pagu, alasan_penarikan_pagu")
        .eq("tahun_anggaran", TAHUN_ANGGARAN).order("id_pagu", { ascending: true });
      if (hasil.error) {
        // Sebelum SQL 13 kolom alasan_penarikan_pagu belum ada.
        hasil = await supabase.from("pagu_anggaran")
          .select("id_pagu, tahun_anggaran, bidang, jumlah_pagu, total_terpakai, sisa_pagu, status_pagu, catatan_verifikasi_pagu")
          .eq("tahun_anggaran", TAHUN_ANGGARAN).order("id_pagu", { ascending: true });
      }
      if (hasil.error) {
        hasil = await supabase.from("pagu_anggaran")
          .select("id_pagu, tahun_anggaran, bidang, jumlah_pagu, total_terpakai, sisa_pagu")
          .eq("tahun_anggaran", TAHUN_ANGGARAN).order("id_pagu", { ascending: true });
      }
      const { data, error } = hasil;
      if (error || !data) return CADANGAN;
      const daftar = data
        .filter((b) => (DAFTAR_BIDANG as string[]).includes(b.bidang))
        .map((b) => ({
          idPagu: b.id_pagu, tahunAnggaran: b.tahun_anggaran,
          bidang: b.bidang as Bidang, jumlahPagu: Number(b.jumlah_pagu),
          totalTerpakai: Number(b.total_terpakai),
          // Sisa tidak ditampilkan negatif: pagu yang dikosongkan
          // dengan riwayat terpakai tampil sisa Rp 0.
          sisaPagu: Math.max(0, Number(b.sisa_pagu)),
          statusPagu: statusPaguDariDb(b.status_pagu),
          catatanVerifikasiPagu: b.catatan_verifikasi_pagu ?? null,
          alasanPenarikanPagu: b.alasan_penarikan_pagu ?? null,
        }));
      return { daftar, sumber: "supabase" as const };
    } catch { return CADANGAN; }
  })();
  return janjiPagu;
}

export function totalDari(daftar: PaguAnggaran[]) {
  return {
    // Dashboard/grafik hanya menghitung pagu yang sudah disetujui
    // Kepala Sekolah (total kegiatan yang disetujui).
    totalPagu: daftar.reduce((s, p) => s + paguDisetujui(p), 0),
    totalTerpakai: daftar.reduce((s, p) => s + p.totalTerpakai, 0),
    totalSisaPagu: daftar.reduce(
      (s, p) => s + Math.max(0, paguDisetujui(p) - p.totalTerpakai), 0),
  };
}

function paguKosong(bidang: Bidang): PaguAnggaran {
  return { idPagu: 0, tahunAnggaran: TAHUN_ANGGARAN, bidang, jumlahPagu: 0,
    totalTerpakai: 0, sisaPagu: 0, statusPagu: "Draft", catatanVerifikasiPagu: null, alasanPenarikanPagu: null };
}

export function paguBidangDari(daftar: PaguAnggaran[], bidang: Bidang,
  sumber: SumberDataPagu = "dummy"): PaguAnggaran {
  const ada = daftar.find((p) => p.bidang === bidang);
  if (ada) return ada;
  if (sumber === "supabase") return paguKosong(bidang);
  return paguDummy.find((p) => p.bidang === bidang) ?? paguDummy[4];
}

export function bersihCachePagu(): void { janjiPagu = null; }

export function paguBidangAtauKosong(daftar: PaguAnggaran[], bidang: Bidang | null,
  sumber: SumberDataPagu = "dummy"): PaguAnggaran {
  if (!bidang) return paguKosong("Humas");
  return paguBidangDari(daftar, bidang, sumber);
}

export function labelSumberPagu(sumber: SumberDataPagu): string {
  return sumber === "supabase"
    ? "Data pagu asli dari database Supabase (bidang yang belum tampil berarti alokasi pagunya belum disusun Waka)"
    : "Data pagu contoh (database Supabase belum terhubung)";
}

export const PESAN_SQL11 =
  "Fitur logika anggaran kegiatan belum bisa disimpan ke database. " +
  "Pastikan skrip Logika_Anggaran_Kegiatan_MUTI-RAB.sql (SQL 11) sudah " +
  "dijalankan di SQL Editor Supabase dan tabel pengalihan_anggaran serta " +
  "notifikasi_bendahara sudah diekspos di Data API (10 of 10), lalu coba lagi.";
export const PESAN_SQL12 =
  "Skrip Rincian_Alokasi_Langsung_Jumlah_MUTI-RAB.sql (SQL 12) belum " +
  "dijalankan di SQL Editor Supabase, jadi jumlah anggaran rincian " +
  "sementara disimpan memakai kolom lama. Jalankan SQL 12 sekali " +
  "supaya rincian alokasi tersimpan langsung sebagai jumlah anggaran.";
export const PESAN_SQL13 =
  "Fitur Tarik Pengajuan Pagu belum bisa disimpan ke database. " +
  "Pastikan skrip Tarik_Pengajuan_Pagu_MUTI-RAB.sql (SQL 13) sudah " +
  "dijalankan di SQL Editor Supabase, lalu coba lagi.";
export const PESAN_SQL14 =
  "Fitur tambahan pagu belum bisa disimpan ke database. " +
  "Pastikan skrip Tambahan_Pagu_Kegiatan_MUTI-RAB.sql (SQL 14) sudah " +
  "dijalankan di SQL Editor Supabase dan tabel pengajuan_tambahan_pagu " +
  "serta rincian_tambahan_pagu sudah diekspos di Data API (12 of 12), " +
  "lalu coba lagi.";
const PESAN_SQL09 =
  "Fitur alokasi per kegiatan belum bisa disimpan ke database. " +
  "Pastikan skrip Alokasi_Per_Kegiatan_MUTI-RAB.sql (SQL 09) sudah " +
  "dijalankan di SQL Editor Supabase dan tabel kegiatan_alokasi_pagu " +
  "sudah diekspos di Data API (8 of 8), lalu coba lagi.";
const PESAN_PUTUS =
  "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi.";

async function profilLogin() {
  if (!supabase) return null;
  const { data: sesi } = await supabase.auth.getSession();
  if (!sesi.session) return null;
  const { data } = await supabase.from("pengguna")
    .select("id_pengguna, role, bidang, is_aktif")
    .eq("auth_user_id", sesi.session.user.id).maybeSingle();
  if (!data || !data.is_aktif) return null;
  return { idPengguna: data.id_pengguna as number, role: data.role as string,
    bidang: data.bidang as string | null };
}

export async function ambilDetailAlokasi(idPagu: number): Promise<DetailAlokasiPagu[]> {
  if (!supabase || !idPagu) return [];
  try {
    // Bentuk final SQL 12: kebutuhan + jumlah_anggaran langsung.
    let hasil = await supabase.from("detail_alokasi_pagu")
      .select("id_detail_alokasi, id_kegiatan, kebutuhan, jumlah_anggaran")
      .eq("id_pagu", idPagu).order("id_detail_alokasi", { ascending: true });
    if (hasil.error) {
      // Sebelum SQL 12: jumlah anggaran dibaca dari subtotal lama
      // (volume x harga satuan), tetap ditampilkan tanpa volume.
      hasil = await supabase.from("detail_alokasi_pagu")
        .select("id_detail_alokasi, id_kegiatan, kebutuhan, subtotal")
        .eq("id_pagu", idPagu).order("id_detail_alokasi", { ascending: true }) as typeof hasil;
    }
    if (hasil.error) {
      // Sebelum SQL 09 kolom id_kegiatan juga belum ada.
      hasil = await supabase.from("detail_alokasi_pagu")
        .select("id_detail_alokasi, kebutuhan, subtotal")
        .eq("id_pagu", idPagu).order("id_detail_alokasi", { ascending: true }) as typeof hasil;
    }
    const { data, error } = hasil;
    if (error || !data) return [];
    return data.map((b) => {
      const baris = b as unknown as {
        id_detail_alokasi: number; id_kegiatan?: number | null;
        kebutuhan: string; jumlah_anggaran?: number | string | null;
        subtotal?: number | string | null;
      };
      return {
        idDetailAlokasi: baris.id_detail_alokasi,
        idKegiatan: baris.id_kegiatan ?? null,
        kebutuhan: baris.kebutuhan,
        jumlahAnggaran: Number(baris.jumlah_anggaran ?? baris.subtotal ?? 0),
      };
    });
  } catch { return []; }
}

/**
 * Kegiatan alokasi pagu beserta rincian kebutuhannya, urut sesuai
 * susunan Waka. Rincian lama tanpa kegiatan (sebelum SQL 09) tampil
 * sebagai satu kegiatan supaya tidak hilang dari tampilan.
 */
export function semesterDariDb(nilai: string | null | undefined): SemesterKegiatan {
  return (nilai ?? "ganjil").toLowerCase() === "genap" ? "Genap" : "Ganjil";
}
export function semesterKeDb(nilai: SemesterKegiatan): string {
  return nilai.toLowerCase();
}

interface BarisKegiatan {
  id_kegiatan: number; id_pagu: number; nama_kegiatan: string; urutan: number;
  semester?: string | null; anggaran_kegiatan?: number | string | null;
  anggaran_awal_kegiatan?: number | string | null;
  total_terpakai_kegiatan?: number | string | null;
  sisa_anggaran_kegiatan?: number | string | null;
}

function petakanKegiatan(
  k: BarisKegiatan, rincian: DetailAlokasiPagu[],
  bidang?: Bidang, statusPagu?: StatusPagu,
): KegiatanAlokasiPagu {
  const rincianKegiatan = rincian.filter((r) => r.idKegiatan === k.id_kegiatan);
  const subtotal = rincianKegiatan.reduce(
    (t, r) => t + (Number(r.jumlahAnggaran) || 0), 0);
  const anggaran = k.anggaran_kegiatan == null
    ? subtotal : Number(k.anggaran_kegiatan);
  const terpakai = Number(k.total_terpakai_kegiatan ?? 0);
  return {
    idKegiatan: k.id_kegiatan, idPagu: k.id_pagu, bidang, statusPagu,
    namaKegiatan: k.nama_kegiatan, semester: semesterDariDb(k.semester),
    urutan: k.urutan,
    anggaranAwalKegiatan: k.anggaran_awal_kegiatan == null
      ? anggaran : Number(k.anggaran_awal_kegiatan),
    anggaranKegiatan: anggaran,
    totalTerpakaiKegiatan: terpakai,
    sisaAnggaranKegiatan: k.sisa_anggaran_kegiatan == null
      ? Math.max(0, anggaran - terpakai)
      : Math.max(0, Number(k.sisa_anggaran_kegiatan)),
    rincian: rincianKegiatan,
  };
}

const PILIH_KEGIATAN =
  "id_kegiatan, id_pagu, nama_kegiatan, urutan, semester, " +
  "anggaran_awal_kegiatan, anggaran_kegiatan, " +
  "total_terpakai_kegiatan, sisa_anggaran_kegiatan";
const PILIH_KEGIATAN_TANPA_AWAL =
  "id_kegiatan, id_pagu, nama_kegiatan, urutan, semester, " +
  "anggaran_kegiatan, total_terpakai_kegiatan, sisa_anggaran_kegiatan";

async function bacaBarisKegiatan(idPagu?: number): Promise<BarisKegiatan[] | null> {
  if (!supabase) return null;
  let q = supabase.from("kegiatan_alokasi_pagu").select(PILIH_KEGIATAN);
  if (idPagu) q = q.eq("id_pagu", idPagu);
  let hasil = await q.order("urutan", { ascending: true })
    .order("id_kegiatan", { ascending: true });
  if (hasil.error) {
    // Sebelum SQL 14 kolom anggaran_awal_kegiatan belum ada;
    // anggaran awal dianggap sama dengan anggaran sekarang.
    let qAwal = supabase.from("kegiatan_alokasi_pagu")
      .select(PILIH_KEGIATAN_TANPA_AWAL);
    if (idPagu) qAwal = qAwal.eq("id_pagu", idPagu);
    hasil = await qAwal.order("urutan", { ascending: true })
      .order("id_kegiatan", { ascending: true }) as typeof hasil;
  }
  if (hasil.error) {
    // Sebelum SQL 11 kolom semester/anggaran kegiatan belum ada.
    let q2 = supabase.from("kegiatan_alokasi_pagu")
      .select("id_kegiatan, id_pagu, nama_kegiatan, urutan");
    if (idPagu) q2 = q2.eq("id_pagu", idPagu);
    hasil = await q2.order("urutan", { ascending: true })
      .order("id_kegiatan", { ascending: true }) as typeof hasil;
  }
  if (hasil.error || !hasil.data) return null;
  return hasil.data as unknown as BarisKegiatan[];
}

export async function ambilKegiatanAlokasi(
  idPagu: number,
): Promise<KegiatanAlokasiPagu[]> {
  if (!supabase || !idPagu) return [];
  try {
    const rincian = await ambilDetailAlokasi(idPagu);
    const data = await bacaBarisKegiatan(idPagu);
    if (!data) {
      return rincian.length > 0
        ? [{ namaKegiatan: "Kegiatan Alokasi", semester: "Ganjil", urutan: 1,
            anggaranKegiatan: rincian.reduce((t, r) => t + r.jumlahAnggaran, 0),
            totalTerpakaiKegiatan: 0,
            sisaAnggaranKegiatan: rincian.reduce((t, r) => t + r.jumlahAnggaran, 0),
            rincian }]
        : [];
    }
    const kegiatan = data.map((k) => petakanKegiatan(k, rincian));
    const tanpaKegiatan = rincian.filter(
      (r) => !kegiatan.some((k) => k.idKegiatan === r.idKegiatan));
    if (tanpaKegiatan.length > 0) {
      const subtotal = tanpaKegiatan.reduce((t, r) => t + r.jumlahAnggaran, 0);
      kegiatan.push({ namaKegiatan: "Kegiatan Alokasi", semester: "Ganjil",
        urutan: kegiatan.length + 1, anggaranKegiatan: subtotal,
        totalTerpakaiKegiatan: 0, sisaAnggaranKegiatan: subtotal,
        rincian: tanpaKegiatan });
    }
    return kegiatan;
  } catch { return []; }
}

export interface HasilKegiatanSumber {
  kegiatan: KegiatanAlokasiPagu[];
  /** Penjelasan jujur bila daftar kosong, null bila ada kegiatan. */
  pesan: string | null;
}

/**
 * Kegiatan sumber anggaran untuk verifikasi Waka, dibaca segar
 * langsung dari database berdasarkan bidang pengajuan. Jalur ini
 * sengaja tidak memakai cache daftar pagu dan tidak memakai id
 * pagu data contoh: halaman verifikasi mulai dari pengajuan
 * contoh dan daftar pagu contoh, sehingga efek lama yang hanya
 * bergantung pada idPagu bisa membaca kegiatan sebelum pagu asli
 * tiba lalu tidak pernah memuat ulang (dropdown kosong padahal
 * pagu bidang sudah disetujui dan kegiatannya ada).
 */
export async function ambilKegiatanSumberBidang(
  bidang: Bidang,
): Promise<HasilKegiatanSumber> {
  if (!supabase)
    return { kegiatan: [], pesan:
      "Database Supabase belum terhubung, kegiatan sumber anggaran " +
      "belum bisa dimuat. Periksa sambungan lalu muat ulang." };
  try {
    let hasil = await supabase.from("pagu_anggaran")
      .select("id_pagu, jumlah_pagu, status_pagu")
      .eq("tahun_anggaran", TAHUN_ANGGARAN).eq("bidang", bidang)
      .maybeSingle();
    if (hasil.error) {
      // Sebelum SQL 08 kolom status_pagu belum ada; pagu lama
      // dianggap disetujui seperti statusPaguDariDb.
      hasil = await supabase.from("pagu_anggaran")
        .select("id_pagu, jumlah_pagu")
        .eq("tahun_anggaran", TAHUN_ANGGARAN).eq("bidang", bidang)
        .maybeSingle() as typeof hasil;
    }
    if (hasil.error)
      return { kegiatan: [], pesan:
        `Pagu bidang ${bidang} belum terbaca dari database. ` +
        "Pastikan tabel pagu_anggaran dan kegiatan_alokasi_pagu sudah " +
        "diekspos di Data API (10 of 10), lalu muat ulang." };
    if (!hasil.data)
      return { kegiatan: [], pesan:
        `Pagu bidang ${bidang} tahun anggaran ${TAHUN_ANGGARAN} belum ` +
        "ada di database, jadi belum ada kegiatan sumber anggaran. " +
        `Waka ${bidang} perlu menyusun alokasi kegiatannya terlebih dahulu.` };
    const status = statusPaguDariDb(
      (hasil.data as { status_pagu?: string | null }).status_pagu);
    if (status !== "Disetujui")
      return { kegiatan: [], pesan:
        `Pagu bidang ${bidang} berstatus ${status}, belum disetujui ` +
        "Kepala Sekolah, jadi kegiatan sumber anggarannya belum bisa " +
        "dipakai menyetujui RAB. Tunggu persetujuan pagu terlebih dahulu." };
    const semua = await ambilKegiatanAlokasi(hasil.data.id_pagu);
    const kegiatan = semua.filter((k) => k.idKegiatan);
    if (kegiatan.length === 0)
      return { kegiatan: [], pesan:
        `Pagu bidang ${bidang} sudah disetujui sebesar ` +
        `${formatRupiah(Number(hasil.data.jumlah_pagu))}, tetapi kegiatan ` +
        "alokasinya belum terbaca dari database. Pastikan SQL 11 sudah " +
        "dijalankan dan tabel kegiatan_alokasi_pagu diekspos di Data API " +
        "(10 of 10), lalu klik Muat Ulang Kegiatan." };
    return { kegiatan, pesan: null };
  } catch {
    return { kegiatan: [], pesan: PESAN_PUTUS };
  }
}

/** Semua kegiatan semua bidang (Bendahara/Kepala Sekolah monitoring). */
export async function ambilSemuaKegiatan(
  daftarPagu: PaguAnggaran[],
): Promise<KegiatanAlokasiPagu[]> {
  if (!supabase || daftarPagu.length === 0) return [];
  try {
    const hasil: KegiatanAlokasiPagu[] = [];
    for (const pagu of daftarPagu) {
      if (!pagu.idPagu) continue;
      const kegiatan = await ambilKegiatanAlokasi(pagu.idPagu);
      hasil.push(...kegiatan.map((k) => ({
        ...k, idPagu: pagu.idPagu, bidang: pagu.bidang,
        statusPagu: pagu.statusPagu,
      })));
    }
    return hasil;
  } catch { return []; }
}

export function subtotalKegiatan(k: KegiatanAlokasiPagu): number {
  return k.rincian.reduce(
    (s, r) => s + (Number(r.jumlahAnggaran) || 0), 0);
}

/**
 * Simpan alokasi pagu per kegiatan bidang Waka yang login.
 * ajukan=false draft, true diajukan ke Kepala Sekolah. Hanya saat
 * status Draft/Revisi; pagu Disetujui terkunci sampai Kepala
 * Sekolah meminta revisi. Mengajukan wajib minimal satu kegiatan
 * bernama dengan minimal satu rincian valid di tiap kegiatan.
 */
export async function simpanAlokasiWaka(bidang: Bidang,
  kegiatanMasuk: KegiatanAlokasiPagu[], ajukan: boolean,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL09 };
  const kegiatan = kegiatanMasuk.map((k, i) => ({
    idKegiatan: k.idKegiatan, namaKegiatan: k.namaKegiatan.trim(),
    semester: k.semester ?? "Ganjil", urutan: i + 1,
    totalTerpakaiKegiatan: Number(k.totalTerpakaiKegiatan ?? 0),
    rincian: k.rincian.map((r) => ({
      kebutuhan: r.kebutuhan.trim(),
      jumlahAnggaran: Number(r.jumlahAnggaran),
    })).filter((r) => r.kebutuhan || r.jumlahAnggaran > 0),
  })).filter((k) => k.namaKegiatan || k.rincian.length > 0);
  if (kegiatan.length === 0)
    return { berhasil: false, pesan: "Tambahkan minimal satu kegiatan terlebih dahulu." };
  if (kegiatan.some((k) => !k.namaKegiatan))
    return { berhasil: false, pesan: "Setiap kegiatan wajib diberi nama kegiatan." };
  if (kegiatan.some((k) => k.rincian.some(
    (r) => !r.kebutuhan || !(r.jumlahAnggaran > 0))))
    return { berhasil: false, pesan: "Setiap baris rincian wajib berisi nama kebutuhan dan jumlah anggaran yang lebih besar dari nol." };
  if (ajukan && kegiatan.some((k) => k.rincian.length === 0))
    return { berhasil: false, pesan: "Setiap kegiatan wajib memiliki minimal satu rincian kebutuhan sebelum pagu diajukan." };
  const total = kegiatan.reduce(
    (s, k) => s + k.rincian.reduce((t, r) => t + r.jumlahAnggaran, 0), 0);
  const kegiatanDiBawahTerpakai = kegiatan.find((k) =>
    k.rincian.reduce((t, r) => t + r.jumlahAnggaran, 0)
      < k.totalTerpakaiKegiatan);
  if (kegiatanDiBawahTerpakai)
    return { berhasil: false, pesan: `Anggaran kegiatan "${kegiatanDiBawahTerpakai.namaKegiatan}" tidak bisa lebih kecil dari yang sudah terpakai (${formatRupiah(kegiatanDiBawahTerpakai.totalTerpakaiKegiatan)}). Naikkan rincian kegiatan itu.` };
  if (ajukan && !(total > 0))
    return { berhasil: false, pesan: "Total pagu yang diajukan harus lebih besar dari nol." };
  try {
    const profil = await profilLogin();
    if (!profil || profil.role !== "waka" || profil.bidang !== bidang)
      return { berhasil: false, pesan: `Hanya Waka ${bidang} aktif yang bisa menyusun alokasi pagu bidang ${bidang}.` };
    const { data: lama, error: errorLama } = await supabase.from("pagu_anggaran")
      .select("id_pagu, total_terpakai, status_pagu")
      .eq("tahun_anggaran", TAHUN_ANGGARAN).eq("bidang", bidang).maybeSingle();
    if (errorLama) return { berhasil: false, pesan: PESAN_SQL09 };
    const statusLama = lama ? statusPaguDariDb(lama.status_pagu) : "Draft";
    if (statusLama === "Disetujui")
      return { berhasil: false, pesan: `Pagu bidang ${bidang} sudah disetujui Kepala Sekolah dan terkunci. Perubahan alokasi baru bisa disusun setelah Kepala Sekolah meminta revisi.` };
    if (statusLama === "Diajukan")
      return { berhasil: false, pesan: `Pagu bidang ${bidang} sedang menunggu persetujuan Kepala Sekolah. Tunggu keputusan Kepala Sekolah sebelum mengubah rincian.` };
    if (lama && total < Number(lama.total_terpakai))
      return { berhasil: false, pesan: `Total alokasi bidang ${bidang} (${formatRupiah(total)}) tidak bisa lebih kecil dari total terpakai riwayat pengajuan terverifikasi (${formatRupiah(Number(lama.total_terpakai))}). Naikkan rincian kegiatannya.` };
    const statusBaru = ajukan ? "diajukan" : "draft";
    let idPagu = lama?.id_pagu ?? 0;
    if (!lama) {
      const { data: baru, error } = await supabase.from("pagu_anggaran")
        .insert({ tahun_anggaran: TAHUN_ANGGARAN, bidang, jumlah_pagu: 0,
          id_pengguna: profil.idPengguna, status_pagu: "draft",
          diajukan_oleh: profil.idPengguna })
        .select("id_pagu").single();
      if (error || !baru) return { berhasil: false, pesan: PESAN_SQL09 };
      idPagu = baru.id_pagu;
    }
    // Kegiatan yang sudah ada dipertahankan id-nya supaya RAB
    // terverifikasi yang memakai kegiatan itu sebagai sumber dan
    // angka terpakainya tidak hilang saat revisi. Kegiatan yang
    // dihapus Waka hanya benar-benar dihapus bila belum terpakai
    // (trigger database menolak penghapusan yang sudah terpakai).
    const kegiatanLama = await ambilKegiatanAlokasi(idPagu);
    let memakaiCadanganSql12 = false;
    const tulisKegiatan = async (
      daftar: typeof kegiatan,
    ): Promise<boolean> => {
      if (!supabase) return false;
      const idDipertahankan = new Set(
        daftar.map((k) => k.idKegiatan).filter(Boolean));
      for (const lamaK of kegiatanLama) {
        if (lamaK.idKegiatan && !idDipertahankan.has(lamaK.idKegiatan)) {
          const { error } = await supabase.from("kegiatan_alokasi_pagu")
            .delete().eq("id_kegiatan", lamaK.idKegiatan);
          if (error) return false;
        }
      }
      for (const k of daftar) {
        const anggaran = k.rincian.reduce(
          (t, r) => t + r.jumlahAnggaran, 0);
        const kolom = { id_pagu: idPagu, nama_kegiatan: k.namaKegiatan,
          semester: semesterKeDb(k.semester), urutan: k.urutan,
          anggaran_kegiatan: anggaran };
        let idKegiatan = k.idKegiatan;
        if (idKegiatan) {
          const { data: berubahK, error } = await supabase
            .from("kegiatan_alokasi_pagu").update(kolom)
            .eq("id_kegiatan", idKegiatan).eq("id_pagu", idPagu)
            .select("id_kegiatan");
          if (error || !berubahK || berubahK.length === 0) return false;
        } else {
          const { data: barisKegiatan, error } = await supabase
            .from("kegiatan_alokasi_pagu").insert(kolom)
            .select("id_kegiatan").single();
          if (error || !barisKegiatan) return false;
          idKegiatan = barisKegiatan.id_kegiatan;
        }
        const { error: errorHapusRincian } = await supabase
          .from("detail_alokasi_pagu").delete()
          .eq("id_kegiatan", idKegiatan);
        if (errorHapusRincian) return false;
        if (k.rincian.length > 0) {
          // Bentuk final SQL 12: kebutuhan + jumlah_anggaran.
          const { error: errorRincian } = await supabase
            .from("detail_alokasi_pagu")
            .insert(k.rincian.map((r) => ({ id_pagu: idPagu,
              id_kegiatan: idKegiatan, kebutuhan: r.kebutuhan,
              jumlah_anggaran: r.jumlahAnggaran })));
          if (errorRincian) {
            // Cadangan sebelum SQL 12: kolom jumlah_anggaran belum
            // ada atau kolom lama masih wajib diisi, jadi jumlah
            // anggaran disimpan sebagai harga_satuan volume 1
            // satuan Paket. Tampilan tetap tanpa volume dan hasil
            // simpan menyebut cadangan ini dengan jujur.
            const { error: errorCadangan } = await supabase
              .from("detail_alokasi_pagu")
              .insert(k.rincian.map((r) => ({ id_pagu: idPagu,
                id_kegiatan: idKegiatan, kebutuhan: r.kebutuhan,
                volume: 1, satuan: "Paket",
                harga_satuan: r.jumlahAnggaran })));
            if (errorCadangan) return false;
            memakaiCadanganSql12 = true;
          }
        }
      }
      return true;
    };
    if (!(await tulisKegiatan(kegiatan))) {
      await tulisKegiatan(kegiatanLama.map((k, i) => ({
        idKegiatan: k.idKegiatan, namaKegiatan: k.namaKegiatan,
        semester: k.semester, urutan: i + 1,
        totalTerpakaiKegiatan: k.totalTerpakaiKegiatan,
        rincian: k.rincian.map((r) => ({
          kebutuhan: r.kebutuhan,
          jumlahAnggaran: Number(r.jumlahAnggaran),
        })),
      })));
      return { berhasil: false, pesan: `${PESAN_SQL12} Susunan kegiatan lama dipulihkan.` };
    }
    const { data: berubah, error } = await supabase.from("pagu_anggaran")
      .update({ jumlah_pagu: total, status_pagu: statusBaru,
        diajukan_oleh: profil.idPengguna,
        tgl_pengajuan_pagu: ajukan ? new Date().toISOString() : null })
      .eq("id_pagu", idPagu).in("status_pagu", ["draft", "revisi"])
      .select("id_pagu");
    if (error) return { berhasil: false, pesan: PESAN_SQL09 };
    if (!berubah || berubah.length === 0)
      return { berhasil: false, pesan: `Pagu bidang ${bidang} tidak bisa diubah karena statusnya sudah berubah. Muat ulang halaman ini.` };
    if (ajukan) {
      // Alasan penarikan lama dibersihkan saat pagu diajukan ulang
      // (abaikan kegagalan sebelum SQL 13, kolomnya belum ada).
      await supabase.from("pagu_anggaran")
        .update({ alasan_penarikan_pagu: null }).eq("id_pagu", idPagu);
    }
    janjiPagu = null;
    const catatanCadangan = memakaiCadanganSql12 ? ` ${PESAN_SQL12}` : "";
    return { berhasil: true, pesan: (ajukan
      ? `Alokasi pagu bidang ${bidang} sebesar ${formatRupiah(total)} diajukan ke Kepala Sekolah dan tersimpan di database.`
      : `Draft alokasi pagu bidang ${bidang} tersimpan di database.`)
      + catatanCadangan };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}


/**
 * Tarik Pengajuan Pagu: Waka menarik pagu bidangnya yang sedang
 * Diajukan (menunggu Kepala Sekolah) kembali menjadi Draft dengan
 * alasan wajib, misalnya salah input jumlah anggaran. Kegiatan
 * bisa diedit lagi dan pagu diajukan ulang. Pagu yang sudah
 * Disetujui tidak bisa ditarik sepihak.
 */
export async function tarikPengajuanPagu(bidang: Bidang,
  alasan: string,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL13 };
  if (!alasan.trim())
    return { berhasil: false, pesan: "Alasan penarikan pagu wajib diisi." };
  try {
    const profil = await profilLogin();
    if (!profil || profil.role !== "waka" || profil.bidang !== bidang)
      return { berhasil: false, pesan: `Hanya Waka ${bidang} aktif yang bisa menarik pengajuan pagu bidang ${bidang}.` };
    const { data: berubah, error } = await supabase.from("pagu_anggaran")
      .update({ status_pagu: "draft",
        alasan_penarikan_pagu: alasan.trim(),
        tgl_pengajuan_pagu: null })
      .eq("tahun_anggaran", TAHUN_ANGGARAN).eq("bidang", bidang)
      .eq("status_pagu", "diajukan")
      .select("id_pagu");
    if (error) return { berhasil: false, pesan: PESAN_SQL13 };
    if (!berubah || berubah.length === 0)
      return { berhasil: false, pesan: `Pengajuan pagu bidang ${bidang} tidak bisa ditarik karena statusnya sudah berubah. Pagu yang sudah disetujui Kepala Sekolah tidak bisa ditarik sepihak. Muat ulang halaman ini.` };
    janjiPagu = null;
    return { berhasil: true, pesan:
      `Pengajuan pagu bidang ${bidang} ditarik dan kembali menjadi Draft. ` +
      "Kegiatan dan rinciannya bisa diedit lagi, lalu pagu diajukan ulang ke Kepala Sekolah." };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}

/**
 * Keputusan Kepala Sekolah: Setujui Pagu (dari Diajukan) atau Minta
 * Revisi dengan catatan wajib (dari Diajukan/Disetujui, membuka
 * kunci alokasi Waka).
 */
export async function verifikasiPaguKepalaSekolah(idPagu: number, bidang: Bidang,
  keputusan: "setujui" | "revisi", catatan: string,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL09 };
  if (keputusan === "revisi" && !catatan.trim())
    return { berhasil: false, pesan: "Isi catatan revisi untuk Waka terlebih dahulu." };
  try {
    const profil = await profilLogin();
    if (!profil || profil.role !== "kepala_sekolah")
      return { berhasil: false, pesan: "Hanya Kepala Sekolah aktif yang bisa memverifikasi pagu." };
    const { data: berubah, error } = await supabase.from("pagu_anggaran")
      .update({ status_pagu: keputusan === "setujui" ? "disetujui" : "revisi",
        catatan_verifikasi_pagu: catatan.trim() || null,
        diverifikasi_oleh: profil.idPengguna,
        tgl_persetujuan_pagu: keputusan === "setujui" ? new Date().toISOString() : null })
      .eq("id_pagu", idPagu)
      .in("status_pagu", keputusan === "setujui" ? ["diajukan"] : ["diajukan", "disetujui"])
      .select("id_pagu");
    if (error) return { berhasil: false, pesan: PESAN_SQL09 };
    if (!berubah || berubah.length === 0)
      return { berhasil: false, pesan: `Pagu bidang ${bidang} tidak bisa diverifikasi karena statusnya sudah berubah. Muat ulang halaman ini.` };
    janjiPagu = null;
    return { berhasil: true, pesan: keputusan === "setujui"
      ? `Pagu bidang ${bidang} disetujui dan tersimpan di database. Guru sekarang bisa mengajukan RAB ke bidang ini.`
      : `Revisi pagu bidang ${bidang} diminta dan tersimpan di database. Waka ${bidang} bisa menyusun ulang kegiatan dan rinciannya.` };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}

export const PESAN_SQL19 =
  "Fitur pengalihan ke rincian tujuan belum bisa disimpan ke database. " +
  "Pastikan skrip Pengalihan_Ke_Rincian_Tujuan_MUTI-RAB.sql (SQL 19) " +
  "sudah dijalankan di SQL Editor Supabase dan fungsi " +
  "alihkan_anggaran_kegiatan tetap diekspos di Data API, lalu coba lagi.";

/**
 * Alihkan kelebihan anggaran satu rincian kegiatan ke rincian
 * kegiatan lain bidang yang sama (pagu sudah disetujui). Rincian
 * tujuan yang sudah ada digabung bertambah satu baris, nama baru
 * menjadi baris rincian baru. Langsung berlaku lewat RPC database
 * yang memvalidasi maks. sisa rincian asal dan sisa kegiatan asal,
 * mencatat riwayat pengalihan beserta rincian asal/tujuan, dan
 * membuat notifikasi untuk Bendahara. Total pagu bidang tetap.
 */
export async function alihkanAnggaranKegiatan(isian: {
  idKegiatanAsal: number; idRincianAsal: number;
  idKegiatanTujuan: number; idRincianTujuan: number | null;
  namaRincianTujuanBaru: string;
  jumlah: number; alasan: string;
}): Promise<{ berhasil: boolean; pesan: string }> {
  const { idKegiatanAsal, idRincianAsal, idKegiatanTujuan,
    idRincianTujuan, namaRincianTujuanBaru, jumlah, alasan } = isian;
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL19 };
  if (!idKegiatanAsal || !idKegiatanTujuan)
    return { berhasil: false, pesan: "Pilih kegiatan asal dan kegiatan tujuan terlebih dahulu." };
  if (idKegiatanAsal === idKegiatanTujuan)
    return { berhasil: false, pesan: "Kegiatan asal dan tujuan tidak boleh sama." };
  if (!idRincianAsal)
    return { berhasil: false, pesan: "Pilih rincian asal yang uangnya dialihkan terlebih dahulu." };
  if (!idRincianTujuan && !namaRincianTujuanBaru.trim())
    return { berhasil: false, pesan: "Pilih rincian tujuan yang sudah ada atau isi nama rincian tujuan baru." };
  if (!(jumlah > 0))
    return { berhasil: false, pesan: "Jumlah yang dialihkan harus lebih besar dari nol." };
  if (!alasan.trim())
    return { berhasil: false, pesan: "Alasan pengalihan wajib diisi." };
  try {
    const { error } = await supabase.rpc("alihkan_anggaran_kegiatan", {
      p_id_kegiatan_asal: idKegiatanAsal,
      p_id_rincian_asal: idRincianAsal,
      p_id_kegiatan_tujuan: idKegiatanTujuan,
      p_id_rincian_tujuan: idRincianTujuan,
      p_nama_rincian_tujuan: idRincianTujuan
        ? null : namaRincianTujuanBaru.trim(),
      p_jumlah: jumlah,
      p_alasan: alasan.trim(),
    });
    if (error) {
      const asli = error.message ?? "";
      if (/sisa|berlebih|tidak cukup|melebihi|rincian/i.test(asli))
        return { berhasil: false, pesan: `Pengalihan ditolak database: ${asli}` };
      return { berhasil: false, pesan: PESAN_SQL19 };
    }
    janjiPagu = null;
    return { berhasil: true, pesan:
      `Pengalihan anggaran sebesar ${formatRupiah(jumlah)} langsung berlaku, ` +
      "total pagu bidang tetap, dan notifikasinya terkirim ke Bendahara." };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}

/**
 * Riwayat pembukuan per kegiatan bidang ini untuk rincian rekap
 * dashboard Waka: pengalihan keluar/masuk antar kegiatan
 * (pengalihan_anggaran) dan tambahan anggaran kegiatan existing
 * yang sudah disetujui Kepala Sekolah (pengajuan_tambahan_pagu).
 * Kembalikan peta id kegiatan -> baris pembukuan urut tanggal.
 * Tabel yang belum ada (SQL 11/14 belum dijalankan) menghasilkan
 * daftar kosong, bukan error.
 *
 * Saldo tiap rincian kebutuhan dihitung kronologis dari kejadian
 * ke kejadian. Saldo awal sebelum kejadian pertama diperoleh dari
 * saldo rincian saat ini dikurangi SELURUH perubahan bernama
 * rincian itu (tambahan disetujui, pengalihan masuk, dan
 * pengalihan keluar), lalu kejadian diputar maju menurut tanggal.
 * Dengan begitu tambahan yang terjadi sebelum pengalihan keluar
 * tetap terbaca benar, misalnya Transportasi Rp 1.000.000
 * + tambahan Rp 500.000 = Rp 1.500.000, lalu pengalihan keluar
 * Rp 500.000 menjadi Rp 1.000.000. Pengalihan lama tanpa nama
 * rincian (sebelum SQL 19) tidak mengubah saldo rincian mana pun.
 */
export async function ambilPembukuanKegiatan(
  bidang: Bidang, kegiatan: KegiatanAlokasiPagu[],
): Promise<Map<number, PembukuanKegiatan[]>> {
  const hasil = new Map<number, PembukuanKegiatan[]>();
  if (!supabase) return hasil;
  const namaKegiatan = new Map(
    kegiatan.filter((k) => k.idKegiatan)
      .map((k) => [k.idKegiatan as number, k.namaKegiatan]));
  const kunciNama = (nama: string) => nama.trim().toLowerCase();
  const kunciRincian = (idKegiatan: number, kebutuhan: string) =>
    `${idKegiatan}|${kunciNama(kebutuhan)}`;

  // Satu kejadian pembukuan beserta perubahan saldo rincian yang
  // ditimbulkannya. Urutan adalah penentu seri bila tanggal dua
  // kejadian sama persis.
  interface PerubahanRincian {
    idKegiatan: number;
    kebutuhan: string;
    jumlah: number;
  }
  interface KejadianPembukuan {
    idKegiatan: number;
    baris: PembukuanKegiatan;
    perubahan: PerubahanRincian[];
    urutan: number;
  }
  const kejadian: KejadianPembukuan[] = [];
  let urutanBerikutnya = 0;
  const catat = (
    idKegiatan: number,
    baris: PembukuanKegiatan,
    perubahan: PerubahanRincian[],
  ) => {
    kejadian.push({ idKegiatan, baris, perubahan, urutan: urutanBerikutnya++ });
  };

  try {
    // Kolom rincian asal/tujuan ada sesudah SQL 19; sebelum itu
    // baca kolom lama supaya pembukuan pengalihan tetap tampil.
    let pengalihan: {
      id_pengalihan: number; id_kegiatan_asal: number;
      id_kegiatan_tujuan: number; jumlah: number | string;
      alasan: string; created_at: string;
      nama_rincian_asal?: string | null;
      nama_rincian_tujuan?: string | null;
    }[] = [];
    const hasilBaru = await supabase
      .from("pengalihan_anggaran")
      .select("id_pengalihan, id_kegiatan_asal, id_kegiatan_tujuan, nama_rincian_asal, nama_rincian_tujuan, jumlah, alasan, created_at")
      .eq("bidang", bidang)
      .order("created_at", { ascending: true });
    if (!hasilBaru.error) {
      pengalihan = hasilBaru.data ?? [];
    } else {
      const hasilLama = await supabase
        .from("pengalihan_anggaran")
        .select("id_pengalihan, id_kegiatan_asal, id_kegiatan_tujuan, jumlah, alasan, created_at")
        .eq("bidang", bidang)
        .order("created_at", { ascending: true });
      pengalihan = hasilLama.data ?? [];
    }
    for (const p of pengalihan) {
      const jumlah = Number(p.jumlah);
      const namaAsal = namaKegiatan.get(p.id_kegiatan_asal) ?? "kegiatan lain";
      const namaTujuan = namaKegiatan.get(p.id_kegiatan_tujuan) ?? "kegiatan lain";
      const rincianAsal = p.nama_rincian_asal?.trim();
      const rincianTujuan = p.nama_rincian_tujuan?.trim();
      catat(p.id_kegiatan_asal, {
        idPembukuan: `pengalihan-keluar-${p.id_pengalihan}`,
        jenis: "Pengalihan Keluar",
        keterangan: rincianAsal && rincianTujuan
          ? `Pengalihan ${rincianAsal} ke ${rincianTujuan} ${namaTujuan}`
          : `Pengalihan ke ${namaTujuan}`,
        alasan: p.alasan, tanggal: p.created_at, jumlah: -jumlah,
      }, rincianAsal ? [{
        idKegiatan: p.id_kegiatan_asal, kebutuhan: rincianAsal, jumlah: -jumlah,
      }] : []);
      catat(p.id_kegiatan_tujuan, {
        idPembukuan: `pengalihan-masuk-${p.id_pengalihan}`,
        jenis: "Pengalihan Masuk",
        keterangan: rincianAsal && rincianTujuan
          ? `Pengalihan ${rincianTujuan} dari ${rincianAsal} ${namaAsal}`
          : `Pengalihan dari ${namaAsal}`,
        alasan: p.alasan, tanggal: p.created_at, jumlah,
      }, rincianTujuan ? [{
        idKegiatan: p.id_kegiatan_tujuan, kebutuhan: rincianTujuan, jumlah,
      }] : []);
    }
  } catch { /* tabel pengalihan belum ada */ }
  try {
    const { data: tambahan } = await supabase
      .from("pengajuan_tambahan_pagu")
      .select("id_tambahan, id_kegiatan, total_tambahan, alasan, tgl_persetujuan, created_at")
      .eq("bidang", bidang).eq("jenis", "tambahan_kegiatan")
      .eq("status", "disetujui")
      .order("tgl_persetujuan", { ascending: true });
    const daftarTambahan = (tambahan ?? []).filter((t) => t.id_kegiatan);
    const rincianPerTambahan = new Map<number, { kebutuhan: string; jumlah: number }[]>();
    if (daftarTambahan.length > 0) {
      const { data: rincian } = await supabase
        .from("rincian_tambahan_pagu")
        .select("id_rincian_tambahan, id_tambahan, kebutuhan, jumlah_anggaran")
        .in("id_tambahan", daftarTambahan.map((t) => t.id_tambahan))
        .order("id_rincian_tambahan", { ascending: true });
      for (const r of rincian ?? []) {
        const daftar = rincianPerTambahan.get(r.id_tambahan) ?? [];
        daftar.push({ kebutuhan: r.kebutuhan, jumlah: Number(r.jumlah_anggaran) });
        rincianPerTambahan.set(r.id_tambahan, daftar);
      }
    }
    for (const t of daftarTambahan) {
      // Gabung rincian bernama sama dalam satu pengajuan, karena
      // tambahan itu digabung ke satu baris rincian kegiatan.
      const gabung = new Map<string, { kebutuhan: string; jumlah: number }>();
      for (const r of rincianPerTambahan.get(t.id_tambahan) ?? []) {
        const kunci = kunciNama(r.kebutuhan);
        const ada = gabung.get(kunci);
        if (ada) ada.jumlah += r.jumlah;
        else gabung.set(kunci, { kebutuhan: r.kebutuhan.trim(), jumlah: r.jumlah });
      }
      catat(t.id_kegiatan as number, {
        idPembukuan: `tambahan-${t.id_tambahan}`,
        jenis: "Tambahan Disetujui",
        keterangan: "Tambahan anggaran disetujui Kepala Sekolah",
        alasan: t.alasan ?? "",
        tanggal: t.tgl_persetujuan ?? t.created_at,
        jumlah: Number(t.total_tambahan),
      }, [...gabung.values()].map((r) => ({
        idKegiatan: t.id_kegiatan as number,
        kebutuhan: r.kebutuhan,
        jumlah: r.jumlah,
      })));
    }
  } catch { /* tabel tambahan belum ada */ }

  // Saldo rincian saat ini per kegiatan per nama (baris dobel lama
  // sebelum SQL 18 dijumlahkan supaya tetap terbaca). Rincian yang
  // sudah habis dan barisnya terhapus tidak ada di peta ini, saldo
  // saat ininya nol.
  const saldoSekarang = new Map<string, number>();
  for (const k of kegiatan) {
    if (!k.idKegiatan) continue;
    for (const r of k.rincian) {
      const kunci = kunciRincian(k.idKegiatan, r.kebutuhan);
      saldoSekarang.set(kunci, (saldoSekarang.get(kunci) ?? 0) + r.jumlahAnggaran);
    }
  }
  // Saldo awal sebelum kejadian pertama: saldo saat ini dikurangi
  // seluruh perubahan tercatat rincian itu, bukan hanya tambahan.
  const totalPerubahan = new Map<string, number>();
  for (const k of kejadian) {
    for (const p of k.perubahan) {
      const kunci = kunciRincian(p.idKegiatan, p.kebutuhan);
      totalPerubahan.set(kunci, (totalPerubahan.get(kunci) ?? 0) + p.jumlah);
    }
  }
  const saldoBerjalan = new Map<string, number>();
  for (const [kunci, total] of totalPerubahan) {
    saldoBerjalan.set(kunci,
      Math.max(0, (saldoSekarang.get(kunci) ?? 0) - total));
  }

  // Putar semua kejadian maju secara kronologis, mengisi saldo
  // sebelum/perubahan/sesudah tiap rincian pada kejadiannya.
  kejadian.sort((a, b) =>
    a.baris.tanggal.localeCompare(b.baris.tanggal) || a.urutan - b.urutan);
  for (const k of kejadian) {
    if (k.perubahan.length > 0) {
      k.baris.rincianPembukuan = k.perubahan.map((p) => {
        const kunci = kunciRincian(p.idKegiatan, p.kebutuhan);
        const sebelum = saldoBerjalan.get(kunci) ?? 0;
        const sesudah = sebelum + p.jumlah;
        saldoBerjalan.set(kunci, sesudah);
        return {
          kebutuhan: p.kebutuhan,
          sebelum,
          perubahan: p.jumlah,
          sesudah,
        };
      });
    }
    const daftar = hasil.get(k.idKegiatan) ?? [];
    daftar.push(k.baris);
    hasil.set(k.idKegiatan, daftar);
  }
  return hasil;
}
