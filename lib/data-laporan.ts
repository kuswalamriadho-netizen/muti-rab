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
