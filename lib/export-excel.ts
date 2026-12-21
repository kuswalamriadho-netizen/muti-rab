// Export Excel laporan RAB: satu file .xlsx dua sheet.
// Sheet "Rekap Pengajuan" satu baris satu pengajuan, sheet "Rincian Item"
// semua item dari pengajuan yang sama. Datanya mengikuti filter halaman
// Laporan yang sedang tampil. Dokumen resmi per pengajuan tetap PDF
// lewat tombol Cetak di /laporan-pengajuan/[id].

import ExcelJS from "exceljs";
import type { KegiatanAlokasiPagu, PengajuanRAB } from "./types";

// [$-421] = locale Indonesia (LCID 0x421): pemisah ribuan titik
// (Rp 11.000.000) apa pun bahasa Excel pengguna. Nilai sel tetap angka,
// jadi total dan hitungan lain di Excel tetap bisa dihitung.
const FORMAT_RUPIAH = '[$-421]"Rp" #,##0';
const FORMAT_VOLUME = "[$-421]#,##0";
const FORMAT_TANGGAL = "dd mmmm yyyy";

export function teksExcelAman(nilai: string): string {
  return /^[=+\-@\t\r]/.test(nilai) ? `'${nilai}` : nilai;
}
export function tanggalExcel(iso: string): Date {
  let tahun = 1970, bulan = 1, tanggal = 1;
  if (/T.*([+-]\d{2}:?\d{2}|Z)$/.test(iso ?? "")) {
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) {
      const bagian = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
      }).formatToParts(d);
      const ambil = (t: string) => Number(bagian.find((b) => b.type === t)?.value);
      tahun = ambil("year"); bulan = ambil("month"); tanggal = ambil("day");
    }
  } else {
    const cocok = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
    if (cocok) { tahun = Number(cocok[1]); bulan = Number(cocok[2]); tanggal = Number(cocok[3]); }
  }
  // Tengah hari UTC: tanggal kalender WIB tidak mundur di zona mana pun.
  return new Date(Date.UTC(tahun, bulan - 1, tanggal, 12));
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
  rekap.autoFilter = { from: "A1", to: "M1" };

  data.forEach((r, i) => {
    const baris = rekap.addRow([
      i + 1,
      teksExcelAman(r.kodeRAB),
      teksExcelAman(r.judulKegiatan),
      teksExcelAman(r.pengaju),
      teksExcelAman(r.bidang),
      teksExcelAman(r.unitJurusan),
      teksExcelAman(r.kategori),
      tanggalExcel(r.tanggalPengajuan),
      teksExcelAman(r.tahunAnggaran),
      teksExcelAman(r.status),
      teksExcelAman(r.kegiatanSumber ?? "Belum tercatat (data lama)"),
      r.semesterKegiatanSumber ?? "-",
      r.totalBiaya,
    ]);
    baris.getCell(1).alignment = { horizontal: "center" };
    baris.getCell(8).numFmt = FORMAT_TANGGAL;
    baris.getCell(9).alignment = { horizontal: "center" };
    baris.getCell(13).numFmt = FORMAT_RUPIAH;
  });

  const total = data.filter((r) => teksExcelAman(r.status) === "Terverifikasi")
    .reduce((s, r) => s + r.totalBiaya, 0);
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
  rincian.autoFilter = { from: "A1", to: "I1" };

  data.forEach((r) => {
    r.detail.forEach((d, i) => {
      const baris = rincian.addRow([
        teksExcelAman(r.kodeRAB),
        teksExcelAman(r.judulKegiatan),
        i + 1,
        teksExcelAman(d.kelompok),
        teksExcelAman(d.uraian),
        d.volume,
        teksExcelAman(d.satuan),
        d.hargaSatuan,
        d.subtotal,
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

/** Export Excel rekap terpakai per bidang/kegiatan (Bendahara). */
export async function unduhExcelRekapKegiatan(
  kegiatan: KegiatanAlokasiPagu[], pengajuan: PengajuanRAB[], namaFile: string,
) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "MUTI-RAB SMK Muhammadiyah 3 Terpadu Pekanbaru";
  const rekap = wb.addWorksheet("Rekap per Kegiatan");
  rekap.columns = [
    { header: "No", width: 6 },
    { header: "Bidang / Waka", width: 22 },
    { header: "Kegiatan", width: 38 },
    { header: "Semester", width: 14 },
    { header: "Anggaran Kegiatan", width: 20 },
    { header: "Sudah Terpakai", width: 20 },
    { header: "Sisa Anggaran", width: 20 },
    { header: "Status Pagu", width: 16 },
  ];
  gayaHeader(rekap.getRow(1));
  rekap.views = [{ state: "frozen", ySplit: 1 }];
  rekap.autoFilter = { from: "A1", to: "H1" };
  kegiatan.forEach((k, i) => {
    const baris = rekap.addRow([i + 1, teksExcelAman(k.bidang ?? "-"), teksExcelAman(k.namaKegiatan),
      teksExcelAman(k.semester), k.anggaranKegiatan, k.totalTerpakaiKegiatan,
      k.sisaAnggaranKegiatan, teksExcelAman(k.statusPagu ?? "-")]);
    baris.getCell(1).alignment = { horizontal: "center" };
    [5, 6, 7].forEach((c) => { baris.getCell(c).numFmt = FORMAT_RUPIAH; });
  });
  const totalBaris = rekap.addRow(["", "", "Total", "",
    kegiatan.reduce((t, k) => t + k.anggaranKegiatan, 0),
    kegiatan.reduce((t, k) => t + k.totalTerpakaiKegiatan, 0),
    kegiatan.reduce((t, k) => t + k.sisaAnggaranKegiatan, 0), ""]);
  totalBaris.font = { bold: true, color: { argb: "FF06392B" } };
  [5, 6, 7].forEach((c) => { totalBaris.getCell(c).numFmt = FORMAT_RUPIAH; });

  const rincian = wb.addWorksheet("RAB Terverifikasi");
  rincian.columns = [
    { header: "Kode Pengajuan", width: 17 },
    { header: "Judul Kegiatan", width: 42 },
    { header: "Pengaju", width: 26 },
    { header: "Bidang / Waka", width: 22 },
    { header: "Kegiatan Sumber Anggaran", width: 32 },
    { header: "Semester", width: 14 },
    { header: "Tanggal", width: 20 },
    { header: "Total Biaya", width: 19 },
  ];
  gayaHeader(rincian.getRow(1));
  rincian.views = [{ state: "frozen", ySplit: 1 }];
  rincian.autoFilter = { from: "A1", to: "H1" };
  pengajuan.forEach((r) => {
    const baris = rincian.addRow([teksExcelAman(r.kodeRAB), teksExcelAman(r.judulKegiatan), teksExcelAman(r.pengaju),
      teksExcelAman(r.bidang), teksExcelAman(r.kegiatanSumber ?? "Belum tercatat (data lama)"), r.semesterKegiatanSumber ?? "-",
      tanggalExcel(r.tanggalPengajuan), r.totalBiaya]);
    baris.getCell(7).numFmt = FORMAT_TANGGAL;
    baris.getCell(8).numFmt = FORMAT_RUPIAH;
  });
  const buffer = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
  const url = URL.createObjectURL(new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  }));
  const a = document.createElement("a");
  a.href = url; a.download = namaFile; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
