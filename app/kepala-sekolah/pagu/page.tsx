import AppShell from "@/components/AppShell";
import { TabelRekapPagu } from "@/components/grafik";
import { JudulKartu, Kartu, KartuRingkasan } from "@/components/ui";
import { ambilPaguAnggaran, labelSumberPagu, totalDari } from "@/lib/data-pagu";
import { formatRupiah } from "@/lib/format";

// Data pagu diambil dari Supabase saat halaman dibuka.
export const dynamic = "force-dynamic";

export default async function PaguKepalaSekolah() {
  const { daftar: pagu, sumber } = await ambilPaguAnggaran();
  const { totalPagu, totalTerpakai, totalSisaPagu } = totalDari(pagu);
  return (
    <AppShell peran="Kepala Sekolah" judul="Pagu Anggaran"
      breadcrumb="Beranda / Pagu Anggaran • Pemantauan pagu semua bidang">
      <div className="grid gap-5 sm:grid-cols-3">
        <KartuRingkasan label="Total Pagu" nilai={formatRupiah(totalPagu)} ikon="wallet" indeksWarna={0} />
        <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(totalTerpakai)} ikon="chart" indeksWarna={1} />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(totalSisaPagu)} ikon="calculator" indeksWarna={2} />
      </div>
      <Kartu>
        <JudulKartu judul="Rekapitulasi Pagu Anggaran"
          keterangan={`Rincian alokasi pagu dan realisasi pemakaian seluruh bidang Waka Tahun Anggaran 2026/2027 — ${labelSumberPagu(sumber)}`}
          kanan={<span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">Mode Pemantauan</span>} />
        <TabelRekapPagu denganTahun data={pagu} />
      </Kartu>
    </AppShell>
  );
}
