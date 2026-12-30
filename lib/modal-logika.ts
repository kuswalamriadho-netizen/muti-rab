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

/** Query string tanpa satu parameter; parameter lain dipertahankan. */
export function searchTanpaParameter(
  search: string,
  nama: string,
): string {
  const param = new URLSearchParams(search);
  param.delete(nama);
  const sisa = param.toString();
  return sisa ? `?${sisa}` : "";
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
