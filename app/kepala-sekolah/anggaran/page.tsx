"use client";

import { useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import {
  BadgeStatus, BarisKosong, CariFilter, JudulKartu, Kartu, PesanSukses, PilihFilter, Tabel,
} from "@/components/ui";
import { DAFTAR_BIDANG, DAFTAR_STATUS, pengajuanRAB } from "@/lib/data";
import { labelSumberPengajuan } from "@/lib/data-pengajuan";
import { LinkCetakPengajuan } from "@/components/CetakPengajuan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";

export default function AnggaranKepalaSekolah() {
  const [cari, setCari] = useState("");
  const [bidang, setBidang] = useState("Semua Bidang");
  const [status, setStatus] = useState("Semua Status");
  const [pesan, setPesan] = useState<string | null>(null);

  const { daftar, sumber } = usePengajuan(pengajuanRAB);
  const hasil = useMemo(
    () =>
      daftar.filter(
        (r) =>
          (bidang === "Semua Bidang" || r.bidang === bidang) &&
          (status === "Semua Status" || r.status === status) &&
          r.judulKegiatan.toLowerCase().includes(cari.toLowerCase()),
      ),
    [daftar, cari, bidang, status],
  );

  return (
    <AppShell peran="Kepala Sekolah" judul="Monitoring RAB"
      breadcrumb="Beranda / Monitoring RAB • Pengajuan RAB semua bidang">
      {pesan ? <PesanSukses pesan={pesan} /> : null}
      <Kartu>
        <JudulKartu judul="Daftar Pengajuan RAB"
          keterangan={`Seluruh pengajuan RAB lintas bidang pada Tahun Anggaran 2026/2027; Kepala Sekolah dapat melihat dan mencetak laporan — ${labelSumberPengajuan(sumber)}`}
          kanan={<span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">Semua Bidang</span>} />
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <CariFilter label="Cari Judul Kegiatan" nilai={cari} onChange={setCari} placeholder="Cari judul kegiatan" />
          <PilihFilter label="Bidang" nilai={bidang} onChange={setBidang} opsi={["Semua Bidang", ...DAFTAR_BIDANG]} />
          <PilihFilter label="Status" nilai={status} onChange={setStatus} opsi={["Semua Status", ...DAFTAR_STATUS]} />
        </div>
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Bidang", "Pengaju", "Tanggal", "Total Biaya", "Status", "Aksi"]}>
          {hasil.length === 0 ? <BarisKosong kolom={8} /> : null}
          {hasil.map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.bidang}</td>
              <td>{r.pengaju}</td>
              <td className="whitespace-nowrap">{formatTanggalSingkat(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
              <td><BadgeStatus status={r.status} /></td>
              <td>
                <button type="button"
                  onClick={() => setPesan(`Detail ${r.kodeRAB} — ${r.judulKegiatan}, bidang ${r.bidang}, total ${formatRupiah(r.totalBiaya)}, status ${r.status}.`)}
                  className="rounded-lg bg-[#E6F4EC] px-3 py-1.5 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
                  Lihat
                </button>{" "}
                <LinkCetakPengajuan idRAB={r.idRAB} dari="kepala-sekolah-anggaran" />
              </td>
            </tr>
          ))}
        </Tabel>
      </Kartu>
    </AppShell>
  );
}
