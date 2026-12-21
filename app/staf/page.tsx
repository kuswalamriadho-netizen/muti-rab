"use client";

import Link from "next/link";
import AppShell from "@/components/AppShell";
import { Ikon } from "@/components/icons";
import { BadgeStatus, JudulKartu, Kartu, KartuRingkasan, Tabel, kelasTombolUtama } from "@/components/ui";
import { TAHUN_ANGGARAN } from "@/lib/data";
import { labelSumberPagu } from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { labelSumberPengajuan } from "@/lib/data-pengajuan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";
import { KartuNotifikasiTerbaru } from "@/components/NotifikasiPeran";

export default function DashboardStaf() {
  const { daftar: paguAnggaran, sumber } = usePaguAnggaran();
  const { daftar: daftarSaya, sumber: sumberPengajuan } = usePengajuan();
  const hitung = (status: string) => daftarSaya.filter((r) => r.status === status).length;
  return (
    <AppShell peran="Staf/Guru" judul="Dashboard Staf/Guru" breadcrumb="Beranda / Dashboard">
      <div className="-mt-2 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#5F7166]">
          Tahun Anggaran {TAHUN_ANGGARAN} — Pantau status pengajuan RAB Anda dan ketersediaan pagu setiap bidang tujuan.
        </p>
        <Link href="/staf/buat" className={kelasTombolUtama}>
          <Ikon nama="plus" className="h-[18px] w-[18px]" /> Buat RAB Baru
        </Link>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KartuRingkasan label="Total Pengajuan Saya" nilai={String(daftarSaya.length)} ikon="file" indeksWarna={1} />
        <KartuRingkasan label="Draft" nilai={String(hitung("Draft"))} ikon="note" indeksWarna={3} />
        <KartuRingkasan label="Diajukan" nilai={String(hitung("Diajukan"))} ikon="clock" indeksWarna={2} />
        <KartuRingkasan label="Terverifikasi" nilai={String(hitung("Terverifikasi"))} ikon="check" indeksWarna={0} />
        <KartuRingkasan label="Revisi" nilai={String(hitung("Revisi"))} ikon="refresh" indeksWarna={4} />
        <KartuRingkasan label="Ditolak" nilai={String(hitung("Ditolak"))} ikon="x" indeksWarna={5} />
        <KartuRingkasan label="Ditarik Pengaju" nilai={String(hitung("Ditarik Pengaju"))} ikon="back" indeksWarna={2} />
      </div>

      <KartuNotifikasiTerbaru peran="Staf/Guru"
        keterangan="Status pengajuan RAB Anda beserta catatan Waka. Maksimal 3 di dashboard, sisanya di halaman Notifikasi." />

      <Kartu>
        <JudulKartu judul="Pagu Bidang Tujuan"
          keterangan={`Pagu disetujui Kepala Sekolah dan sisa pagu masing-masing bidang untuk Tahun Anggaran {TAHUN_ANGGARAN} — ${labelSumberPagu(sumber)}`}
          kanan={<span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">5 Bidang Aktif</span>} />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {paguAnggaran.map((p) => (
            <div key={p.idPagu} className="rounded-2xl border border-[#DCE8DF] bg-[#F2F8F4] p-4">
              <p className="text-sm font-extrabold text-[#06392B]">{p.bidang}</p><p className="text-xs text-[#5F7166]">Status: {p.statusPagu}</p>
              <p className="mt-2 text-xs text-[#5F7166]">Pagu</p>
              <p className="text-sm font-bold tabular-nums">{formatRupiah(p.statusPagu === "Disetujui" ? p.jumlahPagu : 0)}</p>
              <p className="mt-1.5 text-xs text-[#5F7166]">Sisa</p>
              <p className="text-sm font-bold tabular-nums text-[#0B6B4F]">{formatRupiah(p.statusPagu === "Disetujui" ? p.sisaPagu : 0)}</p>
            </div>
          ))}
        </div>
      </Kartu>

      <Kartu>
        <JudulKartu judul="Pengajuan Saya"
          keterangan={`Daftar rancangan anggaran biaya yang Anda susun beserta status verifikasinya — ${labelSumberPengajuan(sumberPengajuan)}`} />
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Bidang Tujuan", "Tanggal", "Total Biaya", "Status"]}>
          {daftarSaya.slice(0, 5).map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.bidang}</td>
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
