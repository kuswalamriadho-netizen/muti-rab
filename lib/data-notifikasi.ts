// Notifikasi per role (SQL 17): Waka menerima RAB masuk dan
// keputusan pagu/tambahan bidangnya, Staf/Guru menerima status
// RAB-nya, Kepala Sekolah menerima pagu/tambahan yang menunggu
// verifikasi, Bendahara menerima pagu baru disetujui,
// pengalihan, dan tambahan disetujui. RLS database membatasi
// baris ke penerima yang login; dashboard hanya menampilkan 3
// terbaru belum dibaca, lengkapnya di halaman Notifikasi.
// Sebelum SQL 17 dijalankan tabel umum belum ada: Bendahara
// tetap membaca tabel lama notifikasi_bendahara, role lain
// belum menerima notifikasi.

import { DAFTAR_BIDANG } from "./data";
import { normalisasiFormatRupiahPesan } from "./format";
import { supabase } from "./supabase";
import type { Bidang, NotifikasiUmum, Role } from "./types";

const ROLE_DB: Record<Role, string> = {
  Bendahara: "bendahara",
  Waka: "waka",
  "Staf/Guru": "staf_guru",
  "Kepala Sekolah": "kepala_sekolah",
};

function bidangSah(nilai: string | null): Bidang | null {
  return nilai && (DAFTAR_BIDANG as string[]).includes(nilai)
    ? nilai as Bidang
    : null;
}

interface BarisNotifikasi {
  id_notifikasi: number;
  penerima_role: string;
  penerima_bidang: string | null;
  id_penerima: number | null;
  jenis: string;
  judul: string;
  pesan: string;
  bidang: string | null;
  id_rab: number | null;
  id_pagu: number | null;
  id_tambahan: number | null;
  dibaca_pada: string | null;
  created_at: string;
}

/** Cadangan Bendahara sebelum SQL 17: tabel lama. */
async function ambilNotifikasiBendaharaLama(): Promise<NotifikasiUmum[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.from("notifikasi_bendahara")
      .select("id_notifikasi, jenis, judul, pesan, bidang, dibaca_pada, created_at")
      .order("created_at", { ascending: false }).limit(100);
    if (error || !data) return [];
    return data.map((b) => ({
      idNotifikasi: b.id_notifikasi,
      sumber: "bendahara" as const,
      penerimaRole: "Bendahara" as Role,
      penerimaBidang: null,
      idPenerima: null,
      jenis: b.jenis,
      judul: b.judul,
      // Pesan lama sebelum SQL 15 bisa berpemisah koma.
      pesan: normalisasiFormatRupiahPesan(b.pesan ?? ""),
      bidang: bidangSah(b.bidang),
      idRab: null,
      idPagu: null,
      idTambahan: null,
      dibacaPada: b.dibaca_pada,
      tanggal: b.created_at,
    }));
  } catch { return []; }
}

/** Notifikasi akun yang login untuk role-nya (terbaru dulu). */
export async function ambilNotifikasiSaya(
  peran: Role,
): Promise<NotifikasiUmum[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.from("notifikasi")
      .select(
        "id_notifikasi, penerima_role, penerima_bidang, id_penerima, " +
        "jenis, judul, pesan, bidang, id_rab, id_pagu, id_tambahan, " +
        "dibaca_pada, created_at",
      )
      .eq("penerima_role", ROLE_DB[peran])
      .order("created_at", { ascending: false }).limit(100);
    if (error || !data) {
      return peran === "Bendahara" ? ambilNotifikasiBendaharaLama() : [];
    }
    return (data as unknown as BarisNotifikasi[]).map((b) => ({
      idNotifikasi: b.id_notifikasi,
      sumber: "umum" as const,
      penerimaRole: peran,
      penerimaBidang: bidangSah(b.penerima_bidang),
      idPenerima: b.id_penerima,
      jenis: b.jenis,
      judul: b.judul,
      pesan: normalisasiFormatRupiahPesan(b.pesan ?? ""),
      bidang: bidangSah(b.bidang),
      idRab: b.id_rab,
      idPagu: b.id_pagu,
      idTambahan: b.id_tambahan,
      dibacaPada: b.dibaca_pada,
      tanggal: b.created_at,
    }));
  } catch {
    return peran === "Bendahara" ? ambilNotifikasiBendaharaLama() : [];
  }
}

/**
 * Tandai satu notifikasi dibaca, atau semua notifikasi role
 * ini bila notifikasi tidak diberikan.
 */
export async function tandaiNotifikasiSayaDibaca(
  peran: Role,
  notifikasi?: NotifikasiUmum,
): Promise<void> {
  if (!supabase) return;
  const sekarang = new Date().toISOString();
  try {
    if (notifikasi?.sumber === "bendahara") {
      await supabase.from("notifikasi_bendahara")
        .update({ dibaca_pada: sekarang })
        .is("dibaca_pada", null)
        .eq("id_notifikasi", notifikasi.idNotifikasi);
      return;
    }
    let q = supabase.from("notifikasi")
      .update({ dibaca_pada: sekarang })
      .is("dibaca_pada", null)
      .eq("penerima_role", ROLE_DB[peran]);
    if (notifikasi) q = q.eq("id_notifikasi", notifikasi.idNotifikasi);
    const { error } = await q;
    if (error && peran === "Bendahara") {
      // Tabel umum belum ada (SQL 17 belum dijalankan).
      let lama = supabase.from("notifikasi_bendahara")
        .update({ dibaca_pada: sekarang })
        .is("dibaca_pada", null);
      if (notifikasi) lama = lama.eq("id_notifikasi", notifikasi.idNotifikasi);
      await lama;
    }
  } catch { /* notifikasi tetap tampil belum dibaca */ }
}
