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
  BATAS_KELUAR_MS,
  emailDariUsername,
  hasilSetelahSandiBerhasil,
  identitasDariToken,
  peranDariRoleDb,
  sesiSama,
  siaranKeluarUntukSesiIni,
  siaranSesiBaruDiterapkan,
  tokenPerluDisegarkan,
  roleDbValid,
  tujuanDariRoleDb,
  type IdentitasSesi,
  type ProfilLogin,
} from "./auth-logika";
import { bersihCachePagu } from "./data-pagu";
import {
  akhiriPenghapusanSesiDisengaja, aturIngatSaya,
  bacaIdentitasSesiTersimpan, hapusSesiTersimpanBilaSama,
  ingatSayaAktif, supabase, tandaiPenghapusanSesiDisengaja,
} from "./supabase";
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
  | { jenis: "keluar"; expiresAt?: number;
      identitas?: IdentitasSesi };
let saluranSesi: BroadcastChannel | null = null;
let menerapkanSesiLain = false;
// Generasi sesi tab ini: naik setiap login/keluar/ganti akun.
// Pemeriksaan guard yang dimulai untuk akun lama tidak boleh
// hasilnya dipakai (apalagi mengeluarkan sesi) sesudah akun
// berganti di tengah pemeriksaan.
let generasiSesi = 0;
function naikkanGenerasiSesi(): number {
  generasiSesi += 1;
  sesiDitolakBeruntun = 0;
  return generasiSesi;
}
async function identitasSesiSekarang(): Promise<IdentitasSesi | null> {
  // Baca storage langsung: getSession() dapat menyegarkan token
  // akun lama yang kedaluwarsa dan menghidupkan lagi sesinya.
  return bacaIdentitasSesiTersimpan();
}
function siapkanSaluranSesi(): void {
  if (saluranSesi || typeof window === "undefined"
      || typeof BroadcastChannel === "undefined" || !supabase) return;
  saluranSesi = new BroadcastChannel("muti-rab-sesi");
  saluranSesi.onmessage = (event: MessageEvent<PesanSesi>) => {
    const pesan = event.data;
    if (!pesan || menerapkanSesiLain) return;
    if (pesan.jenis === "keluar") {
      void (async () => {
        const identitas = await identitasSesiSekarang();
        // Hanya sesi yang sama persis yang dikeluarkan. Siaran
        // keluar akun lama yang tertunda tidak boleh membunuh
        // login akun baru (penyebab 401 sesudah ganti akun).
        if (!siaranKeluarUntukSesiIni(pesan.identitas, identitas)) return;
        await keluar();
      })();
      return;
    }
    void (async () => {
      const identitas = await identitasSesiSekarang();
      const identitasPesan = identitasDariToken(pesan.accessToken);
      if (!siaranSesiBaruDiterapkan(identitasPesan, identitas)) return;
      menerapkanSesiLain = true;
      try {
        const { error } = await supabase!.auth.setSession({
          access_token: pesan.accessToken,
          refresh_token: pesan.refreshToken,
        });
        if (!error) {
          naikkanGenerasiSesi();
          hapusProfilLogin();
          bersihCachePagu();
        }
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
async function segarkanTokenTerkoordinasiInti(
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
    // Refresh akun lama yang selesai sesudah ganti akun tidak
    // boleh disiarkan menimpa login baru di tab lain.
    const identitasBaru = identitasDariToken(baru.session.access_token);
    const identitasTersimpan = await identitasSesiSekarang();
    if (identitasTersimpan
        && !sesiSama(identitasTersimpan, identitasBaru)) {
      return "gangguan";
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

// Satu refresh berjalan dalam tab ini (single-flight), di atas
// kunci antar-tab di inti: pemanggil bersamaan tidak memakai
// refresh token yang sama dua kali, termasuk browser tanpa
// Web Locks. Permintaan paksa yang datang saat refresh biasa
// berjalan menunggu lalu menyegarkan lagi, karena token yang
// "cukup" menurut masa berlaku belum tentu cukup menurut iat.
let segarkanBerjalan:
  { paksa: boolean; janji: Promise<HasilSegarkan> } | null = null;
function segarkanTokenTerkoordinasi(
  paksa = false,
): Promise<HasilSegarkan> {
  if (segarkanBerjalan) {
    if (!paksa || segarkanBerjalan.paksa) return segarkanBerjalan.janji;
    return segarkanBerjalan.janji
      .then(() => segarkanTokenTerkoordinasi(true));
  }
  const janji = segarkanTokenTerkoordinasiInti(paksa).finally(() => {
    if (segarkanBerjalan?.janji === janji) segarkanBerjalan = null;
  });
  segarkanBerjalan = { paksa, janji };
  return janji;
}

/**
 * Token akses segar untuk pemanggil API (mis. route pengguna dan
 * ganti kata sandi): token disegarkan terkoordinasi antar-tab
 * dulu, barulah dibaca, supaya pemanggil tidak memakai token
 * kedaluwarsa/tertinggal rotasi tab lain. Null bila sesi memang
 * tidak ada/tidak sah. Saat gangguan jaringan tetapi sesi masih
 * tersimpan, token tersimpan dikembalikan agar server yang
 * menilai; pemanggil tetap harus menangani respons 401.
 */
export async function ambilTokenAksesSegarTerkoordinasi(
  paksa = false,
): Promise<string | null> {
  if (!supabase) return null;
  const hasil = await segarkanTokenTerkoordinasi(paksa);
  if (hasil === "tidak-ada" || hasil === "tidak-sah") return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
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
    const tujuan = ingatSayaAktif()
      ? window.localStorage : window.sessionStorage;
    const lain = ingatSayaAktif()
      ? window.sessionStorage : window.localStorage;
    tujuan.setItem(KUNCI_PROFIL, JSON.stringify(profil));
    // Profil akun lama di storage lain tidak boleh terbaca lagi
    // sesudah ganti akun dengan pilihan ingat saya berbeda.
    lain.removeItem(KUNCI_PROFIL);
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

/**
 * Tutup sesi Supabase dan bersihkan profil tersimpan.
 * Sign-out yang macet (jaringan) tidak boleh menahan pengguna di
 * layar "Keluar…" selamanya: sesudah ~5 detik fungsi ini selesai
 * juga, token sesi yang dikeluarkan dibersihkan dari storage,
 * dan pemanggil tetap diarahkan ke halaman masuk. Token sesi
 * login akun baru yang muncul di tengah proses tidak dihapus.
 */
export async function keluar(siarkanKeTabLain = false): Promise<void> {
  naikkanGenerasiSesi();
  const identitasKeluar = bacaIdentitasSesiTersimpan();
  // Hanya klik Keluar eksplisit yang disiarkan, beserta identitas
  // sesi yang dikeluarkan supaya tab lain hanya mengeluarkan
  // sesi yang sama persis, bukan login akun baru.
  if (siarkanKeTabLain) {
    siapkanSaluranSesi();
    saluranSesi?.postMessage({ jenis: "keluar",
      expiresAt: identitasKeluar?.expiresAt ?? 0,
      identitas: identitasKeluar ?? undefined,
    } satisfies PesanSesi);
  }
  hapusProfilLogin();
  bersihCachePagu();
  if (!supabase) return;
  tandaiPenghapusanSesiDisengaja();
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const janjiKeluar = supabase.auth.signOut({ scope: "local" })
      .then(() => undefined, () => undefined);
    await Promise.race([
      janjiKeluar,
      new Promise<void>((selesai) => {
        timer = setTimeout(selesai, BATAS_KELUAR_MS);
      }),
    ]);
  } catch {
    // Sesi lokal dibersihkan di bawah; tetap kembali ke login.
  } finally {
    if (timer) clearTimeout(timer);
    akhiriPenghapusanSesiDisengaja();
    // Sign-out macet/gagal tidak boleh meninggalkan token sesi
    // ini; sesi akun baru (identitas berbeda) tidak disentuh.
    hapusSesiTersimpanBilaSama(identitasKeluar);
  }
}

/**
 * Keluar hanya bila sesi yang sekarang masih sesi yang sama
 * dengan yang diperiksa guard. Pemeriksaan akun lama yang
 * selesai sesudah ganti akun tidak boleh mengeluarkan akun baru.
 */
async function keluarBilaMasihSesi(
  identitasAwal: IdentitasSesi | null,
  generasiAwal: number,
): Promise<void> {
  if (generasiAwal !== generasiSesi) return;
  const identitas = await identitasSesiSekarang();
  if (identitasAwal && identitas
      && !sesiSama(identitasAwal, identitas)) return;
  if (generasiAwal !== generasiSesi) return;
  await keluar();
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
  // Pilihan ingat saya TIDAK diterapkan di sini: login yang gagal
  // (sandi salah, jaringan putus) tidak boleh menghapus sesi
  // ingat-saya yang masih sah di perangkat ini. aturIngatSaya
  // baru dipanggil sesudah sign-in berhasil di bawah.
  // Login baru memulai generasi sesi baru: pemeriksaan/siaran
  // akun lama yang masih berjalan tidak boleh lagi mengeluarkan
  // atau menimpa sesi akun ini.
  naikkanGenerasiSesi();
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

  let sesi: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>["data"];
  let errorMasuk: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>["error"];
  try {
    ({ data: sesi, error: errorMasuk } =
      await supabase.auth.signInWithPassword({
        email: emailDariUsername(username),
        password: kataSandi,
      }));
  } catch {
    // Jaringan putus saat sign-in: sesi ingat-saya lama utuh.
    return {
      berhasil: false,
      pesan:
        "Gagal masuk karena sambungan ke server bermasalah. " +
        "Periksa koneksi internet, lalu coba lagi.",
    };
  }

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

  // Sign-in berhasil: barulah pilihan ingat saya diterapkan dan
  // profil/cache akun lama dibersihkan. Sesi hasil sign-in
  // dipasang ulang agar token tersimpan di storage yang sesuai
  // pilihan baru (localStorage bila ingat saya, sessionStorage
  // bila tidak), bukan storage pilihan login sebelumnya.
  aturIngatSaya(ingatSaya);
  hapusProfilLogin();
  bersihCachePagu();
  if (sesi.session) {
    await supabase.auth.setSession({
      access_token: sesi.session.access_token,
      refresh_token: sesi.session.refresh_token,
    }).catch(() => {
      // Pemeriksaan di akhir masuk() memasang ulang bila perlu.
    });
  }

  // Kata sandi benar: sekarang profilnya yang menentukan boleh masuk.
  const { data: baris, error: errorProfil } = await supabase
    .from("pengguna")
    .select(PILIH_PROFIL)
    .eq("auth_user_id", sesi.user.id)
    .maybeSingle();

  const tolak = async (pesan: string): Promise<HasilMasuk> => {
    // Hanya sesi login yang ditolak ini yang ditutup; bila akun
    // sudah berganti di tab lain, sesi barunya tidak disentuh.
    const identitas = await identitasSesiSekarang();
    if (!identitas || identitas.userId === sesi.user.id) await keluar();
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
  // Pastikan sesi yang tersimpan benar sesi akun yang baru masuk,
  // bukan sisa akun lama yang menutupi storage. Bila operasi akun
  // lama sempat menghapus/menimpa storage, pasang kembali sesi
  // login ini sebelum diarahkan ke dashboard.
  const identitasLogin = sesi.session
    ? identitasDariToken(sesi.session.access_token) : null;
  const identitasTersimpan = await identitasSesiSekarang();
  if (sesi.session && identitasLogin
      && !sesiSama(identitasTersimpan, identitasLogin)) {
    await supabase.auth.setSession({
      access_token: sesi.session.access_token,
      refresh_token: sesi.session.refresh_token,
    }).catch(() => {});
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
  pemeriksaanBerjalan = (async (): Promise<HasilPeriksaSesi> => {
    // Bila akun berganti di tengah pemeriksaan, hasil pemeriksaan
    // akun lama dibuang dan sesi akun baru diperiksa ulang, bukan
    // langsung dinyatakan 401.
    for (let percobaan = 0; percobaan < 3; percobaan += 1) {
      const generasiAwal = generasiSesi;
      const hasil = await periksaSesiSekali(generasiAwal);
      if (generasiAwal === generasiSesi) return hasil;
    }
    return { status: "gangguan" };
  })().finally(() => {
    pemeriksaanBerjalan = null;
  });
  return pemeriksaanBerjalan;
}

async function periksaSesiSekali(
  generasiAwal: number,
): Promise<HasilPeriksaSesi> {
  if (!supabase) return { status: "gangguan" };
  try {
    const identitasAwal = await identitasSesiSekarang();
    const keluarAman = () =>
      keluarBilaMasihSesi(identitasAwal, generasiAwal);
    const segarkan = await segarkanTokenTerkoordinasi();
    if (segarkan === "tidak-ada") return { status: "tidak-sah" };
    if (segarkan === "gangguan") return { status: "gangguan" };
    if (segarkan === "tidak-sah") {
      await keluarAman();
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
        await keluarAman();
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
        await keluarAman();
        return { status: "tidak-sah" };
      }
    }
    const { data: baris, error: errorProfil } = await supabase
      .from("pengguna")
      .select(PILIH_PROFIL)
      .eq("auth_user_id", penggunaAuth.user.id)
      .maybeSingle();
    if (errorProfil) return { status: "gangguan" };
    if (!baris) {
      // Profil hilang (dihapus/belum terhubung): token sesi ini
      // harus dibersihkan, bukan ditinggalkan untuk dicoba lagi
      // di setiap halaman. keluarAman menjaga sesi akun baru.
      await keluarAman();
      return { status: "tidak-sah" };
    }
    const pengguna = baris as BarisPengguna;
    if (!pengguna.is_aktif || !roleDbValid(pengguna.role)) {
      await keluarAman();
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
          await keluarAman();
          return { status: "tidak-sah" };
        }
        ({ data: sesiSah, error: errorSesiSah } =
          await supabase.rpc("sesi_saya_sah"));
        if (errorSesiSah) return { status: "gangguan" };
        if (sesiSah !== true) {
          sesiDitolakBeruntun += 1;
          if (sesiDitolakBeruntun < 3) return { status: "gangguan" };
          await keluarAman();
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

/**
 * Ganti kata sandi sendiri dengan re-autentikasi sandi lama.
 * keluarGagal membedakan "sandi berhasil diganti tetapi keluar
 * otomatis gagal" dari kegagalan ganti sandi itu sendiri.
 */
export async function gantiKataSandiSendiri(
  sandiLama: string, sandiBaru: string,
): Promise<{ berhasil: boolean; pesan: string; tujuan?: string;
  keluarGagal?: boolean }> {
  if (!supabase) return { berhasil: false, pesan: "Database belum terhubung." };
  if (!kataSandiKuatValid(sandiBaru))
    return { berhasil: false, pesan: PESAN_SANDI_KUAT };
  if (sandiLama === sandiBaru)
    return { berhasil: false, pesan: "Kata sandi baru tidak boleh sama dengan kata sandi lama." };
  let pesanServer: string | undefined;
  try {
    const token = await ambilTokenAksesSegarTerkoordinasi();
    if (!token) return { berhasil: false, pesan: "Sesi login sudah berakhir. Masuk lagi." };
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
    pesanServer = hasil.pesan;
  } catch {
    return { berhasil: false,
      pesan: "Sambungan ke server terputus. Periksa koneksi lalu coba lagi." };
  }
  // Sandi sudah diganti server. Kegagalan keluar sesudah ini
  // tidak boleh dilaporkan sebagai kegagalan ganti sandi.
  try {
    await keluar();
    return hasilSetelahSandiBerhasil(true, pesanServer);
  } catch {
    return hasilSetelahSandiBerhasil(false, pesanServer);
  }
}
