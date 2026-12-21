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
