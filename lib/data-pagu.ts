// Data pagu anggaran asli dari Supabase.
//
// Aturan peran revisi 21 Desember 2026:
// - Waka menyusun Alokasi Anggaran bidangnya sendiri per Kegiatan:
//   kegiatan dipecah dulu, di dalam tiap kegiatan dirincikan
//   kebutuhan anggarannya, subtotal per kegiatan, lalu total pagu
//   adalah jumlah subtotal semua kegiatan. Pagu dimulai dari
//   kosong (Rp 0) dan diajukan ke Kepala Sekolah.
// - Kepala Sekolah memverifikasi pagu semua bidang (Setujui Pagu /
//   Minta Revisi dengan catatan) melihat rincian per kegiatan.
// - Bendahara hanya memonitoring dan melihat rincian terpakai;
//   Bendahara tidak menetapkan/mengedit pagu.
// - Pengajuan RAB guru hanya bisa diajukan ke bidang yang pagunya
//   berstatus Disetujui Kepala Sekolah.
//
// Query kosong adalah keadaan asli (alokasi belum disusun Waka);
// data contoh hanya cadangan bila Supabase belum terhubung/error.
// Sebelum SQL 09 (Alokasi_Per_Kegiatan_MUTI-RAB.sql) dijalankan,
// tabel kegiatan belum ada: rincian lama dibaca sebagai satu
// kegiatan dan penyimpanan memberi pesan jujur menjalankan SQL 09.
// total_terpakai adalah riwayat pengajuan terverifikasi dan tetap
// tercatat walau pagu dikosongkan; sisa pagu tampil tidak negatif.

import { DAFTAR_BIDANG, TAHUN_ANGGARAN, paguAnggaran as paguDummy } from "./data";
import { formatRupiah } from "./format";
import { supabase } from "./supabase";
import type {
  Bidang, DetailAlokasiPagu, KegiatanAlokasiPagu, PaguAnggaran, StatusPagu,
} from "./types";

export type SumberDataPagu = "supabase" | "dummy";
export interface HasilPagu { daftar: PaguAnggaran[]; sumber: SumberDataPagu; }

interface BarisPagu {
  id_pagu: number; tahun_anggaran: string; bidang: string;
  jumlah_pagu: number | string; total_terpakai: number | string;
  sisa_pagu: number | string; status_pagu?: string | null;
  catatan_verifikasi_pagu?: string | null;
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
        .select("id_pagu, tahun_anggaran, bidang, jumlah_pagu, total_terpakai, sisa_pagu, status_pagu, catatan_verifikasi_pagu")
        .eq("tahun_anggaran", TAHUN_ANGGARAN).order("id_pagu", { ascending: true });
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
    totalTerpakai: 0, sisaPagu: 0, statusPagu: "Draft", catatanVerifikasiPagu: null };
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
    let hasil = await supabase.from("detail_alokasi_pagu")
      .select("id_detail_alokasi, id_kegiatan, kebutuhan, volume, satuan, harga_satuan, subtotal")
      .eq("id_pagu", idPagu).order("id_detail_alokasi", { ascending: true });
    if (hasil.error) {
      // Sebelum SQL 09 kolom id_kegiatan belum ada.
      hasil = await supabase.from("detail_alokasi_pagu")
        .select("id_detail_alokasi, kebutuhan, volume, satuan, harga_satuan, subtotal")
        .eq("id_pagu", idPagu).order("id_detail_alokasi", { ascending: true }) as typeof hasil;
    }
    const { data, error } = hasil;
    if (error || !data) return [];
    return data.map((b) => ({
      idDetailAlokasi: b.id_detail_alokasi,
      idKegiatan: (b as { id_kegiatan?: number | null }).id_kegiatan ?? null,
      kebutuhan: b.kebutuhan,
      volume: Number(b.volume), satuan: b.satuan,
      hargaSatuan: Number(b.harga_satuan), subtotal: Number(b.subtotal),
    }));
  } catch { return []; }
}

/**
 * Kegiatan alokasi pagu beserta rincian kebutuhannya, urut sesuai
 * susunan Waka. Rincian lama tanpa kegiatan (sebelum SQL 09) tampil
 * sebagai satu kegiatan supaya tidak hilang dari tampilan.
 */
export async function ambilKegiatanAlokasi(
  idPagu: number,
): Promise<KegiatanAlokasiPagu[]> {
  if (!supabase || !idPagu) return [];
  try {
    const rincian = await ambilDetailAlokasi(idPagu);
    const { data, error } = await supabase.from("kegiatan_alokasi_pagu")
      .select("id_kegiatan, nama_kegiatan, urutan")
      .eq("id_pagu", idPagu)
      .order("urutan", { ascending: true })
      .order("id_kegiatan", { ascending: true });
    if (error || !data) {
      return rincian.length > 0
        ? [{ namaKegiatan: "Kegiatan Alokasi", urutan: 1, rincian }]
        : [];
    }
    const kegiatan: KegiatanAlokasiPagu[] = data.map((k) => ({
      idKegiatan: k.id_kegiatan, namaKegiatan: k.nama_kegiatan,
      urutan: k.urutan,
      rincian: rincian.filter((r) => r.idKegiatan === k.id_kegiatan),
    }));
    const tanpaKegiatan = rincian.filter(
      (r) => !kegiatan.some((k) => k.idKegiatan === r.idKegiatan));
    if (tanpaKegiatan.length > 0) {
      kegiatan.push({ namaKegiatan: "Kegiatan Alokasi",
        urutan: kegiatan.length + 1, rincian: tanpaKegiatan });
    }
    return kegiatan;
  } catch { return []; }
}

export function subtotalKegiatan(k: KegiatanAlokasiPagu): number {
  return k.rincian.reduce(
    (s, r) => s + (Number(r.volume) || 0) * (Number(r.hargaSatuan) || 0), 0);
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
    namaKegiatan: k.namaKegiatan.trim(), urutan: i + 1,
    rincian: k.rincian.map((r) => ({
      kebutuhan: r.kebutuhan.trim(), volume: Number(r.volume),
      satuan: r.satuan.trim(), hargaSatuan: Number(r.hargaSatuan),
    })).filter((r) => r.kebutuhan || r.volume > 0 || r.hargaSatuan > 0),
  })).filter((k) => k.namaKegiatan || k.rincian.length > 0);
  if (kegiatan.length === 0)
    return { berhasil: false, pesan: "Tambahkan minimal satu kegiatan terlebih dahulu." };
  if (kegiatan.some((k) => !k.namaKegiatan))
    return { berhasil: false, pesan: "Setiap kegiatan wajib diberi nama kegiatan." };
  if (kegiatan.some((k) => k.rincian.some(
    (r) => !r.kebutuhan || !(r.volume > 0) || !r.satuan || !(r.hargaSatuan > 0))))
    return { berhasil: false, pesan: "Setiap baris rincian wajib berisi kebutuhan, volume, satuan, dan harga satuan yang lebih besar dari nol." };
  if (ajukan && kegiatan.some((k) => k.rincian.length === 0))
    return { berhasil: false, pesan: "Setiap kegiatan wajib memiliki minimal satu rincian kebutuhan sebelum pagu diajukan." };
  const total = kegiatan.reduce(
    (s, k) => s + k.rincian.reduce((t, r) => t + r.volume * r.hargaSatuan, 0), 0);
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
    // Kegiatan dan rincian diganti selagi status Draft/Revisi (RLS
    // hanya membuka dua status itu). Susunan lama dicadangkan dan
    // dipulihkan bila penyimpanan gagal di tengah.
    const kegiatanLama = await ambilKegiatanAlokasi(idPagu);
    const tulisKegiatan = async (
      daftar: typeof kegiatan,
    ): Promise<boolean> => {
      if (!supabase) return false;
      const { error: errorHapusRincian } = await supabase
        .from("detail_alokasi_pagu").delete().eq("id_pagu", idPagu);
      if (errorHapusRincian) return false;
      const { error: errorHapusKegiatan } = await supabase
        .from("kegiatan_alokasi_pagu").delete().eq("id_pagu", idPagu);
      if (errorHapusKegiatan) return false;
      for (const k of daftar) {
        const { data: barisKegiatan, error: errorKegiatan } = await supabase
          .from("kegiatan_alokasi_pagu")
          .insert({ id_pagu: idPagu, nama_kegiatan: k.namaKegiatan,
            urutan: k.urutan })
          .select("id_kegiatan").single();
        if (errorKegiatan || !barisKegiatan) return false;
        if (k.rincian.length > 0) {
          const { error: errorRincian } = await supabase
            .from("detail_alokasi_pagu")
            .insert(k.rincian.map((r) => ({ id_pagu: idPagu,
              id_kegiatan: barisKegiatan.id_kegiatan,
              kebutuhan: r.kebutuhan, volume: r.volume,
              satuan: r.satuan, harga_satuan: r.hargaSatuan })));
          if (errorRincian) return false;
        }
      }
      return true;
    };
    if (!(await tulisKegiatan(kegiatan))) {
      await tulisKegiatan(kegiatanLama.map((k, i) => ({
        namaKegiatan: k.namaKegiatan, urutan: i + 1,
        rincian: k.rincian.map((r) => ({
          kebutuhan: r.kebutuhan, volume: Number(r.volume),
          satuan: r.satuan, hargaSatuan: Number(r.hargaSatuan),
        })),
      })));
      return { berhasil: false, pesan: `${PESAN_SQL09} Susunan kegiatan lama dipulihkan.` };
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
    janjiPagu = null;
    return { berhasil: true, pesan: ajukan
      ? `Alokasi pagu bidang ${bidang} sebesar ${formatRupiah(total)} diajukan ke Kepala Sekolah dan tersimpan di database.`
      : `Draft alokasi pagu bidang ${bidang} tersimpan di database.` };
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
