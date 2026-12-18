// Fungsi bantu format tampilan: rupiah dan tanggal Bahasa Indonesia.

export function formatRupiah(nilai: number): string {
  return "Rp " + nilai.toLocaleString("id-ID");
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
