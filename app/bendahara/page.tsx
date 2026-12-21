"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { GrafikPagu, TabelRekapPagu } from "@/components/grafik";
import { BadgeStatus, JudulKartu, Kartu, KartuRingkasan, Tabel } from "@/components/ui";
import { JUMLAH_PENGAJUAN, pengajuanRAB } from "@/lib/data";
import {
  ambilNotifikasiBendahara, labelSumberPagu, tandaiNotifikasiDibaca, totalDari,
} from "@/lib/data-pagu";
import type { NotifikasiBendahara } from "@/lib/types";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { labelSumberPengajuan } from "@/lib/data-pengajuan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";

export default function DashboardBendahara() {
  const { daftar: pagu, sumber } = usePaguAnggaran();
  const { totalPagu, totalTerpakai, totalSisaPagu } = totalDari(pagu);
  const { daftar: daftarPengajuan, sumber: sumberPengajuan } = usePengajuan(pengajuanRAB);
  const [notifikasi, setNotifikasi] = useState<NotifikasiBendahara[]>([]);
  useEffect(() => { ambilNotifikasiBendahara().then(setNotifikasi); }, []);
  const tandaiDibaca = async (id: number) => {
    await tandaiNotifikasiDibaca(id);
    setNotifikasi((lama) => lama.map((n) => n.idNotifikasi === id
      ? { ...n, dibacaPada: new Date().toISOString() } : n));
  };
  return (
    <AppShell peran="Bendahara" judul="Dashboard Bendahara" breadcrumb="Beranda / Dashboard">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KartuRingkasan label="Pagu Disetujui" nilai={formatRupiah(totalPagu)} ikon="wallet" indeksWarna={0} />
        <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(totalTerpakai)} ikon="chart" indeksWarna={1} />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(totalSisaPagu)} ikon="calculator" indeksWarna={2} />
        <KartuRingkasan label="Jumlah Pengajuan" nilai={String(sumberPengajuan === "supabase" ? daftarPengajuan.length : JUMLAH_PENGAJUAN)} ikon="file" indeksWarna={3} />
      </div>

      {notifikasi.slice(0, 3).map((n) => (
        <div key={n.idNotifikasi}
          className={`rounded-2xl border px-5 py-4 ${n.dibacaPada ? "border-[#DCE8DF] bg-white" : "border-[#F59E0B] bg-[#FFFBEB]"}`}>
          <p className="text-sm font-extrabold text-[#0F2E24]">
            {n.judul}{n.dibacaPada ? "" : " (baru)"}
          </p>
          <p className="mt-1 text-sm text-[#5F7166]">{n.pesan}</p>
          <p className="mt-1 text-[13px] text-[#5F7166]">
            Bendahara hanya memonitoring notifikasi pengalihan dan tambahan pagu ini, tanpa tombol aksi.
          </p>
          {!n.dibacaPada ? (
            <button type="button" onClick={() => void tandaiDibaca(n.idNotifikasi)}
              className="mt-2 rounded-lg bg-[#E6F4EC] px-3 py-1.5 text-xs font-bold text-[#0B6B4F]">
              Tandai Dibaca
            </button>
          ) : null}
        </div>
      ))}

      <GrafikPagu data={pagu} />

      <Kartu>
        <JudulKartu judul="Rekapitulasi Pagu Anggaran" keterangan={`Monitoring 5 bidang Waka, pagu disusun Waka dan disetujui Kepala Sekolah — ${labelSumberPagu(sumber)}`} />
        <TabelRekapPagu data={pagu} />
      </Kartu>

      <Kartu>
        <JudulKartu judul="Pengajuan Terbaru" keterangan={`Pengajuan RAB terakhir dari seluruh bidang — ${labelSumberPengajuan(sumberPengajuan)}`} />
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Bidang", "Pengaju", "Tanggal", "Total Biaya", "Status"]}>
          {daftarPengajuan.slice(0, 6).map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.bidang}</td>
              <td>{r.pengaju}</td>
              <td className="whitespace-nowrap">{formatTanggalSingkat(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
              <td><BadgeStatus status={r.status} /></td>
            </tr>
          ))}
        </Tabel>
      </Kartu>
    </AppShell>
  );
}
