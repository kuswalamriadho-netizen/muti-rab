"use client";

// Kerangka halaman dalam: sidebar hijau tua + header putih.
// Tombol memakai suppressHydrationWarning sempit karena ekstensi
// browser menyuntikkan atribut fdprocessedid ke tombol sebelum
// React memuat halaman; itu bukan error dari kode MUTI-RAB.
// Dipakai sama persis oleh semua peran; yang berbeda hanya menu dan isinya.

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Ikon, type NamaIkon } from "./icons";
import HalamanStatus from "./HalamanStatus";
import {
  inisialDariNama,
  keluar as keluarSupabase,
  labelPeranProfil,
  periksaSesiLoginHasil,
  type ProfilLogin,
} from "@/lib/auth";
import {
  BATAS_GANGGUAN_GUARD_MS, BATAS_KELUAR_MS, peranDariRoleDb,
  perluTampilGangguanGuard, tindakanGuard, tujuanDariRoleDb,
} from "@/lib/auth-logika";
import { jebakFokusTab } from "./ui";
import { ambilNotifikasiSayaHasil } from "@/lib/data-notifikasi";
import { supabase } from "@/lib/supabase";
import type { Role } from "@/lib/types";

export interface MenuItem {
  label: string;
  href: string;
  ikon: NamaIkon;
  aktifUntuk?: string[];
}

/** Navigasi bawah HP: 4-5 menu utama label pendek; sisanya di Lainnya. */
const MENU_BAWAH: Record<Role, { label: string; href: string; ikon: NamaIkon; aktifUntuk?: string[] }[]> = {
  Admin: [
    { label: "Beranda", href: "/admin", ikon: "home" },
    { label: "Pengguna", href: "/admin/pengguna", ikon: "users" },
    { label: "Sandi", href: "/ganti-kata-sandi", ikon: "lock" },
  ],
  Bendahara: [
    { label: "Beranda", href: "/bendahara", ikon: "home" },
    { label: "Rincian", href: "/bendahara/pagu", ikon: "wallet" },
    { label: "Notif", href: "/bendahara/notifikasi", ikon: "bell" },
    { label: "Monitor", href: "/bendahara/laporan", ikon: "file" },
  ],
  Waka: [
    { label: "Beranda", href: "/waka", ikon: "home" },
    { label: "Rencana", href: "/waka/pagu", ikon: "wallet" },
    { label: "Verifikasi", href: "/waka/anggaran", ikon: "folder", aktifUntuk: ["/waka/verifikasi"] },
    { label: "Rincian", href: "/waka/rincian-anggaran", ikon: "chart" },
  ],
  "Staf/Guru": [
    { label: "Beranda", href: "/staf", ikon: "home" },
    { label: "Pengajuan", href: "/staf/anggaran", ikon: "folder", aktifUntuk: ["/staf/buat"] },
    { label: "Notif", href: "/staf/notifikasi", ikon: "bell" },
    { label: "Laporan", href: "/staf/laporan", ikon: "file" },
  ],
  "Kepala Sekolah": [
    { label: "Beranda", href: "/kepala-sekolah", ikon: "home" },
    { label: "Verif. Pagu", href: "/kepala-sekolah/pagu", ikon: "shield-check" },
    { label: "Rincian", href: "/kepala-sekolah/anggaran", ikon: "wallet" },
    { label: "Monitor", href: "/kepala-sekolah/laporan", ikon: "file" },
  ],
};

type StatusAkses =
  | { status: "memeriksa" }
  | { status: "keluar" }
  | { status: "belum-masuk" }
  | { status: "ditolak"; profil: ProfilLogin }
  | { status: "diizinkan"; profil: ProfilLogin };

export const MENU_PERAN: Record<Role, MenuItem[]> = {
  Admin: [
    { label: "Dashboard", href: "/admin", ikon: "dashboard" },
    { label: "Pengguna", href: "/admin/pengguna", ikon: "users" },
  ],
  Bendahara: [
    { label: "Dashboard", href: "/bendahara", ikon: "dashboard" },
    { label: "Rincian Anggaran", href: "/bendahara/pagu", ikon: "wallet" },
    { label: "Notifikasi", href: "/bendahara/notifikasi", ikon: "bell" },
    { label: "Monitoring RAB", href: "/bendahara/laporan", ikon: "file" },
  ],
  Waka: [
    { label: "Dashboard", href: "/waka", ikon: "dashboard" },
    { label: "Perencanaan Anggaran", href: "/waka/pagu", ikon: "wallet" },
    { label: "Verifikasi RAB", href: "/waka/anggaran", ikon: "folder" },
    { label: "Rincian Anggaran", href: "/waka/rincian-anggaran", ikon: "wallet" },
    { label: "Notifikasi", href: "/waka/notifikasi", ikon: "bell" },
    { label: "Monitoring RAB", href: "/waka/laporan", ikon: "file" },
  ],
  "Staf/Guru": [
    { label: "Dashboard", href: "/staf", ikon: "dashboard" },
    { label: "Pengajuan RAB", href: "/staf/anggaran", ikon: "folder", aktifUntuk: ["/staf/buat"] },
    { label: "Notifikasi", href: "/staf/notifikasi", ikon: "bell" },
    { label: "Laporan", href: "/staf/laporan", ikon: "file" },
  ],
  "Kepala Sekolah": [
    { label: "Dashboard", href: "/kepala-sekolah", ikon: "dashboard" },
    { label: "Verifikasi Pagu", href: "/kepala-sekolah/pagu", ikon: "shield-check" },
    { label: "Rincian Anggaran", href: "/kepala-sekolah/anggaran", ikon: "wallet" },
    { label: "Notifikasi", href: "/kepala-sekolah/notifikasi", ikon: "bell" },
    { label: "Monitoring RAB", href: "/kepala-sekolah/laporan", ikon: "file" },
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
  // Penanda klik Keluar yang disengaja, dipasang sebelum sign-out
  // dimulai. Selama penanda ini aktif, event SIGNED_OUT dan hasil
  // pemeriksaan sesi yang selesai terlambat diabaikan, supaya
  // kartu 401 tidak sempat menimpa halaman masuk.
  const refKeluarDisengaja = useRef(false);
  // Gangguan pemeriksaan sesi awal: sesudah ~10 detik tampilkan
  // pesan sambungan + Coba Lagi, bukan "Memeriksa…" selamanya.
  // Halaman yang sudah pernah diizinkan tidak diganggu layar ini.
  const [gangguanGuard, setGangguanGuard] = useState(false);
  const refSudahDiizinkan = useRef(false);
  const refMulaiMemeriksa = useRef<number | null>(null);
  const refTimerGangguan = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refPeriksaUlang = useRef<(() => Promise<void>) | null>(null);
  const mulaiJendelaGangguan = () => {
    if (refTimerGangguan.current) clearTimeout(refTimerGangguan.current);
    refMulaiMemeriksa.current = Date.now();
    refTimerGangguan.current = setTimeout(() => {
      if (perluTampilGangguanGuard(refMulaiMemeriksa.current,
        Date.now(), refSudahDiizinkan.current,
        refKeluarDisengaja.current)) {
        setGangguanGuard(true);
      }
    }, BATAS_GANGGUAN_GUARD_MS);
  };
  const [menuTerbuka, setMenuTerbuka] = useState(false);
  const refTombolMenu = useRef<HTMLButtonElement>(null);
  const refTutupMenu = useRef<HTMLButtonElement>(null);
  const refPanelMenu = useRef<HTMLDivElement>(null);
  const tutupMenuMobile = (kembalikanFokus = false) => {
    setMenuTerbuka(false);
    if (kembalikanFokus) refTombolMenu.current?.focus();
  };
  const [kataCari, setKataCari] = useState("");
  const [belumDibaca, setBelumDibaca] = useState(0);
  useEffect(() => {
    if (akses.status !== "diizinkan") return;
    let aktif = true;
    ambilNotifikasiSayaHasil(peran, 1, 0).then((hasil) => {
      if (aktif) setBelumDibaca(hasil.totalBelumDibaca);
    });
    return () => { aktif = false; };
  }, [peran, pathname, akses.status]);
  const hrefNotifikasi = menu.find((m) => m.label === "Notifikasi")?.href;
  const bukaNotifikasi = () => {
    if (hrefNotifikasi) router.push(hrefNotifikasi);
  };
  const menuHasilCari = kataCari.trim()
    ? menu.filter((m) => m.label.toLowerCase()
        .includes(kataCari.trim().toLowerCase()))
    : [];
  useEffect(() => {
    let aktif = true;
    let timerCobaLagi: ReturnType<typeof setTimeout> | null = null;
    const periksa = () => {
      if (refKeluarDisengaja.current) return Promise.resolve();
      return periksaSesiLoginHasil().then((hasil) => {
      if (!aktif) return;
      const tindakan = tindakanGuard(hasil.status, refKeluarDisengaja.current);
      if (tindakan === "abaikan") return;
      if (tindakan === "coba-lagi") {
        // Gangguan sesaat (jaringan/RPC/rotasi token antar-tab)
        // tidak mengeluarkan pengguna: tampilan dipertahankan dan
        // pemeriksaan dicoba lagi. Hanya "tidak-sah" yang 401.
        // Pemeriksaan awal yang gangguan terus >~10 detik
        // menampilkan pesan sambungan + Coba Lagi.
        if (perluTampilGangguanGuard(refMulaiMemeriksa.current,
          Date.now(), refSudahDiizinkan.current,
          refKeluarDisengaja.current)) {
          setGangguanGuard(true);
        }
        timerCobaLagi = setTimeout(() => { void periksa(); }, 3000);
        return;
      }
      if (tindakan === "401" || hasil.status !== "sah") {
        setGangguanGuard(false);
        setAkses({ status: "belum-masuk" });
        return;
      }
      const profil = hasil.profil;
      setGangguanGuard(false);
      if (profil.wajibGantiSandi) {
        router.replace("/ganti-kata-sandi");
        return;
      }
      refSudahDiizinkan.current = true;
      setAkses({
        status: peranDariRoleDb(profil.role) === peran
          ? "diizinkan" : "ditolak",
        profil,
      });
      });
    };
    refPeriksaUlang.current = periksa;
    if (!refSudahDiizinkan.current && !refMulaiMemeriksa.current) {
      mulaiJendelaGangguan();
    }
    void periksa();
    const langganan = supabase?.auth.onAuthStateChange((kejadian) => {
      // SIGNED_OUT dapat berasal dari sesi akun lama (tab lain /
      // operasi lama yang baru selesai) sesudah login akun baru.
      // Jangan langsung 401: periksa ulang sesi yang sekarang;
      // hanya hasil "tidak-sah" dari pemeriksaan itu yang 401.
      if (kejadian === "SIGNED_OUT" || kejadian === "SIGNED_IN"
          || kejadian === "TOKEN_REFRESHED" || kejadian === "USER_UPDATED") {
        void periksa();
      }
    });
    const fokus = () => { void periksa(); };
    const saatTerlihat = () => {
      if (document.visibilityState === "visible") void periksa();
    };
    window.addEventListener("focus", fokus);
    document.addEventListener("visibilitychange", saatTerlihat);
    // Refresh token kini terkoordinasi antar-tab (bukan
    // autoRefreshToken tiap tab), jadi periksa berkala agar token
    // disegarkan sebelum kedaluwarsa walau halaman lama terbuka.
    const berkala = setInterval(() => { void periksa(); }, 4 * 60 * 1000);
    return () => {
      aktif = false;
      if (timerCobaLagi) clearTimeout(timerCobaLagi);
      clearInterval(berkala);
      langganan?.data.subscription.unsubscribe();
      window.removeEventListener("focus", fokus);
      document.removeEventListener("visibilitychange", saatTerlihat);
    };
  }, [peran, router, pathname]);
  useEffect(() => {
    if (!menuTerbuka) return;

    const overflowSebelumnya = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    refTutupMenu.current?.focus();
    const tutupDenganEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuTerbuka(false);
        refTombolMenu.current?.focus();
        return;
      }
      jebakFokusTab(event, refPanelMenu.current);
    };
    window.addEventListener("keydown", tutupDenganEscape);
    return () => {
      document.body.style.overflow = overflowSebelumnya;
      window.removeEventListener("keydown", tutupDenganEscape);
    };
  }, [menuTerbuka]);
  const keluar = async () => {
    if (refKeluarDisengaja.current) return;
    // Pasang penanda dan layar tunggu SEBELUM sign-out: event
    // SIGNED_OUT selama proses ini tidak boleh memunculkan 401.
    refKeluarDisengaja.current = true;
    setMenuTerbuka(false);
    setGangguanGuard(false);
    setAkses({ status: "keluar" });
    try {
      // Sign-out macet tidak menahan di layar Keluar: sesudah
      // ~5 detik tetap ke halaman masuk (auth.keluar juga
      // berbatas waktu dan membersihkan token sesi ini).
      await Promise.race([
        keluarSupabase(true).catch(() => undefined),
        new Promise<void>((selesai) =>
          setTimeout(selesai, BATAS_KELUAR_MS)),
      ]);
    } finally {
      router.replace("/");
    }
  };

  const menuAktif = (item: MenuItem) =>
    item.href === menu[0].href
      ? pathname === item.href
      : pathname.startsWith(item.href) ||
        (item.aktifUntuk?.some((href) => pathname.startsWith(href)) ?? false);

  if (akses.status === "memeriksa" || akses.status === "keluar") {
    const tampilGangguan = akses.status === "memeriksa" && gangguanGuard;
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F2F8F4] px-6 py-[max(1.5rem,env(safe-area-inset-top))]">
        <div className="w-full max-w-sm text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white p-1.5 shadow-sm">
            <Image src="/logo-sekolah.png" alt="Logo SMK Muhammadiyah 3 Terpadu Pekanbaru"
              width={52} height={52} className="h-full w-full object-contain" loading="eager" />
          </span>
          {tampilGangguan ? (
            <>
              <p role="alert"
                className="mt-4 text-sm font-semibold leading-6 text-[#5F7166]">
                Sambungan ke server bermasalah, sesi login belum bisa
                diperiksa. Periksa koneksi internet Anda, lalu coba lagi.
              </p>
              <button type="button" suppressHydrationWarning
                onClick={() => {
                  setGangguanGuard(false);
                  mulaiJendelaGangguan();
                  void refPeriksaUlang.current?.();
                }}
                className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#0B6B4F] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#084C39]">
                Coba Lagi
              </button>
            </>
          ) : (
            <p role="status" aria-live="polite"
              className="mt-4 text-sm font-semibold text-[#5F7166]">
              {akses.status === "keluar" ? "Keluar…" : "Memeriksa sesi login…"}
            </p>
          )}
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
      <a href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:text-sm focus:font-bold focus:text-[#0B6B4F] focus:shadow-lg">
        Lewati ke konten utama
      </a>
      {/* Sidebar: lebih ramping di md agar konten tidak terlalu sempit,
          lebar penuh mulai lg. */}
      <aside className="no-print fixed inset-y-0 left-0 z-20 hidden w-[232px] flex-col bg-[#06392B] text-white md:flex lg:w-[268px]">
        <div className="flex items-center gap-3 px-4 pb-5 pt-6 lg:px-5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 lg:h-14 lg:w-14">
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
        <div className="mx-4 border-t border-white/20 lg:mx-5" />
        <nav aria-label="Navigasi utama" className="flex-1 space-y-1.5 overflow-y-auto px-3 py-5 lg:px-4">
          {menu.map((m) => (
            <Link key={m.href} href={m.href}
              aria-current={menuAktif(m) ? "page" : undefined}
              className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold transition lg:px-4 lg:text-sm ${
                menuAktif(m)
                  ? "bg-white font-bold text-[#06392B]"
                  : "text-white/85 hover:bg-white/10 hover:text-white"
              }`}>
              <Ikon nama={m.ikon} /> {m.label}
            </Link>
          ))}
        </nav>
        <div className="px-3 pb-6 lg:px-4">
          <Link href="/ganti-kata-sandi"
            aria-current={pathname === "/ganti-kata-sandi" ? "page" : undefined}
            className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold transition lg:px-4 lg:text-sm ${
              pathname === "/ganti-kata-sandi"
                ? "bg-white font-bold text-[#06392B]"
                : "text-white/85 hover:bg-white/10 hover:text-white"}`}>
            <Ikon nama="lock" /> Ganti Kata Sandi
          </Link>
          <button type="button" suppressHydrationWarning onClick={() => void keluar()}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold text-white/85 transition hover:bg-white/10 hover:text-white lg:px-4 lg:text-sm">
            <Ikon nama="logout" /> Keluar
          </button>
          <p className="mt-4 px-4 text-[11px] leading-4 text-white/55">
            Jago Skill, Unggul Prestasi, Berakhlak Mulia
          </p>
        </div>
      </aside>

      {menuTerbuka && (
        <div className="modal-layar no-print fixed inset-0 z-40 flex items-end justify-center bg-black/45 md:hidden">
          <button type="button" suppressHydrationWarning aria-label="Tutup menu Lainnya"
            onClick={() => tutupMenuMobile(true)} className="absolute inset-0" />
          <div ref={refPanelMenu} id="menu-mobile" role="dialog" aria-modal="true" aria-label="Menu Lainnya"
            className="relative w-full bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0B6B4F] text-sm font-extrabold text-white">{pengguna.inisial}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-extrabold text-[#0F2E24]">{pengguna.nama}</span>
                  <span className="block text-xs font-semibold text-[#5F7166]">{pengguna.labelPeran}</span>
                </span>
              </div>
              <button type="button" ref={refTutupMenu} suppressHydrationWarning aria-label="Tutup menu"
                onClick={() => tutupMenuMobile(true)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#0B6B4F] hover:bg-[#EEF5F0]">
                <Ikon nama="x" />
              </button>
            </div>
            <nav aria-label="Menu lainnya" className="grid gap-1">
              {menu.filter((m) => !MENU_BAWAH[peran].some((b) => b.href === m.href)).map((m) => (
                <Link key={m.href} href={m.href} onClick={() => setMenuTerbuka(false)}
                  aria-current={menuAktif(m) ? "page" : undefined}
                  className={`flex min-h-[52px] items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold ${menuAktif(m) ? "bg-[#E6F4EC] text-[#06392B]" : "text-[#0F2E24] hover:bg-[#EEF5F0]"}`}>
                  <Ikon nama={m.ikon} /> {m.label}
                  {m.label === "Notifikasi" && belumDibaca > 0 ? (
                    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[11px] font-extrabold text-white">{belumDibaca}</span>
                  ) : null}
                </Link>
              ))}
              {peran !== "Admin" ? (
              <Link href="/ganti-kata-sandi" onClick={() => setMenuTerbuka(false)}
                aria-current={pathname === "/ganti-kata-sandi" ? "page" : undefined}
                className={`flex min-h-[52px] items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold ${pathname === "/ganti-kata-sandi" ? "bg-[#E6F4EC] text-[#06392B]" : "text-[#0F2E24] hover:bg-[#EEF5F0]"}`}>
                <Ikon nama="lock" /> Ganti Kata Sandi
              </Link>
              ) : null}
              <button type="button" suppressHydrationWarning onClick={() => void keluar()}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-bold text-[#B91C1C] hover:bg-[#FEF2F2]">
                <Ikon nama="logout" /> Keluar
              </button>
            </nav>
            <p className="mt-3 px-4 text-[11px] leading-4 text-[#5F7166]">Jago Skill, Unggul Prestasi, Berakhlak Mulia</p>
          </div>
        </div>
      )}

      {/* Konten */}
      <div className="md:pl-[232px] lg:pl-[268px] print:pl-0">
        <header className="no-print sticky top-0 z-10 flex min-h-[72px] items-center justify-between gap-3 border-b border-[#DCE8DF] bg-white px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EEF5F0] p-1 md:hidden">
              <Image src="/logo-sekolah.png" alt="Logo SMK Muhammadiyah 3 Terpadu Pekanbaru"
                width={36} height={36} className="h-full w-full object-contain" loading="eager" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[17px] font-extrabold leading-6 text-[#0F2E24] sm:text-[28px] sm:leading-9">{judul}</h1>
              <p className="truncate text-xs text-[#5F7166] sm:text-[13px]"><span className="md:hidden">{pengguna.labelPeran}</span><span className="hidden md:inline">{breadcrumb}</span></p>
            </div>
          </div>
          <div className="no-print flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="relative hidden lg:block">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F7166]">
                <Ikon nama="search" className="h-[18px] w-[18px]" />
              </span>
              <input type="search" placeholder="Cari menu..." aria-label="Cari menu"
                value={kataCari} onChange={(e) => setKataCari(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") setKataCari(""); }}
                className="h-11 w-52 rounded-xl border border-[#DCE8DF] bg-[#EEF5F0] pl-10 pr-3 text-sm outline-none focus:border-[#0B6B4F] focus:ring-2 focus:ring-[#0B6B4F]/25" />
              {kataCari.trim() ? (
                <span className="absolute right-0 top-[48px] z-30 block w-56 rounded-xl border border-[#DCE8DF] bg-white p-2 shadow-lg">
                  {menuHasilCari.length === 0 ? (
                    <span className="block px-3 py-2 text-sm text-[#5F7166]">Menu tidak ditemukan</span>
                  ) : menuHasilCari.map((m) => (
                    <Link key={m.href} href={m.href}
                      onClick={() => setKataCari("")}
                      aria-current={menuAktif(m) ? "page" : undefined}
                      className="flex min-h-[44px] items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold hover:bg-[#EEF5F0]">
                      <Ikon nama={m.ikon} /> {m.label}
                    </Link>
                  ))}
                </span>
              ) : null}
            </span>
            {hrefNotifikasi ? (
            <span className="relative">
              <button type="button" suppressHydrationWarning
                aria-label={belumDibaca > 0 ? `Notifikasi, ${belumDibaca} belum dibaca` : "Notifikasi"}
                onClick={bukaNotifikasi}
                className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-[#DCE8DF] bg-white text-[#0B6B4F]">
                <Ikon nama="bell" />
                {belumDibaca > 0 ? (
                  <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[11px] font-extrabold text-white">
                    {belumDibaca}
                  </span>
                ) : null}
              </button>
            </span>
            ) : null}
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0B6B4F] text-sm font-extrabold text-white">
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
        <nav aria-label="Navigasi bawah"
          className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-[#DCE8DF] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
          <div className="mx-auto grid max-w-[560px]" style={{ gridTemplateColumns: `repeat(${MENU_BAWAH[peran].length + 1}, minmax(0,1fr))` }}>
            {MENU_BAWAH[peran].map((m) => {
              const aktif = m.href === MENU_BAWAH[peran][0].href
                ? pathname === m.href
                : pathname.startsWith(m.href) || (m.aktifUntuk?.some((h) => pathname.startsWith(h)) ?? false);
              return (
                <Link key={m.href} href={m.href} aria-current={aktif ? "page" : undefined}
                  className={`relative flex min-h-[64px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-bold ${aktif ? "text-[#0B6B4F]" : "text-[#5F7166]"}`}>
                  <span className={`flex h-8 w-12 items-center justify-center rounded-full ${aktif ? "bg-[#E6F4EC]" : ""}`}>
                    <Ikon nama={m.ikon} className="h-[22px] w-[22px]" />
                  </span>
                  {m.label}
                  {m.label === "Notif" && belumDibaca > 0 ? (
                    <span aria-label={`${belumDibaca} notifikasi belum dibaca`} className="absolute right-[18%] top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[11px] font-extrabold text-white">{belumDibaca}</span>
                  ) : null}
                </Link>
              );
            })}
            {peran === "Admin" ? (
              <button type="button" suppressHydrationWarning onClick={() => void keluar()}
                className="flex min-h-[64px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-bold text-[#B91C1C]">
                <span className="flex h-8 w-12 items-center justify-center rounded-full"><Ikon nama="logout" className="h-[22px] w-[22px]" /></span>
                Keluar
              </button>
            ) : (
              <button type="button" ref={refTombolMenu} suppressHydrationWarning
                aria-haspopup="dialog"
                aria-expanded={menuTerbuka} aria-controls="menu-mobile"
                aria-label={belumDibaca > 0
                  && !MENU_BAWAH[peran].some((b) => b.label === "Notif")
                  ? `Lainnya, ${belumDibaca} notifikasi belum dibaca`
                  : "Lainnya"}
                onClick={() => setMenuTerbuka(true)}
                className={`relative flex min-h-[64px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-bold ${menuTerbuka ? "text-[#0B6B4F]" : "text-[#5F7166]"}`}>
                <span className={`flex h-8 w-12 items-center justify-center rounded-full ${menuTerbuka ? "bg-[#E6F4EC]" : ""}`}><Ikon nama="dots" className="h-[22px] w-[22px]" /></span>
                Lainnya
                {belumDibaca > 0
                  && !MENU_BAWAH[peran].some((b) => b.label === "Notif") ? (
                  <span aria-hidden="true" className="absolute right-[18%] top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[11px] font-extrabold text-white">{belumDibaca}</span>
                ) : null}
              </button>
            )}
          </div>
        </nav>
        <main id="konten-utama" tabIndex={-1}
          className="mx-auto max-w-[1240px] space-y-4 p-4 pb-[calc(7rem+env(safe-area-inset-bottom))] outline-none sm:space-y-6 sm:p-6 md:pb-6 lg:p-8 print:max-w-none print:space-y-4 print:p-0">{children}</main>
      </div>
    </div>
  );
}
