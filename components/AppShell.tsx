"use client";

// Kerangka halaman dalam: sidebar hijau tua + header putih.
// Tombol memakai suppressHydrationWarning sempit karena ekstensi
// browser menyuntikkan atribut fdprocessedid ke tombol sebelum
// React memuat halaman; itu bukan error dari kode MUTI-RAB.
// Dipakai sama persis oleh semua peran; yang berbeda hanya menu dan isinya.

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Ikon, type NamaIkon } from "./icons";
import HalamanStatus from "./HalamanStatus";
import {
  inisialDariNama,
  keluar as keluarSupabase,
  labelPeranProfil,
  periksaSesiLogin,
  type ProfilLogin,
} from "@/lib/auth";
import { peranDariRoleDb, tujuanDariRoleDb } from "@/lib/auth-logika";
import {
  ambilNotifikasiBendahara, tandaiNotifikasiDibaca,
} from "@/lib/data-pagu";
import type { NotifikasiBendahara, Role } from "@/lib/types";

export interface MenuItem { label: string; href: string; ikon: NamaIkon }

type StatusAkses =
  | { status: "memeriksa" }
  | { status: "belum-masuk" }
  | { status: "ditolak"; profil: ProfilLogin }
  | { status: "diizinkan"; profil: ProfilLogin };

export const MENU_PERAN: Record<Role, MenuItem[]> = {
  Bendahara: [
    { label: "Dashboard", href: "/bendahara", ikon: "dashboard" },
    { label: "Rincian Terpakai", href: "/bendahara/pagu", ikon: "wallet" },
    { label: "Pengguna", href: "/bendahara/pengguna", ikon: "users" },
    { label: "Laporan", href: "/bendahara/laporan", ikon: "file" },
  ],
  Waka: [
    { label: "Dashboard", href: "/waka", ikon: "dashboard" },
    { label: "Perencanaan Anggaran", href: "/waka/pagu", ikon: "wallet" },
    { label: "Verifikasi RAB", href: "/waka/anggaran", ikon: "folder" },
    { label: "Laporan", href: "/waka/laporan", ikon: "file" },
  ],
  "Staf/Guru": [
    { label: "Dashboard", href: "/staf", ikon: "dashboard" },
    { label: "Pengajuan RAB", href: "/staf/anggaran", ikon: "folder" },
    { label: "Laporan", href: "/staf/laporan", ikon: "file" },
  ],
  "Kepala Sekolah": [
    { label: "Dashboard", href: "/kepala-sekolah", ikon: "dashboard" },
    { label: "Verifikasi Pagu", href: "/kepala-sekolah/pagu", ikon: "wallet" },
    { label: "Monitoring RAB", href: "/kepala-sekolah/anggaran", ikon: "folder" },
    { label: "Laporan", href: "/kepala-sekolah/laporan", ikon: "file" },
  ],
};

export default function AppShell({
  peran, judul, breadcrumb, children,
}: {
  peran: Role; judul: string; breadcrumb: string; children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const menu = MENU_PERAN[peran];

  const [akses, setAkses] = useState<StatusAkses>({ status: "memeriksa" });
  const [menuTerbuka, setMenuTerbuka] = useState(false);
  const [kataCari, setKataCari] = useState("");
  const [notifikasi, setNotifikasi] = useState<NotifikasiBendahara[]>([]);
  const [notifTerbuka, setNotifTerbuka] = useState(false);
  // Lonceng Bendahara: notifikasi pengalihan anggaran antar
  // kegiatan, badge jumlah belum dibaca, klik membuka daftarnya.
  useEffect(() => {
    if (peran === "Bendahara") ambilNotifikasiBendahara().then(setNotifikasi);
  }, [peran, pathname]);
  const belumDibaca = notifikasi.filter((n) => !n.dibacaPada).length;
  const bukaNotifikasi = async () => {
    setNotifTerbuka((v) => !v);
    if (peran === "Bendahara" && belumDibaca > 0) {
      await tandaiNotifikasiDibaca();
      setNotifikasi((lama) => lama.map((n) => ({
        ...n, dibacaPada: n.dibacaPada ?? new Date().toISOString(),
      })));
    }
  };
  // Pencarian header menyaring baris tabel halaman aktif secara
  // langsung; dikosongkan berarti semua baris tampil lagi.
  useEffect(() => {
    const kata = kataCari.trim().toLowerCase();
    const baris = document.querySelectorAll<HTMLTableRowElement>("main tbody tr");
    baris.forEach((tr) => {
      tr.style.display = !kata || (tr.textContent ?? "").toLowerCase().includes(kata) ? "" : "none";
    });
    return () => baris.forEach((tr) => { tr.style.display = ""; });
  }, [kataCari, pathname]);
  useEffect(() => {
    let aktif = true;
    periksaSesiLogin().then((hasil) => {
      if (!aktif) return;
      if (!hasil) {
        setAkses({ status: "belum-masuk" });
        return;
      }
      setAkses({
        status: peranDariRoleDb(hasil.role) === peran ? "diizinkan" : "ditolak",
        profil: hasil,
      });
    });
    return () => {
      aktif = false;
    };
  }, [peran, router]);
  useEffect(() => {
    if (!menuTerbuka) return;

    const overflowSebelumnya = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const tutupDenganEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuTerbuka(false);
    };
    window.addEventListener("keydown", tutupDenganEscape);
    return () => {
      document.body.style.overflow = overflowSebelumnya;
      window.removeEventListener("keydown", tutupDenganEscape);
    };
  }, [menuTerbuka]);
  const keluar = async () => {
    await keluarSupabase();
    router.push("/");
  };

  const menuAktif = (href: string) =>
    href === menu[0].href ? pathname === href : pathname.startsWith(href);

  if (akses.status === "memeriksa") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F2F8F4] px-6">
        <div className="text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white p-1.5 shadow-sm">
            <Image src="/logo-sekolah.png" alt="Logo SMK Muhammadiyah 3 Terpadu Pekanbaru"
              width={52} height={52} className="h-full w-full object-contain" loading="eager" />
          </span>
          <p className="mt-4 text-sm font-semibold text-[#5F7166]">
            Memeriksa sesi login…
          </p>
        </div>
      </div>
    );
  }

  if (akses.status === "belum-masuk") {
    return (
      <HalamanStatus
        kode="401"
        judul="Perlu masuk terlebih dahulu"
        keterangan="Sesi login tidak ditemukan atau sudah berakhir. Masuk untuk melanjutkan."
        labelUtama="Ke halaman masuk"
      />
    );
  }

  if (akses.status === "ditolak") {
    return (
      <HalamanStatus
        kode="403"
        judul="Akses ditolak"
        keterangan={`Akun Anda terdaftar sebagai ${labelPeranProfil(akses.profil)} dan tidak memiliki izin untuk membuka halaman ini.`}
        tautanUtama={tujuanDariRoleDb(akses.profil.role)}
        labelUtama="Kembali ke dashboard saya"
        tautanKedua="/"
        labelKedua="Ke halaman masuk"
      />
    );
  }

  const profil = akses.profil;
  const pengguna = {
    nama: profil.nama,
    inisial: inisialDariNama(profil.nama),
    labelPeran: labelPeranProfil(profil),
  };

  return (
    <div className="min-h-screen bg-[#F2F8F4]">
      {/* Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-20 hidden w-[268px] flex-col bg-[#06392B] text-white md:flex">
        <div className="flex items-center gap-3 px-5 pb-5 pt-6">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5">
            <Image src="/logo-sekolah.png" alt="Logo SMK Muhammadiyah 3 Terpadu Pekanbaru"
              width={48} height={48} className="h-full w-full object-contain" loading="eager" />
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
          <button type="button" suppressHydrationWarning onClick={() => void keluar()}
            className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-white/85 transition hover:bg-white/10 hover:text-white">
            <Ikon nama="logout" /> Keluar
          </button>
          <p className="mt-4 px-4 text-[11px] leading-4 text-white/55">
            Jago Skill, Unggul Prestasi, Berakhlak Mulia
          </p>
        </div>
      </aside>

      {menuTerbuka && (
        <div className="no-print fixed inset-0 z-40 md:hidden">
          <button type="button" suppressHydrationWarning aria-label="Tutup menu navigasi"
            onClick={() => setMenuTerbuka(false)}
            className="absolute inset-0 bg-black/45" />
          <aside id="menu-mobile" aria-label="Navigasi utama"
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-[#06392B] text-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-5 pb-5 pt-6">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white p-1.5">
                  <Image src="/logo-sekolah.png" alt="Logo SMK Muhammadiyah 3 Terpadu Pekanbaru"
                    width={40} height={40} className="h-full w-full object-contain" loading="eager" />
                </span>
                <span>
                  <span className="block text-base font-extrabold tracking-wide">MUTI-RAB</span>
                  <span className="block text-[10px] leading-4 text-white/75">Menu {peran}</span>
                </span>
              </div>
              <button type="button" suppressHydrationWarning aria-label="Tutup menu"
                onClick={() => setMenuTerbuka(false)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white">
                <Ikon nama="x" />
              </button>
            </div>
            <div className="mx-5 border-t border-white/20" />
            <nav aria-label="Navigasi utama" className="flex-1 space-y-1.5 overflow-y-auto px-4 py-5">
              {menu.map((m) => (
                <Link key={m.href} href={m.href} onClick={() => setMenuTerbuka(false)}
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
              <button type="button" suppressHydrationWarning onClick={() => void keluar()}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-white/85 transition hover:bg-white/10 hover:text-white">
                <Ikon nama="logout" /> Keluar
              </button>
              <p className="mt-4 px-4 text-[11px] leading-4 text-white/55">
                Jago Skill, Unggul Prestasi, Berakhlak Mulia
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* Konten */}
      <div className="md:pl-[268px] print:pl-0">
        <header className="no-print sticky top-0 z-10 flex min-h-[72px] items-center justify-between gap-3 border-b border-[#DCE8DF] bg-white px-4 py-3 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" suppressHydrationWarning aria-label="Buka menu navigasi"
              aria-expanded={menuTerbuka} aria-controls="menu-mobile"
              onClick={() => setMenuTerbuka(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DCE8DF] text-[#0B6B4F] hover:bg-[#EEF5F0] md:hidden">
              <Ikon nama="menu" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[18px] font-extrabold leading-7 text-[#0F2E24] sm:text-[28px] sm:leading-9">{judul}</h1>
              <p className="truncate text-[13px] text-[#5F7166]">{breadcrumb}</p>
            </div>
          </div>
          <div className="no-print flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="relative hidden lg:block">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F7166]">
                <Ikon nama="search" className="h-[18px] w-[18px]" />
              </span>
              <input placeholder="Cari di halaman ini..." aria-label="Cari di halaman ini"
                value={kataCari} onChange={(e) => setKataCari(e.target.value)}
                className="h-[42px] w-52 rounded-xl border border-[#DCE8DF] bg-[#EEF5F0] pl-10 pr-3 text-sm outline-none focus:border-[#0B6B4F]" />
            </span>
            <span className="relative">
              <button type="button" suppressHydrationWarning aria-label="Notifikasi"
                onClick={() => void bukaNotifikasi()}
                className="relative flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-[#DCE8DF] bg-white text-[#0B6B4F]">
                <Ikon nama="bell" />
                {belumDibaca > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[11px] font-extrabold text-white">
                    {belumDibaca}
                  </span>
                ) : null}
              </button>
              {notifTerbuka ? (
                <span className="absolute right-0 top-[50px] z-30 block w-[340px] max-w-[85vw] rounded-2xl border border-[#DCE8DF] bg-white p-4 shadow-xl">
                  <span className="block text-sm font-extrabold text-[#0F2E24]">Notifikasi</span>
                  {peran !== "Bendahara" || notifikasi.length === 0 ? (
                    <span className="mt-2 block text-sm text-[#5F7166]">
                      Belum ada notifikasi.
                    </span>
                  ) : notifikasi.slice(0, 5).map((n) => (
                    <span key={n.idNotifikasi} className="mt-3 block border-t border-[#EEF5F0] pt-3">
                      <span className="block text-sm font-bold text-[#0F2E24]">{n.judul}</span>
                      <span className="mt-0.5 block text-[13px] text-[#5F7166]">{n.pesan}</span>
                    </span>
                  ))}
                </span>
              ) : null}
            </span>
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
        </header>
        <main className="mx-auto max-w-[1240px] space-y-6 p-5 sm:p-8 print:max-w-none print:space-y-4 print:p-0">{children}</main>
      </div>
    </div>
  );
}
