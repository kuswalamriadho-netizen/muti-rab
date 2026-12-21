// Data pengajuan RAB asli dari Supabase (tahap pengajuan + verifikasi
// tersimpan). Keputusan Waka dibaca dari tabel verifikasi; catatan
// terakhirnya tampil sebagai catatanWaka di daftar, laporan, dan cetak.
//
// Membaca tabel pengajuan_rab beserta detail_rab dan nama pengaju dari
// tabel pengguna. Cakupan baris yang terbaca dijaga RLS di database:
// Staf/Guru hanya miliknya, Waka hanya bidangnya, Bendahara dan
// Kepala Sekolah semua bidang. Bila Supabase belum terhubung, tabel
// belum diekspos di Data API, atau kebijakan RLS belum dipasang,
// pemanggil memakai data contoh sebagai cadangan berlabel jujur.
// Hasil kosong dari database (belum ada pengajuan) tetap ditampilkan
// sebagai data asli kosong, bukan diganti data contoh.

import { DAFTAR_BIDANG, TAHUN_ANGGARAN } from "./data";
import { validasiTotalBiaya } from "./validasi";
import { bersihCachePagu, PESAN_SQL11, semesterDariDb } from "./data-pagu";
import { supabase } from "./supabase";
import type { Bidang, PengajuanRAB, StatusRAB } from "./types";

export type SumberDataPengajuan = "memuat" | "supabase" | "dummy";
export type CakupanPengajuan = "saya" | "bidang" | "semua";

export interface HasilPengajuan {
  daftar: PengajuanRAB[];
  sumber: SumberDataPengajuan;
}

export function labelSumberPengajuan(sumber: SumberDataPengajuan): string {
  if (sumber === "supabase") return "Data pengajuan asli dari database Supabase";
  if (sumber === "memuat") return "Memuat data pengajuan dari database…";
  return "Data pengajuan contoh (database Supabase belum terhubung)";
}

interface BarisDetail {
  id_detail: number;
  kelompok: string;
  uraian: string;
  volume: number | string;
  satuan: string;
  harga_satuan: number | string;
  subtotal: number | string;
}

interface BarisPengajuan {
  id_rab: number;
  kode_rab: string;
  id_pengguna: number;
  judul_kegiatan: string;
  unit_jurusan: string | null;
  kategori: string | null;
  tahun_anggaran: string;
  bidang: string;
  tgl_pengajuan: string;
  status: string;
  total_biaya: number | string;
  pengguna: { nama: string; nbm: string | null } | null;
  detail_rab: BarisDetail[] | null;
}

const STATUS_DARI_DB: Record<string, StatusRAB> = {
  draft: "Draft",
  diajukan: "Diajukan",
  terverifikasi: "Terverifikasi",
  revisi: "Revisi",
  ditolak: "Ditolak",
  ditarik: "Ditarik Pengaju",
};

const PILIH_PENGAJUAN =
  "id_rab, kode_rab, id_pengguna, judul_kegiatan, unit_jurusan, kategori, " +
  "tahun_anggaran, bidang, tgl_pengajuan, status, total_biaya, " +
  "pengguna:id_pengguna(nama, nbm), " +
  "detail_rab(id_detail, kelompok, uraian, volume, satuan, harga_satuan, subtotal)";

function petakanBaris(b: BarisPengajuan): PengajuanRAB | null {
  if (!(DAFTAR_BIDANG as string[]).includes(b.bidang)) return null;
  const status = STATUS_DARI_DB[b.status];
  if (!status) return null;
  const detail = [...(b.detail_rab ?? [])]
    .sort((x, y) => x.id_detail - y.id_detail)
    .map((d) => ({
      idDetail: d.id_detail,
      kelompok: d.kelompok,
      uraian: d.uraian,
      volume: Number(d.volume),
      satuan: d.satuan,
      hargaSatuan: Number(d.harga_satuan),
      subtotal: Number(d.subtotal),
    }));
  return {
    idRAB: b.id_rab,
    kodeRAB: b.kode_rab,
    judulKegiatan: b.judul_kegiatan,
    unitJurusan: b.unit_jurusan ?? "Umum / Tata Usaha",
    kategori: b.kategori ?? "-",
    tahunAnggaran: b.tahun_anggaran,
    bidang: b.bidang as Bidang,
    pengaju: b.pengguna?.nama ?? "-",
    idPengguna: b.id_pengguna,
    nbmPengaju: b.pengguna?.nbm ?? null,
    tanggalPengajuan: b.tgl_pengajuan.slice(0, 10),
    status,
    totalBiaya: Number(b.total_biaya),
    catatanWaka:
      status === "Diajukan"
        ? `Menunggu pemeriksaan Waka ${b.bidang}`
        : status === "Ditarik Pengaju"
          ? "Ditarik oleh pengaju"
          : "-",
    verifikasiTerakhir: null,
    detail,
  };
}

interface BarisVerifikasi {
  id_verifikasi: number;
  id_rab: number;
  keputusan: string;
  catatan: string | null;
  tgl_verifikasi: string;
  pengguna: { nama: string } | null;
}

/**
 * Tempelkan keputusan verifikasi terakhir ke tiap pengajuan.
 * Query-nya terpisah dari query pengajuan supaya daftar pengajuan
 * tetap terbaca asli walaupun tabel verifikasi belum diekspos di
 * Data API (catatannya memakai keterangan turunan status).
 */
async function tempelVerifikasiTerakhir(
  daftar: PengajuanRAB[],
): Promise<PengajuanRAB[]> {
  if (!supabase || daftar.length === 0) return daftar;
  try {
    const { data, error } = await supabase
      .from("verifikasi")
      .select(
        "id_verifikasi, id_rab, keputusan, catatan, tgl_verifikasi, " +
          "pengguna:id_pengguna(nama)",
      )
      .in("id_rab", daftar.map((r) => r.idRAB))
      .order("tgl_verifikasi", { ascending: false })
      .order("id_verifikasi", { ascending: false });
    if (error || !data) return daftar;
    const terakhir = new Map<number, BarisVerifikasi>();
    for (const v of data as unknown as BarisVerifikasi[]) {
      if (!terakhir.has(v.id_rab)) terakhir.set(v.id_rab, v);
    }
    return daftar.map((r) => {
      const v = terakhir.get(r.idRAB);
      if (!v) return r;
      const keputusan = STATUS_DARI_DB[v.keputusan];
      if (!keputusan) return r;
      const catatan =
        v.catatan?.trim() ||
        (keputusan === "Terverifikasi"
          ? "Disetujui."
          : keputusan === "Revisi"
            ? "Dikembalikan untuk diperbaiki dan diajukan ulang."
            : "Ditolak, proses berakhir. Buat pengajuan baru bila perlu.");
      return {
        ...r,
        // Status Ditarik Pengaju menampilkan alasan penarikan pengaju,
        // bukan catatan verifikasi terakhir (mis. Revisi sebelumnya).
        catatanWaka: r.status === "Ditarik Pengaju" ? r.catatanWaka : catatan,
        verifikasiTerakhir: {
          keputusan,
          catatan,
          tanggalVerifikasi: v.tgl_verifikasi.slice(0, 10),
          namaWaka: v.pengguna?.nama ?? `Waka ${r.bidang}`,
        },
      };
    });
  } catch {
    return daftar;
  }
}

/**
 * Tempelkan alasan penarikan ke pengajuan berstatus Ditarik Pengaju.
 * Query-nya terpisah dan kolom alasan_penarikan sengaja tidak masuk
 * PILIH_PENGAJUAN: sebelum skrip Fitur_Tarik_Pengajuan_MUTI-RAB.sql
 * dijalankan kolom itu belum ada, dan halaman harus tetap jalan
 * (alasannya cukup tampil "Ditarik oleh pengaju").
 */
async function tempelAlasanPenarikan(
  daftar: PengajuanRAB[],
): Promise<PengajuanRAB[]> {
  if (!supabase) return daftar;
  const ditarik = daftar.filter((r) => r.status === "Ditarik Pengaju");
  if (ditarik.length === 0) return daftar;
  try {
    const { data, error } = await supabase
      .from("pengajuan_rab")
      .select("id_rab, alasan_penarikan")
      .in("id_rab", ditarik.map((r) => r.idRAB));
    if (error || !data) return daftar;
    const alasan = new Map<number, string | null>(
      (data as { id_rab: number; alasan_penarikan: string | null }[]).map(
        (b) => [b.id_rab, b.alasan_penarikan],
      ),
    );
    return daftar.map((r) => {
      if (r.status !== "Ditarik Pengaju") return r;
      const teks = alasan.get(r.idRAB)?.trim();
      return {
        ...r,
        alasanPenarikan: teks || null,
        catatanWaka: teks || "Ditarik oleh pengaju",
      };
    });
  } catch {
    return daftar;
  }
}

/**
 * Tempelkan kegiatan sumber anggaran yang dipilih Waka saat
 * menyetujui RAB. Query terpisah: sebelum SQL 11 kolomnya belum
 * ada dan daftar tetap terbaca tanpa keterangan sumber.
 */
async function tempelKegiatanSumber(
  daftar: PengajuanRAB[],
): Promise<PengajuanRAB[]> {
  if (!supabase || daftar.length === 0) return daftar;
  try {
    const { data, error } = await supabase
      .from("pengajuan_rab")
      .select("id_rab, id_kegiatan_sumber")
      .in("id_rab", daftar.map((r) => r.idRAB));
    if (error || !data) return daftar;
    const sumber = new Map<number, number | null>(
      (data as { id_rab: number; id_kegiatan_sumber: number | null }[])
        .map((b) => [b.id_rab, b.id_kegiatan_sumber]));
    const idKegiatan = [...new Set(
      [...sumber.values()].filter((v): v is number => !!v))];
    const nama = new Map<number, { nama: string; semester: string | null }>();
    if (idKegiatan.length > 0) {
      let hasil = await supabase.from("kegiatan_alokasi_pagu")
        .select("id_kegiatan, nama_kegiatan, semester")
        .in("id_kegiatan", idKegiatan);
      if (hasil.error) {
        hasil = await supabase.from("kegiatan_alokasi_pagu")
          .select("id_kegiatan, nama_kegiatan")
          .in("id_kegiatan", idKegiatan) as typeof hasil;
      }
      for (const k of hasil.data ?? []) {
        nama.set(k.id_kegiatan, {
          nama: k.nama_kegiatan,
          semester: (k as { semester?: string | null }).semester ?? null,
        });
      }
    }
    return daftar.map((r) => {
      const id = sumber.get(r.idRAB) ?? null;
      const k = id ? nama.get(id) : undefined;
      return { ...r, idKegiatanSumber: id,
        kegiatanSumber: k?.nama ?? null,
        semesterKegiatanSumber: k ? semesterDariDb(k.semester) : null };
    });
  } catch { return daftar; }
}

/**
 * Ambil daftar pengajuan sesuai cakupan peran. RLS database yang
 * membatasi barisnya; cakupan di sini hanya menentukan data contoh
 * cadangan bila database belum bisa dibaca.
 */
export async function ambilPengajuan(
  dummy: PengajuanRAB[],
): Promise<HasilPengajuan> {
  const cadangan: HasilPengajuan = { daftar: dummy, sumber: "dummy" };
  if (!supabase) return cadangan;
  try {
    const { data: sesi } = await supabase.auth.getSession();
    if (!sesi.session) return cadangan;
    const { data, error } = await supabase
      .from("pengajuan_rab")
      .select(PILIH_PENGAJUAN)
      .eq("tahun_anggaran", TAHUN_ANGGARAN)
      .order("tgl_pengajuan", { ascending: false })
      .order("id_rab", { ascending: false });
    if (error || !data) return cadangan;
    const daftar = (data as unknown as BarisPengajuan[])
      .map(petakanBaris)
      .filter((r): r is PengajuanRAB => r !== null);
    return {
      daftar: await tempelKegiatanSumber(await tempelAlasanPenarikan(await tempelVerifikasiTerakhir(daftar))),
      sumber: "supabase",
    };
  } catch {
    return cadangan;
  }
}

/** Ambil satu pengajuan untuk laporan per pengajuan / edit draft. */
export async function ambilSatuPengajuan(
  idRAB: number,
): Promise<PengajuanRAB | null> {
  if (!supabase) return null;
  try {
    const { data: sesi } = await supabase.auth.getSession();
    if (!sesi.session) return null;
    const { data, error } = await supabase
      .from("pengajuan_rab")
      .select(PILIH_PENGAJUAN)
      .eq("id_rab", idRAB)
      .maybeSingle();
    if (error || !data) return null;
    const rab = petakanBaris(data as unknown as BarisPengajuan);
    if (!rab) return null;
    const [denganVerifikasi] = await tempelVerifikasiTerakhir([rab]);
    const [lengkap] = await tempelAlasanPenarikan([denganVerifikasi]);
    const [denganSumber] = await tempelKegiatanSumber([lengkap]);
    return denganSumber;
  } catch {
    return null;
  }
}

export interface PejabatTandaTangan {
  nama: string;
  nbm: string;
}

export interface DaftarPejabat {
  bendahara?: PejabatTandaTangan;
  kepalaSekolah?: PejabatTandaTangan;
  wakaBidang: Partial<Record<Bidang, PejabatTandaTangan>>;
}

/** Nama + NBM pejabat dari tabel pengguna untuk tanda tangan laporan. */
export async function ambilPejabat(): Promise<DaftarPejabat | null> {
  if (!supabase) return null;
  try {
    const { data: sesi } = await supabase.auth.getSession();
    if (!sesi.session) return null;
    const { data, error } = await supabase
      .from("pengguna")
      .select("nama, nbm, role, bidang")
      .eq("is_aktif", true);
    if (error || !data) return null;
    const hasil: DaftarPejabat = { wakaBidang: {} };
    for (const b of data as {
      nama: string;
      nbm: string | null;
      role: string;
      bidang: string | null;
    }[]) {
      const pejabat = { nama: b.nama, nbm: b.nbm ?? "-" };
      if (b.role === "bendahara") hasil.bendahara = pejabat;
      else if (b.role === "kepala_sekolah") hasil.kepalaSekolah = pejabat;
      else if (
        b.role === "waka" &&
        b.bidang &&
        (DAFTAR_BIDANG as string[]).includes(b.bidang)
      ) {
        hasil.wakaBidang[b.bidang as Bidang] = pejabat;
      }
    }
    return hasil;
  } catch {
    return null;
  }
}

export interface ItemSimpan {
  kelompok: string;
  uraian: string;
  volume: number;
  satuan: string;
  hargaSatuan: number;
}

export interface MasukanSimpanPengajuan {
  idRAB?: number; // terisi bila mengedit draft/revisi yang sudah ada
  judulKegiatan: string;
  unitJurusan: string;
  kategori: string;
  bidang: Bidang;
  status: "draft" | "diajukan";
  items: ItemSimpan[];
}

export type HasilSimpan =
  | { berhasil: true; idRAB: number; kodeRAB: string; pesan: string }
  | { berhasil: false; pesan: string };

const PESAN_BELUM_SIAP =
  "Pengajuan belum bisa disimpan ke database. Pastikan skrip " +
  "Kebijakan_Pengajuan_MUTI-RAB.sql sudah dijalankan di SQL Editor " +
  "Supabase dan tabel pengajuan_rab serta detail_rab sudah diekspos " +
  "di Data API (4 of 6), lalu coba lagi.";

function pesanDariError(error: { message?: string; code?: string } | null): string {
  const asli = (error?.message ?? "").toLowerCase();
  if (
    asli.includes("row-level security") ||
    asli.includes("permission denied") ||
    asli.includes("not found") ||
    asli.includes("schema cache") ||
    error?.code === "42P01" ||
    error?.code === "42501"
  ) {
    return PESAN_BELUM_SIAP;
  }
  if (asli.includes("failed to fetch") || asli.includes("network")) {
    return "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi.";
  }
  return PESAN_BELUM_SIAP;
}

function buatKodeRAB(): string {
  const tahun = new Date().getFullYear();
  const acak = Math.random().toString(36).slice(2, 6).toUpperCase();
  const waktu = Date.now().toString(36).slice(-4).toUpperCase();
  return `RAB-${tahun}-${waktu}${acak}`;
}

/**
 * Simpan draft / ajukan pengajuan Staf/Guru ke database.
 * Pengajuan baru selalu dibuat sebagai draft dulu, rincian itemnya
 * disimpan, baru statusnya diubah menjadi diajukan bila diminta,
 * supaya rincian tidak pernah tertinggal dari pengajuannya.
 */
export async function simpanPengajuan(
  masukan: MasukanSimpanPengajuan,
): Promise<HasilSimpan> {
  if (!supabase) {
    return {
      berhasil: false,
      pesan:
        "Sambungan ke database belum terpasang. Periksa file .env.local " +
        "(alamat Supabase dan publishable key), lalu muat ulang halaman ini.",
    };
  }
  const items = masukan.items.filter((i) => i.uraian.trim() !== "");
  if (!masukan.judulKegiatan.trim()) {
    return { berhasil: false, pesan: "Judul kegiatan wajib diisi." };
  }
  if (items.length === 0) {
    return { berhasil: false, pesan: "Rincian item masih kosong. Isi minimal satu item." };
  }
  // Validasi lapisan simpan (bukan hanya form): setiap item wajib
  // volume dan harga satuan lebih besar dari nol, total wajib > 0.
  const itemTidakValid = items.find(
    (i) =>
      !Number.isFinite(i.volume) ||
      !Number.isFinite(i.hargaSatuan) ||
      i.volume <= 0 ||
      i.hargaSatuan <= 0,
  );
  if (itemTidakValid) {
    return {
      berhasil: false,
      pesan: `Item "${itemTidakValid.uraian.trim()}" tidak valid: volume dan harga satuan harus lebih besar dari nol.`,
    };
  }
  const totalBiaya = items.reduce((s, i) => s + i.volume * i.hargaSatuan, 0);
  if (!Number.isFinite(totalBiaya) || totalBiaya <= 0) {
    return {
      berhasil: false,
      pesan: "Total biaya masih kosong. Isi rincian item terlebih dahulu.",
    };
  }

  try {
    const { data: sesi } = await supabase.auth.getSession();
    if (!sesi.session) {
      return {
        berhasil: false,
        pesan: "Sesi login sudah berakhir. Keluar lalu masuk lagi sebagai Staf/Guru.",
      };
    }
    const { data: profil, error: errorProfil } = await supabase
      .from("pengguna")
      .select("id_pengguna, role, is_aktif")
      .eq("auth_user_id", sesi.session.user.id)
      .maybeSingle();
    if (errorProfil || !profil) return { berhasil: false, pesan: PESAN_BELUM_SIAP };
    if (profil.role !== "staf_guru" || !profil.is_aktif) {
      return {
        berhasil: false,
        pesan: "Hanya akun Staf/Guru aktif yang bisa membuat pengajuan RAB.",
      };
    }

    let hasilPagu = await supabase
      .from("pagu_anggaran")
      .select("id_pagu, jumlah_pagu, sisa_pagu, status_pagu")
      .eq("tahun_anggaran", TAHUN_ANGGARAN)
      .eq("bidang", masukan.bidang)
      .maybeSingle();
    if (hasilPagu.error) {
      // SQL 08 belum dijalankan: pagu lama dianggap Disetujui.
      hasilPagu = await supabase
        .from("pagu_anggaran")
        .select("id_pagu, jumlah_pagu, sisa_pagu")
        .eq("tahun_anggaran", TAHUN_ANGGARAN)
        .eq("bidang", masukan.bidang)
        .maybeSingle();
    }
    const { data: pagu, error: errorPagu } = hasilPagu;
    if (errorPagu) return { berhasil: false, pesan: PESAN_BELUM_SIAP };
    // Pengajuan yang diajukan wajib terikat pagu bidang tujuan dan
    // lolos validasi dua lapis terhadap pagu segar dari database:
    // total <= pagu disetujui dan total <= sisa pagu, dan pagu bidang
    // tujuan wajib berstatus Disetujui Kepala Sekolah. Draft boleh
    // disimpan sebelum pagu disetujui.
    if (masukan.status === "diajukan") {
      if (!pagu) {
        return {
          berhasil: false,
          pesan:
            `Pagu bidang ${masukan.bidang} tahun anggaran ${TAHUN_ANGGARAN} ` +
            "belum disusun Waka, pengajuan belum bisa diajukan. " +
            "Simpan sebagai draft dulu.",
        };
      }
      const statusPagu = (pagu as { status_pagu?: string }).status_pagu;
      if (statusPagu && statusPagu !== "disetujui") {
        return {
          berhasil: false,
          pesan:
            `Pagu bidang ${masukan.bidang} belum disetujui Kepala Sekolah ` +
            `(status: ${statusPagu}), pengajuan belum bisa diajukan. ` +
            "Simpan sebagai draft dulu.",
        };
      }
      const hasilValidasi = validasiTotalBiaya(
        totalBiaya,
        Number(pagu.jumlah_pagu),
        Number(pagu.sisa_pagu),
      );
      if (!hasilValidasi.valid) {
        return {
          berhasil: false,
          pesan: `${hasilValidasi.pesan} Periksa pagu bidang ${masukan.bidang} lalu sesuaikan rincian itemnya.`,
        };
      }
    }

    const barisDetail = (idRAB: number) =>
      items.map((i) => ({
        id_rab: idRAB,
        kelompok: i.kelompok,
        uraian: i.uraian.trim(),
        volume: i.volume,
        satuan: i.satuan.trim() || "Paket",
        harga_satuan: i.hargaSatuan,
      }));

    const kolomPengajuan = {
      judul_kegiatan: masukan.judulKegiatan.trim(),
      unit_jurusan: masukan.unitJurusan,
      kategori: masukan.kategori,
      tahun_anggaran: TAHUN_ANGGARAN,
      bidang: masukan.bidang,
      id_pagu: pagu?.id_pagu ?? null,
      total_biaya: totalBiaya,
    };

    if (masukan.idRAB) {
      // Edit draft/revisi dengan urutan yang tidak menghilangkan
      // rincian lama bila gagal di tengah:
      // 1) baca pengajuan + rincian lama sebagai cadangan,
      // 2) perbarui kolom pengajuan bersyarat status lama (status
      //    belum diubah), gagal di sini = rincian lama utuh,
      // 3) ganti rincian; bila gagal, rincian lama dipulihkan,
      // 4) ubah status bersyarat status lama sebagai langkah akhir.
      const { data: lama, error: errorLama } = await supabase
        .from("pengajuan_rab")
        .select("id_rab, kode_rab, status")
        .eq("id_rab", masukan.idRAB)
        .maybeSingle();
      if (errorLama || !lama) return { berhasil: false, pesan: PESAN_BELUM_SIAP };
      if (lama.status !== "draft" && lama.status !== "revisi") {
        return {
          berhasil: false,
          pesan: `Pengajuan ${lama.kode_rab} berstatus ${lama.status} dan tidak bisa diubah lagi.`,
        };
      }
      const { data: detailLama, error: errorDetailLama } = await supabase
        .from("detail_rab")
        .select("kelompok, uraian, volume, satuan, harga_satuan")
        .eq("id_rab", masukan.idRAB)
        .order("id_detail", { ascending: true });
      if (errorDetailLama) {
        return { berhasil: false, pesan: pesanDariError(errorDetailLama) };
      }
      const cadanganDetail = (detailLama ?? []).map((d) => ({
        id_rab: masukan.idRAB as number,
        kelompok: d.kelompok,
        uraian: d.uraian,
        volume: Number(d.volume),
        satuan: d.satuan,
        harga_satuan: Number(d.harga_satuan),
      }));

      const { data: terubah, error: errorUbah } = await supabase
        .from("pengajuan_rab")
        .update(kolomPengajuan)
        .eq("id_rab", masukan.idRAB)
        .eq("status", lama.status)
        .select("id_rab");
      if (errorUbah) return { berhasil: false, pesan: pesanDariError(errorUbah) };
      if (!terubah || terubah.length === 0) {
        return {
          berhasil: false,
          pesan: `Status pengajuan ${lama.kode_rab} sudah berubah. Muat ulang halaman ini, rincian lama tidak diubah.`,
        };
      }

      const sb = supabase;
      const pulihkanDetailLama = async () => {
        await sb.from("detail_rab").delete().eq("id_rab", masukan.idRAB);
        if (cadanganDetail.length > 0) {
          await sb.from("detail_rab").insert(cadanganDetail);
        }
      };
      const { error: errorHapusDetail } = await supabase
        .from("detail_rab")
        .delete()
        .eq("id_rab", masukan.idRAB);
      if (errorHapusDetail) {
        return {
          berhasil: false,
          pesan: `Rincian lama pengajuan ${lama.kode_rab} belum berhasil diganti dan tetap utuh. Coba lagi.`,
        };
      }
      const { error: errorDetail } = await supabase
        .from("detail_rab")
        .insert(barisDetail(masukan.idRAB));
      if (errorDetail) {
        await pulihkanDetailLama();
        return {
          berhasil: false,
          pesan: `Rincian baru pengajuan ${lama.kode_rab} gagal tersimpan, rincian lama sudah dipulihkan. Coba lagi.`,
        };
      }

      if (masukan.status !== lama.status) {
        const { data: statusBerubah, error: errorStatus } = await supabase
          .from("pengajuan_rab")
          .update({
            status: masukan.status,
            ...(masukan.status === "diajukan"
              ? { tgl_pengajuan: new Date().toISOString() }
              : {}),
          })
          .eq("id_rab", masukan.idRAB)
          .eq("status", lama.status)
          .select("id_rab");
        if (errorStatus || !statusBerubah || statusBerubah.length === 0) {
          return {
            berhasil: false,
            pesan:
              `Perubahan pengajuan ${lama.kode_rab} sudah tersimpan sebagai ` +
              `${lama.status}, tetapi statusnya belum berhasil diubah menjadi ` +
              `${masukan.status}. Buka daftar Anggaran lalu coba ajukan ulang.`,
          };
        }
      }
      return {
        berhasil: true,
        idRAB: masukan.idRAB,
        kodeRAB: lama.kode_rab,
        pesan:
          masukan.status === "diajukan"
            ? `Pengajuan ${lama.kode_rab} diajukan ke Waka ${masukan.bidang} dan tersimpan di database.`
            : `Draft ${lama.kode_rab} tersimpan di database.`,
      };
    }

    // Pengajuan baru: coba buat dengan kode unik, ulangi bila bentrok.
    let terakhir: { message?: string; code?: string } | null = null;
    for (let percobaan = 0; percobaan < 3; percobaan++) {
      const kodeRAB = buatKodeRAB();
      const { data: baru, error: errorBaru } = await supabase
        .from("pengajuan_rab")
        .insert({
          ...kolomPengajuan,
          kode_rab: kodeRAB,
          id_pengguna: profil.id_pengguna,
          status: "draft",
        })
        .select("id_rab, kode_rab")
        .single();
      if (errorBaru || !baru) {
        terakhir = errorBaru;
        if (errorBaru?.code === "23505") continue; // kode bentrok, coba kode lain
        return { berhasil: false, pesan: pesanDariError(errorBaru) };
      }
      const { error: errorDetail } = await supabase
        .from("detail_rab")
        .insert(barisDetail(baru.id_rab));
      if (errorDetail) {
        // Batalkan pengajuan yang rincian itemnya gagal tersimpan.
        await supabase.from("pengajuan_rab").delete().eq("id_rab", baru.id_rab);
        return { berhasil: false, pesan: pesanDariError(errorDetail) };
      }
      if (masukan.status === "diajukan") {
        const { error: errorAjukan } = await supabase
          .from("pengajuan_rab")
          .update({ status: "diajukan", tgl_pengajuan: new Date().toISOString() })
          .eq("id_rab", baru.id_rab);
        if (errorAjukan) {
          return {
            berhasil: false,
            pesan:
              `Draft ${baru.kode_rab} sudah tersimpan, tetapi belum berhasil diajukan. ` +
              "Buka daftar Anggaran lalu edit dan ajukan ulang.",
          };
        }
      }
      return {
        berhasil: true,
        idRAB: baru.id_rab,
        kodeRAB: baru.kode_rab,
        pesan:
          masukan.status === "diajukan"
            ? `Pengajuan ${baru.kode_rab} diajukan ke Waka ${masukan.bidang} dan tersimpan di database.`
            : `Draft ${baru.kode_rab} tersimpan di database.`,
      };
    }
    return { berhasil: false, pesan: pesanDariError(terakhir) };
  } catch {
    return {
      berhasil: false,
      pesan: "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi.",
    };
  }
}

/** Hapus draft milik sendiri dari database. */
export async function hapusDraftPengajuan(
  idRAB: number,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_BELUM_SIAP };
  try {
    const { data: terhapus, error } = await supabase
      .from("pengajuan_rab")
      .delete()
      .eq("id_rab", idRAB)
      .eq("status", "draft")
      .select("id_rab");
    if (error) return { berhasil: false, pesan: pesanDariError(error) };
    if (!terhapus || terhapus.length === 0) {
      return {
        berhasil: false,
        pesan:
          "Draft tidak terhapus. Draft mungkin bukan milik Anda, " +
          "statusnya sudah berubah, atau sudah terhapus. Muat ulang halaman ini.",
      };
    }
    return { berhasil: true, pesan: "Draft dihapus dari database." };
  } catch {
    return {
      berhasil: false,
      pesan: "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi.",
    };
  }
}

const PESAN_TARIK_BELUM_SIAP =
  "Pengajuan belum bisa ditarik dari database. Pastikan skrip " +
  "Fitur_Tarik_Pengajuan_MUTI-RAB.sql sudah dijalankan di SQL Editor " +
  "Supabase, lalu coba lagi.";

/**
 * Tarik pengajuan milik sendiri yang berstatus Diajukan atau Revisi
 * (mis. salah ketik atau salah pilih Waka tujuan). Statusnya menjadi
 * Ditarik Pengaju beserta alasannya; barisnya tidak dihapus supaya
 * riwayatnya tetap tercatat dan Waka bisa membedakannya dari
 * Ditolak. Pagu tidak berubah karena pengajuan belum terverifikasi.
 * Update-nya bersyarat status lama dan kepemilikan, lalu diperiksa
 * barisnya benar berubah.
 */
export async function tarikPengajuan(
  idRAB: number,
  alasan: string,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_BELUM_SIAP };
  if (!alasan.trim()) {
    return {
      berhasil: false,
      pesan: "Alasan penarikan wajib diisi, supaya Waka tahu pengajuan ini ditarik karena apa.",
    };
  }
  try {
    const { data: sesi } = await supabase.auth.getSession();
    if (!sesi.session) {
      return {
        berhasil: false,
        pesan: "Sesi login sudah berakhir. Keluar lalu masuk lagi sebagai Staf/Guru.",
      };
    }
    const { data: profil, error: errorProfil } = await supabase
      .from("pengguna")
      .select("id_pengguna, role, is_aktif")
      .eq("auth_user_id", sesi.session.user.id)
      .maybeSingle();
    if (errorProfil || !profil) return { berhasil: false, pesan: PESAN_TARIK_BELUM_SIAP };
    if (profil.role !== "staf_guru" || !profil.is_aktif) {
      return {
        berhasil: false,
        pesan: "Hanya akun Staf/Guru aktif yang bisa menarik pengajuannya sendiri.",
      };
    }

    const { data: rab, error: errorRab } = await supabase
      .from("pengajuan_rab")
      .select("id_rab, kode_rab, id_pengguna, status")
      .eq("id_rab", idRAB)
      .maybeSingle();
    if (errorRab || !rab) {
      return { berhasil: false, pesan: "Pengajuan tidak ditemukan." };
    }
    if (rab.id_pengguna !== profil.id_pengguna) {
      return {
        berhasil: false,
        pesan: `Pengajuan ${rab.kode_rab} bukan milik Anda, jadi tidak bisa ditarik.`,
      };
    }
    if (rab.status !== "diajukan" && rab.status !== "revisi") {
      return {
        berhasil: false,
        pesan:
          rab.status === "terverifikasi"
            ? `Pengajuan ${rab.kode_rab} sudah Terverifikasi dan pagunya sudah terpakai, jadi tidak bisa ditarik lagi. Hubungi Waka bidang tujuan dan Bendahara bila kegiatannya tidak jadi.`
            : `Pengajuan ${rab.kode_rab} berstatus ${rab.status} dan tidak bisa ditarik lagi. Muat ulang halaman ini untuk melihat status terbarunya.`,
      };
    }

    const { data: berubah, error } = await supabase
      .from("pengajuan_rab")
      .update({ status: "ditarik", alasan_penarikan: alasan.trim() })
      .eq("id_rab", idRAB)
      .eq("id_pengguna", profil.id_pengguna)
      .in("status", ["diajukan", "revisi"])
      .select("id_rab, kode_rab");
    if (error) {
      const asli = (error.message ?? "").toLowerCase();
      if (
        asli.includes("alasan_penarikan") ||
        asli.includes("check") ||
        error.code === "42703" ||
        error.code === "23514"
      ) {
        return { berhasil: false, pesan: PESAN_TARIK_BELUM_SIAP };
      }
      return { berhasil: false, pesan: pesanDariError(error) };
    }
    if (!berubah || berubah.length === 0) {
      return {
        berhasil: false,
        pesan:
          `Pengajuan ${rab.kode_rab} tidak jadi ditarik karena statusnya ` +
          "sudah berubah lebih dulu, mungkin baru saja diverifikasi Waka. " +
          "Muat ulang halaman ini untuk melihat status terbarunya.",
      };
    }
    return {
      berhasil: true,
      pesan:
        `Pengajuan ${rab.kode_rab} ditarik dan berstatus Ditarik Pengaju. ` +
        "Pengajuan hilang dari daftar tunggu Waka, riwayat dan alasannya " +
        "tetap tercatat, dan pagu bidang tujuan tidak berubah.",
    };
  } catch {
    return {
      berhasil: false,
      pesan: "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi.",
    };
  }
}

export type KeputusanDb = "terverifikasi" | "revisi" | "ditolak";

const PESAN_VERIFIKASI_BELUM_SIAP =
  "Keputusan verifikasi belum bisa disimpan ke database. Pastikan skrip " +
  "Kebijakan_Verifikasi_MUTI-RAB.sql sudah dijalankan di SQL Editor " +
  "Supabase dan tabel verifikasi sudah diekspos di Data API (5 of 6), " +
  "lalu coba lagi.";

/**
 * Catat keputusan Waka ke tabel verifikasi lalu ubah status pengajuan.
 * Urutannya insert verifikasi dulu (kebijakan RLS mensyaratkan status
 * masih diajukan), baru update status; trigger database menyesuaikan
 * total_terpakai pagu bila keputusannya Terverifikasi. Bila percobaan
 * sebelumnya sudah mencatat keputusan yang sama tetapi statusnya belum
 * berubah, baris verifikasi itu dipakai ulang agar tidak dobel.
 */
export async function putuskanVerifikasi(
  idRAB: number,
  keputusan: KeputusanDb,
  catatan: string,
  idKegiatanSumber?: number | null,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) {
    return {
      berhasil: false,
      pesan:
        "Sambungan ke database belum terpasang. Periksa file .env.local " +
        "(alamat Supabase dan publishable key), lalu muat ulang halaman ini.",
    };
  }
  if (keputusan === "terverifikasi" && !idKegiatanSumber) {
    return {
      berhasil: false,
      pesan:
        "Pilih Sumber Anggaran Kegiatan terlebih dahulu. RAB yang " +
        "disetujui memakai anggaran kegiatan yang dipilih Waka.",
    };
  }
  if (keputusan !== "terverifikasi" && !catatan.trim()) {
    return {
      berhasil: false,
      pesan:
        keputusan === "revisi"
          ? "Catatan verifikasi wajib diisi untuk keputusan Revisi, supaya pengaju tahu yang harus diperbaiki."
          : "Catatan verifikasi wajib diisi untuk keputusan Tolak, supaya pengaju tahu alasannya.",
    };
  }
  try {
    const { data: sesi } = await supabase.auth.getSession();
    if (!sesi.session) {
      return {
        berhasil: false,
        pesan: "Sesi login sudah berakhir. Keluar lalu masuk lagi sebagai Waka.",
      };
    }
    const { data: profil, error: errorProfil } = await supabase
      .from("pengguna")
      .select("id_pengguna, role, bidang, is_aktif")
      .eq("auth_user_id", sesi.session.user.id)
      .maybeSingle();
    if (errorProfil || !profil) {
      return { berhasil: false, pesan: PESAN_VERIFIKASI_BELUM_SIAP };
    }
    if (profil.role !== "waka" || !profil.is_aktif || !profil.bidang) {
      return {
        berhasil: false,
        pesan: "Hanya akun Waka aktif yang bisa memverifikasi pengajuan bidangnya.",
      };
    }

    const { data: rab, error: errorRab } = await supabase
      .from("pengajuan_rab")
      .select("id_rab, kode_rab, bidang, status, total_biaya, tahun_anggaran")
      .eq("id_rab", idRAB)
      .maybeSingle();
    if (errorRab || !rab) {
      return {
        berhasil: false,
        pesan: "Pengajuan tidak ditemukan atau bukan pengajuan bidang Anda.",
      };
    }
    if (rab.bidang !== profil.bidang) {
      return {
        berhasil: false,
        pesan: `Pengajuan ${rab.kode_rab} ditujukan ke bidang ${rab.bidang}, bukan bidang Anda (${profil.bidang}).`,
      };
    }
    if (rab.status !== "diajukan") {
      return {
        berhasil: false,
        pesan: `Pengajuan ${rab.kode_rab} berstatus ${rab.status} dan tidak bisa diverifikasi lagi.`,
      };
    }

    // Persetujuan memakai anggaran kegiatan sumber yang dipilih
    // Waka: kegiatan wajib milik pagu bidang ini yang sudah
    // disetujui Kepala Sekolah dan total RAB tidak boleh melebihi
    // sisa anggaran kegiatan itu. Trigger database menolak juga.
    let namaKegiatanSumber = "";
    if (keputusan === "terverifikasi") {
      const { data: pagu } = await supabase
        .from("pagu_anggaran")
        .select("id_pagu, jumlah_pagu, total_terpakai, sisa_pagu, status_pagu")
        .eq("tahun_anggaran", rab.tahun_anggaran)
        .eq("bidang", rab.bidang)
        .maybeSingle();
      if (!pagu || pagu.status_pagu !== "disetujui") {
        return { berhasil: false, pesan:
          `Pagu bidang ${rab.bidang} belum disetujui Kepala Sekolah, ` +
          "pengajuan belum bisa disetujui." };
      }
      const { data: kegiatanSumber, error: errorKegiatan } = await supabase
        .from("kegiatan_alokasi_pagu")
        .select("id_kegiatan, id_pagu, nama_kegiatan, semester, anggaran_kegiatan, total_terpakai_kegiatan, sisa_anggaran_kegiatan")
        .eq("id_kegiatan", idKegiatanSumber as number)
        .maybeSingle();
      if (errorKegiatan || !kegiatanSumber) {
        return { berhasil: false, pesan: PESAN_SQL11 };
      }
      if (kegiatanSumber.id_pagu !== pagu.id_pagu) {
        return { berhasil: false, pesan:
          "Kegiatan sumber yang dipilih bukan kegiatan bidang ini. " +
          "Pilih kegiatan dari alokasi bidang Anda." };
      }
      namaKegiatanSumber = kegiatanSumber.nama_kegiatan;
      if (Number(rab.total_biaya)
          > Number(kegiatanSumber.sisa_anggaran_kegiatan)) {
        return { berhasil: false, pesan:
          `Pengajuan ${rab.kode_rab} belum bisa disetujui: total biayanya ` +
          `melebihi sisa anggaran kegiatan ${namaKegiatanSumber}. ` +
          "Pilih kegiatan sumber lain, alihkan anggaran antar kegiatan, " +
          "atau kembalikan sebagai Revisi/Tolak dengan catatan." };
      }
      if (Number(rab.total_biaya) > Number(pagu.sisa_pagu)) {
        return { berhasil: false, pesan:
          `Pengajuan ${rab.kode_rab} belum bisa disetujui: total biayanya ` +
          `melebihi sisa pagu bidang ${rab.bidang}.` };
      }
    }

    const { data: riwayat } = await supabase
      .from("verifikasi")
      .select("id_verifikasi, keputusan, catatan")
      .eq("id_rab", idRAB)
      .order("id_verifikasi", { ascending: false })
      .limit(1);
    const sudahTercatat =
      riwayat?.[0]?.keputusan === keputusan &&
      (riwayat?.[0]?.catatan ?? "") === (catatan.trim() || "");

    if (!sudahTercatat) {
      let hasilInsert = await supabase.from("verifikasi").insert({
        id_rab: idRAB,
        id_pengguna: profil.id_pengguna,
        keputusan,
        catatan: catatan.trim() || null,
        id_kegiatan_sumber:
          keputusan === "terverifikasi" ? idKegiatanSumber : null,
      });
      if (hasilInsert.error
          && /id_kegiatan_sumber|schema cache/i.test(hasilInsert.error.message ?? "")) {
        // Sebelum SQL 11 kolom sumber di verifikasi belum ada;
        // persetujuan tetap butuh SQL 11 untuk kolom di pengajuan.
        if (keputusan === "terverifikasi")
          return { berhasil: false, pesan: PESAN_SQL11 };
        hasilInsert = await supabase.from("verifikasi").insert({
          id_rab: idRAB, id_pengguna: profil.id_pengguna, keputusan,
          catatan: catatan.trim() || null,
        });
      }
      if (hasilInsert.error) {
        return { berhasil: false, pesan: PESAN_VERIFIKASI_BELUM_SIAP };
      }
    }

    const { data: berubah, error: errorUpdate } = await supabase
      .from("pengajuan_rab")
      .update({ status: keputusan,
        id_kegiatan_sumber:
          keputusan === "terverifikasi" ? idKegiatanSumber : null })
      .eq("id_rab", idRAB)
      .eq("status", "diajukan")
      .select("id_rab, kode_rab");
    if (errorUpdate) {
      const asli = (errorUpdate.message ?? "").toLowerCase();
      if (asli.includes("id_kegiatan_sumber") || asli.includes("schema cache")) {
        return { berhasil: false, pesan: PESAN_SQL11 };
      }
      if (asli.includes("melebihi sisa")) {
        return {
          berhasil: false,
          pesan:
            `Pengajuan ${rab.kode_rab} belum bisa disetujui: total biayanya ` +
            `melebihi sisa pagu bidang ${rab.bidang}. Kembalikan sebagai ` +
            "Revisi atau Tolak dengan catatan.",
        };
      }
      return {
        berhasil: false,
        pesan:
          `Keputusan untuk pengajuan ${rab.kode_rab} sudah tercatat di ` +
          "riwayat verifikasi, tetapi status pengajuannya belum berhasil " +
          "diubah. Muat ulang halaman ini lalu coba lagi dengan keputusan " +
          "dan catatan yang sama.",
      };
    }
    if (!berubah || berubah.length === 0) {
      return {
        berhasil: false,
        pesan:
          `Keputusan untuk pengajuan ${rab.kode_rab} sudah tercatat, ` +
          "tetapi statusnya sudah berubah lebih dulu. Muat ulang halaman " +
          "ini untuk melihat status terbarunya.",
      };
    }

    // Angka pagu berubah di database (trigger total_terpakai);
    // kosongkan cache supaya halaman berikutnya membaca angka segar,
    // bukan angka lama sampai muat ulang manual.
    bersihCachePagu();
    return {
      berhasil: true,
      pesan:
        keputusan === "terverifikasi"
          ? `Pengajuan ${rab.kode_rab} disetujui memakai anggaran kegiatan ${namaKegiatanSumber}, berstatus Terverifikasi, dan tersimpan di database. Sisa anggaran kegiatan itu dan sisa pagu bidang ${rab.bidang} berkurang; kegiatan lain tidak berkurang.`
          : keputusan === "revisi"
            ? `Pengajuan ${rab.kode_rab} dikembalikan ke Staf/Guru untuk diperbaiki dan diajukan ulang. Keputusan dan catatan tersimpan di database.`
            : `Pengajuan ${rab.kode_rab} ditolak dan proses berakhir; pengaju harus membuat pengajuan baru. Keputusan dan catatan tersimpan di database.`,
    };
  } catch {
    return {
      berhasil: false,
      pesan: "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi.",
    };
  }
}
