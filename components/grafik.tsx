// Grafik batang Pagu vs Terpakai dan tabel rekapitulasi pagu,
// dipakai bersama dashboard Bendahara dan Kepala Sekolah.

import { TAHUN_ANGGARAN } from "@/lib/data";
import type { PaguAnggaran } from "@/lib/types";
import { formatRupiah } from "@/lib/format";
import { BadgeStatusPagu, JudulKartu, Kartu, ProgressPagu, Tabel } from "./ui";

export function GrafikPagu({ data = [] }: { data?: PaguAnggaran[] }) {
  const paguAnggaran = data;
  // Batang pagu mengikuti total kegiatan yang sudah disetujui
  // Kepala Sekolah; alokasi draft/diajukan belum dihitung.
  const paguDisetujui = (p: PaguAnggaran) =>
    p.statusPagu === "Disetujui" ? p.jumlahPagu : 0;
  const maks = Math.max(1, ...paguAnggaran.map(
    (p) => Math.max(paguDisetujui(p), p.statusPagu === "Disetujui" ? p.totalTerpakai : 0)));
  return (
    <Kartu>
      <JudulKartu judul="Pagu vs Terpakai per Bidang"
        keterangan={`Perbandingan pagu disetujui Kepala Sekolah dan realisasi anggaran Tahun Anggaran ${TAHUN_ANGGARAN}`}
        kanan={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#5F7166]">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-[#CFE8D9]" /> Pagu Anggaran</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-[#0B6B4F]" /> Terpakai</span>
          </div>
        } />
      {paguAnggaran.length === 0 ? (
        <p className="py-8 text-center text-sm text-[#5F7166]">Belum ada data pagu yang terbaca.</p>
      ) : null}
      <div role="img" aria-label={paguAnggaran.map((p) =>
        `${p.bidang}: pagu disetujui ${formatRupiah(paguDisetujui(p))}, terpakai ${formatRupiah(p.statusPagu === "Disetujui" ? p.totalTerpakai : 0)}`).join("; ")}
        className="flex h-44 items-end gap-2 sm:h-56 sm:gap-6 border-b border-[#DCE8DF] px-1 pt-2 sm:gap-6">
        {paguAnggaran.map((p) => (
          <div key={p.idPagu} className="flex min-w-0 flex-1 items-end justify-center gap-1.5" title={`${p.bidang}: pagu disetujui ${formatRupiah(paguDisetujui(p))}, terpakai ${formatRupiah(p.statusPagu === "Disetujui" ? p.totalTerpakai : 0)}`}>
            <div className="w-4 rounded-t-md bg-[#CFE8D9] sm:w-9" style={{ height: `${Math.max(0, Math.min(100, (paguDisetujui(p) / maks) * 100))}%` }} />
            <div className="w-4 rounded-t-md bg-[#0B6B4F] sm:w-9" style={{ height: `${Math.max(0, Math.min(100, ((p.statusPagu === "Disetujui" ? p.totalTerpakai : 0) / maks) * 100))}%` }} />
          </div>
        ))}
      </div>
      <table className="sr-only">
        <caption>Pagu disetujui dan terpakai per bidang</caption>
        <thead><tr><th scope="col">Bidang</th><th scope="col">Pagu Disetujui</th><th scope="col">Terpakai</th></tr></thead>
        <tbody>{paguAnggaran.map((p) => (
          <tr key={p.idPagu}><th scope="row">{p.bidang}</th>
            <td>{formatRupiah(paguDisetujui(p))}</td>
            <td>{formatRupiah(p.statusPagu === "Disetujui" ? p.totalTerpakai : 0)}</td></tr>
        ))}</tbody>
      </table>
      <div className="flex gap-3 px-1 pt-3 sm:gap-6">
        {paguAnggaran.map((p) => (
          <p key={p.idPagu} className="min-w-0 flex-1 break-words text-center text-[11px] font-semibold leading-4 text-[#5F7166] sm:text-xs">{p.bidang}</p>
        ))}
      </div>
    </Kartu>
  );
}

export function TabelRekapPagu({ denganTahun = false, data = [] }: { denganTahun?: boolean; data?: PaguAnggaran[] }) {
  const paguAnggaran = data;
  const kolom = denganTahun
    ? ["Tahun Anggaran", "Bidang", "Pagu Disetujui", "Total Terpakai", "Sisa Pagu", "Persentase Terpakai", "Status Pagu"]
    : ["Bidang", "Pagu Disetujui", "Total Terpakai", "Sisa Pagu", "Persentase Terpakai", "Status Pagu"];
  return (
    <Tabel kolom={kolom}>
      {paguAnggaran.length === 0 ? (
        <tr><td colSpan={kolom.length} className="py-6 text-center text-sm text-[#5F7166]">Belum ada data pagu yang terbaca.</td></tr>
      ) : null}
      {paguAnggaran.map((p) => (
        <tr key={p.idPagu}>
          {denganTahun ? <td>{p.tahunAnggaran}</td> : null}
          <td className="font-semibold text-[#0F2E24]">{p.bidang}</td>
          <td className="text-right tabular-nums">{formatRupiah(p.statusPagu === "Disetujui" ? p.jumlahPagu : 0)}</td>
          <td className="text-right tabular-nums">{formatRupiah(p.statusPagu === "Disetujui" ? p.totalTerpakai : 0)}</td>
          <td className="text-right font-semibold tabular-nums">{formatRupiah(p.statusPagu === "Disetujui" ? p.sisaPagu : 0)}</td>
          <td><ProgressPagu persen={p.statusPagu === "Disetujui" && p.jumlahPagu > 0 ? Math.round((p.totalTerpakai / p.jumlahPagu) * 100) : 0} /></td>
          <td><BadgeStatusPagu status={p.statusPagu} /></td>
        </tr>
      ))}
    </Tabel>
  );
}
