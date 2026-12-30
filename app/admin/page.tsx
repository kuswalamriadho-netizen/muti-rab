"use client";

// Dashboard Admin tersendiri (revisi 22 Desember 2026): Admin
// hanya mengelola akun pengguna, terpisah dari Bendahara yang
// fokus monitoring anggaran. Admin tidak menyusun pagu, tidak
// memverifikasi RAB, dan tidak mengubah anggaran.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import { Ikon, type NamaIkon } from "@/components/icons";
import { JudulKartu, Kartu, KartuRingkasan, PesanError, kelasTombolKedua } from "@/components/ui";
import {
  ambilPengguna, labelSumberPengguna, type SumberDataPengguna,
} from "@/lib/data-pengguna";

const AKSI: { ikon: NamaIkon; warna: string; judul: string; keterangan: string; href: string }[] = [
  { ikon: "plus", warna: "#8B5CF6", judul: "Tambah Pengguna",
    keterangan: "Akun Bendahara, Waka, Staf/Guru, dan Kepala Sekolah.",
    href: "/admin/pengguna?aksi=tambah" },
  { ikon: "user", warna: "#F59E0B", judul: "Ganti Username",
    keterangan: "Pilih pengguna lalu Edit; kata sandi dan riwayatnya tetap.",
    href: "/admin/pengguna" },
  { ikon: "refresh", warna: "#14B8A6", judul: "Reset Kata Sandi",
    keterangan: "Pilih pengguna; kata sandi sementara wajib diganti saat login.",
    href: "/admin/pengguna?aksi=reset" },
  { ikon: "check", warna: "#EF4444", judul: "Aktif / Nonaktif",
    keterangan: "Pilih pengguna; tanpa menghapus riwayat RAB pengguna.",
    href: "/admin/pengguna" },
];

export default function DashboardAdmin() {
  const [total, setTotal] = useState(0);
  const [aktif, setAktif] = useState(0);
  const [sumber, setSumber] = useState<SumberDataPengguna>("memuat");
  const urutanMuat = useRef(0);
  const muat = useCallback(async () => {
    const urutan = ++urutanMuat.current;
    const hasil = await ambilPengguna();
    if (urutan !== urutanMuat.current) return;
    setTotal(hasil.daftar.length);
    setAktif(hasil.daftar.filter((u) => u.isAktif).length);
    setSumber(hasil.sumber);
  }, []);
  useEffect(() => {
    void muat();
    // Segarkan angka saat Admin kembali ke tab/jendela ini, misalnya
    // sesudah mengubah pengguna di tab lain.
    const segarkan = () => { void muat(); };
    const saatTerlihat = () => {
      if (document.visibilityState === "visible") void muat();
    };
    window.addEventListener("focus", segarkan);
    document.addEventListener("visibilitychange", saatTerlihat);
    return () => {
      urutanMuat.current += 1;
      window.removeEventListener("focus", segarkan);
      document.removeEventListener("visibilitychange", saatTerlihat);
    };
  }, [muat]);
  const nilaiTotal = sumber === "memuat" ? "…" : sumber === "dummy" ? "—" : String(total);
  const nilaiAktif = sumber === "memuat" ? "…" : sumber === "dummy" ? "—" : String(aktif);
  return (
    <AppShell peran="Admin" judul="Dashboard Admin"
      breadcrumb="Beranda / Dashboard • Kelola pengguna sistem">
      <p className="-mt-2 text-sm text-[#5F7166]" role="status" aria-live="polite">
        {labelSumberPengguna(sumber)}.
      </p>
      {sumber === "dummy" ? (
        <>
          <PesanError pesan="Data pengguna belum bisa dibaca, jadi angka di bawah belum dapat ditampilkan. Pastikan Anda masuk sebagai Admin, lalu coba lagi." />
          <button type="button" onClick={() => void muat()} className={kelasTombolKedua}>
            Coba muat lagi
          </button>
        </>
      ) : null}
      {sumber === "supabase" && total === 0 ? (
        <p className="rounded-xl border border-[#DCE8DF] bg-white px-4 py-3 text-sm font-semibold text-[#5F7166]" role="status">
          Belum ada pengguna yang tercatat. Gunakan Tambah Pengguna untuk membuat akun pertama.
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3 sm:gap-5">
        <KartuRingkasan label="Total Pengguna" nilai={nilaiTotal}
          ikon="users" indeksWarna={1} href="/admin/pengguna"
          teksKlik="Buka Pengguna ›" />
        <KartuRingkasan label="Pengguna Aktif" nilai={nilaiAktif}
          ikon="check" indeksWarna={0} href="/admin/pengguna"
          teksKlik="Buka Pengguna ›" />
      </div>
      <Kartu>
        <JudulKartu judul="Kelola Pengguna"
          keterangan="Tambah pengguna, ganti username, reset kata sandi, dan aktif/nonaktif akun tersimpan ke database." />
        <div className="grid gap-3">
          {AKSI.map((a) => (
            <Link key={a.judul} href={a.href}
              aria-label={`${a.judul}. ${a.keterangan}`}
              className="flex min-h-[44px] items-center gap-4 rounded-2xl border border-[#DCE8DF] bg-[#F7FBF8] px-4 py-3.5 transition hover:border-[#0B6B4F] hover:bg-[#EEF5F0]">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: a.warna }}>
                <Ikon nama={a.ikon} />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-bold text-[#0F2E24]">{a.judul}</span>
                <span className="block text-[13px] text-[#5F7166]">{a.keterangan}</span>
              </span>
            </Link>
          ))}
        </div>
      </Kartu>
      <div className="rounded-[18px] border border-[#FDE68A] bg-[#FFFBEB] p-5">
        <h2 className="text-[15px] font-extrabold text-[#92400E]">Catatan keamanan</h2>
        <p className="mt-1 text-sm leading-6 text-[#92400E]">
          Admin hanya mengelola akun. Admin tidak menyusun pagu, tidak
          memverifikasi RAB, dan tidak mengubah anggaran.
        </p>
      </div>
    </AppShell>
  );
}
