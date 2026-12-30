"use client";

// Komponen tampilan bersama: kartu, badge status, tabel, tombol, filter,
// dan dialog konfirmasi. Client component karena DialogKonfirmasi
// memakai <dialog> bawaan browser (fokus, Escape, dan backdrop).

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Ikon, WARNA_IKON, type NamaIkon } from "./icons";
import type { StatusPagu, StatusRAB } from "@/lib/types";

export const kelasTombolUtama =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0B6B4F] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#084C39] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6B4F] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";
export const kelasTombolKedua =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#0B6B4F] bg-white px-5 py-3 text-sm font-bold text-[#0B6B4F] transition hover:bg-[#E6F4EC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6B4F] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";
export const kelasInput =
  // text-base di HP: font isian <16px memicu zoom otomatis iOS.
  "h-[46px] w-full min-w-0 max-w-full rounded-xl border border-[#DCE8DF] bg-[#EEF5F0] px-4 text-base outline-none transition focus:border-[#0B6B4F] focus:ring-2 focus:ring-[#0B6B4F]/25 sm:text-sm";
export const kelasLabel = "mb-1.5 block break-words text-[13px] font-semibold text-[#14201A]";

export function Kartu({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-[18px] border border-[#DCE8DF] bg-white p-4 shadow-[0_2px_10px_rgba(6,57,43,0.05)] sm:p-6 ${className}`}>
      {children}
    </section>
  );
}

export function JudulKartu({ judul, keterangan, kanan }: { judul: string; keterangan?: string; kanan?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-[#0F2E24]">{judul}</h2>
        {keterangan ? <p className="mt-0.5 text-[13px] text-[#5F7166]">{keterangan}</p> : null}
      </div>
      {kanan}
    </div>
  );
}

export function KartuRingkasan({
  label, nilai, ikon, indeksWarna = 0, keterangan, href, onClick, aktif,
  teksKlik = "Lihat rincian ›", sorotanUngu = false, ariaLabel,
}: {
  label: string; nilai: string; ikon: NamaIkon; indeksWarna?: number;
  keterangan?: string;
  /** Nama aksesibel kartu yang bisa diklik, mis. tujuan filternya. */
  ariaLabel?: string;
  /** Tulisan tautan di bawah nilai, mis. "Buka Monitoring RAB ›". */
  teksKlik?: string;
  /** Bingkai dan tulisan tautan ungu (kartu Pengajuan Terverifikasi). */
  sorotanUngu?: boolean;
  /** Bila terisi kartu bisa diklik (Lihat rincian) menuju href ini. */
  href?: string;
  /** Bila terisi kartu bisa diklik menjalankan aksi ini. */
  onClick?: () => void;
  /** Kartu terpilih (bingkai hijau) pada halaman Rincian Anggaran. */
  aktif?: boolean;
}) {
  // Nilai selalu satu baris (Rp tidak terpisah di atas angka) dan
  // tidak meluber: di HP ikon di atas agar nilai memakai lebar
  // penuh kartu 2 kolom (360-430px), dan ukuran font mengecil
  // lagi di md/xl saat kartu menyempit (sidebar + 4 kolom di
  // 1280px). Ukuran per tingkat panjang nilai, mis.
  // "Rp 20.000.000" (13 karakter) tampil utuh sebaris.
  const ukuranNilai = nilai.length <= 10
    ? "text-[21px] leading-7 sm:text-[24px] md:text-[20px] lg:text-[26px] lg:leading-8 xl:text-[18px] xl:leading-6 2xl:text-[24px] 2xl:leading-8"
    : nilai.length <= 13
      ? "text-[17px] leading-6 sm:text-[22px] sm:leading-7 md:text-[17px] md:leading-6 lg:text-[22px] lg:leading-7 xl:text-[15px] xl:leading-5 2xl:text-[22px] 2xl:leading-7"
      : nilai.length <= 16
        ? "text-[15px] leading-5 sm:text-[19px] sm:leading-6 md:text-[15px] md:leading-5 lg:text-[19px] lg:leading-6 xl:text-[13px] xl:leading-5 2xl:text-[19px] 2xl:leading-6"
        : "text-[13px] leading-5 sm:text-[16px] md:text-[13px] lg:text-[16px] xl:text-[12px] 2xl:text-[16px]";
  const bisaKlik = Boolean(href || onClick);
  const isi = (
    <div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
      <div className="min-w-0 max-w-full flex-1">
        <p className="break-words text-xs font-semibold leading-4 text-[#5F7166] sm:text-[13px]">{label}</p>
        <p className={`mt-1.5 min-w-0 max-w-full whitespace-nowrap font-extrabold tabular-nums text-[#06392B] sm:mt-2 ${ukuranNilai}`}>{nilai}</p>
        {keterangan ? <p className="mt-1 break-words text-xs text-[#5F7166]">{keterangan}</p> : null}
        {bisaKlik ? (
          <p className={`mt-1.5 text-[13px] font-bold ${sorotanUngu ? "text-[#7C3AED]" : "text-[#0B6B4F]"}`}>{teksKlik}</p>
        ) : null}
      </div>
      <span className="order-first flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white sm:order-none sm:h-11 sm:w-11"
        style={{ backgroundColor: WARNA_IKON[indeksWarna % WARNA_IKON.length] }}>
        <Ikon nama={ikon} />
      </span>
    </div>
  );
  const kelasKartu = `block w-full min-w-0 rounded-[18px] border bg-white p-3.5 text-left shadow-[0_2px_10px_rgba(6,57,43,0.05)] sm:p-6 ${
    sorotanUngu ? "border-2 border-[#8B5CF6]"
      : aktif ? "border-2 border-[#0B6B4F]" : "border-[#DCE8DF]"
  } ${bisaKlik ? `cursor-pointer transition motion-safe:hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6B4F] focus-visible:ring-offset-2 ${sorotanUngu ? "hover:border-[#7C3AED]" : "hover:border-[#0B6B4F]"} hover:shadow-[0_6px_18px_rgba(6,57,43,0.12)]` : ""}`;
  if (href) return (
    <Link href={href} className={kelasKartu} aria-label={ariaLabel}
      aria-current={aktif ? "page" : undefined}>{isi}</Link>
  );
  if (onClick) return (
    <button type="button" onClick={onClick} className={kelasKartu}
      aria-label={ariaLabel} aria-pressed={aktif}>{isi}</button>
  );
  return <div className={kelasKartu}>{isi}</div>;
}

/**
 * Panel ringkasan dashboard Bendahara, Waka, dan Kepala Sekolah
 * (desain disetujui Riadho 22 Desember 2026): tiga kartu Anggaran
 * Masuk/Sudah Terpakai/Sisa Anggaran dalam satu panel dengan satu
 * tombol Lihat Rincian Anggaran menuju halaman Rincian Anggaran;
 * kartu Pengajuan Terverifikasi terpisah dan diklik langsung
 * membuka Monitoring RAB terfilter Terverifikasi. Kartu anggaran
 * tidak diklik satu-satu.
 */
export function PanelDashboardAnggaran({
  anggaranMasuk, sudahTerpakai, sisaAnggaran, persenTerpakai, persenSisa,
  jumlahTerverifikasi,
  hrefRincianAnggaran, hrefMonitoringRAB,
}: {
  anggaranMasuk: string; sudahTerpakai: string; sisaAnggaran: string;
  persenTerpakai: string; persenSisa: string;
  jumlahTerverifikasi: number;
  hrefRincianAnggaran: string; hrefMonitoringRAB: string;
}) {
  const kartu = [
    { label: "Anggaran Masuk", nilai: anggaranMasuk, warna: "#1E9E6A" },
    { label: `Sudah Terpakai • ${persenTerpakai}`, nilai: sudahTerpakai, warna: "#2563EB" },
    { label: `Sisa Anggaran • ${persenSisa}`, nilai: sisaAnggaran, warna: "#F59E0B" },
  ];
  return (
    <div className="grid items-stretch gap-3 sm:gap-5 xl:grid-cols-4">
      <div className="rounded-[18px] border-2 border-[#0B6B4F] bg-[#F7FBF8] p-4 shadow-[0_2px_10px_rgba(6,57,43,0.05)] xl:col-span-3">
        <div className="grid gap-2 sm:gap-4 sm:grid-cols-3">
          {kartu.map((k) => (
            <div key={k.label}
              className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl border border-[#DCE8DF] bg-white px-4 py-3 sm:block sm:py-3.5">
              <p className="flex min-w-0 items-center gap-2 break-words text-[13px] font-bold text-[#5F7166]">
                <span className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: k.warna }} />
                {k.label}
              </p>
              <p className="min-w-0 whitespace-nowrap text-right text-[14px] font-extrabold tabular-nums text-[#06392B] min-[400px]:text-[15px] sm:mt-1 sm:text-left sm:text-lg">
                {k.nilai}
              </p>
            </div>
          ))}
        </div>
        <Link href={hrefRincianAnggaran}
          className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0B6B4F] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#084C39] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6B4F] focus-visible:ring-offset-2">
          Lihat Rincian Anggaran ›
        </Link>
      </div>
      <Link href={hrefMonitoringRAB}
        className="flex flex-row items-center justify-between gap-3 rounded-[18px] border-2 border-[#7C3AED] bg-white px-4 py-3.5 sm:flex-col sm:items-stretch sm:justify-start shadow-[0_2px_10px_rgba(6,57,43,0.05)] transition motion-safe:hover:-translate-y-0.5 hover:border-[#6D28D9] hover:shadow-[0_6px_18px_rgba(6,57,43,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2">
        <p className="flex items-center gap-2 text-[13px] font-bold text-[#5F7166]">
          <span className="h-3 w-3 shrink-0 rounded-full bg-[#7C3AED]" />
          Pengajuan Terverifikasi
        </p>
        <p className="mt-1 whitespace-nowrap text-base font-extrabold tabular-nums text-[#06392B] sm:text-lg">
          {jumlahTerverifikasi} pengajuan
        </p>
        <span className="mt-4 hidden min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#7C3AED] px-4 py-3 text-sm font-bold text-white sm:flex xl:mt-auto">
          Buka Monitoring RAB ›
        </span>
      </Link>
    </div>
  );
}

const gayaStatus: Record<StatusRAB, string> = {
  Draft: "bg-[#F1F5F9] text-[#475569]",
  Diajukan: "bg-[#DBEAFE] text-[#1D4ED8]",
  Terverifikasi: "bg-[#DCFCE7] text-[#15803D]",
  Revisi: "bg-[#FEF3C7] text-[#B45309]",
  Ditolak: "bg-[#FEE2E2] text-[#B91C1C]",
  // Abu-abu kebiruan: jelas beda dari Ditolak (merah, keputusan Waka)
  // dan Terverifikasi (hijau); ini pengaju menarik sendiri.
  "Ditarik Pengaju": "bg-[#E2E8F0] text-[#334E68]",
};

export function BadgeStatus({ status }: { status: StatusRAB }) {
  return (
    <span className={`inline-flex max-w-full rounded-full px-2.5 py-1 text-center text-xs font-bold ${gayaStatus[status]}`}>
      {status}
    </span>
  );
}

const gayaStatusPagu: Record<StatusPagu, string> = {
  Draft: "bg-[#F1F5F9] text-[#475569]",
  Diajukan: "bg-[#DBEAFE] text-[#1D4ED8]",
  Disetujui: "bg-[#DCFCE7] text-[#15803D]",
  Revisi: "bg-[#FEF3C7] text-[#B45309]",
};

export function BadgeStatusPagu({ status }: { status: StatusPagu }) {
  const label =
    status === "Diajukan" ? "Menunggu Persetujuan Kepala Sekolah"
    : status === "Revisi" ? "Diminta Revisi"
    : status === "Disetujui" ? "Disetujui Kepala Sekolah"
    : "Draft Alokasi";
  return (
    <span className={`inline-flex max-w-full rounded-full px-2.5 py-1 text-center text-xs font-bold ${gayaStatusPagu[status]}`}>
      {label}
    </span>
  );
}

export function BadgeAktif({ aktif }: { aktif: boolean }) {
  return (
    <span className={`inline-flex max-w-full rounded-full px-2.5 py-1 text-center text-xs font-bold ${aktif ? "bg-[#DCFCE7] text-[#15803D]" : "bg-[#F1F5F9] text-[#475569]"}`}>
      {aktif ? "Aktif" : "Nonaktif"}
    </span>
  );
}

export function ProgressPagu({ persen, label = "Persentase anggaran terpakai" }: {
  persen: number; label?: string;
}) {
  const warna = persen > 100 ? "#DC2626" : persen > 80 ? "#B45309" : "#0B6B4F";
  const nilaiAman = Number.isFinite(persen) ? persen : 0;
  return (
    <div className="flex w-full min-w-[110px] items-center gap-2">
      <div role="progressbar" aria-label={label}
        aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={Math.round(Math.min(Math.max(nilaiAman, 0), 100))}
        aria-valuetext={`${nilaiAman}% terpakai`}
        className="h-2 min-w-[56px] flex-1 overflow-hidden rounded-full bg-[#E6F4EC]">
        <div className="h-full rounded-full" style={{ width: `${Math.min(Math.max(nilaiAman, 0), 100)}%`, backgroundColor: warna }} />
      </div>
      <span className="text-xs font-bold text-[#0F2E24]">{persen}%</span>
    </div>
  );
}

export function Tabel({ kolom, children, caption, aksiMenempel = false }: {
  kolom: string[]; children: ReactNode;
  /** Keterangan tabel untuk pembaca layar; bawaan menyebut kolomnya. */
  caption?: string;
  /** Kolom Aksi menempel di kanan agar tombolnya selalu terlihat
   *  walau tabel digeser mendatar (mis. Monitoring RAB Waka yang
   *  punya kolom Catatan Waka tambahan). Sel Aksi di baris harus
   *  diberi kelas sticky yang sama oleh pemanggil. */
  aksiMenempel?: boolean;
}) {
  const keterangan = caption ?? `Tabel data dengan kolom ${kolom.join(", ")}`;
  const refTabel = useRef<HTMLTableElement>(null);
  const refBungkus = useRef<HTMLDivElement>(null);
  // tabIndex/region hanya bila tabel benar-benar bisa digulir
  // mendatar: di HP tabel menjadi kartu (tidak digulir) dan di
  // layar lebar tabel yang muat tidak perlu jadi perhentian Tab.
  const [bisaGulir, setBisaGulir] = useState(false);
  useEffect(() => {
    const bungkus = refBungkus.current;
    if (!bungkus) return;
    const ukur = () =>
      setBisaGulir(bungkus.scrollWidth > bungkus.clientWidth + 1);
    ukur();
    if (typeof ResizeObserver === "undefined") return;
    const pengamat = new ResizeObserver(ukur);
    pengamat.observe(bungkus);
    if (refTabel.current) pengamat.observe(refTabel.current);
    return () => pengamat.disconnect();
  });
  // Di HP tabel menjadi kartu per baris (globals.css); label kolom
  // dipasang ke tiap sel agar angka tetap jelas maksudnya. Indeks
  // kolom memperhitungkan colspan sel sebelumnya, dan sel dapat
  // menetapkan labelnya sendiri lewat data-label-tetap.
  useEffect(() => {
    const tabel = refTabel.current;
    if (!tabel) return;
    tabel.querySelectorAll("tbody tr").forEach((baris) => {
      let indeksKolom = 0;
      baris.querySelectorAll(":scope > td").forEach((sel) => {
        const tetap = sel.getAttribute("data-label-tetap");
        sel.setAttribute("data-label",
          tetap ?? (sel.hasAttribute("colspan")
            ? "" : kolom[indeksKolom] ?? ""));
        indeksKolom += Number(sel.getAttribute("colspan") ?? 1) || 1;
      });
    });
  });
  return (
    <div ref={refBungkus}
      className="tabel-bungkus overflow-x-auto rounded-xl border border-[#DCE8DF]"
      tabIndex={bisaGulir ? 0 : undefined}
      role={bisaGulir ? "region" : undefined}
      aria-label={bisaGulir ? keterangan : undefined}>
      <table ref={refTabel} className="tabel-data tabel-layar w-full min-w-[720px] border-collapse text-sm">
        <caption className="sr-only">{keterangan}</caption>
        <thead>
          <tr className="bg-[#EAF4EE] text-left text-[#06392B]">
            {kolom.map((k, i) => (
              <th key={`${k}-${i}`} scope="col" className={`border-b border-[#CFE8D9] px-4 py-3 text-[13px] font-bold ${k === "Aksi" ? "no-print" : ""} ${aksiMenempel && k === "Aksi" ? "sticky right-0 z-10 bg-[#EAF4EE] shadow-[-10px_0_14px_-10px_rgba(6,57,43,0.35)]" : ""}`}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-[#EAF4EE] [&>tr:hover]:bg-[#F2F8F4] [&_td]:px-4 [&_td]:py-3 [&_td]:align-middle">
          {children}
        </tbody>
      </table>
    </div>
  );
}

export function BarisKosong({ kolom, pesan = "Tidak ada data yang cocok dengan filter." }: { kolom: number; pesan?: string }) {
  return (
    <tr>
      <td colSpan={kolom} className="py-8 text-center text-sm text-[#5F7166]">{pesan}</td>
    </tr>
  );
}

export function PilihFilter({
  label, nilai, onChange, opsi, nonaktif,
}: {
  label: string; nilai: string; onChange: (v: string) => void; opsi: string[];
  nonaktif?: boolean;
}) {
  return (
    <label className="block w-full min-w-0 shrink grow basis-full min-[480px]:w-auto min-[480px]:basis-40">
      <span className={kelasLabel}>{label}</span>
      <select aria-label={label} className={`${kelasInput} disabled:cursor-not-allowed disabled:opacity-70`}
        value={nilai} disabled={nonaktif} onChange={(e) => onChange(e.target.value)}>
        {opsi.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

export function CariFilter({
  label, nilai, onChange, placeholder,
}: {
  label: string; nilai: string; onChange: (v: string) => void; placeholder: string;
}) {
  return (
    <label className="block w-full min-w-0 shrink grow-[2] basis-full min-[480px]:w-auto min-[480px]:basis-56">
      <span className={kelasLabel}>{label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F7166]">
          <Ikon nama="search" className="h-[18px] w-[18px]" />
        </span>
        <input type="search" aria-label={label} className={`${kelasInput} pl-10`} value={nilai} placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)} />
      </span>
    </label>
  );
}

export function PesanSukses({ pesan }: { pesan: string }) {
  return (
    <div className="mb-4 flex items-start gap-2 break-words rounded-xl border border-[#BFE6D2] bg-[#E6F4EC] px-4 py-3 text-sm font-semibold text-[#0B6B4F]" role="status">
      <Ikon nama="check" className="h-5 w-5 shrink-0" /> {pesan}
    </div>
  );
}

export function PesanError({ pesan }: { pesan: string }) {
  return (
    <div className="mb-4 flex items-start gap-2 break-words rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-[#B91C1C]" role="alert">
      <Ikon nama="clock" className="h-5 w-5 shrink-0" /> {pesan}
    </div>
  );
}

/**
 * Dialog konfirmasi bersama untuk aksi penting/destruktif, menggantikan
 * window.confirm agar tampilannya sama di semua halaman dan tetap
 * hijau-putih. Memakai <dialog> bawaan: fokus terkurung di dialog,
 * Escape membatalkan, klik latar membatalkan, dan fokus awal diletakkan
 * di tombol Batal agar Enter tidak sengaja menjalankan aksi destruktif.
 */
export function DialogKonfirmasi({
  terbuka, judul, pesan, labelKonfirmasi, labelBatal = "Batal",
  destruktif = false, sibuk = false, onKonfirmasi, onBatal,
}: {
  terbuka: boolean; judul: string; pesan: string;
  labelKonfirmasi: string; labelBatal?: string;
  destruktif?: boolean; sibuk?: boolean;
  onKonfirmasi: () => void; onBatal: () => void;
}) {
  const refDialog = useRef<HTMLDialogElement>(null);
  const refBatal = useRef<HTMLButtonElement>(null);
  const idJudul = useId();
  const idPesan = useId();
  useEffect(() => {
    const dialog = refDialog.current;
    if (!dialog) return;
    if (terbuka && !dialog.open) {
      dialog.showModal();
      refBatal.current?.focus();
    } else if (!terbuka && dialog.open) {
      dialog.close();
    }
  }, [terbuka]);
  return (
    <dialog ref={refDialog} aria-labelledby={idJudul} aria-describedby={idPesan}
      onCancel={(e) => { e.preventDefault(); if (!sibuk) onBatal(); }}
      onClick={(e) => { if (e.target === refDialog.current && !sibuk) onBatal(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-[18px] border border-[#DCE8DF] bg-white p-0 text-[#14201A] shadow-[0_18px_50px_rgba(6,57,43,0.25)]">
      <div className="p-5 sm:p-6">
        <h2 id={idJudul} className="text-lg font-extrabold text-[#0F2E24]">{judul}</h2>
        <p id={idPesan} className="mt-2 break-words text-sm leading-6 text-[#5F7166]">{pesan}</p>
        <div className="tombol-dialog mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" ref={refBatal} onClick={onBatal} disabled={sibuk}
            className={kelasTombolKedua}>{labelBatal}</button>
          <button type="button" onClick={onKonfirmasi} disabled={sibuk}
            className={destruktif
              ? "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#B91C1C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              : kelasTombolUtama}>
            {sibuk ? "Memproses…" : labelKonfirmasi}
          </button>
        </div>
      </div>
    </dialog>
  );
}


/**
 * Jebakan fokus dasar untuk lembar/dialog buatan sendiri
 * (FilterLembar, menu Lainnya): Tab berputar di dalam wadah.
 * Mengembalikan true bila kejadian Tab sudah ditangani.
 */
export function jebakFokusTab(
  event: KeyboardEvent, wadah: HTMLElement | null,
): boolean {
  if (event.key !== "Tab" || !wadah) return false;
  const bisaFokus = Array.from(wadah.querySelectorAll<HTMLElement>(
    'a[href], button:not([disabled]), input:not([disabled]), '
    + 'select:not([disabled]), textarea:not([disabled]), '
    + '[tabindex]:not([tabindex="-1"])',
  )).filter((el) => el.offsetParent !== null || el === document.activeElement);
  if (bisaFokus.length === 0) { event.preventDefault(); return true; }
  const pertama = bisaFokus[0];
  const terakhir = bisaFokus[bisaFokus.length - 1];
  if (event.shiftKey && document.activeElement === pertama) {
    event.preventDefault(); terakhir.focus(); return true;
  }
  if (!event.shiftKey && document.activeElement === terakhir) {
    event.preventDefault(); pertama.focus(); return true;
  }
  if (!wadah.contains(document.activeElement)) {
    event.preventDefault(); pertama.focus(); return true;
  }
  return false;
}

/** Chip filter gulir mendatar untuk HP; di desktop tampil sama. */
export function ChipFilter({ label, aktif, onClick }: {
  label: string; aktif: boolean; onClick: () => void;
}) {
  return (
    <button type="button" aria-pressed={aktif} onClick={onClick}
      className={`chip-filter ${aktif ? "aktif" : ""} hidden max-md:inline-flex`}>
      {label}
    </button>
  );
}

/**
 * Filter halaman data: di desktop isian tampil seperti semula;
 * di HP isian masuk lembar bawah lewat tombol Filter, agar daftar
 * langsung terlihat. Isian yang sama dipakai dua-duanya.
 */
export function FilterLembar({ children, labelTombol = "Filter" }: {
  children: ReactNode; labelTombol?: string;
}) {
  const [terbuka, setTerbuka] = useState(false);
  const refPembuka = useRef<HTMLButtonElement>(null);
  const refPanel = useRef<HTMLDivElement>(null);
  const refTutup = useRef<HTMLButtonElement>(null);
  const idPanel = useId();
  const tutup = (kembalikanFokus = true) => {
    setTerbuka(false);
    if (kembalikanFokus) refPembuka.current?.focus();
  };
  useEffect(() => {
    if (!terbuka) return;
    const overflowSebelumnya = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    refTutup.current?.focus();
    const tombol = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setTerbuka(false);
        refPembuka.current?.focus();
        return;
      }
      jebakFokusTab(event, refPanel.current);
    };
    window.addEventListener("keydown", tombol);
    return () => {
      document.body.style.overflow = overflowSebelumnya;
      window.removeEventListener("keydown", tombol);
    };
  }, [terbuka]);
  return (
    <>
      <div className="hidden flex-wrap items-end gap-3 md:flex">{children}</div>
      <button type="button" ref={refPembuka} onClick={() => setTerbuka(true)}
        className="chip-filter md:hidden" aria-haspopup="dialog"
        aria-expanded={terbuka} aria-controls={idPanel}>
        {labelTombol} ⚙
      </button>
      {terbuka ? (
        <div className="modal-layar fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:hidden"
          onClick={() => tutup()}>
          <div ref={refPanel} id={idPanel}
            role="dialog" aria-modal="true" aria-label={labelTombol}
            className="w-full bg-white p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-[#0F2E24]">{labelTombol}</h2>
              <button type="button" ref={refTutup} onClick={() => tutup()}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#0B6B4F] hover:bg-[#EEF5F0]"
                aria-label="Tutup filter"><Ikon nama="x" /></button>
            </div>
            <div className="grid gap-3">{children}</div>
            <button type="button" onClick={() => tutup()}
              className={`${kelasTombolUtama} mt-5 w-full`}>Terapkan Filter</button>
          </div>
        </div>
      ) : null}
    </>
  );
}


/** Pasang data-label dari kepala tabel manual agar di HP tiap sel
 *  kartu baris tetap berlabel kolomnya. */
export function useLabelTabelLayar<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.querySelectorAll("table.tabel-layar").forEach((tabel) => {
      const kepala = Array.from(tabel.querySelectorAll("thead th"))
        .map((th) => th.textContent?.trim() ?? "");
      tabel.querySelectorAll("tbody tr").forEach((baris) => {
        let indeksKolom = 0;
        baris.querySelectorAll(":scope > td").forEach((sel) => {
          const tetap = sel.getAttribute("data-label-tetap");
          sel.setAttribute("data-label",
            tetap ?? (sel.hasAttribute("colspan")
              ? "" : kepala[indeksKolom] ?? ""));
          indeksKolom += Number(sel.getAttribute("colspan") ?? 1) || 1;
        });
      });
    });
  });
  return ref;
}
