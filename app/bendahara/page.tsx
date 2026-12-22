"use client";

import AppShell from "@/components/AppShell";
import { GrafikPagu, TabelRekapPagu } from "@/components/grafik";
import { BadgeStatus, JudulKartu, Kartu, KartuRingkasan, Tabel } from "@/components/ui";
import { labelSumberPagu, totalDari } from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { KartuNotifikasiTerbaru } from "@/components/NotifikasiPeran";
import { labelSumberPengajuan } from "@/lib/data-pengajuan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";

export default function DashboardBendahara() {
  const { daftar: pagu, sumber } = usePaguAnggaran();
  const { totalPagu, totalTerpakai, totalSisaPagu } = totalDari(pagu);
  const { daftar: daftarPengajuan, sumber: sumberPengajuan } = usePengajuan();
  return (
    <AppShell peran="Bendahara" judul="Dashboard Bendahara" breadcrumb="Beranda / Dashboard">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KartuRingkasan label="Pagu Disetujui" nilai={formatRupiah(totalPagu)} ikon="wallet" indeksWarna={0} href="/bendahara/pagu?jenis=masuk" />
        <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(totalTerpakai)} ikon="chart" indeksWarna={1} href="/bendahara/pagu?jenis=terpakai" />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(totalSisaPagu)} ikon="calculator" indeksWarna={2} href="/bendahara/pagu?jenis=sisa" />
        <KartuRingkasan label="Jumlah Pengajuan" nilai={String(daftarPengajuan.length)} ikon="file" indeksWarna={3} href="/bendahara/pagu?jenis=pengajuan" />
      </div>

      <KartuNotifikasiTerbaru peran="Bendahara"
        keterangan="Pagu baru semester, pengalihan, dan tambahan pagu yang disetujui. Maksimal 3 di dashboard, sisanya di halaman Notifikasi." />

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
