"use client";

// Alokasi Anggaran Waka: Waka menyusun rincian kebutuhan bidangnya
// sendiri (rincian dulu, total pagu adalah jumlah rincian), lalu
// mengajukan pagunya ke Kepala Sekolah. Pagu yang sudah Disetujui
// terkunci sampai Kepala Sekolah meminta revisi.

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { Ikon } from "@/components/icons";
import {
  BadgeStatusPagu, JudulKartu, Kartu, KartuRingkasan, PesanError,
  PesanSukses, Tabel, kelasInput, kelasTombolKedua, kelasTombolUtama,
} from "@/components/ui";
import { pengajuanRAB } from "@/lib/data";
import {
  ambilDetailAlokasi, paguBidangAtauKosong, simpanAlokasiWaka,
} from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { usePengajuan } from "@/lib/use-pengajuan";
import { useBidangWaka } from "@/lib/use-profil";
import { formatRupiah, formatTanggal } from "@/lib/format";
import type { DetailAlokasiPagu } from "@/lib/types";

const barisKosong = (): DetailAlokasiPagu => ({
  kebutuhan: "", volume: 0, satuan: "", hargaSatuan: 0, subtotal: 0,
});

export default function AlokasiWaka() {
  const bidang = useBidangWaka();
  const namaBidang = bidang ?? "Bidang Anda";
  const { daftar, sumber, segarkan } = usePaguAnggaran();
  const pagu = paguBidangAtauKosong(daftar, bidang, sumber);
  const bisaEdit = pagu.statusPagu === "Draft" || pagu.statusPagu === "Revisi";
  const [rincian, setRincian] = useState<DetailAlokasiPagu[]>([barisKosong()]);
  const [sudahDimuat, setSudahDimuat] = useState(0);
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    if (!pagu.idPagu || sudahDimuat === pagu.idPagu) return;
    setSudahDimuat(pagu.idPagu);
    ambilDetailAlokasi(pagu.idPagu).then((hasil) => {
      if (hasil.length > 0) setRincian(hasil);
    });
  }, [pagu.idPagu, sudahDimuat]);

  const total = rincian.reduce(
    (s, r) => s + (Number(r.volume) || 0) * (Number(r.hargaSatuan) || 0), 0,
  );

  const ubah = (i: number, patch: Partial<DetailAlokasiPagu>) =>
    setRincian((lama) => lama.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const simpan = async (ajukan: boolean) => {
    if (!bidang) return;
    setPesan(null); setPesanError(null); setMenyimpan(true);
    const hasil = await simpanAlokasiWaka(bidang, rincian, ajukan);
    setMenyimpan(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setPesan(hasil.pesan);
    segarkan();
  };

  const dummyBidang = pengajuanRAB.filter((r) => r.bidang === bidang);
  const { daftar: daftarBidang } = usePengajuan(dummyBidang);
  const terverifikasi = daftarBidang.filter((r) => r.status === "Terverifikasi");

  return (
    <AppShell peran="Waka" judul={`Alokasi Anggaran Bidang ${namaBidang}`}
      breadcrumb="Beranda / Alokasi Anggaran">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KartuRingkasan label="Pagu Bidang" nilai={formatRupiah(pagu.jumlahPagu)} ikon="wallet" indeksWarna={0} />
        <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(pagu.totalTerpakai)} ikon="chart" indeksWarna={1} />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(pagu.sisaPagu)} ikon="calculator" indeksWarna={2} />
        <KartuRingkasan label="Total Rincian Alokasi" nilai={formatRupiah(total)} ikon="file" indeksWarna={3} />
      </div>

      {pesan ? <PesanSukses pesan={pesan} /> : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}

      <Kartu>
        <JudulKartu judul={`Rincian Alokasi Pagu Bidang ${namaBidang}`}
          keterangan="Susun rincian kebutuhan terlebih dahulu; total pagu yang diajukan adalah jumlah subtotal rincian ini."
          kanan={<BadgeStatusPagu status={pagu.statusPagu} />} />
        {pagu.catatanVerifikasiPagu ? (
          <p className="mb-4 rounded-xl bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]">
            Catatan Kepala Sekolah: {pagu.catatanVerifikasiPagu}
          </p>
        ) : null}
        {!bisaEdit ? (
          <p className="mb-4 rounded-xl bg-[#E6F4EC] px-4 py-3 text-sm font-semibold text-[#0B6B4F]">
            {pagu.statusPagu === "Disetujui"
              ? "Pagu bidang ini sudah disetujui Kepala Sekolah dan terkunci. Perubahan alokasi baru bisa disusun setelah Kepala Sekolah meminta revisi."
              : "Pagu bidang ini sedang menunggu persetujuan Kepala Sekolah, rincian belum bisa diubah."}
          </p>
        ) : null}
        <Tabel kolom={["Kebutuhan", "Volume", "Satuan", "Harga Satuan", "Subtotal", "Aksi"]}>
          {rincian.map((r, i) => (
            <tr key={i}>
              <td>
                <input className={kelasInput} value={r.kebutuhan} disabled={!bisaEdit}
                  placeholder="Contoh: Cetak spanduk PPDB"
                  onChange={(e) => ubah(i, { kebutuhan: e.target.value })} />
              </td>
              <td className="w-28">
                <input className={kelasInput} type="number" min="0" disabled={!bisaEdit}
                  value={r.volume || ""} placeholder="0"
                  onChange={(e) => ubah(i, { volume: Number(e.target.value) })} />
              </td>
              <td className="w-32">
                <input className={kelasInput} value={r.satuan} disabled={!bisaEdit}
                  placeholder="Paket"
                  onChange={(e) => ubah(i, { satuan: e.target.value })} />
              </td>
              <td className="w-44">
                <input className={kelasInput} type="number" min="0" disabled={!bisaEdit}
                  value={r.hargaSatuan || ""} placeholder="0"
                  onChange={(e) => ubah(i, { hargaSatuan: Number(e.target.value) })} />
              </td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                {formatRupiah((Number(r.volume) || 0) * (Number(r.hargaSatuan) || 0))}
              </td>
              <td>
                {bisaEdit && rincian.length > 1 ? (
                  <button type="button"
                    onClick={() => setRincian((lama) => lama.filter((_, j) => j !== i))}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FEE2E2] px-3 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA]">
                    <Ikon nama="trash" className="h-3.5 w-3.5" /> Hapus
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
          <tr>
            <td colSpan={4} className="text-right font-extrabold uppercase">Total Pagu Diajukan</td>
            <td className="whitespace-nowrap text-right font-extrabold tabular-nums">
              {formatRupiah(total)}
            </td>
            <td />
          </tr>
        </Tabel>
        {bisaEdit ? (
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className={kelasTombolKedua}
              onClick={() => setRincian((lama) => [...lama, barisKosong()])}>
              <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Rincian
            </button>
            <button type="button" className={kelasTombolKedua} disabled={menyimpan}
              onClick={() => simpan(false)}>
              {menyimpan ? "Menyimpan…" : "Simpan Draft"}
            </button>
            <button type="button" className={kelasTombolUtama} disabled={menyimpan}
              onClick={() => simpan(true)}>
              <Ikon nama="check" className="h-[18px] w-[18px]" />
              {menyimpan ? "Mengajukan…" : "Ajukan Pagu ke Kepala Sekolah"}
            </button>
          </div>
        ) : null}
      </Kartu>

      <Kartu>
        <JudulKartu judul="Riwayat Pemakaian Pagu"
          keterangan={`Pengajuan RAB Bidang ${namaBidang} berstatus Terverifikasi pada Tahun Anggaran 2026/2027`} />
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Pengaju", "Tanggal", "Total Biaya"]}>
          {terverifikasi.length === 0 ? (
            <tr><td colSpan={5} className="py-6 text-center text-sm text-[#5F7166]">
              Belum ada pengajuan terverifikasi bidang ini.
            </td></tr>
          ) : null}
          {terverifikasi.map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.pengaju}</td>
              <td className="whitespace-nowrap">{formatTanggal(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                {formatRupiah(r.totalBiaya)}
              </td>
            </tr>
          ))}
        </Tabel>
      </Kartu>
    </AppShell>
  );
}
