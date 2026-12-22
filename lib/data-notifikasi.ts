// Notifikasi per role SQL 20: status dibaca per akun pengguna
// (bukan bersama per role/bidang), pagination server, badge dari
// hitungan belum dibaca sebenarnya. RPC membatasi penerima login.

import { DAFTAR_BIDANG } from "./data";
import { normalisasiFormatRupiahPesan } from "./format";
import { supabase } from "./supabase";
import type { Bidang, NotifikasiUmum, Role } from "./types";

function bidangSah(nilai: unknown): Bidang | null {
  return typeof nilai === "string" && (DAFTAR_BIDANG as string[]).includes(nilai)
    ? nilai as Bidang : null;
}
export interface HasilNotifikasi {
  daftar: NotifikasiUmum[];
  totalBelumDibaca: number;
  total: number;
  error: string | null;
}
interface BarisRpc {
  id_notifikasi: number; sumber: string; penerima_role: string;
  penerima_bidang: string | null; id_penerima: number | null;
  jenis: string; judul: string; pesan: string; bidang: string | null;
  id_rab: number | null; id_pagu: number | null; id_tambahan: number | null;
  dibaca_pada: string | null; created_at: string;
}
const PERAN_DARI_DB: Record<string, Role> = {
  admin: "Admin",
  bendahara: "Bendahara", waka: "Waka", staf_guru: "Staf/Guru",
  kepala_sekolah: "Kepala Sekolah",
};

/**
 * Buang salinan notifikasi yang isi dan waktu dibuatnya persis
 * sama (sisa migrasi SQL 17 yang menyalin notifikasi Bendahara
 * ke tabel umum sebelum SQL 22 dijalankan). Baris sumber
 * Bendahara dipertahankan karena memuat rujukan Lihat Rincian;
 * notifikasi sah yang isinya sama tetapi waktunya berbeda
 * tetap tampil semua.
 */
export function dedupeNotifikasi(
  daftar: NotifikasiUmum[],
): NotifikasiUmum[] {
  const terlihat = new Map<string, number>();
  const hasil: NotifikasiUmum[] = [];
  for (const n of daftar) {
    const kunci = [n.penerimaRole, n.jenis, n.judul, n.pesan,
      n.bidang ?? "", n.tanggal].join("|");
    const indeks = terlihat.get(kunci);
    if (indeks === undefined) {
      terlihat.set(kunci, hasil.length);
      hasil.push(n);
    } else if (hasil[indeks].sumber !== "bendahara"
        && n.sumber === "bendahara") {
      hasil[indeks] = n;
    }
  }
  return hasil;
}

export async function ambilNotifikasiSayaHasil(
  peran: Role, batas = 100, geser = 0,
): Promise<HasilNotifikasi> {
  if (!supabase) return { daftar: [], totalBelumDibaca: 0, total: 0,
    error: "Database belum terhubung." };
  try {
    const { data, error } = await supabase.rpc("ambil_notifikasi_saya", {
      p_batas: Math.min(Math.max(batas, 1), 500),
      p_geser: Math.max(geser, 0),
    });
    if (error || !data) return { daftar: [], totalBelumDibaca: 0, total: 0,
      error: "Notifikasi belum bisa dibaca. Jalankan SQL 20 dan 22, lalu ekspos fungsi ambil_notifikasi_saya." };
    const hasil = data as {
      daftar?: BarisRpc[]; total_belum_dibaca?: number; total?: number;
    };
    const mentah = (hasil.daftar ?? []).map((b) => ({
      idNotifikasi: b.id_notifikasi,
      sumber: b.sumber === "bendahara" ? "bendahara" as const
        : "umum" as const,
      penerimaRole: PERAN_DARI_DB[b.penerima_role] ?? peran,
      penerimaBidang: bidangSah(b.penerima_bidang),
      idPenerima: b.id_penerima,
      jenis: b.jenis, judul: b.judul,
      pesan: normalisasiFormatRupiahPesan(b.pesan ?? ""),
      bidang: bidangSah(b.bidang),
      idRab: b.id_rab, idPagu: b.id_pagu, idTambahan: b.id_tambahan,
      dibacaPada: b.dibaca_pada, tanggal: b.created_at,
    }));
    const daftar = dedupeNotifikasi(mentah);
    const totalServer = Number(hasil.total ?? mentah.length);
    // Bila seluruh daftar termuat dalam satu halaman, hitungan
    // badge disesuaikan dengan hasil dedupe; bila masih ada
    // halaman lain, hitungan server (sesudah SQL 22) yang benar.
    const semuaTermuat = geser === 0 && mentah.length >= totalServer;
    return {
      error: null,
      totalBelumDibaca: semuaTermuat
        ? daftar.filter((n) => !n.dibacaPada).length
        : Number(hasil.total_belum_dibaca ?? 0),
      total: semuaTermuat ? daftar.length : totalServer,
      daftar,
    };
  } catch {
    return { daftar: [], totalBelumDibaca: 0, total: 0,
      error: "Sambungan ke database terputus." };
  }
}

export async function ambilNotifikasiSaya(
  peran: Role, batas = 500, geser = 0,
): Promise<NotifikasiUmum[]> {
  return (await ambilNotifikasiSayaHasil(peran, batas, geser)).daftar;
}

export async function tandaiNotifikasiSayaDibaca(
  _peran: Role, notifikasi?: NotifikasiUmum,
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.rpc("tandai_notifikasi_dibaca", {
      p_sumber: notifikasi?.sumber ?? null,
      p_id_notifikasi: notifikasi?.idNotifikasi ?? null,
    });
    return !error;
  } catch { return false; }
}
