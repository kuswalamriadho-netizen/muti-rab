"use client";

// Dashboard Admin tersendiri (revisi 22 Desember 2026): Admin
// hanya mengelola akun pengguna, terpisah dari Bendahara yang
// fokus monitoring anggaran. Admin tidak menyusun pagu, tidak
// memverifikasi RAB, dan tidak mengubah anggaran.

import Link from "next/link";
import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { Ikon, type NamaIkon } from "@/components/icons";
import { JudulKartu, Kartu, KartuRingkasan, PesanError } from "@/components/ui";
import {
  ambilPengguna, labelSumberPengguna, type SumberDataPengguna,
} from "@/lib/data-pengguna";

const AKSI: { ikon: NamaIkon; warna: string; judul: string; keterangan: string }[] = [
  { ikon: "plus", warna: "#8B5CF6", judul: "Tambah Pengguna",
    keterangan: "Akun Bendahara, Waka, Staf/Guru, dan Kepala Sekolah." },
  { ikon: "user", warna: "#F59E0B", judul: "Ganti Username",
    keterangan: "Tanpa mengubah kata sandi dan riwayat pengguna." },
  { ikon: "refresh", warna: "#14B8A6", judul: "Reset Kata Sandi",
    keterangan: "Kata sandi sementara wajib diganti saat login." },
  { ikon: "check", warna: "#EF4444", judul: "Aktif / Nonaktif",
    keterangan: "Tanpa menghapus riwayat RAB pengguna." },
];

export default function DashboardAdmin() {
  const [total, setTotal] = useState(0);
  const [aktif, setAktif] = useState(0);
  const [sumber, setSumber] = useState<SumberDataPengguna>("memuat");
  useEffect(() => {
    let hidup = true;
    ambilPengguna().then((hasil) => {
      if (!hidup) return;
      setTotal(hasil.daftar.length);
      setAktif(hasil.daftar.filter((u) => u.isAktif).length);
      setSumber(hasil.sumber);
    });
    return () => { hidup = false; };
  }, []);
  return (
    <AppShell peran="Admin" judul="Dashboard Admin"
      breadcrumb="Beranda / Dashboard • Kelola pengguna sistem">
      <p className="-mt-2 text-sm text-[#5F7166]">
        {labelSumberPengguna(sumber)}.
      </p>
      {sumber === "dummy" ? (
        <PesanError pesan="Data pengguna belum bisa dibaca. Pastikan SQL 23 Peran Admin Terpisah sudah dijalankan dan Anda masuk sebagai Admin." />
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <KartuRingkasan label="Total Pengguna" nilai={String(total)}
          ikon="users" indeksWarna={1} href="/admin/pengguna"
          teksKlik="Buka Pengguna ›" />
        <KartuRingkasan label="Pengguna Aktif" nilai={String(aktif)}
          ikon="check" indeksWarna={0} href="/admin/pengguna"
          teksKlik="Buka Pengguna ›" />
      </div>
      <Kartu>
        <JudulKartu judul="Kelola Pengguna"
          keterangan="Tambah pengguna, ganti username, reset kata sandi, dan aktif/nonaktif akun tersimpan ke database." />
        <div className="grid gap-3">
          {AKSI.map((a) => (
            <Link key={a.judul} href="/admin/pengguna"
              className="flex items-center gap-4 rounded-2xl border border-[#DCE8DF] bg-[#F7FBF8] px-4 py-3.5 transition hover:border-[#0B6B4F] hover:bg-[#EEF5F0]">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: a.warna }}>
                <Ikon nama={a.ikon} />
              </span>
              <span>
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
