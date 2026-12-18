// Export Excel laporan RAB: satu file .xlsx dua sheet.
// Sheet "Rekap Pengajuan" satu baris satu pengajuan, sheet "Rincian Item"
// semua item dari pengajuan yang sama. Datanya mengikuti filter halaman
// Laporan yang sedang tampil. Dokumen resmi per pengajuan tetap PDF
// lewat tombol Cetak di /laporan-pengajuan/[id].

import ExcelJS from "exceljs";
import type { PengajuanRAB } from "./types";

const FORMAT_RUPIAH = '"Rp" #,##0';
const FORMAT_TANGGAL = "dd mmmm yyyy";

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
    { header: "Total Biaya", width: 19 },
  ];
  gayaHeader(rekap.getRow(1));
  rekap.views = [{ state: "frozen", ySplit: 1 }];
  rekap.autoFilter = { from: "A1", to: "K1" };

  data.forEach((r, i) => {
    const baris = rekap.addRow([
      i + 1,
      r.kodeRAB,
      r.judulKegiatan,
      r.pengaju,
      r.bidang,
      r.unitJurusan,
      r.kategori,
      new Date(`${r.tanggalPengajuan}T00:00:00`),
      r.tahunAnggaran,
      r.status,
      r.totalBiaya,
    ]);
    baris.getCell(1).alignment = { horizontal: "center" };
    baris.getCell(8).numFmt = FORMAT_TANGGAL;
    baris.getCell(9).alignment = { horizontal: "center" };
    baris.getCell(11).numFmt = FORMAT_RUPIAH;
  });

  const total = data.reduce((s, r) => s + r.totalBiaya, 0);
  const barisTotal = rekap.addRow(["", "", "", "", "", "", "", "", "", "Total", total]);
  barisTotal.font = { bold: true, color: { argb: "FF06392B" } };
  barisTotal.getCell(10).alignment = { horizontal: "right" };
  barisTotal.getCell(11).numFmt = FORMAT_RUPIAH;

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
        r.kodeRAB,
        r.judulKegiatan,
        i + 1,
        d.kelompok,
        d.uraian,
        d.volume,
        d.satuan,
        d.hargaSatuan,
        d.subtotal,
      ]);
      baris.getCell(3).alignment = { horizontal: "center" };
      baris.getCell(6).numFmt = "#,##0.##";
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
  URL.revokeObjectURL(url);
}
