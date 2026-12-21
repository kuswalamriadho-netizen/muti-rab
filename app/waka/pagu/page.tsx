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
import { formatRupiah, formatTanggal } from "@/lib/format";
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

export default function AlokasiWaka() {
  const bidang = useBidangWaka();
  const namaBidang = bidang ?? "Bidang Anda";
  const { daftar, sumber, segarkan } = usePaguAnggaran();
  const pagu = paguBidangAtauKosong(daftar, bidang, sumber);
  const [errorKegiatan, setErrorKegiatan] = useState<string | null>(null);
  const [errorTambahan, setErrorTambahan] = useState<string | null>(null);
  const bisaEdit = sumber === "supabase" && Boolean(bidang)
    && !errorKegiatan
    && (pagu.statusPagu === "Draft" || pagu.statusPagu === "Revisi");
  const [kegiatan, setKegiatan] = useState<KegiatanAlokasiPagu[]>([]);
  const [sudahDimuat, setSudahDimuat] = useState(0);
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

  useEffect(() => {
    if (!pagu.idPagu || sudahDimuat === pagu.idPagu) return;
    setSudahDimuat(pagu.idPagu);
    ambilKegiatanAlokasiHasil(pagu.idPagu).then((hasil) => {
      setKegiatan(hasil.kegiatan); setErrorKegiatan(hasil.error);
    });
  }, [pagu.idPagu, sudahDimuat]);

  const muatTambahan = () => {
    if (bidang) ambilTambahanPaguHasil(bidang).then((hasil) => {
      setTambahan(hasil.daftar); setErrorTambahan(hasil.error);
    });
  };
  useEffect(muatTambahan, [bidang, pagu.statusPagu]);

  // Tombol Ajukan Tambahan Anggaran di rekap dashboard mengarah ke
  // halaman ini dengan ?tambahan=<idKegiatan>: form tambahan
  // kegiatan itu langsung dibuka.
  useEffect(() => {
    if (pagu.statusPagu !== "Disetujui" || kegiatan.length === 0 || formTambahan)
      return;
    const id = Number(new URLSearchParams(window.location.search)
      .get("tambahan"));
    const k = kegiatan.find((x) => x.idKegiatan === id);
    if (k && bidang) {
      setFormTambahan({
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

  const ubahKegiatan = (i: number, patch: Partial<KegiatanAlokasiPagu>) =>
    setKegiatan((lama) => lama.map((k, j) => (j === i ? { ...k, ...patch } : k)));
  const ubahRincian = (i: number, j: number, patch: Partial<DetailAlokasiPagu>) =>
    setKegiatan((lama) => lama.map((k, a) => (a === i
      ? { ...k, rincian: k.rincian.map((r, b) => (b === j ? { ...r, ...patch } : r)) }
      : k)));

  const simpan = async (ajukan: boolean) => {
    if (!bidang || !bisaEdit || menyimpan) return;
    setPesan(null); setPesanError(null); setMenyimpan(true);
    const hasil = await simpanAlokasiWaka(bidang, kegiatan, ajukan);
    setMenyimpan(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setPesan(hasil.pesan);
    setSudahDimuat(0);
    segarkan();
  };

  const alihkan = async () => {
    if (mengalihkan || sumber !== "supabase") return;
    setPesan(null); setPesanError(null); setMengalihkan(true);
    const hasil = await alihkanAnggaranKegiatan({
      idKegiatanAsal: asalAlih,
      idRincianAsal: rincianAsalAlih,
      idKegiatanTujuan: tujuanAlih,
      idRincianTujuan: rincianTujuanAlih === "baru"
        ? null : rincianTujuanAlih || null,
      namaRincianTujuanBaru: namaRincianBaruAlih,
      jumlah: jumlahAlih, alasan: alasanAlih,
    });
    setMengalihkan(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setPesan(hasil.pesan);
    setJumlahAlih(0); setAlasanAlih("");
    setRincianAsalAlih(0); setRincianTujuanAlih(0);
    setNamaRincianBaruAlih("");
    setSudahDimuat(0);
    segarkan();
  };
  const tarikPagu = async () => {
    if (!bidang) return;
    setPesan(null); setPesanError(null); setMenarik(true);
    const hasil = await tarikPengajuanPagu(bidang, alasanTarik);
    setMenarik(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setModalTarik(false); setAlasanTarik("");
    setPesan(hasil.pesan);
    segarkan();
  };
  const bukaTambahanBaru = () => {
    if (!bidang) return;
    setFormTambahan({
      bidang, jenis: "Kegiatan Baru", idKegiatan: null,
      namaKegiatan: "", semester: "Genap", alasan: "",
      rincian: [{ kebutuhan: "", jumlahAnggaran: 0 }],
    });
  };
  const bukaTambahanKegiatan = (k: KegiatanAlokasiPagu) => {
    if (!bidang) return;
    setFormTambahan({
      bidang, jenis: "Tambahan Kegiatan", idKegiatan: k.idKegiatan,
      namaKegiatan: k.namaKegiatan, semester: k.semester, alasan: "",
      rincian: [{ kebutuhan: "", jumlahAnggaran: 0 }],
    });
  };
  const editTambahan = (t: PengajuanTambahanPagu) => {
    setFormTambahan({
      idTambahan: t.idTambahan, bidang: t.bidang, jenis: t.jenis,
      idKegiatan: t.idKegiatan, namaKegiatan: t.namaKegiatan,
      semester: t.semester, alasan: t.alasan,
      rincian: t.rincian.length > 0 ? t.rincian
        : [{ kebutuhan: "", jumlahAnggaran: 0 }],
    });
  };
  const simpanTambahan = async (ajukan: boolean) => {
    if (!formTambahan || menyimpanTambahan || sumber !== "supabase" || errorTambahan) return;
    setPesan(null); setPesanError(null); setMenyimpanTambahan(true);
    const hasil = await simpanTambahanPagu(formTambahan, ajukan);
    setMenyimpanTambahan(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setPesan(hasil.pesan);
    setFormTambahan(null);
    muatTambahan();
  };
  const hapusDraftTambahan = async (t: PengajuanTambahanPagu) => {
    if (!window.confirm(`Hapus draft tambahan ${t.namaKegiatan}?`)) return;
    setPesan(null); setPesanError(null);
    const hasil = await hapusTambahanPagu(t.idTambahan);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setPesan(hasil.pesan);
    if (formTambahan?.idTambahan === t.idTambahan) setFormTambahan(null);
    muatTambahan();
  };
  const tarikTambahan = async () => {
    if (!modalTarikTambahan) return;
    setPesan(null); setPesanError(null); setMenarik(true);
    const hasil = await tarikTambahanPagu(
      modalTarikTambahan.idTambahan, alasanTarikTambahan);
    setMenarik(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setModalTarikTambahan(null); setAlasanTarikTambahan("");
    setPesan(hasil.pesan);
    muatTambahan();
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
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KartuRingkasan label="Pagu Disetujui" nilai={formatRupiah(pagu.statusPagu === "Disetujui" ? pagu.jumlahPagu : 0)} ikon="wallet" indeksWarna={0} />
        <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(pagu.totalTerpakai)} ikon="chart" indeksWarna={1}
          keterangan={pagu.jumlahPagu === 0 && pagu.totalTerpakai > 0
            ? "Riwayat pengajuan terverifikasi; pagu belum disusun" : undefined} />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(pagu.statusPagu === "Disetujui" ? pagu.sisaPagu : 0)} ikon="calculator" indeksWarna={2} />
        <KartuRingkasan label={pagu.statusPagu === "Disetujui" ? "Total Rincian Kegiatan" : "Total Pagu Diajukan"} nilai={formatRupiah(total)} ikon="file" indeksWarna={3} />
      </div>

      {pesan ? <PesanSukses pesan={pesan} /> : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}
      {errorKegiatan ? <PesanError pesan={errorKegiatan} /> : null}
      {errorTambahan ? <PesanError pesan={errorTambahan} /> : null}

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
            {pagu.statusPagu === "Disetujui"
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
              <button type="button" className={`${kelasTombolUtama} mt-4`}
                onClick={() => setKegiatan([kegiatanKosong(1)])}>
                <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Kegiatan Pertama
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="grid gap-5">
          {kegiatan.map((k, i) => (
            <section key={k.idKegiatan ?? `baru-${i}`}
              className="rounded-2xl border border-[#DCE8DF] bg-white p-5">
              <div className="mb-4 flex flex-wrap items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0B6B4F] text-base font-extrabold text-white">
                  {i + 1}
                </span>
                <label className="min-w-[240px] flex-1">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#5F7166]">
                    Kegiatan {i + 1}
                  </span>
                  <input className={`${kelasInput} mt-1 text-base font-bold`}
                    value={k.namaKegiatan} disabled={!bisaEdit}
                    placeholder="Nama kegiatan, contoh: Kegiatan Magang"
                    onChange={(e) => ubahKegiatan(i, { namaKegiatan: e.target.value })} />
                </label>
                <label className="w-44">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#5F7166]">
                    Semester
                  </span>
                  <select className={`${kelasInput} mt-1`} value={k.semester}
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
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA]">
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
                        placeholder="Contoh: Uang Transportasi"
                        onChange={(e) => ubahRincian(i, j, { kebutuhan: e.target.value })} />
                    </td>
                    <td className="w-56">
                      <input className={`${kelasInput} text-right tabular-nums`}
                        type="number" min="1" step="1" disabled={!bisaEdit}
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
                          className="inline-flex items-center gap-1 rounded-lg bg-[#FEE2E2] px-3 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA]">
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
                <button type="button" className={`${kelasTombolKedua} mt-4`}
                  onClick={() => ubahKegiatan(i, {
                    rincian: [...k.rincian, rincianKosong()],
                  })}>
                  <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Rincian
                </button>
              ) : null}
              {pagu.statusPagu === "Disetujui" && k.idKegiatan ? (
                <button type="button" className={`${kelasTombolKedua} mt-4`}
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
          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-[#E6F4EC] px-5 py-4">
            <div className="min-w-[220px] flex-1">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#5F7166]">
                Total Pagu Diajukan ke Kepala Sekolah
              </p>
              <p className="text-2xl font-extrabold tabular-nums text-[#06392B]">
                {formatRupiah(total)}
              </p>
              <p className="text-[13px] text-[#5F7166]">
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
                  {menyimpan ? "Mengajukan…" : "Ajukan Pagu ke Kepala Sekolah"}
                </button>
              </>
            ) : null}
          </div>
        ) : null}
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
                className="rounded-2xl border border-[#DCE8DF] bg-white p-5">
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
                <div className="mt-4 flex flex-wrap justify-end gap-2">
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
                    disabled={formTambahan.jenis === "Tambahan Kegiatan"}
                    placeholder="Contoh: Publikasi PPDB"
                    onChange={(e) => setFormTambahan({
                      ...formTambahan, namaKegiatan: e.target.value,
                    })} />
                </label>
                <label className="block">
                  <span className={kelasLabel}>Semester</span>
                  <select className={kelasInput} value={formTambahan.semester}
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
                    <label className="min-w-[240px] flex-1">
                      <span className={kelasLabel}>Nama Kebutuhan</span>
                      <input className={kelasInput} value={r.kebutuhan}
                        placeholder="Contoh: Cetak Spanduk"
                        onChange={(e) => setFormTambahan({
                          ...formTambahan,
                          rincian: formTambahan.rincian.map((x, b) =>
                            b === j ? { ...x, kebutuhan: e.target.value } : x),
                        })} />
                    </label>
                    <label className="w-56">
                      <span className={kelasLabel}>Jumlah Anggaran</span>
                      <input className={`${kelasInput} text-right tabular-nums`}
                        type="number" min="1" step="1" value={r.jumlahAnggaran || ""}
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
                      className="rounded-lg bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA]"
                      onClick={() => setFormTambahan({
                        ...formTambahan,
                        rincian: formTambahan.rincian.filter((_, b) => b !== j),
                      })}>
                      Hapus
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" className={`${kelasTombolKedua} mt-4`}
                onClick={() => setFormTambahan({
                  ...formTambahan,
                  rincian: [...formTambahan.rincian,
                    { kebutuhan: "", jumlahAnggaran: 0 }],
                })}>
                <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Rincian
              </button>
              <label className="mt-4 block">
                <span className={kelasLabel}>
                  Alasan {formTambahan.jenis === "Tambahan Kegiatan"
                    ? <span className="text-[#B91C1C]">*</span> : "(bila ada)"}
                </span>
                <input className={kelasInput} value={formTambahan.alasan}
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
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button type="button" className={kelasTombolKedua}
                  disabled={menyimpanTambahan}
                  onClick={() => setFormTambahan(null)}>
                  Batal
                </button>
                <button type="button" className={kelasTombolKedua}
                  disabled={menyimpanTambahan}
                  onClick={() => void simpanTambahan(false)}>
                  {menyimpanTambahan ? "Menyimpan…" : "Simpan Draft Tambahan"}
                </button>
                <button type="button" className={kelasTombolUtama}
                  disabled={menyimpanTambahan}
                  onClick={() => void simpanTambahan(true)}>
                  <Ikon nama="check" className="h-[18px] w-[18px]" />
                  {menyimpanTambahan ? "Mengajukan…"
                    : "Ajukan Tambahan Pagu ke Kepala Sekolah"}
                </button>
              </div>
            </section>
          ) : null}
        </Kartu>
      ) : null}

      {pagu.statusPagu === "Disetujui" && kegiatan.length >= 2 ? (
        <Kartu>
          <JudulKartu judul="Alihkan Anggaran Antar Kegiatan"
            keterangan="Waka memilih rincian asal dan rincian tujuan, jadi uang yang dialihkan jelas masuk ke kebutuhan apa. Rincian tujuan yang sudah ada digabung bertambah satu baris, atau buat rincian baru. Pengalihan langsung berlaku, total pagu bidang tetap, dan Bendahara menerima notifikasi rincian asal dan tujuannya." />
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className={kelasLabel}>Kegiatan Asal (berlebih)</span>
              <select className={kelasInput} value={asalAlih}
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
              <select className={kelasInput} value={rincianAsalAlih}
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
              <input className={kelasInput} type="number" min="1" step="1"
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
              <select className={kelasInput} value={tujuanAlih}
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
                      <input className={`${kelasInput} mt-2`}
                        value={namaRincianBaruAlih}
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
            <input className={kelasInput} value={alasanAlih}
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
          <button type="button" className={`${kelasTombolUtama} mt-4`}
            disabled={mengalihkan || jumlahAlih > maksAlih}
            onClick={() => void alihkan()}>
            <Ikon nama="refresh" className="h-[18px] w-[18px]" />
            {mengalihkan ? "Mengalihkan…" : "Alihkan Anggaran"}
          </button>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog" aria-modal="true" aria-labelledby="judul-tarik-pagu">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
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
            <textarea id="alasan-penarikan-pagu" value={alasanTarik}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog" aria-modal="true" aria-labelledby="judul-tarik-tambahan">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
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
            <textarea id="alasan-penarikan-tambahan" value={alasanTarikTambahan}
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
