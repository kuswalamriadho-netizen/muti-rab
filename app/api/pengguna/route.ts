// API route server-side Kelola Pengguna MUTI-RAB.
//
// Membuat akun Supabase Auth dan reset kata sandi butuh secret key,
// yang TIDAK BOLEH ada di browser. Route ini berjalan di server
// Next.js dan membaca SUPABASE_SERVICE_ROLE_KEY dari .env.local
// laptop pemilik sistem (variabel tanpa awalan NEXT_PUBLIC_, jadi
// tidak pernah terkirim ke browser). Secret key disalin sendiri oleh
// pemilik sistem dari dashboard Supabase ke .env.local; kunci itu
// tidak pernah ditulis di kode, README, atau chat.
//
// Pengaman: setiap permintaan wajib membawa token sesi login, dan
// profil pemanggil di tabel pengguna harus Bendahara aktif. Tanpa
// itu permintaan ditolak sebelum secret key dipakai.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAFTAR_BIDANG = [
  "Sarana Prasarana",
  "Ismuba",
  "Kesiswaan",
  "Kurikulum",
  "Humas",
];
const DAFTAR_ROLE = ["bendahara", "waka", "staf_guru", "kepala_sekolah"];

function gagal(status: number, pesan: string) {
  return NextResponse.json({ pesan }, { status });
}

const PESAN_SECRET_BELUM_DIPASANG =
  "Kunci server belum dipasang, jadi akun pengguna baru belum bisa " +
  "dibuat dari aplikasi. Salin secret key dari dashboard Supabase " +
  "(Project Settings > API Keys) ke file .env.local sebagai baris " +
  "SUPABASE_SERVICE_ROLE_KEY=... lalu mulai ulang npm run dev. " +
  "Jangan bagikan kunci itu ke siapa pun, termasuk lewat chat.";

interface KlienSiap {
  admin: SupabaseClient;
  idPenggunaPemanggil: number;
}

async function siapkanKlienBendahara(
  request: Request,
): Promise<KlienSiap | NextResponse> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishableKey) {
    return gagal(
      500,
      "Alamat Supabase belum terpasang di .env.local. Periksa " +
        "NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, " +
        "lalu mulai ulang npm run dev.",
    );
  }
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) {
    return gagal(401, "Sesi login tidak ditemukan. Keluar lalu masuk lagi sebagai Bendahara.");
  }

  // Verifikasi pemanggil memakai publishable key + token sesinya,
  // bukan secret key, supaya RLS tetap berlaku untuk pemeriksaan ini.
  const klienPemanggil = createClient(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: pemakai, error: errorPemakai } =
    await klienPemanggil.auth.getUser(token);
  if (errorPemakai || !pemakai.user) {
    return gagal(401, "Sesi login sudah berakhir. Keluar lalu masuk lagi sebagai Bendahara.");
  }
  const { data: profil, error: errorProfil } = await klienPemanggil
    .from("pengguna")
    .select("id_pengguna, role, is_aktif")
    .eq("auth_user_id", pemakai.user.id)
    .maybeSingle();
  if (errorProfil || !profil) {
    return gagal(
      403,
      "Profil pengguna Anda belum terhubung. Pastikan skrip data pengguna " +
        "sudah dijalankan dan tabel pengguna sudah diekspos di Data API.",
    );
  }
  if (profil.role !== "bendahara" || !profil.is_aktif) {
    return gagal(403, "Hanya akun Bendahara aktif yang bisa mengelola pengguna.");
  }
  // Secret key baru diperiksa setelah pemanggil terbukti Bendahara
  // aktif, supaya status konfigurasi server tidak bocor ke siapa pun.
  if (!secretKey) return gagal(501, PESAN_SECRET_BELUM_DIPASANG);

  const admin = createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return { admin, idPenggunaPemanggil: profil.id_pengguna };
}

function teksBersih(nilai: unknown): string {
  return typeof nilai === "string" ? nilai.trim() : "";
}

function kosongJadiNull(nilai: string): string | null {
  return nilai && nilai !== "-" ? nilai : null;
}

function normalisasiUsername(nilai: unknown): string {
  let bersih = teksBersih(nilai).toLowerCase();
  const akhiranInternal = "@muti-rab.local";
  if (bersih.endsWith(akhiranInternal)) {
    bersih = bersih.slice(0, -akhiranInternal.length);
  }
  return bersih;
}

async function buatPengguna(admin: SupabaseClient, isi: Record<string, unknown>) {
  const nama = teksBersih(isi.nama);
  const nip = kosongJadiNull(teksBersih(isi.nip));
  const nbm = kosongJadiNull(teksBersih(isi.nbm));
  const username = normalisasiUsername(isi.username);
  const role = teksBersih(isi.role);
  const bidang = teksBersih(isi.bidang) || null;
  const kataSandiAwal =
    typeof isi.kataSandiAwal === "string" ? isi.kataSandiAwal : "";

  if (!nama || !username) return gagal(400, "Nama dan username wajib diisi.");
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(username)) {
    return gagal(
      400,
      "Username hanya boleh huruf kecil, angka, titik, garis bawah, dan tanda hubung, tanpa spasi. Contoh: rina.guru",
    );
  }
  if (!DAFTAR_ROLE.includes(role)) return gagal(400, "Role pengguna tidak dikenal.");
  if (role === "waka" && (!bidang || !DAFTAR_BIDANG.includes(bidang))) {
    return gagal(400, "Pengguna Waka wajib memilih bidang yang dipimpinnya.");
  }
  if (kataSandiAwal.length < 6) {
    return gagal(400, "Kata sandi awal minimal 6 karakter.");
  }

  const { data: sudahAda } = await admin
    .from("pengguna")
    .select("id_pengguna")
    .eq("username", username)
    .maybeSingle();
  if (sudahAda) {
    return gagal(409, `Username ${username} sudah dipakai pengguna lain. Pilih username lain.`);
  }

  const email = `${username}@muti-rab.local`;
  const { data: akun, error: errorAkun } = await admin.auth.admin.createUser({
    email,
    password: kataSandiAwal,
    email_confirm: true,
    user_metadata: { nama, username, role },
  });
  if (errorAkun || !akun.user) {
    const asli = (errorAkun?.message ?? "").toLowerCase();
    if (asli.includes("already") || asli.includes("exists")) {
      return gagal(409, `Username ${username} sudah terdaftar sebagai akun login. Pilih username lain.`);
    }
    return gagal(502, "Akun login gagal dibuat di Supabase Auth. Periksa koneksi, lalu coba lagi.");
  }

  const { error: errorBaris } = await admin.from("pengguna").insert({
    auth_user_id: akun.user.id,
    nip,
    nbm,
    nama,
    username,
    role,
    bidang: role === "waka" ? bidang : null,
    is_aktif: true,
  });
  if (errorBaris) {
    // Batalkan akun Auth yang profilnya gagal tersimpan, supaya tidak
    // ada akun login tanpa profil pengguna.
    await admin.auth.admin.deleteUser(akun.user.id).catch(() => undefined);
    return gagal(
      502,
      "Profil pengguna gagal disimpan ke database, akun login dibatalkan. Coba lagi sebentar lagi.",
    );
  }

  return NextResponse.json({
    pesan:
      `Pengguna ${nama} ditambahkan dan tersimpan di database. ` +
      `Ia bisa login dengan username ${username} dan kata sandi awal yang Anda buat.`,
  });
}

async function resetKataSandi(admin: SupabaseClient, isi: Record<string, unknown>) {
  const idPengguna = Number(isi.idPengguna);
  const kataSandiBaru =
    typeof isi.kataSandiBaru === "string" ? isi.kataSandiBaru : "";
  if (!Number.isInteger(idPengguna) || idPengguna <= 0) {
    return gagal(400, "Pengguna yang kata sandinya direset tidak dikenal.");
  }
  if (kataSandiBaru.length < 6) {
    return gagal(400, "Kata sandi baru minimal 6 karakter.");
  }
  const { data: baris, error: errorBaris } = await admin
    .from("pengguna")
    .select("nama, username, auth_user_id")
    .eq("id_pengguna", idPengguna)
    .maybeSingle();
  if (errorBaris || !baris) return gagal(404, "Pengguna tidak ditemukan di database.");
  if (!baris.auth_user_id) {
    return gagal(409, `Pengguna ${baris.nama} belum terhubung ke akun login, kata sandinya belum bisa direset.`);
  }
  const { error } = await admin.auth.admin.updateUserById(baris.auth_user_id, {
    password: kataSandiBaru,
  });
  if (error) {
    return gagal(502, "Kata sandi gagal direset di Supabase Auth. Periksa koneksi, lalu coba lagi.");
  }
  return NextResponse.json({
    pesan:
      `Kata sandi ${baris.nama} sudah direset. Berikan kata sandi baru itu ` +
      `kepadanya untuk login berikutnya dengan username ${baris.username}.`,
  });
}

async function gantiUsername(
  admin: SupabaseClient,
  idPenggunaPemanggil: number,
  isi: Record<string, unknown>,
) {
  const idPengguna = Number(isi.idPengguna);
  const usernameBaru = normalisasiUsername(isi.usernameBaru);
  if (!Number.isInteger(idPengguna) || idPengguna <= 0) {
    return gagal(400, "Pengguna yang username-nya diganti tidak dikenal.");
  }
  if (!usernameBaru) return gagal(400, "Username wajib diisi.");
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(usernameBaru)) {
    return gagal(
      400,
      "Username hanya boleh huruf kecil, angka, titik, garis bawah, dan tanda hubung, tanpa spasi. Contoh: rina.guru",
    );
  }
  const { data: baris, error: errorBaris } = await admin
    .from("pengguna")
    .select("nama, username, auth_user_id")
    .eq("id_pengguna", idPengguna)
    .maybeSingle();
  if (errorBaris || !baris) return gagal(404, "Pengguna tidak ditemukan di database.");
  const usernameLama = String(baris.username).toLowerCase();
  if (usernameBaru === usernameLama) {
    // Tidak berubah: simpan biasa, tanpa panggilan Auth.
    return NextResponse.json({
      pesan: `Username ${baris.nama} tetap ${usernameLama}, tidak ada yang diganti.`,
      username: usernameLama,
      berubah: false,
    });
  }
  if (!baris.auth_user_id) {
    return gagal(409, `Pengguna ${baris.nama} belum terhubung ke akun login, username-nya belum bisa diganti.`);
  }
  const { data: sudahAda } = await admin
    .from("pengguna")
    .select("id_pengguna")
    .eq("username", usernameBaru)
    .neq("id_pengguna", idPengguna)
    .maybeSingle();
  if (sudahAda) {
    return gagal(409, "Username sudah dipakai pengguna lain.");
  }

  // Urutan aman: email akun Auth dulu; bila gagal, tabel tidak diubah.
  const { error: errorAuth } = await admin.auth.admin.updateUserById(
    baris.auth_user_id,
    { email: `${usernameBaru}@muti-rab.local`, email_confirm: true },
  );
  if (errorAuth) {
    const asli = errorAuth.message.toLowerCase();
    if (asli.includes("already") || asli.includes("exists") || asli.includes("registered")) {
      return gagal(409, "Username sudah dipakai pengguna lain.");
    }
    return gagal(502, "Username gagal diganti di Supabase Auth, data pengguna tidak diubah. Periksa koneksi, lalu coba lagi.");
  }

  const { data: berubah, error: errorTabel } = await admin
    .from("pengguna")
    .update({ username: usernameBaru })
    .eq("id_pengguna", idPengguna)
    .eq("username", baris.username)
    .select("id_pengguna, username");
  if (errorTabel || !berubah || berubah.length === 0) {
    // Kembalikan email Auth lama supaya login lama tetap bisa dipakai.
    const { error: errorRollback } = await admin.auth.admin.updateUserById(
      baris.auth_user_id,
      { email: `${usernameLama}@muti-rab.local`, email_confirm: true },
    );
    if (errorRollback) {
      return gagal(
        502,
        `Username di tabel gagal disimpan dan email login gagal dikembalikan. ` +
          `Akun ${baris.nama} sekarang login dengan username ${usernameBaru}; ` +
          `periksa tabel pengguna di Supabase lalu samakan username-nya.`,
      );
    }
    const asli = (errorTabel?.message ?? "").toLowerCase();
    if (asli.includes("duplicate") || asli.includes("unique")) {
      return gagal(409, "Username sudah dipakai pengguna lain.");
    }
    return gagal(502, "Username gagal disimpan ke database, email login dikembalikan seperti semula. Coba lagi sebentar lagi.");
  }

  const diriSendiri = idPengguna === idPenggunaPemanggil;
  return NextResponse.json({
    pesan: diriSendiri
      ? `Username Anda diganti dari ${usernameLama} menjadi ${usernameBaru}. ` +
        `Sesi ini tetap berjalan; login berikutnya pakai username baru ${usernameBaru} ` +
        `dengan kata sandi yang sama.`
      : `Username ${baris.nama} diganti dari ${usernameLama} menjadi ${usernameBaru}. ` +
        `Login berikutnya ia memakai username baru itu dengan kata sandi yang sama, ` +
        `riwayat pengajuannya tetap.`,
    username: usernameBaru,
    berubah: true,
  });
}

export async function POST(request: Request) {
  const siap = await siapkanKlienBendahara(request);
  if (siap instanceof NextResponse) return siap;

  let isi: Record<string, unknown>;
  try {
    isi = (await request.json()) as Record<string, unknown>;
  } catch {
    return gagal(400, "Permintaan tidak terbaca. Muat ulang halaman, lalu coba lagi.");
  }

  if (isi.aksi === "buat") return buatPengguna(siap.admin, isi);
  if (isi.aksi === "reset") return resetKataSandi(siap.admin, isi);
  if (isi.aksi === "ganti-username") {
    return gantiUsername(siap.admin, siap.idPenggunaPemanggil, isi);
  }
  return gagal(400, "Permintaan tidak dikenal.");
}
