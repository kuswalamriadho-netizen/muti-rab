/**
 * Logika murni modal/lembar bawah yang dibuka dari parameter URL
 * (mis. tautan dashboard `/staf/anggaran?id=12`).
 *
 * Parameter pembuka hanya boleh dipakai SEKALI: sesudah detail
 * dibuka, parameter dihapus dari URL. Tanpa itu, efek yang membaca
 * parameter akan membuka detail lagi setiap kali pengguna
 * menutupnya, sehingga detail terasa tidak bisa ditutup.
 */

/** ID bilangan bulat positif dari parameter URL, atau null. */
export function idDariParameter(
  search: string,
  nama: string,
): number | null {
  const mentah = new URLSearchParams(search).get(nama);
  if (!mentah) return null;
  const id = Number(mentah);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Query string tanpa parameter tertentu; parameter lain dipertahankan. */
export function searchTanpaParameter(
  search: string,
  nama: string | string[],
): string {
  const param = new URLSearchParams(search);
  for (const n of Array.isArray(nama) ? nama : [nama]) param.delete(n);
  const sisa = param.toString();
  return sisa ? `?${sisa}` : "";
}

/**
 * Status filter dari parameter URL (?status=Revisi) hanya bila
 * termasuk daftar status yang sah dan tidak dikecualikan
 * (mis. Draft bukan filter Monitoring RAB non-Staf). Nilai
 * lain dianggap tidak ada, filter tetap "Semua Status".
 * Parameter ini dikonsumsi sekali lalu dihapus dari URL oleh
 * pemanggil, supaya pengguna bebas mengganti/reset filter dan
 * muat ulang halaman tidak menghidupkan filter lama.
 */
export function statusDariParameter(
  search: string,
  daftarStatus: readonly string[],
  kecuali: readonly string[] = [],
): string | null {
  const mentah = new URLSearchParams(search).get("status");
  if (!mentah) return null;
  return daftarStatus.includes(mentah) && !kecuali.includes(mentah)
    ? mentah
    : null;
}

/**
 * Detail dari parameter URL hanya dibuka bila parameter belum
 * pernah dikonsumsi dan datanya ditemukan. Sesudah ditutup
 * (dikonsumsi), detail tidak boleh terbuka sendiri lagi.
 */
export function detailParameterBolehDibuka(
  sudahDikonsumsi: boolean,
  id: number | null,
  dataDitemukan: boolean,
): boolean {
  return !sudahDikonsumsi && id !== null && dataDitemukan;
}
