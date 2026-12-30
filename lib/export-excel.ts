// Export Excel laporan RAB: satu file .xlsx dua sheet.
// Sheet "Rekap Pengajuan" satu baris satu pengajuan, sheet "Rincian Item"
// semua item dari pengajuan yang sama. Datanya mengikuti filter halaman
// Laporan yang sedang tampil. Dokumen resmi per pengajuan tetap PDF
// lewat tombol Cetak di /laporan-pengajuan/[id].

import ExcelJS from "exceljs";
import type { KegiatanAlokasiPagu, PengajuanRAB } from "./types";
import {
  totalRincianKebutuhan, type JenisAnggaran,
  type RincianKebutuhanAnggaran,
} from "./rincian-anggaran";

// Keputusan Riadho: Excel memakai koma standar Excel. Format tanpa
// locale paksa mengikuti pengaturan Excel pengguna; nilai sel tetap
// angka sehingga total dan hitungan lain tetap bisa dihitung.
const FORMAT_RUPIAH = '"Rp" #,##0';
const FORMAT_VOLUME = "#,##0";
const FORMAT_TANGGAL = "dd mmmm yyyy";

export function teksExcelAman(nilai: string): string {
  return /^[=+\-@\t\r]/.test(nilai) ? `'${nilai}` : nilai;
}
/**
 * Tanggal sel Excel dari tanggal kalender/timestamp WIB. Tanggal
 * tidak sah (kosong, 31 Februari, timestamp rusak) menghasilkan
 * null dan pemanggil menulis "-" di sel, bukan 1 Januari 1970 dan
 * bukan tanggal bergeser ke bulan berikutnya.
 */
export function tanggalExcel(iso: string): Date | null {
  let tahun = 0, bulan = 0, tanggal = 0;
  if (/T.*([+-]\d{2}:?\d{2}|Z)$/.test(iso ?? "")) {
    // Validasi kalender dulu: new Date menggeser 2026-02-31
    // menjadi 3 Maret tanpa error.
    if (!tanggalKalenderSah(iso)) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    const bagian = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(d);
    const ambil = (t: string) => Number(bagian.find((b) => b.type === t)?.value);
    tahun = ambil("year"); bulan = ambil("month"); tanggal = ambil("day");
  } else {
    const cocok = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
    if (!cocok || !tanggalKalenderSah(iso)) return null;
    tahun = Number(cocok[1]); bulan = Number(cocok[2]); tanggal = Number(cocok[3]);
  }
  // Tengah hari UTC: tanggal kalender WIB tidak mundur di zona mana pun.
  return new Date(Date.UTC(tahun, bulan - 1, tanggal, 12));
}
function tanggalKalenderSah(iso: string): boolean {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!cocok) return false;
  const tahun = Number(cocok[1]), bulan = Number(cocok[2]),
    tanggal = Number(cocok[3]);
  if (bulan < 1 || bulan > 12 || tanggal < 1) return false;
  const kabisat = tahun % 4 === 0 && (tahun % 100 !== 0 || tahun % 400 === 0);
  return tanggal <= [31, kabisat ? 29 : 28, 31, 30, 31, 30,
    31, 31, 30, 31, 30, 31][bulan - 1];
}
/** Sel tanggal Excel: Date sah atau "-" untuk tanggal tidak sah. */
function selTanggalExcel(iso: string): Date | string {
  return tanggalExcel(iso) ?? "-";
}
/**
 * Angka sel Excel: NaN/Infinity tidak pernah masuk sel (Excel
 * menampilkannya sebagai error/angka rusak); nilai tidak sah
 * menjadi sel kosong agar terlihat belum lengkap, bukan Rp 0 palsu.
 */
export function angkaExcel(nilai: number): number | null {
  return Number.isFinite(nilai) ? nilai : null;
}
function jumlahAman(nilai: number[]): number {
  return nilai.reduce((s, n) => s + (Number.isFinite(n) ? n : 0), 0);
}
function gayaHeader(baris: ExcelJS.Row) {
  baris.eachCell((sel) => {
    sel.font = { bold: true, color: { argb: "FF06392B" } };
    sel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF4EE" } };
    sel.alignment = { vertical: "middle", wrapText: true };
    sel.border = {
      top: { style: "thin", color: { argb: "FFDCE8DF" } },
      left: { style: "thin", color: { argb: "FFDCE8DF" } },
      bottom: { style: "thin", color: { argb: "FFDCE8DF" } },
      right: { style: "thin", color: { argb: "FFDCE8DF" } },
    };
  });
  baris.height = 30;
}

export async function buatBufferExcelLaporan(data: PengajuanRAB[]): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "MUTI-RAB SMK Muhammadiyah 3 Terpadu Pekanbaru";

  // Sheet 1: rekap, satu baris satu pengajuan
  const rekap = wb.addWorksheet("Rekap Pengajuan");
  rekap.columns = [
    { header: "No", width: 6 },
    { header: "Kode Pengajuan", width: 17 },
    { header: "Judul Kegiatan", width: 44 },
    { header: "Pengaju", width: 26 },
    { header: "Bidang / Waka Tujuan", width: 22 },
    { header: "Unit / Jurusan", width: 34 },
    { header: "Kategori", width: 16 },
    { header: "Tanggal Pengajuan", width: 20 },
    { header: "Tahun Anggaran", width: 16 },
    { header: "Status", width: 16 },
    { header: "Kegiatan Sumber Anggaran", width: 30 },
    { header: "Semester Kegiatan Sumber", width: 24 },
    { header: "Total Biaya", width: 19 },
  ];
  gayaHeader(rekap.getRow(1));
  rekap.views = [{ state: "frozen", ySplit: 1 }];
  // AutoFilter hanya sampai baris data terakhir; baris Total
  // Terverifikasi di bawahnya tidak ikut tersaring/hilang.
  rekap.autoFilter = { from: "A1", to: `M${data.length + 1}` };

  data.forEach((r, i) => {
    const baris = rekap.addRow([
      i + 1,
      teksExcelAman(r.kodeRAB),
      teksExcelAman(r.judulKegiatan),
      teksExcelAman(r.pengaju),
      teksExcelAman(r.bidang),
      teksExcelAman(r.unitJurusan),
      teksExcelAman(r.kategori),
      selTanggalExcel(r.tanggalPengajuan),
      teksExcelAman(r.tahunAnggaran),
      teksExcelAman(r.status),
      teksExcelAman(r.kegiatanSumber ?? "Belum tercatat (data lama)"),
      r.semesterKegiatanSumber ?? "-",
      angkaExcel(r.totalBiaya),
    ]);
    baris.getCell(1).alignment = { horizontal: "center" };
    baris.getCell(8).numFmt = FORMAT_TANGGAL;
    baris.getCell(9).alignment = { horizontal: "center" };
    baris.getCell(13).numFmt = FORMAT_RUPIAH;
  });

  const total = jumlahAman(data
    .filter((r) => teksExcelAman(r.status) === "Terverifikasi")
    .map((r) => r.totalBiaya));
  const barisTotal = rekap.addRow(["", "", "", "", "", "", "", "", "", "", "",
    "Total Terverifikasi", total]);
  barisTotal.font = { bold: true, color: { argb: "FF06392B" } };
  barisTotal.getCell(12).alignment = { horizontal: "right" };
  barisTotal.getCell(13).numFmt = FORMAT_RUPIAH;

  // Sheet 2: rincian item semua pengajuan di rekap
  const rincian = wb.addWorksheet("Rincian Item");
  rincian.columns = [
    { header: "Kode Pengajuan", width: 17 },
    { header: "Judul Kegiatan", width: 44 },
    { header: "No Item", width: 10 },
    { header: "Kelompok", width: 20 },
    { header: "Uraian", width: 50 },
    { header: "Volume", width: 12 },
    { header: "Satuan", width: 14 },
    { header: "Harga Satuan", width: 19 },
    { header: "Subtotal", width: 19 },
  ];
  gayaHeader(rincian.getRow(1));
  rincian.views = [{ state: "frozen", ySplit: 1 }];
  const jumlahItem = data.reduce((s, r) => s + r.detail.length, 0);
  rincian.autoFilter = { from: "A1", to: `I${jumlahItem + 1}` };

  data.forEach((r) => {
    r.detail.forEach((d, i) => {
      const baris = rincian.addRow([
        teksExcelAman(r.kodeRAB),
        teksExcelAman(r.judulKegiatan),
        i + 1,
        teksExcelAman(d.kelompok),
        teksExcelAman(d.uraian),
        angkaExcel(d.volume),
        teksExcelAman(d.satuan),
        angkaExcel(d.hargaSatuan),
        angkaExcel(d.subtotal),
      ]);
      baris.getCell(3).alignment = { horizontal: "center" };
      baris.getCell(6).numFmt = FORMAT_VOLUME;
      baris.getCell(6).alignment = { horizontal: "center" };
      baris.getCell(8).numFmt = FORMAT_RUPIAH;
      baris.getCell(9).numFmt = FORMAT_RUPIAH;
    });
  });

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

export async function unduhExcelLaporan(data: PengajuanRAB[], namaFile: string) {
  const buffer = await buatBufferExcelLaporan(data);
  const url = URL.createObjectURL(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = namaFile;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}


/**
 * Nama file Excel Rincian Anggaran memuat bidang, semester, jenis
 * anggaran, kegiatan, dan tahun anggaran hasil filter, supaya
 * beberapa unduhan dengan filter berbeda tidak tertukar.
 */
export function namaFileExcelRincianAnggaran(filter: {
  bidang: string; semester: string; jenis: JenisAnggaran;
  kegiatan: string; tahun: string;
}): string {
  const slug = (nilai: string) => nilai.trim()
    .replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "Semua";
  return `Rincian_Anggaran_${slug(filter.bidang)}_` +
    `${slug(filter.semester)}_${slug(filter.jenis)}_` +
    `${slug(filter.kegiatan)}_${slug(filter.tahun)}.xlsx`;
}

export interface OpsiExcelRekapKegiatan {
  /** Jenis filter halaman; "Pengajuan" menamai sheet RAB Pengajuan. */
  jenisAnggaran?: JenisAnggaran;
  /** Label filter aktif, ditulis sebagai catatan di sheet pertama. */
  labelFilter?: string;
  /** Label baris total (mis. "TOTAL SEMUA (HASIL FILTER)"). */
  labelTotal?: string;
}

/**
 * Export Excel Rincian Anggaran mengikuti filter halaman:
 * sheet "Rincian per Kebutuhan" (Anggaran Awal, Tambahan/Alokasi
 * Masuk, Pengalihan Keluar, Anggaran Sekarang, Terpakai, Sisa,
 * Persentase Terpakai tiap kebutuhan beserta total kegiatannya), sheet
 * "Pembukuan" (tambahan/pengalihan asal-tujuan, tanggal, alasan,
 * jumlah +/-, saldo), dan sheet RAB pembentuk terpakai ("RAB
 * Pengajuan" berisi pengajuan non-Draft bila jenis filter
 * Pengajuan, selain itu "RAB Terverifikasi"). Baris kebutuhan,
 * kegiatan, dan pengajuan yang masuk hanya yang lolos filter
 * jenis halaman. Nilai sel tetap angka supaya bisa dihitung di
 * Excel; persentase negatif tetap tampil negatif.
 */
export async function unduhExcelRekapKegiatan(
  kegiatan: KegiatanAlokasiPagu[], pengajuan: PengajuanRAB[],
  rincianPerKegiatan: Map<number, RincianKebutuhanAnggaran[]>,
  namaFile: string, opsi: OpsiExcelRekapKegiatan = {},
) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "MUTI-RAB SMK Muhammadiyah 3 Terpadu Pekanbaru";
  const rekap = wb.addWorksheet("Rincian per Kebutuhan");
  rekap.columns = [
    { header: "No", width: 6 },
    { header: "Bidang / Waka", width: 22 },
    { header: "Kegiatan", width: 38 },
    { header: "Semester", width: 14 },
    { header: "Kebutuhan", width: 38 },
    { header: "Anggaran Awal", width: 20 },
    { header: "Tambahan / Alokasi Masuk", width: 24 },
    { header: "Pengalihan Keluar", width: 20 },
    { header: "Anggaran Sekarang", width: 20 },
    { header: "Terpakai", width: 20 },
    { header: "Sisa", width: 20 },
    { header: "Persentase Terpakai", width: 20 },
    { header: "Status Pagu", width: 16 },
  ];
  gayaHeader(rekap.getRow(1));
  rekap.views = [{ state: "frozen", ySplit: 1 }];
  // AutoFilter sampai baris terakhir sebelum TOTAL SEMUA dan
  // baris catatan metode/filter, supaya total dan catatan tidak
  // ikut tersaring. (Total per kegiatan berada di antara baris
  // kebutuhan, jadi tetap di dalam rentang filter.)
  const barisDataRincian = kegiatan.reduce(
    (s, k) => s + (rincianPerKegiatan.get(k.idKegiatan ?? -1)?.length ?? 0) + 1,
    0);
  rekap.autoFilter = { from: "A1", to: `M${barisDataRincian + 1}` };
  const kolomUang = [6, 7, 8, 9, 10, 11];
  let nomor = 0;
  const semuaKebutuhan: RincianKebutuhanAnggaran[] = [];
  for (const k of kegiatan) {
    const daftar = rincianPerKegiatan.get(k.idKegiatan ?? -1) ?? [];
    semuaKebutuhan.push(...daftar);
    for (const r of daftar) {
      nomor += 1;
      const baris = rekap.addRow([nomor, teksExcelAman(k.bidang ?? "-"),
        teksExcelAman(k.namaKegiatan), teksExcelAman(k.semester),
        teksExcelAman(r.kebutuhan), angkaExcel(r.anggaranAwal),
        angkaExcel(r.tambahanMasuk), angkaExcel(r.pengalihanKeluar),
        angkaExcel(r.anggaranSekarang), angkaExcel(r.terpakai),
        angkaExcel(r.sisa), angkaExcel(r.persenTerpakai / 100),
        teksExcelAman(k.statusPagu ?? "-")]);
      baris.getCell(1).alignment = { horizontal: "center" };
      kolomUang.forEach((c) => { baris.getCell(c).numFmt = FORMAT_RUPIAH; });
      baris.getCell(12).numFmt = "0.0%";
    }
    const total = totalRincianKebutuhan(daftar);
    const barisTotalKegiatan = rekap.addRow(["", teksExcelAman(k.bidang ?? "-"),
      teksExcelAman(k.namaKegiatan), teksExcelAman(k.semester),
      teksExcelAman(`TOTAL ${k.namaKegiatan}`),
      angkaExcel(total.anggaranAwal), angkaExcel(total.tambahanMasuk),
      angkaExcel(total.pengalihanKeluar),
      angkaExcel(total.anggaranSekarang), angkaExcel(total.terpakai),
      angkaExcel(total.sisa), angkaExcel(total.persenTerpakai / 100),
      teksExcelAman(k.statusPagu ?? "-")]);
    barisTotalKegiatan.font = { bold: true, color: { argb: "FF06392B" } };
    kolomUang.forEach((c) => {
      barisTotalKegiatan.getCell(c).numFmt = FORMAT_RUPIAH;
    });
    barisTotalKegiatan.getCell(12).numFmt = "0.0%";
  }
  const totalSemua = totalRincianKebutuhan(semuaKebutuhan);
  const barisTotal = rekap.addRow(["", "", "", "",
    teksExcelAman(opsi.labelTotal ?? "TOTAL SEMUA"),
    angkaExcel(totalSemua.anggaranAwal),
    angkaExcel(totalSemua.tambahanMasuk),
    angkaExcel(totalSemua.pengalihanKeluar),
    angkaExcel(totalSemua.anggaranSekarang),
    angkaExcel(totalSemua.terpakai), angkaExcel(totalSemua.sisa),
    angkaExcel(totalSemua.persenTerpakai / 100), ""]);
  barisTotal.font = { bold: true, color: { argb: "FF06392B" } };
  kolomUang.forEach((c) => { barisTotal.getCell(c).numFmt = FORMAT_RUPIAH; });
  barisTotal.getCell(12).numFmt = "0.0%";
  const catatan = rekap.addRow([
    "Catatan metode: RAB terverifikasi terikat ke kegiatan sumber, " +
    "bukan langsung ke rincian kebutuhan. Terpakai per kebutuhan " +
    "dihitung dari kelompok item RAB yang cocok dengan nama " +
    "kebutuhan; item yang tidak cocok dialokasikan proporsional " +
    "terhadap sisa anggaran kebutuhan. Total terpakai kebutuhan " +
    "sama persis dengan total terpakai kegiatannya. Anggaran " +
    "Sekarang = Anggaran Awal + Tambahan/Alokasi Masuk - " +
    "Pengalihan Keluar.",
  ]);
  catatan.getCell(1).alignment = { wrapText: true, vertical: "top" };
  rekap.mergeCells(catatan.number, 1, catatan.number, 13);
  catatan.height = 45;
  if (opsi.labelFilter) {
    const barisFilter = rekap.addRow([
      teksExcelAman(`Filter aktif: ${opsi.labelFilter}. Baris, ` +
        `kegiatan, dan pengajuan pada file ini hanya yang lolos ` +
        `filter tersebut.`),
    ]);
    barisFilter.getCell(1).alignment = { wrapText: true, vertical: "top" };
    rekap.mergeCells(barisFilter.number, 1, barisFilter.number, 13);
    barisFilter.height = 30;
  }

  const pembukuan = wb.addWorksheet("Pembukuan");
  pembukuan.columns = [
    { header: "Bidang / Waka", width: 22 },
    { header: "Kegiatan", width: 38 },
    { header: "Kebutuhan", width: 38 },
    { header: "Tanggal", width: 20 },
    { header: "Jenis", width: 22 },
    { header: "Keterangan", width: 52 },
    { header: "Alasan", width: 42 },
    { header: "Perubahan", width: 20 },
    { header: "Saldo Sesudah", width: 20 },
  ];
  gayaHeader(pembukuan.getRow(1));
  pembukuan.views = [{ state: "frozen", ySplit: 1 }];
  const jumlahPembukuan = kegiatan.reduce((s, k) => s
    + (rincianPerKegiatan.get(k.idKegiatan ?? -1) ?? [])
      .reduce((t, r) => t + r.pembukuan.length, 0), 0);
  pembukuan.autoFilter = { from: "A1", to: `I${jumlahPembukuan + 1}` };
  for (const k of kegiatan) {
    for (const r of rincianPerKegiatan.get(k.idKegiatan ?? -1) ?? []) {
      for (const p of r.pembukuan) {
        const baris = pembukuan.addRow([teksExcelAman(k.bidang ?? "-"),
          teksExcelAman(k.namaKegiatan), teksExcelAman(r.kebutuhan),
          selTanggalExcel(p.tanggal), teksExcelAman(p.jenis),
          teksExcelAman(p.keterangan), teksExcelAman(p.alasan || "-"),
          angkaExcel(p.perubahan), angkaExcel(p.saldo)]);
        baris.getCell(4).numFmt = FORMAT_TANGGAL;
        baris.getCell(8).numFmt = FORMAT_RUPIAH;
        baris.getCell(9).numFmt = FORMAT_RUPIAH;
      }
    }
  }

  const rincian = wb.addWorksheet(
    opsi.jenisAnggaran === "Pengajuan" ? "RAB Pengajuan" : "RAB Terverifikasi");
  rincian.columns = [
    { header: "Kode Pengajuan", width: 17 },
    { header: "Judul Kegiatan", width: 42 },
    { header: "Pengaju", width: 26 },
    { header: "Bidang / Waka", width: 22 },
    { header: "Kegiatan Sumber Anggaran", width: 32 },
    { header: "Semester", width: 14 },
    { header: "Status", width: 18 },
    { header: "Tanggal", width: 20 },
    { header: "Total Biaya", width: 19 },
  ];
  gayaHeader(rincian.getRow(1));
  rincian.views = [{ state: "frozen", ySplit: 1 }];
  rincian.autoFilter = { from: "A1", to: `I${pengajuan.length + 1}` };
  pengajuan.forEach((r) => {
    const baris = rincian.addRow([teksExcelAman(r.kodeRAB), teksExcelAman(r.judulKegiatan), teksExcelAman(r.pengaju),
      teksExcelAman(r.bidang), teksExcelAman(r.kegiatanSumber ?? "Belum tercatat (data lama)"), r.semesterKegiatanSumber ?? "-",
      teksExcelAman(r.status), selTanggalExcel(r.tanggalPengajuan),
      angkaExcel(r.totalBiaya)]);
    baris.getCell(8).numFmt = FORMAT_TANGGAL;
    baris.getCell(9).numFmt = FORMAT_RUPIAH;
  });
  const buffer = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
  const url = URL.createObjectURL(new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  }));
  const a = document.createElement("a");
  a.href = url; a.download = namaFile; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
