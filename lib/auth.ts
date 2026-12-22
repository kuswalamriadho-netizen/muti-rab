// Login sungguhan MUTI-RAB lewat Supabase Auth (tahap login).
//
// Alurnya: username yang diketik dipetakan ke email internal
// "<username>@muti-rab.local", masuk dengan signInWithPassword,
// lalu profil dibaca dari tabel pengguna berdasarkan auth_user_id.
// Profil harus ada dan akun harus aktif; role profil menentukan
// dashboard tujuan setelah login.
//
// Profil yang lolos disimpan di localStorage supaya header/AppShell
// menampilkan nama dan peran pengguna yang benar-benar login.
// Route guard di AppShell memeriksa ulang sesi Supabase + profil
// aktif + kecocokan role dengan rute pada setiap halaman peran;
// profil localStorage saja tidak pernah cukup untuk membuka halaman.

import {
  emailDariUsername,
  peranDariRoleDb,
  siaranKeluarBerlaku,
  tokenPerluDisegarkan,
  roleDbValid,
  tujuanDariRoleDb,
  type ProfilLogin,
} from "./auth-logika";
import { bersihCachePagu } from "./data-pagu";
import { aturIngatSaya, ingatSayaAktif, supabase } from "./supabase";
import type { Role } from "./types";

export type { ProfilLogin, RoleDb } from "./auth-logika";
export { inisialDariNama, labelPeranProfil } from "./auth-logika";

const KUNCI_PROFIL = "muti-rab-profil-login";

// --- Koordinasi sesi antar-tab -------------------------------------
// Tiap tab dapat mempunyai salinan sessionStorage sendiri (tab hasil
// duplikasi). Tanpa koordinasi, dua tab menyegarkan refresh token
// yang sama; pemakaian ulang token lama dapat mencabut sesi sah
// sehingga pengguna terlempar 401 hanya karena pindah tab. Karena
// itu refresh hanya dilakukan pemegang kunci antar-tab dan hasilnya
// disiarkan ke tab lain lewat BroadcastChannel.
type PesanSesi =
  | { jenis: "sesi-baru"; accessToken: string; refreshToken: string;
      expiresAt: number }
  | { jenis: "keluar"; expiresAt?: number };
let saluranSesi: BroadcastChannel | null = null;
let menerapkanSesiLain = false;
function siapkanSaluranSesi(): void {
  if (saluranSesi || typeof window === "undefined"
      || typeof BroadcastChannel === "undefined" || !supabase) return;
  saluranSesi = new BroadcastChannel("muti-rab-sesi");
  saluranSesi.onmessage = (event: MessageEvent<PesanSesi>) => {
    const pesan = event.data;
    if (!pesan || menerapkanSesiLain) return;
    if (pesan.jenis === "keluar") {
      void (async () => {
        const { data } = await supabase!.auth.getSession();
        // Tab lama yang sesinya berakhir tidak boleh mengeluarkan
        // login baru di tab ini.
        if (!siaranKeluarBerlaku(pesan.expiresAt,
          data.session?.expires_at)) return;
        hapusProfilLogin();
        bersihCachePagu();
        await supabase!.auth.signOut({ scope: "local" }).catch(() => {});
      })();
      return;
    }
    void (async () => {
      const { data } = await supabase!.auth.getSession();
      const sekarang = data.session?.expires_at ?? 0;
      if (pesan.expiresAt <= sekarang) return;
      menerapkanSesiLain = true;
      try {
        await supabase!.auth.setSession({
          access_token: pesan.accessToken,
          refresh_token: pesan.refreshToken,
        });
      } catch { /* tab ini memeriksa ulang saat fokus */ }
      menerapkanSesiLain = false;
    })();
  };
}
function siarkanSesi(session: {
  access_token: string; refresh_token: string; expires_at?: number;
} | null): void {
  siapkanSaluranSesi();
  if (!session || !saluranSesi) return;
  saluranSesi.postMessage({
    jenis: "sesi-baru", accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at ?? 0,
  } satisfies PesanSesi);
}
type HasilSegarkan = "cukup" | "disegarkan" | "tidak-ada"
  | "tidak-sah" | "gangguan";
async function segarkanTokenTerkoordinasi(
  paksa = false,
): Promise<HasilSegarkan> {
  if (!supabase) return "gangguan";
  siapkanSaluranSesi();
  const kerja = async (): Promise<HasilSegarkan> => {
    const { data, error } = await supabase!.auth.getSession();
    if (error) return "gangguan";
    if (!data.session) return "tidak-ada";
    if (!paksa && !tokenPerluDisegarkan(
      data.session.expires_at, Math.floor(Date.now() / 1000))) {
      return "cukup";
    }
    const { data: baru, error: errorSegarkan } =
      await supabase!.auth.refreshSession();
    if (errorSegarkan || !baru.session) {
      const pesan = (errorSegarkan?.message ?? "").toLowerCase();
      return /invalid|revoked|reuse|not found|expired/.test(pesan)
        ? "tidak-sah" : "gangguan";
    }
    siarkanSesi(baru.session);
    return "disegarkan";
  };
  try {
    const kunci = (navigator as Navigator & {
      locks?: { request<T>(nama: string, cb: () => Promise<T>): Promise<T> };
    }).locks;
    return kunci
      ? await kunci.request("muti-rab-segarkan-token", kerja)
      : await kerja();
  } catch {
    return "gangguan";
  }
}

export type HasilMasuk =
  | { berhasil: true; profil: ProfilLogin; tujuan: string }
  | { berhasil: false; pesan: string };

interface BarisPengguna {
  nama: string;
  username: string;
  role: string;
  bidang: string | null;
  nbm: string | null;
  is_aktif: boolean;
  wajib_ganti_sandi?: boolean | null;
  sesi_berlaku_sejak?: string | null;
}
const PILIH_PROFIL =
  "nama, username, role, bidang, nbm, is_aktif, wajib_ganti_sandi, sesi_berlaku_sejak";
function profilDariBaris(pengguna: BarisPengguna): ProfilLogin {
  return {
    nama: pengguna.nama, username: pengguna.username,
    role: pengguna.role as ProfilLogin["role"], bidang: pengguna.bidang,
    nbm: pengguna.nbm, wajibGantiSandi: Boolean(pengguna.wajib_ganti_sandi),
  };
}
export function kataSandiKuatValid(sandi: string): boolean {
  return sandi.length >= 8 && sandi.length <= 72
    && /[a-z]/.test(sandi) && /[A-Z]/.test(sandi) && /\d/.test(sandi);
}
export const PESAN_SANDI_KUAT =
  "Kata sandi minimal 8 karakter dan wajib memuat huruf kecil, huruf besar, dan angka.";

const PESAN_PROFIL_BELUM_TERHUBUNG =
  "Kata sandi benar, tetapi profil pengguna belum terhubung ke akun ini. Hubungi Admin.";

/** Simpan profil login agar header menampilkan pengguna yang sebenarnya. */
export function simpanProfilLogin(profil: ProfilLogin): void {
  try {
    (ingatSayaAktif() ? window.localStorage : window.sessionStorage)
      .setItem(KUNCI_PROFIL, JSON.stringify(profil));
  } catch {
    // Penyimpanan browser tidak tersedia: login tetap berhasil,
    // header memakai tampilan cadangan.
  }
}

/** Baca profil login tersimpan; null bila belum login / datanya rusak. */
export function ambilProfilLogin(): ProfilLogin | null {
  try {
    const mentah = window.localStorage.getItem(KUNCI_PROFIL)
      ?? window.sessionStorage.getItem(KUNCI_PROFIL);
    if (!mentah) return null;
    const data = JSON.parse(mentah) as Partial<ProfilLogin>;
    if (
      typeof data.nama !== "string" ||
      typeof data.username !== "string" ||
      !roleDbValid(data.role)
    ) {
      return null;
    }
    return {
      nama: data.nama,
      username: data.username,
      role: data.role,
      bidang: typeof data.bidang === "string" ? data.bidang : null,
      nbm: typeof data.nbm === "string" ? data.nbm : null,
      wajibGantiSandi: Boolean(data.wajibGantiSandi),
    };
  } catch {
    return null;
  }
}

/** Hapus profil login tersimpan (dipakai saat Keluar / login ditolak). */
export function hapusProfilLogin(): void {
  try {
    window.localStorage.removeItem(KUNCI_PROFIL);
    window.sessionStorage.removeItem(KUNCI_PROFIL);
  } catch {
    // Abaikan: tidak ada yang perlu dibersihkan bila penyimpanan gagal.
  }
}

/** Tutup sesi Supabase dan bersihkan profil tersimpan. */
export async function keluar(siarkanKeTabLain = false): Promise<void> {
  // Hanya klik Keluar eksplisit yang disiarkan. Pembersihan sesi
  // tidak sah di tab lama tidak boleh membunuh login baru tab lain.
  if (siarkanKeTabLain) {
    siapkanSaluranSesi();
    const { data } = supabase
      ? await supabase.auth.getSession() : { data: { session: null } };
    saluranSesi?.postMessage({ jenis: "keluar",
      expiresAt: data.session?.expires_at ?? 0 } satisfies PesanSesi);
  }
  hapusProfilLogin();
  bersihCachePagu();
  if (!supabase) return;
  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // Sesi lokal sudah dibersihkan; tetap kembali ke halaman login.
  }
}

/**
 * Masuk dengan username + kata sandi.
 * Mengembalikan profil dan dashboard tujuan bila lolos semua
 * pemeriksaan, atau pesan error Bahasa Indonesia bila ditolak.
 */
export async function masuk(
  username: string,
  kataSandi: string,
  ingatSaya = false,
): Promise<HasilMasuk> {
  aturIngatSaya(ingatSaya);
  if (!username.trim() || !kataSandi) {
    return { berhasil: false, pesan: "Username/NIP dan kata sandi wajib diisi." };
  }
  if (!supabase) {
    return {
      berhasil: false,
      pesan:
        "Sambungan ke database belum terpasang. Hubungi Admin, lalu muat ulang halaman ini.",
    };
  }

  const { data: sesi, error: errorMasuk } = await supabase.auth.signInWithPassword({
    email: emailDariUsername(username),
    password: kataSandi,
  });

  if (errorMasuk || !sesi.user) {
    const pesanAsli = (errorMasuk?.message ?? "").toLowerCase();
    if (pesanAsli.includes("invalid login credentials")) {
      return {
        berhasil: false,
        pesan: "Username atau kata sandi salah. Periksa kembali, lalu coba lagi.",
      };
    }
    if (pesanAsli.includes("email not confirmed")) {
      return {
        berhasil: false,
        pesan:
          "Akun ini belum terkonfirmasi di Supabase Auth. " +
          "Hubungi Admin untuk mengaktifkan akunnya.",
      };
    }
    if (pesanAsli.includes("rate limit") || pesanAsli.includes("too many")) {
      return {
        berhasil: false,
        pesan: "Terlalu banyak percobaan masuk. Tunggu sebentar, lalu coba lagi.",
      };
    }
    return {
      berhasil: false,
      pesan:
        "Gagal masuk karena sambungan ke server bermasalah. " +
        "Periksa koneksi internet, lalu coba lagi.",
    };
  }

  // Kata sandi benar: sekarang profilnya yang menentukan boleh masuk.
  const { data: baris, error: errorProfil } = await supabase
    .from("pengguna")
    .select(PILIH_PROFIL)
    .eq("auth_user_id", sesi.user.id)
    .maybeSingle();

  const tolak = async (pesan: string): Promise<HasilMasuk> => {
    await keluar();
    return { berhasil: false, pesan };
  };

  if (errorProfil || !baris) {
    // Tabel pengguna belum diekspos di Data API, skrip data pengguna
    // awal belum dijalankan, atau profil akun ini memang belum ada.
    return tolak(PESAN_PROFIL_BELUM_TERHUBUNG);
  }

  const pengguna = baris as BarisPengguna;
  if (!roleDbValid(pengguna.role)) {
    return tolak(PESAN_PROFIL_BELUM_TERHUBUNG);
  }

  const profil = profilDariBaris(pengguna);

  if (!pengguna.is_aktif) {
    return tolak(
      "Akun ini sedang nonaktif. Hubungi Admin untuk mengaktifkannya kembali.",
    );
  }

  if (!profil.wajibGantiSandi) {
    let { data: sesiSah, error: errorSesiSah } =
      await supabase.rpc("sesi_saya_sah");
    if (!errorSesiSah && sesiSah !== true) {
      await segarkanTokenTerkoordinasi(true);
      ({ data: sesiSah, error: errorSesiSah } =
        await supabase.rpc("sesi_saya_sah"));
    }
    if (errorSesiSah || sesiSah !== true) {
      return tolak(
        "Login berhasil, tetapi sesi ditolak database. " +
        "Jalankan SQL 29 Perbaikan Sesi Saya Sah, lalu masuk lagi.");
    }
  }
  simpanProfilLogin(profil);
  siarkanSesi(sesi.session);
  return { berhasil: true, profil,
    tujuan: profil.wajibGantiSandi
      ? "/ganti-kata-sandi" : tujuanDariRoleDb(profil.role) };
}

export type HasilPeriksaSesi =
  | { status: "sah"; profil: ProfilLogin }
  | { status: "tidak-sah" }
  | { status: "gangguan" };

let pemeriksaanBerjalan: Promise<HasilPeriksaSesi> | null = null;
let sesiDitolakBeruntun = 0;

/**
 * Periksa sesi berjalan dengan membedakan tiga hasil:
 * - "sah": token, profil aktif, dan sesi_saya_sah lolos;
 * - "tidak-sah": sesi memang tidak ada/dicabut/akun nonaktif,
 *   barulah pengguna dikeluarkan;
 * - "gangguan": jaringan/RPC sesaat gagal. Hasil ini TIDAK boleh
 *   mengeluarkan pengguna yang sedang membuka halaman; pemanggil
 *   mempertahankan tampilan dan mencoba lagi. Inilah yang mencegah
 *   401 hanya karena pindah tab/fokus kembali.
 * Pemeriksaan bersamaan (fokus + visibility + TOKEN_REFRESHED)
 * digabung menjadi satu (single-flight).
 */
export function periksaSesiLoginHasil(): Promise<HasilPeriksaSesi> {
  if (pemeriksaanBerjalan) return pemeriksaanBerjalan;
  pemeriksaanBerjalan = periksaSesiSekali().finally(() => {
    pemeriksaanBerjalan = null;
  });
  return pemeriksaanBerjalan;
}

async function periksaSesiSekali(): Promise<HasilPeriksaSesi> {
  if (!supabase) return { status: "gangguan" };
  try {
    const segarkan = await segarkanTokenTerkoordinasi();
    if (segarkan === "tidak-ada") return { status: "tidak-sah" };
    if (segarkan === "gangguan") return { status: "gangguan" };
    if (segarkan === "tidak-sah") {
      await keluar();
      return { status: "tidak-sah" };
    }
    let { data: penggunaAuth, error: errorAuth } =
      await supabase.auth.getUser();
    if (errorAuth || !penggunaAuth.user) {
      const status = (errorAuth as { status?: number } | null)?.status;
      if (status !== 401 && status !== 403) return { status: "gangguan" };
      // Token mungkin baru dirotasi tab lain: segarkan terkoordinasi
      // sekali dan periksa ulang sebelum menyatakan sesi berakhir.
      const ulang = await segarkanTokenTerkoordinasi(true);
      if (ulang === "gangguan") return { status: "gangguan" };
      if (ulang === "tidak-ada" || ulang === "tidak-sah") {
        await keluar();
        return { status: "tidak-sah" };
      }
      ({ data: penggunaAuth, error: errorAuth } =
        await supabase.auth.getUser());
      if (errorAuth || !penggunaAuth.user) {
        const statusUlang =
          (errorAuth as { status?: number } | null)?.status;
        if (statusUlang !== 401 && statusUlang !== 403) {
          return { status: "gangguan" };
        }
        await keluar();
        return { status: "tidak-sah" };
      }
    }
    const { data: baris, error: errorProfil } = await supabase
      .from("pengguna")
      .select(PILIH_PROFIL)
      .eq("auth_user_id", penggunaAuth.user.id)
      .maybeSingle();
    if (errorProfil) return { status: "gangguan" };
    if (!baris) return { status: "tidak-sah" };
    const pengguna = baris as BarisPengguna;
    if (!pengguna.is_aktif || !roleDbValid(pengguna.role)) {
      await keluar();
      return { status: "tidak-sah" };
    }
    if (!pengguna.wajib_ganti_sandi) {
      let { data: sesiSah, error: errorSesiSah } =
        await supabase.rpc("sesi_saya_sah");
      if (errorSesiSah) return { status: "gangguan" };
      if (sesiSah !== true) {
        // Beri satu kesempatan refresh terkoordinasi (token tab ini
        // mungkin tertinggal rotasi tab lain), lalu periksa ulang.
        const ulang = await segarkanTokenTerkoordinasi(true);
        if (ulang === "gangguan") return { status: "gangguan" };
        if (ulang === "tidak-ada" || ulang === "tidak-sah") {
          await keluar();
          return { status: "tidak-sah" };
        }
        ({ data: sesiSah, error: errorSesiSah } =
          await supabase.rpc("sesi_saya_sah"));
        if (errorSesiSah) return { status: "gangguan" };
        if (sesiSah !== true) {
          sesiDitolakBeruntun += 1;
          if (sesiDitolakBeruntun < 3) return { status: "gangguan" };
          await keluar();
          return { status: "tidak-sah" };
        }
      }
    }
    sesiDitolakBeruntun = 0;
    const profil = profilDariBaris(pengguna);
    simpanProfilLogin(profil);
    return { status: "sah", profil };
  } catch {
    return { status: "gangguan" };
  }
}

/**
 * Bentuk lama untuk pemanggil awal halaman: profil bila sah,
 * null bila tidak sah/gangguan. Pemeriksaan ulang saat fokus
 * memakai periksaSesiLoginHasil agar gangguan sesaat tidak
 * mengeluarkan pengguna.
 */
export async function periksaSesiLogin(): Promise<ProfilLogin | null> {
  const hasil = await periksaSesiLoginHasil();
  return hasil.status === "sah" ? hasil.profil : null;
}

/**
 * Route guard halaman peran: sesi harus lolos periksaSesiLogin dan
 * role profil harus cocok dengan peran rute yang dibuka (mis. akun
 * Staf/Guru tidak bisa membuka /bendahara). Null berarti pemanggil
 * harus mengarahkan kembali ke halaman login.
 */
export async function periksaSesiPeran(
  peran: Role,
): Promise<ProfilLogin | null> {
  const profil = await periksaSesiLogin();
  if (!profil) return null;
  return peranDariRoleDb(profil.role) === peran ? profil : null;
}

/** Ganti kata sandi sendiri dengan re-autentikasi sandi lama. */
export async function gantiKataSandiSendiri(
  sandiLama: string, sandiBaru: string,
): Promise<{ berhasil: boolean; pesan: string; tujuan?: string }> {
  if (!supabase) return { berhasil: false, pesan: "Database belum terhubung." };
  if (!kataSandiKuatValid(sandiBaru))
    return { berhasil: false, pesan: PESAN_SANDI_KUAT };
  if (sandiLama === sandiBaru)
    return { berhasil: false, pesan: "Kata sandi baru tidak boleh sama dengan kata sandi lama." };
  const { data: sesi } = await supabase.auth.getSession();
  const token = sesi.session?.access_token;
  if (!token) return { berhasil: false, pesan: "Sesi login sudah berakhir. Masuk lagi." };
  try {
    const respons = await fetch("/api/ganti-kata-sandi", {
      method: "POST",
      headers: { "Content-Type": "application/json",
        Authorization: `Bearer ${token}` },
      body: JSON.stringify({ kataSandiLama: sandiLama,
        kataSandiBaru: sandiBaru }),
    });
    const hasil = await respons.json().catch(() => ({})) as { pesan?: string };
    if (!respons.ok) return { berhasil: false,
      pesan: hasil.pesan ?? "Kata sandi gagal diganti. Coba lagi." };
    await keluar();
    return { berhasil: true,
      pesan: hasil.pesan ?? "Kata sandi berhasil diganti. Masuk lagi.",
      tujuan: "/" };
  } catch {
    return { berhasil: false,
      pesan: "Sambungan ke server terputus. Periksa koneksi lalu coba lagi." };
  }
}
