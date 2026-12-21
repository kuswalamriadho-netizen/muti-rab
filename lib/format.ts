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

/**
 * Ambil bagian tanggal dari nilai tanggal (YYYY-MM-DD) maupun
 * timestamp Supabase (YYYY-MM-DDTHH:mm:ss+00:00, kolom
 * timestamptz seperti created_at notifikasi_bendahara).
 * Tanpa pemisahan ini, bagian hari terbaca "21T..." dan
 * Number(...) menghasilkan NaN (tampil "NaN Des 2026").
 */
function bagianTanggal(iso: string): [number, number, number] | null {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!cocok) return null;
  const tahun = Number(cocok[1]);
  const bulan = Number(cocok[2]);
  const tanggal = Number(cocok[3]);
  if (bulan < 1 || bulan > 12 || tanggal < 1 || tanggal > 31) return null;
  return [tahun, bulan, tanggal];
}

export function formatTanggal(iso: string): string {
  const bagian = bagianTanggal(iso);
  if (!bagian) return "-";
  const [tahun, bulan, tanggal] = bagian;
  return `${tanggal} ${NAMA_BULAN[bulan - 1]} ${tahun}`;
}

export function formatTanggalSingkat(iso: string): string {
  const bagian = bagianTanggal(iso);
  if (!bagian) return "-";
  const [tahun, bulan, tanggal] = bagian;
  return `${tanggal} ${NAMA_BULAN[bulan - 1].slice(0, 3)} ${tahun}`;
}

export function formatTanggalAjuan(iso: string): string {
  const [tanggalBagian, jamBagian] = iso.split("T");
  const [tahun, bulan, tanggal] = tanggalBagian.split("-");
  const dasar = `${tanggal.padStart(2, "0")}/${bulan.padStart(2, "0")}/${tahun}`;
  return jamBagian ? `${dasar} ${jamBagian.slice(0, 5)}` : dasar;
}
