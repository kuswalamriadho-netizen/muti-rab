// Validasi pengajuan RAB dua lapis, sesuai Activity Diagram Staf/Guru:
// 1) total biaya tidak boleh melebihi pagu yang disetujui Kepala Sekolah,
// 2) total biaya tidak boleh melebihi sisa pagu.

export interface HasilValidasi {
  valid: boolean;
  pesan: string | null;
}

export function validasiTotalBiaya(
  totalBiaya: number,
  jumlahPagu: number,
  sisaPagu: number,
): HasilValidasi {
  if (totalBiaya <= 0) {
    return { valid: false, pesan: "Total biaya masih kosong. Isi rincian item terlebih dahulu." };
  }
  if (totalBiaya > jumlahPagu) {
    return { valid: false, pesan: "Total biaya melebihi pagu anggaran yang disetujui Kepala Sekolah." };
  }
  if (totalBiaya > sisaPagu) {
    return { valid: false, pesan: "Total biaya melebihi sisa pagu anggaran." };
  }
  return { valid: true, pesan: null };
}

export function hitungSubtotal(volume: number, hargaSatuan: number): number {
  return Math.round(volume) * Math.round(hargaSatuan);
}
export function rupiahBulatValid(nilai: number): boolean {
  return Number.isSafeInteger(nilai) && nilai > 0;
}
export function volumeBulatValid(nilai: number): boolean {
  return Number.isSafeInteger(nilai) && nilai > 0;
}

/** Batas atas total rupiah satu pengajuan pagu/tambahan (di bawah
 *  1 triliun) agar total tidak melampaui presisi/penyimpanan aman. */
export const BATAS_TOTAL_RUPIAH = 999_999_999_999;
export function totalRupiahValid(total: number): boolean {
  return Number.isSafeInteger(total) && total > 0
    && total <= BATAS_TOTAL_RUPIAH;
}
/** Kunci perbandingan nama: spasi berlebih dirapikan, huruf kecil. */
export function normalisasiNamaKunci(teks: string): string {
  return teks.trim().replace(/\s+/g, " ").toLowerCase();
}
/** Samakan dengan server app/api/pengguna (usernameSah). */
export function usernamePenggunaValid(username: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{1,58}[a-z0-9]$/.test(username)
    || /^[a-z0-9]{2,60}$/.test(username);
}
/** Samakan dengan server (sandiKuat): 8-72, kecil+besar+angka. */
export function sandiPenggunaValid(sandi: string): boolean {
  return sandi.length >= 8 && sandi.length <= 72
    && /[a-z]/.test(sandi) && /[A-Z]/.test(sandi) && /\d/.test(sandi);
}
/**
 * Parse ketikan volume/harga: kosong -> 0 (ditampilkan kosong,
 * bukan "0"); hanya digit yang diterima. null = ketikan ditolak
 * (desimal, eksponen, tanda, spasi, atau melampaui safe integer)
 * sehingga nilai lama dipertahankan.
 */
export function bilanganBulatPositifDariKetik(teks: string): number | null {
  if (teks === "") return 0;
  if (!/^[0-9]+$/.test(teks)) return null;
  const nilai = Number(teks);
  return Number.isSafeInteger(nilai) ? nilai : null;
}
