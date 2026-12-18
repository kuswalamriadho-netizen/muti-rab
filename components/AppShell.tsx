"use client";

// Kerangka halaman dalam: sidebar hijau tua + header putih.
// Dipakai sama persis oleh semua peran; yang berbeda hanya menu dan isinya.

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Ikon, type NamaIkon } from "./icons";
import {
  ambilProfilLogin,
  inisialDariNama,
  keluar as keluarSupabase,
  labelPeranProfil,
  type ProfilLogin,
} from "@/lib/auth";
import type { Role } from "@/lib/types";

export interface MenuItem { label: string; href: string; ikon: NamaIkon }

export const MENU_PERAN: Record<Role, MenuItem[]> = {
  Bendahara: [
    { label: "Dashboard", href: "/bendahara", ikon: "dashboard" },
    { label: "Pagu Anggaran", href: "/bendahara/pagu", ikon: "wallet" },
    { label: "Pengguna", href: "/bendahara/pengguna", ikon: "users" },
    { label: "Laporan", href: "/bendahara/laporan", ikon: "file" },
  ],
  Waka: [
    { label: "Dashboard", href: "/waka", ikon: "dashboard" },
    { label: "Pagu Anggaran", href: "/waka/pagu", ikon: "wallet" },
    { label: "Anggaran", href: "/waka/anggaran", ikon: "folder" },
    { label: "Laporan", href: "/waka/laporan", ikon: "file" },
  ],
  "Staf/Guru": [
    { label: "Dashboard", href: "/staf", ikon: "dashboard" },
    { label: "Anggaran", href: "/staf/anggaran", ikon: "folder" },
    { label: "Laporan", href: "/staf/laporan", ikon: "file" },
  ],
  "Kepala Sekolah": [
    { label: "Dashboard", href: "/kepala-sekolah", ikon: "dashboard" },
    { label: "Pagu Anggaran", href: "/kepala-sekolah/pagu", ikon: "wallet" },
    { label: "Anggaran", href: "/kepala-sekolah/anggaran", ikon: "folder" },
    { label: "Laporan", href: "/kepala-sekolah/laporan", ikon: "file" },
  ],
};

const PENGGUNA_DEMO: Record<Role, { nama: string; inisial: string; labelPeran: string }> = {
  Bendahara: { nama: "Isdarita, S.M.", inisial: "IS", labelPeran: "Bendahara" },
  Waka: { nama: "Drs. Ahmad Hidayat, M.Pd.", inisial: "AH", labelPeran: "Waka Humas" },
  "Staf/Guru": { nama: "Rina Marlina, S.Kom.", inisial: "RM", labelPeran: "Staf/Guru" },
  "Kepala Sekolah": { nama: "Muswardi, M.T.", inisial: "MT", labelPeran: "Kepala Sekolah" },
};

export default function AppShell({
  peran, judul, breadcrumb, children,
}: {
  peran: Role; judul: string; breadcrumb: string; children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const menu = MENU_PERAN[peran];

  // Header menampilkan pengguna yang benar-benar login (profil dari
  // tabel pengguna, disimpan saat login). Bila tidak ada profil
  // tersimpan, misalnya halaman dibuka langsung, tampilan lama
  // (nama contoh per peran) tetap dipakai sebagai cadangan.
  const [profil, setProfil] = useState<ProfilLogin | null>(null);
  useEffect(() => {
    setProfil(ambilProfilLogin());
  }, []);
  const pengguna = profil
    ? {
        nama: profil.nama,
        inisial: inisialDariNama(profil.nama),
        labelPeran: labelPeranProfil(profil),
      }
    : PENGGUNA_DEMO[peran];

  const keluar = async () => {
    await keluarSupabase();
    router.push("/");
  };

  const menuAktif = (href: string) =>
    href === menu[0].href ? pathname === href : pathname.startsWith(href);

  return (
    <div className="min-h-screen bg-[#F2F8F4]">
      {/* Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-20 hidden w-[268px] flex-col bg-[#06392B] text-white md:flex">
        <div className="flex items-center gap-3 px-5 pb-5 pt-6">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5">
            <Image src="/logo-sekolah.png" alt="Logo SMK Muhammadiyah 3 Terpadu Pekanbaru"
              width={48} height={48} className="h-full w-full object-contain" priority />
          </span>
          <span>
            <span className="block text-lg font-extrabold tracking-wide">MUTI-RAB</span>
            <span className="block text-[11px] leading-4 text-white/75">
              SMK Muhammadiyah 3 Terpadu Pekanbaru
            </span>
          </span>
        </div>
        <div className="mx-5 border-t border-white/20" />
        <nav className="flex-1 space-y-1.5 px-4 py-5">
          {menu.map((m) => (
            <Link key={m.href} href={m.href}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                menuAktif(m.href)
                  ? "bg-white font-bold text-[#06392B]"
                  : "text-white/85 hover:bg-white/10 hover:text-white"
              }`}>
              <Ikon nama={m.ikon} /> {m.label}
            </Link>
          ))}
        </nav>
        <div className="px-4 pb-6">
          <button type="button" onClick={() => void keluar()}
            className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-white/85 transition hover:bg-white/10 hover:text-white">
            <Ikon nama="logout" /> Keluar
          </button>
          <p className="mt-4 px-4 text-[11px] leading-4 text-white/55">
            Jago Skill, Unggul Prestasi, Berakhlak Mulia
          </p>
        </div>
      </aside>

      {/* Konten */}
      <div className="md:pl-[268px] print:pl-0">
        <header className="no-print sticky top-0 z-10 flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-[#DCE8DF] bg-white px-5 py-3 sm:px-8">
          <div>
            <h1 className="text-[22px] font-extrabold leading-7 text-[#0F2E24] sm:text-[28px] sm:leading-9">{judul}</h1>
            <p className="text-[13px] text-[#5F7166]">{breadcrumb}</p>
          </div>
          <div className="no-print flex items-center gap-3">
            <span className="relative hidden lg:block">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F7166]">
                <Ikon nama="search" className="h-[18px] w-[18px]" />
              </span>
              <input placeholder="Cari..." aria-label="Cari"
                className="h-[42px] w-52 rounded-xl border border-[#DCE8DF] bg-[#EEF5F0] pl-10 pr-3 text-sm outline-none focus:border-[#0B6B4F]" />
            </span>
            <button type="button" aria-label="Notifikasi"
              className="relative flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-[#DCE8DF] bg-white text-[#0B6B4F]">
              <Ikon nama="bell" />
              <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#22C55E]" />
            </button>
            <span className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-[#0B6B4F] text-sm font-extrabold text-white">
              {pengguna.inisial}
            </span>
            <span className="hidden sm:block">
              <span className="block text-sm font-bold leading-5 text-[#0F2E24]">{pengguna.nama}</span>
              <span className="mt-0.5 inline-block rounded-full bg-[#E6F4EC] px-2 py-0.5 text-[11px] font-bold text-[#0B6B4F]">
                {pengguna.labelPeran}
              </span>
            </span>
          </div>
          {/* Menu peran untuk layar kecil */}
          <nav className="no-print flex w-full gap-2 overflow-x-auto pb-1 md:hidden">
            {menu.map((m) => (
              <Link key={m.href} href={m.href}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-[13px] font-bold ${
                  menuAktif(m.href) ? "bg-[#06392B] text-white" : "bg-[#E6F4EC] text-[#0B6B4F]"
                }`}>
                {m.label}
              </Link>
            ))}
            <button type="button" onClick={() => void keluar()}
              className="whitespace-nowrap rounded-full bg-[#FEE2E2] px-4 py-2 text-[13px] font-bold text-[#B91C1C]">
              Keluar
            </button>
          </nav>
        </header>
        <main className="mx-auto max-w-[1240px] space-y-6 p-5 sm:p-8 print:max-w-none print:space-y-4 print:p-0">{children}</main>
      </div>
    </div>
  );
}
