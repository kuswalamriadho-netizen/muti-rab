"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import { LinkCetakPengajuan } from "@/components/CetakPengajuan";
import { BadgeStatus, BarisKosong, ChipFilter, JudulKartu, Kartu, PilihFilter, Tabel } from "@/components/ui";
import { DAFTAR_STATUS } from "@/lib/data";
import { useBidangWaka } from "@/lib/use-profil";
import { labelSumberPengajuan } from "@/lib/data-pengajuan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { formatRupiah, formatTanggal } from "@/lib/format";

export default function VerifikasiRABWaka() {
  const bidang = useBidangWaka();
  const namaBidang = bidang ?? "Bidang Anda";
  const [status, setStatus] = useState("Semua Status");
  const { daftar, sumber } = usePengajuan();
  const hasil = useMemo(
    () => daftar.filter((r) => status === "Semua Status" || r.status === status),
    [daftar, status],
  );
  return (
    <AppShell peran="Waka" judul="Verifikasi RAB" breadcrumb={`Beranda / Verifikasi RAB • Pengajuan RAB Bidang ${namaBidang}`}>
      <Kartu>
        <JudulKartu judul={`Pengajuan RAB Bidang ${namaBidang}`}
          keterangan={`Pengajuan yang masuk ke bidang ${namaBidang} dan menjadi tanggung jawab verifikasi Waka ${namaBidang}. — ${labelSumberPengajuan(sumber)}`}
          kanan={<span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">Khusus Bidang {namaBidang}</span>} />
        <div className="filter-chip mb-4 md:hidden" role="group" aria-label="Filter status verifikasi">
          {["Semua Status", ...DAFTAR_STATUS].map((s) => (
            <ChipFilter key={s} label={s === "Semua Status" ? "Semua" : s}
              aktif={status === s} onClick={() => setStatus(s)} />
          ))}
        </div>
        <div className="mb-5 hidden max-w-xs md:flex">
          <PilihFilter label="Status" nilai={status} onChange={setStatus} opsi={["Semua Status", ...DAFTAR_STATUS]} />
        </div>
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Pengaju", "Tanggal Pengajuan", "Total Biaya", "Status", "Catatan Verifikasi", "Aksi"]}>
          {hasil.length === 0 ? <BarisKosong kolom={8} /> : null}
          {hasil.map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.pengaju}</td>
              <td className="whitespace-nowrap">{formatTanggal(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
              <td><BadgeStatus status={r.status} /></td>
              <td className="min-w-[170px] text-[13px] text-[#5F7166]">
              {r.status === "Ditarik Pengaju"
                ? (r.alasanPenarikan ?? r.catatanWaka)
                : r.catatanWaka}
            </td>
              <td>
                <span className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:gap-1.5">
                <Link href={`/waka/verifikasi?id=${r.idRAB}`}
                  className={`inline-block rounded-lg px-3 py-1.5 text-xs font-bold ${
                    r.status === "Diajukan"
                      ? "bg-[#0B6B4F] text-white hover:bg-[#084C39]"
                      : "bg-[#E6F4EC] text-[#0B6B4F] hover:bg-[#DDF0E6]"
                  }`}>
                  {r.status === "Diajukan" ? "Periksa" : "Lihat"}
                </Link>
                <LinkCetakPengajuan idRAB={r.idRAB} dari="waka-anggaran" />
                </span>
              </td>
            </tr>
          ))}
        </Tabel>
      </Kartu>
    </AppShell>
  );
}
