import { describe, expect, it } from "vitest";
import { tahunAnggaranPada } from "@/lib/data";
import { formatRupiah, formatTanggal, formatTanggalAjuan } from "@/lib/format";
import {
  rupiahBulatValid, volumeBulatValid, hitungSubtotal,
  BATAS_TOTAL_RUPIAH, bilanganBulatPositifDariKetik,
  normalisasiNamaKunci, sandiPenggunaValid, totalRupiahValid,
  usernamePenggunaValid,
} from "@/lib/validasi";
import {
  BATAS_GANGGUAN_GUARD_MS, BATAS_KELUAR_MS,
  emailDariUsername, hasilSetelahSandiBerhasil, iatDariToken,
  identitasDariToken, penghapusanSesiBoleh, penulisanSesiBoleh,
  peranDariRoleDb, perluTampilGangguanGuard, roleDbDariPeran,
  roleDbValid, sesiPerluDisegarkan, sesiSama,
  sesiTersimpanPerluDihapus, siaranKeluarBerlaku,
  siaranKeluarUntukSesiIni, siaranSesiBaruDiterapkan,
  tindakanGuard, tokenPerluDisegarkan, tujuanDariRoleDb,
} from "@/lib/auth-logika";
import {
  namaFileExcelRincianAnggaran, tanggalExcel, teksExcelAman,
} from "@/lib/export-excel";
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
describe("siaran keluar antar-tab", () => {
  it("tab lama tidak membunuh login baru", () => {
    expect(siaranKeluarBerlaku(1000, 2000)).toBe(false);
    expect(siaranKeluarBerlaku(2000, 2000)).toBe(true);
    expect(siaranKeluarBerlaku(undefined, 2000)).toBe(false);
    expect(siaranKeluarBerlaku(1000, undefined)).toBe(true);
  });
});
describe("ganti akun tidak membunuh sesi baru", () => {
  const token = (sub: string, sessionId: string, iat: number) =>
    `x.${Buffer.from(JSON.stringify({
      sub, session_id: sessionId, iat, exp: iat + 3600,
    })).toString("base64url")}.y`;
  const lama = identitasDariToken(token("user-lama", "sesi-lama", 1000));
  const baru = identitasDariToken(token("user-baru", "sesi-baru", 2000));
  const lamaDisegarkan =
    identitasDariToken(token("user-lama", "sesi-lama", 3000));

  it("identitas sesi terbaca dari klaim token", () => {
    expect(lama).toEqual({
      userId: "user-lama", sessionId: "sesi-lama",
      iat: 1000, expiresAt: 4600,
    });
    expect(identitasDariToken("bukan-token").userId).toBeNull();
    expect(sesiSama(lama, lamaDisegarkan)).toBe(true);
    expect(sesiSama(lama, baru)).toBe(false);
  });

  it("siaran keluar akun lama tidak berlaku untuk akun baru", () => {
    // Token lama yang baru disegarkan kedaluwarsa lebih lambat
    // daripada login baru; perbandingan expires_at saja akan
    // salah membunuh login baru, identitas tidak.
    expect(siaranKeluarBerlaku(6600, 5600)).toBe(true);
    expect(siaranKeluarUntukSesiIni(lamaDisegarkan, baru)).toBe(false);
    expect(siaranKeluarUntukSesiIni(lama, lamaDisegarkan)).toBe(true);
    expect(siaranKeluarUntukSesiIni(lama, null)).toBe(true);
  });

  it("siaran sesi baru ganti akun diterapkan, siaran lama tidak", () => {
    expect(siaranSesiBaruDiterapkan(baru, lama)).toBe(true);
    expect(siaranSesiBaruDiterapkan(lama, baru)).toBe(false);
    expect(siaranSesiBaruDiterapkan(baru, baru)).toBe(false);
    expect(siaranSesiBaruDiterapkan(baru, null)).toBe(true);
    const detikSama =
      identitasDariToken(token("user-lain", "sesi-lain", 2000));
    expect(siaranSesiBaruDiterapkan(detikSama, baru)).toBe(true);
  });

  it("penulisan refresh akun lama tidak menimpa login baru", () => {
    expect(penulisanSesiBoleh(lama, baru)).toBe(false);
    expect(penulisanSesiBoleh(baru, lama)).toBe(true);
    expect(penulisanSesiBoleh(lamaDisegarkan, lama)).toBe(true);
    expect(penulisanSesiBoleh(baru, null)).toBe(true);
  });

  it("penghapusan sesi berlaku hanya bila disengaja/kedaluwarsa", () => {
    expect(penghapusanSesiBoleh(false, baru, 2500)).toBe(false);
    expect(penghapusanSesiBoleh(true, baru, 2500)).toBe(true);
    expect(penghapusanSesiBoleh(false, baru, 5600)).toBe(true);
    expect(penghapusanSesiBoleh(false, null, 2500)).toBe(true);
  });
});

describe("keluar disengaja tidak memunculkan 401", () => {
  it("hasil pemeriksaan selama klik Keluar diabaikan", () => {
    // SIGNED_OUT saat sign-out membuat pemeriksaan berikutnya
    // "tidak-sah"; itu bukan sesi dicabut, pengguna memang keluar.
    expect(tindakanGuard("tidak-sah", true)).toBe("abaikan");
    expect(tindakanGuard("gangguan", true)).toBe("abaikan");
    expect(tindakanGuard("sah", true)).toBe("abaikan");
  });

  it("sesi tidak sah tanpa klik Keluar tetap 401", () => {
    expect(tindakanGuard("tidak-sah", false)).toBe("401");
    expect(tindakanGuard("gangguan", false)).toBe("coba-lagi");
    expect(tindakanGuard("sah", false)).toBe("lanjut");
  });
});
describe("format dan validasi", () => {
  it("rupiah bulat bertitik", () => {
    expect(formatRupiah(1500000)).toBe("Rp 1.500.000");
    expect(formatRupiah(Number.NaN)).toBe("-");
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
  it("token disegarkan terkoordinasi menjelang kedaluwarsa", () => {
    expect(tokenPerluDisegarkan(1000, 800)).toBe(false);
    expect(tokenPerluDisegarkan(1000, 910)).toBe(true);
    expect(tokenPerluDisegarkan(1000, 1001)).toBe(true);
    expect(tokenPerluDisegarkan(null, 800)).toBe(true);
  });
  it("tanggal Excel memakai tanggal WIB tengah hari UTC", () => {
    expect(tanggalExcel("2026-12-21T18:30:00+00:00")?.toISOString())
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
  opsiKegiatanRincian, rekonsiliasiRincianAnggaran,
  rincianKebutuhanKegiatan, ringkasRincianKebutuhan,
  saringJenisAnggaran, totalRincianKebutuhan,
  type RincianKebutuhanAnggaran,
} from "@/lib/rincian-anggaran";
import type { PaguAnggaran } from "@/lib/types";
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

describe("filter jenis anggaran menyaring baris dan kegiatan", () => {
  const buatKegiatan = (
    idKegiatan: number, namaKegiatan: string,
    semester: "Ganjil" | "Genap", anggaranKegiatan: number,
    totalTerpakaiKegiatan: number,
    bidang: KegiatanAlokasiPagu["bidang"] = "Humas",
  ): KegiatanAlokasiPagu => ({
    idKegiatan, bidang, statusPagu: "Disetujui", namaKegiatan,
    semester, urutan: idKegiatan, tahunAnggaran: "2026/2027",
    anggaranKegiatan, totalTerpakaiKegiatan,
    sisaAnggaranKegiatan: anggaranKegiatan - totalTerpakaiKegiatan,
    rincian: [],
  });
  const baris = (
    kebutuhan: string, anggaranAwal: number, tambahanMasuk: number,
    pengalihanKeluar: number, anggaranSekarang: number,
    terpakai: number,
  ): RincianKebutuhanAnggaran => ({
    kebutuhan, anggaranAwal, tambahanMasuk, pengalihanKeluar,
    anggaranSekarang, terpakai, sisa: anggaranSekarang - terpakai,
    persenTerpakai: anggaranSekarang !== 0
      ? (terpakai / anggaranSekarang) * 100 : 0,
    pembukuan: [],
  });
  const magang = buatKegiatan(1, "Kegiatan Magang", "Ganjil", 11000000, 550000);
  const ppdb = buatKegiatan(2, "Publikasi PPDB", "Genap", 3000000, 0);
  const kosong = buatKegiatan(4, "Kegiatan Kosong", "Ganjil", 0, 0);
  const buka = buatKegiatan(5, "Buka Bersama", "Ganjil", 2000000, 2200000);
  const semuaKegiatan = [magang, ppdb, kosong, buka];
  const rincian = new Map<number, RincianKebutuhanAnggaran[]>([
    [1, [
      baris("Transportasi", 1000000, 500000, 500000, 1000000, 300000),
      baris("Konsumsi", 1000000, 0, 0, 1000000, 250000),
      baris("ATK", 10000000, 0, 0, 10000000, 0),
      baris("Penyesuaian pengalihan lama tanpa rincian",
        0, 0, 1000000, -1000000, 0),
      baris("Belum dirincikan", 0, 0, 0, 0, 0),
    ]],
    [2, [
      baris("Iklan Media Sosial", 3000000, 0, 0, 3000000, 0),
      baris("Cetak Spanduk", 1000000, 0, 1000000, 0, 0),
    ]],
    [4, [baris("Belum dirincikan", 0, 0, 0, 0, 0)]],
    [5, [
      baris("Pemateri", 1000000, 0, 0, 1000000, 1200000),
      baris("Konsumsi", 1000000, 0, 0, 1000000, 1000000),
    ]],
  ]);
  const namaBaris = (hasil: ReturnType<typeof saringJenisAnggaran>,
    id: number) => (hasil.rincianPerKegiatan.get(id) ?? [])
    .map((r) => r.kebutuhan);
  const pengajuan = (
    idRAB: number, status: PengajuanRAB["status"],
    idKegiatanSumber: number | null,
  ): PengajuanRAB => ({
    idRAB, kodeRAB: `RAB-${idRAB}`, judulKegiatan: "Tes",
    unitJurusan: "-", kategori: "-", tahunAnggaran: "2026/2027",
    bidang: "Humas", pengaju: "Guru", tanggalPengajuan: "2026-12-21",
    status, totalBiaya: 100000, catatanWaka: "", idKegiatanSumber,
    detail: [],
  });

  it("Semua Anggaran tidak menyaring apa pun", () => {
    const hasil = saringJenisAnggaran(
      semuaKegiatan, rincian, [], "Semua Anggaran");
    expect(hasil.kegiatan.map((k) => k.idKegiatan)).toEqual([1, 2, 4, 5]);
    expect(namaBaris(hasil, 1)).toHaveLength(5);
  });

  it("Anggaran Masuk membuang baris nol tetapi menjaga penyesuaian negatif", () => {
    const hasil = saringJenisAnggaran(
      semuaKegiatan, rincian, [], "Anggaran Masuk");
    // Kegiatan serba nol hilang; baris habis dialihkan (awal dan
    // keluar bukan nol) dan penyesuaian negatif tetap tampil
    // supaya total masuk sama dengan pagu.
    expect(hasil.kegiatan.map((k) => k.idKegiatan)).toEqual([1, 2, 5]);
    expect(namaBaris(hasil, 1)).toEqual([
      "Transportasi", "Konsumsi", "ATK",
      "Penyesuaian pengalihan lama tanpa rincian",
    ]);
    expect(namaBaris(hasil, 2))
      .toEqual(["Iklan Media Sosial", "Cetak Spanduk"]);
    const kartu = ringkasRincianKebutuhan(
      hasil.kegiatan.flatMap(
        (k) => hasil.rincianPerKegiatan.get(k.idKegiatan!) ?? []));
    expect(kartu.masuk).toBe(16000000);
  });

  it("Terpakai hanya baris dan kegiatan yang terpakai bukan nol", () => {
    const hasil = saringJenisAnggaran(
      semuaKegiatan, rincian, [], "Terpakai");
    expect(hasil.kegiatan.map((k) => k.idKegiatan)).toEqual([1, 5]);
    expect(namaBaris(hasil, 1)).toEqual(["Transportasi", "Konsumsi"]);
    const kartu = ringkasRincianKebutuhan(
      hasil.rincianPerKegiatan.get(1) ?? []);
    expect(kartu).toMatchObject({
      masuk: 2000000, terpakai: 550000, sisa: 1450000,
    });
  });

  it("Sisa hanya baris sisa bukan nol, sisa negatif tidak ditutupi", () => {
    const hasil = saringJenisAnggaran(
      semuaKegiatan, rincian, [], "Sisa / Tidak Terpakai");
    expect(hasil.kegiatan.map((k) => k.idKegiatan)).toEqual([1, 2, 5]);
    expect(namaBaris(hasil, 2)).toEqual(["Iklan Media Sosial"]);
    // Pemateri sisa -Rp200.000 tampil; Konsumsi sisa nol hilang.
    expect(namaBaris(hasil, 5)).toEqual(["Pemateri"]);
    const kartu = ringkasRincianKebutuhan(
      hasil.rincianPerKegiatan.get(5) ?? []);
    expect(kartu.sisa).toBe(-200000);
    expect(kartu.persenTerpakai).toBe(120);
    expect(kartu.persenSisa).toBe(-20);
  });

  it("Pengajuan hanya kegiatan ber pengajuan non-Draft hasil filter", () => {
    const hasil = saringJenisAnggaran(semuaKegiatan, rincian, [
      pengajuan(1, "Draft", 1), // Draft saja: Magang tidak lolos
      pengajuan(2, "Diajukan", 2),
      pengajuan(3, "Terverifikasi", 5),
      pengajuan(4, "Diajukan", null), // tanpa sumber: tidak menempel
      pengajuan(5, "Ditolak", 4), // non-Draft tetap dihitung
    ], "Pengajuan");
    expect(hasil.kegiatan.map((k) => k.idKegiatan)).toEqual([2, 4, 5]);
    // Semua baris kebutuhan kegiatan yang lolos tampil.
    expect(namaBaris(hasil, 2))
      .toEqual(["Iklan Media Sosial", "Cetak Spanduk"]);
    const revisi = saringJenisAnggaran(semuaKegiatan, rincian,
      [pengajuan(6, "Revisi", 1), pengajuan(7, "Ditarik Pengaju", 2)],
      "Pengajuan");
    expect(revisi.kegiatan.map((k) => k.idKegiatan)).toEqual([1, 2]);
  });

  it("opsi kegiatan mengikuti bidang, semester, dan tahun", () => {
    const kurikulum = buatKegiatan(
      3, "Pelatihan", "Ganjil", 5000000, 0, "Kurikulum");
    const daftar = [...semuaKegiatan, kurikulum];
    expect(opsiKegiatanRincian(daftar,
      { bidang: "Humas", semester: "Genap", tahun: "2026/2027" })
      .map((k) => k.idKegiatan)).toEqual([2]);
    expect(opsiKegiatanRincian(daftar,
      { bidang: "Semua Bidang", semester: "Semua Semester", tahun: "2025/2026" }))
      .toEqual([]);
    expect(opsiKegiatanRincian(daftar,
      { bidang: "Semua Bidang", semester: "Semua Semester", tahun: "2026/2027" },
      "Kurikulum").map((k) => k.idKegiatan)).toEqual([3]);
  });

  it("persen negatif tidak ditutupi menjadi nol", () => {
    const ringkas = ringkasKegiatan([
      buatKegiatan(9, "Minus", "Ganjil", 1000000, 1200000)]);
    expect(ringkas.persenTerpakai).toBe(120);
    expect(ringkas.persenSisa).toBe(-20);
    const total = totalRincianKebutuhan([
      baris("Penyesuaian pengalihan lama tanpa rincian",
        0, 0, 1000000, -1000000, 500000)]);
    expect(total.persenTerpakai).toBe(-50);
  });

  it("rekonsiliasi klop kosong, selisih pagu/rincian jadi error", () => {
    const pagu: PaguAnggaran[] = [{
      idPagu: 1, tahunAnggaran: "2026/2027", bidang: "Humas",
      jumlahPagu: 14000000, totalTerpakai: 550000,
      sisaPagu: 13450000, statusPagu: "Disetujui",
    }];
    const kegiatan = [magang, ppdb];
    expect(rekonsiliasiRincianAnggaran(pagu, kegiatan, rincian))
      .toEqual([]);
    const paguSelisih = [{ ...pagu[0], jumlahPagu: 15000000,
      sisaPagu: 14450000 }];
    expect(rekonsiliasiRincianAnggaran(paguSelisih, kegiatan, rincian)
      .join(" ")).toContain("Selisih pagu bidang Humas");
    const rincianSelisih = new Map(rincian);
    rincianSelisih.set(1, (rincian.get(1) ?? []).map((r) =>
      r.kebutuhan === "ATK"
        ? baris("ATK", 9000000, 0, 0, 9000000, 0) : r));
    expect(rekonsiliasiRincianAnggaran(pagu, kegiatan, rincianSelisih)
      .join(" ")).toContain("Selisih rincian kegiatan Kegiatan Magang");
    const penyesuaianAneh = new Map(rincian);
    penyesuaianAneh.set(1, (rincian.get(1) ?? []).map((r) =>
      r.kebutuhan.startsWith("Penyesuaian")
        ? baris(r.kebutuhan, -500000, 0, 500000, -1000000, 0) : r));
    expect(rekonsiliasiRincianAnggaran(pagu, kegiatan, penyesuaianAneh)
      .join(" ")).toContain("tidak dijelaskan pembukuan");
  });

  it("nama file Excel memuat semester, jenis, dan kegiatan", () => {
    expect(namaFileExcelRincianAnggaran({
      bidang: "Sarana Prasarana", semester: "Semua Semester",
      jenis: "Sisa / Tidak Terpakai", kegiatan: "Kegiatan Magang",
      tahun: "2026/2027",
    })).toBe("Rincian_Anggaran_Sarana_Prasarana_Semua_Semester_" +
      "Sisa_Tidak_Terpakai_Kegiatan_Magang_2026_2027.xlsx");
  });
});

describe("validasi form kelompok C", () => {
  it("username samakan server: 2-60, awal/akhir alfanumerik", () => {
    expect(usernamePenggunaValid("rina.guru")).toBe(true);
    expect(usernamePenggunaValid("ab")).toBe(true);
    expect(usernamePenggunaValid("a")).toBe(false);
    expect(usernamePenggunaValid(".rina")).toBe(false);
    expect(usernamePenggunaValid("rina.")).toBe(false);
    expect(usernamePenggunaValid("rina guru")).toBe(false);
    expect(usernamePenggunaValid("a".repeat(61))).toBe(false);
  });
  it("kata sandi 8-72 dengan kecil, besar, angka", () => {
    expect(sandiPenggunaValid("Rahasia1")).toBe(true);
    expect(sandiPenggunaValid("Rahasia")).toBe(false);
    expect(sandiPenggunaValid("rahasia1")).toBe(false);
    expect(sandiPenggunaValid("RAHASIA1")).toBe(false);
    expect(sandiPenggunaValid("Ra1" + "a".repeat(70))).toBe(false);
    expect(sandiPenggunaValid("Ra1" + "a".repeat(69))).toBe(true);
  });
  it("ketikan volume/harga ketat, kosong tetap kosong", () => {
    expect(bilanganBulatPositifDariKetik("")).toBe(0);
    expect(bilanganBulatPositifDariKetik("1500")).toBe(1500);
    expect(bilanganBulatPositifDariKetik("1.5")).toBeNull();
    expect(bilanganBulatPositifDariKetik("1e3")).toBeNull();
    expect(bilanganBulatPositifDariKetik("-5")).toBeNull();
    expect(bilanganBulatPositifDariKetik(" 5")).toBeNull();
    expect(bilanganBulatPositifDariKetik("99999999999999999999")).toBeNull();
  });
  it("total rupiah safe integer berbatas", () => {
    expect(totalRupiahValid(20_500_000)).toBe(true);
    expect(totalRupiahValid(0)).toBe(false);
    expect(totalRupiahValid(1.5)).toBe(false);
    expect(totalRupiahValid(BATAS_TOTAL_RUPIAH)).toBe(true);
    expect(totalRupiahValid(BATAS_TOTAL_RUPIAH + 1)).toBe(false);
  });
  it("duplikat nama dinormalisasi spasi dan huruf", () => {
    expect(normalisasiNamaKunci("  Kegiatan   Magang "))
      .toBe(normalisasiNamaKunci("kegiatan magang"));
    expect(normalisasiNamaKunci("Uang\tTransportasi"))
      .toBe("uang transportasi");
  });
});

import { formatTanggalSingkat } from "@/lib/format";
import { angkaExcel } from "@/lib/export-excel";
import { sidikIsiLaporan } from "@/lib/data-laporan";

describe("kelompok A: format, tanggal, Excel, sidik", () => {
  it("rupiah negatif tampil, NaN/Infinity bukan Rp 0", () => {
    expect(formatRupiah(-1500000)).toBe("-Rp 1.500.000");
    expect(formatRupiah(0)).toBe("Rp 0");
    expect(formatRupiah(Number.POSITIVE_INFINITY)).toBe("-");
  });
  it("tanggal kalender tidak sah tampil -, bukan geser bulan", () => {
    expect(formatTanggal("2026-02-31")).toBe("-");
    expect(formatTanggal("2026-02-29")).toBe("-");
    expect(formatTanggal("2028-02-29")).toBe("29 Februari 2028");
    expect(formatTanggal("2026-04-31")).toBe("-");
    expect(formatTanggal("2026-02-31T10:00:00+00:00")).toBe("-");
    expect(formatTanggalSingkat("bukan-tanggal")).toBe("-");
    expect(formatTanggalAjuan("2026-13-01")).toBe("-");
  });
  it("tahun anggaran mengikuti zona Asia/Jakarta", () => {
    // 30 Juni 18:00 UTC = 1 Juli 01:00 WIB: tahun anggaran baru
    // sudah mulai di Jakarta walau UTC masih Juni.
    expect(tahunAnggaranPada(new Date("2026-06-30T18:00:00Z")))
      .toBe("2026/2027");
    expect(tahunAnggaranPada(new Date("2026-06-30T16:59:00Z")))
      .toBe("2025/2026");
  });
  it("tanggal Excel tidak sah null, bukan 1970/geser bulan", () => {
    expect(tanggalExcel("")).toBeNull();
    expect(tanggalExcel("2026-02-31")).toBeNull();
    expect(tanggalExcel("2026-02-31T10:00:00+00:00")).toBeNull();
    expect(tanggalExcel("2028-02-29")?.toISOString())
      .toBe("2028-02-29T12:00:00.000Z");
  });
  it("angka Excel NaN/Infinity menjadi sel kosong", () => {
    expect(angkaExcel(Number.NaN)).toBeNull();
    expect(angkaExcel(Number.NEGATIVE_INFINITY)).toBeNull();
    expect(angkaExcel(-500)).toBe(-500);
    expect(angkaExcel(0)).toBe(0);
  });
  it("sidik isi berubah bila field relevan mana pun berubah", () => {
    const dasar = { aksi: "cetak", hasil: [{ idRAB: 1, judul: "A",
      detail: [{ uraian: "ATK", subtotal: 100 }] }] };
    expect(sidikIsiLaporan(dasar)).toBe(sidikIsiLaporan(
      JSON.parse(JSON.stringify(dasar))));
    expect(sidikIsiLaporan({ ...dasar, aksi: "export" }))
      .not.toBe(sidikIsiLaporan(dasar));
    const ubahItem = JSON.parse(JSON.stringify(dasar));
    ubahItem.hasil[0].detail[0].subtotal = 200;
    expect(sidikIsiLaporan(ubahItem)).not.toBe(sidikIsiLaporan(dasar));
  });
});

describe("gangguan guard dan timeout keluar (kelompok B)", () => {
  it("pesan gangguan tampil sesudah ~10 detik pemeriksaan awal", () => {
    expect(BATAS_GANGGUAN_GUARD_MS).toBe(10_000);
    expect(perluTampilGangguanGuard(1_000, 10_999, false, false))
      .toBe(false);
    expect(perluTampilGangguanGuard(1_000, 11_000, false, false))
      .toBe(true);
    // Halaman yang sudah terbuka tidak diganggu layar gangguan,
    // dan klik Keluar tidak memunculkan pesan sambungan.
    expect(perluTampilGangguanGuard(1_000, 99_000, true, false))
      .toBe(false);
    expect(perluTampilGangguanGuard(1_000, 99_000, false, true))
      .toBe(false);
    expect(perluTampilGangguanGuard(null, 99_000, false, false))
      .toBe(false);
  });

  it("batas keluar ~5 detik dan token hanya dihapus untuk sesi sama", () => {
    expect(BATAS_KELUAR_MS).toBe(5_000);
    const token = (sub: string, sessionId: string) =>
      `x.${Buffer.from(JSON.stringify({
        sub, session_id: sessionId, iat: 1000, exp: 4600,
      })).toString("base64url")}.y`;
    const keluar = identitasDariToken(token("user-lama", "sesi-lama"));
    const baru = identitasDariToken(token("user-baru", "sesi-baru"));
    expect(sesiTersimpanPerluDihapus(keluar, keluar)).toBe(true);
    // Login akun baru di tengah sign-out macet tidak ikut terhapus.
    expect(sesiTersimpanPerluDihapus(keluar, baru)).toBe(false);
    expect(sesiTersimpanPerluDihapus(null, baru)).toBe(false);
    expect(sesiTersimpanPerluDihapus(keluar, null)).toBe(false);
  });

  it("sandi berhasil tetapi keluar gagal bukan kegagalan ganti sandi", () => {
    const gagalKeluar = hasilSetelahSandiBerhasil(false);
    expect(gagalKeluar.berhasil).toBe(true);
    expect(gagalKeluar.keluarGagal).toBe(true);
    expect(gagalKeluar.pesan).toContain("berhasil diganti");
    expect(gagalKeluar.pesan).toContain("kata sandi baru");
    const normal = hasilSetelahSandiBerhasil(true, "Pesan server.");
    expect(normal).toEqual({
      berhasil: true, pesan: "Pesan server.",
      tujuan: "/", keluarGagal: false,
    });
  });
});

import {
  detailParameterBolehDibuka, idDariParameter, searchTanpaParameter,
  statusDariParameter,
} from "@/lib/modal-logika";

describe("detail dari parameter URL bisa ditutup", () => {
  it("id parameter terbaca hanya bilangan bulat positif", () => {
    expect(idDariParameter("?id=12", "id")).toBe(12);
    expect(idDariParameter("?status=Diajukan&id=3", "id")).toBe(3);
    expect(idDariParameter("?id=0", "id")).toBeNull();
    expect(idDariParameter("?id=-2", "id")).toBeNull();
    expect(idDariParameter("?id=abc", "id")).toBeNull();
    expect(idDariParameter("", "id")).toBeNull();
  });
  it("parameter pembuka dihapus, parameter lain dipertahankan", () => {
    expect(searchTanpaParameter("?id=12", "id")).toBe("");
    expect(searchTanpaParameter("?status=Diajukan&id=12", "id"))
      .toBe("?status=Diajukan");
    expect(searchTanpaParameter("?tambahan=7", "tambahan")).toBe("");
    // Filter status kartu dashboard dikonsumsi sekali, tetapi
    // parameter detail ?id= tetap dipertahankan.
    expect(searchTanpaParameter("?status=Revisi&id=12", "status"))
      .toBe("?id=12");
    expect(searchTanpaParameter(
      "?status=Revisi&tersimpan=1&id=12", ["status", "tersimpan"]))
      .toBe("?id=12");
  });
  it("status filter kartu dashboard hanya yang sah", () => {
    const daftar = ["Draft", "Diajukan", "Terverifikasi", "Revisi",
      "Ditolak", "Ditarik Pengaju"];
    for (const status of daftar) {
      expect(statusDariParameter(
        `?status=${encodeURIComponent(status)}`, daftar)).toBe(status);
    }
    expect(statusDariParameter("", daftar)).toBeNull();
    expect(statusDariParameter("?status=Semua%20Status", daftar))
      .toBeNull();
    expect(statusDariParameter("?status=Ngawur", daftar)).toBeNull();
    // Draft bukan filter Monitoring RAB peran non-Staf.
    expect(statusDariParameter("?status=Draft", daftar, ["Draft"]))
      .toBeNull();
    expect(statusDariParameter(
      "?status=Terverifikasi", daftar, ["Draft"]))
      .toBe("Terverifikasi");
  });
  it("sesudah dikonsumsi dan ditutup, detail tidak terbuka lagi", () => {
    // Dibuka pertama kali dari tautan dashboard.
    expect(detailParameterBolehDibuka(false, 12, true)).toBe(true);
    // Pengguna menutupnya: parameter sudah dikonsumsi/dihapus,
    // efek pembuka tidak boleh membukanya kembali.
    expect(detailParameterBolehDibuka(true, 12, true)).toBe(false);
    expect(detailParameterBolehDibuka(true, null, true)).toBe(false);
    // Data belum tiba: belum dibuka, masih boleh dibuka nanti.
    expect(detailParameterBolehDibuka(false, 12, false)).toBe(false);
  });
});
