import AppShell from "@/components/AppShell";
import { BadgeStatus, JudulKartu, Kartu, KartuRingkasan, Tabel } from "@/components/ui";
import { pengajuanHumas } from "@/lib/data";
import { ambilPaguAnggaran, paguBidangDari } from "@/lib/data-pagu";
import { formatRupiah, formatTanggal } from "@/lib/format";

// Data pagu diambil dari Supabase saat halaman dibuka.
export const dynamic = "force-dynamic";

export default async function PaguWaka() {
  const { daftar } = await ambilPaguAnggaran();
  const pagu = paguBidangDari(daftar, "Humas");
  const terverifikasi = pengajuanHumas.filter((r) => r.status === "Terverifikasi");
  return (
    <AppShell peran="Waka" judul="Pagu Anggaran Bidang Humas" breadcrumb="Beranda / Pagu Anggaran">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KartuRingkasan label="Pagu Ditetapkan" nilai={formatRupiah(pagu.jumlahPagu)} ikon="wallet" indeksWarna={0} />
        <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(pagu.totalTerpakai)} ikon="chart" indeksWarna={1} />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(pagu.sisaPagu)} ikon="calculator" indeksWarna={2} />
        <KartuRingkasan label="Persentase Terpakai" nilai={`${Math.round((pagu.totalTerpakai / pagu.jumlahPagu) * 100)}%`} ikon="monitor" indeksWarna={5} />
      </div>

      <Kartu>
        <JudulKartu judul="Riwayat Pemakaian Pagu"
          keterangan="Daftar pengajuan RAB Bidang Humas berstatus Terverifikasi pada Tahun Anggaran 2026/2027"
          kanan={<span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">Ditetapkan oleh Bendahara</span>} />
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Pengaju", "Tanggal", "Total Biaya", "Status"]}>
          {terverifikasi.map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.pengaju}</td>
              <td className="whitespace-nowrap">{formatTanggal(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
              <td><BadgeStatus status={r.status} /></td>
            </tr>
          ))}
        </Tabel>
        <p className="mt-3 text-[13px] text-[#5F7166]">
          Menampilkan {terverifikasi.length} pengajuan terverifikasi. Waka hanya melihat pagu bidangnya sendiri.
        </p>
      </Kartu>
    </AppShell>
  );
}
