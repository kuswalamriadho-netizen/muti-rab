"use client";

// Perencanaan Anggaran Waka per Kegiatan per semester: di dalam tiap
// kegiatan dirincikan kebutuhan beserta jumlah anggarannya
// langsung, tanpa volume/satuan/harga satuan. Subtotal per
// kegiatan adalah jumlah rincian itu, lalu Total Pagu Diajukan
// adalah jumlah subtotal semua kegiatan.
// Pagu dimulai dari kosong (Rp 0). Pagu yang sudah Disetujui
// terkunci sampai Kepala Sekolah meminta revisi.

import { useEffect, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import { Ikon } from "@/components/icons";
import {
  BadgeStatusPagu, JudulKartu, Kartu, KartuRingkasan, PesanError,
  PesanSukses, Tabel, kelasInput, kelasLabel,
  kelasTombolKedua, kelasTombolUtama,
} from "@/components/ui";
import { TAHUN_ANGGARAN } from "@/lib/data";
import {
  alihkanAnggaranKegiatan, ambilKegiatanAlokasiHasil, paguBidangAtauKosong,
  simpanAlokasiWaka, subtotalKegiatan, tarikPengajuanPagu,
} from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { usePengajuan } from "@/lib/use-pengajuan";
import {
  ambilTambahanPaguHasil, hapusTambahanPagu, simpanTambahanPagu,
  tarikTambahanPagu, type IsianTambahanPagu,
} from "@/lib/data-tambahan";
import { useBidangWaka } from "@/lib/use-profil";
import {
  detailParameterBolehDibuka, idDariParameter, searchTanpaParameter,
} from "@/lib/modal-logika";
import { formatRupiah, formatTanggal } from "@/lib/format";
import {
  BATAS_TOTAL_RUPIAH, normalisasiNamaKunci, totalRupiahValid,
} from "@/lib/validasi";
import type {
  DetailAlokasiPagu, KegiatanAlokasiPagu, PengajuanTambahanPagu,
  RincianTambahanPagu,
} from "@/lib/types";

const rincianKosong = (): DetailAlokasiPagu => ({
  kebutuhan: "", jumlahAnggaran: 0,
});
const kegiatanKosong = (urutan: number): KegiatanAlokasiPagu => ({
  namaKegiatan: "", semester: "Ganjil", urutan,
  anggaranKegiatan: 0, totalTerpakaiKegiatan: 0, sisaAnggaranKegiatan: 0,
  rincian: [rincianKosong()],
});

// Kunci idempotensi stabil per maksud form/aksi: retry sesudah
// respons hilang memakai kunci sama; perubahan material atau
// keberhasilan mengganti kuncinya.
function kunciBaru(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`;
}
type KunciAksi = { sidik: string; kunci: string } | null;
type Percobaan = { sidik: string; tidakPasti: boolean } | null;
const responsTidakPasti = (pesan: string) =>
  /terputus|koneksi|fetch|network/i.test(pesan);
// Bentuk material saja (tanpa angka turunan server) untuk snapshot
// awal, deteksi kotor, dan sidik idempotensi.
const normalisasiKegiatan = (daftar: KegiatanAlokasiPagu[]) =>
  JSON.stringify(daftar.map((k) => [
    k.idKegiatan ?? null, k.namaKegiatan.trim(), k.semester,
    k.rincian.map((r) => [
      r.idDetailAlokasi ?? null, r.kebutuhan.trim(), r.jumlahAnggaran,
    ]),
  ]));
const normalisasiTambahan = (f: IsianTambahanPagu) => JSON.stringify([
  f.idTambahan ?? null, f.bidang, f.jenis, f.idKegiatan ?? null,
  f.namaKegiatan.trim(), f.semester, f.alasan.trim(),
  f.rincian.map((r) => [r.kebutuhan.trim(), r.jumlahAnggaran]),
]);
// Baris kosong/tidak lengkap tidak dibuang diam-diam: laporkan
// posisinya supaya Waka melengkapi atau menghapusnya sendiri.
function masalahAlokasi(daftar: KegiatanAlokasiPagu[]): string | null {
  if (daftar.length === 0) return "Tambahkan minimal satu kegiatan terlebih dahulu.";
  const kunciKegiatan = new Set<string>();
  for (let i = 0; i < daftar.length; i++) {
    const k = daftar[i];
    if (!k.namaKegiatan.trim() || k.namaKegiatan.trim().length > 160)
      return `Nama kegiatan ${i + 1} wajib diisi (maksimal 160 karakter).`;
    const kk = `${k.semester}|${normalisasiNamaKunci(k.namaKegiatan)}`;
    if (kunciKegiatan.has(kk))
      return `Kegiatan "${k.namaKegiatan.trim()}" semester ${k.semester} dobel. Gabungkan rinciannya menjadi satu kegiatan.`;
    kunciKegiatan.add(kk);
    if (k.rincian.length === 0)
      return `Kegiatan "${k.namaKegiatan.trim()}" belum punya rincian. Tambahkan rincian kebutuhan atau hapus kegiatannya.`;
    const kunciRincian = new Set<string>();
    for (let j = 0; j < k.rincian.length; j++) {
      const r = k.rincian[j];
      if (!r.kebutuhan.trim() || r.kebutuhan.trim().length > 160
          || !Number.isSafeInteger(r.jumlahAnggaran) || r.jumlahAnggaran <= 0)
        return `Rincian ${j + 1} pada kegiatan "${k.namaKegiatan.trim()}" belum lengkap: nama kebutuhan dan jumlah anggaran rupiah bulat positif wajib diisi. Lengkapi baris itu atau hapus dengan tombol Hapus.`;
      const kr = normalisasiNamaKunci(r.kebutuhan);
      if (kunciRincian.has(kr))
        return `Rincian "${r.kebutuhan.trim()}" pada kegiatan "${k.namaKegiatan.trim()}" dobel. Gabungkan jumlahnya menjadi satu baris.`;
      kunciRincian.add(kr);
    }
    // Susunan baru tidak boleh di bawah yang sudah terpakai kegiatan
    // ini (revisi sesudah disetujui): sisa tidak boleh negatif.
    const subtotal = k.rincian.reduce((t, r) => t + r.jumlahAnggaran, 0);
    if (k.totalTerpakaiKegiatan > 0 && subtotal < k.totalTerpakaiKegiatan)
      return `Anggaran kegiatan "${k.namaKegiatan.trim()}" (${formatRupiah(subtotal)}) tidak boleh di bawah yang sudah terpakai (${formatRupiah(k.totalTerpakaiKegiatan)}). Naikkan rincian kegiatannya.`;
  }
  const totalSemua = daftar.reduce(
    (t, k) => t + k.rincian.reduce((u, r) => u + r.jumlahAnggaran, 0), 0);
  if (!totalRupiahValid(totalSemua))
    return `Total pagu harus rupiah bulat positif dan tidak melebihi ${formatRupiah(BATAS_TOTAL_RUPIAH)}. Periksa jumlah rincian yang terlalu besar.`;
  return null;
}
function masalahTambahan(
  f: IsianTambahanPagu,
  kegiatanAda: KegiatanAlokasiPagu[] = [],
): string | null {
  // Tambah Kegiatan Baru tidak boleh memakai nama+semester kegiatan
  // yang sudah ada (penegakan server menyusul SQL 31); arahkan Waka
  // ke Ajukan Tambahan Anggaran kegiatan itu.
  if (f.jenis === "Kegiatan Baru" && f.namaKegiatan.trim()) {
    const kunciBaru = normalisasiNamaKunci(f.namaKegiatan);
    const sama = kegiatanAda.find((k) => k.semester === f.semester
      && normalisasiNamaKunci(k.namaKegiatan) === kunciBaru);
    if (sama)
      return `Kegiatan "${sama.namaKegiatan}" semester ${sama.semester} sudah ada. Untuk menambah anggarannya, gunakan tombol Ajukan Tambahan Anggaran pada kegiatan itu, bukan Tambah Kegiatan Baru.`;
  }
  if (!f.namaKegiatan.trim() || f.namaKegiatan.trim().length > 160)
    return "Nama kegiatan wajib diisi (maksimal 160 karakter).";
  if (!f.alasan.trim() || f.alasan.trim().length > 1000)
    return "Alasan tambahan pagu wajib diisi (maksimal 1000 karakter).";
  if (f.rincian.length === 0)
    return "Tambahkan minimal satu rincian kebutuhan terlebih dahulu.";
  const kunci = new Set<string>();
  for (let j = 0; j < f.rincian.length; j++) {
    const r = f.rincian[j];
    if (!r.kebutuhan.trim() || r.kebutuhan.trim().length > 160
        || !Number.isSafeInteger(r.jumlahAnggaran) || r.jumlahAnggaran <= 0)
      return `Rincian tambahan ${j + 1} belum lengkap: nama kebutuhan dan jumlah anggaran rupiah bulat positif wajib diisi. Lengkapi baris itu atau hapus dengan tombol Hapus.`;
    const k = normalisasiNamaKunci(r.kebutuhan);
    if (kunci.has(k))
      return `Rincian "${r.kebutuhan.trim()}" dobel. Gabungkan jumlahnya menjadi satu baris.`;
    kunci.add(k);
  }
  const totalTambahan = f.rincian.reduce((t, r) => t + r.jumlahAnggaran, 0);
  if (!totalRupiahValid(totalTambahan))
    return `Total tambahan harus rupiah bulat positif dan tidak melebihi ${formatRupiah(BATAS_TOTAL_RUPIAH)}. Periksa jumlah rincian yang terlalu besar.`;
  return null;
}

export default function AlokasiWaka() {
  const bidang = useBidangWaka();
  const namaBidang = bidang ?? "Bidang Anda";
  const { daftar, sumber, segarkan } = usePaguAnggaran();
  const pagu = paguBidangAtauKosong(daftar, bidang, sumber) ?? {
    idPagu: 0, tahunAnggaran: TAHUN_ANGGARAN, bidang: bidang ?? "Humas",
    jumlahPagu: 0, totalTerpakai: 0, sisaPagu: 0, statusPagu: "Draft" as const,
    catatanVerifikasiPagu: null, alasanPenarikanPagu: null };
  const [errorKegiatan, setErrorKegiatan] = useState<string | null>(null);
  const [errorTambahan, setErrorTambahan] = useState<string | null>(null);
  const [kegiatan, setKegiatan] = useState<KegiatanAlokasiPagu[]>([]);
  // "sukses" hanya sesudah bacaan database berhasil; kegagalan tidak
  // menandai form termuat dan menyediakan Coba Lagi.
  const [statusMuatKegiatan, setStatusMuatKegiatan] =
    useState<"belum" | "memuat" | "sukses" | "gagal">("belum");
  const [memuatTambahan, setMemuatTambahan] = useState(false);
  const [menungguPaguBaru, setMenungguPaguBaru] = useState(false);
  const [tampilValidasiAlokasi, setTampilValidasiAlokasi] = useState(false);
  const [tampilValidasiTambahan, setTampilValidasiTambahan] = useState(false);
  const [tampilValidasiAlih, setTampilValidasiAlih] = useState(false);
  const snapshotAwalRef = useRef<string | null>(null);
  const idTermuatRef = useRef(0);
  const nomorMuatKegiatanRef = useRef(0);
  const nomorMuatTambahanRef = useRef(0);
  const kunciAlokasiRef = useRef<KunciAksi>(null);
  const kunciAlihRef = useRef<KunciAksi>(null);
  const kunciTambahanRef = useRef<KunciAksi>(null);
  const percobaanAlokasiRef = useRef<Percobaan>(null);
  const tambahanParameterDikonsumsiRef = useRef(false);
  const percobaanAlihRef = useRef<Percobaan>(null);
  const percobaanTambahanRef = useRef<Percobaan>(null);
  const snapshotFormTambahanRef = useRef<string | null>(null);
  const snapshotAwalTambahanRef = useRef<string | null>(null);
  const snapshotTargetTambahanRef = useRef<string | null>(null);
  const bisaEdit = sumber === "supabase" && Boolean(bidang)
    && !errorKegiatan && statusMuatKegiatan === "sukses" && !menungguPaguBaru
    && (pagu.statusPagu === "Draft" || pagu.statusPagu === "Revisi");
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [asalAlih, setAsalAlih] = useState(0);
  const [rincianAsalAlih, setRincianAsalAlih] = useState(0);
  const [tujuanAlih, setTujuanAlih] = useState(0);
  // Rincian tujuan: id rincian yang sudah ada, atau "baru".
  const [rincianTujuanAlih, setRincianTujuanAlih] =
    useState<number | "baru">(0);
  const [namaRincianBaruAlih, setNamaRincianBaruAlih] = useState("");
  const [jumlahAlih, setJumlahAlih] = useState(0);
  const [alasanAlih, setAlasanAlih] = useState("");
  const [mengalihkan, setMengalihkan] = useState(false);
  const [modalTarik, setModalTarik] = useState(false);
  const [alasanTarik, setAlasanTarik] = useState("");
  const [menarik, setMenarik] = useState(false);
  const [tambahan, setTambahan] = useState<PengajuanTambahanPagu[]>([]);
  const [formTambahan, setFormTambahan] = useState<IsianTambahanPagu | null>(null);
  const [menyimpanTambahan, setMenyimpanTambahan] = useState(false);
  const [modalTarikTambahan, setModalTarikTambahan] =
    useState<PengajuanTambahanPagu | null>(null);
  const [alasanTarikTambahan, setAlasanTarikTambahan] = useState("");
  const formTambahanRef = useRef<HTMLElement | null>(null);
  // Guard double-submit sinkron (state menyimpan belum tentu
  // ter-render saat klik kedua masuk).
  const simpanRef = useRef(false);
  const alihRef = useRef(false);
  const tarikRef = useRef(false);
  const simpanTambahanRef = useRef(false);
  const hapusTambahanRef = useRef(false);
  const percobaanPaguBaruRef = useRef(0);
  const modalRef = useRef<HTMLDivElement>(null);

  const muatKegiatan = async (idPagu: number) => {
    const nomor = ++nomorMuatKegiatanRef.current;
    if (!idPagu) {
      snapshotAwalRef.current = "[]";
      setStatusMuatKegiatan("sukses");
      return { kegiatan: [] as KegiatanAlokasiPagu[], error: null };
    }
    setStatusMuatKegiatan("memuat");
    const hasil = await ambilKegiatanAlokasiHasil(idPagu);
    if (nomorMuatKegiatanRef.current !== nomor) return hasil;
    if (hasil.error) {
      // Jangan tandai termuat dan jangan timpa isian lokal.
      setErrorKegiatan(hasil.error);
      setStatusMuatKegiatan("gagal");
      return hasil;
    }
    setKegiatan(hasil.kegiatan);
    setErrorKegiatan(null);
    snapshotAwalRef.current = normalisasiKegiatan(hasil.kegiatan);
    idTermuatRef.current = idPagu;
    setStatusMuatKegiatan("sukses");
    return hasil;
  };
  const muatTambahan = async () => {
    if (!bidang) return null;
    const nomor = ++nomorMuatTambahanRef.current;
    setMemuatTambahan(true);
    const hasil = await ambilTambahanPaguHasil(bidang);
    if (nomorMuatTambahanRef.current !== nomor) return hasil;
    if (hasil.error) {
      // Refresh gagal: daftar tambahan lama dipertahankan.
      setErrorTambahan(hasil.error);
      setMemuatTambahan(false);
      return hasil;
    }
    setTambahan(hasil.daftar);
    setErrorTambahan(null);
    setMemuatTambahan(false);
    return hasil;
  };
  const kotorTambahan = () => Boolean(formTambahan)
    && snapshotFormTambahanRef.current !== null
    && normalisasiTambahan(formTambahan!) !== snapshotFormTambahanRef.current;
  const bukaFormTambahan = (form: IsianTambahanPagu, dariServer = false) => {
    if (formTambahan && kotorTambahan() && !window.confirm(
      "Form tambahan yang sedang diisi belum tersimpan. Buang isian itu dan buka form lain?"))
      return;
    const target = form.idKegiatan
      ? kegiatan.find((k) => k.idKegiatan === form.idKegiatan) : undefined;
    snapshotFormTambahanRef.current = normalisasiTambahan(form);
    snapshotAwalTambahanRef.current = dariServer
      ? normalisasiTambahan(form) : null;
    snapshotTargetTambahanRef.current = target ? JSON.stringify([
      target.idKegiatan, target.namaKegiatan, target.semester,
      target.anggaranKegiatan, target.sisaAnggaranKegiatan,
    ]) : null;
    setTampilValidasiTambahan(false);
    setFormTambahan(form);
  };
  const tutupFormTambahan = () => {
    if (kotorTambahan() && !window.confirm(
      "Form tambahan belum tersimpan. Buang isian ini?")) return;
    snapshotFormTambahanRef.current = null;
    snapshotAwalTambahanRef.current = null;
    snapshotTargetTambahanRef.current = null;
    setFormTambahan(null);
  };

  // Form tambahan dirender di kartu Tambahan Pagu, jauh di bawah
  // daftar kegiatan. Tanpa digulir, klik Ajukan Tambahan Anggaran
  // pada kegiatan di atas kelihatan tidak merespons karena formnya
  // terbuka di luar layar. Gulir ke form dan fokuskan isian pertama.
  const kunciFormTambahan = formTambahan
    ? `${formTambahan.idTambahan ?? "baru"}-${formTambahan.jenis}-${formTambahan.idKegiatan ?? "-"}`
    : null;
  const kunciFormTerakhir = useRef<string | null>(null);
  useEffect(() => {
    if (!kunciFormTambahan) { kunciFormTerakhir.current = null; return; }
    if (kunciFormTerakhir.current === kunciFormTambahan) return;
    kunciFormTerakhir.current = kunciFormTambahan;
    const el = formTambahanRef.current;
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    const isian = el.querySelector<HTMLElement>(
      "input:not([disabled]), select:not([disabled])");
    isian?.focus({ preventScroll: true });
  }, [kunciFormTambahan]);

  // Modal tarik (pagu/tambahan): Escape menutup (bila tidak sedang
  // menarik), fokus masuk ke alasan dan kembali ke pemicu, halaman
  // di belakang tidak bisa digulir, Tab berputar di dalam modal.
  const modalTerbuka = modalTarik || modalTarikTambahan !== null;
  useEffect(() => {
    if (!modalTerbuka) return;
    const sebelumnya = document.activeElement as HTMLElement | null;
    const overflowLama = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    modalRef.current?.querySelector<HTMLElement>("textarea")?.focus();
    const tangani = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !tarikRef.current) {
        setModalTarik(false); setAlasanTarik("");
        setModalTarikTambahan(null); setAlasanTarikTambahan("");
      }
      if (e.key === "Tab" && modalRef.current) {
        const fokus = [...modalRef.current.querySelectorAll<HTMLElement>(
          "button:not([disabled]), textarea:not([disabled])")]
          .filter((el) => el.offsetParent !== null);
        if (fokus.length === 0) return;
        const pertama = fokus[0], terakhir = fokus[fokus.length - 1];
        if (e.shiftKey && document.activeElement === pertama) {
          e.preventDefault(); terakhir.focus();
        } else if (!e.shiftKey && document.activeElement === terakhir) {
          e.preventDefault(); pertama.focus();
        }
      }
    };
    window.addEventListener("keydown", tangani);
    return () => {
      window.removeEventListener("keydown", tangani);
      document.body.style.overflow = overflowLama;
      sebelumnya?.focus?.();
    };
  }, [modalTerbuka]);

  useEffect(() => {
    if (sumber !== "supabase" || !bidang) return;
    if (!pagu.idPagu) {
      if (snapshotAwalRef.current === null) {
        snapshotAwalRef.current = "[]";
        setStatusMuatKegiatan("sukses");
      }
      return;
    }
    if (idTermuatRef.current === pagu.idPagu) return;
    setMenungguPaguBaru(false);
    void muatKegiatan(pagu.idPagu);
  }, [pagu.idPagu, bidang, sumber]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void muatTambahan(); }, [bidang, pagu.statusPagu]);

  // Pagu pertama baru tersimpan tetapi id-nya belum terbaca: coba
  // segarkan berkala (maks. 10 kali) sampai id muncul; sesudah itu
  // banner menyediakan Coba Lagi manual, form tetap terkunci agar
  // simpan ulang tidak membuat pagu dobel.
  useEffect(() => {
    if (!menungguPaguBaru || pagu.idPagu) return;
    if (percobaanPaguBaruRef.current >= 10) return;
    const t = window.setTimeout(() => {
      percobaanPaguBaruRef.current += 1;
      segarkan();
    }, 1500);
    return () => window.clearTimeout(t);
  }, [menungguPaguBaru, pagu.idPagu, daftar, segarkan]);

  // Tombol Ajukan Tambahan Anggaran di rekap dashboard mengarah ke
  // halaman ini dengan ?tambahan=<idKegiatan>: form tambahan
  // kegiatan itu langsung dibuka.
  useEffect(() => {
    if (pagu.statusPagu !== "Disetujui" || kegiatan.length === 0 || formTambahan)
      return;
    // Parameter dikonsumsi sekali lalu dihapus dari URL, supaya
    // form tambahan yang sudah ditutup tidak terbuka sendiri lagi
    // saat daftar kegiatan berubah.
    const id = idDariParameter(window.location.search, "tambahan");
    const k = id ? kegiatan.find((x) => x.idKegiatan === id) : undefined;
    if (detailParameterBolehDibuka(
      tambahanParameterDikonsumsiRef.current, id, Boolean(k && bidang))
      && k && bidang) {
      tambahanParameterDikonsumsiRef.current = true;
      window.history.replaceState(null, "",
        window.location.pathname
        + searchTanpaParameter(window.location.search, "tambahan"));
      bukaFormTambahan({
        bidang, jenis: "Tambahan Kegiatan", idKegiatan: k.idKegiatan,
        namaKegiatan: k.namaKegiatan, semester: k.semester, alasan: "",
        rincian: [{ kebutuhan: "", jumlahAnggaran: 0 }],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagu.statusPagu, kegiatan.length, bidang]);

  const total = kegiatan.reduce((s, k) => s + subtotalKegiatan(k), 0);
  // Tambahan yang sudah disetujui Kepala Sekolah sudah masuk daftar
  // kegiatan utama di atas (kegiatan baru menjadi kegiatan berikutnya,
  // tambahan existing menambah anggaran kegiatannya), jadi bagian
  // Tambahan Pagu hanya menampilkan yang belum disetujui:
  // Draft, Diajukan, dan Revisi.
  const tambahanBelumDisetujui = tambahan.filter(
    (t) => t.status !== "Disetujui");
  const kotorAlokasi = bisaEdit && snapshotAwalRef.current !== null
    && normalisasiKegiatan(kegiatan) !== snapshotAwalRef.current;
  const kotorAlih = Boolean(asalAlih || rincianAsalAlih || tujuanAlih
    || rincianTujuanAlih || namaRincianBaruAlih.trim() || jumlahAlih
    || alasanAlih.trim());
  const adaIsianBelumTersimpan = kotorAlokasi || kotorAlih || kotorTambahan();
  useEffect(() => {
    if (!adaIsianBelumTersimpan) return;
    const cegah = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", cegah);
    return () => window.removeEventListener("beforeunload", cegah);
  }, [adaIsianBelumTersimpan]);

  const ubahKegiatan = (i: number, patch: Partial<KegiatanAlokasiPagu>) =>
    setKegiatan((lama) => lama.map((k, j) => (j === i ? { ...k, ...patch } : k)));
  const ubahRincian = (i: number, j: number, patch: Partial<DetailAlokasiPagu>) =>
    setKegiatan((lama) => lama.map((k, a) => (a === i
      ? { ...k, rincian: k.rincian.map((r, b) => (b === j ? { ...r, ...patch } : r)) }
      : k)));

  const simpan = async (ajukan: boolean) => {
    if (!bidang || !bisaEdit || menyimpan || simpanRef.current) return;
    setTampilValidasiAlokasi(true);
    const masalah = masalahAlokasi(kegiatan);
    setPesan(null); setPesanError(null);
    if (masalah) { setPesanError(masalah); return; }
    const sidik = JSON.stringify(
      [bidang, ajukan, normalisasiKegiatan(kegiatan)]);
    if (kunciAlokasiRef.current?.sidik !== sidik)
      kunciAlokasiRef.current = { sidik, kunci: kunciBaru() };
    simpanRef.current = true;
    setMenyimpan(true);
    try {
      // Peringatan konflik: data server berubah sejak form dimuat.
      // Retry yang responsnya tidak pasti dilewatkan karena kunci
      // idempotensi yang sama melindungi dari simpan dobel.
      const retryTidakPasti = percobaanAlokasiRef.current?.sidik === sidik
        && percobaanAlokasiRef.current.tidakPasti;
      if (pagu.idPagu && snapshotAwalRef.current !== null && !retryTidakPasti) {
        const segar = await ambilKegiatanAlokasiHasil(pagu.idPagu);
        if (segar.error) { setPesanError(segar.error); return; }
        if (normalisasiKegiatan(segar.kegiatan) !== snapshotAwalRef.current
            && !window.confirm(
              "Data kegiatan di database berubah sejak form ini dimuat (mungkin diubah dari tab/perangkat lain, atau simpan sebelumnya sebenarnya berhasil). Tetap simpan isian ini dan timpa data terbaru? Pilih Batal untuk memeriksa dulu."))
        {
          setPesanError("Simpan dibatalkan karena data di database berubah sejak form dimuat. Isian Anda tetap di layar; muat ulang halaman untuk melihat data terbaru sebelum memutuskan.");
          return;
        }
      }
      const hasil = await simpanAlokasiWaka(
        bidang, kegiatan, ajukan, kunciAlokasiRef.current.kunci);
      if (!hasil.berhasil) {
        percobaanAlokasiRef.current = {
          sidik, tidakPasti: responsTidakPasti(hasil.pesan) };
        setPesanError(hasil.pesan);
        return;
      }
      kunciAlokasiRef.current = null; // rotasi sesudah sukses
      percobaanAlokasiRef.current = null;
      setPesan(hasil.pesan);
      snapshotAwalRef.current = normalisasiKegiatan(kegiatan);
      segarkan();
      if (pagu.idPagu) await muatKegiatan(pagu.idPagu);
      else {
        percobaanPaguBaruRef.current = 0;
        setMenungguPaguBaru(true); // kunci sampai id pagu baru terbaca
      }
    } finally { simpanRef.current = false; setMenyimpan(false); }
  };

  const alihkan = async () => {
    if (mengalihkan || alihRef.current || sumber !== "supabase"
        || statusMuatKegiatan !== "sukses") return;
    setTampilValidasiAlih(true);
    setPesan(null); setPesanError(null);
    const asal = kegiatan.find((k) => k.idKegiatan === asalAlih);
    const tujuan = kegiatan.find((k) => k.idKegiatan === tujuanAlih);
    const rincianAsalDipilih = asal?.rincian.find(
      (r) => r.idDetailAlokasi === rincianAsalAlih);
    const maks = asal && rincianAsalDipilih ? Math.max(0, Math.min(
      rincianAsalDipilih.jumlahAnggaran, asal.sisaAnggaranKegiatan)) : 0;
    const masalah = !asal || !tujuan
      ? "Pilih kegiatan asal dan kegiatan tujuan terlebih dahulu."
      : asalAlih === tujuanAlih
        ? "Kegiatan asal dan tujuan tidak boleh sama."
        : !rincianAsalDipilih
          ? "Pilih rincian asal yang uangnya dialihkan terlebih dahulu."
          : rincianTujuanAlih === 0
            ? "Pilih rincian tujuan yang sudah ada atau buat rincian baru."
            : rincianTujuanAlih === "baru" && !namaRincianBaruAlih.trim()
              ? "Isi nama rincian tujuan baru terlebih dahulu."
              : namaRincianBaruAlih.trim().length > 160
                ? "Nama rincian tujuan baru maksimal 160 karakter."
                : !Number.isSafeInteger(jumlahAlih) || jumlahAlih <= 0
                  ? "Jumlah yang dialihkan harus rupiah bulat yang lebih besar dari nol."
                  : jumlahAlih > maks
                    ? `Jumlah melebihi maks. sisa rincian asal ${formatRupiah(maks)}.`
                    : !alasanAlih.trim() || alasanAlih.trim().length > 1000
                      ? "Alasan pengalihan wajib diisi (maksimal 1000 karakter)."
                      : null;
    if (masalah) { setPesanError(masalah); return; }
    const isian = {
      idKegiatanAsal: asalAlih,
      idRincianAsal: rincianAsalAlih,
      idKegiatanTujuan: tujuanAlih,
      idRincianTujuan: rincianTujuanAlih === "baru"
        ? null : rincianTujuanAlih || null,
      namaRincianTujuanBaru: namaRincianBaruAlih.trim(),
      jumlah: jumlahAlih, alasan: alasanAlih.trim(),
    };
    const sidik = JSON.stringify(isian);
    if (kunciAlihRef.current?.sidik !== sidik)
      kunciAlihRef.current = { sidik, kunci: kunciBaru() };
    alihRef.current = true;
    setMengalihkan(true);
    try {
      const retryTidakPasti = percobaanAlihRef.current?.sidik === sidik
        && percobaanAlihRef.current.tidakPasti;
      if (pagu.idPagu && !retryTidakPasti) {
        const segar = await ambilKegiatanAlokasiHasil(pagu.idPagu);
        if (segar.error) { setPesanError(segar.error); return; }
        const relevan = (daftar: KegiatanAlokasiPagu[]) =>
          normalisasiKegiatan(daftar.filter((k) =>
            k.idKegiatan === asalAlih || k.idKegiatan === tujuanAlih))
          + JSON.stringify(daftar
            .filter((k) => k.idKegiatan === asalAlih
              || k.idKegiatan === tujuanAlih)
            .map((k) => [k.anggaranKegiatan, k.sisaAnggaranKegiatan]));
        if (relevan(segar.kegiatan) !== relevan(kegiatan)) {
          setKegiatan(segar.kegiatan);
          snapshotAwalRef.current = normalisasiKegiatan(segar.kegiatan);
          setPesanError("Anggaran kegiatan asal/tujuan berubah sejak ditampilkan. Data terbaru sudah dimuat; periksa pilihan dan jumlahnya lagi, baru alihkan.");
          return;
        }
      }
      const hasil = await alihkanAnggaranKegiatan({
        ...isian, kunciIdempotensi: kunciAlihRef.current.kunci,
      });
      if (!hasil.berhasil) {
        percobaanAlihRef.current = {
          sidik, tidakPasti: responsTidakPasti(hasil.pesan) };
        setPesanError(hasil.pesan);
        return;
      }
      kunciAlihRef.current = null; // rotasi sesudah sukses
      percobaanAlihRef.current = null;
      setPesan(hasil.pesan);
      setJumlahAlih(0); setAlasanAlih("");
      setAsalAlih(0); setTujuanAlih(0);
      setRincianAsalAlih(0); setRincianTujuanAlih(0);
      setNamaRincianBaruAlih("");
      setTampilValidasiAlih(false);
      segarkan();
      if (pagu.idPagu) await muatKegiatan(pagu.idPagu);
    } finally { alihRef.current = false; setMengalihkan(false); }
  };
  const tarikPagu = async () => {
    if (!bidang || tarikRef.current) return;
    tarikRef.current = true;
    setPesan(null); setPesanError(null); setMenarik(true);
    try {
      const hasil = await tarikPengajuanPagu(bidang, alasanTarik);
      if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
      setModalTarik(false); setAlasanTarik("");
      setPesan(hasil.pesan);
      segarkan();
    } finally { tarikRef.current = false; setMenarik(false); }
  };
  const bukaTambahanBaru = () => {
    if (!bidang) return;
    bukaFormTambahan({
      bidang, jenis: "Kegiatan Baru", idKegiatan: null,
      namaKegiatan: "", semester: "Genap", alasan: "",
      rincian: [{ kebutuhan: "", jumlahAnggaran: 0 }],
    });
  };
  const bukaTambahanKegiatan = (k: KegiatanAlokasiPagu) => {
    if (!bidang) return;
    bukaFormTambahan({
      bidang, jenis: "Tambahan Kegiatan", idKegiatan: k.idKegiatan,
      namaKegiatan: k.namaKegiatan, semester: k.semester, alasan: "",
      rincian: [{ kebutuhan: "", jumlahAnggaran: 0 }],
    });
  };
  const editTambahan = (t: PengajuanTambahanPagu) => {
    bukaFormTambahan({
      idTambahan: t.idTambahan, bidang: t.bidang, jenis: t.jenis,
      idKegiatan: t.idKegiatan, namaKegiatan: t.namaKegiatan,
      semester: t.semester, alasan: t.alasan,
      rincian: t.rincian.length > 0 ? t.rincian
        : [{ kebutuhan: "", jumlahAnggaran: 0 }],
    }, true);
  };
  const simpanTambahan = async (ajukan: boolean) => {
    if (!formTambahan || menyimpanTambahan || simpanTambahanRef.current
        || sumber !== "supabase"
        || errorTambahan || memuatTambahan) return;
    setTampilValidasiTambahan(true);
    setPesan(null); setPesanError(null);
    const masalah = masalahTambahan(formTambahan, kegiatan);
    if (masalah) { setPesanError(masalah); return; }
    const sidik = JSON.stringify(
      [ajukan, normalisasiTambahan(formTambahan)]);
    if (kunciTambahanRef.current?.sidik !== sidik)
      kunciTambahanRef.current = { sidik, kunci: kunciBaru() };
    simpanTambahanRef.current = true;
    setMenyimpanTambahan(true);
    try {
      const retryTidakPasti = percobaanTambahanRef.current?.sidik === sidik
        && percobaanTambahanRef.current.tidakPasti;
      if (!retryTidakPasti && formTambahan.idTambahan
          && snapshotAwalTambahanRef.current !== null) {
        const segar = await ambilTambahanPaguHasil(bidang ?? undefined);
        if (segar.error) { setPesanError(segar.error); return; }
        const ada = segar.daftar.find(
          (t) => t.idTambahan === formTambahan.idTambahan);
        if (!ada || (ada.status !== "Draft" && ada.status !== "Revisi")) {
          setTambahan(segar.daftar);
          setPesanError("Tambahan ini sudah berubah status atau tidak ditemukan lagi di database; simpan diblokir. Periksa daftar tambahan terbaru.");
          return;
        }
        const bentukServer = normalisasiTambahan({
          idTambahan: ada.idTambahan, bidang: ada.bidang, jenis: ada.jenis,
          idKegiatan: ada.idKegiatan, namaKegiatan: ada.namaKegiatan,
          semester: ada.semester, alasan: ada.alasan, rincian: ada.rincian,
        });
        if (bentukServer !== snapshotAwalTambahanRef.current
            && !window.confirm(
              "Tambahan ini berubah di database sejak form dibuka (mungkin diubah dari tab/perangkat lain). Tetap simpan isian ini dan timpa data terbaru? Pilih Batal untuk memeriksa dulu."))
        {
          setPesanError("Simpan tambahan dibatalkan karena data di database berubah sejak form dibuka. Isian Anda tetap di layar.");
          return;
        }
      }
      if (!retryTidakPasti && formTambahan.idKegiatan && pagu.idPagu
          && snapshotTargetTambahanRef.current !== null) {
        const segar = await ambilKegiatanAlokasiHasil(pagu.idPagu);
        if (segar.error) { setPesanError(segar.error); return; }
        const target = segar.kegiatan.find(
          (k) => k.idKegiatan === formTambahan.idKegiatan);
        const bentukTarget = target ? JSON.stringify([
          target.idKegiatan, target.namaKegiatan, target.semester,
          target.anggaranKegiatan, target.sisaAnggaranKegiatan,
        ]) : null;
        if (bentukTarget !== snapshotTargetTambahanRef.current
            && !window.confirm(
              "Anggaran kegiatan tujuan berubah sejak form tambahan dibuka, jadi angka perubahan yang ditampilkan bisa sudah lama. Tetap ajukan tambahan ini? Pilih Batal untuk memeriksa data terbaru dulu."))
        {
          setKegiatan(segar.kegiatan);
          snapshotAwalRef.current = normalisasiKegiatan(segar.kegiatan);
          setPesanError("Simpan tambahan dibatalkan karena anggaran kegiatan tujuan berubah. Data kegiatan terbaru sudah dimuat; periksa lagi sebelum mengajukan.");
          return;
        }
      }
      const hasil = await simpanTambahanPagu(
        { ...formTambahan, kunciIdempotensi: kunciTambahanRef.current.kunci },
        ajukan);
      if (!hasil.berhasil) {
        percobaanTambahanRef.current = {
          sidik, tidakPasti: responsTidakPasti(hasil.pesan) };
        setPesanError(hasil.pesan);
        return;
      }
      kunciTambahanRef.current = null; // rotasi sesudah sukses
      percobaanTambahanRef.current = null;
      setPesan(hasil.pesan);
      snapshotFormTambahanRef.current = null;
      snapshotAwalTambahanRef.current = null;
      snapshotTargetTambahanRef.current = null;
      setFormTambahan(null);
      await muatTambahan();
    } finally {
      simpanTambahanRef.current = false; setMenyimpanTambahan(false);
    }
  };
  const hapusDraftTambahan = async (t: PengajuanTambahanPagu) => {
    if (hapusTambahanRef.current) return;
    if (!window.confirm(`Hapus draft tambahan ${t.namaKegiatan}?`)) return;
    hapusTambahanRef.current = true;
    setPesan(null); setPesanError(null);
    try {
      const hasil = await hapusTambahanPagu(t.idTambahan);
      if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
      setPesan(hasil.pesan);
      if (formTambahan?.idTambahan === t.idTambahan) {
        snapshotFormTambahanRef.current = null;
        snapshotAwalTambahanRef.current = null;
        snapshotTargetTambahanRef.current = null;
        setFormTambahan(null);
      }
      void muatTambahan();
    } finally { hapusTambahanRef.current = false; }
  };
  const tarikTambahan = async () => {
    if (!modalTarikTambahan || tarikRef.current) return;
    tarikRef.current = true;
    setPesan(null); setPesanError(null); setMenarik(true);
    try {
      const hasil = await tarikTambahanPagu(
        modalTarikTambahan.idTambahan, alasanTarikTambahan);
      if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
      setModalTarikTambahan(null); setAlasanTarikTambahan("");
      setPesan(hasil.pesan);
      void muatTambahan();
    } finally { tarikRef.current = false; setMenarik(false); }
  };
  const totalFormTambahan = formTambahan
    ? formTambahan.rincian.reduce(
        (s, r) => s + (Number(r.jumlahAnggaran) || 0), 0)
    : 0;
  const kegiatanFormTambahan = formTambahan?.idKegiatan
    ? kegiatan.find((k) => k.idKegiatan === formTambahan.idKegiatan)
    : undefined;

  const kegiatanAsal = kegiatan.find((k) => k.idKegiatan === asalAlih);
  const kegiatanTujuan = kegiatan.find((k) => k.idKegiatan === tujuanAlih);
  const rincianAsal = kegiatanAsal?.rincian.find(
    (r) => r.idDetailAlokasi === rincianAsalAlih);
  const rincianTujuan = rincianTujuanAlih !== "baru"
    ? kegiatanTujuan?.rincian.find(
      (r) => r.idDetailAlokasi === rincianTujuanAlih)
    : undefined;
  // Maks. dialihkan: sisa rincian asal dan sisa kegiatan asal.
  const maksAlih = kegiatanAsal && rincianAsal
    ? Math.max(0, Math.min(
      rincianAsal.jumlahAnggaran, kegiatanAsal.sisaAnggaranKegiatan))
    : 0;

    const { daftar: daftarBidang } = usePengajuan();
  const terverifikasi = daftarBidang.filter((r) => r.status === "Terverifikasi");

  return (
    <AppShell peran="Waka" judul={`Perencanaan Anggaran Bidang ${namaBidang}`}
      breadcrumb="Beranda / Perencanaan Anggaran • Susun kegiatan per semester, rincikan kebutuhan langsung jumlah anggarannya">
      <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        <KartuRingkasan label="Pagu Disetujui" nilai={formatRupiah(pagu.statusPagu === "Disetujui" ? pagu.jumlahPagu : 0)} ikon="wallet" indeksWarna={0} />
        <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(pagu.totalTerpakai)} ikon="chart" indeksWarna={1}
          keterangan={pagu.jumlahPagu === 0 && pagu.totalTerpakai > 0
            ? "Riwayat pengajuan terverifikasi; pagu belum disusun" : undefined} />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(pagu.statusPagu === "Disetujui" ? pagu.sisaPagu : 0)} ikon="calculator" indeksWarna={2} />
        <KartuRingkasan label={pagu.statusPagu === "Disetujui" ? "Total Rincian Kegiatan" : "Total Pagu Diajukan"} nilai={formatRupiah(total)} ikon="file" indeksWarna={3} />
      </div>

      {pesan ? <PesanSukses pesan={pesan} /> : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}
      {errorKegiatan ? (
        <div className="rounded-xl bg-[#FEE2E2] px-4 py-3 text-sm font-semibold text-[#991B1B]" role="alert">
          <p>{errorKegiatan}</p>
          <button type="button" disabled={statusMuatKegiatan === "memuat"}
            onClick={() => void muatKegiatan(pagu.idPagu)}
            className="mt-2 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-[13px] font-bold text-[#991B1B] ring-1 ring-[#FCA5A5] hover:bg-[#FEF2F2] disabled:opacity-60">
            <Ikon nama="refresh" className="h-4 w-4" />
            {statusMuatKegiatan === "memuat" ? "Memuat…" : "Coba Lagi Muat Kegiatan"}
          </button>
        </div>
      ) : null}
      {errorTambahan ? (
        <div className="rounded-xl bg-[#FEE2E2] px-4 py-3 text-sm font-semibold text-[#991B1B]" role="alert">
          <p>{errorTambahan}</p>
          <button type="button" disabled={memuatTambahan}
            onClick={() => void muatTambahan()}
            className="mt-2 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-[13px] font-bold text-[#991B1B] ring-1 ring-[#FCA5A5] hover:bg-[#FEF2F2] disabled:opacity-60">
            <Ikon nama="refresh" className="h-4 w-4" />
            {memuatTambahan ? "Memuat…" : "Coba Lagi Muat Tambahan"}
          </button>
        </div>
      ) : null}
      {menungguPaguBaru && !pagu.idPagu ? (
        <div className="rounded-xl bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]" role="status">
          <p>Pagu tersimpan, menunggu id pagu baru terbaca dari database… form terkunci sementara agar tidak tersimpan dobel.</p>
          <button type="button"
            onClick={() => { percobaanPaguBaruRef.current = 0; segarkan(); }}
            className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-white px-4 py-2 text-[13px] font-bold text-[#92400E] ring-1 ring-[#F59E0B] hover:bg-[#FFFBEB]">
            <Ikon nama="refresh" className="h-4 w-4" /> Coba Lagi Muat Pagu
          </button>
        </div>
      ) : null}
      {statusMuatKegiatan === "memuat" ? (
        <p className="rounded-xl bg-[#F2F8F4] px-4 py-3 text-center text-sm text-[#5F7166]">
          Memuat kegiatan dari database… form terkunci sampai selesai.
        </p>
      ) : null}

      <Kartu>
        <JudulKartu judul={`Kegiatan Alokasi Pagu Bidang ${namaBidang} (${kegiatan.length} kegiatan)`}
          keterangan="Semua kegiatan bidang ini, termasuk kegiatan baru dari tambahan pagu yang sudah disetujui Kepala Sekolah. Pecah alokasi per kegiatan per semester, rincikan kebutuhan langsung jumlah anggarannya tanpa volume; total pagu adalah jumlah subtotal semua kegiatan."
          kanan={<BadgeStatusPagu status={pagu.statusPagu} />} />
        {pagu.catatanVerifikasiPagu ? (
          <p className="mb-4 rounded-xl bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]">
            Catatan Kepala Sekolah: {pagu.catatanVerifikasiPagu}
          </p>
        ) : null}
        {pagu.alasanPenarikanPagu && pagu.statusPagu === "Draft" ? (
          <p className="mb-4 rounded-xl bg-[#FFF7ED] px-4 py-3 text-sm font-semibold text-[#9A3412]">
            Pengajuan pagu ditarik Waka: {pagu.alasanPenarikanPagu}. Kegiatan
            bisa diedit lagi, lalu pagu diajukan ulang ke Kepala Sekolah.
          </p>
        ) : null}
        {!bisaEdit ? (
          <p className="mb-4 rounded-xl bg-[#E6F4EC] px-4 py-3 text-sm font-semibold text-[#0B6B4F]">
            {statusMuatKegiatan === "gagal"
              ? "Kegiatan belum terbaca dari database, form dikunci. Klik Coba Lagi Muat Kegiatan di atas."
              : pagu.statusPagu === "Disetujui"
              ? "Pagu bidang ini sudah disetujui Kepala Sekolah dan terkunci. Kegiatan baru atau tambahan anggaran kegiatan diajukan sebagai tambahan pagu ke Kepala Sekolah di bawah; perubahan alokasi awal baru bisa disusun setelah Kepala Sekolah meminta revisi."
              : "Pagu bidang ini sedang menunggu persetujuan Kepala Sekolah, kegiatan dan rincian belum bisa diubah."}
          </p>
        ) : null}

        {kegiatan.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-[#B9D8C6] bg-[#F2F8F4] px-6 py-8 text-center">
            <p className="text-lg font-extrabold text-[#0F2E24]">Belum ada kegiatan</p>
            <p className="mt-1 text-sm text-[#5F7166]">
              Total pagu Rp 0 — mulai dengan kegiatan pertama Waka {namaBidang},
              lalu rincikan kebutuhan beserta jumlah anggarannya di dalam kegiatan itu.
            </p>
            {bisaEdit ? (
              <button type="button" className={`${kelasTombolUtama} mt-4 w-full sm:w-auto`}
                onClick={() => setKegiatan([kegiatanKosong(1)])}>
                <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Kegiatan Pertama
              </button>
            ) : null}
          </div>
        ) : null}

        <fieldset disabled={menyimpan} className="min-w-0">
        <div className="grid gap-5">
          {kegiatan.map((k, i) => (
            <section key={k.idKegiatan ?? `baru-${i}`}
              className="rounded-2xl border border-[#DCE8DF] bg-white p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0B6B4F] text-base font-extrabold text-white">
                  {i + 1}
                </span>
                <label className="w-full flex-1 sm:min-w-[240px]">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#5F7166]">
                    Kegiatan {i + 1}
                  </span>
                  <input className={`${kelasInput} mt-1 text-base font-bold`}
                    aria-label={`Nama kegiatan ${i + 1}`}
                    value={k.namaKegiatan} disabled={!bisaEdit} maxLength={160}
                    aria-invalid={tampilValidasiAlokasi && !k.namaKegiatan.trim()}
                    placeholder="Nama kegiatan, contoh: Kegiatan Magang"
                    onChange={(e) => ubahKegiatan(i, { namaKegiatan: e.target.value })} />
                </label>
                <label className="w-full sm:w-44">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#5F7166]">
                    Semester
                  </span>
                  <select className={`${kelasInput} mt-1`} value={k.semester}
                    aria-label={`Semester kegiatan ${i + 1}`}
                    disabled={!bisaEdit}
                    onChange={(e) => ubahKegiatan(i, {
                      semester: e.target.value as KegiatanAlokasiPagu["semester"],
                    })}>
                    <option value="Ganjil">Ganjil {TAHUN_ANGGARAN}</option>
                    <option value="Genap">Genap {TAHUN_ANGGARAN}</option>
                  </select>
                </label>
                {bisaEdit ? (
                  <button type="button"
                    disabled={k.totalTerpakaiKegiatan > 0}
                    title={k.totalTerpakaiKegiatan > 0 ? "Kegiatan yang sudah terpakai tidak bisa dihapus" : undefined}
                    onClick={() => {
                      if (window.confirm(`Hapus kegiatan ${k.namaKegiatan || "ini"} dari susunan?`))
                        setKegiatan((lama) => lama.filter((_, j) => j !== i));
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA] disabled:opacity-50">
                    <Ikon nama="trash" className="h-3.5 w-3.5" /> Hapus Kegiatan
                  </button>
                ) : null}
              </div>
              <div className="mb-4 grid gap-3 rounded-xl bg-[#F2F8F4] px-4 py-3 text-sm sm:grid-cols-3">
                <span>Anggaran Kegiatan<br /><strong className="tabular-nums">{formatRupiah(bisaEdit ? subtotalKegiatan(k) : k.anggaranKegiatan)}</strong></span>
                <span>Sudah Terpakai<br /><strong className="tabular-nums">{formatRupiah(k.totalTerpakaiKegiatan)}</strong></span>
                <span>Sisa Anggaran Kegiatan<br /><strong className="tabular-nums">{formatRupiah(Math.max(0, (bisaEdit ? subtotalKegiatan(k) : k.anggaranKegiatan) - k.totalTerpakaiKegiatan))}</strong></span>
              </div>
              <Tabel kolom={["Nama Kebutuhan", "Jumlah Anggaran", "Aksi"]}>
                {k.rincian.length === 0 ? (
                  <tr><td colSpan={3} className="py-5 text-center text-sm text-[#5F7166]">
                    Belum ada rincian kebutuhan untuk kegiatan ini.
                  </td></tr>
                ) : null}
                {k.rincian.map((r, j) => (
                  <tr key={r.idDetailAlokasi ?? `baru-${j}`}>
                    <td>
                      <input className={kelasInput} value={r.kebutuhan} disabled={!bisaEdit}
                        aria-label={`Nama kebutuhan ${j + 1} kegiatan ${k.namaKegiatan || i + 1}`}
                        maxLength={160}
                        aria-invalid={tampilValidasiAlokasi && !r.kebutuhan.trim()}
                        placeholder="Contoh: Uang Transportasi"
                        onChange={(e) => ubahRincian(i, j, { kebutuhan: e.target.value })} />
                    </td>
                    <td className="w-56">
                      <input className={`${kelasInput} text-right tabular-nums`}
                        aria-label={`Jumlah anggaran kebutuhan ${j + 1} kegiatan ${k.namaKegiatan || i + 1}`}
                        inputMode="numeric"
                        type="number" min="1" step="1" disabled={!bisaEdit}
                        aria-invalid={tampilValidasiAlokasi
                          && (!Number.isSafeInteger(r.jumlahAnggaran) || r.jumlahAnggaran <= 0)}
                        value={r.jumlahAnggaran || ""} placeholder="0"
                        onChange={(e) => ubahRincian(i, j, {
                          jumlahAnggaran: Number(e.target.value),
                        })} />
                    </td>
                    <td className="w-28">
                      {bisaEdit ? (
                        <button type="button"
                          onClick={() => ubahKegiatan(i, {
                            rincian: k.rincian.filter((_, b) => b !== j),
                          })}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-[#FEE2E2] px-3 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA]">
                          <Ikon nama="trash" className="h-3.5 w-3.5" /> Hapus
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="text-right font-extrabold">Subtotal Kegiatan</td>
                  <td className="whitespace-nowrap text-right font-extrabold tabular-nums">
                    {formatRupiah(subtotalKegiatan(k))}
                  </td>
                  <td />
                </tr>
              </Tabel>
              {bisaEdit ? (
                <button type="button" className={`${kelasTombolKedua} mt-4 w-full sm:w-auto`}
                  onClick={() => ubahKegiatan(i, {
                    rincian: [...k.rincian, rincianKosong()],
                  })}>
                  <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Rincian
                </button>
              ) : null}
              {pagu.statusPagu === "Disetujui" && k.idKegiatan ? (
                <button type="button" className={`${kelasTombolKedua} mt-4 w-full sm:w-auto`}
                  onClick={() => bukaTambahanKegiatan(k)}>
                  <Ikon nama="plus" className="h-[18px] w-[18px]" />
                  Ajukan Tambahan Anggaran
                </button>
              ) : null}
            </section>
          ))}
        </div>

        {bisaEdit && kegiatan.length > 0 ? (
          <div className="mt-5 flex justify-end">
            <button type="button" className={kelasTombolKedua}
              onClick={() => setKegiatan((lama) => [
                ...lama, kegiatanKosong(lama.length + 1),
              ])}>
              <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Kegiatan
            </button>
          </div>
        ) : null}

        {pagu.statusPagu === "Diajukan" ? (
          <div className="mt-5 flex justify-end">
            <button type="button"
              onClick={() => { setModalTarik(true); setAlasanTarik(""); setPesanError(null); }}
              className="rounded-xl border border-[#EA580C] bg-white px-4 py-2.5 text-sm font-bold text-[#C2410C] hover:bg-[#FFF7ED]">
              Tarik Pengajuan Pagu
            </button>
          </div>
        ) : null}

        {kegiatan.length > 0 ? (
          <div className="bilah-total-form mt-5 flex-wrap !bg-[#E6F4EC] px-4 py-3 sm:px-5 sm:py-4 md:static md:flex md:items-center md:gap-4 md:shadow-none">
            <div className="min-w-0 flex-1 md:min-w-[220px]">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#5F7166] sm:text-xs">
                Total Pagu Diajukan<span className="hidden sm:inline"> ke Kepala Sekolah</span>
              </p>
              <p className="text-xl font-extrabold tabular-nums text-[#06392B] sm:text-2xl">
                {formatRupiah(total)}
              </p>
              <p className="hidden text-[13px] text-[#5F7166] sm:block">
                Jumlah subtotal {kegiatan.length} kegiatan bidang {namaBidang}.
              </p>
            </div>
            {bisaEdit ? (
              <>
                <button type="button" className={kelasTombolKedua} disabled={menyimpan}
                  onClick={() => simpan(false)}>
                  {menyimpan ? "Menyimpan…" : "Simpan Draft"}
                </button>
                <button type="button" className={kelasTombolUtama} disabled={menyimpan}
                  onClick={() => simpan(true)}>
                  <Ikon nama="check" className="h-[18px] w-[18px]" />
                  {menyimpan ? "Mengajukan…" : <>Ajukan Pagu<span className="hidden sm:inline">&nbsp;ke Kepala Sekolah</span></>}
                </button>
              </>
            ) : null}
          </div>
        ) : null}
        </fieldset>
      </Kartu>


      {pagu.statusPagu === "Disetujui" ? (
        <Kartu>
          <JudulKartu judul="Tambahan Pagu"
            keterangan="Kegiatan yang muncul kemudian atau penambahan anggaran kegiatan diajukan sebagai tambahan pagu ke Kepala Sekolah. Sesudah disetujui, kegiatan baru masuk daftar kegiatan utama di atas dan tambahan existing menambah anggaran kegiatannya, jadi bagian ini hanya menampilkan tambahan yang belum disetujui (draft, diajukan, revisi)."
            kanan={(
              <button type="button" className={kelasTombolUtama}
                onClick={bukaTambahanBaru}>
                <Ikon nama="plus" className="h-[18px] w-[18px]" />
                Tambah Kegiatan Baru
              </button>
            )} />
          {tambahanBelumDisetujui.length === 0 && !formTambahan ? (
            <p className="rounded-xl bg-[#F2F8F4] px-4 py-5 text-center text-sm text-[#5F7166]">
              Tidak ada tambahan pagu yang menunggu persetujuan. Klik Tambah Kegiatan Baru,
              atau Ajukan Tambahan Anggaran pada kegiatan yang sudah ada.
            </p>
          ) : null}
          <div className="grid gap-4">
            {tambahanBelumDisetujui.map((t) => (
              <section key={t.idTambahan}
                className="rounded-2xl border border-[#DCE8DF] bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#5F7166]">
                      {t.jenis} — Semester {t.semester} {TAHUN_ANGGARAN}
                    </p>
                    <h3 className="text-base font-extrabold text-[#0F2E24]">
                      {t.namaKegiatan}
                    </h3>
                    <p className="text-sm text-[#5F7166]">
                      Total tambahan {formatRupiah(t.totalTambahan)}
                      {t.alasan ? ` — ${t.alasan}` : ""}
                    </p>
                  </div>
                  <BadgeStatusPagu status={t.status} />
                </div>
                <Tabel kolom={["Nama Kebutuhan", "Jumlah Anggaran"]}>
                  {t.rincian.map((r, j) => (
                    <tr key={r.idRincianTambahan ?? j}>
                      <td className="font-semibold text-[#0F2E24]">{r.kebutuhan}</td>
                      <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                        {formatRupiah(r.jumlahAnggaran)}
                      </td>
                    </tr>
                  ))}
                </Tabel>
                {t.catatanVerifikasi && t.status === "Revisi" ? (
                  <p className="mt-3 rounded-xl bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]">
                    Catatan Kepala Sekolah: {t.catatanVerifikasi}
                  </p>
                ) : null}
                {t.alasanPenarikan && t.status === "Draft" ? (
                  <p className="mt-3 rounded-xl bg-[#FFF7ED] px-4 py-3 text-sm font-semibold text-[#9A3412]">
                    Tambahan pagu ditarik Waka: {t.alasanPenarikan}. Rinciannya
                    bisa diedit lagi, lalu diajukan ulang.
                  </p>
                ) : null}
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end [&>button]:w-full sm:[&>button]:w-auto">
                  {t.status === "Draft" || t.status === "Revisi" ? (
                    <>
                      <button type="button" className={kelasTombolKedua}
                        onClick={() => editTambahan(t)}>
                        Edit Tambahan
                      </button>
                      <button type="button"
                        className="rounded-xl bg-[#FEE2E2] px-4 py-2.5 text-sm font-bold text-[#B91C1C] hover:bg-[#FECACA]"
                        onClick={() => void hapusDraftTambahan(t)}>
                        Hapus Draft
                      </button>
                    </>
                  ) : null}
                  {t.status === "Diajukan" ? (
                    <button type="button"
                      className="rounded-xl border border-[#EA580C] bg-white px-4 py-2.5 text-sm font-bold text-[#C2410C] hover:bg-[#FFF7ED]"
                      onClick={() => {
                        setModalTarikTambahan(t);
                        setAlasanTarikTambahan("");
                        setPesanError(null);
                      }}>
                      Tarik Tambahan Pagu
                    </button>
                  ) : null}
                </div>
              </section>
            ))}
          </div>

          {formTambahan ? (
            <section ref={formTambahanRef} id="form-tambahan-pagu"
              className="mt-5 scroll-mt-24 rounded-2xl border-2 border-[#0B6B4F] bg-[#F2F8F4] p-5">
              <fieldset disabled={menyimpanTambahan} className="min-w-0">
              <h3 className="text-base font-extrabold text-[#0F2E24]">
                {formTambahan.jenis === "Kegiatan Baru"
                  ? "Tambah Kegiatan Baru"
                  : `Ajukan Tambahan Anggaran — ${formTambahan.namaKegiatan}`}
              </h3>
              <p className="mt-1 text-sm text-[#5F7166]">
                Rincikan kebutuhan langsung jumlah anggarannya tanpa volume,
                lalu ajukan tambahan pagu ini ke Kepala Sekolah.
              </p>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <label className="block">
                  <span className={kelasLabel}>Nama Kegiatan</span>
                  <input className={kelasInput} value={formTambahan.namaKegiatan}
                    aria-label="Nama kegiatan tambahan pagu"
                    maxLength={160}
                    aria-invalid={tampilValidasiTambahan && !formTambahan.namaKegiatan.trim()}
                    disabled={formTambahan.jenis === "Tambahan Kegiatan"}
                    placeholder="Contoh: Publikasi PPDB"
                    onChange={(e) => setFormTambahan({
                      ...formTambahan, namaKegiatan: e.target.value,
                    })} />
                </label>
                <label className="block">
                  <span className={kelasLabel}>Semester</span>
                  <select className={kelasInput} value={formTambahan.semester}
                    aria-label="Semester kegiatan tambahan pagu"
                    disabled={formTambahan.jenis === "Tambahan Kegiatan"}
                    onChange={(e) => setFormTambahan({
                      ...formTambahan,
                      semester: e.target.value as IsianTambahanPagu["semester"],
                    })}>
                    <option value="Ganjil">Ganjil {TAHUN_ANGGARAN}</option>
                    <option value="Genap">Genap {TAHUN_ANGGARAN}</option>
                  </select>
                </label>
              </div>
              <div className="mt-4 grid gap-3">
                {formTambahan.rincian.map((r: RincianTambahanPagu, j: number) => (
                  <div key={j} className="flex flex-wrap items-end gap-3">
                    <label className="w-full flex-1 sm:min-w-[240px]">
                      <span className={kelasLabel}>Nama Kebutuhan</span>
                      <input className={kelasInput} value={r.kebutuhan}
                        aria-label={`Nama kebutuhan tambahan ${j + 1}`}
                        maxLength={160}
                        aria-invalid={tampilValidasiTambahan && !r.kebutuhan.trim()}
                        placeholder="Contoh: Cetak Spanduk"
                        onChange={(e) => setFormTambahan({
                          ...formTambahan,
                          rincian: formTambahan.rincian.map((x, b) =>
                            b === j ? { ...x, kebutuhan: e.target.value } : x),
                        })} />
                    </label>
                    <label className="w-full sm:w-56">
                      <span className={kelasLabel}>Jumlah Anggaran</span>
                      <input className={`${kelasInput} text-right tabular-nums`}
                        aria-label={`Jumlah anggaran kebutuhan tambahan ${j + 1}`}
                        inputMode="numeric"
                        type="number" min="1" step="1" value={r.jumlahAnggaran || ""}
                        aria-invalid={tampilValidasiTambahan
                          && (!Number.isSafeInteger(r.jumlahAnggaran) || r.jumlahAnggaran <= 0)}
                        placeholder="0"
                        onChange={(e) => setFormTambahan({
                          ...formTambahan,
                          rincian: formTambahan.rincian.map((x, b) =>
                            b === j
                              ? { ...x, jumlahAnggaran: Number(e.target.value) }
                              : x),
                        })} />
                    </label>
                    <button type="button"
                      aria-label={`Hapus rincian tambahan ${j + 1}`}
                      className="inline-flex min-h-[44px] items-center rounded-lg bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA]"
                      onClick={() => setFormTambahan({
                        ...formTambahan,
                        rincian: formTambahan.rincian.filter((_, b) => b !== j),
                      })}>
                      Hapus
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" className={`${kelasTombolKedua} mt-4 w-full sm:w-auto`}
                onClick={() => setFormTambahan({
                  ...formTambahan,
                  rincian: [...formTambahan.rincian,
                    { kebutuhan: "", jumlahAnggaran: 0 }],
                })}>
                <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Rincian
              </button>
              <label className="mt-4 block">
                <span className={kelasLabel}>
                  Alasan <span className="text-[#B91C1C]">*</span> (wajib diisi)
                </span>
                <input className={kelasInput} value={formTambahan.alasan}
                  aria-label="Alasan tambahan pagu"
                  maxLength={1000}
                  aria-invalid={tampilValidasiTambahan && !formTambahan.alasan.trim()}
                  placeholder="Contoh: Kebutuhan peserta bertambah"
                  onChange={(e) => setFormTambahan({
                    ...formTambahan, alasan: e.target.value,
                  })} />
              </label>
              <p className="mt-4 rounded-xl bg-[#E6F4EC] px-4 py-3 text-sm text-[#0F2E24]">
                Total tambahan <strong>{formatRupiah(totalFormTambahan)}</strong>.
                {kegiatanFormTambahan ? (
                  <> Anggaran {kegiatanFormTambahan.namaKegiatan} berubah dari{" "}
                  <strong>{formatRupiah(kegiatanFormTambahan.anggaranKegiatan)}</strong>{" "}
                  menjadi{" "}
                  <strong>{formatRupiah(
                    kegiatanFormTambahan.anggaranKegiatan + totalFormTambahan)}</strong>{" "}
                  sesudah disetujui.</>
                ) : null}{" "}
                Total pagu bidang berubah dari{" "}
                <strong>{formatRupiah(pagu.jumlahPagu)}</strong> menjadi{" "}
                <strong>{formatRupiah(pagu.jumlahPagu + totalFormTambahan)}</strong>{" "}
                sesudah disetujui Kepala Sekolah.
              </p>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end [&>button]:w-full sm:[&>button]:w-auto">
                <button type="button" className={kelasTombolKedua}
                  disabled={menyimpanTambahan}
                  onClick={tutupFormTambahan}>
                  Batal
                </button>
                <button type="button" className={kelasTombolKedua}
                  disabled={menyimpanTambahan || memuatTambahan || Boolean(errorTambahan)}
                  onClick={() => void simpanTambahan(false)}>
                  {menyimpanTambahan ? "Menyimpan…" : "Simpan Draft Tambahan"}
                </button>
                <button type="button" className={kelasTombolUtama}
                  disabled={menyimpanTambahan || memuatTambahan || Boolean(errorTambahan)}
                  onClick={() => void simpanTambahan(true)}>
                  <Ikon nama="check" className="h-[18px] w-[18px]" />
                  {menyimpanTambahan ? "Mengajukan…"
                    : "Ajukan Tambahan Pagu ke Kepala Sekolah"}
                </button>
              </div>
              </fieldset>
            </section>
          ) : null}
        </Kartu>
      ) : null}

      {pagu.statusPagu === "Disetujui" && kegiatan.length >= 2 ? (
        <Kartu>
          <JudulKartu judul="Alihkan Anggaran Antar Kegiatan"
            keterangan="Waka memilih rincian asal dan rincian tujuan, jadi uang yang dialihkan jelas masuk ke kebutuhan apa. Rincian tujuan yang sudah ada digabung bertambah satu baris, atau buat rincian baru. Pengalihan langsung berlaku, total pagu bidang tetap, dan Bendahara menerima notifikasi rincian asal dan tujuannya." />
          <fieldset disabled={mengalihkan} className="min-w-0">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className={kelasLabel}>Kegiatan Asal (berlebih)</span>
              <select className={kelasInput} value={asalAlih} aria-label="Kegiatan asal pengalihan"
                aria-invalid={tampilValidasiAlih && !asalAlih}
                onChange={(e) => {
                  setAsalAlih(Number(e.target.value));
                  setRincianAsalAlih(0);
                }}>
                <option value={0}>Pilih kegiatan asal</option>
                {kegiatan.map((k) => (
                  <option key={k.idKegiatan} value={k.idKegiatan}>
                    {k.namaKegiatan} — Semester {k.semester} (sisa {formatRupiah(k.sisaAnggaranKegiatan)})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={kelasLabel}>
                Rincian Asal (uang diambil dari kebutuhan ini)
              </span>
              <select className={kelasInput} value={rincianAsalAlih} aria-label="Rincian asal pengalihan"
                aria-invalid={tampilValidasiAlih && !rincianAsalAlih}
                disabled={!kegiatanAsal}
                onChange={(e) => setRincianAsalAlih(Number(e.target.value))}>
                <option value={0}>Pilih rincian asal</option>
                {(kegiatanAsal?.rincian ?? []).map((r) => (
                  <option key={r.idDetailAlokasi} value={r.idDetailAlokasi}>
                    {r.kebutuhan} — Anggaran {formatRupiah(r.jumlahAnggaran)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={kelasLabel}>Jumlah Dialihkan</span>
              <input className={kelasInput} type="number" min="1" step="1" inputMode="numeric" aria-label="Jumlah dialihkan"
                aria-invalid={tampilValidasiAlih
                  && (!Number.isSafeInteger(jumlahAlih) || jumlahAlih <= 0 || jumlahAlih > maksAlih)}
                max={maksAlih || undefined}
                value={jumlahAlih || ""} placeholder="Contoh: 500000"
                onChange={(e) => setJumlahAlih(Number(e.target.value))} />
              {rincianAsal ? (
                <span className="mt-1 block text-xs text-[#5F7166]">
                  Maks. sisa rincian {formatRupiah(maksAlih)}
                </span>
              ) : null}
            </label>
            <label className="block">
              <span className={kelasLabel}>Kegiatan Tujuan (kekurangan)</span>
              <select className={kelasInput} value={tujuanAlih} aria-label="Kegiatan tujuan pengalihan"
                aria-invalid={tampilValidasiAlih && (!tujuanAlih || tujuanAlih === asalAlih)}
                onChange={(e) => {
                  setTujuanAlih(Number(e.target.value));
                  setRincianTujuanAlih(0);
                }}>
                <option value={0}>Pilih kegiatan tujuan</option>
                {kegiatan.map((k) => (
                  <option key={k.idKegiatan} value={k.idKegiatan}>
                    {k.namaKegiatan} — Semester {k.semester} (sisa {formatRupiah(k.sisaAnggaranKegiatan)})
                  </option>
                ))}
              </select>
            </label>
          </div>
          {kegiatanTujuan ? (
            <div className="mt-4">
              <span className={kelasLabel}>
                Rincian Tujuan (uang masuk ke kebutuhan ini)
              </span>
              <div className="grid gap-2">
                {kegiatanTujuan.rincian.map((r) => (
                  <label key={r.idDetailAlokasi}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 ${
                      rincianTujuanAlih === r.idDetailAlokasi
                        ? "border-[#0B6B4F] bg-[#E6F4EC]"
                        : "border-[#DCE8DF] bg-white"}`}>
                    <input type="radio" name="rincian-tujuan-alih"
                      className="mt-1"
                      checked={rincianTujuanAlih === r.idDetailAlokasi}
                      onChange={() =>
                        setRincianTujuanAlih(r.idDetailAlokasi ?? 0)} />
                    <span>
                      <span className="block text-sm font-bold text-[#0F2E24]">
                        {r.kebutuhan} — rincian yang sudah ada
                      </span>
                      <span className="block text-xs text-[#5F7166]">
                        {formatRupiah(r.jumlahAnggaran)}
                        {jumlahAlih > 0
                          ? ` menjadi ${formatRupiah(r.jumlahAnggaran + jumlahAlih)} (digabung, bertambah)`
                          : " (digabung, bertambah)"}
                      </span>
                    </span>
                  </label>
                ))}
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 ${
                    rincianTujuanAlih === "baru"
                      ? "border-[#0B6B4F] bg-[#E6F4EC]"
                      : "border-[#DCE8DF] bg-white"}`}>
                  <input type="radio" name="rincian-tujuan-alih"
                    className="mt-1"
                    checked={rincianTujuanAlih === "baru"}
                    onChange={() => setRincianTujuanAlih("baru")} />
                  <span className="w-full">
                    <span className="block text-sm font-bold text-[#0F2E24]">
                      + Buat rincian baru
                    </span>
                    <span className="block text-xs text-[#5F7166]">
                      Ketik nama kebutuhan baru di kegiatan tujuan
                    </span>
                    {rincianTujuanAlih === "baru" ? (
                      <input className={`${kelasInput} mt-2`} aria-label="Nama rincian tujuan baru"
                        value={namaRincianBaruAlih} maxLength={160}
                        aria-invalid={tampilValidasiAlih && !namaRincianBaruAlih.trim()}
                        placeholder="Contoh: ATK"
                        onChange={(e) =>
                          setNamaRincianBaruAlih(e.target.value)} />
                    ) : null}
                  </span>
                </label>
              </div>
            </div>
          ) : null}
          <label className="mt-4 block">
            <span className={kelasLabel}>Alasan Pengalihan (wajib)</span>
            <input className={kelasInput} value={alasanAlih} maxLength={1000} aria-label="Alasan pengalihan"
              aria-invalid={tampilValidasiAlih && !alasanAlih.trim()}
              placeholder="Contoh: Konsumsi peserta bertambah, anggaran transportasi berlebih"
              onChange={(e) => setAlasanAlih(e.target.value)} />
          </label>
          {kegiatanAsal && kegiatanTujuan && rincianAsal && jumlahAlih > 0 ? (
            <div className="mt-4 rounded-xl bg-[#E6F4EC] px-4 py-3 text-sm text-[#0F2E24]">
              <p className="font-extrabold">
                Pratinjau Sebelum &gt; Sesudah Pengalihan
              </p>
              <p className="mt-1">
                {kegiatanAsal.namaKegiatan} — {rincianAsal.kebutuhan}{" "}
                {formatRupiah(rincianAsal.jumlahAnggaran)} menjadi{" "}
                <strong>
                  {formatRupiah(rincianAsal.jumlahAnggaran - jumlahAlih)}
                </strong>
                ; anggaran kegiatan menjadi{" "}
                <strong>
                  {formatRupiah(kegiatanAsal.anggaranKegiatan - jumlahAlih)}
                </strong>{" "}
                (sisa {formatRupiah(
                  kegiatanAsal.sisaAnggaranKegiatan - jumlahAlih)}).
              </p>
              <p className="mt-1">
                {kegiatanTujuan.namaKegiatan} —{" "}
                {rincianTujuan
                  ? `${rincianTujuan.kebutuhan} ${formatRupiah(rincianTujuan.jumlahAnggaran)} menjadi `
                  : `${namaRincianBaruAlih.trim() || "Rincian baru"} menjadi `}
                <strong>
                  {formatRupiah(
                    (rincianTujuan?.jumlahAnggaran ?? 0) + jumlahAlih)}
                </strong>
                ; anggaran kegiatan menjadi{" "}
                <strong>
                  {formatRupiah(kegiatanTujuan.anggaranKegiatan + jumlahAlih)}
                </strong>{" "}
                (sisa {formatRupiah(
                  kegiatanTujuan.sisaAnggaranKegiatan + jumlahAlih)}).
              </p>
              <p className="mt-1">
                Total pagu bidang tetap {formatRupiah(pagu.jumlahPagu)}.
              </p>
              {jumlahAlih > maksAlih ? (
                <p className="mt-1 font-bold text-[#B91C1C]">
                  Jumlah melebihi maks. sisa rincian asal{" "}
                  {formatRupiah(maksAlih)}.
                </p>
              ) : null}
            </div>
          ) : null}
          <button type="button" className={`${kelasTombolUtama} mt-4 w-full sm:w-auto`}
            disabled={mengalihkan || statusMuatKegiatan === "memuat"
              || (jumlahAlih > 0 && jumlahAlih > maksAlih)}
            onClick={() => void alihkan()}>
            <Ikon nama="refresh" className="h-[18px] w-[18px]" />
            {mengalihkan ? "Mengalihkan…" : "Alihkan Anggaran"}
          </button>
          </fieldset>
        </Kartu>
      ) : null}

      <Kartu>
        <JudulKartu judul="Riwayat Pemakaian Pagu"
          keterangan={`Pengajuan RAB Bidang ${namaBidang} berstatus Terverifikasi pada Tahun Anggaran ${TAHUN_ANGGARAN}`} />
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Kegiatan Sumber", "Pengaju", "Tanggal", "Total Biaya"]}>
          {terverifikasi.length === 0 ? (
            <tr><td colSpan={6} className="py-6 text-center text-sm text-[#5F7166]">
              Belum ada pengajuan terverifikasi bidang ini.
            </td></tr>
          ) : null}
          {terverifikasi.map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.kegiatanSumber ? `${r.kegiatanSumber} (${r.semesterKegiatanSumber ?? "-"})` : "-"}</td>
              <td>{r.pengaju}</td>
              <td className="whitespace-nowrap">{formatTanggal(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                {formatRupiah(r.totalBiaya)}
              </td>
            </tr>
          ))}
        </Tabel>
      </Kartu>
      {modalTarik ? (
        <div className="modal-layar fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog" aria-modal="true" aria-labelledby="judul-tarik-pagu"
          onClick={() => { if (!menarik) { setModalTarik(false); setAlasanTarik(""); } }}>
          <div ref={modalRef} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}>
            <h2 id="judul-tarik-pagu" className="text-lg font-extrabold text-[#0F2E24]">
              Tarik Pengajuan Pagu ini?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5F7166]">
              Pengajuan pagu bidang {namaBidang} sebesar{" "}
              <strong className="text-[#0F2E24]">{formatRupiah(pagu.jumlahPagu)}</strong>{" "}
              akan ditarik dari daftar tunggu Kepala Sekolah dan kembali
              menjadi <strong>Draft</strong>. Kegiatan dan rinciannya bisa
              diedit lagi, lalu pagu diajukan ulang. Kepala Sekolah melihat
              statusnya kembali Draft beserta alasan penarikannya.
            </p>
            <label className="mt-4 block text-sm font-bold text-[#0F2E24]"
              htmlFor="alasan-penarikan-pagu">
              Alasan Penarikan <span className="text-[#B91C1C]">*</span>
            </label>
            <textarea id="alasan-penarikan-pagu" value={alasanTarik} maxLength={1000} disabled={menarik}
              onChange={(e) => setAlasanTarik(e.target.value)} rows={3}
              placeholder="Contoh: Salah input jumlah anggaran ATK"
              className="mt-1.5 w-full rounded-xl border border-[#DCE8DF] bg-[#EEF5F0] px-3.5 py-2.5 text-sm text-[#14201A] outline-none focus:border-[#0B6B4F]" />
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" disabled={menarik}
                onClick={() => { setModalTarik(false); setAlasanTarik(""); }}
                className="rounded-xl bg-[#E6F4EC] px-4 py-2.5 text-sm font-bold text-[#0B6B4F] hover:bg-[#DDF0E6] disabled:opacity-60">
                Kembali
              </button>
              <button type="button" disabled={menarik || !alasanTarik.trim()}
                onClick={tarikPagu}
                className="rounded-xl bg-[#EA580C] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#C2410C] disabled:opacity-60">
                {menarik ? "Menarik…" : "Ya, Tarik Pengajuan Pagu"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {modalTarikTambahan ? (
        <div className="modal-layar fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog" aria-modal="true" aria-labelledby="judul-tarik-tambahan"
          onClick={() => { if (!menarik) { setModalTarikTambahan(null); setAlasanTarikTambahan(""); } }}>
          <div ref={modalRef} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}>
            <h2 id="judul-tarik-tambahan" className="text-lg font-extrabold text-[#0F2E24]">
              Tarik Tambahan Pagu ini?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5F7166]">
              Tambahan pagu {modalTarikTambahan.jenis.toLowerCase()}{" "}
              <strong className="text-[#0F2E24]">{modalTarikTambahan.namaKegiatan}</strong>{" "}
              sebesar {formatRupiah(modalTarikTambahan.totalTambahan)} akan
              ditarik dari daftar tunggu Kepala Sekolah dan kembali menjadi{" "}
              <strong>Draft</strong> untuk diedit dan diajukan ulang.
            </p>
            <label className="mt-4 block text-sm font-bold text-[#0F2E24]"
              htmlFor="alasan-penarikan-tambahan">
              Alasan Penarikan <span className="text-[#B91C1C]">*</span>
            </label>
            <textarea id="alasan-penarikan-tambahan" value={alasanTarikTambahan} maxLength={1000} disabled={menarik}
              onChange={(e) => setAlasanTarikTambahan(e.target.value)} rows={3}
              placeholder="Contoh: Salah input jumlah anggaran tambahan"
              className="mt-1.5 w-full rounded-xl border border-[#DCE8DF] bg-[#EEF5F0] px-3.5 py-2.5 text-sm text-[#14201A] outline-none focus:border-[#0B6B4F]" />
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" disabled={menarik}
                onClick={() => { setModalTarikTambahan(null); setAlasanTarikTambahan(""); }}
                className="rounded-xl bg-[#E6F4EC] px-4 py-2.5 text-sm font-bold text-[#0B6B4F] hover:bg-[#DDF0E6] disabled:opacity-60">
                Kembali
              </button>
              <button type="button" disabled={menarik || !alasanTarikTambahan.trim()}
                onClick={tarikTambahan}
                className="rounded-xl bg-[#EA580C] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#C2410C] disabled:opacity-60">
                {menarik ? "Menarik…" : "Ya, Tarik Tambahan Pagu"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
