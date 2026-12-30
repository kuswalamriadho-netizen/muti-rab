"use client";
import Link from "next/link";

import AppShell from "@/components/AppShell";
import { GrafikPagu, TabelRekapPagu } from "@/components/grafik";
import { BadgeStatus, BarisKosong, JudulKartu, Kartu, PanelDashboardAnggaran, PesanError, Tabel } from "@/components/ui";
import { labelSumberPagu, totalDari } from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { labelSumberPengajuan } from "@/lib/data-pengajuan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";
import { KartuNotifikasiTerbaru } from "@/components/NotifikasiPeran";

export default function DashboardKepalaSekolah() {
  const { daftar: pagu, sumber } = usePaguAnggaran();
  const { totalPagu, totalTerpakai, totalSisaPagu } = totalDari(pagu);
  const { daftar: daftarPengajuan, sumber: sumberPengajuan, peringatan, muatUlang } = usePengajuan();
  const pengajuanMonitoring = daftarPengajuan.filter((r) => r.status !== "Draft");
  const pengajuanTerverifikasi = pengajuanMonitoring.filter((r) => r.status === "Terverifikasi");
  const dataSiap = sumber === "supabase" && sumberPengajuan === "supabase";
  const nilai = (n: number) => dataSiap ? formatRupiah(n) : "—";
  return (
    <AppShell peran="Kepala Sekolah" judul="Dashboard Kepala Sekolah"
      breadcrumb="Beranda / Dashboard • Verifikasi pagu dan anggaran semua bidang">
      <PanelDashboardAnggaran
        anggaranMasuk={nilai(totalPagu)}
        sudahTerpakai={nilai(totalTerpakai)}
        sisaAnggaran={nilai(totalSisaPagu)}
        persenTerpakai={totalPagu > 0 ? `${(totalTerpakai / totalPagu * 100).toFixed(1).replace(".", ",")}%` : "0,0%"}
        persenSisa={totalPagu > 0 ? `${(totalSisaPagu / totalPagu * 100).toFixed(1).replace(".", ",")}%` : "0,0%"}
        jumlahTerverifikasi={pengajuanTerverifikasi.length}
        hrefRincianAnggaran="/kepala-sekolah/anggaran"
        hrefMonitoringRAB="/kepala-sekolah/laporan?status=Terverifikasi" />
      {sumber === "memuat" || sumberPengajuan === "memuat" ? (
        <p role="status" className="rounded-xl bg-[#E6F4EC] px-4 py-3 text-sm font-semibold text-[#0B6B4F]">Memuat data dashboard…</p>
      ) : null}
      {sumber === "dummy" || sumberPengajuan === "dummy" ? (
        <div><PesanError pesan="Sebagian data dashboard belum terbaca. Angka ditampilkan sebagai — agar tidak disalahartikan sebagai Rp 0." />
        <button type="button" onClick={muatUlang} className="rounded-lg bg-[#0B6B4F] px-4 py-2 text-sm font-bold text-white">Coba Lagi</button></div>
      ) : null}
      {peringatan?.length ? <PesanError pesan={peringatan.join(" ")} /> : null}

      <Kartu>
        <JudulKartu judul="Verifikasi Pagu Menunggu Keputusan"
          keterangan={`${pagu.filter((p) => p.statusPagu === "Diajukan").length} pagu bidang menunggu keputusan Kepala Sekolah.`}
          kanan={<Link href="/kepala-sekolah/pagu" className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#0B6B4F] px-4 py-2 text-sm font-bold text-white sm:w-auto">Buka Verifikasi Pagu</Link>} />
      </Kartu>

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
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Bidang", "Pengaju", "Tanggal", "Total Biaya", "Status", "Aksi"]}>
          {pengajuanMonitoring.length === 0 ? (
            <BarisKosong kolom={8} pesan={sumberPengajuan === "memuat" ? "Memuat pengajuan…" : "Belum ada pengajuan yang masuk."} />
          ) : null}
          {pengajuanMonitoring.slice(0, 6).map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.bidang}</td>
              <td>{r.pengaju}</td>
              <td className="whitespace-nowrap">{formatTanggalSingkat(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
              <td><BadgeStatus status={r.status} /></td>
              <td><Link href={`/kepala-sekolah/laporan?id=${r.idRAB}`} aria-label={`Lihat rincian ${r.kodeRAB}`}
                className="inline-flex min-h-10 items-center rounded-lg bg-[#E6F4EC] px-3 py-2 text-xs font-bold text-[#0B6B4F]">Lihat Rincian</Link></td>
            </tr>
          ))}
        </Tabel>
      </Kartu>
    </AppShell>
  );
}
