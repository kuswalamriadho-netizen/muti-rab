"use client";

// Verifikasi pengajuan Waka: pengajuan yang dipilih dari daftar
// Verifikasi RAB/Dashboard (?id=<id_rab>) dimuat dari database, keputusan
// Setujui/Revisi/Tolak + catatan disimpan ke tabel verifikasi dan
// status pengajuan diubah. Tanpa ?id, pengajuan berstatus Diajukan
// pertama di bidang Waka yang ditampilkan. Bila database belum
// terbaca, data contoh tampil berlabel jujur dan keputusan hanya
// mengubah tampilan (tidak diklaim tersimpan).

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import { Ikon } from "@/components/icons";
import {
  BadgeStatus, JudulKartu, Kartu, KartuRingkasan, PesanError, PesanSukses,
  ProgressPagu, Tabel, kelasInput, kelasLabel,
} from "@/components/ui";
import { ambilKegiatanSumberBidang, paguBidangDari } from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import {
  ambilPengajuan, ambilSatuPengajuan, labelSumberPengajuan,
  putuskanVerifikasi, type KeputusanDb, type SumberDataPengajuan,
} from "@/lib/data-pengajuan";
import { formatRupiah, formatTanggal } from "@/lib/format";
import type { KegiatanAlokasiPagu, KeputusanVerifikasi, PengajuanRAB, StatusRAB } from "@/lib/types";

const STATUS_HASIL: Record<KeputusanVerifikasi, StatusRAB> = {
  Setujui: "Terverifikasi",
  Revisi: "Revisi",
  Tolak: "Ditolak",
};

// Kunci idempotensi stabil per maksud keputusan: retry sesudah
// respons hilang memakai kunci sama; perubahan keputusan/catatan/
// kegiatan sumber adalah maksud baru sehingga kuncinya berganti.
function kunciBaru(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`;
}

const KEPUTUSAN_DB: Record<KeputusanVerifikasi, KeputusanDb> = {
  Setujui: "terverifikasi",
  Revisi: "revisi",
  Tolak: "ditolak",
};


export default function VerifikasiWaka() {
  const { daftar: daftarPagu, sumber: sumberPagu, segarkan: segarkanPagu } =
    usePaguAnggaran();
  const [rab, setRab] = useState<PengajuanRAB | null>(null);
  const [sumber, setSumber] = useState<SumberDataPengajuan>("memuat");
  const [status, setStatus] = useState<StatusRAB>("Diajukan");
  const [catatan, setCatatan] = useState("");
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [kegiatanSumber, setKegiatanSumber] = useState<KegiatanAlokasiPagu[]>([]);
  const [idSumber, setIdSumber] = useState(0);
  const [memuatKegiatan, setMemuatKegiatan] = useState(false);
  const [pesanKegiatan, setPesanKegiatan] = useState<string | null>(null);
  const [muatUlangKegiatan, setMuatUlangKegiatan] = useState(0);
  const [cobaPutuskan, setCobaPutuskan] = useState(false);
  const kunciKeputusanRef = useRef<{ sidik: string; kunci: string } | null>(null);
  const memutuskanRef = useRef(false);
  const rabRef = useRef<PengajuanRAB | null>(null);
  rabRef.current = rab;

  useEffect(() => {
    let aktif = true;
    const id = Number(new URLSearchParams(window.location.search).get("id"));
    const tampilkan = (r: PengajuanRAB, s: SumberDataPengajuan) => {
      if (!aktif) return;
      setRab(r);
      setStatus(r.status);
      setSumber(s);
      setCatatan("");
    };
    if (id) {
      ambilSatuPengajuan(id).then((dariDb) => {
        if (dariDb) tampilkan(dariDb, "supabase");
        else if (aktif) {
          setSumber("dummy");
          setPesanError("Pengajuan tidak ditemukan atau Anda tidak berhak melihatnya.");
        }
      });
    } else {
      ambilPengajuan([]).then((hasil) => {
        const menunggu = hasil.daftar.find((r) => r.status === "Diajukan");
        const dipilih = menunggu ?? hasil.daftar[0];
        if (dipilih) tampilkan(dipilih, hasil.sumber);
        else {
          setSumber(hasil.sumber);
          setPesanError("Belum ada pengajuan RAB yang masuk ke bidang Anda.");
        }
      });
    }
    return () => { aktif = false; };
  }, []);

  const pagu = rab ? paguBidangDari(daftarPagu, rab.bidang, sumberPagu) : null;
  // Kegiatan sumber dibaca segar per bidang pengajuan setelah
  // pengajuan asli termuat, bukan dari id pagu daftar contoh/cache:
  // cara lama bisa membaca sebelum pagu asli tiba dan dropdown
  // tetap kosong padahal pagu disetujui dan kegiatannya ada.
  useEffect(() => {
    if (sumber !== "supabase" || !rab) return;
    let aktif = true;
    setMemuatKegiatan(true);
    ambilKegiatanSumberBidang(rab.bidang).then((hasil) => {
      if (!aktif) return;
      setKegiatanSumber(hasil.kegiatan);
      setPesanKegiatan(hasil.pesan);
      setMemuatKegiatan(false);
    });
    return () => { aktif = false; };
    // rab utuh sengaja bukan dependensi agar refresh pengajuan tidak
    // memicu muat kegiatan berulang; id+bidang yang menentukan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rab?.idRAB, rab?.bidang, sumber, muatUlangKegiatan]);

  // Kembali ke tab: sisa kegiatan sumber (dan status/total RAB) bisa
  // berubah oleh verifikasi/pengalihan lain. Muat ulang; keputusan
  // terkunci selama kegiatan dimuat (bisaPutuskan di bawah).
  useEffect(() => {
    const segarkanSemua = () => {
      if (document.visibilityState !== "visible") return;
      const sekarang = rabRef.current;
      if (!sekarang) return;
      segarkanPagu();
      setMuatUlangKegiatan((n) => n + 1);
      ambilSatuPengajuan(sekarang.idRAB).then((segar) => {
        if (!segar || rabRef.current?.idRAB !== segar.idRAB) return;
        const berubah = segar.status !== sekarang.status
          || segar.totalBiaya !== sekarang.totalBiaya
          || JSON.stringify(segar.detail) !== JSON.stringify(sekarang.detail);
        setRab(segar);
        setStatus(segar.status);
        if (berubah) setPesanError(
          "Data pengajuan berubah sejak ditampilkan dan sudah dimuat ulang. Periksa rincian/status terbaru sebelum memutuskan.");
      });
    };
    window.addEventListener("focus", segarkanSemua);
    document.addEventListener("visibilitychange", segarkanSemua);
    return () => {
      window.removeEventListener("focus", segarkanSemua);
      document.removeEventListener("visibilitychange", segarkanSemua);
    };
  }, [segarkanPagu]);
  const sumberTerpilih = kegiatanSumber.find((k) => k.idKegiatan === idSumber);
  const bisaPutuskan = Boolean(rab) && sumber === "supabase"
    && status === "Diajukan" && !menyimpan && !memuatKegiatan;
  const bisaSetujui = bisaPutuskan && Boolean(sumberTerpilih)
    && rab !== null && rab.totalBiaya <= (sumberTerpilih?.sisaAnggaranKegiatan ?? 0);

  const putuskan = async (keputusan: KeputusanVerifikasi) => {
    if (!rab || !bisaPutuskan || memutuskanRef.current) return;
    setCobaPutuskan(true);
    setPesan(null); setPesanError(null);
    if (keputusan === "Setujui" && !bisaSetujui) {
      setPesanError("Pilih kegiatan sumber yang sisa anggarannya mencukupi total RAB.");
      return;
    }
    if (keputusan !== "Setujui" && !catatan.trim()) {
      setPesanError("Catatan wajib diisi untuk keputusan Revisi atau Tolak.");
      return;
    }
    const sidik = JSON.stringify([rab.idRAB, keputusan, catatan.trim(),
      keputusan === "Setujui" ? idSumber : null]);
    if (kunciKeputusanRef.current?.sidik !== sidik)
      kunciKeputusanRef.current = { sidik, kunci: kunciBaru() };
    memutuskanRef.current = true;
    setMenyimpan(true);
    try {
    const hasil = await putuskanVerifikasi(
      rab.idRAB, KEPUTUSAN_DB[keputusan], catatan,
      keputusan === "Setujui" ? idSumber : null,
      kunciKeputusanRef.current.kunci);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    kunciKeputusanRef.current = null; // rotasi sesudah sukses
    setStatus(STATUS_HASIL[keputusan]);
    setPesan(hasil.pesan);
    segarkanPagu();
    setMuatUlangKegiatan((n) => n + 1);
    } finally {
      memutuskanRef.current = false;
      setMenyimpan(false);
    }
  };

  if (!rab) {
    return (
      <AppShell peran="Waka" judul="Detail Pengajuan RAB" breadcrumb="Beranda / Verifikasi RAB / Detail Pengajuan">
        {pesanError ? <PesanError pesan={pesanError} /> : null}
        <Kartu><p className="text-sm text-[#5F7166]">
          {sumber === "memuat" ? "Memuat pengajuan dari database…" : "Pengajuan tidak tersedia."}
        </p></Kartu>
      </AppShell>
    );
  }
  const info: [string, string][] = [
    ["Kode RAB", rab.kodeRAB],
    ["Judul Kegiatan", rab.judulKegiatan],
    ["Pengaju", rab.pengaju],
    ["Bidang", rab.bidang],
    ["Tanggal Pengajuan", formatTanggal(rab.tanggalPengajuan)],
    ["Tahun Anggaran", rab.tahunAnggaran],
  ];

  return (
    <AppShell peran="Waka" judul="Detail Pengajuan RAB" breadcrumb="Beranda / Verifikasi RAB / Detail Pengajuan">
      <div className="-mt-2 flex flex-wrap items-center gap-3">
        <Link href="/waka/anggaran" className="inline-flex items-center gap-1 text-sm font-bold text-[#0B6B4F] hover:underline">
          <Ikon nama="back" className="h-4 w-4" /> Kembali
        </Link>
        <BadgeStatus status={status} />
        <span className="text-[13px] text-[#5F7166]">{labelSumberPengajuan(sumber)}</span>
      </div>
      {pesan ? <PesanSukses pesan={pesan} /> : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}

      <Kartu>
        <JudulKartu judul="Informasi Pengajuan" />
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {info.map(([label, nilai]) => (
            <div key={label}>
              <dt className="text-xs font-semibold uppercase tracking-wide text-[#5F7166]">{label}</dt>
              <dd className="mt-1 text-sm font-bold text-[#0F2E24]">{nilai}</dd>
            </div>
          ))}
        </dl>
        {rab.verifikasiTerakhir ? (
          <p className="mt-4 rounded-xl bg-[#EAF4EE] px-4 py-3 text-sm text-[#0F2E24]">
            Keputusan terakhir: <strong>{rab.verifikasiTerakhir.keputusan}</strong> oleh{" "}
            {rab.verifikasiTerakhir.namaWaka}, {formatTanggal(rab.verifikasiTerakhir.tanggalVerifikasi)}.
            Catatan: {rab.verifikasiTerakhir.catatan}
          </p>
        ) : null}
      </Kartu>

      <div className="grid grid-cols-2 gap-3 sm:gap-5 sm:grid-cols-3">
        <KartuRingkasan label="Pagu Disetujui Kepala Sekolah" nilai={formatRupiah(pagu?.statusPagu === "Disetujui" ? pagu?.jumlahPagu ?? 0 : 0)} ikon="wallet" indeksWarna={0} />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(pagu?.statusPagu === "Disetujui" ? pagu?.sisaPagu ?? 0 : 0)} ikon="calculator" indeksWarna={2} />
        <KartuRingkasan label="Total Biaya" nilai={formatRupiah(rab.totalBiaya)} ikon="file" indeksWarna={1} />
      </div>

      <Kartu>
        <JudulKartu judul="Rincian Item Anggaran" />
        <Tabel kolom={["No", "Uraian", "Volume", "Satuan", "Harga Satuan", "Subtotal"]}>
          {rab.detail.map((d, i) => (
            <tr key={d.idDetail}>
              <td>{i + 1}</td>
              <td className="font-semibold text-[#0F2E24]">{d.uraian}</td>
              <td className="text-right tabular-nums">{d.volume.toLocaleString("id-ID")}</td>
              <td>{d.satuan}</td>
              <td className="text-right tabular-nums">{formatRupiah(d.hargaSatuan)}</td>
              <td className="text-right font-semibold tabular-nums">{formatRupiah(d.subtotal)}</td>
            </tr>
          ))}
          <tr className="bg-[#EAF4EE] font-extrabold text-[#06392B]">
            <td colSpan={5} className="text-right">Total Biaya</td>
            <td className="text-right tabular-nums">{formatRupiah(rab.totalBiaya)}</td>
          </tr>
        </Tabel>
      </Kartu>

      <Kartu>
        <JudulKartu judul="Keputusan Verifikasi"
          keterangan="Setujui melanjutkan pengajuan, Revisi mengembalikan ke Staf/Guru untuk diperbaiki, Tolak mengakhiri proses." />
        <label className="mb-4 block">
          <span className={kelasLabel}>
            Sumber Anggaran Kegiatan (wajib dipilih bila menyetujui)
          </span>
          <select className={kelasInput} value={idSumber}
            aria-invalid={cobaPutuskan && (!sumberTerpilih
              || rab.totalBiaya > sumberTerpilih.sisaAnggaranKegiatan)}
            disabled={!bisaPutuskan}
            onChange={(e) => setIdSumber(Number(e.target.value))}>
            <option value={0}>
              {memuatKegiatan
                ? "Memuat kegiatan sumber anggaran…"
                : "Pilih kegiatan sumber anggaran"}
            </option>
            {kegiatanSumber.map((k) => (
              <option key={k.idKegiatan} value={k.idKegiatan}>
                {k.namaKegiatan} — Semester {k.semester} (anggaran {formatRupiah(k.anggaranKegiatan)}, sisa {formatRupiah(k.sisaAnggaranKegiatan)})
              </option>
            ))}
          </select>
          <span className="mt-1.5 block text-[13px] text-[#5F7166]">
            Guru mengajukan langsung ke Waka tanpa memilih kegiatan. Waka memilih
            kegiatan sumbernya di sini; setelah disetujui sisa kegiatan itu dan
            sisa pagu bidang berkurang, kegiatan lain tidak berkurang.
          </span>
        </label>
        {!memuatKegiatan && kegiatanSumber.length === 0 && pesanKegiatan ? (
          <div className="mb-4 rounded-xl bg-[#FEF3C7] px-4 py-3 text-sm text-[#92400E]">
            <p>{pesanKegiatan}</p>
            <button type="button"
              onClick={() => setMuatUlangKegiatan((n) => n + 1)}
              className="mt-2 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-[13px] font-bold text-[#92400E] ring-1 ring-[#F59E0B] hover:bg-[#FFFBEB]">
              <Ikon nama="refresh" className="h-4 w-4" /> Muat Ulang Kegiatan
            </button>
          </div>
        ) : null}
        {sumberTerpilih ? (
          <div className="mb-4 rounded-xl bg-[#F2F8F4] px-4 py-3 text-sm">
            <p>
              <strong>{sumberTerpilih.namaKegiatan}</strong> Semester {sumberTerpilih.semester}:
              anggaran {formatRupiah(sumberTerpilih.anggaranKegiatan)},
              terpakai {formatRupiah(sumberTerpilih.totalTerpakaiKegiatan)},
              sisa {formatRupiah(sumberTerpilih.sisaAnggaranKegiatan)}.
            </p>
            <div className="mt-2">
              <ProgressPagu persen={sumberTerpilih.anggaranKegiatan > 0
                ? Math.round((sumberTerpilih.totalTerpakaiKegiatan / sumberTerpilih.anggaranKegiatan) * 100) : 0} />
            </div>
            <p className="mt-2">
              {rab.totalBiaya <= sumberTerpilih.sisaAnggaranKegiatan
                ? <>Setelah disetujui sisa kegiatan ini menjadi <strong>{formatRupiah(sumberTerpilih.sisaAnggaranKegiatan - rab.totalBiaya)}</strong>.</>
                : <span className="font-bold text-[#B91C1C]">Total RAB melebihi sisa kegiatan ini, belum bisa disetujui dari kegiatan sumber ini.</span>}
            </p>
          </div>
        ) : null}
        {rab.kegiatanSumber ? (
          <p className="mb-4 rounded-xl bg-[#E6F4EC] px-4 py-3 text-sm font-semibold text-[#0B6B4F]">
            Kegiatan sumber anggaran: {rab.kegiatanSumber} (Semester {rab.semesterKegiatanSumber ?? "-"})
          </p>
        ) : null}
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Catatan Verifikasi</span>
          <textarea rows={3} value={catatan} maxLength={1000}
            aria-invalid={cobaPutuskan && !catatan.trim()}
            onChange={(e) => setCatatan(e.target.value)}
            disabled={!bisaPutuskan}
            placeholder="Tulis catatan untuk pengaju, wajib diisi bila keputusan Revisi atau Tolak."
            className={`${kelasInput} h-auto py-3`} />
        </label>
        {status !== "Diajukan" ? (
          <p className="mt-4 text-sm font-semibold text-[#5F7166]">
            Pengajuan ini berstatus {status} dan tidak bisa diverifikasi lagi.
            {status === "Revisi" ? " Pengaju memperbaikinya lalu mengajukan ulang." : null}
            {status === "Ditolak" ? " Pengaju harus membuat pengajuan baru." : null}
          {status === "Ditarik Pengaju"
            ? " Pengaju menarik sendiri pengajuan ini sebelum diverifikasi; alasannya tercatat di daftar Verifikasi RAB."
            : null}
          </p>
        ) : null}
        <div className="keputusan-verifikasi mt-5 md:flex md:flex-wrap md:gap-3">
          <button type="button" onClick={() => putuskan("Setujui")} disabled={!bisaSetujui}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B6B4F] px-6 py-3 text-sm font-bold text-white hover:bg-[#084C39] disabled:cursor-not-allowed disabled:opacity-50">
            <Ikon nama="check" className="h-[18px] w-[18px]" /> Setujui / Terverifikasi
          </button>
          <div className="pasangan-keputusan md:contents">
          <button type="button" onClick={() => putuskan("Revisi")} disabled={!bisaPutuskan}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#B45309] px-6 py-3 text-sm font-bold text-white hover:bg-[#B45309] disabled:cursor-not-allowed disabled:opacity-50">
            <Ikon nama="refresh" className="h-[18px] w-[18px]" /> Revisi
          </button>
          <button type="button" onClick={() => putuskan("Tolak")} disabled={!bisaPutuskan}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-6 py-3 text-sm font-bold text-white hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-50">
            <Ikon nama="x" className="h-[18px] w-[18px]" /> Tolak
          </button>
          </div>
        </div>
      </Kartu>
    </AppShell>
  );
}
