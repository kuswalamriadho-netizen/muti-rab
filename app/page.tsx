"use client";

// Halaman Login MUTI-RAB, gaya SIKULI: panel form putih di kiri,
// panel gedung dan kartu fitur warna-warni di kanan.
// Login sungguhan lewat Supabase Auth: username dipetakan ke email
// internal "@muti-rab.local", lalu role profil di tabel pengguna
// harus cocok dengan dropdown Role yang dipilih (lihat lib/auth.ts).
// Tampilan halaman ini terkunci sesuai desain, jangan diubah.

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Ikon, WARNA_IKON, type NamaIkon } from "@/components/icons";
import { masuk as masukSupabase } from "@/lib/auth";
import type { Role } from "@/lib/types";

const KETERANGAN_PERAN: Record<Role, string> = {
  Bendahara: "Masuk sebagai Bendahara, mengelola pagu anggaran dan pengguna.",
  Waka: "Masuk sebagai Waka, memverifikasi pengajuan yang ditujukan ke bidangnya.",
  "Staf/Guru": "Masuk sebagai Staf/Guru, bebas mengajukan RAB ke Waka mana pun.",
  "Kepala Sekolah": "Masuk sebagai Kepala Sekolah, memantau semua bidang.",
};

const TUJUAN_PERAN: { peran: Role; href: string }[] = [
  { peran: "Bendahara", href: "/bendahara" },
  { peran: "Waka", href: "/waka" },
  { peran: "Staf/Guru", href: "/staf" },
  { peran: "Kepala Sekolah", href: "/kepala-sekolah" },
];

const FITUR: { ikon: NamaIkon; judul: string; keterangan: string }[] = [
  { ikon: "wallet", judul: "Pagu Anggaran", keterangan: "Tetapkan pagu untuk setiap bidang Waka." },
  { ikon: "note", judul: "Pengajuan RAB", keterangan: "Buat dan ajukan RAB dengan rincian item." },
  { ikon: "calculator", judul: "Hitung Otomatis", keterangan: "Subtotal dan total biaya terhitung otomatis." },
  { ikon: "users", judul: "Verifikasi Waka", keterangan: "Setujui, revisi, atau tolak pengajuan bidang." },
  { ikon: "printer", judul: "Laporan & Cetak", keterangan: "Rekap dan cetak laporan anggaran dalam PDF." },
  { ikon: "monitor", judul: "Monitoring", keterangan: "Kepala Sekolah memantau semua bidang." },
];

export default function HalamanLogin() {
  const router = useRouter();
  const [peran, setPeran] = useState<Role>("Bendahara");
  const [lihatSandi, setLihatSandi] = useState(false);
  const [username, setUsername] = useState("");
  const [kataSandi, setKataSandi] = useState("");
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [sedangMasuk, setSedangMasuk] = useState(false);

  const masuk = async () => {
    if (sedangMasuk) return;
    setPesanError(null);
    setSedangMasuk(true);
    try {
      const hasil = await masukSupabase(username, kataSandi, peran);
      if (hasil.berhasil) {
        router.push(hasil.tujuan);
      } else {
        setPesanError(hasil.pesan);
        setSedangMasuk(false);
      }
    } catch {
      setPesanError(
        "Gagal masuk karena sambungan ke server bermasalah. Periksa koneksi internet, lalu coba lagi.",
      );
      setSedangMasuk(false);
    }
  };

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[34%_66%]">
      {/* Panel kiri: form login */}
      <section className="flex flex-col px-7 py-7 sm:px-12">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <Image src="/logo-sekolah.png" alt="Logo SMK Muhammadiyah 3 Terpadu Pekanbaru"
              width={52} height={52} className="h-[52px] w-[52px] object-contain" priority />
            <p className="text-[13px] font-extrabold leading-5 text-[#06392B]">
              SMK MUHAMMADIYAH 3<br />TERPADU PEKANBARU
            </p>
          </div>
          <p className="pl-2 text-right font-[family-name:var(--font-handwritten)] text-[17px] font-bold leading-5 text-[#0F766E]">
            Jago Skill, Unggul Prestasi,<br />Berakhlak Mulia
          </p>
        </div>

        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
          {/* Logo tulisan MUTI-RAB */}
          <div className="relative w-fit" aria-label="MUTI-RAB">
            <span className="absolute -left-1 -top-4 rotate-[-12deg] text-[#F59E0B]">
              <Ikon nama="cap" className="h-8 w-8" />
            </span>
            <p className="text-[52px] font-extrabold leading-none tracking-tight">
              <span className="text-[#06392B]">MUT</span>
              <span className="relative inline-block text-[#F59E0B]">I
                <span className="absolute inset-x-[3px] top-1 bottom-1 rounded bg-[#FBBF24]/40" />
              </span>
              <span className="text-[#F59E0B]">-RAB</span>
            </p>
            <p className="mt-1.5 text-[11px] font-bold tracking-[0.18em] text-[#0B6B4F]">
              SMK MUHAMMADIYAH 3 PEKANBARU
            </p>
          </div>
          <div className="mt-5 flex gap-1.5" aria-hidden="true">
            <span className="h-1 w-12 rounded bg-[#06392B]" />
            <span className="h-1 w-12 rounded bg-[#F59E0B]" />
          </div>

          <h1 className="mt-7 text-[34px] font-extrabold leading-tight text-[#0F2E24]">Selamat Datang</h1>
          <p className="mt-2 text-sm leading-6 text-[#5F7166]">
            Masuk untuk mengelola pagu anggaran, pengajuan RAB, verifikasi, dan laporan
            SMK Muhammadiyah 3 Terpadu Pekanbaru.
          </p>

          <form className="mt-7 space-y-5" onSubmit={(e) => { e.preventDefault(); void masuk(); }}>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold">Username / NIP</span>
              <span className="relative block">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F7166]">
                  <Ikon nama="user" className="h-[18px] w-[18px]" />
                </span>
                <input autoComplete="username" placeholder="Masukkan username atau NIP"
                  value={username}
                  onChange={(e) => { setUsername(e.target.value); setPesanError(null); }}
                  className="h-[50px] w-full rounded-[10px] border border-[#DCE8DF] bg-[#EEF5F0] pl-10 pr-4 text-sm outline-none focus:border-[#0B6B4F] focus:ring-2 focus:ring-[#0B6B4F]/25" />
              </span>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold">Kata Sandi</span>
              <span className="relative block">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F7166]">
                  <Ikon nama="lock" className="h-[18px] w-[18px]" />
                </span>
                <input type={lihatSandi ? "text" : "password"} autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  value={kataSandi}
                  onChange={(e) => { setKataSandi(e.target.value); setPesanError(null); }}
                  className="h-[50px] w-full rounded-[10px] border border-[#DCE8DF] bg-[#EEF5F0] pl-10 pr-11 text-sm outline-none focus:border-[#0B6B4F] focus:ring-2 focus:ring-[#0B6B4F]/25" />
                <button type="button" aria-label={lihatSandi ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                  onClick={() => setLihatSandi((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5F7166] hover:text-[#0B6B4F]">
                  <Ikon nama="eye" className="h-5 w-5" />
                </button>
              </span>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold">Role</span>
              <select value={peran} onChange={(e) => { setPeran(e.target.value as Role); setPesanError(null); }}
                className="h-[50px] w-full rounded-[10px] border border-[#DCE8DF] bg-[#EEF5F0] px-4 text-sm outline-none focus:border-[#0B6B4F] focus:ring-2 focus:ring-[#0B6B4F]/25">
                {TUJUAN_PERAN.map((t) => <option key={t.peran} value={t.peran}>{t.peran}</option>)}
              </select>
              <span className="mt-1.5 block text-xs leading-relaxed text-[#5F7166]">{KETERANGAN_PERAN[peran]}</span>
            </label>
            <div className="flex items-center justify-between text-sm">
              <label className="flex cursor-pointer items-center gap-2 text-[#5F7166]">
                <input type="checkbox" className="h-4 w-4 rounded accent-[#0B6B4F]" /> Ingat saya
              </label>
              <a href="#" onClick={(e) => e.preventDefault()} className="font-bold text-[#0F766E] hover:underline">
                Lupa kata sandi?
              </a>
            </div>
            {pesanError && (
              <div role="alert"
                className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-sm font-semibold leading-6 text-[#B91C1C]">
                {pesanError}
              </div>
            )}
            <button type="submit" disabled={sedangMasuk}
              className="h-[52px] w-full cursor-pointer rounded-[10px] bg-[#0B6B4F] text-[15px] font-bold text-white shadow-sm transition hover:bg-[#084C39] disabled:cursor-wait disabled:opacity-70">
              {sedangMasuk ? "Memeriksa…" : "Masuk"}
            </button>
          </form>

          <p className="mt-4 text-center text-[13px] leading-5 text-[#5F7166]">
            Akun dibuat oleh Bendahara. Hubungi Bendahara jika belum memiliki akun.
          </p>

        </div>

        <footer className="border-t border-[#EAF4EE] pt-4 text-center text-xs text-[#5F7166]">
          © 2026 SMK Muhammadiyah 3 Terpadu Pekanbaru
        </footer>
      </section>

      {/* Panel kanan: gedung + kartu fitur */}
      <section className="relative hidden overflow-hidden lg:block">
        <Image src="/gedung-sekolah.webp" alt="Gedung SMK Muhammadiyah 3 Terpadu Pekanbaru" fill priority
          className="object-cover object-center" />
        <div className="absolute inset-0 bg-gradient-to-r from-white/90 via-white/55 to-white/10" />
        <div className="relative flex h-full flex-col px-12 py-10 xl:px-16">
          <div className="flex items-start justify-between gap-6">
            <p className="pt-2 text-[11px] font-bold tracking-[0.28em] text-[#0F2E24]/80">
              PAGU ANGGARAN&nbsp;&nbsp;|&nbsp;&nbsp;PENGAJUAN RAB&nbsp;&nbsp;|&nbsp;&nbsp;LAPORAN
            </p>
            <div className="text-right">
              <p className="font-[family-name:var(--font-handwritten)] text-[28px] font-bold leading-8 text-white drop-shadow-[0_2px_6px_rgba(6,57,43,0.55)]">
                Jago Skill,<br />Unggul Prestasi,<br />Berakhlak Mulia
              </p>
              <span className="ml-auto mt-1 block h-[3px] w-16 rounded bg-[#F59E0B]" />
            </div>
          </div>

          <div className="mt-6 max-w-[640px]">
            <h2 className="text-[46px] font-extrabold leading-[1.12] tracking-tight text-[#0F2E24]">
              Pengelolaan Anggaran<br />Lebih Tertib dengan<br />
              <span className="text-[#0B6B4F]">MUTI-RAB</span>
            </h2>
            <p className="mt-4 max-w-[560px] text-[15px] leading-6 text-[#33463B]">
              Sistem pengelolaan Rancangan Anggaran Biaya untuk mendukung penetapan pagu,
              pengajuan, verifikasi Waka, dan pelaporan yang transparan di
              SMK Muhammadiyah 3 Terpadu Pekanbaru.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-4">
            {FITUR.map((f, i) => (
              <article key={f.judul} className="rounded-2xl bg-white/95 p-5 shadow-[0_8px_24px_rgba(6,57,43,0.10)] backdrop-blur">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl text-white"
                  style={{ backgroundColor: WARNA_IKON[i] }}>
                  <Ikon nama={f.ikon} />
                </span>
                <h3 className="mt-3 text-[15px] font-bold text-[#0F2E24]">{f.judul}</h3>
                <p className="mt-1 text-[13px] leading-5 text-[#5F7166]">{f.keterangan}</p>
              </article>
            ))}
          </div>

          <div className="mt-auto flex items-center gap-4 pt-8">
            <span className="h-px flex-1 bg-white/80" />
            <p className="text-xs font-bold text-white drop-shadow-[0_1px_4px_rgba(6,57,43,0.6)]">
              Satu Sistem untuk Pagu, Pengajuan, dan Laporan Anggaran
            </p>
            <span className="h-px flex-1 bg-white/80" />
          </div>
        </div>
      </section>
    </main>
  );
}
