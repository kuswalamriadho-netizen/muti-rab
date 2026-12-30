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

import { DAFTAR_BIDANG, DAFTAR_KATEGORI, DAFTAR_UNIT_JURUSAN, TAHUN_ANGGARAN } from "./data";
import { bersihCachePagu, PESAN_SQL20, semesterDariDb } from "./data-pagu";
import { ambilSemuaBaris, supabase } from "./supabase";
import type { Bidang, PengajuanRAB, StatusRAB } from "./types";

export type SumberDataPengajuan = "memuat" | "supabase" | "dummy";
export type CakupanPengajuan = "saya" | "bidang" | "semua";

export interface HasilPengajuan {
  daftar: PengajuanRAB[];
  sumber: SumberDataPengajuan;
  peringatan?: string[];
}

export function labelSumberPengajuan(sumber: SumberDataPengajuan): string {
  if (sumber === "supabase") return "Data pengajuan asli dari database Supabase";
  if (sumber === "memuat") return "Memuat data pengajuan dari database…";
  return "Data pengajuan belum bisa dibaca dari database; aksi dinonaktifkan";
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

function petakanBaris(b: BarisPengajuan): PengajuanRAB {
  if (!(DAFTAR_BIDANG as string[]).includes(b.bidang))
    throw new Error(`Bidang pengajuan tidak dikenal: ${b.bidang}`);
  const status = STATUS_DARI_DB[b.status];
  if (!status) throw new Error(`Status pengajuan tidak dikenal: ${b.status}`);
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
    tanggalPengajuan: b.tgl_pengajuan,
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
 * Tempelkan nama/NBM pengaju lewat RPC SQL 21. Policy pengguna
 * SQL 20 hanya membuka profil sendiri dan pejabat aktif, jadi
 * embed pengguna pada pengajuan guru tidak terbaca oleh Waka,
 * Bendahara, dan Kepala Sekolah. RPC hanya mengembalikan nama
 * pengaju dari pengajuan yang memang boleh dilihat pemanggil.
 */
/** Ukuran potongan ID per panggilan RPC (payload tidak membengkak). */
const UKURAN_POTONGAN_RPC = 500;
function potongId<T>(daftar: T[]): T[][] {
  const potongan: T[][] = [];
  for (let i = 0; i < daftar.length; i += UKURAN_POTONGAN_RPC)
    potongan.push(daftar.slice(i, i + UKURAN_POTONGAN_RPC));
  return potongan;
}

async function tempelNamaPengaju(
  daftar: PengajuanRAB[], peringatan: string[] = [],
): Promise<PengajuanRAB[]> {
  if (!supabase || daftar.length === 0) return daftar;
  if (!daftar.some((r) => r.pengaju === "-")) return daftar;
  const nama = new Map<number, { nama: string; nbm: string | null }>();
  let adaGagal = false;
  // RPC dipanggil per 500 ID: satu panggilan berisi semua ID bisa
  // gagal/terpotong saat pengajuan sudah ribuan. Potongan yang
  // berhasil tetap ditempel; kegagalan sebagian jadi peringatan
  // (mengunci cetak/export di halaman laporan), bukan diam.
  for (const potongan of potongId(daftar)) {
    try {
      const { data, error } = await supabase.rpc("ambil_nama_pengaju", {
        p_id_rab: potongan.map((r) => r.idRAB),
      });
      if (error || !data) { adaGagal = true; continue; }
      for (const b of data as { id_rab: number; nama: string; nbm: string | null }[])
        nama.set(b.id_rab, { nama: b.nama, nbm: b.nbm });
    } catch { adaGagal = true; }
  }
  if (adaGagal) peringatan.push("Nama/NBM pengaju belum terbaca.");
  return daftar.map((r) => {
    const p = nama.get(r.idRAB);
    return p ? { ...r, pengaju: p.nama, nbmPengaju: p.nbm } : r;
  });
}

/**
 * Tempelkan keputusan verifikasi terakhir ke tiap pengajuan.
 * Query-nya terpisah dari query pengajuan supaya daftar pengajuan
 * tetap terbaca asli walaupun tabel verifikasi belum diekspos di
 * Data API (catatannya memakai keterangan turunan status).
 */
async function tempelVerifikasiTerakhir(
  daftar: PengajuanRAB[], peringatan: string[] = [],
): Promise<PengajuanRAB[]> {
  if (!supabase || daftar.length === 0) return daftar;
  try {
    const { data, error } = await ambilSemuaBaris((dari, sampai) => supabase!
      .from("verifikasi")
      .select(
        "id_verifikasi, id_rab, keputusan, catatan, tgl_verifikasi, " +
          "pengguna:id_pengguna(nama)",
      )
      .in("id_rab", daftar.map((r) => r.idRAB))
      .order("tgl_verifikasi", { ascending: false })
      .order("id_verifikasi", { ascending: false }).range(dari, sampai));
    if (error || !data) { peringatan.push("Catatan verifikasi belum terbaca."); return daftar; }
    const terakhir = new Map<number, BarisVerifikasi>();
    for (const v of data as unknown as BarisVerifikasi[]) {
      if (!terakhir.has(v.id_rab)) terakhir.set(v.id_rab, v);
    }
    return daftar.map((r) => {
      const v = terakhir.get(r.idRAB);
      if (!v || r.status === "Diajukan" || r.status === "Draft") return r;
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
  } catch { peringatan.push("Catatan verifikasi belum terbaca."); return daftar; }
}

/**
 * Tempelkan alasan penarikan ke pengajuan berstatus Ditarik Pengaju.
 * Query-nya terpisah dan kolom alasan_penarikan sengaja tidak masuk
 * PILIH_PENGAJUAN: sebelum skrip Fitur_Tarik_Pengajuan_MUTI-RAB.sql
 * dijalankan kolom itu belum ada, dan halaman harus tetap jalan
 * (alasannya cukup tampil "Ditarik oleh pengaju").
 */
async function tempelAlasanPenarikan(
  daftar: PengajuanRAB[], peringatan: string[] = [],
): Promise<PengajuanRAB[]> {
  if (!supabase) return daftar;
  const ditarik = daftar.filter((r) => r.status === "Ditarik Pengaju");
  if (ditarik.length === 0) return daftar;
  try {
    const { data, error } = await ambilSemuaBaris((dari, sampai) => supabase!
      .from("pengajuan_rab")
      .select("id_rab, alasan_penarikan")
      .in("id_rab", ditarik.map((r) => r.idRAB)).range(dari, sampai));
    if (error || !data) { peringatan.push("Alasan penarikan belum terbaca."); return daftar; }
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
  } catch { peringatan.push("Alasan penarikan belum terbaca."); return daftar; }
}

/**
 * Tempelkan kegiatan sumber anggaran yang dipilih Waka saat
 * menyetujui RAB. Query terpisah: sebelum SQL 11 kolomnya belum
 * ada dan daftar tetap terbaca tanpa keterangan sumber.
 */
async function tempelKegiatanSumber(
  daftar: PengajuanRAB[], peringatan: string[] = [],
): Promise<PengajuanRAB[]> {
  if (!supabase || daftar.length === 0) return daftar;
  const sumber = new Map<number, {
    id: number | null; nama: string | null; semester: string | null;
  }>();
  let adaGagal = false;
  // Sama seperti nama pengaju: RPC per 500 ID, hasil potongan yang
  // berhasil tetap dipakai, kegagalan sebagian jadi peringatan.
  for (const potongan of potongId(daftar)) {
    try {
      const { data, error } = await supabase.rpc(
        "ambil_kegiatan_sumber_saya",
        { p_id_rab: potongan.map((r) => r.idRAB) });
      if (error || !data) { adaGagal = true; continue; }
      for (const b of data as {
        id_rab: number; id_kegiatan_sumber: number | null;
        nama_kegiatan: string | null; semester: string | null;
      }[]) sumber.set(b.id_rab, {
        id: b.id_kegiatan_sumber, nama: b.nama_kegiatan,
        semester: b.semester,
      });
    } catch { adaGagal = true; }
  }
  if (adaGagal)
    peringatan.push("Kegiatan sumber anggaran belum terbaca.");
  return daftar.map((r) => {
    const k = sumber.get(r.idRAB);
    // Baris yang potongannya gagal mempertahankan keterangan lama
    // (bila ada), bukan dikosongkan diam-diam.
    if (!k && adaGagal) return r;
    return { ...r, idKegiatanSumber: k?.id ?? null,
      kegiatanSumber: k?.nama ?? null,
      semesterKegiatanSumber: k?.semester
        ? semesterDariDb(k.semester) : null };
  });
}

/**
 * Ambil daftar pengajuan sesuai cakupan peran. RLS database yang
 * membatasi barisnya; cakupan di sini hanya menentukan data contoh
 * cadangan bila database belum bisa dibaca.
 */
export async function ambilPengajuan(
  _dummy: PengajuanRAB[] = [],
  tahunAnggaran: string = TAHUN_ANGGARAN,
): Promise<HasilPengajuan> {
  const cadangan: HasilPengajuan = { daftar: [], sumber: "dummy" };
  if (!supabase) return cadangan;
  try {
    const { data: sesi } = await supabase.auth.getSession();
    if (!sesi.session) return cadangan;
    const { data, error } = await ambilSemuaBaris((dari, sampai) => {
      let q = supabase!.from("pengajuan_rab").select(PILIH_PENGAJUAN);
      if (tahunAnggaran !== "Semua Tahun Anggaran") {
        q = q.eq("tahun_anggaran", tahunAnggaran);
      }
      return q.order("tgl_pengajuan", { ascending: false })
        .order("id_rab", { ascending: false }).range(dari, sampai);
    });
    if (error || !data) return cadangan;
    const daftar = (data as unknown as BarisPengajuan[]).map(petakanBaris);
    const peringatan: string[] = [];
    const lengkap = await tempelKegiatanSumber(
      await tempelAlasanPenarikan(
        await tempelVerifikasiTerakhir(
          await tempelNamaPengaju(daftar, peringatan), peringatan),
        peringatan), peringatan);
    return { daftar: lengkap, sumber: "supabase",
      peringatan: [...new Set(peringatan)] };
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
    const [denganNama] = await tempelNamaPengaju([rab]);
    const [denganVerifikasi] = await tempelVerifikasiTerakhir([denganNama]);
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
    const { data, error } = await supabase.rpc(
      "ambil_pejabat_tanda_tangan");
    if (error || !data) return null;
    const hasil: DaftarPejabat = { wakaBidang: {} };
    for (const b of data as {
      nama: string; nbm: string | null; role: string;
      bidang: string | null;
    }[]) {
      const pejabat = { nama: b.nama, nbm: b.nbm ?? "-" };
      if (b.role === "bendahara") hasil.bendahara ??= pejabat;
      else if (b.role === "kepala_sekolah") hasil.kepalaSekolah ??= pejabat;
      else if (b.role === "waka" && b.bidang
        && (DAFTAR_BIDANG as string[]).includes(b.bidang)) {
        hasil.wakaBidang[b.bidang as Bidang] ??= pejabat;
      }
    }
    return hasil;
  } catch { return null; }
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

function pesanRpc(error: { message?: string } | null): string {
  const asli = error?.message?.trim();
  if (!asli || /schema cache|function .* does not exist|could not find the function/i.test(asli)) {
    return PESAN_SQL20;
  }
  // Pesan teknis/Inggris dari database diterjemahkan; pesan RPC
  // berbahasa Indonesia dari database diteruskan apa adanya.
  if (/numeric field overflow|out of range|too large/i.test(asli))
    return "Nominal terlalu besar. Periksa kembali volume, harga satuan, dan total biaya.";
  if (/duplicate key|unique constraint|already exists/i.test(asli))
    return "Data yang sama sudah tercatat. Muat ulang halaman lalu periksa kembali.";
  if (/row-level security|permission denied|not authorized|jwt|unauthorized/i.test(asli))
    return "Sesi login tidak berhak melakukan tindakan ini. Keluar lalu masuk lagi, atau hubungi Admin.";
  if (/violates|check constraint|null value|invalid input|foreign key/i.test(asli))
    return "Data tidak memenuhi ketentuan. Periksa kembali isian, lalu coba lagi.";
  if (/SQL|Data API|\.env|publishable|schema|relation|column|function/i.test(asli))
    return "Data belum bisa diproses. Muat ulang halaman atau hubungi Admin.";
  return asli;
}

/**
 * Batas nominal wajar pengajuan sekolah: jauh di atas kebutuhan
 * nyata, tetapi menolak salah ketik nol berlebih/overflow sebelum
 * sampai ke database dengan pesan yang bisa dipahami pengaju.
 */
export const BATAS_TOTAL_PENGAJUAN = 1_000_000_000_000; // Rp 1 triliun
export const BATAS_HARGA_SATUAN = 100_000_000_000; // Rp 100 miliar
export const BATAS_VOLUME_ITEM = 10_000_000;
function kunciIdempotensiBaru(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`;
}

/**
 * Simpan draft/ajukan RAB lewat RPC atomik SQL 20. Database memvalidasi
 * pemilik, bidang/pagu disetujui, rincian, total = jumlah subtotal, dan
 * status dalam satu transaksi. Status Revisi yang disimpan sebagai draft
 * tetap Revisi sampai diajukan ulang (ditangani RPC).
 */
export async function simpanPengajuan(
  masukan: MasukanSimpanPengajuan & { kunciIdempotensi?: string },
): Promise<HasilSimpan> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL20 };
  const items = masukan.items.map((i) => ({
    kelompok: i.kelompok.trim(), uraian: i.uraian.trim(),
    volume: Number(i.volume), satuan: i.satuan.trim(),
    hargaSatuan: Number(i.hargaSatuan),
  })).filter((i) => i.uraian);
  if (!masukan.judulKegiatan.trim() || masukan.judulKegiatan.trim().length > 255)
    return { berhasil: false, pesan: "Judul kegiatan wajib diisi (maksimal 255 karakter)." };
  if (!DAFTAR_UNIT_JURUSAN.includes(masukan.unitJurusan))
    return { berhasil: false, pesan: "Unit/Jurusan tidak dikenal. Pilih dari daftar." };
  if (!DAFTAR_KATEGORI.includes(masukan.kategori))
    return { berhasil: false, pesan: "Kategori tidak dikenal. Pilih dari daftar." };
  if (!(DAFTAR_BIDANG as string[]).includes(masukan.bidang))
    return { berhasil: false, pesan: "Bidang tujuan tidak dikenal." };
  if (items.length === 0)
    return { berhasil: false, pesan: "Rincian item masih kosong. Isi minimal satu item." };
  const tidakValid = items.find((i) =>
    !i.kelompok || i.kelompok.length > 120 || i.uraian.length > 255
    || !i.satuan || i.satuan.length > 40
    || !Number.isSafeInteger(i.volume) || i.volume <= 0
    || !Number.isSafeInteger(i.hargaSatuan) || i.hargaSatuan <= 0);
  if (tidakValid)
    return { berhasil: false, pesan:
      `Item "${tidakValid.uraian}" tidak valid: kelompok, uraian, satuan wajib diisi; volume dan harga satuan harus bilangan bulat lebih besar dari nol.` };
  const terlaluBesar = items.find((i) =>
    i.volume > BATAS_VOLUME_ITEM || i.hargaSatuan > BATAS_HARGA_SATUAN);
  if (terlaluBesar)
    return { berhasil: false, pesan:
      `Item "${terlaluBesar.uraian}" melebihi batas wajar: volume maksimal ` +
      `${BATAS_VOLUME_ITEM.toLocaleString("id-ID")} dan harga satuan maksimal ` +
      `Rp ${BATAS_HARGA_SATUAN.toLocaleString("id-ID")}. Periksa kembali, ` +
      "mungkin ada kelebihan angka nol." };
  const totalBiaya = items.reduce((sum, i) => sum + i.volume * i.hargaSatuan, 0);
  if (!Number.isSafeInteger(totalBiaya) || totalBiaya <= 0)
    return { berhasil: false, pesan: "Total biaya tidak valid." };
  if (totalBiaya > BATAS_TOTAL_PENGAJUAN)
    return { berhasil: false, pesan:
      `Total biaya Rp ${totalBiaya.toLocaleString("id-ID")} melebihi batas wajar ` +
      `Rp ${BATAS_TOTAL_PENGAJUAN.toLocaleString("id-ID")} untuk satu pengajuan. ` +
      "Periksa kembali volume dan harga satuan, mungkin ada kelebihan angka nol." };
  try {
    const { data, error } = await supabase.rpc("simpan_pengajuan_rab", {
      p_id_rab: masukan.idRAB ?? null,
      p_judul_kegiatan: masukan.judulKegiatan.trim(),
      p_unit_jurusan: masukan.unitJurusan,
      p_kategori: masukan.kategori,
      p_tahun_anggaran: TAHUN_ANGGARAN,
      p_bidang: masukan.bidang,
      p_status: masukan.status,
      p_items: items.map((i) => ({
        kelompok: i.kelompok, uraian: i.uraian, volume: i.volume,
        satuan: i.satuan, harga_satuan: i.hargaSatuan,
      })),
      p_kunci_idempotensi: masukan.kunciIdempotensi ?? kunciIdempotensiBaru(),
    });
    if (error || !data) return { berhasil: false, pesan: pesanRpc(error) };
    const hasil = (Array.isArray(data) ? data[0] : data) as {
      id_rab: number; kode_rab: string; status: string;
    } | undefined;
    if (!hasil) return { berhasil: false, pesan: PESAN_SQL20 };
    bersihCachePagu();
    return {
      berhasil: true, idRAB: hasil.id_rab, kodeRAB: hasil.kode_rab,
      pesan: hasil.status === "diajukan"
        ? `Pengajuan ${hasil.kode_rab} diajukan ke Waka ${masukan.bidang} dan tersimpan di database.`
        : hasil.status === "revisi"
          ? `Perbaikan ${hasil.kode_rab} tersimpan; status tetap Revisi sampai diajukan ulang.`
          : `Draft ${hasil.kode_rab} tersimpan di database.`,
    };
  } catch {
    return { berhasil: false, pesan: "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi." };
  }
}

/** Hapus draft milik sendiri lewat RPC (status/kepemilikan diperiksa DB). */
export async function hapusDraftPengajuan(
  idRAB: number,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL20 };
  try {
    const { error } = await supabase.rpc("hapus_draft_pengajuan_rab", {
      p_id_rab: idRAB,
    });
    if (error) return { berhasil: false, pesan: pesanRpc(error) };
    return { berhasil: true, pesan: "Draft dihapus dari database." };
  } catch {
    return { berhasil: false, pesan: "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi." };
  }
}

/** Tarik pengajuan sendiri lewat RPC atomik + notifikasi Waka. */
export async function tarikPengajuan(
  idRAB: number,
  alasan: string,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL20 };
  if (!alasan.trim() || alasan.trim().length > 1000)
    return { berhasil: false, pesan: "Alasan penarikan wajib diisi (maksimal 1000 karakter), supaya Waka tahu pengajuan ini ditarik karena apa." };
  try {
    const { error } = await supabase.rpc("tarik_pengajuan_rab", {
      p_id_rab: idRAB, p_alasan: alasan.trim(),
    });
    if (error) return { berhasil: false, pesan: pesanRpc(error) };
    return { berhasil: true, pesan:
      "Pengajuan ditarik dan berstatus Ditarik Pengaju. Waka bidang tujuan " +
      "dinotifikasi, riwayat dan alasannya tetap tercatat, dan pagu tidak berubah." };
  } catch {
    return { berhasil: false, pesan: "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi." };
  }
}

export type KeputusanDb = "terverifikasi" | "revisi" | "ditolak";

/**
 * Keputusan Waka lewat RPC atomik SQL 20: mengunci pengajuan/pagu/
 * kegiatan, menulis satu verifikasi per siklus, mengubah status, dan
 * menyesuaikan terpakai dalam satu transaksi. Idempoten per kunci.
 */
export async function putuskanVerifikasi(
  idRAB: number,
  keputusan: KeputusanDb,
  catatan: string,
  idKegiatanSumber?: number | null,
  kunciIdempotensi = kunciIdempotensiBaru(),
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) return { berhasil: false, pesan: PESAN_SQL20 };
  if (keputusan === "terverifikasi" && !idKegiatanSumber)
    return { berhasil: false, pesan: "Pilih Sumber Anggaran Kegiatan terlebih dahulu. RAB yang disetujui memakai anggaran kegiatan yang dipilih Waka." };
  if (keputusan !== "terverifikasi" && !catatan.trim())
    return { berhasil: false, pesan: keputusan === "revisi"
      ? "Catatan verifikasi wajib diisi untuk keputusan Revisi, supaya pengaju tahu yang harus diperbaiki."
      : "Catatan verifikasi wajib diisi untuk keputusan Tolak, supaya pengaju tahu alasannya." };
  if (catatan.trim().length > 1000)
    return { berhasil: false, pesan: "Catatan verifikasi maksimal 1000 karakter." };
  try {
    const { error } = await supabase.rpc("putuskan_verifikasi_rab", {
      p_id_rab: idRAB, p_keputusan: keputusan,
      p_catatan: catatan.trim() || null,
      p_id_kegiatan_sumber: keputusan === "terverifikasi" ? idKegiatanSumber : null,
      p_kunci_idempotensi: kunciIdempotensi,
    });
    if (error) return { berhasil: false, pesan: pesanRpc(error) };
    bersihCachePagu();
    return { berhasil: true, pesan: keputusan === "terverifikasi"
      ? "Pengajuan disetujui memakai kegiatan sumber yang dipilih, berstatus Terverifikasi, dan tersimpan di database. Sisa kegiatan sumber dan sisa pagu bidang berkurang; kegiatan lain tidak berkurang."
      : keputusan === "revisi"
        ? "Pengajuan dikembalikan ke Staf/Guru untuk diperbaiki dan diajukan ulang. Keputusan dan catatan tersimpan di database."
        : "Pengajuan ditolak dan proses berakhir; pengaju harus membuat pengajuan baru. Keputusan dan catatan tersimpan di database." };
  } catch {
    return { berhasil: false, pesan: "Sambungan ke database terputus. Periksa koneksi internet, lalu coba lagi." };
  }
}
