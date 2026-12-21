// Data pagu anggaran asli dari Supabase.
//
// Aturan peran revisi 21 Desember 2026:
// - Waka menyusun Alokasi Anggaran bidangnya sendiri (rincian dulu,
//   total pagu adalah jumlah rincian) lalu mengajukannya.
// - Kepala Sekolah memverifikasi pagu semua bidang (Setujui Pagu /
//   Minta Revisi dengan catatan).
// - Bendahara hanya memonitoring dan melihat rincian terpakai;
//   Bendahara tidak menetapkan/mengedit pagu.
// - Pengajuan RAB guru hanya bisa diajukan ke bidang yang pagunya
//   berstatus Disetujui Kepala Sekolah.
//
// Query kosong adalah keadaan asli (alokasi belum disusun Waka);
// data contoh hanya cadangan bila Supabase belum terhubung/error.
// Sebelum SQL 08 (Revisi_Peran_Pagu_MUTI-RAB.sql) dijalankan, kolom
// status pagu belum ada: pagu lama dibaca apa adanya dan dianggap
// Disetujui (sesuai migrasi SQL 08), penyimpanan alokasi/verifikasi
// memberi pesan jujur untuk menjalankan SQL 08 dulu.

import { DAFTAR_BIDANG, TAHUN_ANGGARAN, paguAnggaran as paguDummy } from "./data";
import { supabase } from "./supabase";
import type { Bidang, DetailAlokasiPagu, PaguAnggaran, StatusPagu } from "./types";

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
          totalTerpakai: Number(b.total_terpakai), sisaPagu: Number(b.sisa_pagu),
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
    totalPagu: daftar.reduce((s, p) => s + p.jumlahPagu, 0),
    totalTerpakai: daftar.reduce((s, p) => s + p.totalTerpakai, 0),
    totalSisaPagu: daftar.reduce((s, p) => s + p.sisaPagu, 0),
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

const PESAN_SQL08 =
  "Fitur alokasi dan verifikasi pagu belum bisa disimpan ke database. " +
  "Pastikan skrip Revisi_Peran_Pagu_MUTI-RAB.sql (SQL 08) sudah " +
  "dijalankan di SQL Editor Supabase, lalu coba lagi.";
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
    const { data, error } = await supabase.from("detail_alokasi_pagu")
      .select("id_detail_alokasi, kebutuhan, volume, satuan, harga_satuan, subtotal")
      .eq("id_pagu", idPagu).order("id_detail_alokasi", { ascending: true });
    if (error || !data) return [];
    return data.map((b) => ({
      idDetailAlokasi: b.id_detail_alokasi, kebutuhan: b.kebutuhan,
      volume: Number(b.volume), satuan: b.satuan,
      hargaSatuan: Number(b.harga_satuan), subtotal: Number(b.subtotal),
    }));
  } catch { return []; }
}

/**
 * Simpan rincian alokasi pagu bidang Waka yang login (rincian dulu,
 * total = jumlah subtotal). ajukan=false draft, true diajukan ke
 * Kepala Sekolah. Hanya saat status Draft/Revisi; pagu Disetujui
 * terkunci sampai Kepala Sekolah meminta revisi.
 */
export async function simpanAlokasiWaka(bidang: Bidang,
  rincian: DetailAlokasiPagu[], ajukan: boolean,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL08 };
  const bersih = rincian.map((r) => ({
    kebutuhan: r.kebutuhan.trim(), volume: Number(r.volume),
    satuan: r.satuan.trim(), hargaSatuan: Number(r.hargaSatuan),
  })).filter((r) => r.kebutuhan || r.volume > 0 || r.hargaSatuan > 0);
  if (bersih.length === 0)
    return { berhasil: false, pesan: "Isi minimal satu baris rincian alokasi terlebih dahulu." };
  if (bersih.some((r) => !r.kebutuhan || !(r.volume > 0) || !r.satuan || !(r.hargaSatuan > 0)))
    return { berhasil: false, pesan: "Setiap baris rincian wajib berisi kebutuhan, volume, satuan, dan harga satuan yang lebih besar dari nol." };
  const total = bersih.reduce((s, r) => s + r.volume * r.hargaSatuan, 0);
  try {
    const profil = await profilLogin();
    if (!profil || profil.role !== "waka" || profil.bidang !== bidang)
      return { berhasil: false, pesan: `Hanya Waka ${bidang} aktif yang bisa menyusun alokasi pagu bidang ${bidang}.` };
    const { data: lama, error: errorLama } = await supabase.from("pagu_anggaran")
      .select("id_pagu, total_terpakai, status_pagu")
      .eq("tahun_anggaran", TAHUN_ANGGARAN).eq("bidang", bidang).maybeSingle();
    if (errorLama) return { berhasil: false, pesan: PESAN_SQL08 };
    const statusLama = lama ? statusPaguDariDb(lama.status_pagu) : "Draft";
    if (statusLama === "Disetujui")
      return { berhasil: false, pesan: `Pagu bidang ${bidang} sudah disetujui Kepala Sekolah dan terkunci. Perubahan alokasi baru bisa disusun setelah Kepala Sekolah meminta revisi.` };
    if (statusLama === "Diajukan")
      return { berhasil: false, pesan: `Pagu bidang ${bidang} sedang menunggu persetujuan Kepala Sekolah. Tunggu keputusan Kepala Sekolah sebelum mengubah rincian.` };
    if (lama && total < Number(lama.total_terpakai))
      return { berhasil: false, pesan: `Total alokasi bidang ${bidang} tidak bisa lebih kecil dari total terpakai yang sudah tercatat. Naikkan rincian alokasinya.` };
    const statusBaru = ajukan ? "diajukan" : "draft";
    let idPagu = lama?.id_pagu ?? 0;
    if (!lama) {
      const { data: baru, error } = await supabase.from("pagu_anggaran")
        .insert({ tahun_anggaran: TAHUN_ANGGARAN, bidang, jumlah_pagu: total,
          id_pengguna: profil.idPengguna, status_pagu: "draft",
          diajukan_oleh: profil.idPengguna })
        .select("id_pagu").single();
      if (error || !baru) return { berhasil: false, pesan: PESAN_SQL08 };
      idPagu = baru.id_pagu;
    }
    // Rincian diganti lebih dulu selagi status Draft/Revisi (RLS
    // rincian hanya membuka dua status itu), rincian lama dicadangkan
    // dan dipulihkan bila insert gagal. Baru sesudahnya total dan
    // status pagu diperbarui; trigger database memeriksa total sama
    // dengan jumlah rincian saat pagu diajukan.
    const rincianLama = await ambilDetailAlokasi(idPagu);
    const { error: errorHapus } = await supabase.from("detail_alokasi_pagu")
      .delete().eq("id_pagu", idPagu);
    if (errorHapus) return { berhasil: false, pesan: PESAN_SQL08 };
    const { error: errorRincian } = await supabase.from("detail_alokasi_pagu")
      .insert(bersih.map((r) => ({ id_pagu: idPagu, kebutuhan: r.kebutuhan,
        volume: r.volume, satuan: r.satuan, harga_satuan: r.hargaSatuan })));
    if (errorRincian) {
      if (rincianLama.length > 0) {
        await supabase.from("detail_alokasi_pagu").insert(
          rincianLama.map((r) => ({ id_pagu: idPagu, kebutuhan: r.kebutuhan,
            volume: r.volume, satuan: r.satuan, harga_satuan: r.hargaSatuan })),
        );
      }
      return { berhasil: false, pesan: "Rincian alokasi gagal tersimpan, rincian lama dipulihkan. Coba simpan lagi." };
    }
    const { data: berubah, error } = await supabase.from("pagu_anggaran")
      .update({ jumlah_pagu: total, status_pagu: statusBaru,
        diajukan_oleh: profil.idPengguna,
        tgl_pengajuan_pagu: ajukan ? new Date().toISOString() : null })
      .eq("id_pagu", idPagu).in("status_pagu", ["draft", "revisi"])
      .select("id_pagu");
    if (error) return { berhasil: false, pesan: PESAN_SQL08 };
    if (!berubah || berubah.length === 0)
      return { berhasil: false, pesan: `Pagu bidang ${bidang} tidak bisa diubah karena statusnya sudah berubah. Muat ulang halaman ini.` };
    janjiPagu = null;
    return { berhasil: true, pesan: ajukan
      ? `Alokasi pagu bidang ${bidang} diajukan ke Kepala Sekolah dan tersimpan di database.`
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
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL08 };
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
    if (error) return { berhasil: false, pesan: PESAN_SQL08 };
    if (!berubah || berubah.length === 0)
      return { berhasil: false, pesan: `Pagu bidang ${bidang} tidak bisa diverifikasi karena statusnya sudah berubah. Muat ulang halaman ini.` };
    janjiPagu = null;
    return { berhasil: true, pesan: keputusan === "setujui"
      ? `Pagu bidang ${bidang} disetujui dan tersimpan di database. Guru sekarang bisa mengajukan RAB ke bidang ini.`
      : `Revisi pagu bidang ${bidang} diminta dan tersimpan di database. Waka ${bidang} bisa menyusun ulang rinciannya.` };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}
