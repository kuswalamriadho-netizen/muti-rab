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
import { PESAN_SQL20, bersihCachePagu, semesterDariDb, semesterKeDb, statusPaguDariDb } from "./data-pagu";
import { formatRupiah } from "./format";
import {
  BATAS_TOTAL_RUPIAH, normalisasiNamaKunci, totalRupiahValid,
} from "./validasi";
import { ambilSemuaBaris, supabase } from "./supabase";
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
  if (nilai === "tambahan_kegiatan") return "Tambahan Kegiatan";
  if (nilai === "kegiatan_baru") return "Kegiatan Baru";
  throw new Error(`Jenis tambahan pagu tidak dikenal: ${nilai}`);
}
function jenisKeDb(nilai: JenisTambahanPagu): string {
  return nilai === "Tambahan Kegiatan" ? "tambahan_kegiatan" : "kegiatan_baru";
}

export interface HasilTambahanPagu {
  daftar: PengajuanTambahanPagu[];
  error: string | null;
}
/** Semua pengajuan tambahan yang boleh dilihat akun login (RLS). */
export async function ambilTambahanPaguHasil(
  bidang?: Bidang,
): Promise<HasilTambahanPagu> {
  if (!supabase) return { daftar: [], error: PESAN_SQL20 };
  try {
    const { data: paguTahun, error: errorPagu } = await supabase.rpc(
      "ambil_pagu_saya", { p_tahun_anggaran: TAHUN_ANGGARAN });
    if (errorPagu || !paguTahun) return { daftar: [], error: PESAN_SQL20 };
    const idPaguTahun = (paguTahun as { id_pagu: number; bidang: string }[])
      .filter((p) => !bidang || p.bidang === bidang)
      .map((p) => p.id_pagu);
    if (idPaguTahun.length === 0) return { daftar: [], error: null };
    const hasil = await ambilSemuaBaris((dari, sampai) => {
      let q = supabase!.from("pengajuan_tambahan_pagu").select(PILIH_TAMBAHAN)
        .in("id_pagu", idPaguTahun);
      if (bidang) q = q.eq("bidang", bidang);
      return q.order("id_tambahan", { ascending: true }).range(dari, sampai);
    });
    if (hasil.error || !hasil.data) return { daftar: [], error: PESAN_SQL20 };
    const baris = hasil.data as unknown as BarisTambahan[];
    if (baris.length === 0) return { daftar: [], error: null };
    const hasilRincian = await ambilSemuaBaris((dari, sampai) => supabase!
      .from("rincian_tambahan_pagu")
      .select("id_rincian_tambahan, id_tambahan, kebutuhan, jumlah_anggaran")
      .in("id_tambahan", baris.map((b) => b.id_tambahan))
      .order("id_rincian_tambahan", { ascending: true }).range(dari, sampai));
    if (hasilRincian.error || !hasilRincian.data)
      return { daftar: [], error: PESAN_SQL20 };
    const rincianPerTambahan = new Map<number, RincianTambahanPagu[]>();
    for (const r of hasilRincian.data as {
      id_rincian_tambahan: number; id_tambahan: number;
      kebutuhan: string; jumlah_anggaran: number | string;
    }[]) {
      const daftar = rincianPerTambahan.get(r.id_tambahan) ?? [];
      daftar.push({
        idRincianTambahan: r.id_rincian_tambahan,
        kebutuhan: r.kebutuhan,
        jumlahAnggaran: Number(r.jumlah_anggaran),
      });
      rincianPerTambahan.set(r.id_tambahan, daftar);
    }
    if (baris.some((b) => !(DAFTAR_BIDANG as string[]).includes(b.bidang)))
      throw new Error("Bidang tambahan pagu tidak dikenal.");
    return { error: null, daftar: baris.map((b) => ({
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
      })) };
  } catch { return { daftar: [], error: PESAN_PUTUS }; }
}
export async function ambilTambahanPagu(
  bidang?: Bidang,
): Promise<PengajuanTambahanPagu[]> {
  return (await ambilTambahanPaguHasil(bidang)).daftar;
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

function pesanRpc(error: { message?: string } | null): string {
  const asli = error?.message?.trim();
  if (!asli || /schema cache|function .* does not exist|could not find the function|SQL|Data API|schema|relation|column/i.test(asli)) return PESAN_SQL20;
  return asli;
}
function kunciBaru(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`;
}

/** Simpan/ajukan tambahan lewat RPC atomik SQL 20. */
export async function simpanTambahanPagu(
  isian: IsianTambahanPagu & { kunciIdempotensi?: string }, ajukan: boolean,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL20 };
  const namaKegiatan = isian.namaKegiatan.trim();
  const alasan = isian.alasan.trim();
  const rincian = isian.rincian.map((r) => ({
    kebutuhan: r.kebutuhan.trim(), jumlahAnggaran: Number(r.jumlahAnggaran),
  })).filter((r) => r.kebutuhan || r.jumlahAnggaran > 0);
  if (!namaKegiatan || namaKegiatan.length > 160)
    return { berhasil: false, pesan: "Nama kegiatan wajib diisi (maksimal 160 karakter)." };
  if (isian.jenis === "Tambahan Kegiatan" && !isian.idKegiatan)
    return { berhasil: false, pesan: "Pilih kegiatan yang diajukan tambahannya terlebih dahulu." };
  if (!alasan || alasan.length > 1000)
    return { berhasil: false, pesan: "Alasan tambahan pagu wajib diisi (maksimal 1000 karakter)." };
  if (rincian.length === 0)
    return { berhasil: false, pesan: "Tambahkan minimal satu rincian kebutuhan terlebih dahulu." };
  const kunci = new Set<string>();
  for (const r of rincian) {
    if (!r.kebutuhan || r.kebutuhan.length > 160
        || !Number.isSafeInteger(r.jumlahAnggaran) || r.jumlahAnggaran <= 0)
      return { berhasil: false, pesan: "Setiap rincian wajib berisi nama kebutuhan dan jumlah anggaran rupiah bulat yang lebih besar dari nol." };
    const k = normalisasiNamaKunci(r.kebutuhan);
    if (kunci.has(k))
      return { berhasil: false, pesan: `Rincian "${r.kebutuhan}" dobel. Gabungkan jumlahnya menjadi satu baris.` };
    kunci.add(k);
  }
  const total = rincian.reduce((sum, r) => sum + r.jumlahAnggaran, 0);
  if (!totalRupiahValid(total))
    return { berhasil: false, pesan: `Total tambahan harus rupiah bulat positif dan tidak melebihi ${formatRupiah(BATAS_TOTAL_RUPIAH)}.` };
  try {
    const { data, error } = await supabase.rpc("simpan_tambahan_pagu", {
      p_id_tambahan: isian.idTambahan ?? null,
      p_bidang: isian.bidang,
      p_tahun_anggaran: TAHUN_ANGGARAN,
      p_jenis: jenisKeDb(isian.jenis),
      p_id_kegiatan: isian.jenis === "Tambahan Kegiatan" ? isian.idKegiatan : null,
      p_nama_kegiatan: namaKegiatan,
      p_semester: semesterKeDb(isian.semester),
      p_alasan: alasan,
      p_ajukan: ajukan,
      p_rincian: rincian.map((r) => ({
        kebutuhan: r.kebutuhan, jumlah_anggaran: r.jumlahAnggaran,
      })),
      p_kunci_idempotensi: isian.kunciIdempotensi ?? kunciBaru(),
    });
    if (error || !data) return { berhasil: false, pesan: pesanRpc(error) };
    const hasil = (Array.isArray(data) ? data[0] : data) as { status?: string };
    const sebutan = isian.jenis === "Kegiatan Baru"
      ? `Tambahan pagu kegiatan baru "${namaKegiatan}"`
      : `Tambahan anggaran kegiatan "${namaKegiatan}"`;
    return { berhasil: true, pesan: hasil.status === "diajukan"
      ? `${sebutan} sebesar ${formatRupiah(total)} diajukan ke Kepala Sekolah dan tersimpan di database.`
      : hasil.status === "revisi"
        ? `Perbaikan ${sebutan.toLowerCase()} tersimpan; status tetap Revisi sampai diajukan ulang.`
        : `Draft ${sebutan.toLowerCase()} tersimpan di database.` };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}

/** Hapus draft/revisi tambahan lewat RPC. */
export async function hapusTambahanPagu(
  idTambahan: number,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL20 };
  try {
    const { error } = await supabase.rpc("hapus_tambahan_pagu", {
      p_id_tambahan: idTambahan,
    });
    if (error) return { berhasil: false, pesan: pesanRpc(error) };
    return { berhasil: true, pesan: "Draft tambahan pagu dihapus." };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}

/** Tarik tambahan Diajukan lewat RPC + notifikasi Kepala Sekolah. */
export async function tarikTambahanPagu(
  idTambahan: number, alasan: string,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL20 };
  if (!alasan.trim() || alasan.trim().length > 1000)
    return { berhasil: false, pesan: "Alasan penarikan tambahan pagu wajib diisi (maksimal 1000 karakter)." };
  try {
    const { error } = await supabase.rpc("tarik_tambahan_pagu", {
      p_id_tambahan: idTambahan, p_alasan: alasan.trim(),
    });
    if (error) return { berhasil: false, pesan: pesanRpc(error) };
    return { berhasil: true, pesan:
      "Pengajuan tambahan pagu ditarik dan kembali menjadi Draft. " +
      "Kepala Sekolah dinotifikasi; rinciannya bisa diedit lagi, lalu diajukan ulang." };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}

/** Keputusan tambahan Kepala Sekolah lewat RPC atomik terkunci. */
export async function putuskanTambahanPagu(
  idTambahan: number, keputusan: "setujui" | "revisi", catatan: string,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL20 };
  if (keputusan === "revisi" && !catatan.trim())
    return { berhasil: false, pesan: "Isi catatan revisi untuk Waka terlebih dahulu." };
  if (catatan.trim().length > 1000)
    return { berhasil: false, pesan: "Catatan verifikasi maksimal 1000 karakter." };
  try {
    const { error } = await supabase.rpc("putuskan_tambahan_pagu", {
      p_id_tambahan: idTambahan, p_keputusan: keputusan,
      p_catatan: catatan.trim() || null,
    });
    if (error) return { berhasil: false, pesan: pesanRpc(error) };
    bersihCachePagu();
    return { berhasil: true, pesan: keputusan === "setujui"
      ? "Tambahan pagu disetujui: anggaran kegiatan dan total pagu bidang bertambah, notifikasinya terkirim ke Bendahara."
      : "Revisi tambahan pagu diminta dan tersimpan di database. Waka bisa menyusun ulang rincian tambahannya." };
  } catch { return { berhasil: false, pesan: PESAN_PUTUS }; }
}
