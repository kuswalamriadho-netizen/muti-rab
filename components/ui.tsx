// Komponen tampilan bersama: kartu, badge status, tabel, tombol, filter.

import type { ReactNode } from "react";
import Link from "next/link";
import { Ikon, WARNA_IKON, type NamaIkon } from "./icons";
import type { StatusPagu, StatusRAB } from "@/lib/types";

export const kelasTombolUtama =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B6B4F] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#084C39] disabled:cursor-not-allowed disabled:opacity-50";
export const kelasTombolKedua =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-[#0B6B4F] bg-white px-5 py-3 text-sm font-bold text-[#0B6B4F] transition hover:bg-[#E6F4EC] disabled:cursor-not-allowed disabled:opacity-50";
export const kelasInput =
  "h-[46px] w-full rounded-xl border border-[#DCE8DF] bg-[#EEF5F0] px-4 text-sm outline-none transition focus:border-[#0B6B4F] focus:ring-2 focus:ring-[#0B6B4F]/25";
export const kelasLabel = "mb-1.5 block text-[13px] font-semibold text-[#14201A]";

export function Kartu({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[18px] border border-[#DCE8DF] bg-white p-6 shadow-[0_2px_10px_rgba(6,57,43,0.05)] ${className}`}>
      {children}
    </section>
  );
}

export function JudulKartu({ judul, keterangan, kanan }: { judul: string; keterangan?: string; kanan?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold text-[#0F2E24]">{judul}</h2>
        {keterangan ? <p className="mt-0.5 text-[13px] text-[#5F7166]">{keterangan}</p> : null}
      </div>
      {kanan}
    </div>
  );
}

export function KartuRingkasan({
  label, nilai, ikon, indeksWarna = 0, keterangan, href, onClick, aktif,
  teksKlik = "Lihat rincian ›", sorotanUngu = false,
}: {
  label: string; nilai: string; ikon: NamaIkon; indeksWarna?: number;
  keterangan?: string;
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
  // Nilai selalu satu baris (Rp tidak terpisah di atas angka):
  // ukuran font menyesuaikan panjang nilai agar tetap muat di
  // kartu semua dashboard (Waka, Guru, Kepala Sekolah,
  // Bendahara), mis. "Rp 20.000.000" tampil utuh sebaris.
  const ukuranNilai = nilai.length <= 10
    ? "text-[26px] leading-8"
    : nilai.length <= 13
      ? "text-[22px] leading-7"
      : nilai.length <= 16
        ? "text-[19px] leading-6"
        : "text-[16px] leading-5";
  const bisaKlik = Boolean(href || onClick);
  const isi = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-[#5F7166]">{label}</p>
        <p className={`mt-2 whitespace-nowrap font-extrabold tabular-nums text-[#06392B] ${ukuranNilai}`}>{nilai}</p>
        {keterangan ? <p className="mt-1 text-xs text-[#5F7166]">{keterangan}</p> : null}
        {bisaKlik ? (
          <p className={`mt-1.5 text-[13px] font-bold ${sorotanUngu ? "text-[#7C3AED]" : "text-[#0B6B4F]"}`}>{teksKlik}</p>
        ) : null}
      </div>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
        style={{ backgroundColor: WARNA_IKON[indeksWarna % WARNA_IKON.length] }}>
        <Ikon nama={ikon} />
      </span>
    </div>
  );
  const kelasKartu = `block w-full rounded-[18px] border bg-white p-6 text-left shadow-[0_2px_10px_rgba(6,57,43,0.05)] ${
    sorotanUngu ? "border-2 border-[#8B5CF6]"
      : aktif ? "border-2 border-[#0B6B4F]" : "border-[#DCE8DF]"
  } ${bisaKlik ? `cursor-pointer transition hover:-translate-y-0.5 ${sorotanUngu ? "hover:border-[#7C3AED]" : "hover:border-[#0B6B4F]"} hover:shadow-[0_6px_18px_rgba(6,57,43,0.12)]` : ""}`;
  if (href) return <Link href={href} className={kelasKartu}>{isi}</Link>;
  if (onClick) return (
    <button type="button" onClick={onClick} className={kelasKartu}>{isi}</button>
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
    <div className="grid items-stretch gap-5 xl:grid-cols-4">
      <div className="rounded-[18px] border-2 border-[#0B6B4F] bg-[#F7FBF8] p-4 shadow-[0_2px_10px_rgba(6,57,43,0.05)] xl:col-span-3">
        <div className="grid gap-4 sm:grid-cols-3">
          {kartu.map((k) => (
            <div key={k.label}
              className="rounded-2xl border border-[#DCE8DF] bg-white px-4 py-3.5">
              <p className="flex items-center gap-2 text-[13px] font-bold text-[#5F7166]">
                <span className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: k.warna }} />
                {k.label}
              </p>
              <p className="mt-1 whitespace-nowrap text-lg font-extrabold tabular-nums text-[#06392B]">
                {k.nilai}
              </p>
            </div>
          ))}
        </div>
        <Link href={hrefRincianAnggaran}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B6B4F] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#084C39] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6B4F]/40">
          Lihat Rincian Anggaran ›
        </Link>
      </div>
      <Link href={hrefMonitoringRAB}
        className="flex flex-col rounded-[18px] border-2 border-[#7C3AED] bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(6,57,43,0.05)] transition hover:-translate-y-0.5 hover:border-[#6D28D9] hover:shadow-[0_6px_18px_rgba(6,57,43,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]/40">
        <p className="flex items-center gap-2 text-[13px] font-bold text-[#5F7166]">
          <span className="h-3 w-3 shrink-0 rounded-full bg-[#7C3AED]" />
          Pengajuan Terverifikasi
        </p>
        <p className="mt-1 whitespace-nowrap text-lg font-extrabold tabular-nums text-[#06392B]">
          {jumlahTerverifikasi} pengajuan
        </p>
        <span className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#7C3AED] px-4 py-3 text-sm font-bold text-white xl:mt-auto">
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
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${gayaStatus[status]}`}>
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
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${gayaStatusPagu[status]}`}>
      {label}
    </span>
  );
}

export function BadgeAktif({ aktif }: { aktif: boolean }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${aktif ? "bg-[#DCFCE7] text-[#15803D]" : "bg-[#F1F5F9] text-[#475569]"}`}>
      {aktif ? "Aktif" : "Nonaktif"}
    </span>
  );
}

export function ProgressPagu({ persen }: { persen: number }) {
  const warna = persen > 100 ? "#DC2626" : persen > 80 ? "#D97706" : "#0B6B4F";
  return (
    <div className="flex min-w-[130px] items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E6F4EC]">
        <div className="h-full rounded-full" style={{ width: `${Math.min(persen, 100)}%`, backgroundColor: warna }} />
      </div>
      <span className="text-xs font-bold text-[#0F2E24]">{persen}%</span>
    </div>
  );
}

export function Tabel({ kolom, children }: { kolom: string[]; children: ReactNode }) {
  return (
    <div className="tabel-bungkus overflow-x-auto rounded-xl border border-[#DCE8DF]">
      <table className="tabel-data w-full min-w-[720px] border-collapse text-sm">
        <thead>
          <tr className="bg-[#EAF4EE] text-left text-[#06392B]">
            {kolom.map((k) => (
              <th key={k} className={`border-b border-[#CFE8D9] px-4 py-3 text-[13px] font-bold ${k === "Aksi" ? "no-print" : ""}`}>{k}</th>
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
    <label className="block min-w-[170px] flex-1">
      <span className={kelasLabel}>{label}</span>
      <select className={`${kelasInput} disabled:cursor-not-allowed disabled:opacity-70`}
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
    <label className="block min-w-[220px] flex-[2]">
      <span className={kelasLabel}>{label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F7166]">
          <Ikon nama="search" className="h-[18px] w-[18px]" />
        </span>
        <input className={`${kelasInput} pl-10`} value={nilai} placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)} />
      </span>
    </label>
  );
}

export function PesanSukses({ pesan }: { pesan: string }) {
  return (
    <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#BFE6D2] bg-[#E6F4EC] px-4 py-3 text-sm font-semibold text-[#0B6B4F]" role="status">
      <Ikon nama="check" className="h-5 w-5 shrink-0" /> {pesan}
    </div>
  );
}

export function PesanError({ pesan }: { pesan: string }) {
  return (
    <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-[#B91C1C]" role="alert">
      <Ikon nama="clock" className="h-5 w-5 shrink-0" /> {pesan}
    </div>
  );
}
