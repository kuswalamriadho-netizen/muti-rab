"use client";

// Halaman Monitoring RAB Admin/Bendahara/Waka/Kepala Sekolah (menu
// Laporan diganti nama 22 Desember 2026) dan Laporan Staf/Guru.
// Cakupan data: Waka bidangnya sendiri (terkunci), Admin/Bendahara/
// Kepala Sekolah semua bidang, Staf/Guru hanya pengajuannya sendiri
// (dijaga RLS database) dan tanpa nominal pagu. Monitoring RAB
// peran non-Staf tidak menampilkan Draft. Cetak per RAB di tiap
// baris, Cetak Semua RAB dan Export Excel mengikuti filter.
// Kolom Aksi (Lihat Rincian + Cetak) menempel di kanan tabel agar
// selalu terlihat untuk semua peran, termasuk Waka yang punya
// kolom Catatan Waka tambahan.
//
// Cetak/export terkunci selama pengajuan/pejabat dimuat. Peringatan
// parsial dari lib data ditampilkan; cetak terkunci bila nama
// pengaju, nama pejabat penanda tangan, atau kegiatan sumber RAB
// Terverifikasi belum lengkap. NBM yang belum diisi tidak mengunci
// cetak: tanda tangan tetap dicetak dengan NBM "-". Total uang yang ditampilkan hanya
// total status Terverifikasi dan diberi label jelas. Riwayat
// laporan dicatat sesudah export berhasil / sesudah afterprint,
// dengan kunci idempotensi stabil per percobaan dan label periode
// ringkas maksimal 60 karakter.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AppShell from "./AppShell";
import KopSekolah from "./KopSekolah";
import {
  LinkCetakPengajuan, buatKunciIdempotensi, ringkasPeriodeLaporan,
} from "./CetakPengajuan";
import { Ikon } from "./icons";
import {
  BadgeStatus, BarisKosong, CariFilter, JudulKartu, Kartu, KartuRingkasan,
  ChipFilter, FilterLembar, PesanError, PesanSukses, PilihFilter, Tabel, kelasTombolKedua,
  kelasTombolUtama, useLabelTabelLayar,
} from "./ui";
import { DAFTAR_BIDANG, DAFTAR_STATUS, DAFTAR_TAHUN_ANGGARAN, TAHUN_ANGGARAN } from "@/lib/data";
import { formatRupiah, formatTanggal, kunciBulanWib } from "@/lib/format";
import { ambilPaguAnggaranTahun, type HasilPagu } from "@/lib/data-pagu";
import { ambilPejabat, labelSumberPengajuan, type DaftarPejabat } from "@/lib/data-pengajuan";
import { catatCetakLaporan, sidikIsiLaporan } from "@/lib/data-laporan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { useProfilLogin } from "@/lib/use-profil";
import {
  detailParameterBolehDibuka, idDariParameter, searchTanpaParameter,
  statusDariParameter,
} from "@/lib/modal-logika";
import type { Bidang, PengajuanRAB, Role, StatusRAB } from "@/lib/types";

/** Nilai lengkap hanya bila terisi sungguhan, bukan "-". */
function terisi(nilai: string | null | undefined): boolean {
  const bersih = nilai?.trim();
  return Boolean(bersih && bersih !== "-");
}

function pejabatLengkap(
  pejabat: DaftarPejabat | null,
  kebutuhan: { kepalaSekolah?: boolean; bendahara?: boolean; wakaBidang?: Bidang },
): string[] {
  const masalah: string[] = [];
  // Nama pejabat wajib terbaca; NBM kosong tidak mengunci cetak.
  if (kebutuhan.kepalaSekolah && !terisi(pejabat?.kepalaSekolah?.nama))
    masalah.push("nama Kepala Sekolah belum lengkap");
  if (kebutuhan.bendahara && !terisi(pejabat?.bendahara?.nama))
    masalah.push("nama Bendahara belum lengkap");
  if (kebutuhan.wakaBidang) {
    const waka = pejabat?.wakaBidang[kebutuhan.wakaBidang];
    if (!terisi(waka?.nama))
      masalah.push(`nama Waka ${kebutuhan.wakaBidang} belum lengkap`);
  }
  return masalah;
}

type StatusPejabat = "memuat" | "siap" | "gagal";

export default function LaporanPage({
  peran, judul, breadcrumb, keterangan, tampilkanBidang = true,
  kolomBidang = "Bidang", tampilkanCatatan = false,
  bolehCetak: bolehCetakProp = true, bolehExport = false,
}: {
  peran: Role; judul: string; breadcrumb: string; keterangan: string;
  tampilkanBidang?: boolean; kolomBidang?: string;
  tampilkanCatatan?: boolean; bolehCetak?: boolean; bolehExport?: boolean;
}) {
  // Whitelist peran cetak di klien: Admin mengelola pengguna dan
  // tidak mencetak laporan RAB, walau prop halaman memintanya.
  const bolehCetak = bolehCetakProp
    && ["Bendahara", "Waka", "Staf/Guru", "Kepala Sekolah"].includes(peran);
  const [periode, setPeriode] = useState("Semua Periode");
  const [tahunAnggaran, setTahunAnggaran] = useState(TAHUN_ANGGARAN);
  const [bidang, setBidang] = useState("Semua Bidang");
  const [status, setStatus] = useState("Semua Status");
  const [cari, setCari] = useState("");
  // Monitoring RAB untuk Admin/Bendahara/Waka/Kepala Sekolah; menu
  // guru tetap Laporan pengajuannya sendiri.
  const monitoring = peran !== "Staf/Guru";
  const [tanggalCetak, setTanggalCetak] = useState("");
  // Data pengajuan asli dari database (RLS membatasi cakupannya per
  // peran). Tahun terpilih diteruskan ke lib; hasil tetap disaring
  // ulang di sini mengikuti semua filter yang tampil.
  const {
    daftar: dataDb, sumber: sumberPengajuan,
    peringatan: peringatanPengajuan = [],
  } = usePengajuan([], tahunAnggaran);
  // usePengajuan mempertahankan data lama selama muat ulang.
  // Penanda ini hanya mengunci aksi saat ganti tahun anggaran;
  // refresh latar karena kembali ke tab tidak mengunci cetak.
  const [memuatUlangPengajuan, setMemuatUlangPengajuan] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);
  // Profil login dari hook bersama: dibaca ulang dari server
  // (periksaSesiLoginHasil) saat halaman dibuka dan saat kembali
  // ke tab, bukan salinan localStorage sekali baca. Nama/NBM/bidang
  // tanda tangan dan kunci bidang Waka mengikuti profil terbaru.
  const profilLogin = useProfilLogin();
  const namaSaya = profilLogin?.nama ?? "-";
  const nbmSaya = profilLogin?.nbm ?? "-";
  const profilSiap = profilLogin !== null;
  const bidangProfil = profilLogin?.bidang
    && (DAFTAR_BIDANG as string[]).includes(profilLogin.bidang)
    ? profilLogin.bidang : undefined;
  const [pejabat, setPejabat] = useState<DaftarPejabat | null>(null);
  const [statusPejabat, setStatusPejabat] = useState<StatusPejabat>("memuat");
  // Penanda data basi: refresh latar yang gagal mempertahankan
  // data lama, dengan keterangan jujur di layar.
  const [basiPejabat, setBasiPejabat] = useState<string | null>(null);
  const [basiPagu, setBasiPagu] = useState<string | null>(null);
  const basi = basiPejabat ?? basiPagu;
  const [detail, setDetail] = useState<PengajuanRAB | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const pemicuDetailRef = useRef<HTMLButtonElement | null>(null);
  const idParameterDikonsumsiRef = useRef(false);
  // Kunci idempotensi tertunda per sidik aksi+isi: retry cetak
  // tidak menimpa kunci retry export (dan sebaliknya).
  const kunciTertundaRef = useRef(new Map<string, string>());
  const nomorPejabatRef = useRef(0);
  const pejabatSiapRef = useRef(false);

  const muatPejabat = useCallback(() => {
    const nomor = ++nomorPejabatRef.current;
    // Refresh latar sesudah data pejabat pernah siap tidak
    // mengembalikan status ke "memuat", jadi Cetak tidak terkunci
    // setiap kembali ke tab; data lama tetap dipakai sampai data
    // baru tiba.
    if (!pejabatSiapRef.current) setStatusPejabat("memuat");
    ambilPejabat().then((p) => {
      if (nomorPejabatRef.current !== nomor) return;
      if (p) {
        pejabatSiapRef.current = true;
        setPejabat(p);
        setStatusPejabat("siap");
        setBasiPejabat(null);
      } else if (!pejabatSiapRef.current) {
        setPejabat(null);
        setStatusPejabat("gagal");
      } else {
        // Refresh gagal: pejabat lama tetap dipakai, diberi
        // penanda basi (bukan diam seolah data terbaru).
        setBasiPejabat(
          "Penyegaran data laporan terakhir gagal; data yang " +
          "tampil adalah data terakhir yang berhasil dibaca dan " +
          "mungkin belum yang terbaru.");
      }
    }).catch(() => {
      if (nomorPejabatRef.current !== nomor) return;
      if (!pejabatSiapRef.current) {
        setPejabat(null);
        setStatusPejabat("gagal");
      } else {
        setBasiPejabat(
          "Penyegaran data laporan terakhir gagal; data yang " +
          "tampil adalah data terakhir yang berhasil dibaca dan " +
          "mungkin belum yang terbaru.");
      }
    });
  }, []);

  useEffect(() => {
    setTanggalCetak(formatTanggal(new Date().toISOString()));
    // Kartu Pengajuan Terverifikasi dashboard membuka halaman
    // ini dengan ?status=Terverifikasi. Draft tidak pernah
    // menjadi filter Monitoring RAB peran non-Staf. Parameter
    // diterapkan sekali lalu dihapus dari URL (parameter ?id=
    // detail dipertahankan), sama seperti Pengajuan RAB guru,
    // supaya pengguna bebas mengganti/reset filter dan muat
    // ulang halaman tidak menghidupkan filter lama.
    const statusParam = statusDariParameter(
      window.location.search, DAFTAR_STATUS,
      monitoring ? ["Draft"] : []);
    if (statusParam) setStatus(statusParam);
    if (new URLSearchParams(window.location.search).has("status")) {
      window.history.replaceState(null, "",
        window.location.pathname
        + searchTanpaParameter(window.location.search, "status"));
    }
    muatPejabat();
    const fokus = () => {
      if (document.visibilityState !== "visible") return;
      // Kembali ke tab: segarkan pejabat di latar tanpa mengunci
      // cetak; data pengajuan lama juga dipertahankan usePengajuan.
      muatPejabat();
    };
    window.addEventListener("focus", fokus);
    document.addEventListener("visibilitychange", fokus);
    const refNomorPejabat = nomorPejabatRef;
    return () => {
      refNomorPejabat.current++;
      window.removeEventListener("focus", fokus);
      document.removeEventListener("visibilitychange", fokus);
    };
  }, [monitoring, muatPejabat]);

  // Data pengajuan baru tiba (referensi daftar berubah) sesudah
  // ganti tahun: kunci muat ulang dibuka.
  useEffect(() => {
    if (sumberPengajuan !== "memuat") setMemuatUlangPengajuan(false);
  }, [dataDb, sumberPengajuan, peringatanPengajuan]);

  useEffect(() => {
    if (monitoring && status === "Draft") setStatus("Semua Status");
  }, [monitoring, status]);

  // Dasar tampilan: Monitoring RAB non-Staf mengecualikan Draft
  // dari daftar, pilihan tahun/periode, total, cetak, dan export.
  const dataDasar = useMemo(
    () => (monitoring ? dataDb.filter((r) => r.status !== "Draft") : dataDb),
    [dataDb, monitoring],
  );

  // Tautan dashboard Bendahara/Kepala Sekolah membuka rincian
  // lewat ?id=<id_rab>. Parameter dikonsumsi sekali lalu dihapus
  // dari URL, supaya sesudah detail ditutup (Tutup/klik
  // latar/Escape) detail tidak terbuka sendiri lagi.
  useEffect(() => {
    if (!monitoring) return;
    const id = idDariParameter(window.location.search, "id");
    const cocok = id ? dataDasar.find((r) => r.idRAB === id) : undefined;
    if (!detailParameterBolehDibuka(
      idParameterDikonsumsiRef.current, id, Boolean(cocok))) return;
    idParameterDikonsumsiRef.current = true;
    window.history.replaceState(null, "",
      window.location.pathname
      + searchTanpaParameter(window.location.search, "id"));
    pemicuDetailRef.current = null;
    setDetail(cocok ?? null);
  }, [monitoring, dataDasar]);

  // Pilihan tahun anggaran dan periode diturunkan dari data nyata
  // yang boleh tampil, bukan daftar terkunci, supaya filter tidak
  // menyesatkan. Periode mengikuti tahun terpilih.
  const daftarTahun = useMemo(
    () => [...new Set([...DAFTAR_TAHUN_ANGGARAN, tahunAnggaran,
      ...dataDasar.map((r) => r.tahunAnggaran).filter(Boolean)])]
      .filter((t) => t !== "Semua Tahun Anggaran").sort().reverse(),
    [dataDasar, tahunAnggaran],
  );
  const daftarPeriode = useMemo(() => {
    const bulan = [...new Set(dataDasar
      .filter((r) => tahunAnggaran === "Semua Tahun Anggaran"
        || r.tahunAnggaran === tahunAnggaran)
      .map((r) => kunciBulanWib(r.tanggalPengajuan))
      .filter((b) => /^\d{4}-\d{2}$/.test(b)))].sort().reverse();
    return bulan.map((b) => ({
      nilai: b,
      label: new Date(`${b}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" }),
      labelSingkat: new Date(`${b}-01T00:00:00`).toLocaleDateString("id-ID", { month: "short", year: "numeric" }),
    }));
  }, [dataDasar, tahunAnggaran]);

  useEffect(() => {
    if (periode !== "Semua Periode" && sumberPengajuan === "supabase"
      && !memuatUlangPengajuan
      && !daftarPeriode.some((p) => p.nilai === periode)) {
      setPeriode("Semua Periode");
    }
  }, [periode, daftarPeriode, sumberPengajuan, memuatUlangPengajuan]);

  // Sisa pagu mengikuti tahun terpilih (atau semua tahun pada
  // filter), bukan tahun berjalan. Guru tidak membaca nominal pagu
  // sama sekali di halaman ini.
  const kunciTahunPagu = peran === "Staf/Guru"
    ? "staf-guru"
    : tahunAnggaran === "Semua Tahun Anggaran"
      ? `semua:${daftarTahun.join(",")}`
      : tahunAnggaran;
  const [hasilPagu, setHasilPagu] = useState<HasilPagu & { kunci: string }>(
    { daftar: [], sumber: "memuat", kunci: "" });
  const nomorPaguRef = useRef(0);
  const paguPernahSiapRef = useRef(false);
  useEffect(() => {
    if (peran === "Staf/Guru") {
      setHasilPagu({ daftar: [], sumber: "supabase", kunci: kunciTahunPagu });
      return;
    }
    const tahunDimuat = tahunAnggaran === "Semua Tahun Anggaran"
      ? daftarTahun : [tahunAnggaran];
    const muatPagu = () => {
      const nomor = ++nomorPaguRef.current;
      // Refresh latar tahun yang sama mempertahankan pagu lama dan
      // tidak mengunci cetak; status memuat hanya untuk muatan
      // pertama/ganti tahun.
      setHasilPagu((h) => h.kunci === kunciTahunPagu
        && h.sumber === "supabase" ? h : { ...h, sumber: "memuat" });
      Promise.all(tahunDimuat.map((t) => ambilPaguAnggaranTahun(t)))
        .then((semua) => {
          if (nomorPaguRef.current !== nomor) return;
          const unik = new Map<string, HasilPagu["daftar"][number]>();
          for (const h of semua) {
            for (const p of h.daftar) {
              unik.set(`${p.idPagu}|${p.tahunAnggaran}|${p.bidang}`, p);
            }
          }
          const berhasil = semua.every((h) => h.sumber === "supabase");
          if (berhasil) {
            paguPernahSiapRef.current = true;
            setBasiPagu(null);
          } else if (paguPernahSiapRef.current) setBasiPagu((lamaBasi) => lamaBasi
            ?? "Penyegaran data laporan terakhir gagal; data yang "
              + "tampil adalah data terakhir yang berhasil dibaca "
              + "dan mungkin belum yang terbaru.");
          setHasilPagu((lama) => !berhasil
            && lama.kunci === kunciTahunPagu && lama.sumber === "supabase"
            ? lama
            : {
                daftar: [...unik.values()],
                sumber: berhasil ? "supabase" : "dummy",
                kunci: kunciTahunPagu,
              });
        })
        .catch(() => {
          if (nomorPaguRef.current !== nomor) return;
          if (paguPernahSiapRef.current) setBasiPagu((lamaBasi) => lamaBasi
            ?? "Penyegaran data laporan terakhir gagal; data yang "
              + "tampil adalah data terakhir yang berhasil dibaca "
              + "dan mungkin belum yang terbaru.");
          setHasilPagu((lama) => lama.kunci === kunciTahunPagu
            && lama.sumber === "supabase"
            ? lama
            : { daftar: [], sumber: "dummy", kunci: kunciTahunPagu });
        });
    };
    muatPagu();
    const fokus = () => {
      if (document.visibilityState === "visible") muatPagu();
    };
    window.addEventListener("focus", fokus);
    document.addEventListener("visibilitychange", fokus);
    const refNomorPagu = nomorPaguRef;
    return () => {
      refNomorPagu.current++;
      window.removeEventListener("focus", fokus);
      document.removeEventListener("visibilitychange", fokus);
    };
    // daftarTahun diringkas ke kunciTahunPagu agar effect tidak
    // berputar setiap referensi array berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peran, tahunAnggaran, kunciTahunPagu]);
  const daftarPagu = hasilPagu.daftar;
  const sumberPagu = hasilPagu.sumber;
  const paguSesuaiTahun = hasilPagu.kunci === kunciTahunPagu;

  // Dasar hitungan kartu status: semua filter selain status, agar
  // jumlah Diajukan/Terverifikasi/Revisi/Ditolak/Ditarik Pengaju
  // tetap terlihat dan bisa diklik untuk berganti filter.
  const dasarKartuStatus = useMemo(() => {
    const kataCari = cari.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return dataDasar.filter((r) => {
      // Waka terkunci bidangnya sendiri walau filter bidang tidak
      // ditampilkan sebagai pilihan bebas.
      if (peran === "Waka" && bidangProfil && r.bidang !== bidangProfil)
        return false;
      if (bidang !== "Semua Bidang" && r.bidang !== bidang) return false;
      if (tahunAnggaran !== "Semua Tahun Anggaran"
        && r.tahunAnggaran !== tahunAnggaran) return false;
      if (periode !== "Semua Periode"
        && kunciBulanWib(r.tanggalPengajuan) !== periode) return false;
      if (kataCari.length > 0) {
        // Pencarian mencakup kode, judul, pengaju, dan kegiatan
        // sumber anggaran (beserta semesternya).
        const teks = [
          r.kodeRAB, r.judulKegiatan, r.pengaju, r.bidang,
          r.kegiatanSumber ?? "", r.semesterKegiatanSumber ?? "",
        ].join(" ").toLowerCase();
        if (!kataCari.every((kata) => teks.includes(kata))) return false;
      }
      return true;
    });
  }, [dataDasar, bidang, periode, tahunAnggaran, cari, peran, bidangProfil]);
  const hasil = useMemo(
    () => status === "Semua Status"
      ? dasarKartuStatus
      : dasarKartuStatus.filter((r) => r.status === status),
    [dasarKartuStatus, status],
  );
  const jumlahStatus = (statusRAB: StatusRAB) =>
    dasarKartuStatus.filter((r) => r.status === statusRAB).length;

  const labelPeriode = periode === "Semua Periode"
    ? periode
    : daftarPeriode.find((p) => p.nilai === periode)?.label ?? periode;
  const labelPeriodeSingkat = periode === "Semua Periode"
    ? "Semua Periode"
    : daftarPeriode.find((p) => p.nilai === periode)?.labelSingkat ?? periode;
  const labelTahun = tahunAnggaran === "Semua Tahun Anggaran"
    ? "Semua Tahun Anggaran" : `Tahun Anggaran ${tahunAnggaran}`;

  // Total uang hanya dari status Terverifikasi hasil filter.
  const totalTerverifikasi = hasil
    .filter((r) => r.status === "Terverifikasi")
    .reduce((s, r) => s + r.totalBiaya, 0);

  const bidangUnikHasil = [...new Set(hasil.map((r) => r.bidang))];
  const bidangCetak: Bidang | undefined =
    bidang !== "Semua Bidang" ? bidang as Bidang
    : peran === "Waka"
      ? (bidangProfil as Bidang | undefined)
        ?? (bidangUnikHasil.length === 1 ? bidangUnikHasil[0] : undefined)
      : undefined;
  const cakupan =
    peran === "Staf/Guru" ? "Pengajuan Saya"
    : bidangCetak ? `Bidang ${bidangCetak}`
    : peran === "Waka" ? "Bidang Anda"
    : "Semua Bidang";

  const sisaPagu = daftarPagu
    .filter((p) => p.statusPagu === "Disetujui"
      && (tahunAnggaran === "Semua Tahun Anggaran"
        || p.tahunAnggaran === tahunAnggaran)
      && (!bidangCetak || p.bidang === bidangCetak))
    .reduce((total, p) => total + p.sisaPagu, 0);

  // --- Kelengkapan wajib dan kunci aksi ---------------------------
  const memuatPengajuan = sumberPengajuan === "memuat" || memuatUlangPengajuan;
  const masalahData: string[] = [];
  if (memuatPengajuan) masalahData.push("data pengajuan masih dimuat");
  else if (sumberPengajuan !== "supabase")
    masalahData.push("data pengajuan belum bisa dibaca dari database");
  if (statusPejabat === "memuat") masalahData.push("data pejabat masih dimuat");
  if (!profilSiap) masalahData.push("profil login masih dimuat");

  const masalahBaris: string[] = [];
  if (hasil.some((r) => !terisi(r.pengaju)))
    masalahBaris.push("nama pengaju pada hasil filter belum lengkap");
  if (hasil.some((r) => r.status === "Terverifikasi"
    && (!terisi(r.kegiatanSumber) || !r.semesterKegiatanSumber)))
    masalahBaris.push("kegiatan sumber anggaran RAB Terverifikasi pada hasil filter belum lengkap");

  const masalahPejabatCetak: string[] = [];
  if (statusPejabat === "gagal") {
    masalahPejabatCetak.push("nama pejabat penanda tangan belum terbaca");
  } else if (statusPejabat === "siap") {
    if (peran === "Waka") {
      if (!bidangCetak) masalahPejabatCetak.push("bidang Waka belum terbaca");
      else masalahPejabatCetak.push(...pejabatLengkap(pejabat,
        { bendahara: true, wakaBidang: bidangCetak }));
    } else if (peran === "Staf/Guru") {
      masalahPejabatCetak.push(...pejabatLengkap(pejabat, { bendahara: true }));
      if (profilSiap && !terisi(namaSaya))
        masalahPejabatCetak.push("nama pengaju (profil Anda) belum lengkap");
    } else {
      masalahPejabatCetak.push(...pejabatLengkap(pejabat,
        { kepalaSekolah: true, bendahara: true }));
    }
  }

  const masalahPaguCetak: string[] = [];
  if (peran !== "Staf/Guru") {
    if (sumberPagu === "memuat" || !paguSesuaiTahun)
      masalahPaguCetak.push(`sisa pagu ${labelTahun} masih dimuat`);
    else if (sumberPagu !== "supabase")
      masalahPaguCetak.push(`sisa pagu ${labelTahun} belum bisa dibaca dari database`);
  }

  const masalahExport = [
    ...masalahData, ...masalahBaris,
    ...(peran === "Waka" && profilSiap && !bidangCetak
      ? ["bidang Waka belum terbaca"] : []),
  ];
  const masalahCetak = [
    ...masalahData, ...masalahBaris,
    ...masalahPejabatCetak, ...masalahPaguCetak,
  ];
  const dataSiapCetak = masalahCetak.length === 0;
  const siapCetak = dataSiapCetak && !sibuk;
  const siapExport = masalahExport.length === 0 && !sibuk;
  const alasanCetak = masalahCetak.length > 0
    ? `Cetak terkunci: ${masalahCetak.join("; ")}.`
    : sibuk ? "Aksi laporan sedang berjalan." : undefined;
  const alasanExport = masalahExport.length > 0
    ? `Export terkunci: ${masalahExport.join("; ")}.`
    : sibuk ? "Aksi laporan sedang berjalan." : undefined;

  // Alasan kunci cetak per baris (dokumen satu pengajuan): nama
  // pejabat yang wajib lengkap adalah Kepala Sekolah, Waka bidang
  // tujuan baris itu, Bendahara, dan pengajunya sendiri. NBM yang
  // belum diisi tidak mengunci tombol Cetak.
  const alasanCetakBaris = (r: PengajuanRAB): string | undefined => {
    const masalah: string[] = [];
    if (memuatPengajuan) masalah.push("data pengajuan masih dimuat");
    else if (sumberPengajuan !== "supabase")
      masalah.push("data pengajuan belum bisa dibaca dari database");
    if (statusPejabat === "memuat") masalah.push("data pejabat masih dimuat");
    else if (statusPejabat === "gagal")
      masalah.push("nama pejabat belum terbaca");
    else masalah.push(...pejabatLengkap(pejabat,
      { kepalaSekolah: true, bendahara: true, wakaBidang: r.bidang }));
    if (!terisi(r.pengaju))
      masalah.push("nama pengaju belum lengkap");
    if (r.status === "Terverifikasi"
      && (!terisi(r.kegiatanSumber) || !r.semesterKegiatanSumber))
      masalah.push("kegiatan sumber anggaran belum lengkap");
    return masalah.length > 0 ? `Cetak terkunci: ${masalah.join("; ")}.` : undefined;
  };

  // --- Riwayat sesudah aksi berhasil ------------------------------
  const konteksAksi = (jenisLaporan: string) => {
    // Sidik dari isi lengkap yang tercetak/terexport: seluruh
    // field baris hasil filter (termasuk rincian item), filter,
    // total, sisa pagu, dan pejabat penanda tangan. Perubahan isi
    // apa pun adalah aksi baru; retry isi sama memakai kunci sama.
    const sidik = sidikIsiLaporan({
      jenisLaporan, peran, cakupan, tahunAnggaran, periode, status,
      bidang, cari: cari.trim().toLowerCase(),
      hasil,
      totalTerverifikasi,
      sisaPagu: peran === "Staf/Guru" ? null : sisaPagu,
      pejabat,
      namaSaya, nbmSaya,
    });
    const labelRingkas = [
      tahunAnggaran === "Semua Tahun Anggaran" ? "Semua TA" : tahunAnggaran,
      peran === "Staf/Guru" ? "Saya" : bidangCetak ?? "Semua Bidang",
      status === "Semua Status" ? "Semua Status" : status,
      labelPeriodeSingkat,
      `${hasil.length} RAB`,
    ].join("|");
    return {
      jenisLaporan,
      sidik,
      periode: ringkasPeriodeLaporan(labelRingkas, sidik),
    };
  };
  const kunciUntuk = (sidik: string): string => {
    if (!kunciTertundaRef.current.has(sidik)) {
      kunciTertundaRef.current.set(sidik, buatKunciIdempotensi());
    }
    return kunciTertundaRef.current.get(sidik) as string;
  };
  const catatSesudah = async (
    konteks: ReturnType<typeof konteksAksi>, kunci: string, aksi: string,
  ) => {
    const tercatat = await catatCetakLaporan({
      idRAB: null,
      jenisLaporan: konteks.jenisLaporan,
      periode: konteks.periode,
      kunciIdempotensi: kunci,
    });
    if (tercatat) {
      if (kunciTertundaRef.current.get(konteks.sidik) === kunci)
        kunciTertundaRef.current.delete(konteks.sidik);
      // afterprint juga terpicu saat dialog dibatalkan, jadi
      // cetak dilabeli "dialog cetak ditutup", bukan selesai.
      setPesanSukses(aksi === "Cetak rekap"
        ? "Dialog cetak ditutup dan riwayat laporan tercatat."
        : `${aksi} selesai dan riwayat laporan tercatat.`);
    } else {
      // Kunci dipertahankan agar percobaan berikutnya memakai kunci
      // yang sama dan riwayat tidak dobel.
      setPesanError(
        (aksi === "Cetak rekap"
          ? "Dialog cetak ditutup, tetapi riwayat laporan gagal dicatat. "
          : `${aksi} sudah selesai, tetapi riwayat laporan gagal dicatat. `) +
        "Coba lagi; pencatatan memakai kunci idempotensi yang sama.");
    }
  };

  const exportExcel = async () => {
    if (!siapExport) {
      setPesanSukses(null);
      setPesanError(alasanExport ?? "Export terkunci.");
      return;
    }
    const konteks = konteksAksi(monitoring
      ? "Export Excel Monitoring RAB"
      : "Export Excel Rekapitulasi Pengajuan RAB");
    const kunci = kunciUntuk(konteks.sidik);
    setSibuk(true); setPesanError(null); setPesanSukses(null);
    try {
      const { unduhExcelLaporan } = await import("@/lib/export-excel");
      const cakupanFile =
        peran === "Waka" ? `Waka_${(bidangCetak ?? "Bidang").replaceAll(" ", "_")}`
        : peran === "Staf/Guru" ? "Staf_Guru"
        : bidangCetak ? `Bidang_${bidangCetak.replaceAll(" ", "_")}`
        : "Semua_Bidang";
      const akhiranStatus = status === "Semua Status" ? "" : `_${status.replaceAll(" ", "_")}`;
      const akhiranTahun = tahunAnggaran === "Semua Tahun Anggaran"
        ? "Semua_Tahun" : tahunAnggaran.replace("/", "-");
      const akhiranPeriode = periode === "Semua Periode"
        ? "" : `_${periode}`;
      await unduhExcelLaporan(hasil,
        `${monitoring ? "Monitoring_RAB" : "Laporan_RAB"}_${cakupanFile}_${akhiranTahun}${akhiranStatus}${akhiranPeriode}.xlsx`);
    } catch {
      setPesanError("Export Excel gagal dibuat; riwayat tidak dicatat.");
      setSibuk(false);
      return;
    }
    // Riwayat dicatat hanya sesudah file berhasil diunduh.
    try {
      await catatSesudah(konteks, kunci, "Export Excel");
    } finally {
      setSibuk(false);
    }
  };

  const cetakRekap = () => {
    if (!siapCetak) {
      setPesanSukses(null);
      setPesanError(alasanCetak ?? "Cetak terkunci.");
      return;
    }
    const konteks = konteksAksi(monitoring
      ? "Monitoring RAB Rekapitulasi Pengajuan"
      : "Laporan Rekapitulasi Pengajuan RAB");
    const kunci = kunciUntuk(konteks.sidik);
    setSibuk(true); setPesanError(null); setPesanSukses(null);
    // Tanggal tanda tangan dihitung saat tombol cetak ditekan,
    // bukan saat halaman pertama dibuka (halaman bisa terbuka
    // melewati tengah malam).
    setTanggalCetak(formatTanggal(new Date().toISOString()));
    let selesai = false;
    const sesudahCetak = () => {
      if (selesai) return;
      selesai = true;
      window.removeEventListener("afterprint", sesudahCetak);
      // Riwayat dicatat sesudah dialog cetak selesai (afterprint).
      void catatSesudah(konteks, kunci, "Cetak rekap")
        .finally(() => setSibuk(false));
    };
    window.addEventListener("afterprint", sesudahCetak);
    try {
      // Beri kesempatan tanggal tanda tangan ter-render dulu.
      requestAnimationFrame(() => {
        try { window.print(); } catch {
          selesai = true;
          window.removeEventListener("afterprint", sesudahCetak);
          setSibuk(false);
          setPesanError("Dialog cetak gagal dibuka; riwayat tidak dicatat.");
        }
      });
    } catch {
      selesai = true;
      window.removeEventListener("afterprint", sesudahCetak);
      setSibuk(false);
      setPesanError("Dialog cetak gagal dibuka; riwayat tidak dicatat.");
    }
  };

  const dariLaporan =
    peran === "Admin" ? "admin-laporan"
    : peran === "Bendahara" ? "bendahara-laporan"
    : peran === "Waka" ? "waka-laporan"
    : peran === "Staf/Guru" ? "staf-laporan"
    : "kepala-sekolah-laporan";

  const opsiStatus = monitoring
    ? DAFTAR_STATUS.filter((s) => s !== "Draft") : DAFTAR_STATUS;
  const kolom = [
    "Kode RAB", "Judul Kegiatan",
    ...(tampilkanBidang ? [kolomBidang] : []),
    ...(peran === "Staf/Guru" ? [] : ["Pengaju"]),
    "Kegiatan Sumber", "Tanggal", "Total Biaya", "Status",
    ...(tampilkanCatatan ? ["Catatan Waka"] : []),
    ...(bolehCetak ? ["Aksi"] : []),
  ];

  const tandaTanganCetak =
    peran === "Waka"
      ? [
          { peran: "Mengetahui,", jabatan: `WAKA ${bidangCetak ?? ""}`, nama: (bidangCetak ? pejabat?.wakaBidang[bidangCetak]?.nama : undefined) ?? "-", nbm: (bidangCetak ? pejabat?.wakaBidang[bidangCetak]?.nbm : undefined) ?? "-" },
          { peran: `Pekanbaru, ${tanggalCetak}`, jabatan: "Bendahara", nama: pejabat?.bendahara?.nama ?? "-", nbm: pejabat?.bendahara?.nbm ?? "-" },
        ]
      : peran === "Staf/Guru"
        ? [
            { peran: "Mengajukan,", jabatan: "Pengaju", nama: namaSaya, nbm: nbmSaya },
            { peran: `Pekanbaru, ${tanggalCetak}`, jabatan: "Bendahara", nama: pejabat?.bendahara?.nama ?? "-", nbm: pejabat?.bendahara?.nbm ?? "-" },
          ]
        : [
            { peran: "Mengetahui,", jabatan: "Kepala Sekolah", nama: pejabat?.kepalaSekolah?.nama ?? "-", nbm: pejabat?.kepalaSekolah?.nbm ?? "-" },
            { peran: `Pekanbaru, ${tanggalCetak}`, jabatan: "Bendahara", nama: pejabat?.bendahara?.nama ?? "-", nbm: pejabat?.bendahara?.nbm ?? "-" },
          ];
  const metaCetak: [string, string][] = [
    ["Periode", labelPeriode],
    ["Jumlah Pengajuan", `${hasil.length} pengajuan`],
    ["Status", status],
    ["Total Biaya Terverifikasi", formatRupiah(totalTerverifikasi)],
    ["Bidang / Waka Tujuan", bidangCetak ?? "Semua Bidang"],
    // Sisa pagu hanya mengikuti cakupan bidang + tahun anggaran
    // (pagu tidak punya periode/status/pencarian); labelnya
    // menyebut cakupan itu supaya tidak terbaca mengikuti semua
    // filter baris pengajuan.
    ...(peran === "Staf/Guru" ? [] : [[
      `Total Sisa Pagu (${cakupan}, ${labelTahun}; tidak mengikuti filter periode/status/pencarian)`,
      formatRupiah(sisaPagu)] as [string, string]]),
  ];

  // --- Modal Lihat Rincian: Escape, fokus, scroll lock ------------
  const bukaDetail = (r: PengajuanRAB, pemicu: HTMLButtonElement) => {
    pemicuDetailRef.current = pemicu;
    setDetail(r);
  };
  const tutupDetail = useCallback(() => setDetail(null), []);
  const detailTampil = detail
    ? dataDasar.find((r) => r.idRAB === detail.idRAB) ?? null
    : null;
  const detailId = detailTampil?.idRAB;
  useEffect(() => {
    if (!detailId) return;
    const pemicu = pemicuDetailRef.current;
    const overflowSemula = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const modal = modalRef.current;
    const fokusAwal = modal?.querySelector<HTMLElement>("[data-fokus-awal]")
      ?? modal;
    fokusAwal?.focus();
    const tanganiTombol = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        tutupDetail();
        return;
      }
      if (e.key !== "Tab" || !modal) return;
      const bisaFokus = [...modal.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), '
        + 'select:not([disabled]), textarea:not([disabled]), '
        + '[tabindex]:not([tabindex="-1"])',
      )].filter((el) => el.offsetParent !== null);
      if (bisaFokus.length === 0) {
        e.preventDefault();
        modal.focus();
        return;
      }
      const pertama = bisaFokus[0];
      const terakhir = bisaFokus[bisaFokus.length - 1];
      if (e.shiftKey && document.activeElement === pertama) {
        e.preventDefault();
        terakhir.focus();
      } else if (!e.shiftKey && document.activeElement === terakhir) {
        e.preventDefault();
        pertama.focus();
      } else if (!modal.contains(document.activeElement)) {
        e.preventDefault();
        pertama.focus();
      }
    };
    document.addEventListener("keydown", tanganiTombol);
    return () => {
      document.removeEventListener("keydown", tanganiTombol);
      document.body.style.overflow = overflowSemula;
      // Fokus kembali ke tombol Lihat Rincian yang membuka modal.
      if (pemicu?.isConnected) pemicu.focus();
    };
  }, [detailId, tutupDetail]);

  const gantiTahun = (tahun: string) => {
    if (tahun === tahunAnggaran) return;
    setMemuatUlangPengajuan(true);
    setPeriode("Semua Periode");
    setTahunAnggaran(tahun);
  };

  const nilaiKartu = (nilai: string) =>
    memuatPengajuan ? "Memuat…"
    : sumberPengajuan !== "supabase" ? "—" : nilai;
  const pesanKosong = memuatPengajuan
    ? "Memuat pengajuan dari database…"
    : sumberPengajuan !== "supabase"
      ? "Data pengajuan belum bisa dibaca dari database. Muat ulang halaman atau hubungi Admin."
      : monitoring
        ? "Tidak ada pengajuan non-Draft yang cocok dengan filter."
        : "Tidak ada pengajuan Anda yang cocok dengan filter.";
  const peringatanTampil = [...new Set([
    ...peringatanPengajuan,
    ...masalahCetak.map((m) => `Cetak terkunci: ${m}.`),
    ...masalahExport
      .filter((m) => !masalahCetak.includes(m))
      .map((m) => `Export terkunci: ${m}.`),
  ])];

  const refLabelTabel = useLabelTabelLayar<HTMLDivElement>();
  return (
    <AppShell peran={peran} judul={judul} breadcrumb={breadcrumb}>
      {bolehCetak && dataSiapCetak ? (
        <section className="lembar-laporan hidden bg-white text-black print:block">
          <KopSekolah />
          <div className="mt-7 text-center">
            <h2 className="text-[19px] font-extrabold uppercase tracking-wide">
              Laporan Rekapitulasi Pengajuan RAB
            </h2>
            <p className="mt-1.5 text-[13.5px] font-bold text-[#333]">
              {cakupan} — {labelTahun}
            </p>
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-x-12 gap-y-2 text-[13.5px]">
            {metaCetak.map(([label, nilai]) => (
              <div key={label} className="flex gap-2">
                <dt className="w-44 shrink-0 font-bold">{label}</dt>
                <dd>: {nilai}</dd>
              </div>
            ))}
          </dl>
          <table className="tabel-data mt-6 w-full border-collapse text-[12.5px] text-black">
            <thead>
              <tr className="bg-white text-left">
                {["No", "Kode RAB", "Judul Kegiatan", "Pengaju", "Bidang / Waka Tujuan", "Kegiatan Sumber", "Tanggal", "Status", "Total Biaya"].map((h) => (
                  <th key={h} className={`border border-black px-2.5 py-2.5 font-bold uppercase tracking-wide ${h === "No" ? "text-center" : ""} ${h === "Total Biaya" ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {hasil.map((r, i) => (
                <tr key={r.idRAB} className="bg-white">
                  <td className="border border-black px-2.5 py-2.5 text-center">{i + 1}</td>
                  <td className="whitespace-nowrap border border-black px-2.5 py-2.5">{r.kodeRAB}</td>
                  <td className="border border-black px-2.5 py-2.5">{r.judulKegiatan}</td>
                  <td className="border border-black px-2.5 py-2.5">{r.pengaju}</td>
                  <td className="border border-black px-2.5 py-2.5">{r.bidang}</td>
                  <td className="border border-black px-2.5 py-2.5">{r.kegiatanSumber ? `${r.kegiatanSumber} (${r.semesterKegiatanSumber ?? "-"})` : "-"}</td>
                  <td className="whitespace-nowrap border border-black px-2.5 py-2.5">{formatTanggal(r.tanggalPengajuan)}</td>
                  <td className="border border-black px-2.5 py-2.5 font-extrabold uppercase tracking-wide">{r.status}</td>
                  <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">{formatRupiah(r.totalBiaya)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-white font-extrabold uppercase">
                <td colSpan={8} className="border border-black px-2.5 py-2.5 text-right">
                  Total Biaya Terverifikasi (hanya status Terverifikasi)
                </td>
                <td className="whitespace-nowrap border border-black px-2.5 py-2.5 text-right tabular-nums">
                  {formatRupiah(totalTerverifikasi)}
                </td>
              </tr>
            </tfoot>
          </table>
          <div className="mx-10 mt-10 grid grid-cols-2 gap-16 text-center text-[12.5px]">
            {tandaTanganCetak.map((t) => (
              <div key={t.jabatan}>
                <p>{t.peran}</p>
                <p>{t.jabatan}</p>
                <div className="h-[72px]" />
                <p className="font-bold underline">{t.nama}</p>
                <p className="mt-0.5">NBM. {t.nbm}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <div className="no-print space-y-6">
      <p className="-mt-2 text-sm text-[#5F7166]">
        {keterangan} — {memuatPengajuan
          ? "Memuat data pengajuan dari database…"
          : labelSumberPengajuan(sumberPengajuan)}
        {statusPejabat === "memuat" ? " Memuat pejabat penanda tangan…" : ""}
      </p>
      {basi ? (
        <div role="status" className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]">
          {basi}
        </div>
      ) : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}
      {pesanSukses ? <PesanSukses pesan={pesanSukses} /> : null}
      {peringatanTampil.length > 0 ? (
        <div role="alert" className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]">
          <p>Peringatan data laporan:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {peringatanTampil.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
      ) : null}

      {monitoring ? (
        <div className="no-print grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
          <KartuRingkasan label="Total Pengajuan Tampil" nilai={nilaiKartu(`${hasil.length} RAB`)} ikon="file" indeksWarna={3}
            keterangan="Draft tidak ditampilkan di Monitoring RAB" />
          <KartuRingkasan label="Total Biaya Terverifikasi" nilai={nilaiKartu(formatRupiah(totalTerverifikasi))} ikon="chart" indeksWarna={1}
            keterangan="Hanya status Terverifikasi dari hasil filter" />
          <KartuRingkasan label="Semua Status" nilai={nilaiKartu(`${dasarKartuStatus.length} pengajuan`)}
            ikon="file" indeksWarna={1} aktif={status === "Semua Status"}
            teksKlik={status === "Semua Status" ? "Filter aktif" : "Tampilkan semua ›"}
            onClick={() => setStatus("Semua Status")} />
          <KartuRingkasan label="Diajukan" nilai={nilaiKartu(`${jumlahStatus("Diajukan")} pengajuan`)}
            ikon="clock" indeksWarna={2} aktif={status === "Diajukan"}
            teksKlik={status === "Diajukan" ? "Filter aktif" : "Filter status ini ›"}
            onClick={() => setStatus("Diajukan")} />
          <KartuRingkasan label="Terverifikasi" nilai={nilaiKartu(`${jumlahStatus("Terverifikasi")} pengajuan`)}
            ikon="check" indeksWarna={0} aktif={status === "Terverifikasi"}
            teksKlik={status === "Terverifikasi" ? "Filter aktif" : "Filter status ini ›"}
            onClick={() => setStatus("Terverifikasi")} />
          <KartuRingkasan label="Revisi" nilai={nilaiKartu(`${jumlahStatus("Revisi")} pengajuan`)}
            ikon="refresh" indeksWarna={5} aktif={status === "Revisi"}
            teksKlik={status === "Revisi" ? "Filter aktif" : "Filter status ini ›"}
            onClick={() => setStatus("Revisi")} />
          <KartuRingkasan label="Ditolak" nilai={nilaiKartu(`${jumlahStatus("Ditolak")} pengajuan`)}
            ikon="x" indeksWarna={4} aktif={status === "Ditolak"}
            teksKlik={status === "Ditolak" ? "Filter aktif" : "Filter status ini ›"}
            onClick={() => setStatus("Ditolak")} />
          <KartuRingkasan label="Ditarik Pengaju" nilai={nilaiKartu(`${jumlahStatus("Ditarik Pengaju")} pengajuan`)}
            ikon="back" indeksWarna={3} aktif={status === "Ditarik Pengaju"}
            teksKlik={status === "Ditarik Pengaju" ? "Filter aktif" : "Filter status ini ›"}
            onClick={() => setStatus("Ditarik Pengaju")} />
        </div>
      ) : (
        <>
          <Kartu className="no-print">
            <JudulKartu judul="Filter Laporan" keterangan="Saring laporan berdasarkan periode, tahun anggaran, bidang, status, dan pencarian." />
            <div className="flex flex-wrap items-end gap-4">
              <CariFilter label="Cari Kode/Judul/Pengaju/Sumber" nilai={cari} onChange={setCari}
                placeholder="Kode, judul, pengaju, kegiatan sumber…" />
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold text-[#0F2E24]">Periode</span>
                <select value={periode} onChange={(e) => setPeriode(e.target.value)}
                  className="h-[42px] rounded-xl border border-[#DCE8DF] bg-white px-3 text-sm outline-none focus:border-[#0B6B4F]">
                  <option value="Semua Periode">Semua Periode</option>
                  {daftarPeriode.map((p) => <option key={p.nilai} value={p.nilai}>{p.label}</option>)}
                </select>
              </label>
              <PilihFilter label="Tahun Anggaran" nilai={tahunAnggaran} onChange={gantiTahun}
                opsi={["Semua Tahun Anggaran", ...daftarTahun]} />
              {tampilkanBidang ? (
                <PilihFilter label={kolomBidang} nilai={bidang} onChange={setBidang}
                  opsi={["Semua Bidang", ...DAFTAR_BIDANG]} />
              ) : null}
              <PilihFilter label="Status" nilai={status} onChange={setStatus}
                opsi={["Semua Status", ...opsiStatus]} />
            </div>
          </Kartu>
          <div className="no-print grid grid-cols-2 gap-3 sm:gap-5 sm:grid-cols-3">
            <KartuRingkasan label="Jumlah Pengajuan" nilai={nilaiKartu(String(hasil.length))} ikon="file" indeksWarna={1} />
            <KartuRingkasan label="Total Biaya Terverifikasi" nilai={nilaiKartu(formatRupiah(totalTerverifikasi))} ikon="check" indeksWarna={0}
              keterangan="Hanya status Terverifikasi dari hasil filter" />
          </div>
        </>
      )}

      <Kartu className="print:border-0 print:p-0 print:shadow-none">
        <JudulKartu judul={monitoring ? "Daftar RAB yang Sudah Diajukan" : "Daftar Laporan Pengajuan RAB"}
          keterangan={monitoring
            ? peran === "Waka"
              ? `Waka hanya melihat RAB bidangnya sendiri (${bidangProfil ?? "bidang Anda"}), tanpa Draft. Cetak Semua RAB dan Export Excel mengikuti filter.`
              : "Semua bidang, tanpa Draft. Cetak Semua RAB dan Export Excel mengikuti filter."
            : `${labelTahun} — SMK Muhammadiyah 3 Terpadu Pekanbaru`}
          kanan={
            bolehCetak || bolehExport ? (
              <div className="no-print flex w-full flex-wrap gap-2 sm:w-auto [&>button]:flex-1 sm:[&>button]:flex-none">
                {bolehCetak ? (
                  <button type="button" onClick={cetakRekap} disabled={!siapCetak}
                    title={alasanCetak}
                    aria-label={monitoring ? "Cetak semua RAB hasil filter" : "Cetak PDF rekapitulasi pengajuan RAB hasil filter"}
                    className={kelasTombolUtama}>
                    <Ikon nama="printer" className="h-[18px] w-[18px]" /> {monitoring ? "Cetak Semua RAB" : "Cetak PDF"}
                  </button>
                ) : null}
                {bolehExport ? (
                  <button type="button" onClick={() => void exportExcel()} disabled={!siapExport}
                    title={alasanExport}
                    aria-label="Export Excel pengajuan RAB hasil filter"
                    className={kelasTombolKedua}>
                    <Ikon nama="download" className="h-[18px] w-[18px]" /> Export Excel
                  </button>
                ) : null}
              </div>
            ) : (
              <span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">Hanya Melihat</span>
            )
          } />
        {monitoring ? (
          <>
            <div className="filter-chip no-print mb-3 md:hidden" role="group" aria-label="Filter status">
              {["Semua Status", ...opsiStatus].map((s) => (
                <ChipFilter key={s} label={s === "Semua Status" ? "Semua" : s}
                  aktif={status === s} onClick={() => setStatus(s)} />
              ))}
            </div>
            <div ref={refLabelTabel} className="no-print mb-4">
              <CariFilter label="Cari Kode/Judul/Pengaju/Sumber" nilai={cari} onChange={setCari}
                placeholder="Kode, judul, pengaju, kegiatan sumber…" />
              <div className="mt-3">
              <FilterLembar labelTombol="Filter Monitoring">
              <PilihFilter label="Status" nilai={status} onChange={setStatus}
                opsi={["Semua Status", ...opsiStatus]} />
              {peran === "Waka" ? (
                <PilihFilter label="Bidang / Waka" nilai={bidangProfil ?? "Bidang Anda"}
                  onChange={() => undefined} nonaktif
                  opsi={[bidangProfil ?? "Bidang Anda"]} />
              ) : (
                <PilihFilter label="Bidang / Waka" nilai={bidang} onChange={setBidang}
                  opsi={["Semua Bidang", ...DAFTAR_BIDANG]} />
              )}
              <PilihFilter label="Tahun Anggaran" nilai={tahunAnggaran} onChange={gantiTahun}
                opsi={["Semua Tahun Anggaran", ...daftarTahun]} />
              <label className="block min-w-[170px] flex-1">
                <span className="mb-1.5 block text-[13px] font-semibold text-[#14201A]">Periode</span>
                <select value={periode} onChange={(e) => setPeriode(e.target.value)}
                  className="h-[46px] w-full rounded-xl border border-[#DCE8DF] bg-[#EEF5F0] px-4 text-sm outline-none transition focus:border-[#0B6B4F] focus:ring-2 focus:ring-[#0B6B4F]/25">
                  <option value="Semua Periode">Semua Periode</option>
                  {daftarPeriode.map((p) => <option key={p.nilai} value={p.nilai}>{p.label}</option>)}
                </select>
              </label>
              </FilterLembar>
              </div>
            </div>
            <p className="no-print mb-4 rounded-xl bg-[#E6F4EC] px-4 py-2.5 text-[13px] font-bold text-[#0B6B4F]">
              Filter aktif: {cakupan} • {status} • {labelTahun} • {labelPeriode}
              {cari.trim() ? ` • Cari “${cari.trim()}”` : ""} → Cetak Semua
              mencetak {hasil.length} RAB yang tampil (tanpa Draft)
            </p>
          </>
        ) : null}
        <Tabel kolom={kolom} aksiMenempel={bolehCetak}>
          {hasil.length === 0 ? <BarisKosong kolom={kolom.length} pesan={pesanKosong} /> : null}
          {hasil.map((r) => {
            const alasanBaris = alasanCetakBaris(r);
            return (
            <tr key={r.idRAB} className="group">
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              {tampilkanBidang ? <td>{r.bidang}</td> : null}
              {peran === "Staf/Guru" ? null : <td>{r.pengaju}</td>}
              <td className="max-w-[210px]">{r.kegiatanSumber ? `${r.kegiatanSumber} (${r.semesterKegiatanSumber ?? "-"})` : "-"}</td>
              <td className="whitespace-nowrap">{formatTanggal(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
              <td><BadgeStatus status={r.status} /></td>
              {tampilkanCatatan ? <td className="min-w-[130px] max-w-[220px] text-[13px] text-[#5F7166]">{r.catatanWaka}</td> : null}
              {bolehCetak ? (
                <td className="no-print sticky right-0 z-[5] whitespace-nowrap bg-white shadow-[-10px_0_14px_-10px_rgba(6,57,43,0.35)] group-hover:bg-[#F2F8F4]">
                  <span className="flex flex-wrap gap-1.5">
                    {monitoring ? (
                      <button type="button"
                        onClick={(e) => bukaDetail(r, e.currentTarget)}
                        aria-label={`Lihat rincian ${r.kodeRAB} — ${r.judulKegiatan}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#0B6B4F] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B6B4F] transition hover:bg-[#E6F4EC]">
                        <Ikon nama="eye" className="h-3.5 w-3.5" /> Lihat Rincian
                      </button>
                    ) : null}
                    <LinkCetakPengajuan idRAB={r.idRAB} dari={dariLaporan}
                      labelAkses={`Cetak ${r.kodeRAB} — ${r.judulKegiatan}`}
                      nonaktif={Boolean(alasanBaris)}
                      alasanNonaktif={alasanBaris} />
                  </span>
                </td>
              ) : null}
            </tr>
            );
          })}
        </Tabel>
        {monitoring ? (
          <>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#06392B] px-5 py-4 text-white">
              <span>
                <span className="block text-sm font-extrabold uppercase">
                  Total Biaya Terverifikasi (dari {hasil.length} RAB hasil filter)
                </span>
                <span className="block text-xs text-white/75">
                  Hanya status Terverifikasi yang dijumlahkan. Cetak Semua
                  RAB = satu PDF rekap semua baris yang tampil
                </span>
              </span>
              <span className="whitespace-nowrap text-lg font-extrabold tabular-nums">
                {nilaiKartu(formatRupiah(totalTerverifikasi))}
              </span>
            </div>
            <p className="mt-3 text-[13px] text-[#5F7166]">
              Tombol Lihat Rincian membuka detail RAB di halaman ini;
              tombol Cetak di tiap baris = PDF satu RAB saja, lengkap
              dengan rincian itemnya. Export Excel mengikuti filter yang
              sama (Rekap Pengajuan + Rincian Item).
            </p>
          </>
        ) : (
          <p className="mt-3 text-[13px] text-[#5F7166]">
            Menampilkan {hasil.length} pengajuan. Total Biaya
            Terverifikasi hanya menjumlahkan status Terverifikasi.
          </p>
        )}
      </Kartu>
      </div>
      {monitoring && detailTampil ? (
        <div className="modal-layar no-print fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog" aria-modal="true" aria-labelledby="judul-detail-monitoring-rab"
          aria-describedby="ringkasan-detail-monitoring-rab"
          onClick={tutupDetail}>
          <div ref={modalRef} tabIndex={-1}
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl outline-none"
            onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="judul-detail-monitoring-rab" className="text-lg font-extrabold text-[#0F2E24]">
                  Detail Pengajuan RAB
                </h2>
                <p className="text-sm text-[#5F7166]">
                  {detailTampil.kodeRAB} • {formatTanggal(detailTampil.tanggalPengajuan)}
                </p>
              </div>
              <button type="button" data-fokus-awal onClick={tutupDetail}
                aria-label={`Tutup rincian ${detailTampil.kodeRAB} — ${detailTampil.judulKegiatan}`}
                className="rounded-xl bg-[#E6F4EC] px-4 py-2 text-sm font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
                Tutup
              </button>
            </div>
            <div id="ringkasan-detail-monitoring-rab" className="mt-4 rounded-xl bg-[#E6F4EC] px-4 py-3">
              <p className="text-base font-extrabold text-[#0F2E24]">{detailTampil.judulKegiatan}</p>
              <p className="mt-1 text-sm text-[#5F7166]">
                Bidang Tujuan {detailTampil.bidang} • Pengaju {detailTampil.pengaju} •
                Unit/Jurusan {detailTampil.unitJurusan} • Kategori {detailTampil.kategori} •
                Tahun Anggaran {detailTampil.tahunAnggaran}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <BadgeStatus status={detailTampil.status} />
                <span className="text-sm font-bold tabular-nums text-[#0F2E24]">
                  Total {formatRupiah(detailTampil.totalBiaya)}
                </span>
              </div>
              <p className="mt-2 text-sm font-semibold text-[#0B6B4F]">
                Kegiatan sumber anggaran: {detailTampil.kegiatanSumber
                  ? `${detailTampil.kegiatanSumber}${detailTampil.semesterKegiatanSumber ? ` (Semester ${detailTampil.semesterKegiatanSumber})` : ""}`
                  : "-"}
              </p>
            </div>
            <div ref={refLabelTabel} className="tabel-bungkus mt-4 overflow-x-auto rounded-xl border border-[#DCE8DF]">
              <table className="tabel-layar w-full min-w-[720px] border-collapse text-sm">
                <thead>
                  <tr className="bg-[#EAF4EE] text-left text-[#06392B]">
                    {["Kelompok", "Uraian", "Volume", "Satuan", "Harga Satuan", "Subtotal"].map((h) => (
                      <th key={h} className={`border-b border-[#CFE8D9] px-3 py-3 text-[13px] font-bold ${h === "Harga Satuan" || h === "Subtotal" ? "text-right" : ""}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="[&>tr]:border-b [&>tr]:border-[#EAF4EE] [&>tr:hover]:bg-[#F2F8F4] [&_td]:px-3 [&_td]:py-3 [&_td]:align-middle">
                  {detailTampil.detail.length === 0 ? (
                    <tr><td colSpan={6} className="py-5 text-center text-sm text-[#5F7166]">
                      Belum ada rincian item pada pengajuan ini.
                    </td></tr>
                  ) : null}
                  {detailTampil.detail.map((d) => (
                    <tr key={d.idDetail}>
                      <td className="font-semibold text-[#0F2E24]">{d.kelompok}</td>
                      <td>{d.uraian}</td>
                      <td className="tabular-nums">{d.volume}</td>
                      <td>{d.satuan}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(d.hargaSatuan)}</td>
                      <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(d.subtotal)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={5} className="text-right font-extrabold">TOTAL BIAYA</td>
                    <td className="whitespace-nowrap text-right font-extrabold tabular-nums">
                      {formatRupiah(detailTampil.totalBiaya)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="mt-4 rounded-xl bg-[#FEF3C7] px-4 py-3 text-sm text-[#92400E]">
              <p className="font-extrabold">Catatan Waka</p>
              <p className="mt-1">{detailTampil.catatanWaka || "Belum ada catatan Waka."}</p>
            </div>
            {detailTampil.status === "Ditarik Pengaju" && detailTampil.alasanPenarikan ? (
              <p className="mt-3 rounded-xl bg-[#FFF7ED] px-4 py-3 text-sm text-[#9A3412]">
                <strong>Alasan Penarikan:</strong> {detailTampil.alasanPenarikan}
              </p>
            ) : null}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={tutupDetail}
                aria-label={`Tutup rincian ${detailTampil.kodeRAB} — ${detailTampil.judulKegiatan}`}
                className="rounded-xl bg-[#E6F4EC] px-4 py-2.5 text-sm font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
                Tutup
              </button>
              <LinkCetakPengajuan idRAB={detailTampil.idRAB} dari={dariLaporan}
                labelAkses={`Cetak ${detailTampil.kodeRAB} — ${detailTampil.judulKegiatan}`}
                nonaktif={Boolean(alasanCetakBaris(detailTampil))}
                alasanNonaktif={alasanCetakBaris(detailTampil)} />
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
