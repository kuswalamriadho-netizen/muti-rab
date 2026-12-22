"use client";

import AppShell from "@/components/AppShell";
import { GrafikPagu, TabelRekapPagu } from "@/components/grafik";
import { BadgeStatus, JudulKartu, Kartu, KartuRingkasan, Tabel } from "@/components/ui";
import { labelSumberPagu, totalDari } from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { labelSumberPengajuan } from "@/lib/data-pengajuan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";
import { KartuNotifikasiTerbaru } from "@/components/NotifikasiPeran";

export default function DashboardKepalaSekolah() {
  const { daftar: pagu, sumber } = usePaguAnggaran();
  const { totalPagu, totalTerpakai, totalSisaPagu } = totalDari(pagu);
  const { daftar: daftarPengajuan, sumber: sumberPengajuan } = usePengajuan();
  return (
    <AppShell peran="Kepala Sekolah" judul="Dashboard Kepala Sekolah"
      breadcrumb="Beranda / Dashboard • Verifikasi pagu dan anggaran semua bidang">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KartuRingkasan label="Total Pagu Disetujui" nilai={formatRupiah(totalPagu)} ikon="wallet" indeksWarna={0} href="/kepala-sekolah/anggaran?jenis=masuk" />
        <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(totalTerpakai)} ikon="chart" indeksWarna={1} href="/kepala-sekolah/anggaran?jenis=terpakai" />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(totalSisaPagu)} ikon="calculator" indeksWarna={2} href="/kepala-sekolah/anggaran?jenis=sisa" />
        <KartuRingkasan label="Total Pengajuan" nilai={String(daftarPengajuan.length)} ikon="file" indeksWarna={3} href="/kepala-sekolah/anggaran?jenis=pengajuan" />
      </div>

      <KartuNotifikasiTerbaru peran="Kepala Sekolah"
        keterangan="Pagu dan tambahan pagu Waka yang menunggu verifikasi. Maksimal 3 di dashboard, sisanya di halaman Notifikasi." />

      <GrafikPagu data={pagu} />

      <Kartu>
        <JudulKartu judul="Rekapitulasi Pagu Anggaran" keterangan={`5 Bidang Waka Aktif — ${labelSumberPagu(sumber)}`}
          kanan={<span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">Verifikasi Pagu</span>} />
        <TabelRekapPagu data={pagu} />
      </Kartu>

      <Kartu>
        <JudulKartu judul="Pengajuan Terbaru Semua Bidang"
          keterangan={`Pengajuan RAB lintas bidang; pagu tiap bidang disetujui Kepala Sekolah di menu Verifikasi Pagu — ${labelSumberPengajuan(sumberPengajuan)}`} />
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
