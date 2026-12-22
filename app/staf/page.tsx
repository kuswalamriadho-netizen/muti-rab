"use client";

import Link from "next/link";
import AppShell from "@/components/AppShell";
import { Ikon, WARNA_IKON } from "@/components/icons";
import { BadgeStatus, JudulKartu, Kartu, KartuRingkasan, Tabel, kelasTombolUtama } from "@/components/ui";
import { DAFTAR_BIDANG, TAHUN_ANGGARAN } from "@/lib/data";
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
          Tahun Anggaran {TAHUN_ANGGARAN} — Pantau status pengajuan RAB Anda.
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
        <KartuRingkasan label="Revisi" nilai={String(hitung("Revisi"))} ikon="refresh" indeksWarna={5} />
        <KartuRingkasan label="Ditolak" nilai={String(hitung("Ditolak"))} ikon="x" indeksWarna={4} />
        <KartuRingkasan label="Ditarik Pengaju" nilai={String(hitung("Ditarik Pengaju"))} ikon="back" indeksWarna={3} />
      </div>

      <KartuNotifikasiTerbaru peran="Staf/Guru"
        keterangan="Status pengajuan RAB Anda beserta catatan Waka. Maksimal 3 di dashboard, sisanya di halaman Notifikasi." />

      <Kartu>
        <JudulKartu judul="Bidang Tujuan Pengajuan"
          keterangan={`Pilih bidang/Waka tujuan saat membuat pengajuan RAB. Guru bebas mengajukan ke bidang mana saja, tidak terikat satu bidang. Tahun Anggaran ${TAHUN_ANGGARAN} — ${labelSumberPagu(sumber)}`}
          kanan={<span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">5 Bidang Tujuan</span>} />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {DAFTAR_BIDANG.map((bidang, i) => {
            const bisa = paguAnggaran.find((p) => p.bidang === bidang)?.statusPagu === "Disetujui";
            return (
              <div key={bidang} className={`rounded-2xl border p-4 ${bisa ? "border-2 border-[#0B6B4F] bg-[#E6F4EC]" : "border-[#DCE8DF] bg-[#F2F8F4]"}`}>
                <span className="flex h-11 w-11 items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: bisa ? "#16A34A" : WARNA_IKON[(i + 1) % WARNA_IKON.length] }}>
                  <Ikon nama={bisa ? "check" : "clock"} className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-extrabold text-[#06392B]">{bidang}</p>
                <p className={`mt-2 inline-block rounded-lg px-2.5 py-1.5 text-xs font-bold ${bisa ? "bg-[#16A34A] text-white" : "bg-[#FEF3C7] text-[#92400E]"}`}>
                  {bisa ? "Bisa Diajukan" : "Belum Disetujui Kepala Sekolah"}
                </p>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-[13px] text-[#5F7166]">
          Bidang berstatus Belum Disetujui Kepala Sekolah belum bisa menerima pengajuan RAB. Draft tetap bisa disimpan.
        </p>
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
