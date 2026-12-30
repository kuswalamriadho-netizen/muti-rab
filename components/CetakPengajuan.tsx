"use client";

// Tombol cetak laporan per pengajuan RAB dan tombol cetak dokumennya.
// Semua peran yang berhak atas pengajuan itu menerima tombol ini,
// termasuk Kepala Sekolah yang memverifikasi pagu dan mencetak laporan.
//
// Riwayat laporan dicatat SESUDAH dialog cetak ditutup (afterprint
// juga terpicu saat pengguna membatalkan dialog, jadi riwayat dan
// pesannya dilabeli "dialog cetak ditutup", bukan "selesai
// dicetak"). Satu percobaan cetak memakai satu kunci
// idempotensi yang stabil: afterprint ganda atau percobaan ulang
// pencatatan riwayat sesudah kegagalan jaringan tidak menggandakan
// riwayat. Kunci baru dibuat untuk cetakan berikutnya yang memang
// disengaja sesudah riwayat percobaan sebelumnya tercatat.

import Link from "next/link";
import { useRef, useState } from "react";
import { Ikon } from "./icons";
import { kelasTombolKedua, kelasTombolUtama } from "./ui";
import { catatCetakLaporan } from "@/lib/data-laporan";

/** Sidik pendek (FNV-1a) untuk membedakan ringkasan laporan. */
export function sidikLaporan(teks: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < teks.length; i++) {
    hash ^= teks.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0").slice(0, 6);
}

/**
 * Ringkas label periode riwayat laporan menjadi maksimal 60 karakter
 * secara sadar (bukan terpotong diam-diam oleh database/lib): bila
 * label penuh terlalu panjang, ujungnya diganti "…#sidik" sehingga
 * jelas bahwa label itu ringkasan dan tetap bisa dibedakan dari
 * laporan lain lewat sidik isi/filter lengkapnya.
 */
export function ringkasPeriodeLaporan(label: string, sidikIsi?: string): string {
  const bersih = label.replace(/\s+/g, " ").trim();
  if (bersih.length <= 60) return bersih;
  const akhiran = `…#${sidikLaporan(sidikIsi ?? bersih)}`;
  return `${bersih.slice(0, 60 - akhiran.length).trimEnd()}${akhiran}`;
}

/** Kunci idempotensi baru berbentuk UUID untuk satu percobaan aksi. */
export function buatKunciIdempotensi(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const acak = () => Math.floor(Math.random() * 0x10000)
    .toString(16).padStart(4, "0");
  return `${acak()}${acak()}-${acak()}-4000-8000-${acak()}${acak()}${acak()}`;
}

export function LinkCetakPengajuan({
  idRAB, dari, labelAkses, nonaktif = false, alasanNonaktif,
}: {
  idRAB: number; dari: string;
  /** Label pembaca layar yang menyebut RAB-nya, mis. kode + judul. */
  labelAkses?: string;
  /** Terkunci selama data/pejabat dimuat atau data wajib belum lengkap. */
  nonaktif?: boolean;
  alasanNonaktif?: string;
}) {
  const kelas =
    "inline-flex items-center gap-1.5 rounded-lg bg-[#0B6B4F] px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#084C39]";
  if (nonaktif) {
    return (
      <span aria-disabled="true" title={alasanNonaktif}
        aria-label={labelAkses ? `${labelAkses} (terkunci)` : "Cetak terkunci"}
        className={`${kelas} cursor-not-allowed opacity-50 hover:bg-[#0B6B4F]`}>
        <Ikon nama="printer" className="h-3.5 w-3.5" /> Cetak
      </span>
    );
  }
  return (
    <Link
      href={`/laporan-pengajuan/${idRAB}?dari=${encodeURIComponent(dari)}`}
      aria-label={labelAkses}
      className={kelas}
    >
      <Ikon nama="printer" className="h-3.5 w-3.5" /> Cetak
    </Link>
  );
}

export function ToolbarLaporanPengajuan({
  hrefKembali, bolehCetak, idRAB, dariDatabase = false,
  periode, sidik, alasanNonaktif, labelAkses,
}: {
  hrefKembali: string; bolehCetak: boolean;
  idRAB?: number; dariDatabase?: boolean;
  /**
   * Label periode riwayat dari data pengajuan itu sendiri (tahun
   * anggaran pengajuan), bukan tahun berjalan. Dirangkum <= 60
   * karakter sebelum dicatat.
   */
  periode?: string;
  /** Sidik isi dokumen; kunci idempotensi stabil selama sidik sama. */
  sidik?: string;
  /** Alasan cetak terkunci (memuat/belum lengkap); tombol tetap tampil nonaktif. */
  alasanNonaktif?: string;
  labelAkses?: string;
}) {
  const [sibuk, setSibuk] = useState(false);
  const [mencatat, setMencatat] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);
  // Kunci percobaan yang riwayatnya belum tercatat, per sidik isi
  // dokumen. Selama sidik sama, kunci itu dipakai ulang (stabil);
  // sesudah riwayat tercatat kuncinya dibuang supaya cetakan
  // berikutnya tercatat lagi. Peta per sidik mencegah percobaan
  // dokumen lain menimpa kunci tertunda dokumen ini.
  const kunciTertunda = useRef(new Map<string, string>());

  const cetak = () => {
    if (sibuk) return;
    if (!bolehCetak || !dariDatabase || !idRAB) {
      setPesanSukses(null);
      setPesan(alasanNonaktif
        ?? "Data database belum terbaca; cetak dinonaktifkan.");
      return;
    }
    const labelPeriode = ringkasPeriodeLaporan(
      periode ?? `Pengajuan RAB ${idRAB}`, sidik);
    const sidikAksi = sidik
      ?? `cetak-pengajuan|${idRAB}|${labelPeriode}`;
    if (!kunciTertunda.current.has(sidikAksi)) {
      kunciTertunda.current.set(sidikAksi, buatKunciIdempotensi());
    }
    const kunci = kunciTertunda.current.get(sidikAksi) as string;
    setSibuk(true); setPesan(null); setPesanSukses(null);

    let selesai = false;
    const sesudahCetak = () => {
      if (selesai) return;
      selesai = true;
      window.removeEventListener("afterprint", sesudahCetak);
      setMencatat(true);
      void catatCetakLaporan({
        idRAB,
        jenisLaporan: "Rencana Anggaran Biaya (RAB) per Pengajuan",
        periode: labelPeriode,
        kunciIdempotensi: kunci,
      }).then((tercatat) => {
        if (tercatat) {
          if (kunciTertunda.current.get(sidikAksi) === kunci) {
            kunciTertunda.current.delete(sidikAksi);
          }
          setPesanSukses(
            "Dialog cetak ditutup dan riwayat laporan tercatat.");
        } else {
          // Kunci tertunda dipertahankan: klik Cetak lagi memakai
          // kunci yang sama, jadi riwayat tidak dobel bila catatan
          // sebenarnya sudah sampai ke database.
          setPesan(
            "Dialog cetak ditutup, tetapi riwayat laporan gagal dicatat. " +
            "Klik Cetak lagi untuk mencoba mencatat dengan kunci yang sama.");
        }
      }).finally(() => {
        setMencatat(false);
        setSibuk(false);
      });
    };
    window.addEventListener("afterprint", sesudahCetak);
    try {
      window.print();
    } catch {
      selesai = true;
      window.removeEventListener("afterprint", sesudahCetak);
      setSibuk(false);
      setPesan("Dialog cetak gagal dibuka. Coba lagi.");
    }
  };

  const tampilkanTombol = bolehCetak || Boolean(alasanNonaktif);
  const terkunci = sibuk || !bolehCetak || !dariDatabase || !idRAB;
  return (
    <div className="no-print mx-auto mb-5 flex w-full max-w-[210mm] flex-wrap items-center justify-between gap-3 [&>*]:flex-1 sm:[&>*]:flex-none">
      <Link href={hrefKembali} className={kelasTombolKedua}
        aria-label="Kembali ke halaman sebelumnya">
        ← Kembali
      </Link>
      {tampilkanTombol ? (
        <button type="button" onClick={cetak} disabled={terkunci}
          aria-label={labelAkses ?? "Cetak laporan pengajuan RAB"}
          title={terkunci && !sibuk ? alasanNonaktif : undefined}
          className={kelasTombolUtama}>
          <Ikon nama="printer" className="h-[18px] w-[18px]" />
          {mencatat ? "Mencatat Riwayat…" : sibuk ? "Menyiapkan Cetak…" : "Cetak Laporan"}
        </button>
      ) : (
        <span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">
          Hanya Melihat
        </span>
      )}
      {alasanNonaktif && !bolehCetak ? (
        <p role="status" className="w-full rounded-xl bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]">
          {alasanNonaktif}
        </p>
      ) : null}
      {pesan ? <p role="alert" className="w-full rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{pesan}</p> : null}
      {pesanSukses ? <p role="status" className="w-full rounded-xl bg-[#E6F4EC] px-4 py-3 text-sm font-semibold text-[#0B6B4F]">{pesanSukses}</p> : null}
    </div>
  );
}
