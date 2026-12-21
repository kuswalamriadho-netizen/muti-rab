// Fungsi bantu format tampilan: rupiah dan tanggal Bahasa Indonesia.

export function formatRupiah(nilai: number): string {
  return "Rp " + nilai.toLocaleString("id-ID");
}

/**
 * Normalisasi format uang di dalam pesan tersimpan lama.
 * Notifikasi Bendahara sebelum SQL 15 bisa berisi pemisah
 * ribuan koma dari locale database (Rp 1,500,000); tampilan
 * Indonesia memakai titik (Rp 1.500.000). Hanya pola Rp
 * diikuti angka berpemisah koma yang diubah.
 */
export function normalisasiFormatRupiahPesan(pesan: string): string {
  return pesan.replace(
    /\bRp ?(\d{1,3}(?:,\d{3})+)\b/g,
    (_cocok, angka: string) => `Rp ${angka.replaceAll(",", ".")}`,
  );
}

const NAMA_BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function formatTanggal(iso: string): string {
  const [tahun, bulan, tanggal] = iso.split("-").map(Number);
  return `${tanggal} ${NAMA_BULAN[bulan - 1]} ${tahun}`;
}

export function formatTanggalSingkat(iso: string): string {
  const [tahun, bulan, tanggal] = iso.split("-").map(Number);
  return `${tanggal} ${NAMA_BULAN[bulan - 1].slice(0, 3)} ${tahun}`;
}

export function formatTanggalAjuan(iso: string): string {
  const [tanggalBagian, jamBagian] = iso.split("T");
  const [tahun, bulan, tanggal] = tanggalBagian.split("-");
  const dasar = `${tanggal.padStart(2, "0")}/${bulan.padStart(2, "0")}/${tahun}`;
  return jamBagian ? `${dasar} ${jamBagian.slice(0, 5)}` : dasar;
}
