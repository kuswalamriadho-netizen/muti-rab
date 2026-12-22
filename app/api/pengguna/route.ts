// API server Kelola Pengguna khusus Admin. Secret key hanya di
// server. Admin mengelola akun Bendahara, Waka, Staf/Guru, dan
// Kepala Sekolah; akun Admin baru hanya dibuat lewat Supabase agar
// kewenangan Admin tidak bertambah dari web. Bendahara tidak lagi
// mengelola pengguna. Semua mutasi divalidasi, diaudit, dan sesi
// lama dicabut bila perlu.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAFTAR_BIDANG = ["Sarana Prasarana", "Ismuba", "Kesiswaan", "Kurikulum", "Humas"];
const ROLE_BOLEH_DIKELOLA = ["bendahara", "waka", "staf_guru", "kepala_sekolah"];
const ROLE_TUNGGAL_AKTIF = ["bendahara", "kepala_sekolah"];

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
  "Kunci server belum dipasang. Salin secret key dari dashboard Supabase " +
  "ke .env.local sebagai SUPABASE_SERVICE_ROLE_KEY, lalu mulai ulang npm run dev. " +
  "Jangan bagikan kunci itu ke siapa pun.";

interface KlienSiap {
  admin: SupabaseClient;
  idPemanggil: number;
  usernamePemanggil: string;
}

async function siapkan(request: Request): Promise<KlienSiap | NextResponse> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishableKey) return gagal(500, "Alamat Supabase belum terpasang di .env.local.");
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return gagal(401, "Sesi login tidak ditemukan. Keluar lalu masuk lagi sebagai Admin.");
  const klienPemanggil = createClient(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: pemakai, error } = await klienPemanggil.auth.getUser(token);
  if (error || !pemakai.user) return gagal(401, "Sesi login sudah berakhir.");
  const { data: profil, error: errorProfil } = await klienPemanggil
    .from("pengguna")
    .select("id_pengguna, username, role, is_aktif, wajib_ganti_sandi, sesi_berlaku_sejak")
    .eq("auth_user_id", pemakai.user.id).maybeSingle();
  if (errorProfil || !profil) return gagal(403, "Profil pengguna belum terhubung.");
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

async function audit(admin: SupabaseClient, idPemanggil: number,
  aksi: string, idTarget: number | null, rincian: Record<string, unknown>) {
  await admin.from("audit_pengguna").insert({
    id_pelaku: idPemanggil, aksi, id_target: idTarget, rincian,
  });
}
async function cekDuplikat(admin: SupabaseClient, kolom: string,
  nilai: string | null, kecualiId?: number): Promise<boolean> {
  if (!nilai) return false;
  let q = admin.from("pengguna").select("id_pengguna").ilike(kolom, nilai);
  if (kecualiId) q = q.neq("id_pengguna", kecualiId);
  const { data } = await q.limit(1);
  return Boolean(data?.length);
}
async function cekWakaBidang(admin: SupabaseClient, bidang: string,
  kecualiId?: number): Promise<boolean> {
  let q = admin.from("pengguna").select("id_pengguna")
    .eq("role", "waka").eq("bidang", bidang).eq("is_aktif", true);
  if (kecualiId) q = q.neq("id_pengguna", kecualiId);
  const { data } = await q.limit(1);
  return Boolean(data?.length);
}

async function cekRoleTunggalAktif(admin: SupabaseClient, role: string,
  kecualiId?: number): Promise<boolean> {
  if (!ROLE_TUNGGAL_AKTIF.includes(role)) return false;
  let q = admin.from("pengguna").select("id_pengguna")
    .eq("role", role).eq("is_aktif", true);
  if (kecualiId) q = q.neq("id_pengguna", kecualiId);
  const { data } = await q.limit(1);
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
    return gagal(403, "Admin hanya dapat mengelola akun Bendahara, Waka, Staf/Guru, dan Kepala Sekolah. Akun Admin baru dibuat lewat Supabase.");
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
  if (await cekDuplikat(siap.admin, "username", username))
    return gagal(409, "Username sudah dipakai pengguna lain.");
  if (await cekDuplikat(siap.admin, "nip", profil.nip))
    return gagal(409, "NIP sudah dipakai pengguna lain.");
  if (await cekDuplikat(siap.admin, "nbm", profil.nbm))
    return gagal(409, "NBM sudah dipakai pengguna lain.");
  if (profil.role === "waka" && profil.bidang
      && await cekWakaBidang(siap.admin, profil.bidang))
    return gagal(409, `Sudah ada Waka aktif bidang ${profil.bidang}. Nonaktifkan Waka lama terlebih dahulu.`);
  if (await cekRoleTunggalAktif(siap.admin, profil.role))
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
    await siap.admin.auth.admin.deleteUser(akun.user.id).catch(() => undefined);
    return gagal(502, "Profil gagal disimpan, akun login dibatalkan.");
  }
  await audit(siap.admin, siap.idPemanggil, "buat_pengguna", baris.id_pengguna,
    { username, role: profil.role, bidang: profil.bidang });
  return berhasil(
    `Pengguna ${profil.nama} ditambahkan. Kata sandi awal wajib diganti sendiri saat login pertama.`);
}

async function ambilTarget(siap: KlienSiap, isi: Record<string, unknown>) {
  const id = Number(isi.idPengguna);
  if (!Number.isInteger(id) || id <= 0) return null;
  const { data } = await siap.admin.from("pengguna")
    .select("id_pengguna, nama, username, role, bidang, is_aktif, auth_user_id")
    .eq("id_pengguna", id).maybeSingle();
  return data;
}

async function reset(siap: KlienSiap, isi: Record<string, unknown>) {
  const target = await ambilTarget(siap, isi);
  if (!target) return gagal(404, "Pengguna tidak ditemukan.");
  if (target.role === "admin")
    return gagal(403, "Kata sandi Admin tidak direset dari halaman ini. Gunakan Ganti Kata Sandi sendiri.");
  if (!sandiKuat(isi.kataSandiBaru)) return gagal(400, PESAN_SANDI);
  if (!target.auth_user_id) return gagal(409, "Pengguna belum terhubung ke akun login.");
  const { error } = await siap.admin.auth.admin.updateUserById(target.auth_user_id, {
    password: isi.kataSandiBaru,
    user_metadata: { nama: target.nama, username: target.username },
  });
  if (error) return gagal(502, "Kata sandi gagal direset.");
  await siap.admin.from("pengguna").update({
    wajib_ganti_sandi: true,
    sesi_berlaku_sejak: new Date().toISOString(),
  }).eq("id_pengguna", target.id_pengguna);
  await audit(siap.admin, siap.idPemanggil, "reset_kata_sandi",
    target.id_pengguna, { username: target.username });
  return berhasil(
    `Kata sandi ${target.nama} direset, sesi lamanya dicabut, dan kata sandi baru wajib diganti saat login.`);
}

async function gantiUsername(siap: KlienSiap, isi: Record<string, unknown>) {
  const target = await ambilTarget(siap, isi);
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
  if (await cekDuplikat(siap.admin, "username", usernameBaru, target.id_pengguna))
    return gagal(409, "Username sudah dipakai pengguna lain.");
  const { error: errorAuth } = await siap.admin.auth.admin.updateUserById(
    target.auth_user_id,
    { email: `${usernameBaru}@muti-rab.local`, email_confirm: true,
      user_metadata: { nama: target.nama, username: usernameBaru } });
  if (errorAuth) return gagal(409, "Username gagal diganti atau sudah dipakai.");
  const { data: berubah, error } = await siap.admin.from("pengguna")
    .update({ username: usernameBaru,
      sesi_berlaku_sejak: new Date().toISOString() })
    .eq("id_pengguna", target.id_pengguna).eq("username", target.username)
    .select("id_pengguna");
  if (error || !berubah?.length) {
    await siap.admin.auth.admin.updateUserById(target.auth_user_id, {
      email: `${usernameLama}@muti-rab.local`, email_confirm: true,
      user_metadata: { nama: target.nama, username: usernameLama },
    }).catch(() => undefined);
    return gagal(502, "Username gagal disimpan, email login dikembalikan.");
  }
  await audit(siap.admin, siap.idPemanggil, "ganti_username",
    target.id_pengguna, { dari: usernameLama, menjadi: usernameBaru });
  return berhasil(
    `Username ${target.nama} diganti menjadi ${usernameBaru}; sesi lama dicabut, login berikutnya memakai username baru.`,
    { username: usernameBaru, berubah: true });
}

async function ubahProfil(siap: KlienSiap, isi: Record<string, unknown>) {
  const target = await ambilTarget(siap, isi);
  if (!target) return gagal(404, "Pengguna tidak ditemukan.");
  const diriSendiri = target.id_pengguna === siap.idPemanggil;
  if (target.role === "admin" && !diriSendiri)
    return gagal(403, "Profil Admin lain tidak dapat diubah dari halaman ini.");
  // Diri sendiri: hanya nama/NIP/NBM, role/bidang tetap.
  const profil = diriSendiri
    ? bacaProfil({ ...isi, role: "staf_guru", bidang: null })
    : bacaProfil(isi);
  if (profil instanceof NextResponse) return profil;
  if (await cekDuplikat(siap.admin, "nip", profil.nip, target.id_pengguna))
    return gagal(409, "NIP sudah dipakai pengguna lain.");
  if (await cekDuplikat(siap.admin, "nbm", profil.nbm, target.id_pengguna))
    return gagal(409, "NBM sudah dipakai pengguna lain.");
  const roleBaru = diriSendiri ? target.role : profil.role;
  const bidangBaru = diriSendiri ? target.bidang : profil.bidang;
  if (!diriSendiri && roleBaru === "waka" && bidangBaru && target.is_aktif
      && await cekWakaBidang(siap.admin, bidangBaru, target.id_pengguna))
    return gagal(409, `Sudah ada Waka aktif bidang ${bidangBaru}.`);
  if (!diriSendiri && target.is_aktif
      && await cekRoleTunggalAktif(siap.admin, roleBaru, target.id_pengguna))
    return gagal(409, `Sudah ada ${roleBaru === "bendahara" ? "Bendahara" : "Kepala Sekolah"} aktif.`);
  const berubahAkses = roleBaru !== target.role || bidangBaru !== target.bidang;
  const { data: berubah, error } = await siap.admin.from("pengguna").update({
    nama: profil.nama, nip: profil.nip, nbm: profil.nbm,
    role: roleBaru, bidang: bidangBaru,
    ...(berubahAkses
      ? { sesi_berlaku_sejak: new Date().toISOString() } : {}),
  }).eq("id_pengguna", target.id_pengguna).select("id_pengguna");
  if (error || !berubah?.length) return gagal(502, "Profil gagal disimpan.");
  await audit(siap.admin, siap.idPemanggil, "ubah_profil", target.id_pengguna,
    { role_dari: target.role, role_menjadi: roleBaru,
      bidang_dari: target.bidang, bidang_menjadi: bidangBaru });
  return berhasil(`Data pengguna ${profil.nama} diperbarui.`
    + (berubahAkses ? " Sesi lamanya dicabut; ia perlu login ulang." : ""));
}

async function ubahAktif(siap: KlienSiap, isi: Record<string, unknown>) {
  const target = await ambilTarget(siap, isi);
  if (!target) return gagal(404, "Pengguna tidak ditemukan.");
  if (target.id_pengguna === siap.idPemanggil)
    return gagal(403, "Akun Anda sendiri tidak bisa dinonaktifkan.");
  if (target.role === "admin")
    return gagal(403, "Akun Admin tidak dapat dinonaktifkan dari halaman ini.");
  const aktifBaru = !target.is_aktif;
  if (aktifBaru && target.role === "waka" && target.bidang
      && await cekWakaBidang(siap.admin, target.bidang, target.id_pengguna))
    return gagal(409, `Sudah ada Waka aktif bidang ${target.bidang}.`);
  if (aktifBaru
      && await cekRoleTunggalAktif(siap.admin, target.role, target.id_pengguna))
    return gagal(409, `Sudah ada ${target.role === "bendahara" ? "Bendahara" : "Kepala Sekolah"} aktif.`);
  if (target.auth_user_id) {
    const { error } = await siap.admin.auth.admin.updateUserById(
      target.auth_user_id,
      { ban_duration: aktifBaru ? "none" : "876000h" });
    if (error) return gagal(502, "Status akun login gagal diubah.");
  }
  const { data: berubah, error } = await siap.admin.from("pengguna").update({
    is_aktif: aktifBaru, sesi_berlaku_sejak: new Date().toISOString(),
  }).eq("id_pengguna", target.id_pengguna).select("id_pengguna");
  if (error || !berubah?.length) return gagal(502, "Status pengguna gagal disimpan.");
  await audit(siap.admin, siap.idPemanggil,
    aktifBaru ? "aktifkan_pengguna" : "nonaktifkan_pengguna",
    target.id_pengguna, { username: target.username });
  return berhasil(aktifBaru
    ? `Akun ${target.nama} diaktifkan kembali; login ulang diperlukan.`
    : `Akun ${target.nama} dinonaktifkan dan sesi berjalannya dicabut.`);
}

export async function POST(request: Request) {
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
    case "buat": return buat(siap, data);
    case "reset": return reset(siap, data);
    case "ganti-username": return gantiUsername(siap, data);
    case "ubah-profil": return ubahProfil(siap, data);
    case "ubah-aktif": return ubahAktif(siap, data);
    default: return gagal(400, "Aksi tidak dikenal.");
  }
}
