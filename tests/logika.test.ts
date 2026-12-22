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

import {
  filterKegiatanRincian, filterPengajuanRincian, jenisDariParam,
  ringkasKegiatan,
} from "@/lib/rincian-anggaran";
import type { KegiatanAlokasiPagu, PengajuanRAB } from "@/lib/types";

describe("filter Rincian Anggaran", () => {
  const kegiatan: KegiatanAlokasiPagu[] = [
    { idKegiatan: 1, bidang: "Humas", statusPagu: "Disetujui",
      namaKegiatan: "Kegiatan Magang", semester: "Ganjil", urutan: 1,
      anggaranKegiatan: 11000000, totalTerpakaiKegiatan: 750000,
      sisaAnggaranKegiatan: 10250000, rincian: [] },
    { idKegiatan: 2, bidang: "Humas", statusPagu: "Disetujui",
      namaKegiatan: "Publikasi PPDB", semester: "Genap", urutan: 2,
      anggaranKegiatan: 3000000, totalTerpakaiKegiatan: 0,
      sisaAnggaranKegiatan: 3000000, rincian: [] },
    { idKegiatan: 3, bidang: "Kurikulum", statusPagu: "Diajukan",
      namaKegiatan: "Pelatihan", semester: "Ganjil", urutan: 1,
      anggaranKegiatan: 5000000, totalTerpakaiKegiatan: 0,
      sisaAnggaranKegiatan: 5000000, rincian: [] },
  ];
  it("jenis dari kartu dashboard", () => {
    expect(jenisDariParam("masuk")).toBe("Anggaran Masuk");
    expect(jenisDariParam("sisa")).toBe("Sisa / Tidak Terpakai");
    expect(jenisDariParam(null)).toBe("Semua Anggaran");
  });
  it("hanya pagu disetujui dan bidang terkunci Waka", () => {
    const hasil = filterKegiatanRincian(kegiatan,
      { bidang: "Semua Bidang", semester: "Semua Semester", kegiatan: "Semua Kegiatan" },
      "Humas");
    expect(hasil.map((k) => k.idKegiatan)).toEqual([1, 2]);
    const ganjil = filterKegiatanRincian(kegiatan,
      { bidang: "Humas", semester: "Ganjil", kegiatan: "Semua Kegiatan" });
    expect(ringkasKegiatan(ganjil).masuk).toBe(11000000);
    expect(ringkasKegiatan(hasil).persenTerpakai).toBeCloseTo(5.357, 2);
  });
  it("pengajuan mengikuti kegiatan sumber hasil filter", () => {
    const dasar = {
      kodeRAB: "RAB-1", judulKegiatan: "Buka Bersama", unitJurusan: "-",
      kategori: "-", tahunAnggaran: "2026/2027", bidang: "Humas" as const,
      pengaju: "Guru", tanggalPengajuan: "2026-12-21", totalBiaya: 250000,
      catatanWaka: "", detail: [],
    };
    const pengajuan: PengajuanRAB[] = [
      { ...dasar, idRAB: 1, status: "Terverifikasi", idKegiatanSumber: 1 },
      { ...dasar, idRAB: 2, status: "Diajukan", idKegiatanSumber: null },
    ];
    const hasilKegiatan = filterKegiatanRincian(kegiatan,
      { bidang: "Humas", semester: "Genap", kegiatan: "Semua Kegiatan" });
    expect(filterPengajuanRincian(pengajuan, hasilKegiatan,
      { bidang: "Humas", semester: "Genap", kegiatan: "Semua Kegiatan" },
      "Humas")).toHaveLength(0);
    expect(filterPengajuanRincian(pengajuan, hasilKegiatan,
      { bidang: "Humas", semester: "Semua Semester", kegiatan: "Semua Kegiatan" },
      "Humas").map((r) => r.idRAB)).toEqual([2]);
  });
});
