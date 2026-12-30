// Fungsi bantu format tampilan: rupiah dan tanggal Bahasa Indonesia.

export function formatRupiah(nilai: number): string {
  // NaN/Infinity adalah data tidak sah, bukan Rp 0: tampil "-"
  // sama seperti tanggal tidak sah, supaya tidak menyamar sebagai
  // nominal nol yang sah. Negatif tampil "-Rp ..." (bukan
  // disembunyikan/dinolkan) agar selisih minus tetap terlihat.
  if (!Number.isFinite(nilai)) return "-";
  const bulat = Math.round(nilai);
  return bulat < 0
    ? `-Rp ${Math.abs(bulat).toLocaleString("id-ID")}`
    : `Rp ${bulat.toLocaleString("id-ID")}`;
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
  if (bulan < 1 || bulan > 12 || tanggal < 1) return null;
  // Tanggal kalender tidak sah (31 Februari, 29 Februari tahun
  // bukan kabisat, 31 April) tampil "-", bukan digeser ke bulan
  // berikutnya seperti perilaku new Date("2026-02-31").
  const kabisat = tahun % 4 === 0 && (tahun % 100 !== 0 || tahun % 400 === 0);
  const hariSebulan = [31, kabisat ? 29 : 28, 31, 30, 31, 30,
    31, 31, 30, 31, 30, 31][bulan - 1];
  if (tanggal > hariSebulan) return null;
  return [tahun, bulan, tanggal];
}

function tanggalWib(iso: string): [number, number, number] | null {
  if (!iso) return null;
  if (/T.*([+-]\d{2}:?\d{2}|Z)$/.test(iso)) {
    // Bagian tanggal timestamp juga divalidasi kalender: new Date
    // menggeser "2026-02-31T..." menjadi 3 Maret tanpa error.
    if (!bagianTanggal(iso)) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    const bagian = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(d);
    const ambil = (t: string) => Number(bagian.find((b) => b.type === t)?.value);
    return [ambil("year"), ambil("month"), ambil("day")];
  }
  return bagianTanggal(iso);
}
export function formatTanggal(iso: string): string {
  const bagian = tanggalWib(iso);
  if (!bagian) return "-";
  const [tahun, bulan, tanggal] = bagian;
  return `${tanggal} ${NAMA_BULAN[bulan - 1]} ${tahun}`;
}
export function kunciBulanWib(iso: string): string {
  const b = tanggalWib(iso);
  return b ? `${b[0]}-${String(b[1]).padStart(2, "0")}` : "";
}

export function formatTanggalSingkat(iso: string): string {
  const bagian = tanggalWib(iso);
  if (!bagian) return "-";
  const [tahun, bulan, tanggal] = bagian;
  return `${tanggal} ${NAMA_BULAN[bulan - 1].slice(0, 3)} ${tahun}`;
}

export function formatTanggalAjuan(iso: string): string {
  const bagian = tanggalWib(iso ?? "");
  if (!bagian) return "-";
  const [tahun, bulan, tanggal] = bagian;
  const dasar = `${String(tanggal).padStart(2, "0")}/${String(bulan).padStart(2, "0")}/${tahun}`;
  if (!/T.*([+-]\d{2}:?\d{2}|Z)$/.test(iso ?? "")) return dasar;
  const jam = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(iso));
  return `${dasar} ${jam} WIB`;
}
