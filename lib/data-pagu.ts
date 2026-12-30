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
// - Bendahara hanya memonitoring rincian anggaran;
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

import { DAFTAR_BIDANG, TAHUN_ANGGARAN } from "./data";
import { formatRupiah } from "./format";
import { ambilSemuaBaris, supabase } from "./supabase";
import type {
  Bidang, DetailAlokasiPagu, KegiatanAlokasiPagu,
  PembukuanKegiatan,
  PaguAnggaran, SemesterKegiatan, StatusPagu,
} from "./types";

export type SumberDataPagu = "memuat" | "supabase" | "dummy";
export interface HasilPagu { daftar: PaguAnggaran[]; sumber: SumberDataPagu; }

interface BarisPagu {
  id_pagu: number; tahun_anggaran: string; bidang: string;
  jumlah_pagu: number | string; total_terpakai: number | string;
  sisa_pagu: number | string; status_pagu?: string | null;
  catatan_verifikasi_pagu?: string | null;
  alasan_penarikan_pagu?: string | null;
}

const CADANGAN: HasilPagu = { daftar: [], sumber: "dummy" };
const PETA_STATUS: Record<string, StatusPagu> = {
  draft: "Draft", diajukan: "Diajukan", disetujui: "Disetujui", revisi: "Revisi",
};

export function statusPaguDariDb(nilai: string | null | undefined): StatusPagu {
  const status = PETA_STATUS[(nilai ?? "").toLowerCase()];
  if (!status) throw new Error(`Status pagu tidak dikenal: ${nilai ?? "-"}`);
  return status;
}

/** Jumlah pagu yang sudah disetujui Kepala Sekolah (0 bila belum). */
export function paguDisetujui(p: PaguAnggaran): number {
  return p.statusPagu === "Disetujui" ? p.jumlahPagu : 0;
}

let janjiPagu: Promise<HasilPagu> | null = null;
let janjiPaguPada = 0;
let pemilikCachePagu: string | null = null;
const TTL_CACHE_PAGU_MS = 15_000;

export function ambilPaguAnggaranTahun(
  tahunAnggaran: string, paksaMuatUlang = false,
): Promise<HasilPagu> {
  // Cache hanya untuk tahun berjalan; tahun lain dibaca segar.
  const pakaiCache = tahunAnggaran === TAHUN_ANGGARAN;
  if (pakaiCache
    && (paksaMuatUlang || Date.now() - janjiPaguPada > TTL_CACHE_PAGU_MS)) {
    janjiPagu = null;
  }
  if (!pakaiCache || !janjiPagu) {
    if (pakaiCache) janjiPaguPada = Date.now();
    const janji = (async (): Promise<HasilPagu> => {
      if (!supabase) return CADANGAN;
      try {
        const { data: sesi } = await supabase.auth.getSession();
        if (!sesi.session) return CADANGAN;
        if (pemilikCachePagu !== sesi.session.user.id) {
          pemilikCachePagu = sesi.session.user.id;
          janjiPagu = null;
        }
        // RPC SQL 26: guru hanya menerima bidang+status, nominal
        // pagu tidak pernah dikirim ke browser guru.
        const { data, error } = await supabase.rpc("ambil_pagu_saya", {
          p_tahun_anggaran: tahunAnggaran,
        });
        if (error || !data) return CADANGAN;
        if ((data as BarisPagu[]).some(
          (b) => !(DAFTAR_BIDANG as string[]).includes(b.bidang)))
          return CADANGAN;
        const daftar = (data as BarisPagu[]).map((b) => ({
            idPagu: b.id_pagu, tahunAnggaran: b.tahun_anggaran,
            bidang: b.bidang as Bidang, jumlahPagu: Number(b.jumlah_pagu),
            totalTerpakai: Number(b.total_terpakai),
            // Sisa negatif ditampilkan apa adanya sebagai tanda
            // ketidakkonsistenan, tidak ditutupi menjadi nol.
            sisaPagu: Number(b.sisa_pagu),
            statusPagu: statusPaguDariDb(b.status_pagu),
            catatanVerifikasiPagu: b.catatan_verifikasi_pagu ?? null,
            alasanPenarikanPagu: b.alasan_penarikan_pagu ?? null,
          }));
        return { daftar, sumber: "supabase" };
      } catch { return CADANGAN; }
    })().then((hasil) => {
      // Hasil gagal tidak di-cache: percobaan berikut membaca ulang.
      if (pakaiCache && hasil.sumber !== "supabase") janjiPagu = null;
      return hasil;
    });
    if (pakaiCache) janjiPagu = janji;
    return janji;
  }
  return janjiPagu;
}

export function ambilPaguAnggaran(paksaMuatUlang = false): Promise<HasilPagu> {
  return ambilPaguAnggaranTahun(TAHUN_ANGGARAN, paksaMuatUlang);
}

export function totalDari(daftar: PaguAnggaran[]) {
  return {
    // Dashboard/grafik hanya menghitung pagu yang sudah disetujui
    // Kepala Sekolah (total kegiatan yang disetujui).
    totalPagu: daftar.reduce((s, p) => s + paguDisetujui(p), 0),
    totalTerpakai: daftar.reduce(
      (s, p) => s + (p.statusPagu === "Disetujui" ? p.totalTerpakai : 0), 0),
    totalSisaPagu: daftar.reduce(
      (s, p) => s + (p.statusPagu === "Disetujui"
        ? paguDisetujui(p) - p.totalTerpakai : 0), 0),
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
  void sumber;
  return paguKosong(bidang);
}

export function bersihCachePagu(): void { janjiPagu = null; pemilikCachePagu = null; }

export function paguBidangAtauKosong(daftar: PaguAnggaran[], bidang: Bidang | null,
  sumber: SumberDataPagu = "dummy"): PaguAnggaran | null {
  if (!bidang) return null;
  return paguBidangDari(daftar, bidang, sumber);
}

export function labelSumberPagu(sumber: SumberDataPagu): string {
  if (sumber === "memuat") return "Memuat data pagu dari database…";
  return sumber === "supabase"
    ? "Data pagu asli dari database Supabase (bidang yang belum tampil berarti alokasi pagunya belum disusun Waka)"
    : "Data pagu belum bisa dibaca dari database; aksi dinonaktifkan";
}

export const PESAN_SQL11 =
  "Perbaikan database belum terpasang. Hubungi Admin untuk menjalankan SQL terbaru, lalu coba lagi.";
export const PESAN_SQL12 =
  "Perbaikan database belum terpasang. Hubungi Admin untuk menjalankan SQL terbaru, lalu coba lagi.";
export const PESAN_SQL13 =
  "Perbaikan database belum terpasang. Hubungi Admin untuk menjalankan SQL terbaru, lalu coba lagi.";
export const PESAN_SQL14 =
  "Perbaikan database belum terpasang. Hubungi Admin untuk menjalankan SQL terbaru, lalu coba lagi.";
export const PESAN_SQL20 =
  "Perbaikan database belum terpasang. Hubungi Admin untuk menjalankan SQL terbaru, lalu coba lagi.";
const PESAN_PUTUS =
  "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi.";


export interface HasilDetailAlokasi {
  rincian: DetailAlokasiPagu[];
  error: string | null;
}
export async function ambilDetailAlokasiHasil(
  idPagu: number,
): Promise<HasilDetailAlokasi> {
  if (!supabase || !idPagu) return { rincian: [], error: PESAN_SQL20 };
  try {
    const { data, error } = await ambilSemuaBaris((dari, sampai) =>
      supabase!.from("detail_alokasi_pagu")
        .select("id_detail_alokasi, id_kegiatan, kebutuhan, jumlah_anggaran")
        .eq("id_pagu", idPagu)
        .order("id_detail_alokasi", { ascending: true }).range(dari, sampai));
    if (error || !data) return { rincian: [], error: PESAN_SQL20 };
    return { error: null, rincian: data.map((b) => {
      const baris = b as unknown as {
        id_detail_alokasi: number; id_kegiatan?: number | null;
        kebutuhan: string; jumlah_anggaran?: number | string | null;
      };
      return {
        idDetailAlokasi: baris.id_detail_alokasi,
        idKegiatan: baris.id_kegiatan ?? null,
        kebutuhan: baris.kebutuhan,
        jumlahAnggaran: Number(baris.jumlah_anggaran ?? 0),
      };
    }) };
  } catch { return { rincian: [], error: PESAN_PUTUS }; }
}
export async function ambilDetailAlokasi(idPagu: number): Promise<DetailAlokasiPagu[]> {
  return (await ambilDetailAlokasiHasil(idPagu)).rincian;
}

/**
 * Kegiatan alokasi pagu beserta rincian kebutuhannya, urut sesuai
 * susunan Waka. Rincian lama tanpa kegiatan (sebelum SQL 09) tampil
 * sebagai satu kegiatan supaya tidak hilang dari tampilan.
 */
export function semesterDariDb(nilai: string | null | undefined): SemesterKegiatan {
  const semester = (nilai ?? "").toLowerCase();
  if (semester === "genap") return "Genap";
  if (semester === "ganjil") return "Ganjil";
  throw new Error(`Semester tidak dikenal: ${nilai ?? "-"}`);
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
      ? anggaran - terpakai
      : Number(k.sisa_anggaran_kegiatan),
    rincian: rincianKegiatan,
  };
}

const PILIH_KEGIATAN =
  "id_kegiatan, id_pagu, nama_kegiatan, urutan, semester, " +
  "anggaran_awal_kegiatan, anggaran_kegiatan, " +
  "total_terpakai_kegiatan, sisa_anggaran_kegiatan";

async function bacaBarisKegiatan(idPagu?: number): Promise<BarisKegiatan[] | null> {
  if (!supabase) return null;
  const { data, error } = await ambilSemuaBaris<BarisKegiatan>((dari, sampai) => {
    let q = supabase!.from("kegiatan_alokasi_pagu").select(PILIH_KEGIATAN);
    if (idPagu) q = q.eq("id_pagu", idPagu);
    return q.order("urutan", { ascending: true })
      .order("id_kegiatan", { ascending: true }).range(dari, sampai);
  });
  return error || !data ? null : data;
}

export interface HasilKegiatanAlokasi {
  kegiatan: KegiatanAlokasiPagu[];
  error: string | null;
}

export async function ambilKegiatanAlokasiHasil(
  idPagu: number,
): Promise<HasilKegiatanAlokasi> {
  if (!supabase || !idPagu) return { kegiatan: [], error: PESAN_SQL20 };
  try {
    const [hasilRincian, data] = await Promise.all([
      ambilDetailAlokasiHasil(idPagu), bacaBarisKegiatan(idPagu),
    ]);
    if (hasilRincian.error) return { kegiatan: [], error: hasilRincian.error };
    if (!data) return { kegiatan: [], error: PESAN_SQL20 };
    const rincian = hasilRincian.rincian;
    const kegiatan = data.map((k) => petakanKegiatan(k, rincian));
    const tanpaKegiatan = rincian.filter(
      (r) => !kegiatan.some((k) => k.idKegiatan === r.idKegiatan));
    if (tanpaKegiatan.length > 0) {
      return { kegiatan: [], error:
        "Ada rincian alokasi yang tidak terhubung ke kegiatan. " +
        "Periksa data perencanaan sebelum mengambil keputusan." };
    }
    return { kegiatan, error: null };
  } catch { return { kegiatan: [], error: PESAN_PUTUS }; }
}
export async function ambilKegiatanAlokasi(
  idPagu: number,
): Promise<KegiatanAlokasiPagu[]> {
  return (await ambilKegiatanAlokasiHasil(idPagu)).kegiatan;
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
    const hasilRpc = await supabase.rpc("ambil_pagu_saya", {
      p_tahun_anggaran: TAHUN_ANGGARAN });
    const hasil = { error: hasilRpc.error,
      data: (hasilRpc.data as { id_pagu: number; jumlah_pagu: number;
        status_pagu: string; bidang: string }[] | null)
        ?.find((p) => p.bidang === bidang) ?? null };
    if (hasil.error)
      return { kegiatan: [], pesan:
        `Pagu bidang ${bidang} belum terbaca dari database. ` +
        "Muat ulang halaman atau hubungi Admin." };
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
    const hasilKegiatan = await ambilKegiatanAlokasiHasil(hasil.data.id_pagu);
    if (hasilKegiatan.error) return { kegiatan: [], pesan: hasilKegiatan.error };
    const kegiatan = hasilKegiatan.kegiatan.filter((k) => k.idKegiatan);
    if (kegiatan.length === 0)
      return { kegiatan: [], pesan:
        `Pagu bidang ${bidang} sudah disetujui sebesar ` +
        `${formatRupiah(Number(hasil.data.jumlah_pagu))}, tetapi kegiatan ` +
        "alokasinya belum terbaca dari database. " +
        "Klik Muat Ulang Kegiatan atau hubungi Admin." };
    return { kegiatan, pesan: null };
  } catch {
    return { kegiatan: [], pesan: PESAN_PUTUS };
  }
}

/** Semua kegiatan semua bidang (Bendahara/Kepala Sekolah monitoring). */
export async function ambilSemuaKegiatanHasil(
  daftarPagu: PaguAnggaran[],
): Promise<HasilKegiatanAlokasi> {
  if (!supabase) return { kegiatan: [], error: PESAN_SQL20 };
  try {
    const hasil: KegiatanAlokasiPagu[] = [];
    for (const pagu of daftarPagu) {
      if (!pagu.idPagu) continue;
      const dibaca = await ambilKegiatanAlokasiHasil(pagu.idPagu);
      if (dibaca.error) return { kegiatan: [], error: dibaca.error };
      hasil.push(...dibaca.kegiatan.map((k) => ({
        ...k, idPagu: pagu.idPagu, bidang: pagu.bidang,
        statusPagu: pagu.statusPagu, tahunAnggaran: pagu.tahunAnggaran,
      })));
    }
    return { kegiatan: hasil, error: null };
  } catch { return { kegiatan: [], error: PESAN_PUTUS }; }
}
export async function ambilSemuaKegiatan(
  daftarPagu: PaguAnggaran[],
): Promise<KegiatanAlokasiPagu[]> {
  return (await ambilSemuaKegiatanHasil(daftarPagu)).kegiatan;
}

export function subtotalKegiatan(k: KegiatanAlokasiPagu): number {
  return k.rincian.reduce(
    (s, r) => s + (Number(r.jumlahAnggaran) || 0), 0);
}

function kunciIdempotensiBaru(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`;
}
function pesanRpc(error: { message?: string } | null, cadangan = PESAN_SQL20): string {
  const asli = error?.message?.trim();
  if (!asli) return cadangan;
  if (/schema cache|function .* does not exist|could not find the function|SQL|Data API|schema|relation|column/i.test(asli)) return PESAN_SQL20;
  // Pesan teknis/Inggris dari database diterjemahkan; pesan RPC
  // berbahasa Indonesia dari database diteruskan apa adanya.
  if (/numeric field overflow|out of range|too large/i.test(asli))
    return "Nominal terlalu besar. Periksa kembali jumlah anggaran yang diisi.";
  if (/duplicate key|unique constraint|already exists/i.test(asli))
    return "Data yang sama sudah tercatat. Muat ulang halaman lalu periksa kembali.";
  if (/row-level security|permission denied|not authorized|jwt|unauthorized/i.test(asli))
    return "Sesi login tidak berhak melakukan tindakan ini. Keluar lalu masuk lagi, atau hubungi Admin.";
  if (/violates|check constraint|null value|invalid input|foreign key/i.test(asli))
    return "Data tidak memenuhi ketentuan. Periksa kembali isian, lalu coba lagi.";
  return asli;
}

/**
 * Batas nominal wajar alokasi pagu sekolah: jauh di atas kebutuhan
 * nyata, tetapi menolak salah ketik nol berlebih/overflow sebelum
 * sampai ke database dengan pesan yang bisa dipahami Waka.
 */
export const BATAS_RINCIAN_PAGU = 100_000_000_000; // Rp 100 miliar
export const BATAS_TOTAL_PAGU = 1_000_000_000_000; // Rp 1 triliun

/**
 * Simpan alokasi pagu per kegiatan lewat RPC atomik SQL 20.
 * Seluruh kegiatan/rincian/status berubah dalam satu transaksi;
 * kegagalan tidak meninggalkan susunan setengah jadi. Nama kegiatan
 * per semester dan nama rincian per kegiatan tidak boleh dobel.
 */
export async function simpanAlokasiWaka(bidang: Bidang,
  kegiatanMasuk: KegiatanAlokasiPagu[], ajukan: boolean,
  kunciIdempotensi = kunciIdempotensiBaru(),
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL20 };
  const kegiatan = kegiatanMasuk.map((k, i) => ({
    idKegiatan: k.idKegiatan ?? null,
    namaKegiatan: k.namaKegiatan.trim(),
    semester: k.semester ?? "Ganjil", urutan: i + 1,
    rincian: k.rincian.map((r) => ({
      kebutuhan: r.kebutuhan.trim(),
      jumlahAnggaran: Number(r.jumlahAnggaran),
    })).filter((r) => r.kebutuhan || r.jumlahAnggaran > 0),
  })).filter((k) => k.namaKegiatan || k.rincian.length > 0);
  if (kegiatan.length === 0)
    return { berhasil: false, pesan: "Tambahkan minimal satu kegiatan terlebih dahulu." };
  if (kegiatan.some((k) => !k.namaKegiatan || k.namaKegiatan.length > 160))
    return { berhasil: false, pesan: "Setiap kegiatan wajib diberi nama kegiatan (maksimal 160 karakter)." };
  const kunciKegiatan = new Set<string>();
  for (const k of kegiatan) {
    const kunci = `${k.semester}|${k.namaKegiatan.toLowerCase().replace(/\s+/g, " ")}`;
    if (kunciKegiatan.has(kunci))
      return { berhasil: false, pesan: `Kegiatan "${k.namaKegiatan}" semester ${k.semester} dobel. Gabungkan rinciannya menjadi satu kegiatan.` };
    kunciKegiatan.add(kunci);
    const kunciRincian = new Set<string>();
    for (const r of k.rincian) {
      if (!r.kebutuhan || r.kebutuhan.length > 160
          || !Number.isSafeInteger(r.jumlahAnggaran) || r.jumlahAnggaran <= 0)
        return { berhasil: false, pesan: "Setiap rincian wajib berisi nama kebutuhan dan jumlah anggaran rupiah bulat yang lebih besar dari nol." };
      if (r.jumlahAnggaran > BATAS_RINCIAN_PAGU)
        return { berhasil: false, pesan:
          `Rincian "${r.kebutuhan}" sebesar Rp ${r.jumlahAnggaran.toLocaleString("id-ID")} ` +
          `melebihi batas wajar Rp ${BATAS_RINCIAN_PAGU.toLocaleString("id-ID")} per kebutuhan. ` +
          "Periksa kembali, mungkin ada kelebihan angka nol." };
      const kr = r.kebutuhan.toLowerCase().replace(/\s+/g, " ");
      if (kunciRincian.has(kr))
        return { berhasil: false, pesan: `Rincian "${r.kebutuhan}" pada kegiatan "${k.namaKegiatan}" dobel. Gabungkan jumlahnya menjadi satu baris.` };
      kunciRincian.add(kr);
    }
  }
  if (ajukan && kegiatan.some((k) => k.rincian.length === 0))
    return { berhasil: false, pesan: "Setiap kegiatan wajib memiliki minimal satu rincian kebutuhan sebelum pagu diajukan." };
  const total = kegiatan.reduce(
    (sum, k) => sum + k.rincian.reduce((t, r) => t + r.jumlahAnggaran, 0), 0);
  if (ajukan && !(total > 0))
    return { berhasil: false, pesan: "Total pagu yang diajukan harus lebih besar dari nol." };
  if (!Number.isSafeInteger(total) || total > BATAS_TOTAL_PAGU)
    return { berhasil: false, pesan:
      `Total pagu Rp ${total.toLocaleString("id-ID")} melebihi batas wajar ` +
      `Rp ${BATAS_TOTAL_PAGU.toLocaleString("id-ID")}. Periksa kembali rincian ` +
      "kebutuhan, mungkin ada kelebihan angka nol." };
  try {
    const { error } = await supabase.rpc("simpan_perencanaan_pagu", {
      p_bidang: bidang,
      p_tahun_anggaran: TAHUN_ANGGARAN,
      p_ajukan: ajukan,
      p_kegiatan: kegiatan.map((k) => ({
        id_kegiatan: k.idKegiatan,
        nama_kegiatan: k.namaKegiatan,
        semester: semesterKeDb(k.semester),
        urutan: k.urutan,
        rincian: k.rincian.map((r) => ({
          kebutuhan: r.kebutuhan, jumlah_anggaran: r.jumlahAnggaran,
        })),
      })),
      p_kunci_idempotensi: kunciIdempotensi,
    });
    if (error) return { berhasil: false, pesan: pesanRpc(error) };
    bersihCachePagu();
    return { berhasil: true, pesan: ajukan
      ? `Perencanaan Anggaran bidang ${bidang} sebesar ${formatRupiah(total)} diajukan ke Kepala Sekolah dan tersimpan di database.`
      : `Draft Perencanaan Anggaran bidang ${bidang} sebesar ${formatRupiah(total)} tersimpan di database.` };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}

/** Tarik pengajuan pagu lewat RPC atomik (notifikasi Kepala Sekolah). */
export async function tarikPengajuanPagu(bidang: Bidang,
  alasan: string,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL20 };
  if (!alasan.trim() || alasan.trim().length > 1000)
    return { berhasil: false, pesan: "Alasan penarikan pagu wajib diisi (maksimal 1000 karakter)." };
  try {
    const { error } = await supabase.rpc("tarik_pengajuan_pagu", {
      p_bidang: bidang, p_tahun_anggaran: TAHUN_ANGGARAN,
      p_alasan: alasan.trim(),
    });
    if (error) return { berhasil: false, pesan: pesanRpc(error) };
    bersihCachePagu();
    return { berhasil: true, pesan:
      `Pengajuan pagu bidang ${bidang} ditarik dan kembali menjadi Draft. ` +
      "Kegiatan dan rinciannya bisa diedit lagi, lalu pagu diajukan ulang ke Kepala Sekolah." };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}

/** Keputusan Kepala Sekolah lewat RPC atomik yang mengunci pagu. */
export async function verifikasiPaguKepalaSekolah(idPagu: number, bidang: Bidang,
  keputusan: "setujui" | "revisi", catatan: string,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL20 };
  if (keputusan === "revisi" && !catatan.trim())
    return { berhasil: false, pesan: "Isi catatan revisi untuk Waka terlebih dahulu." };
  if (catatan.trim().length > 1000)
    return { berhasil: false, pesan: "Catatan verifikasi maksimal 1000 karakter." };
  try {
    const { error } = await supabase.rpc("putuskan_pagu", {
      p_id_pagu: idPagu, p_keputusan: keputusan,
      p_catatan: catatan.trim() || null,
    });
    if (error) return { berhasil: false, pesan: pesanRpc(error) };
    bersihCachePagu();
    return { berhasil: true, pesan: keputusan === "setujui"
      ? `Pagu bidang ${bidang} disetujui dan tersimpan di database. Guru sekarang bisa mengajukan RAB ke bidang ini.`
      : `Revisi pagu bidang ${bidang} diminta dan tersimpan di database. Waka ${bidang} bisa menyusun ulang kegiatan dan rinciannya.` };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}

export const PESAN_SQL19 = PESAN_SQL20;

/**
 * Alihkan anggaran antar rincian lewat RPC SQL 20: idempoten,
 * pengalihan tepat seluruh rincian asal berhasil, total pagu tetap,
 * pembukuan dan notifikasi Bendahara tercatat satu transaksi.
 */
export async function alihkanAnggaranKegiatan(isian: {
  idKegiatanAsal: number; idRincianAsal: number;
  idKegiatanTujuan: number; idRincianTujuan: number | null;
  namaRincianTujuanBaru: string;
  jumlah: number; alasan: string; kunciIdempotensi?: string;
}): Promise<{ berhasil: boolean; pesan: string }> {
  const { idKegiatanAsal, idRincianAsal, idKegiatanTujuan,
    idRincianTujuan, namaRincianTujuanBaru, jumlah, alasan } = isian;
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL20 };
  if (!idKegiatanAsal || !idKegiatanTujuan)
    return { berhasil: false, pesan: "Pilih kegiatan asal dan kegiatan tujuan terlebih dahulu." };
  if (idKegiatanAsal === idKegiatanTujuan)
    return { berhasil: false, pesan: "Kegiatan asal dan tujuan tidak boleh sama." };
  if (!idRincianAsal)
    return { berhasil: false, pesan: "Pilih rincian asal yang uangnya dialihkan terlebih dahulu." };
  if (!idRincianTujuan && !namaRincianTujuanBaru.trim())
    return { berhasil: false, pesan: "Pilih rincian tujuan yang sudah ada atau isi nama rincian tujuan baru." };
  if (!Number.isSafeInteger(jumlah) || jumlah <= 0)
    return { berhasil: false, pesan: "Jumlah yang dialihkan harus rupiah bulat yang lebih besar dari nol." };
  if (jumlah > BATAS_TOTAL_PAGU)
    return { berhasil: false, pesan:
      `Jumlah yang dialihkan Rp ${jumlah.toLocaleString("id-ID")} melebihi batas wajar ` +
      `Rp ${BATAS_TOTAL_PAGU.toLocaleString("id-ID")}. Periksa kembali, mungkin ada kelebihan angka nol.` };
  if (!alasan.trim() || alasan.trim().length > 1000)
    return { berhasil: false, pesan: "Alasan pengalihan wajib diisi (maksimal 1000 karakter)." };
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
      p_kunci_idempotensi: isian.kunciIdempotensi ?? kunciIdempotensiBaru(),
    });
    if (error) return { berhasil: false, pesan: pesanRpc(error) };
    bersihCachePagu();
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
  const kunciNama = (nama: string) => nama.trim().toLowerCase().replace(/\s+/g, " ");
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
    const hasilBaru = await ambilSemuaBaris((dari, sampai) => supabase!
      .from("pengalihan_anggaran")
      .select("id_pengalihan, id_kegiatan_asal, id_kegiatan_tujuan, nama_rincian_asal, nama_rincian_tujuan, jumlah, alasan, created_at")
      .eq("bidang", bidang)
      .order("created_at", { ascending: true })
      .order("id_pengalihan", { ascending: true }).range(dari, sampai));
    if (hasilBaru.error || !hasilBaru.data) throw new Error(PESAN_SQL20);
    pengalihan = (hasilBaru.data as typeof pengalihan).filter((p) =>
      namaKegiatan.has(p.id_kegiatan_asal)
      || namaKegiatan.has(p.id_kegiatan_tujuan));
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
  } catch (e) { throw e; }
  try {
    const hasilTambahan = await ambilSemuaBaris((dari, sampai) => supabase!
      .from("pengajuan_tambahan_pagu")
      .select("id_tambahan, id_kegiatan, total_tambahan, alasan, tgl_persetujuan, created_at")
      .eq("bidang", bidang).eq("jenis", "tambahan_kegiatan")
      .eq("status", "disetujui")
      .order("tgl_persetujuan", { ascending: true })
      .order("id_tambahan", { ascending: true }).range(dari, sampai));
    if (hasilTambahan.error || !hasilTambahan.data) throw new Error(PESAN_SQL20);
    const tambahan = hasilTambahan.data as {
      id_tambahan: number; id_kegiatan: number | null;
      total_tambahan: number | string; alasan: string | null;
      tgl_persetujuan: string | null; created_at: string;
    }[];
    const daftarTambahan = (tambahan ?? []).filter((t) => t.id_kegiatan && namaKegiatan.has(t.id_kegiatan));
    const rincianPerTambahan = new Map<number, { kebutuhan: string; jumlah: number }[]>();
    if (daftarTambahan.length > 0) {
      const hasilRincian = await ambilSemuaBaris((dari, sampai) => supabase!
        .from("rincian_tambahan_pagu")
        .select("id_rincian_tambahan, id_tambahan, kebutuhan, jumlah_anggaran")
        .in("id_tambahan", daftarTambahan.map((t) => t.id_tambahan))
        .order("id_rincian_tambahan", { ascending: true }).range(dari, sampai));
      if (hasilRincian.error || !hasilRincian.data) throw new Error(PESAN_SQL20);
      const rincian = hasilRincian.data as {
        id_tambahan: number; kebutuhan: string;
        jumlah_anggaran: number | string;
      }[];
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
  } catch (e) { throw e; }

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
    saldoBerjalan.set(kunci, (saldoSekarang.get(kunci) ?? 0) - total);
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
