"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import { LinkCetakPengajuan } from "@/components/CetakPengajuan";
import { Ikon } from "@/components/icons";
import {
  BadgeStatus, BarisKosong, CariFilter, JudulKartu, Kartu, PesanError, PesanSukses,
  PilihFilter, Tabel, kelasTombolUtama,
} from "@/components/ui";
import { DAFTAR_BIDANG, DAFTAR_STATUS, pengajuanSaya } from "@/lib/data";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";
import { hapusDraftPengajuan, labelSumberPengajuan } from "@/lib/data-pengajuan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { ambilProfilLogin } from "@/lib/auth";
import type { PengajuanRAB } from "@/lib/types";

export default function AnggaranStaf() {
  const { daftar, sumber, setDaftar } = usePengajuan(pengajuanSaya);
  const [namaSaya, setNamaSaya] = useState("Rina Marlina, S.Kom.");
  useEffect(() => {
    const profil = ambilProfilLogin();
    if (profil) setNamaSaya(profil.nama);
    const tersimpan = new URLSearchParams(window.location.search).get("tersimpan");
    if (tersimpan) setPesan(tersimpan);
  }, []);
  const [cari, setCari] = useState("");
  const [bidang, setBidang] = useState("Semua Bidang Tujuan");
  const [status, setStatus] = useState("Semua Status");
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);

  const hasil = useMemo(
    () =>
      daftar.filter(
        (r) =>
          (bidang === "Semua Bidang Tujuan" || r.bidang === bidang) &&
          (status === "Semua Status" || r.status === status) &&
          r.judulKegiatan.toLowerCase().includes(cari.toLowerCase()),
      ),
    [daftar, cari, bidang, status],
  );

  const hapus = async (r: PengajuanRAB) => {
    if (sumber === "supabase") {
      const hasil = await hapusDraftPengajuan(r.idRAB);
      if (!hasil.berhasil) {
        setPesanError(hasil.pesan);
        return;
      }
      setDaftar(daftar.filter((x) => x.idRAB !== r.idRAB));
      setPesan(`Draft ${r.kodeRAB} dihapus dari database.`);
    } else {
      setDaftar(daftar.filter((x) => x.idRAB !== r.idRAB));
      setPesan(`Draft ${r.kodeRAB} dihapus (data contoh).`);
    }
  };

  return (
    <AppShell peran="Staf/Guru" judul="Anggaran" breadcrumb="Beranda / Anggaran">
      {pesan ? <PesanSukses pesan={pesan} /> : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}
      <Kartu>
        <JudulKartu judul="Pengajuan RAB Saya"
          keterangan={`Menampilkan seluruh pengajuan milik ${namaSaya} pada Tahun Anggaran 2026/2027 — ${labelSumberPengajuan(sumber)}`}
          kanan={
            <Link href="/staf/buat" className={kelasTombolUtama}>
              <Ikon nama="plus" className="h-[18px] w-[18px]" /> Buat RAB Baru
            </Link>
          } />
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <CariFilter label="Cari Judul Kegiatan" nilai={cari} onChange={setCari} placeholder="Cari judul kegiatan" />
          <PilihFilter label="Bidang Tujuan" nilai={bidang} onChange={setBidang}
            opsi={["Semua Bidang Tujuan", ...DAFTAR_BIDANG]} />
          <PilihFilter label="Status" nilai={status} onChange={setStatus}
            opsi={["Semua Status", ...DAFTAR_STATUS]} />
        </div>
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Bidang Tujuan", "Tanggal", "Total Biaya", "Status", "Catatan Waka", "Aksi"]}>
          {hasil.length === 0 ? <BarisKosong kolom={8} /> : null}
          {hasil.map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.bidang}</td>
              <td className="whitespace-nowrap">{formatTanggalSingkat(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
              <td><BadgeStatus status={r.status} /></td>
              <td className="min-w-[170px] text-[13px] text-[#5F7166]">{r.catatanWaka}</td>
              <td>
                <span className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => setPesan(`Detail ${r.kodeRAB} — ${r.judulKegiatan}, total ${formatRupiah(r.totalBiaya)}, status ${r.status}.`)}
                    className="rounded-lg bg-[#E6F4EC] px-2.5 py-1.5 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">Lihat</button>
                  {r.status === "Draft" || r.status === "Revisi" ? (
                    <Link href={`/staf/buat?id=${r.idRAB}`}
                      className="rounded-lg bg-[#DBEAFE] px-2.5 py-1.5 text-xs font-bold text-[#1D4ED8] hover:bg-[#BFDBFE]">
                      {r.status === "Revisi" ? "Edit & Ajukan Ulang" : "Edit"}
                    </Link>
                  ) : null}
                  {r.status === "Draft" ? (
                    <button type="button" onClick={() => hapus(r)}
                      className="rounded-lg bg-[#FEE2E2] px-2.5 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA]">Hapus</button>
                  ) : null}
                  <LinkCetakPengajuan idRAB={r.idRAB} dari="staf-anggaran" />
                  {r.status === "Ditolak" ? (
                    <span className="px-1 py-1.5 text-xs font-semibold text-[#5F7166]">Buat pengajuan baru</span>
                  ) : null}
                </span>
              </td>
            </tr>
          ))}
        </Tabel>
      </Kartu>
    </AppShell>
  );
}
