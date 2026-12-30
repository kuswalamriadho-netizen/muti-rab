// Riwayat cetak/export laporan lewat RPC SQL 20. Jenis/periode
// divalidasi database, pencetak dari sesi login, idempoten per kunci
// sehingga klik ganda tidak menggandakan riwayat. Pemanggil menunggu
// hasil ini sebelum mencetak/mengunduh.

import { supabase } from "./supabase";

export interface MasukanCatatCetak {
  idRAB?: number | null;
  jenisLaporan: string;
  periode: string;
  kunciIdempotensi?: string;
}
/**
 * Sidik isi laporan dari SELURUH field relevan yang akan tercetak/
 * terexport (bukan hanya id/status/total): dua laporan yang isinya
 * berbeda di field mana pun (judul, pengaju, rincian item, pejabat,
 * filter) mendapat sidik berbeda, sehingga kunci idempotensi
 * riwayatnya tidak tertukar dan cetakan baru tidak dianggap retry
 * cetakan lama. Hash sederhana dua jalur (FNV-1a + djb2) atas
 * JSON.stringify nilai; urutan kunci objek mengikuti urutan
 * konstruksi pemanggil yang tetap.
 */
export function sidikIsiLaporan(nilai: unknown): string {
  const teks = JSON.stringify(nilai) ?? "";
  let fnv = 0x811c9dc5;
  let djb = 5381;
  for (let i = 0; i < teks.length; i++) {
    const kode = teks.charCodeAt(i);
    fnv ^= kode;
    fnv = Math.imul(fnv, 0x01000193);
    djb = Math.imul(djb, 33) ^ kode;
  }
  return (fnv >>> 0).toString(16).padStart(8, "0")
    + (djb >>> 0).toString(16).padStart(8, "0");
}

function kunciBaru(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`;
}
export async function catatCetakLaporan(
  masukan: MasukanCatatCetak,
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.rpc("catat_laporan", {
      p_id_rab: masukan.idRAB ?? null,
      p_jenis_laporan: masukan.jenisLaporan.trim().slice(0, 60),
      p_periode: masukan.periode.trim().slice(0, 60),
      p_kunci_idempotensi: masukan.kunciIdempotensi ?? kunciBaru(),
    });
    return !error;
  } catch { return false; }
}
