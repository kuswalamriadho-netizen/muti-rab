// Riwayat cetak laporan MUTI-RAB (tabel laporan, tahap penyelesaian).
//
// Setiap tombol Cetak yang dipakai (laporan per pengajuan dan rekap)
// mencatat satu baris riwayat: pengajuan yang dicetak (kosong untuk
// rekap), pencetaknya, jenis laporan, dan periodenya. Pencatatan
// berjalan di latar dan tidak pernah menghalangi cetak: bila tabel
// laporan belum diekspos di Data API (belum 6 of 6), skrip
// Kebijakan_Penyelesaian_MUTI-RAB.sql belum dijalankan, atau data
// yang dicetak masih data contoh, cetak tetap jalan seperti biasa.
// Kepala Sekolah tidak pernah mencatat cetak (hanya memantau, tanpa
// tombol cetak; RLS database juga menolaknya).

import { supabase } from "./supabase";

export interface MasukanCatatCetak {
  idRAB?: number | null; // terisi untuk laporan per pengajuan
  jenisLaporan: string;
  periode: string;
}

export async function catatCetakLaporan(
  masukan: MasukanCatatCetak,
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data: sesi } = await supabase.auth.getSession();
    if (!sesi.session) return false;
    const { data: profil } = await supabase
      .from("pengguna")
      .select("id_pengguna, role, is_aktif")
      .eq("auth_user_id", sesi.session.user.id)
      .maybeSingle();
    if (!profil || !profil.is_aktif) return false;
    if (profil.role === "kepala_sekolah") return false;
    const { error } = await supabase.from("laporan").insert({
      id_rab: masukan.idRAB ?? null,
      id_pengguna: profil.id_pengguna,
      jenis_laporan: masukan.jenisLaporan.slice(0, 60),
      periode: masukan.periode.slice(0, 60),
    });
    return !error;
  } catch {
    return false;
  }
}
