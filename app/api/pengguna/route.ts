// API server Kelola Pengguna khusus Admin. Secret key hanya di
// server. Admin mengelola akun Bendahara, Waka, Staf/Guru, dan
// Kepala Sekolah; akun Admin baru hanya dibuat lewat Supabase agar
// kewenangan Admin tidak bertambah dari web. Bendahara tidak lagi
// mengelola pengguna. Semua mutasi divalidasi dan diaudit secara
// fail-closed: bila audit gagal, perubahan dibatalkan (rollback)
// sebisa mungkin; bila tidak bisa dibatalkan (mis. kata sandi sudah
// terlanjur direset), pesan menyebutkan persis bagian yang gagal.
// Sesi Auth lama dicabut lewat RPC cabut_sesi_pengguna (service-role)
// sesudah reset kata sandi, ganti username, ubah role/bidang, dan
// aktif/nonaktif. Pesan ke pengguna tidak memuat istilah teknis.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAFTAR_BIDANG = ["Sarana Prasarana", "Ismuba", "Kesiswaan", "Kurikulum", "Humas"];
const ROLE_BOLEH_DIKELOLA = ["bendahara", "waka", "staf_guru", "kepala_sekolah"];
const ROLE_TUNGGAL_AKTIF = ["bendahara", "kepala_sekolah"];
const PESAN_PERIKSA_GAGAL =
  "Data pengguna belum bisa diperiksa, jadi perubahan belum disimpan. Coba lagi sebentar lagi.";
const PESAN_BASI =
  "Data pengguna sudah berubah sejak halaman dibuka, jadi perubahan belum disimpan. Muat ulang halaman, periksa data terbaru, lalu coba lagi.";

function gagal(status: number, pesan: string) {
  return NextResponse.json({ pesan }, {
    status, headers: { "Cache-Control": "no-store" },
  });
}
function berhasil(pesan: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ pesan, ...extra }, {
    headers: { "Cache-Control": "no-store" },
  });
}
const PESAN_SECRET =
  "Pengaturan keamanan server belum lengkap, sehingga perubahan pengguna belum bisa disimpan. Hubungi pengelola sistem.";

interface KlienSiap {
  admin: SupabaseClient;
  idPemanggil: number;
  usernamePemanggil: string;
}

async function siapkan(request: Request): Promise<KlienSiap | NextResponse> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishableKey) return gagal(500, PESAN_SECRET);
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return gagal(401, "Sesi login tidak ditemukan. Keluar lalu masuk lagi sebagai Admin.");
  const klienPemanggil = createClient(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: pemakai, error } = await klienPemanggil.auth.getUser(token);
  if (error || !pemakai.user) return gagal(401, "Sesi login sudah berakhir. Keluar lalu masuk lagi sebagai Admin.");
  const { data: profil, error: errorProfil } = await klienPemanggil
    .from("pengguna")
    .select("id_pengguna, username, role, is_aktif, wajib_ganti_sandi, sesi_berlaku_sejak")
    .eq("auth_user_id", pemakai.user.id).maybeSingle();
  if (errorProfil) return gagal(502, PESAN_PERIKSA_GAGAL);
  if (!profil) return gagal(403, "Profil pengguna belum terhubung ke akun login ini.");
  if (profil.role !== "admin" || !profil.is_aktif)
    return gagal(403, "Hanya akun Admin aktif yang bisa mengelola pengguna.");
  if (profil.wajib_ganti_sandi)
    return gagal(403, "Ganti kata sandi Anda terlebih dahulu sebelum mengelola pengguna.");
  // Token yang diterbitkan sebelum penanda sesi (mis. sesi lama
  // sebelum ganti kata sandi/reset) tidak boleh mengelola pengguna,
  // sama seperti RLS role_saat_ini() di database.
  const penanda = profil.sesi_berlaku_sejak
    ? Date.parse(profil.sesi_berlaku_sejak) : Number.NaN;
  let iat: number | null = null;
  try {
    const muatan = JSON.parse(Buffer.from(
      token.split(".")[1]?.replace(/-/g, "+").replace(/_/g, "/") ?? "",
      "base64").toString("utf8")) as { iat?: unknown };
    iat = typeof muatan.iat === "number" ? muatan.iat : null;
  } catch { iat = null; }
  if (!Number.isNaN(penanda) && (!iat || iat < Math.floor(penanda / 1000)))
    return gagal(401, "Sesi login sudah dicabut. Keluar lalu masuk lagi sebagai Admin.");
  // Cek yang sama dengan route guard klien: sesi yang sudah dicabut
  // di database (auth.sessions) tidak boleh mengelola pengguna
  // walau tokennya belum kedaluwarsa. Gagal memeriksa = fail-closed
  // 502 (gangguan), sesi dinyatakan tidak sah = 401.
  const { data: sesiSah, error: errorSesiSah } =
    await klienPemanggil.rpc("sesi_saya_sah");
  if (errorSesiSah) return gagal(502, PESAN_PERIKSA_GAGAL);
  if (sesiSah !== true)
    return gagal(401, "Sesi login sudah dicabut. Keluar lalu masuk lagi sebagai Admin.");
  if (!secretKey) return gagal(501, PESAN_SECRET);
  return {
    admin: createClient(url, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    }),
    idPemanggil: profil.id_pengguna,
    usernamePemanggil: profil.username,
  };
}

function teks(nilai: unknown, maks: number): string | null {
  if (typeof nilai !== "string") return null;
  const bersih = nilai.trim();
  return bersih.length <= maks ? bersih : null;
}
function kosongNull(nilai: string | null): string | null {
  return nilai && nilai !== "-" ? nilai : null;
}
function usernameSah(username: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{1,58}[a-z0-9]$/.test(username)
    || /^[a-z0-9]{2,60}$/.test(username);
}
function normalisasiUsername(nilai: unknown): string {
  let bersih = typeof nilai === "string" ? nilai.trim().toLowerCase() : "";
  if (bersih.endsWith("@muti-rab.local")) bersih = bersih.slice(0, -15);
  return bersih;
}
function sandiKuat(sandi: unknown): sandi is string {
  return typeof sandi === "string" && sandi.length >= 8 && sandi.length <= 72
    && /[a-z]/.test(sandi) && /[A-Z]/.test(sandi) && /\d/.test(sandi);
}
const PESAN_SANDI =
  "Kata sandi minimal 8 karakter dan wajib memuat huruf kecil, huruf besar, dan angka.";

/** Audit fail-closed: true hanya bila catatan benar-benar tersimpan. */
async function audit(admin: SupabaseClient, idPemanggil: number,
  aksi: string, idTarget: number | null,
  rincian: Record<string, unknown>): Promise<boolean> {
  const { error } = await admin.from("audit_pengguna").insert({
    id_pelaku: idPemanggil, aksi, id_target: idTarget, rincian,
  });
  return !error;
}

/** Cabut semua sesi Auth pengguna; true bila berhasil/tidak ada sesi. */
async function cabutSesi(admin: SupabaseClient,
  authUserId: string | null): Promise<boolean> {
  if (!authUserId) return true;
  const { error } = await admin.rpc("cabut_sesi_pengguna",
    { p_auth_user_id: authUserId });
  return !error;
}

/** Pemeriksaan duplikat: null berarti pemeriksaan gagal (fail-closed). */
async function cekDuplikat(admin: SupabaseClient, kolom: string,
  nilai: string | null, kecualiId?: number): Promise<boolean | null> {
  if (!nilai) return false;
  // Username dibandingkan persis (eq): username selalu disimpan
  // huruf kecil hasil normalisasi, dan ilike memperlakukan "_" di
  // username (mis. waka_humas) sebagai wildcard sehingga bisa
  // menuduh duplikat username lain yang mirip. Kolom lain
  // (NIP/NBM) tetap ilike agar beda huruf besar/kecil tertangkap.
  let q = kolom === "username"
    ? admin.from("pengguna").select("id_pengguna").eq(kolom, nilai)
    : admin.from("pengguna").select("id_pengguna").ilike(kolom, nilai);
  if (kecualiId) q = q.neq("id_pengguna", kecualiId);
  const { data, error } = await q.limit(1);
  if (error) return null;
  return Boolean(data?.length);
}
async function cekWakaBidang(admin: SupabaseClient, bidang: string,
  kecualiId?: number): Promise<boolean | null> {
  let q = admin.from("pengguna").select("id_pengguna")
    .eq("role", "waka").eq("bidang", bidang).eq("is_aktif", true);
  if (kecualiId) q = q.neq("id_pengguna", kecualiId);
  const { data, error } = await q.limit(1);
  if (error) return null;
  return Boolean(data?.length);
}
async function cekRoleTunggalAktif(admin: SupabaseClient, role: string,
  kecualiId?: number): Promise<boolean | null> {
  if (!ROLE_TUNGGAL_AKTIF.includes(role)) return false;
  let q = admin.from("pengguna").select("id_pengguna")
    .eq("role", role).eq("is_aktif", true);
  if (kecualiId) q = q.neq("id_pengguna", kecualiId);
  const { data, error } = await q.limit(1);
  if (error) return null;
  return Boolean(data?.length);
}

interface IsianProfil {
  nama: string; nip: string | null; nbm: string | null;
  role: string; bidang: string | null;
}
function bacaProfil(isi: Record<string, unknown>): IsianProfil | NextResponse {
  const nama = teks(isi.nama, 120);
  const nip = kosongNull(teks(isi.nip ?? "", 30));
  const nbm = kosongNull(teks(isi.nbm ?? "", 30));
  const role = teks(isi.role, 30) ?? "";
  const bidang = teks(isi.bidang ?? "", 60) || null;
  if (!nama) return gagal(400, "Nama wajib diisi (maksimal 120 karakter).");
  if (isi.nip !== undefined && teks(isi.nip, 30) === null)
    return gagal(400, "NIP maksimal 30 karakter.");
  if (isi.nbm !== undefined && teks(isi.nbm, 30) === null)
    return gagal(400, "NBM maksimal 30 karakter.");
  if (nip && !/^[0-9][0-9 .\-/]*$/.test(nip)) return gagal(400, "Format NIP tidak dikenal.");
  if (nbm && !/^[0-9][0-9 .\-/]*$/.test(nbm)) return gagal(400, "Format NBM tidak dikenal.");
  if (!ROLE_BOLEH_DIKELOLA.includes(role))
    return gagal(403, "Admin hanya dapat mengelola akun Bendahara, Waka, Staf/Guru, dan Kepala Sekolah. Akun Admin baru dibuat lewat pengelola sistem.");
  if (role === "waka" && (!bidang || !DAFTAR_BIDANG.includes(bidang)))
    return gagal(400, "Pengguna Waka wajib memilih bidang yang dipimpinnya.");
  return { nama, nip, nbm, role, bidang: role === "waka" ? bidang : null };
}

async function buat(siap: KlienSiap, isi: Record<string, unknown>) {
  const profil = bacaProfil(isi);
  if (profil instanceof NextResponse) return profil;
  const username = normalisasiUsername(isi.username);
  if (!usernameSah(username)) return gagal(400, "Username 2-60 karakter huruf kecil/angka/titik/garis bawah/tanda hubung, diawali dan diakhiri huruf atau angka.");
  if (!sandiKuat(isi.kataSandiAwal)) return gagal(400, PESAN_SANDI);
  const duplikatUsername = await cekDuplikat(siap.admin, "username", username);
  if (duplikatUsername === null) return gagal(502, PESAN_PERIKSA_GAGAL);
  if (duplikatUsername) return gagal(409, "Username sudah dipakai pengguna lain.");
  const duplikatNip = await cekDuplikat(siap.admin, "nip", profil.nip);
  if (duplikatNip === null) return gagal(502, PESAN_PERIKSA_GAGAL);
  if (duplikatNip) return gagal(409, "NIP sudah dipakai pengguna lain.");
  const duplikatNbm = await cekDuplikat(siap.admin, "nbm", profil.nbm);
  if (duplikatNbm === null) return gagal(502, PESAN_PERIKSA_GAGAL);
  if (duplikatNbm) return gagal(409, "NBM sudah dipakai pengguna lain.");
  if (profil.role === "waka" && profil.bidang) {
    const adaWaka = await cekWakaBidang(siap.admin, profil.bidang);
    if (adaWaka === null) return gagal(502, PESAN_PERIKSA_GAGAL);
    if (adaWaka)
      return gagal(409, `Sudah ada Waka aktif bidang ${profil.bidang}. Nonaktifkan Waka lama terlebih dahulu.`);
  }
  const adaRoleTunggal = await cekRoleTunggalAktif(siap.admin, profil.role);
  if (adaRoleTunggal === null) return gagal(502, PESAN_PERIKSA_GAGAL);
  if (adaRoleTunggal)
    return gagal(409, `Sudah ada ${profil.role === "bendahara" ? "Bendahara" : "Kepala Sekolah"} aktif. Nonaktifkan akun lama terlebih dahulu.`);
  const { data: akun, error: errorAkun } = await siap.admin.auth.admin.createUser({
    email: `${username}@muti-rab.local`,
    password: isi.kataSandiAwal,
    email_confirm: true,
    user_metadata: { nama: profil.nama, username },
  });
  if (errorAkun || !akun.user)
    return gagal(409, "Akun login gagal dibuat atau username sudah terdaftar.");
  const { data: baris, error: errorBaris } = await siap.admin.from("pengguna")
    .insert({
      auth_user_id: akun.user.id, nip: profil.nip, nbm: profil.nbm,
      nama: profil.nama, username, role: profil.role,
      bidang: profil.bidang, is_aktif: true, wajib_ganti_sandi: true,
    }).select("id_pengguna").single();
  if (errorBaris || !baris) {
    const { error: errorHapus } =
      await siap.admin.auth.admin.deleteUser(akun.user.id);
    return gagal(502, errorHapus
      ? "Profil gagal disimpan dan akun login yang baru dibuat belum berhasil dibatalkan. Hubungi pengelola sistem sebelum mencoba lagi."
      : "Profil gagal disimpan, akun login dibatalkan.");
  }
  const auditTersimpan = await audit(siap.admin, siap.idPemanggil,
    "buat_pengguna", baris.id_pengguna,
    { username, role: profil.role, bidang: profil.bidang });
  if (!auditTersimpan) {
    // Fail-closed: batalkan pembuatan agar tidak ada akun tanpa audit.
    const { error: errorHapusBaris } = await siap.admin.from("pengguna")
      .delete().eq("id_pengguna", baris.id_pengguna);
    const { error: errorHapusAkun } =
      await siap.admin.auth.admin.deleteUser(akun.user.id);
    return gagal(502, !errorHapusBaris && !errorHapusAkun
      ? "Pengguna belum ditambahkan karena catatan perubahan gagal disimpan. Coba lagi sebentar lagi."
      : "Catatan perubahan gagal disimpan dan pembuatan pengguna belum berhasil dibatalkan sepenuhnya. Hubungi pengelola sistem sebelum mencoba lagi.");
  }
  return berhasil(
    `Pengguna ${profil.nama} ditambahkan. Kata sandi awal wajib diganti sendiri saat login pertama.`);
}

interface TargetPengguna {
  id_pengguna: number; nama: string; nip: string | null;
  nbm: string | null; username: string; role: string;
  bidang: string | null; is_aktif: boolean; auth_user_id: string | null;
}
async function ambilTarget(siap: KlienSiap, isi: Record<string, unknown>):
  Promise<{ target: TargetPengguna | null; gagalBaca: boolean }> {
  const id = Number(isi.idPengguna);
  if (!Number.isInteger(id) || id <= 0) return { target: null, gagalBaca: false };
  const { data, error } = await siap.admin.from("pengguna")
    .select("id_pengguna, nama, nip, nbm, username, role, bidang, is_aktif, auth_user_id")
    .eq("id_pengguna", id).maybeSingle();
  if (error) return { target: null, gagalBaca: true };
  return { target: data as TargetPengguna | null, gagalBaca: false };
}

async function reset(siap: KlienSiap, isi: Record<string, unknown>) {
  const { target, gagalBaca } = await ambilTarget(siap, isi);
  if (gagalBaca) return gagal(502, PESAN_PERIKSA_GAGAL);
  if (!target) return gagal(404, "Pengguna tidak ditemukan.");
  if (target.role === "admin")
    return gagal(403, "Kata sandi Admin tidak direset dari halaman ini. Gunakan Ganti Kata Sandi sendiri.");
  if (!sandiKuat(isi.kataSandiBaru)) return gagal(400, PESAN_SANDI);
  if (!target.auth_user_id) return gagal(409, "Pengguna belum terhubung ke akun login.");
  const { error } = await siap.admin.auth.admin.updateUserById(target.auth_user_id, {
    password: isi.kataSandiBaru,
    user_metadata: { nama: target.nama, username: target.username },
  });
  if (error) return gagal(502, "Kata sandi gagal direset, kata sandi lama masih berlaku. Coba lagi sebentar lagi.");
  // Kata sandi sudah berubah dan tidak bisa dikembalikan; langkah
  // berikutnya diperiksa satu-satu dan kegagalannya dilaporkan jelas.
  const { data: berubah, error: errorTandai } = await siap.admin
    .from("pengguna").update({
      wajib_ganti_sandi: true,
      sesi_berlaku_sejak: new Date().toISOString(),
    }).eq("id_pengguna", target.id_pengguna).select("id_pengguna");
  const penandaTersimpan = !errorTandai && Boolean(berubah?.length);
  const auditTersimpan = await audit(siap.admin, siap.idPemanggil,
    "reset_kata_sandi", target.id_pengguna, { username: target.username });
  const sesiDicabut = await cabutSesi(siap.admin, target.auth_user_id);
  const kegagalan: string[] = [];
  if (!penandaTersimpan)
    kegagalan.push("status wajib ganti kata sandi belum tercatat");
  if (!auditTersimpan) kegagalan.push("catatan perubahan gagal disimpan");
  if (!sesiDicabut)
    kegagalan.push("sesi lama pengguna belum berhasil dicabut, minta ia keluar dari semua perangkat");
  if (kegagalan.length > 0)
    return gagal(502,
      `Kata sandi ${target.nama} sudah direset, tetapi ${kegagalan.join("; ")}. ` +
      "Sampaikan kata sandi baru hanya setelah masalah ini ditangani pengelola sistem.");
  return berhasil(
    `Kata sandi ${target.nama} direset, sesi lamanya dicabut, dan kata sandi baru wajib diganti saat login.`);
}

async function gantiUsername(siap: KlienSiap, isi: Record<string, unknown>) {
  const { target, gagalBaca } = await ambilTarget(siap, isi);
  if (gagalBaca) return gagal(502, PESAN_PERIKSA_GAGAL);
  if (!target) return gagal(404, "Pengguna tidak ditemukan.");
  if (target.role === "admin"
      && target.id_pengguna !== siap.idPemanggil)
    return gagal(403, "Username Admin lain tidak dapat diganti dari halaman ini.");
  const usernameBaru = normalisasiUsername(isi.usernameBaru);
  if (!usernameSah(usernameBaru)) return gagal(400, "Format username tidak sah.");
  const usernameLama = String(target.username).toLowerCase();
  if (usernameBaru === usernameLama)
    return berhasil(`Username ${target.nama} tetap ${usernameLama}.`,
      { username: usernameLama, berubah: false });
  if (!target.auth_user_id) return gagal(409, "Pengguna belum terhubung ke akun login.");
  const duplikat = await cekDuplikat(siap.admin, "username", usernameBaru, target.id_pengguna);
  if (duplikat === null) return gagal(502, PESAN_PERIKSA_GAGAL);
  if (duplikat) return gagal(409, "Username sudah dipakai pengguna lain.");
  const { error: errorAuth } = await siap.admin.auth.admin.updateUserById(
    target.auth_user_id,
    { email: `${usernameBaru}@muti-rab.local`, email_confirm: true,
      user_metadata: { nama: target.nama, username: usernameBaru } });
  if (errorAuth) return gagal(409, "Username gagal diganti atau sudah dipakai.");
  const kembalikanEmail = async () => {
    const { error } = await siap.admin.auth.admin.updateUserById(
      target.auth_user_id as string, {
        email: `${usernameLama}@muti-rab.local`, email_confirm: true,
        user_metadata: { nama: target.nama, username: usernameLama },
      });
    return !error;
  };
  const { data: berubah, error } = await siap.admin.from("pengguna")
    .update({ username: usernameBaru,
      sesi_berlaku_sejak: new Date().toISOString() })
    .eq("id_pengguna", target.id_pengguna).eq("username", target.username)
    .select("id_pengguna");
  if (error || !berubah?.length) {
    const emailKembali = await kembalikanEmail();
    return gagal(error ? 502 : 409, emailKembali
      ? (error
          ? "Username gagal disimpan, alamat login dikembalikan seperti semula."
          : PESAN_BASI)
      : "Username belum tersimpan dan alamat login belum berhasil dikembalikan. Hubungi pengelola sistem sebelum pengguna masuk lagi.");
  }
  const auditTersimpan = await audit(siap.admin, siap.idPemanggil,
    "ganti_username", target.id_pengguna,
    { dari: usernameLama, menjadi: usernameBaru });
  if (!auditTersimpan) {
    // Fail-closed: kembalikan username di data dan alamat login.
    const { data: kembali, error: errorKembali } = await siap.admin
      .from("pengguna")
      .update({ username: target.username,
        sesi_berlaku_sejak: new Date().toISOString() })
      .eq("id_pengguna", target.id_pengguna).eq("username", usernameBaru)
      .select("id_pengguna");
    const emailKembali = await kembalikanEmail();
    return gagal(502, !errorKembali && Boolean(kembali?.length) && emailKembali
      ? "Username belum diganti karena catatan perubahan gagal disimpan. Coba lagi sebentar lagi."
      : "Catatan perubahan gagal disimpan dan username belum berhasil dikembalikan sepenuhnya. Hubungi pengelola sistem sebelum pengguna masuk lagi.");
  }
  const sesiDicabut = await cabutSesi(siap.admin, target.auth_user_id);
  if (!sesiDicabut)
    return gagal(502,
      `Username ${target.nama} sudah diganti menjadi ${usernameBaru}, tetapi sesi lamanya belum berhasil dicabut. Minta ia keluar dari semua perangkat, lalu masuk memakai username baru.`);
  return berhasil(
    `Username ${target.nama} diganti menjadi ${usernameBaru}; sesi lama dicabut, login berikutnya memakai username baru.`,
    { username: usernameBaru, berubah: true });
}

interface NilaiProfil {
  nama: string; nip: string | null; nbm: string | null;
  username: string; role: string; bidang: string | null;
}
function nilaiDariTarget(target: TargetPengguna): NilaiProfil {
  return {
    nama: target.nama, nip: target.nip, nbm: target.nbm,
    username: target.username, role: target.role, bidang: target.bidang,
  };
}
/** Nilai lama ("expected") yang dikirim UI saat form edit dibuka. */
function bacaExpected(isi: Record<string, unknown>):
  { ada: boolean; sah: boolean; nilai: NilaiProfil | null } {
  if (isi.expected === undefined) return { ada: false, sah: true, nilai: null };
  const e = isi.expected;
  if (!e || typeof e !== "object" || Array.isArray(e))
    return { ada: true, sah: false, nilai: null };
  const r = e as Record<string, unknown>;
  const teksAtauNull = (v: unknown, maks: number) =>
    v === null || v === undefined || v === "-" ? null : teks(v, maks);
  const nama = teks(r.nama, 120);
  const username = normalisasiUsername(r.username);
  const role = teks(r.role, 30);
  const nip = teksAtauNull(r.nip, 30);
  const nbm = teksAtauNull(r.nbm, 30);
  const bidang = teksAtauNull(r.bidang, 60);
  if (!nama || !username || !role
      || (r.nip !== null && r.nip !== undefined && r.nip !== "-" && nip === null)
      || (r.nbm !== null && r.nbm !== undefined && r.nbm !== "-" && nbm === null)
      || (r.bidang !== null && r.bidang !== undefined && r.bidang !== "-" && bidang === null))
    return { ada: true, sah: false, nilai: null };
  return { ada: true, sah: true,
    nilai: { nama, nip, nbm, username, role, bidang } };
}
function nilaiSama(a: NilaiProfil, b: NilaiProfil): boolean {
  return a.nama === b.nama && a.nip === b.nip && a.nbm === b.nbm
    && a.username.toLowerCase() === b.username.toLowerCase()
    && a.role === b.role && a.bidang === b.bidang;
}

async function ubahProfil(siap: KlienSiap, isi: Record<string, unknown>) {
  const { target, gagalBaca } = await ambilTarget(siap, isi);
  if (gagalBaca) return gagal(502, PESAN_PERIKSA_GAGAL);
  if (!target) return gagal(404, "Pengguna tidak ditemukan.");
  const diriSendiri = target.id_pengguna === siap.idPemanggil;
  if (target.role === "admin" && !diriSendiri)
    return gagal(403, "Profil Admin lain tidak dapat diubah dari halaman ini.");
  // Cek optimistik: data tidak boleh sudah berubah sejak form dibuka.
  const expected = bacaExpected(isi);
  if (!expected.sah) return gagal(400, "Permintaan tidak sah. Muat ulang halaman, lalu coba lagi.");
  const nilaiLama = nilaiDariTarget(target);
  if (expected.ada && expected.nilai && !nilaiSama(expected.nilai, nilaiLama))
    return gagal(409, PESAN_BASI);
  // Diri sendiri: hanya nama/NIP/NBM, role/bidang tetap.
  const profil = diriSendiri
    ? bacaProfil({ ...isi, role: "staf_guru", bidang: null })
    : bacaProfil(isi);
  if (profil instanceof NextResponse) return profil;
  const duplikatNip = await cekDuplikat(siap.admin, "nip", profil.nip, target.id_pengguna);
  if (duplikatNip === null) return gagal(502, PESAN_PERIKSA_GAGAL);
  if (duplikatNip) return gagal(409, "NIP sudah dipakai pengguna lain.");
  const duplikatNbm = await cekDuplikat(siap.admin, "nbm", profil.nbm, target.id_pengguna);
  if (duplikatNbm === null) return gagal(502, PESAN_PERIKSA_GAGAL);
  if (duplikatNbm) return gagal(409, "NBM sudah dipakai pengguna lain.");
  const roleBaru = diriSendiri ? target.role : profil.role;
  const bidangBaru = diriSendiri ? target.bidang : profil.bidang;
  if (!diriSendiri && roleBaru === "waka" && bidangBaru && target.is_aktif) {
    const adaWaka = await cekWakaBidang(siap.admin, bidangBaru, target.id_pengguna);
    if (adaWaka === null) return gagal(502, PESAN_PERIKSA_GAGAL);
    if (adaWaka) return gagal(409, `Sudah ada Waka aktif bidang ${bidangBaru}.`);
  }
  if (!diriSendiri && target.is_aktif) {
    const adaRoleTunggal = await cekRoleTunggalAktif(siap.admin, roleBaru, target.id_pengguna);
    if (adaRoleTunggal === null) return gagal(502, PESAN_PERIKSA_GAGAL);
    if (adaRoleTunggal)
      return gagal(409, `Sudah ada ${roleBaru === "bendahara" ? "Bendahara" : "Kepala Sekolah"} aktif.`);
  }
  const berubahAkses = roleBaru !== target.role || bidangBaru !== target.bidang;
  const nilaiBaru: NilaiProfil = {
    nama: profil.nama, nip: profil.nip, nbm: profil.nbm,
    username: target.username, role: roleBaru, bidang: bidangBaru,
  };
  // Update bersyarat nilai lama: balapan dengan perubahan lain
  // menghasilkan 0 baris, bukan menimpa perubahan tersebut.
  const simpanBersyarat = async (nilai: NilaiProfil, syarat: NilaiProfil,
    perbaruiPenandaSesi: boolean) => {
    let q = siap.admin.from("pengguna").update({
      nama: nilai.nama, nip: nilai.nip, nbm: nilai.nbm,
      role: nilai.role, bidang: nilai.bidang,
      ...(perbaruiPenandaSesi
        ? { sesi_berlaku_sejak: new Date().toISOString() } : {}),
    }).eq("id_pengguna", target.id_pengguna)
      .eq("nama", syarat.nama).eq("username", syarat.username)
      .eq("role", syarat.role);
    q = syarat.nip === null ? q.is("nip", null) : q.eq("nip", syarat.nip);
    q = syarat.nbm === null ? q.is("nbm", null) : q.eq("nbm", syarat.nbm);
    q = syarat.bidang === null
      ? q.is("bidang", null) : q.eq("bidang", syarat.bidang);
    const { data, error } = await q.select("id_pengguna");
    return { tersimpan: !error && Boolean(data?.length), error: Boolean(error) };
  };
  const hasilSimpan = await simpanBersyarat(nilaiBaru, nilaiLama, berubahAkses);
  if (!hasilSimpan.tersimpan)
    return gagal(hasilSimpan.error ? 502 : 409,
      hasilSimpan.error ? "Profil gagal disimpan. Coba lagi sebentar lagi." : PESAN_BASI);
  const auditTersimpan = await audit(siap.admin, siap.idPemanggil,
    "ubah_profil", target.id_pengguna,
    { role_dari: target.role, role_menjadi: roleBaru,
      bidang_dari: target.bidang, bidang_menjadi: bidangBaru });
  if (!auditTersimpan) {
    const kembali = await simpanBersyarat(nilaiLama, nilaiBaru, berubahAkses);
    return gagal(502, kembali.tersimpan
      ? "Profil belum diubah karena catatan perubahan gagal disimpan. Coba lagi sebentar lagi."
      : "Catatan perubahan gagal disimpan dan profil belum berhasil dikembalikan seperti semula. Hubungi pengelola sistem.");
  }
  if (berubahAkses) {
    const sesiDicabut = await cabutSesi(siap.admin, target.auth_user_id);
    if (!sesiDicabut)
      return gagal(502,
        `Data pengguna ${profil.nama} sudah diperbarui, tetapi sesi lamanya belum berhasil dicabut. Minta ia keluar dari semua perangkat, lalu masuk lagi.`);
  }
  return berhasil(`Data pengguna ${profil.nama} diperbarui.`
    + (berubahAkses ? " Sesi lamanya dicabut; ia perlu login ulang." : ""));
}

async function ubahAktif(siap: KlienSiap, isi: Record<string, unknown>) {
  const { target, gagalBaca } = await ambilTarget(siap, isi);
  if (gagalBaca) return gagal(502, PESAN_PERIKSA_GAGAL);
  if (!target) return gagal(404, "Pengguna tidak ditemukan.");
  if (target.id_pengguna === siap.idPemanggil)
    return gagal(403, "Akun Anda sendiri tidak bisa dinonaktifkan.");
  if (target.role === "admin")
    return gagal(403, "Akun Admin tidak dapat dinonaktifkan dari halaman ini.");
  // Status yang dilihat Admin di halaman ("expected"): toggle hanya
  // berjalan dari status itu, agar klik dari halaman basi tidak
  // membalik status yang baru diubah Admin lain.
  const expectedMentah = isi.expectedIsAktif ?? isi.isAktifDiharapkan;
  if (expectedMentah !== undefined && typeof expectedMentah !== "boolean")
    return gagal(400, "Permintaan tidak sah. Muat ulang halaman, lalu coba lagi.");
  const expectedIsAktif = typeof expectedMentah === "boolean"
    ? expectedMentah : target.is_aktif;
  if (expectedIsAktif !== target.is_aktif) return gagal(409, PESAN_BASI);
  const aktifBaru = !expectedIsAktif;
  if (aktifBaru && target.role === "waka" && target.bidang) {
    const adaWaka = await cekWakaBidang(siap.admin, target.bidang, target.id_pengguna);
    if (adaWaka === null) return gagal(502, PESAN_PERIKSA_GAGAL);
    if (adaWaka) return gagal(409, `Sudah ada Waka aktif bidang ${target.bidang}.`);
  }
  if (aktifBaru) {
    const adaRoleTunggal = await cekRoleTunggalAktif(siap.admin, target.role, target.id_pengguna);
    if (adaRoleTunggal === null) return gagal(502, PESAN_PERIKSA_GAGAL);
    if (adaRoleTunggal)
      return gagal(409, `Sudah ada ${target.role === "bendahara" ? "Bendahara" : "Kepala Sekolah"} aktif.`);
  }
  const aturBan = async (aktif: boolean) => {
    if (!target.auth_user_id) return true;
    const { error } = await siap.admin.auth.admin.updateUserById(
      target.auth_user_id,
      { ban_duration: aktif ? "none" : "876000h" });
    return !error;
  };
  if (!await aturBan(aktifBaru))
    return gagal(502, "Status akun login gagal diubah, status pengguna belum berubah. Coba lagi sebentar lagi.");
  const simpanStatus = async (aktif: boolean, syaratAktif: boolean) => {
    const { data, error } = await siap.admin.from("pengguna").update({
      is_aktif: aktif, sesi_berlaku_sejak: new Date().toISOString(),
    }).eq("id_pengguna", target.id_pengguna).eq("is_aktif", syaratAktif)
      .select("id_pengguna");
    return { tersimpan: !error && Boolean(data?.length), error: Boolean(error) };
  };
  const hasilSimpan = await simpanStatus(aktifBaru, expectedIsAktif);
  if (!hasilSimpan.tersimpan) {
    const banKembali = await aturBan(expectedIsAktif);
    return gagal(hasilSimpan.error ? 502 : 409, banKembali
      ? (hasilSimpan.error
          ? "Status pengguna gagal disimpan dan status akun login dikembalikan seperti semula."
          : PESAN_BASI)
      : "Status pengguna belum tersimpan dan status akun login belum berhasil dikembalikan. Hubungi pengelola sistem sebelum pengguna masuk lagi.");
  }
  const auditTersimpan = await audit(siap.admin, siap.idPemanggil,
    aktifBaru ? "aktifkan_pengguna" : "nonaktifkan_pengguna",
    target.id_pengguna, { username: target.username });
  if (!auditTersimpan) {
    const statusKembali = await simpanStatus(expectedIsAktif, aktifBaru);
    const banKembali = await aturBan(expectedIsAktif);
    return gagal(502, statusKembali.tersimpan && banKembali
      ? "Status pengguna belum diubah karena catatan perubahan gagal disimpan. Coba lagi sebentar lagi."
      : "Catatan perubahan gagal disimpan dan status pengguna belum berhasil dikembalikan sepenuhnya. Hubungi pengelola sistem.");
  }
  const sesiDicabut = await cabutSesi(siap.admin, target.auth_user_id);
  if (!sesiDicabut)
    return gagal(502, aktifBaru
      ? `Akun ${target.nama} sudah diaktifkan kembali, tetapi sesi lamanya belum berhasil dicabut. Minta ia keluar dari semua perangkat, lalu masuk lagi.`
      : `Akun ${target.nama} sudah dinonaktifkan, tetapi sesi berjalannya belum berhasil dicabut. Hubungi pengelola sistem agar sesi itu segera diakhiri.`);
  return berhasil(aktifBaru
    ? `Akun ${target.nama} diaktifkan kembali; login ulang diperlukan.`
    : `Akun ${target.nama} dinonaktifkan dan sesi berjalannya dicabut.`);
}

export async function POST(request: Request) {
  try {
    if (!(request.headers.get("content-type") ?? "").includes("application/json"))
      return gagal(415, "Permintaan harus berformat JSON.");
    const siap = await siapkan(request);
    if (siap instanceof NextResponse) return siap;
    const mentah = await request.text();
    if (mentah.length > 16384) return gagal(413, "Permintaan terlalu besar.");
    let isi: unknown;
    try { isi = JSON.parse(mentah); } catch {
      return gagal(400, "Permintaan tidak terbaca.");
    }
    if (!isi || typeof isi !== "object" || Array.isArray(isi))
      return gagal(400, "Permintaan tidak sah.");
    const data = isi as Record<string, unknown>;
    switch (data.aksi) {
      case "buat": return await buat(siap, data);
      case "reset": return await reset(siap, data);
      case "ganti-username": return await gantiUsername(siap, data);
      case "ubah-profil": return await ubahProfil(siap, data);
      case "ubah-aktif": return await ubahAktif(siap, data);
      default: return gagal(400, "Aksi tidak dikenal.");
    }
  } catch {
    return gagal(500, "Permintaan belum dapat diproses. Coba lagi sebentar lagi.");
  }
}
