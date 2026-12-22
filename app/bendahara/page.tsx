"use client";

import AppShell from "@/components/AppShell";
import { GrafikPagu, TabelRekapPagu } from "@/components/grafik";
import { BadgeStatus, JudulKartu, Kartu, PanelDashboardAnggaran, Tabel } from "@/components/ui";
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
  const pengajuanTerverifikasi = daftarPengajuan.filter((r) => r.status === "Terverifikasi");
  return (
    <AppShell peran="Bendahara" judul="Dashboard Bendahara" breadcrumb="Beranda / Dashboard">
      <PanelDashboardAnggaran
        anggaranMasuk={formatRupiah(totalPagu)}
        sudahTerpakai={formatRupiah(totalTerpakai)}
        sisaAnggaran={formatRupiah(totalSisaPagu)}
        persenTerpakai={totalPagu > 0 ? `${(totalTerpakai / totalPagu * 100).toFixed(1).replace(".", ",")}%` : "0,0%"}
        persenSisa={totalPagu > 0 ? `${(totalSisaPagu / totalPagu * 100).toFixed(1).replace(".", ",")}%` : "0,0%"}
        jumlahTerverifikasi={pengajuanTerverifikasi.length}
        hrefRincianAnggaran="/bendahara/pagu"
        hrefMonitoringRAB="/bendahara/laporan?status=Terverifikasi" />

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
