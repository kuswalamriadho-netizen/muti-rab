import { describe, expect, it } from "vitest";
import { tahunAnggaranPada } from "@/lib/data";
import { formatRupiah, formatTanggal, formatTanggalAjuan } from "@/lib/format";
import { rupiahBulatValid, volumeBulatValid, hitungSubtotal } from "@/lib/validasi";
import { emailDariUsername } from "@/lib/auth-logika";
import { tanggalExcel, teksExcelAman } from "@/lib/export-excel";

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
