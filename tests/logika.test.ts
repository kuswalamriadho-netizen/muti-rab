import { describe, expect, it } from "vitest";
import { tahunAnggaranPada } from "@/lib/data";
import { formatRupiah, formatTanggal, formatTanggalAjuan } from "@/lib/format";
import { rupiahBulatValid, volumeBulatValid, hitungSubtotal } from "@/lib/validasi";
import {
  emailDariUsername, iatDariToken, peranDariRoleDb, roleDbDariPeran,
  roleDbValid, sesiPerluDisegarkan, tujuanDariRoleDb,
} from "@/lib/auth-logika";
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
  it("role Admin terpisah dari Bendahara", () => {
    expect(roleDbValid("admin")).toBe(true);
    expect(peranDariRoleDb("admin")).toBe("Admin");
    expect(roleDbDariPeran("Admin")).toBe("admin");
    expect(tujuanDariRoleDb("admin")).toBe("/admin");
    expect(tujuanDariRoleDb("bendahara")).toBe("/bendahara");
  });
  it("token sebelum penanda sesi perlu disegarkan", () => {
    const penanda = "2026-12-22T16:41:00.500Z";
    expect(sesiPerluDisegarkan(1797957659, penanda)).toBe(true);
    expect(sesiPerluDisegarkan(1797957660, penanda)).toBe(false);
    expect(sesiPerluDisegarkan(null, penanda)).toBe(false);
    expect(sesiPerluDisegarkan(1797957659, null)).toBe(false);
    const token = `x.${Buffer.from(JSON.stringify({ iat: 1797957660 }))
      .toString("base64url")}.y`;
    expect(iatDariToken(token)).toBe(1797957660);
    expect(iatDariToken("bukan-token")).toBeNull();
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

import {
  rincianKebutuhanKegiatan, totalRincianKebutuhan,
} from "@/lib/rincian-anggaran";
import type { PembukuanKegiatan } from "@/lib/types";

describe("rincian anggaran per kebutuhan", () => {
  const magang: KegiatanAlokasiPagu = {
    idKegiatan: 1, bidang: "Humas", statusPagu: "Disetujui",
    namaKegiatan: "Kegiatan Magang", semester: "Ganjil", urutan: 1,
    anggaranAwalKegiatan: 12000000, anggaranKegiatan: 11000000,
    totalTerpakaiKegiatan: 950000, sisaAnggaranKegiatan: 10050000,
    rincian: [
      { kebutuhan: "Transportasi", jumlahAnggaran: 1000000 },
      { kebutuhan: "Konsumsi", jumlahAnggaran: 1000000 },
      { kebutuhan: "ATK", jumlahAnggaran: 5000000 },
      { kebutuhan: "Dokumentasi", jumlahAnggaran: 5000000 },
    ],
  };
  const pembukuan: PembukuanKegiatan[] = [
    { idPembukuan: "pengalihan-keluar-1", jenis: "Pengalihan Keluar",
      keterangan: "Pengalihan ke Buka Bersama", alasan: "Kelebihan",
      tanggal: "2026-12-21T10:00:00+00:00", jumlah: -1000000 },
    { idPembukuan: "tambahan-1", jenis: "Tambahan Disetujui",
      keterangan: "Tambahan anggaran disetujui Kepala Sekolah",
      alasan: "Transportasi naik", tanggal: "2026-12-21T12:00:00+00:00",
      jumlah: 500000,
      rincianPembukuan: [{ kebutuhan: "Transportasi", sebelum: 1000000,
        perubahan: 500000, sesudah: 1500000 }] },
    { idPembukuan: "pengalihan-keluar-2", jenis: "Pengalihan Keluar",
      keterangan: "Pengalihan Transportasi ke Spanduk Buka Bersama",
      alasan: "Spanduk kurang", tanggal: "2026-12-21T14:00:00+00:00",
      jumlah: -500000,
      rincianPembukuan: [{ kebutuhan: "Transportasi", sebelum: 1500000,
        perubahan: -500000, sesudah: 1000000 }] },
  ];
  const rab = (idRAB: number, totalBiaya: number,
    detail: PengajuanRAB["detail"]): PengajuanRAB => ({
    idRAB, kodeRAB: `RAB-${idRAB}`, judulKegiatan: "Tes",
    unitJurusan: "-", kategori: "-", tahunAnggaran: "2026/2027",
    bidang: "Humas", pengaju: "Guru", tanggalPengajuan: "2026-12-21",
    status: "Terverifikasi", totalBiaya, catatanWaka: "",
    idKegiatanSumber: 1, detail,
  });
  const item = (kelompok: string, subtotal: number) => ({
    idDetail: 1, kelompok, uraian: kelompok, volume: 1,
    satuan: "Paket", hargaSatuan: subtotal, subtotal,
  });

  it("kolom alokasi dan pembukuan Transportasi sesuai rumus", () => {
    const hasil = rincianKebutuhanKegiatan(magang, pembukuan, [
      rab(1, 750000, [item("Transportasi", 100000),
        item("Konsumsi", 250000), item("Bahan", 400000)]),
      rab(2, 200000, [item("Transportasi", 200000)]),
    ]);
    const transportasi = hasil.find((r) => r.kebutuhan === "Transportasi")!;
    expect(transportasi.anggaranAwal).toBe(1000000);
    expect(transportasi.tambahanMasuk).toBe(500000);
    expect(transportasi.pengalihanKeluar).toBe(500000);
    expect(transportasi.anggaranSekarang).toBe(1000000);
    expect(transportasi.pembukuan.map((p) => p.saldo))
      .toEqual([1500000, 1000000]);
    expect(transportasi.pembukuan[1].keterangan)
      .toContain("ke Spanduk Buka Bersama");
    // Kelompok cocok dibebankan langsung: Transportasi 300rb,
    // Konsumsi 250rb; Bahan 400rb tidak cocok, proporsional.
    expect(transportasi.terpakai).toBeGreaterThan(300000);
    const total = totalRincianKebutuhan(hasil);
    expect(total.anggaranSekarang).toBe(magang.anggaranKegiatan);
    expect(total.terpakai).toBe(magang.totalTerpakaiKegiatan);
    expect(total.sisa).toBe(magang.sisaAnggaranKegiatan);
    expect(total.anggaranAwal + total.tambahanMasuk
      - total.pengalihanKeluar).toBe(total.anggaranSekarang);
    // Pengalihan lama tanpa rincian tampil sebagai penyesuaian.
    const penyesuaian = hasil.find(
      (r) => r.kebutuhan.includes("Penyesuaian"))!;
    expect(penyesuaian.pengalihanKeluar).toBe(1000000);
    expect(penyesuaian.anggaranSekarang).toBe(-1000000);
    expect(penyesuaian.terpakai).toBe(0);
  });

  it("terpakai kelompok cocok dibatasi anggaran kebutuhan", () => {
    const buka: KegiatanAlokasiPagu = {
      idKegiatan: 2, bidang: "Humas", statusPagu: "Disetujui",
      namaKegiatan: "Buka Bersama", semester: "Ganjil", urutan: 2,
      anggaranKegiatan: 5000000, totalTerpakaiKegiatan: 550000,
      sisaAnggaranKegiatan: 4450000,
      rincian: [
        { kebutuhan: "Konsumsi", jumlahAnggaran: 1000000 },
        { kebutuhan: "Spanduk", jumlahAnggaran: 1000000 },
        { kebutuhan: "Pemateri", jumlahAnggaran: 2000000 },
      ],
    };
    const hasil = rincianKebutuhanKegiatan(buka, [
      { idPembukuan: "pengalihan-masuk-2", jenis: "Pengalihan Masuk",
        keterangan: "Pengalihan Spanduk dari Transportasi Kegiatan Magang",
        alasan: "Spanduk kurang", tanggal: "2026-12-21T14:00:00+00:00",
        jumlah: 500000,
        rincianPembukuan: [{ kebutuhan: "Spanduk", sebelum: 500000,
          perubahan: 500000, sesudah: 1000000 }] },
      { idPembukuan: "pengalihan-masuk-1", jenis: "Pengalihan Masuk",
        keterangan: "Pengalihan dari Kegiatan Magang", alasan: "Kelebihan",
        tanggal: "2026-12-21T10:00:00+00:00", jumlah: 1000000 },
    ], [{ ...rab(3, 550000, [item("Konsumsi", 550000)]),
      idKegiatanSumber: 2 }]);
    const spanduk = hasil.find((r) => r.kebutuhan === "Spanduk")!;
    expect(spanduk.anggaranAwal).toBe(500000);
    expect(spanduk.tambahanMasuk).toBe(500000);
    expect(spanduk.anggaranSekarang).toBe(1000000);
    const konsumsi = hasil.find((r) => r.kebutuhan === "Konsumsi")!;
    expect(konsumsi.terpakai).toBe(550000);
    expect(konsumsi.sisa).toBe(450000);
    const total = totalRincianKebutuhan(hasil);
    expect(total.anggaranSekarang).toBe(5000000);
    expect(total.terpakai).toBe(550000);
    expect(total.sisa).toBe(4450000);
    for (const r of hasil)
      expect(r.anggaranAwal + r.tambahanMasuk - r.pengalihanKeluar)
        .toBe(r.anggaranSekarang);
  });

  it("kebutuhan habis dialihkan tetap tampil anggaran sekarang nol", () => {
    const kegiatan: KegiatanAlokasiPagu = {
      idKegiatan: 3, bidang: "Humas", statusPagu: "Disetujui",
      namaKegiatan: "Publikasi PPDB", semester: "Genap", urutan: 3,
      anggaranKegiatan: 3000000, totalTerpakaiKegiatan: 0,
      sisaAnggaranKegiatan: 3000000,
      rincian: [{ kebutuhan: "Iklan Media Sosial", jumlahAnggaran: 3000000 }],
    };
    const hasil = rincianKebutuhanKegiatan(kegiatan, [
      { idPembukuan: "pengalihan-keluar-3", jenis: "Pengalihan Keluar",
        keterangan: "Pengalihan Cetak Spanduk ke Iklan Media Sosial",
        alasan: "Pindah media", tanggal: "2026-12-22T10:00:00+00:00",
        jumlah: -1000000,
        rincianPembukuan: [{ kebutuhan: "Cetak Spanduk", sebelum: 1000000,
          perubahan: -1000000, sesudah: 0 }] },
    ], []);
    const spanduk = hasil.find((r) => r.kebutuhan === "Cetak Spanduk")!;
    expect(spanduk.anggaranAwal).toBe(1000000);
    expect(spanduk.pengalihanKeluar).toBe(1000000);
    expect(spanduk.anggaranSekarang).toBe(0);
    expect(totalRincianKebutuhan(hasil).anggaranSekarang).toBe(3000000);
  });
});
