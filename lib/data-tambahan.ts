// Pengajuan tambahan pagu sesudah pagu awal disetujui Kepala
// Sekolah (SQL 14):
// - Tambah Kegiatan Baru: kegiatan yang muncul kemudian, dengan
//   rincian kebutuhan langsung jumlah anggaran, diajukan sebagai
//   tambahan pagu ke Kepala Sekolah. Sesudah disetujui kegiatan
//   aktif dan total pagu bertambah; kegiatan lama tidak berubah.
// - Ajukan Tambahan Anggaran kegiatan yang sudah ada: rincian
//   tambahan + alasan wajib, diajukan ke Kepala Sekolah.
//   Sesudah disetujui anggaran kegiatan dan total pagu bertambah.
// Edit langsung hanya saat Draft/Revisi. Tambahan yang sedang
// Diajukan bisa ditarik Waka kembali menjadi Draft dengan alasan.
// Persetujuan atomik lewat RPC putuskan_tambahan_pagu yang juga
// membuat notifikasi untuk Bendahara.

import { DAFTAR_BIDANG, TAHUN_ANGGARAN } from "./data";
import { PESAN_SQL14, bersihCachePagu, semesterDariDb, semesterKeDb, statusPaguDariDb } from "./data-pagu";
import { formatRupiah } from "./format";
import { supabase } from "./supabase";
import type {
  Bidang, JenisTambahanPagu, PengajuanTambahanPagu, RincianTambahanPagu,
  SemesterKegiatan,
} from "./types";

const PESAN_PUTUS =
  "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi.";

interface BarisTambahan {
  id_tambahan: number; id_pagu: number; bidang: string; jenis: string;
  id_kegiatan: number | null; nama_kegiatan: string; semester: string;
  alasan: string | null; total_tambahan: number | string; status: string;
  catatan_verifikasi: string | null; alasan_penarikan: string | null;
  tgl_pengajuan: string | null;
}

const PILIH_TAMBAHAN =
  "id_tambahan, id_pagu, bidang, jenis, id_kegiatan, nama_kegiatan, " +
  "semester, alasan, total_tambahan, status, catatan_verifikasi, " +
  "alasan_penarikan, tgl_pengajuan";

function jenisDariDb(nilai: string): JenisTambahanPagu {
  return nilai === "tambahan_kegiatan" ? "Tambahan Kegiatan" : "Kegiatan Baru";
}
function jenisKeDb(nilai: JenisTambahanPagu): string {
  return nilai === "Tambahan Kegiatan" ? "tambahan_kegiatan" : "kegiatan_baru";
}

/** Semua pengajuan tambahan yang boleh dilihat akun login (RLS). */
export async function ambilTambahanPagu(
  bidang?: Bidang,
): Promise<PengajuanTambahanPagu[]> {
  if (!supabase) return [];
  try {
    let q = supabase.from("pengajuan_tambahan_pagu").select(PILIH_TAMBAHAN);
    if (bidang) q = q.eq("bidang", bidang);
    const { data, error } = await q.order("id_tambahan", { ascending: true });
    if (error || !data) return [];
    const baris = data as unknown as BarisTambahan[];
    if (baris.length === 0) return [];
    const { data: rincianData } = await supabase
      .from("rincian_tambahan_pagu")
      .select("id_rincian_tambahan, id_tambahan, kebutuhan, jumlah_anggaran")
      .in("id_tambahan", baris.map((b) => b.id_tambahan))
      .order("id_rincian_tambahan", { ascending: true });
    const rincianPerTambahan = new Map<number, RincianTambahanPagu[]>();
    for (const r of rincianData ?? []) {
      const daftar = rincianPerTambahan.get(r.id_tambahan) ?? [];
      daftar.push({
        idRincianTambahan: r.id_rincian_tambahan,
        kebutuhan: r.kebutuhan,
        jumlahAnggaran: Number(r.jumlah_anggaran),
      });
      rincianPerTambahan.set(r.id_tambahan, daftar);
    }
    return baris
      .filter((b) => (DAFTAR_BIDANG as string[]).includes(b.bidang))
      .map((b) => ({
        idTambahan: b.id_tambahan,
        idPagu: b.id_pagu,
        bidang: b.bidang as Bidang,
        jenis: jenisDariDb(b.jenis),
        idKegiatan: b.id_kegiatan,
        namaKegiatan: b.nama_kegiatan,
        semester: semesterDariDb(b.semester),
        alasan: b.alasan ?? "",
        totalTambahan: Number(b.total_tambahan),
        status: statusPaguDariDb(b.status),
        catatanVerifikasi: b.catatan_verifikasi,
        alasanPenarikan: b.alasan_penarikan,
        tanggalPengajuan: b.tgl_pengajuan,
        rincian: rincianPerTambahan.get(b.id_tambahan) ?? [],
      }));
  } catch { return []; }
}

export interface IsianTambahanPagu {
  idTambahan?: number;
  bidang: Bidang;
  jenis: JenisTambahanPagu;
  idKegiatan?: number | null;
  namaKegiatan: string;
  semester: SemesterKegiatan;
  alasan: string;
  rincian: RincianTambahanPagu[];
}

/**
 * Simpan draft tambahan pagu atau ajukan ke Kepala Sekolah.
 * Hanya Waka bidangnya dan hanya saat pagu bidang sudah
 * Disetujui; tambahan yang sudah Diajukan/Disetujui terkunci.
 */
export async function simpanTambahanPagu(
  isian: IsianTambahanPagu, ajukan: boolean,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL14 };
  const namaKegiatan = isian.namaKegiatan.trim();
  const alasan = isian.alasan.trim();
  const rincian = isian.rincian
    .map((r) => ({
      kebutuhan: r.kebutuhan.trim(),
      jumlahAnggaran: Number(r.jumlahAnggaran),
    }))
    .filter((r) => r.kebutuhan || r.jumlahAnggaran > 0);
  if (!namaKegiatan)
    return { berhasil: false, pesan: "Nama kegiatan wajib diisi." };
  if (isian.jenis === "Tambahan Kegiatan" && !isian.idKegiatan)
    return { berhasil: false, pesan: "Pilih kegiatan yang diajukan tambahannya terlebih dahulu." };
  if (isian.jenis === "Tambahan Kegiatan" && !alasan)
    return { berhasil: false, pesan: "Alasan tambahan anggaran wajib diisi." };
  if (rincian.length === 0)
    return { berhasil: false, pesan: "Tambahkan minimal satu rincian kebutuhan terlebih dahulu." };
  if (rincian.some((r) => !r.kebutuhan || !(r.jumlahAnggaran > 0)))
    return { berhasil: false, pesan: "Setiap baris rincian wajib berisi nama kebutuhan dan jumlah anggaran yang lebih besar dari nol." };
  const total = rincian.reduce((s, r) => s + r.jumlahAnggaran, 0);
  try {
    const { data: pagu, error: errorPagu } = await supabase
      .from("pagu_anggaran")
      .select("id_pagu, status_pagu")
      .eq("tahun_anggaran", TAHUN_ANGGARAN).eq("bidang", isian.bidang)
      .maybeSingle();
    if (errorPagu || !pagu) return { berhasil: false, pesan: PESAN_SQL14 };
    if (statusPaguDariDb(pagu.status_pagu) !== "Disetujui")
      return { berhasil: false, pesan: `Tambahan pagu hanya bisa diajukan sesudah pagu awal bidang ${isian.bidang} disetujui Kepala Sekolah.` };

    const kolom = {
      id_pagu: pagu.id_pagu,
      bidang: isian.bidang,
      jenis: jenisKeDb(isian.jenis),
      id_kegiatan: isian.jenis === "Tambahan Kegiatan"
        ? isian.idKegiatan : null,
      nama_kegiatan: namaKegiatan,
      semester: semesterKeDb(isian.semester),
      alasan: alasan || null,
      total_tambahan: total,
      // Selalu disimpan draft dulu: rincian diganti sesudahnya,
      // baru status diajukan supaya trigger database memeriksa
      // total terhadap rincian yang sudah baru.
      status: "draft",
      tgl_pengajuan: null,
    };
    let idTambahan = isian.idTambahan ?? 0;
    if (idTambahan) {
      const { data: berubah, error } = await supabase
        .from("pengajuan_tambahan_pagu").update(kolom)
        .eq("id_tambahan", idTambahan)
        .in("status", ["draft", "revisi"])
        .select("id_tambahan");
      if (error) return { berhasil: false, pesan: PESAN_SQL14 };
      if (!berubah || berubah.length === 0)
        return { berhasil: false, pesan: "Tambahan pagu ini tidak bisa diubah karena statusnya sudah berubah. Muat ulang halaman ini." };
    } else {
      const { data: baru, error } = await supabase
        .from("pengajuan_tambahan_pagu").insert(kolom)
        .select("id_tambahan").single();
      if (error || !baru) return { berhasil: false, pesan: PESAN_SQL14 };
      idTambahan = baru.id_tambahan;
    }
    const { error: errorHapus } = await supabase
      .from("rincian_tambahan_pagu").delete()
      .eq("id_tambahan", idTambahan);
    if (errorHapus) return { berhasil: false, pesan: PESAN_SQL14 };
    const { error: errorRincian } = await supabase
      .from("rincian_tambahan_pagu")
      .insert(rincian.map((r) => ({
        id_tambahan: idTambahan,
        kebutuhan: r.kebutuhan,
        jumlah_anggaran: r.jumlahAnggaran,
      })));
    if (errorRincian) return { berhasil: false, pesan: PESAN_SQL14 };
    if (ajukan) {
      const { data: diajukan, error: errorAjukan } = await supabase
        .from("pengajuan_tambahan_pagu")
        .update({ status: "diajukan",
          tgl_pengajuan: new Date().toISOString(),
          alasan_penarikan: null })
        .eq("id_tambahan", idTambahan)
        .in("status", ["draft", "revisi"])
        .select("id_tambahan");
      if (errorAjukan || !diajukan || diajukan.length === 0)
        return { berhasil: false, pesan: PESAN_SQL14 };
    }
    const sebutan = isian.jenis === "Kegiatan Baru"
      ? `Tambahan pagu kegiatan baru "${namaKegiatan}"`
      : `Tambahan anggaran kegiatan "${namaKegiatan}"`;
    return { berhasil: true, pesan: ajukan
      ? `${sebutan} sebesar ${formatRupiah(total)} diajukan ke Kepala Sekolah dan tersimpan di database.`
      : `Draft ${sebutan.toLowerCase()} tersimpan di database.` };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}

/** Hapus draft tambahan pagu yang belum diajukan. */
export async function hapusTambahanPagu(
  idTambahan: number,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL14 };
  try {
    const { data: terhapus, error } = await supabase
      .from("pengajuan_tambahan_pagu").delete()
      .eq("id_tambahan", idTambahan)
      .in("status", ["draft", "revisi"])
      .select("id_tambahan");
    if (error) return { berhasil: false, pesan: PESAN_SQL14 };
    if (!terhapus || terhapus.length === 0)
      return { berhasil: false, pesan: "Draft tambahan ini tidak bisa dihapus karena statusnya sudah berubah. Muat ulang halaman ini." };
    return { berhasil: true, pesan: "Draft tambahan pagu dihapus." };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}

/** Tarik tambahan pagu yang sedang Diajukan kembali menjadi Draft. */
export async function tarikTambahanPagu(
  idTambahan: number, alasan: string,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL14 };
  if (!alasan.trim())
    return { berhasil: false, pesan: "Alasan penarikan tambahan pagu wajib diisi." };
  try {
    const { error } = await supabase.rpc("tarik_tambahan_pagu", {
      p_id_tambahan: idTambahan,
      p_alasan: alasan.trim(),
    });
    if (error) {
      const asli = error.message ?? "";
      if (/tidak bisa ditarik|status/i.test(asli))
        return { berhasil: false, pesan: `Penarikan ditolak database: ${asli}` };
      return { berhasil: false, pesan: PESAN_SQL14 };
    }
    return { berhasil: true, pesan:
      "Pengajuan tambahan pagu ditarik dan kembali menjadi Draft. " +
      "Rinciannya bisa diedit lagi, lalu diajukan ulang ke Kepala Sekolah." };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}

/**
 * Keputusan Kepala Sekolah atas tambahan pagu lewat RPC atomik:
 * Setujui Tambahan menambah anggaran kegiatan/total pagu dan
 * mengaktifkan kegiatan baru; Minta Revisi catatan wajib.
 */
export async function putuskanTambahanPagu(
  idTambahan: number, keputusan: "setujui" | "revisi", catatan: string,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL14 };
  if (keputusan === "revisi" && !catatan.trim())
    return { berhasil: false, pesan: "Isi catatan revisi untuk Waka terlebih dahulu." };
  try {
    const { error } = await supabase.rpc("putuskan_tambahan_pagu", {
      p_id_tambahan: idTambahan,
      p_keputusan: keputusan,
      p_catatan: catatan.trim() || null,
    });
    if (error) {
      const asli = error.message ?? "";
      if (/status|catatan|Kepala Sekolah/i.test(asli))
        return { berhasil: false, pesan: `Keputusan ditolak database: ${asli}` };
      return { berhasil: false, pesan: PESAN_SQL14 };
    }
    bersihCachePagu();
    return { berhasil: true, pesan: keputusan === "setujui"
      ? "Tambahan pagu disetujui: anggaran kegiatan dan total pagu bidang bertambah, notifikasinya terkirim ke Bendahara."
      : "Revisi tambahan pagu diminta dan tersimpan di database. Waka bisa menyusun ulang rincian tambahannya." };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}
