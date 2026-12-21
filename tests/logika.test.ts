import { describe, expect, it } from "vitest";
import { tahunAnggaranPada } from "@/lib/data";
import { formatRupiah, formatTanggal, formatTanggalAjuan } from "@/lib/format";
import { rupiahBulatValid, volumeBulatValid, hitungSubtotal } from "@/lib/validasi";
import { emailDariUsername } from "@/lib/auth-logika";
import { tanggalExcel, teksExcelAman } from "@/lib/export-excel";
import { dedupeNotifikasi } from "@/lib/data-notifikasi";
import type { NotifikasiUmum } from "@/lib/types";

describe("tahun anggaran Juli-Juni", () => {
  it("Desember memakai tahun berjalan", () => {
    expect(tahunAnggaranPada(new Date(2026, 11, 21))).toBe("2026/2027");
  });
  it("Januari memakai tahun ajaran sebelumnya", () => {
    expect(tahunAnggaranPada(new Date(2027, 0, 15))).toBe("2026/2027");
  });
  it("Juli memulai tahun ajaran baru", () => {
    expect(tahunAnggaranPada(new Date(2027, 6, 1))).toBe("2027/2028");
  });
});
describe("format dan validasi", () => {
  it("rupiah bulat bertitik", () => {
    expect(formatRupiah(1500000)).toBe("Rp 1.500.000");
    expect(formatRupiah(Number.NaN)).toBe("Rp 0");
  });
  it("tanggal timestamp UTC ditampilkan WIB", () => {
    expect(formatTanggal("2026-12-21T18:30:00+00:00")).toBe("22 Desember 2026");
    expect(formatTanggalAjuan("2026-12-21T18:30:00+00:00"))
      .toBe("22/12/2026 01:30 WIB");
  });
  it("uang dan volume wajib bilangan bulat positif", () => {
    expect(rupiahBulatValid(1000)).toBe(true);
    expect(rupiahBulatValid(1000.5)).toBe(false);
    expect(volumeBulatValid(0)).toBe(false);
    expect(hitungSubtotal(2, 500)).toBe(1000);
  });
});
describe("username dan Excel", () => {
  it("pemetaan username email internal", () => {
    expect(emailDariUsername("Waka.Humas")).toBe("waka.humas@muti-rab.local");
  });
  it("tanggal Excel memakai tanggal WIB tengah hari UTC", () => {
    expect(tanggalExcel("2026-12-21T18:30:00+00:00").toISOString())
      .toBe("2026-12-22T12:00:00.000Z");
  });
  it("teks formula dinetralkan", () => {
    expect(teksExcelAman("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(teksExcelAman("Kegiatan Magang")).toBe("Kegiatan Magang");
  });
});
describe("dedupe notifikasi Bendahara", () => {
  const dasar: NotifikasiUmum = {
    idNotifikasi: 1, sumber: "umum", penerimaRole: "Bendahara",
    penerimaBidang: null, idPenerima: null,
    jenis: "pengalihan_anggaran", judul: "Pengalihan Anggaran Kegiatan",
    pesan: "Transportasi ke Spanduk Rp 500.000", bidang: "Humas",
    idRab: null, idPagu: null, idTambahan: null,
    dibacaPada: null, tanggal: "2026-12-21T14:16:00+00:00",
  };
  it("salinan umum dan baris Bendahara persis sama menjadi satu", () => {
    const hasil = dedupeNotifikasi([
      dasar,
      { ...dasar, idNotifikasi: 2, sumber: "bendahara", idPagu: 9 },
    ]);
    expect(hasil).toHaveLength(1);
    expect(hasil[0].sumber).toBe("bendahara");
    expect(hasil[0].idPagu).toBe(9);
  });
  it("isi sama tetapi waktu berbeda tetap tampil semua", () => {
    expect(dedupeNotifikasi([
      dasar,
      { ...dasar, idNotifikasi: 3, sumber: "bendahara",
        tanggal: "2026-12-21T15:16:00+00:00" },
    ])).toHaveLength(2);
  });
});
