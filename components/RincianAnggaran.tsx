"use client";

// Halaman Rincian Anggaran bersama Bendahara, Waka, Kepala Sekolah
// (revisi sekolah 22 Desember 2026, desain disetujui Riadho):
// hanya tiga kartu Total Anggaran Masuk/Total Terpakai/Sisa
// Anggaran berikon warna-warni tanpa Lihat rincian per kartu dan
// tanpa kartu Pengajuan Terverifikasi (panel satu tombolnya ada di
// dashboard; pengajuan dibuka dari Monitoring RAB). Ringkasan
// Total Semua dengan
// filter Bidang/Waka, Semester, Jenis Anggaran (Semua Anggaran,
// Anggaran Masuk, Terpakai, Sisa/Tidak Terpakai, Pengajuan),
// Kegiatan, Tahun Anggaran, dan Reset Filter. Jenis Anggaran
// benar-benar menyaring baris kebutuhan, kegiatan, kartu, cetak,
// dan Excel. Bendahara dan Kepala Sekolah melihat semua bidang;
// Waka bidangnya terkunci (bidang belum terbaca tidak pernah
// tampil sebagai Semua Bidang). Data asli database; selama
// kegiatan/pembukuan dimuat, bila data belum terbaca, atau bila
// rekonsiliasi pagu/kegiatan/rincian selisih, cetak/export
// dikunci. Riwayat dicatat sesudah export berhasil / sesudah
// afterprint dengan kunci idempotensi stabil per aksi+filter.

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import KopSekolah from "@/components/KopSekolah";
import { Ikon } from "@/components/icons";
import {
  BadgeStatusPagu, BarisKosong, JudulKartu,
  Kartu, KartuRingkasan, PesanError, PilihFilter,
  FilterLembar, kelasTombolKedua, kelasTombolUtama, useLabelTabelLayar,
} from "@/components/ui";
import {
  DAFTAR_BIDANG, DAFTAR_TAHUN_ANGGARAN, TAHUN_ANGGARAN,
} from "@/lib/data";
import {
  ambilPaguAnggaranTahun, ambilPembukuanKegiatan,
  ambilSemuaKegiatanHasil, labelSumberPagu, type HasilPagu,
} from "@/lib/data-pagu";
import { labelSumberPengajuan } from "@/lib/data-pengajuan";
import { ambilNotifikasiSayaHasil } from "@/lib/data-notifikasi";
import { catatCetakLaporan, sidikIsiLaporan } from "@/lib/data-laporan";
import {
  DAFTAR_JENIS_ANGGARAN, filterKegiatanRincian, filterPengajuanRincian,
  jenisDariParam, opsiKegiatanRincian, rekonsiliasiRincianAnggaran,
  rincianKebutuhanKegiatan, ringkasRincianKebutuhan,
  saringJenisAnggaran, totalRincianKebutuhan, type JenisAnggaran,
  type RincianKebutuhanAnggaran,
} from "@/lib/rincian-anggaran";
import { usePengajuan } from "@/lib/use-pengajuan";
import { formatRupiah, formatTanggal, formatTanggalSingkat } from "@/lib/format";
import type {
  Bidang, KegiatanAlokasiPagu, PembukuanKegiatan, Role,
} from "@/lib/types";

const persenSatuDesimal = (nilai: number) =>
  Number.isFinite(nilai)
    ? `${nilai.toFixed(1).replace(".", ",")}%` : "-";
const formatAngka = (nilai: number) =>
  formatRupiah(nilai).replace("Rp ", "");
// Kolom alokasi pada tabel per kebutuhan: uang bertambah hijau
// bertanda +, uang berkurang merah bertanda -, nol tampil —.
// Nilai negatif (selisih/penyesuaian) tampil apa adanya dengan
// tanda berlawanan, tidak disembunyikan menjadi —.
const formatMasuk = (nilai: number) =>
  !Number.isFinite(nilai) || nilai === 0 ? "—"
    : nilai > 0 ? `+${formatAngka(nilai)}`
      : `−${formatAngka(-nilai)}`;
const formatKeluar = (nilai: number) =>
  !Number.isFinite(nilai) || nilai === 0 ? "—"
    : nilai > 0 ? `−${formatAngka(nilai)}`
      : `+${formatAngka(-nilai)}`;
// Terpakai tampil merah bertanda minus seperti Pengalihan Keluar
// (keputusan Riadho 22 Desember 2026); nol tampil —. Nilai data
// dan Excel tetap angka positif.
const formatTerpakai = formatKeluar;

export default function RincianAnggaran({
  peran, bidangTerkunci,
  tampilBannerNotifikasi = false, keterangan,
}: {
  peran: Role;
  /** Terisi untuk Waka: filter bidang terkunci ke bidangnya sendiri. */
  bidangTerkunci?: Bidang | null;
  tampilBannerNotifikasi?: boolean;
  keterangan: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const paramJenis = searchParams.get("jenis");
  // Waka dikenali dari peran/prop bidangTerkunci yang terdefinisi:
  // bidang null (profil belum terbaca / akun tanpa bidang) tidak
  // boleh jatuh menjadi "Semua Bidang".
  const waka = peran === "Waka" || bidangTerkunci !== undefined;
  const bidangBelumTerbaca = waka && !bidangTerkunci;
  const [jenis, setJenis] = useState<JenisAnggaran>(() => jenisDariParam(paramJenis));
  const [filterBidang, setFilterBidang] = useState(
    bidangTerkunci ?? "Semua Bidang");
  const bidangFilter = bidangTerkunci
    ?? (waka ? "Bidang belum terbaca" : filterBidang);
  const [filterSemester, setFilterSemester] = useState("Semua Semester");
  const [filterKegiatan, setFilterKegiatan] = useState("Semua Kegiatan");
  const [tahun, setTahun] = useState(TAHUN_ANGGARAN);
  const [hasilPagu, setHasilPagu] = useState<HasilPagu>(
    { daftar: [], sumber: "memuat" });
  const [kegiatan, setKegiatan] = useState<KegiatanAlokasiPagu[]>([]);
  const [errorKegiatan, setErrorKegiatan] = useState<string | null>(null);
  const [belumDibaca, setBelumDibaca] = useState(0);
  const [sibuk, setSibuk] = useState(false);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [pembukuanPerKegiatan, setPembukuanPerKegiatan] =
    useState<Map<number, PembukuanKegiatan[]>>(new Map());
  const [errorPembukuan, setErrorPembukuan] = useState<string | null>(null);
  const [pembukuanTerbuka, setPembukuanTerbuka] =
    useState<ReadonlySet<string>>(new Set());
  const [tanggalCetak, setTanggalCetak] = useState("");
  // Kunci data yang kegiatan/pembukuannya sudah selesai dibaca;
  // selama kunci berjalan belum sama, halaman berstatus memuat
  // dan cetak/export terkunci (tidak mencetak data setengah jadi).
  const [kegiatanSiapUntuk, setKegiatanSiapUntuk] = useState("");
  const [pembukuanSiapUntuk, setPembukuanSiapUntuk] =
    useState<string | null>(null);
  const nomorPagu = useRef(0);
  // Penanda data basi: refresh fokus yang gagal mempertahankan
  // data lama yang tampil, dengan keterangan jujur di layar.
  const [basi, setBasi] = useState<string | null>(null);
  const paguSiapRef = useRef<{ tahun: string } | null>(null);
  const kegiatanAdaRef = useRef(false);
  const pembukuanAdaRef = useRef(false);
  const tahunRef = useRef(tahun);
  useEffect(() => { tahunRef.current = tahun; }, [tahun]);
  // Entri riwayat per aksi+filter: kunci idempotensi dibuat sekali
  // dan dipakai ulang pada retry pencatatan, bukan dibuat baru.
  const riwayatRef = useRef(new Map<string, {
    kunci: string; jenisLaporan: string; periode: string;
    aksiBerhasil: boolean; menungguAfterprint: boolean;
  }>());

  // Kartu dashboard membuka halaman ini dengan ?jenis=...; bila
  // pengguna mengklik kartu dashboard lain, jenis mengikuti.
  useEffect(() => { setJenis(jenisDariParam(paramJenis)); }, [paramJenis]);
  useEffect(() => {
    if (bidangTerkunci) setFilterBidang(bidangTerkunci);
  }, [bidangTerkunci]);
  useEffect(() => {
    setTanggalCetak(formatTanggal(new Date().toISOString()));
    if (tampilBannerNotifikasi)
      ambilNotifikasiSayaHasil(peran, 1, 0)
        .then((h) => setBelumDibaca(h.totalBelumDibaca));
  }, [peran, tampilBannerNotifikasi]);
  const muatPagu = useCallback((tahunDimuat: string, paksa = false) => {
    const nomor = ++nomorPagu.current;
    const punyaDataTahunIni = paguSiapRef.current?.tahun === tahunDimuat;
    if (!punyaDataTahunIni) {
      setBasi(null);
      setHasilPagu({ daftar: [], sumber: "memuat" });
    }
    ambilPaguAnggaranTahun(tahunDimuat, paksa).then((h) => {
      if (nomorPagu.current !== nomor) return;
      if (h.sumber === "supabase") {
        paguSiapRef.current = { tahun: tahunDimuat };
        setBasi(null);
        setHasilPagu(h);
        return;
      }
      // Refresh gagal: data lama tahun yang sama tetap tampil
      // (tidak dikosongkan) dengan penanda basi.
      if (punyaDataTahunIni) {
        setBasi(
          "Penyegaran data rincian anggaran terakhir gagal; angka " +
          "yang tampil adalah data terakhir yang berhasil dibaca " +
          "dan mungkin belum yang terbaru.");
        return;
      }
      setHasilPagu(h);
    }).catch(() => {
      if (nomorPagu.current === nomor && punyaDataTahunIni)
        setBasi(
          "Penyegaran data rincian anggaran terakhir gagal; angka " +
          "yang tampil adalah data terakhir yang berhasil dibaca " +
          "dan mungkin belum yang terbaru.");
    });
  }, []);
  useEffect(() => { muatPagu(tahun); }, [tahun, muatPagu]);
  // Kembali ke tab menyegarkan rincian; kegagalannya ditangani
  // muatPagu/kegiatan/pembukuan dengan mempertahankan data lama.
  useEffect(() => {
    const fokus = () => {
      if (document.visibilityState === "visible")
        muatPagu(tahunRef.current, true);
    };
    window.addEventListener("focus", fokus);
    document.addEventListener("visibilitychange", fokus);
    return () => {
      window.removeEventListener("focus", fokus);
      document.removeEventListener("visibilitychange", fokus);
    };
  }, [muatPagu]);
  const kunciKegiatan = hasilPagu.sumber === "supabase"
    ? `${tahun}|${hasilPagu.daftar.map((p) => [
      p.idPagu, p.bidang, p.statusPagu, p.jumlahPagu,
      p.totalTerpakai, p.sisaPagu].join(":")).join(",")}`
    : "";
  const memuatKegiatan = hasilPagu.sumber === "supabase"
    && kegiatanSiapUntuk !== kunciKegiatan;
  useEffect(() => {
    let aktif = true;
    if (hasilPagu.sumber !== "supabase") {
      setKegiatan([]); setErrorKegiatan(null);
      setKegiatanSiapUntuk(""); return;
    }
    const kunci = kunciKegiatan;
    ambilSemuaKegiatanHasil(hasilPagu.daftar).then((hasil) => {
      if (!aktif) return;
      // Refresh gagal mempertahankan kegiatan lama yang tampil;
      // error-nya tetap mengunci cetak/export sampai terbaca lagi.
      if (!hasil.error) {
        kegiatanAdaRef.current = hasil.kegiatan.length > 0;
        setKegiatan(hasil.kegiatan);
      } else if (kegiatanAdaRef.current) setBasi(
        "Penyegaran kegiatan rincian anggaran terakhir gagal; " +
        "data yang tampil adalah data terakhir yang berhasil " +
        "dibaca dan mungkin belum yang terbaru.");
      setErrorKegiatan(hasil.error);
      setKegiatanSiapUntuk(kunci);
    });
    return () => { aktif = false; };
  }, [hasilPagu, kunciKegiatan]);

  // Pembukuan tambahan/pengalihan semua bidang hasil baca, untuk
  // kolom Tambahan/Alokasi Masuk dan Pengalihan Keluar per
  // kebutuhan. Waka hanya bidangnya sendiri (terkunci di filter);
  // bidang Waka belum terbaca berarti tidak ada pembukuan bidang
  // mana pun yang dibaca/ditampilkan.
  const kegiatanPembukuan = useMemo(() => (
    memuatKegiatan || errorKegiatan || bidangBelumTerbaca ? []
      : kegiatan.filter((k) => k.statusPagu === "Disetujui"
        && k.bidang && k.idKegiatan
        && (!bidangTerkunci || k.bidang === bidangTerkunci))
  ), [kegiatan, memuatKegiatan, errorKegiatan,
    bidangBelumTerbaca, bidangTerkunci]);
  const kunciPembukuan = kegiatanPembukuan.map((k) =>
    `${k.idKegiatan}:${k.anggaranKegiatan}:${k.totalTerpakaiKegiatan}`)
    .join(",");
  const memuatPembukuan = hasilPagu.sumber === "supabase"
    && !memuatKegiatan && !errorKegiatan && !bidangBelumTerbaca
    && pembukuanSiapUntuk !== kunciPembukuan;
  useEffect(() => {
    let aktif = true;
    if (hasilPagu.sumber !== "supabase" || memuatKegiatan
      || errorKegiatan || bidangBelumTerbaca) return;
    const kunci = kunciPembukuan;
    if (kegiatanPembukuan.length === 0) {
      setPembukuanPerKegiatan(new Map()); setErrorPembukuan(null);
      setPembukuanSiapUntuk(kunci); return;
    }
    const perBidang = new Map<Bidang, KegiatanAlokasiPagu[]>();
    for (const k of kegiatanPembukuan) {
      const daftar = perBidang.get(k.bidang as Bidang) ?? [];
      daftar.push(k); perBidang.set(k.bidang as Bidang, daftar);
    }
    Promise.all([...perBidang.entries()].map(
      ([bidang, daftar]) => ambilPembukuanKegiatan(bidang, daftar)))
      .then((hasilSemua) => {
        if (!aktif) return;
        const gabung = new Map<number, PembukuanKegiatan[]>();
        for (const peta of hasilSemua)
          for (const [id, daftar] of peta) gabung.set(id, daftar);
        pembukuanAdaRef.current = gabung.size > 0;
        setPembukuanPerKegiatan(gabung); setErrorPembukuan(null);
        setPembukuanSiapUntuk(kunci);
      })
      .catch(() => {
        if (!aktif) return;
        // Pembukuan lama tetap tampil; error mengunci cetak/export.
        if (pembukuanAdaRef.current) setBasi(
          "Penyegaran pembukuan rincian anggaran terakhir gagal; " +
          "data yang tampil adalah data terakhir yang berhasil " +
          "dibaca dan mungkin belum yang terbaru.");
        setPembukuanSiapUntuk(kunci);
        setErrorPembukuan(
          "Pembukuan tambahan/pengalihan belum bisa dibaca dari " +
          "database; kolom alokasi per kebutuhan belum lengkap dan " +
          "cetak/export dinonaktifkan.");
      });
    return () => { aktif = false; };
  }, [hasilPagu.sumber, memuatKegiatan, errorKegiatan,
    bidangBelumTerbaca, kegiatanPembukuan, kunciPembukuan]);

  const {
    daftar: daftarPengajuan, sumber: sumberPengajuan,
    peringatan: peringatanPengajuan = [],
  } = usePengajuan(undefined, tahun);

  const filter = {
    bidang: bidangFilter,
    semester: filterSemester, kegiatan: filterKegiatan,
  };
  const kegiatanDisetujui = useMemo(
    () => bidangBelumTerbaca ? []
      : kegiatan.filter((k) => k.statusPagu === "Disetujui"
        && (!bidangTerkunci || k.bidang === bidangTerkunci)),
    [kegiatan, bidangTerkunci, bidangBelumTerbaca]);
  // Opsi dropdown Kegiatan mengikuti bidang, semester, dan tahun.
  const opsiKegiatan = useMemo(
    () => opsiKegiatanRincian(kegiatan,
      { bidang: bidangFilter, semester: filterSemester, tahun },
      bidangTerkunci),
    [kegiatan, bidangFilter, filterSemester, tahun, bidangTerkunci]);
  const hasilDasar = useMemo(
    () => filterKegiatanRincian(kegiatan, filter, bidangTerkunci),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kegiatan, filter.bidang, filter.semester, filter.kegiatan, bidangTerkunci]);
  const pengajuanHasil = useMemo(
    () => filterPengajuanRincian(
      daftarPengajuan, hasilDasar, filter, bidangTerkunci),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [daftarPengajuan, hasilDasar, filter.bidang, filter.semester, filter.kegiatan, bidangTerkunci]);

  // Rincian per kebutuhan semua kegiatan cakupan bidang hasil
  // filter (semester/kegiatan/jenis tidak mempersempit cakupan
  // ini): dasar saringan jenis sekaligus bahan rekonsiliasi pagu
  // satu bidang satu tahun. Alokasi terpakai dihitung dari semua
  // RAB terverifikasi supaya tidak berubah karena filter tampilan.
  const kegiatanCakupanBidang = useMemo(
    () => kegiatanDisetujui.filter((k) =>
      bidangFilter === "Semua Bidang" || k.bidang === bidangFilter),
    [kegiatanDisetujui, bidangFilter]);
  const rincianSemuaPerKegiatan = useMemo(() => {
    const terverifikasi = daftarPengajuan.filter(
      (r) => r.status === "Terverifikasi");
    const peta = new Map<number, RincianKebutuhanAnggaran[]>();
    for (const k of kegiatanCakupanBidang) {
      if (k.idKegiatan == null) continue;
      peta.set(k.idKegiatan, rincianKebutuhanKegiatan(
        k, pembukuanPerKegiatan.get(k.idKegiatan) ?? [],
        terverifikasi));
    }
    return peta;
  }, [kegiatanCakupanBidang, pembukuanPerKegiatan, daftarPengajuan]);

  // Jenis Anggaran menyaring baris/kegiatan; hasil inilah yang
  // dipakai kartu, tabel layar, cetak, dan Excel.
  const { kegiatan: hasil, rincianPerKegiatan } = useMemo(
    () => saringJenisAnggaran(
      hasilDasar, rincianSemuaPerKegiatan, pengajuanHasil, jenis),
    [hasilDasar, rincianSemuaPerKegiatan, pengajuanHasil, jenis]);
  const idKegiatanTampil = new Set(hasil.map((k) => k.idKegiatan));
  // Sheet RAB Excel mengikuti kegiatan tampil: pengajuan non-Draft
  // untuk jenis Pengajuan, RAB terverifikasi untuk jenis lain.
  const pengajuanExcel = pengajuanHasil.filter((r) =>
    r.idKegiatanSumber != null
    && idKegiatanTampil.has(r.idKegiatanSumber)
    && (jenis === "Pengajuan"
      ? r.status !== "Draft" : r.status === "Terverifikasi"));
  const semuaBarisTampil = hasil.flatMap(
    (k) => rincianPerKegiatan.get(k.idKegiatan ?? -1) ?? []);
  const totalSemuaKebutuhan = totalRincianKebutuhan(semuaBarisTampil);
  const ringkasan = ringkasRincianKebutuhan(semuaBarisTampil);

  const memuat = bidangBelumTerbaca
    || hasilPagu.sumber === "memuat" || sumberPengajuan === "memuat"
    || memuatKegiatan || memuatPembukuan;
  const dataTerbaca = hasilPagu.sumber === "supabase"
    && sumberPengajuan === "supabase"
    && !memuatKegiatan && !memuatPembukuan
    && !errorKegiatan && !errorPembukuan && !bidangBelumTerbaca;
  // Rekonsiliasi hanya sesudah data terbaca lengkap; selisih
  // pagu/kegiatan/rincian tampil sebagai error dan mengunci aksi.
  const pesanRekonsiliasi = useMemo(
    () => dataTerbaca ? rekonsiliasiRincianAnggaran(
      hasilPagu.daftar.filter((p) =>
        bidangFilter === "Semua Bidang" || p.bidang === bidangFilter),
      kegiatanCakupanBidang, rincianSemuaPerKegiatan) : [],
    [dataTerbaca, hasilPagu.daftar, bidangFilter,
      kegiatanCakupanBidang, rincianSemuaPerKegiatan]);
  const sumberTidakTerbaca = hasilPagu.sumber === "dummy"
    || sumberPengajuan === "dummy"
    || Boolean(errorKegiatan) || Boolean(errorPembukuan);
  const adaErrorData = !memuat
    && (sumberTidakTerbaca || pesanRekonsiliasi.length > 0);
  // Peringatan parsial pengajuan (nama pengaju/kegiatan sumber
  // belum terbaca) mengunci cetak/export: dokumen tidak boleh
  // tercetak dengan keterangan yang belum lengkap.
  const siapAksi = dataTerbaca
    && pesanRekonsiliasi.length === 0
    && peringatanPengajuan.length === 0 && !sibuk;
  const kegiatanTerpilih = filterKegiatan === "Semua Kegiatan" ? null
    : kegiatanDisetujui.find(
      (k) => String(k.idKegiatan) === filterKegiatan) ?? null;
  const labelFilter = `${bidangFilter} — ${filterSemester} — ${jenis} — ${
    kegiatanTerpilih ? kegiatanTerpilih.namaKegiatan
      : filterKegiatan === "Semua Kegiatan" ? "Semua Kegiatan"
        : "Kegiatan terpilih"} — ${tahun}`;

  const judulRingkasan = bidangTerkunci
    ? `Ringkasan Total Bidang ${bidangTerkunci}`
    : waka ? "Ringkasan Total Bidang Anda" : "Ringkasan Total Semua";
  const judulTotal = bidangTerkunci
    ? `TOTAL BIDANG ${bidangTerkunci.toUpperCase()}`
    : waka ? "TOTAL BIDANG ANDA" : "TOTAL SEMUA";
  const adaFilterMempersempit = filterSemester !== "Semua Semester"
    || jenis !== "Semua Anggaran"
    || filterKegiatan !== "Semua Kegiatan"
    || (!bidangTerkunci && bidangFilter !== "Semua Bidang");
  const labelTotal = adaFilterMempersempit
    ? `${judulTotal} (HASIL FILTER)` : judulTotal;
  // Kartu tidak menampilkan Rp 0 palsu selama memuat/belum terbaca.
  const nilaiKartu = (nilai: number) => bidangBelumTerbaca
    ? "Bidang belum terbaca"
    : memuat ? "Memuat…"
      : sumberTidakTerbaca ? "Belum terbaca" : formatRupiah(nilai);
  // Baris setengah jadi tidak ditampilkan selama memuat.
  const hasilTampilLayar = memuat ? [] : hasil;
  const totalSemuaTampil = memuat
    ? totalRincianKebutuhan([]) : totalSemuaKebutuhan;

  // Riwayat dicatat SESUDAH aksi berhasil: export sesudah file
  // terunduh, cetak sesudah afterprint. Kunci idempotensi stabil
  // per aksi+filter; bila pencatatan gagal, klik berikutnya dengan
  // filter yang sama hanya mengulang pencatatan dengan kunci yang
  // sama (aksi tidak diulang). Sesudah tercatat, entri dibuang
  // sehingga aksi disengaja berikutnya adalah riwayat baru.
  const entriRiwayat = (aksi: string, jenisLaporan: string) => {
    // Tanda per aksi dari isi lengkap yang akan tercetak/terexport
    // (kegiatan, rincian per kebutuhan, pengajuan Excel, total,
    // filter): isi berubah = entri/kunci baru, retry isi sama =
    // kunci yang sama. Cetak dan export tidak berbagi kunci.
    const tanda = sidikIsiLaporan({
      aksi, peran, labelFilter,
      kegiatan: hasil,
      rincian: [...rincianPerKegiatan.entries()],
      pengajuan: pengajuanExcel,
      total: totalSemuaKebutuhan,
    });
    let entri = riwayatRef.current.get(tanda);
    if (!entri) {
      entri = {
        kunci: globalThis.crypto?.randomUUID?.()
          ?? `00000000-0000-4000-8000-${
            Date.now().toString(16).padStart(12, "0").slice(-12)}`,
        jenisLaporan, periode: labelFilter,
        aksiBerhasil: false, menungguAfterprint: false,
      };
      riwayatRef.current.set(tanda, entri);
    }
    return { tanda, entri };
  };
  const catatRiwayat = async (
    tanda: string,
    entri: { kunci: string; jenisLaporan: string; periode: string },
  ) => {
    const tercatat = await catatCetakLaporan({
      idRAB: null, jenisLaporan: entri.jenisLaporan,
      periode: entri.periode, kunciIdempotensi: entri.kunci,
    });
    if (tercatat) { riwayatRef.current.delete(tanda); return true; }
    setPesanError(
      (entri.jenisLaporan.startsWith("Rekap")
        ? "Dialog cetak ditutup tetapi riwayat laporan gagal dicatat. "
        : "Export sudah berhasil tetapi riwayat laporan gagal dicatat. ") +
      "Klik tombol yang sama lagi dengan filter yang sama untuk " +
      "mencoba mencatat riwayat tanpa mengulang aksinya; kunci " +
      "idempotensi yang sama dipakai ulang.");
    return false;
  };
  const pesanBelumSiap = () => setPesanError(
    peringatanPengajuan.length > 0
      ? `Data pengajuan belum lengkap (${peringatanPengajuan.join(" ")}); cetak/export dikunci.`
      : pesanRekonsiliasi.length > 0
        ? "Data belum klop (lihat pesan rekonsiliasi); cetak/export dikunci."
        : memuat
          ? "Data masih dimuat dari database; cetak/export dikunci sampai lengkap."
          : "Data database belum terbaca; aksi dinonaktifkan.");
  const cetakPDF = () => {
    if (!siapAksi) { pesanBelumSiap(); return; }
    const { tanda, entri } = entriRiwayat(
      "cetak", "Rekap Rincian Anggaran per Kebutuhan");
    if (entri.aksiBerhasil && !entri.menungguAfterprint) {
      // Retry pencatatan riwayat saja, tanpa mencetak ulang.
      setSibuk(true); setPesanError(null);
      void catatRiwayat(tanda, entri).finally(() => setSibuk(false));
      return;
    }
    if (entri.menungguAfterprint) return;
    setSibuk(true); setPesanError(null);
    setTanggalCetak(formatTanggal(new Date().toISOString()));
    entri.menungguAfterprint = true;
    window.addEventListener("afterprint", () => {
      entri.menungguAfterprint = false;
      entri.aksiBerhasil = true;
      void catatRiwayat(tanda, entri).finally(() => setSibuk(false));
    }, { once: true });
    // Beri kesempatan tanggal cetak ter-render sebelum dialog.
    requestAnimationFrame(() => window.print());
  };
  const exportExcel = async () => {
    if (!siapAksi) { pesanBelumSiap(); return; }
    const { tanda, entri } = entriRiwayat(
      "export", "Export Excel Rincian Anggaran per Kebutuhan");
    setSibuk(true); setPesanError(null);
    try {
      if (!entri.aksiBerhasil) {
        const { namaFileExcelRincianAnggaran, unduhExcelRekapKegiatan } =
          await import("@/lib/export-excel");
        await unduhExcelRekapKegiatan(hasil, pengajuanExcel,
          rincianPerKegiatan,
          namaFileExcelRincianAnggaran({
            bidang: bidangFilter, semester: filterSemester, jenis,
            kegiatan: kegiatanTerpilih?.namaKegiatan ?? "Semua Kegiatan",
            tahun,
          }),
          { jenisAnggaran: jenis, labelFilter, labelTotal });
        entri.aksiBerhasil = true;
      }
      await catatRiwayat(tanda, entri);
    } catch {
      setPesanError(
        "Export Excel gagal dibuat; riwayat belum dicatat. Klik " +
        "lagi untuk mencoba dengan kunci idempotensi yang sama.");
    } finally { setSibuk(false); }
  };
  const resetFilter = () => {
    setFilterBidang(bidangTerkunci ?? "Semua Bidang");
    setFilterSemester("Semua Semester");
    setJenis("Semua Anggaran");
    setFilterKegiatan("Semua Kegiatan");
    setTahun(TAHUN_ANGGARAN);
    // Bersihkan ?jenis= dari kartu dashboard supaya muat ulang
    // halaman tidak menghidupkan lagi filter jenis lama.
    const param = new URLSearchParams(searchParams.toString());
    param.delete("jenis");
    const kueri = param.toString();
    if (pathname)
      router.replace(
        kueri ? `${pathname}?${kueri}` : pathname,
        { scroll: false });
  };
  const ubahBidang = (nilai: string) => {
    setFilterBidang(nilai); setFilterKegiatan("Semua Kegiatan");
  };
  const ubahSemester = (nilai: string) => {
    setFilterSemester(nilai);
    // Kegiatan terpilih semester lain tidak lagi ada di opsi.
    if (kegiatanTerpilih && nilai !== "Semua Semester"
      && kegiatanTerpilih.semester !== nilai)
      setFilterKegiatan("Semua Kegiatan");
  };
  const ubahTahun = (nilai: string) => {
    setTahun(nilai); setFilterKegiatan("Semua Kegiatan");
  };
  const alihkanPembukuan = (kunci: string) =>
    setPembukuanTerbuka((sebelumnya) => {
      const berikutnya = new Set(sebelumnya);
      if (berikutnya.has(kunci)) berikutnya.delete(kunci);
      else berikutnya.add(kunci);
      return berikutnya;
    });


  const refLabelTabel = useLabelTabelLayar<HTMLDivElement>();
  return (
    <AppShell peran={peran} judul="Rincian Anggaran"
      breadcrumb={bidangTerkunci
        ? `Beranda / Rincian Anggaran • Bidang ${bidangTerkunci}`
        : waka ? "Beranda / Rincian Anggaran • Bidang belum terbaca"
          : "Beranda / Rincian Anggaran • Monitoring semua bidang"}>
      <section className="lembar-laporan hidden bg-white text-black print:block">
        <KopSekolah />
        <div className="mt-7 text-center">
          <h2 className="text-[19px] font-extrabold uppercase tracking-wide">
            Rekap Rincian Anggaran per Kebutuhan
          </h2>
          <p className="mt-1.5 text-[13.5px] font-bold text-[#333]">{labelFilter}</p>
          <p className="text-[13px]">Dicetak {tanggalCetak} oleh {peran}</p>
          <p className="mt-1 text-[12px]">
            Anggaran Sekarang = Anggaran Awal + Tambahan/Alokasi Masuk
            − Pengalihan Keluar; Sisa = Anggaran Sekarang − Terpakai.
          </p>
          {!dataTerbaca || pesanRekonsiliasi.length > 0 ? (
            <p className="mt-2 border border-black px-3 py-2 text-[12px] font-bold">
              {memuat
                ? "Data masih dimuat dari database; cetakan ini belum lengkap."
                : pesanRekonsiliasi.length > 0
                  ? `Rekonsiliasi data belum klop: ${pesanRekonsiliasi.join(" ")}`
                  : "Data belum bisa dibaca dari database; cetakan ini belum lengkap."}
            </p>
          ) : null}
        </div>
        <table className="tabel-data mt-6 w-full border-collapse text-[11px] text-black">
          <thead><tr className="bg-white text-left">
            {["Bidang / Waka", "Kegiatan", "Kebutuhan", "Anggaran Awal", "Tambahan / Alokasi Masuk", "Pengalihan Keluar", "Anggaran Sekarang", "Terpakai", "Sisa", "Persentase Terpakai"].map((h) => (
              <th key={h} className="border border-black px-2 py-2 font-bold uppercase">{h}</th>
            ))}
          </tr></thead>
          <tbody>
            {hasilTampilLayar.map((k, indeksKegiatan) => {
              const daftar = rincianPerKegiatan.get(k.idKegiatan ?? -1) ?? [];
              const total = totalRincianKebutuhan(daftar);
              return (
                <Fragment key={`${k.idKegiatan ?? `${k.bidang}-${k.semester}-${k.namaKegiatan}`}-${indeksKegiatan}`}>
                  {daftar.map((r, indeksBaris) => (
                    <tr key={`${k.idKegiatan}-${r.kebutuhan}-${indeksBaris}`} className="bg-white">
                      <td className="border border-black px-2 py-2">{k.bidang}</td>
                      <td className="border border-black px-2 py-2">{k.namaKegiatan} • {k.semester}</td>
                      <td className="border border-black px-2 py-2">{r.kebutuhan}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(r.anggaranAwal)}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatMasuk(r.tambahanMasuk)}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatKeluar(r.pengalihanKeluar)}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(r.anggaranSekarang)}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatTerpakai(r.terpakai)}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(r.sisa)}</td>
                      <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{persenSatuDesimal(r.persenTerpakai)}</td>
                    </tr>
                  ))}
                  <tr className="bg-white font-extrabold">
                    <td colSpan={3} className="border border-black px-2 py-2 text-right uppercase">
                      Total {k.namaKegiatan}
                    </td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(total.anggaranAwal)}</td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatMasuk(total.tambahanMasuk)}</td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatKeluar(total.pengalihanKeluar)}</td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(total.anggaranSekarang)}</td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatTerpakai(total.terpakai)}</td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(total.sisa)}</td>
                    <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{persenSatuDesimal(total.persenTerpakai)}</td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
          <tfoot><tr className="bg-white font-extrabold uppercase">
            <td colSpan={3} className="border border-black px-2 py-2 text-right">{labelTotal}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(totalSemuaTampil.anggaranAwal)}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatMasuk(totalSemuaTampil.tambahanMasuk)}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatKeluar(totalSemuaTampil.pengalihanKeluar)}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(totalSemuaTampil.anggaranSekarang)}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatTerpakai(totalSemuaTampil.terpakai)}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{formatAngka(totalSemuaTampil.sisa)}</td>
            <td className="whitespace-nowrap border border-black px-2 py-2 text-right tabular-nums">{persenSatuDesimal(totalSemuaTampil.persenTerpakai)}</td>
          </tr></tfoot>
        </table>
        <p className="mt-3 text-[11.5px]">
          Catatan metode: RAB terverifikasi terikat ke kegiatan sumber,
          bukan langsung ke rincian kebutuhan. Terpakai per kebutuhan
          dihitung dari kelompok item RAB yang cocok dengan nama
          kebutuhan; item yang tidak cocok dialokasikan proporsional
          terhadap sisa anggaran kebutuhan. Total terpakai kebutuhan
          sama persis dengan total terpakai kegiatannya.
        </p>
      </section>

      <div ref={refLabelTabel} className="no-print space-y-4 sm:space-y-6">
        <div className="-mt-2 flex flex-wrap items-start justify-between gap-3">
          <p className="max-w-3xl text-sm text-[#5F7166]">
            {keterangan} {labelSumberPagu(hasilPagu.sumber)}.
          </p>
          <div className="flex w-full gap-2 sm:w-auto">
            <button type="button" onClick={() => void exportExcel()}
              disabled={!siapAksi} className={kelasTombolKedua}>
              <Ikon nama="download" className="h-[18px] w-[18px]" />
              {sibuk ? "Memproses…" : "Export Excel"}
            </button>
            <button type="button" onClick={() => void cetakPDF()}
              disabled={!siapAksi} className={kelasTombolUtama}>
              <Ikon nama="printer" className="h-[18px] w-[18px]" />
              {sibuk ? "Memproses…" : "Cetak PDF"}
            </button>
          </div>
        </div>
        {tampilBannerNotifikasi && belumDibaca > 0 ? (
          <Link href="/bendahara/notifikasi"
            className="block rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] px-5 py-3.5 text-sm font-bold text-[#92400E] hover:bg-[#FEF3C7]">
            {belumDibaca} notifikasi belum dibaca — Lihat Notifikasi →
          </Link>
        ) : null}
        {basi ? (
          <div role="status"
            className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]">
            {basi}
          </div>
        ) : null}
        {peringatanPengajuan.length > 0 ? (
          <div role="alert"
            className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]">
            <p>Data pengajuan belum lengkap; cetak/export dikunci:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {peringatanPengajuan.map((pesan) => (
                <li key={pesan}>{pesan}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {errorKegiatan ? <PesanError pesan={errorKegiatan} /> : null}
        {errorPembukuan ? <PesanError pesan={errorPembukuan} /> : null}
        {pesanRekonsiliasi.length > 0 ? (
          <div role="alert"
            className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-[#B91C1C]">
            <p>Rekonsiliasi data belum klop; cetak/export dikunci
              sampai selisih berikut beres:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {pesanRekonsiliasi.map((pesan) => (
                <li key={pesan}>{pesan}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {pesanError ? <PesanError pesan={pesanError} /> : null}

        {/* Hanya tiga kartu anggaran berikon warna-warni, tanpa
            Lihat rincian per kartu dan tanpa kartu Pengajuan
            Terverifikasi (desain disetujui Riadho 22 Desember
            2026); panel satu tombolnya ada di dashboard. */}
        <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">
          <KartuRingkasan label="Total Anggaran Masuk" nilai={nilaiKartu(ringkasan.masuk)}
            ikon="wallet" indeksWarna={0} />
          <KartuRingkasan label="Total Terpakai" nilai={nilaiKartu(ringkasan.terpakai)}
            ikon="chart" indeksWarna={1} />
          <KartuRingkasan label="Sisa Anggaran" nilai={nilaiKartu(ringkasan.sisa)}
            ikon="calculator" indeksWarna={2} />
        </div>

        <div id="ringkasan-total-semua" className="scroll-mt-24">
          <Kartu>
            <JudulKartu judul={judulRingkasan}
              keterangan="Total dan rincian berubah mengikuti filter yang dipilih. Tabel per kebutuhan menampilkan anggaran awal, tambahan/alokasi masuk, pengalihan keluar, anggaran sekarang, terpakai, dan sisa."
              kanan={<span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">{bidangTerkunci ? `Bidang ${bidangTerkunci}` : waka ? "Bidang belum terbaca" : "Semua Bidang"}</span>} />
            <div className="rounded-2xl border border-[#DCE8DF] bg-[#F7FBF8] p-4">
              <p className="mb-3 text-sm font-extrabold text-[#0F2E24]">Filter Rincian</p>
              <FilterLembar labelTombol="Filter Rincian">
                <PilihFilter label="Bidang / Waka" nilai={filter.bidang}
                  nonaktif={waka}
                  onChange={ubahBidang}
                  opsi={bidangTerkunci ? [bidangTerkunci]
                    : waka ? ["Bidang belum terbaca"]
                      : ["Semua Bidang", ...DAFTAR_BIDANG]} />
                <PilihFilter label="Semester" nilai={filterSemester}
                  onChange={ubahSemester}
                  opsi={["Semua Semester", "Ganjil", "Genap"]} />
                <PilihFilter label="Jenis Anggaran" nilai={jenis}
                  onChange={(v) => setJenis(v as JenisAnggaran)}
                  opsi={DAFTAR_JENIS_ANGGARAN} />
                <label className="block min-w-[200px] flex-1">
                  <span className="mb-1.5 block text-[13px] font-semibold text-[#14201A]">Kegiatan</span>
                  <select value={filterKegiatan}
                    disabled={bidangBelumTerbaca}
                    onChange={(e) => setFilterKegiatan(e.target.value)}
                    className="h-[46px] w-full rounded-xl border border-[#DCE8DF] bg-[#EEF5F0] px-4 text-sm outline-none transition focus:border-[#0B6B4F] focus:ring-2 focus:ring-[#0B6B4F]/25 disabled:cursor-not-allowed disabled:opacity-70">
                    <option value="Semua Kegiatan">Semua Kegiatan</option>
                    {opsiKegiatan.map((k) => (
                      <option key={k.idKegiatan} value={String(k.idKegiatan)}>
                        {k.namaKegiatan} — {k.bidang} — {k.semester}
                      </option>
                    ))}
                  </select>
                </label>
                <PilihFilter label="Tahun Anggaran" nilai={tahun}
                  onChange={ubahTahun} opsi={DAFTAR_TAHUN_ANGGARAN} />
                <button type="button" onClick={resetFilter}
                  className="h-[46px] rounded-xl border border-[#DC2626] bg-white px-5 text-sm font-bold text-[#DC2626] transition hover:bg-[#FEF2F2]">
                  Reset Filter
                </button>
              </FilterLembar>
              <p className="mt-3 text-[13px] font-bold text-[#0B6B4F]">
                Filter aktif: {labelFilter}
                {bidangTerkunci ? " • bidang terkunci"
                  : bidangBelumTerbaca
                    ? " • bidang Waka belum terbaca, data bidang lain tidak ditampilkan"
                    : ""}
              </p>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex flex-wrap justify-between gap-2 text-[13px] font-bold text-[#0F2E24]">
                <span>Pemakaian anggaran hasil filter</span>
                <span className={ringkasan.persenSisa < 0
                  ? "text-[#B91C1C]" : "text-[#0B6B4F]"}>
                  {persenSatuDesimal(ringkasan.persenTerpakai)} terpakai • {persenSatuDesimal(ringkasan.persenSisa)} sisa
                </span>
              </div>
              <div role="progressbar"
                aria-label="Persentase pemakaian anggaran hasil filter"
                aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={Math.round(Math.min(100,
                  Math.max(0, ringkasan.persenTerpakai)) * 10) / 10}
                aria-valuetext={`${persenSatuDesimal(ringkasan.persenTerpakai)} terpakai, ${persenSatuDesimal(ringkasan.persenSisa)} sisa`}
                className="h-3 overflow-hidden rounded-full bg-[#DDF0E6]">
                <div className="h-full rounded-full bg-[#2563EB] transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, ringkasan.persenTerpakai))}%` }} />
              </div>
            </div>

            <div id="monitoring-per-kebutuhan" className="mt-6 scroll-mt-24">
              <h3 className="text-base font-extrabold text-[#0F2E24]">
                Monitoring Perubahan Anggaran per Kebutuhan
              </h3>
              <p className="mb-3 text-[13px] text-[#5F7166]">
                {bidangTerkunci ? `Kegiatan bidang ${bidangTerkunci}` : "Kegiatan semua bidang"} Tahun Anggaran {tahun} — {labelSumberPengajuan(sumberPengajuan)}.
                Kolom alokasi langsung terlihat di tabel utama: uang
                bertambah, berkurang, terpakai, dan sisanya.
              </p>
              <p className="mb-3 rounded-xl bg-[#DDF0E6] px-4 py-2.5 text-[13px] font-bold text-[#0B6B4F]">
                Rumus: Anggaran Sekarang = Anggaran Awal +
                Tambahan/Alokasi Masuk − Pengalihan Keluar
              </p>
              <p className="mb-3 text-[13px] text-[#5F7166]">
                Catatan metode: RAB terverifikasi terikat ke kegiatan
                sumber, bukan langsung ke rincian kebutuhan. Terpakai
                per kebutuhan dihitung dari kelompok item RAB yang
                cocok dengan nama kebutuhan; item yang tidak cocok
                dialokasikan proporsional terhadap sisa anggaran
                kebutuhan. Total terpakai kebutuhan sama persis
                dengan total terpakai kegiatannya.
              </p>
              <div className="overflow-x-auto rounded-xl border border-[#DCE8DF]">
                <table className="tabel-data tabel-layar w-full min-w-[1180px] border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#EAF4EE] text-left text-[#06392B]">
                      {["Kebutuhan", "Anggaran Awal", "Tambahan / Alokasi Masuk", "Pengalihan Keluar", "Anggaran Sekarang", "Terpakai", "Sisa", "Persentase Terpakai", "Aksi"].map((h) => (
                        <th key={h} className="whitespace-nowrap border-b border-[#CFE8D9] px-4 py-3 text-[13px] font-bold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="[&>tr]:border-b [&>tr]:border-[#EAF4EE] [&_td]:px-4 [&_td]:py-3 [&_td]:align-middle">
                    {memuat ? (
                      <tr>
                        <td colSpan={9} role="status"
                          className="py-8 text-center text-sm font-semibold text-[#0B6B4F]">
                          Memuat rincian anggaran dari database…
                          {bidangBelumTerbaca
                            ? " Bidang Waka belum terbaca; data bidang lain tidak ditampilkan."
                            : " Cetak/export dikunci sampai kegiatan dan pembukuan lengkap."}
                        </td>
                      </tr>
                    ) : adaErrorData ? (
                      <tr>
                        <td colSpan={9} role="alert"
                          className="py-8 text-center text-sm font-semibold text-[#B91C1C]">
                          {pesanRekonsiliasi.length > 0
                            ? "Data terbaca tetapi rekonsiliasi pagu/kegiatan/rincian belum klop; cetak/export dikunci (lihat pesan di atas)."
                            : "Data rincian anggaran belum bisa dibaca dari database; cetak/export dikunci."}
                        </td>
                      </tr>
                    ) : hasil.length === 0 ? (
                      <BarisKosong kolom={9}
                        pesan={`Belum ada kegiatan/baris kebutuhan pagu disetujui yang cocok dengan filter ${labelFilter}.`} />
                    ) : null}
                    {hasilTampilLayar.map((k, indeksKegiatan) => {
                      const daftar = rincianPerKegiatan.get(k.idKegiatan ?? -1) ?? [];
                      const total = totalRincianKebutuhan(daftar);
                      return (
                        <Fragment key={`${k.idKegiatan ?? `${k.bidang}-${k.semester}-${k.namaKegiatan}`}-${indeksKegiatan}`}>
                          <tr className="baris-grup bg-[#0B6B4F] font-extrabold text-white hover:bg-[#0B6B4F]">
                            <td colSpan={9}>
                              {k.namaKegiatan} • Semester {k.semester}
                              {!bidangTerkunci && k.bidang ? ` • ${k.bidang}` : ""}
                              {k.statusPagu ? (
                                <span className="ml-2 align-middle">
                                  <BadgeStatusPagu status={k.statusPagu} />
                                </span>
                              ) : null}
                            </td>
                          </tr>
                          {daftar.map((r, indeksBaris) => {
                            // Nama kebutuhan bisa dobel (data lama);
                            // indeks membuat kunci React dan kunci
                            // buka/tutup pembukuan tetap unik.
                            const kunci =
                              `${k.idKegiatan}-${r.kebutuhan}-${indeksBaris}`;
                            const idPembukuan =
                              `pembukuan-${k.idKegiatan}-${indeksBaris}`;
                            const iniTerbuka = pembukuanTerbuka.has(kunci);
                            return (
                              <Fragment key={kunci}>
                                <tr className="hover:bg-[#F2F8F4]">
                                  <td className="font-semibold text-[#0F2E24]">{r.kebutuhan}</td>
                                  <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(r.anggaranAwal)}</td>
                                  <td className="whitespace-nowrap text-right font-bold tabular-nums text-[#0B6B4F]">{formatMasuk(r.tambahanMasuk)}</td>
                                  <td className="whitespace-nowrap text-right font-bold tabular-nums text-[#B91C1C]">{formatKeluar(r.pengalihanKeluar)}</td>
                                  <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatAngka(r.anggaranSekarang)}</td>
                                  <td className="whitespace-nowrap text-right font-bold tabular-nums text-[#B91C1C]">{formatTerpakai(r.terpakai)}</td>
                                  <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatAngka(r.sisa)}</td>
                                  <td className={`whitespace-nowrap text-right tabular-nums ${r.persenTerpakai < 0 ? "font-bold text-[#B91C1C]" : ""}`}>{persenSatuDesimal(r.persenTerpakai)}</td>
                                  <td>
                                    <button type="button"
                                      onClick={() => alihkanPembukuan(kunci)}
                                      aria-expanded={iniTerbuka}
                                      aria-controls={idPembukuan}
                                      aria-label={`${iniTerbuka ? "Tutup" : "Rincian"} ${r.kebutuhan} ${k.namaKegiatan}`}
                                      className="whitespace-nowrap rounded-lg bg-[#E6F4EC] px-3 py-1.5 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
                                      {iniTerbuka ? "Tutup" : "Rincian"}
                                    </button>
                                  </td>
                                </tr>
                                {(
                                  <tr id={idPembukuan} hidden={!iniTerbuka}>
                                    <td colSpan={9} className="bg-[#F7FBF8]">
                                      <p className="mb-2 text-[13px] font-extrabold text-[#0F2E24]">
                                        Rincian {r.kebutuhan} — {k.namaKegiatan}
                                      </p>
                                      {r.pembukuan.length === 0 ? (
                                        <p className="text-sm text-[#5F7166]">
                                          Belum ada tambahan atau pengalihan
                                          pada kebutuhan ini. Anggaran awal{" "}
                                          {formatRupiah(r.anggaranAwal)},
                                          anggaran sekarang{" "}
                                          {formatRupiah(r.anggaranSekarang)},
                                          terpakai {formatRupiah(r.terpakai)},
                                          sisa {formatRupiah(r.sisa)}.
                                        </p>
                                      ) : (
                                        <ul className="space-y-2 text-sm">
                                          <li className="flex flex-wrap justify-between gap-2">
                                            <span className="font-semibold text-[#0F2E24]">Anggaran awal</span>
                                            <span className="tabular-nums">{formatRupiah(r.anggaranAwal)}</span>
                                          </li>
                                          {r.pembukuan.map((p, j) => (
                                            <li key={`${p.idPembukuan}-${j}`}
                                              className="rounded-xl border border-[#DCE8DF] bg-white px-3.5 py-2.5">
                                              <span className="flex flex-wrap items-start justify-between gap-2">
                                                <span>
                                                  <span className="font-bold text-[#0F2E24]">{p.keterangan}</span>
                                                  <span className="block text-xs text-[#5F7166]">
                                                    {formatTanggalSingkat(p.tanggal)}
                                                    {p.alasan ? ` • Alasan: ${p.alasan}` : ""}
                                                  </span>
                                                </span>
                                                <span className={`whitespace-nowrap font-extrabold tabular-nums ${p.perubahan >= 0 ? "text-[#0B6B4F]" : "text-[#B91C1C]"}`}>
                                                  {p.perubahan >= 0
                                                    ? `+${formatAngka(p.perubahan)}`
                                                    : `−${formatAngka(-p.perubahan)}`}
                                                </span>
                                              </span>
                                              <span className="mt-1 block text-right text-xs font-semibold text-[#5F7166]">
                                                Saldo sesudah perubahan: {formatRupiah(p.saldo)}
                                              </span>
                                            </li>
                                          ))}
                                          <li className="flex flex-wrap justify-between gap-2 border-t border-[#DCE8DF] pt-2 font-bold text-[#0F2E24]">
                                            <span>Anggaran sekarang • Terpakai • Sisa</span>
                                            <span className="tabular-nums">
                                              {formatRupiah(r.anggaranSekarang)} •{" "}
                                              <span className="text-[#B91C1C]">−{formatRupiah(r.terpakai)}</span>
                                              {" "}• {formatRupiah(r.sisa)}
                                            </span>
                                          </li>
                                        </ul>
                                      )}
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            );
                          })}
                          <tr className="bg-[#F2F8F4] font-extrabold text-[#06392B]">
                            <td className="uppercase">Total {k.namaKegiatan}</td>
                            <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(total.anggaranAwal)}</td>
                            <td className="whitespace-nowrap text-right tabular-nums text-[#0B6B4F]">{formatMasuk(total.tambahanMasuk)}</td>
                            <td className="whitespace-nowrap text-right tabular-nums text-[#B91C1C]">{formatKeluar(total.pengalihanKeluar)}</td>
                            <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(total.anggaranSekarang)}</td>
                            <td className="whitespace-nowrap text-right tabular-nums text-[#B91C1C]">{formatTerpakai(total.terpakai)}</td>
                            <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(total.sisa)}</td>
                            <td className="whitespace-nowrap text-right tabular-nums">{persenSatuDesimal(total.persenTerpakai)}</td>
                            <td />
                          </tr>
                        </Fragment>
                      );
                    })}
                    {hasilTampilLayar.length > 0 ? (
                      <tr className="baris-total-gelap bg-[#06392B] font-extrabold text-white hover:bg-[#06392B]">
                        <td>{labelTotal}</td>
                        <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(totalSemuaKebutuhan.anggaranAwal)}</td>
                        <td className="whitespace-nowrap text-right tabular-nums">{formatMasuk(totalSemuaKebutuhan.tambahanMasuk)}</td>
                        <td className="whitespace-nowrap text-right tabular-nums">{formatKeluar(totalSemuaKebutuhan.pengalihanKeluar)}</td>
                        <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(totalSemuaKebutuhan.anggaranSekarang)}</td>
                        <td className="whitespace-nowrap text-right tabular-nums text-[#FCA5A5]">{formatTerpakai(totalSemuaKebutuhan.terpakai)}</td>
                        <td className="whitespace-nowrap text-right tabular-nums">{formatAngka(totalSemuaKebutuhan.sisa)}</td>
                        <td className="whitespace-nowrap text-right tabular-nums">{persenSatuDesimal(totalSemuaKebutuhan.persenTerpakai)}</td>
                        <td />
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          </Kartu>
        </div>
      </div>
    </AppShell>
  );
}
