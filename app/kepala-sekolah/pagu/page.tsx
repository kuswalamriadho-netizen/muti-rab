"use client";

// Verifikasi Pagu Kepala Sekolah: melihat pengajuan pagu semua
// bidang beserta rinciannya, menyetujui pagu, atau meminta revisi
// dengan catatan. Kepala Sekolah juga melihat semua anggaran dan
// mencetak laporan (menu Anggaran dan Laporan).

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { Ikon } from "@/components/icons";
import {
  BadgeStatusPagu, JudulKartu, Kartu, KartuRingkasan, PesanError,
  PesanSukses, ProgressPagu, Tabel, kelasInput, kelasLabel,
  kelasTombolKedua, kelasTombolUtama,
} from "@/components/ui";
import { DAFTAR_BIDANG } from "@/lib/data";
import {
  ambilDetailAlokasi, labelSumberPagu, paguBidangDari, totalDari,
  verifikasiPaguKepalaSekolah,
} from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { formatRupiah } from "@/lib/format";
import type { Bidang, DetailAlokasiPagu } from "@/lib/types";

export default function VerifikasiPaguKepalaSekolah() {
  const { daftar, sumber, segarkan } = usePaguAnggaran();
  const { totalPagu, totalTerpakai, totalSisaPagu } = totalDari(daftar);
  const [bidangTerpilih, setBidangTerpilih] = useState<Bidang>("Humas");
  const [rincian, setRincian] = useState<DetailAlokasiPagu[]>([]);
  const [catatan, setCatatan] = useState("");
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const pagu = paguBidangDari(daftar, bidangTerpilih, sumber);
  const menunggu = daftar.filter((p) => p.statusPagu === "Diajukan").length;

  useEffect(() => {
    ambilDetailAlokasi(pagu.idPagu).then(setRincian);
  }, [pagu.idPagu]);

  const putuskan = async (keputusan: "setujui" | "revisi") => {
    setPesan(null); setPesanError(null); setMenyimpan(true);
    const hasil = await verifikasiPaguKepalaSekolah(
      pagu.idPagu, bidangTerpilih, keputusan, catatan,
    );
    setMenyimpan(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setPesan(hasil.pesan);
    setCatatan("");
    segarkan();
  };

  return (
    <AppShell peran="Kepala Sekolah" judul="Verifikasi Pagu"
      breadcrumb="Beranda / Verifikasi Pagu • Pengajuan pagu semua bidang">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KartuRingkasan label="Total Pagu Sekolah" nilai={formatRupiah(totalPagu)} ikon="wallet" indeksWarna={0} />
        <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(totalTerpakai)} ikon="chart" indeksWarna={1} />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(totalSisaPagu)} ikon="calculator" indeksWarna={2} />
        <KartuRingkasan label="Pagu Menunggu Persetujuan" nilai={String(menunggu)} ikon="clock" indeksWarna={3} />
      </div>

      {pesan ? <PesanSukses pesan={pesan} /> : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}

      <Kartu>
        <JudulKartu judul="Pengajuan Pagu Bidang Waka"
          keterangan={`Alokasi pagu disusun dan diajukan Waka tiap bidang, disetujui Kepala Sekolah — ${labelSumberPagu(sumber)}`} />
        <Tabel kolom={["Bidang", "Total Pagu Diajukan", "Total Terpakai", "Sisa Pagu", "Persentase Terpakai", "Status Pagu", "Aksi"]}>
          {DAFTAR_BIDANG.map((b) => {
            const p = paguBidangDari(daftar, b, sumber);
            return (
              <tr key={b} className={b === bidangTerpilih ? "bg-[#E6F4EC]" : undefined}>
                <td className="font-semibold text-[#0F2E24]">{b}</td>
                <td className="text-right tabular-nums">{formatRupiah(p.jumlahPagu)}</td>
                <td className="text-right tabular-nums">{formatRupiah(p.totalTerpakai)}</td>
                <td className="text-right font-semibold tabular-nums">{formatRupiah(p.sisaPagu)}</td>
                <td><ProgressPagu persen={p.jumlahPagu > 0 ? Math.round((p.totalTerpakai / p.jumlahPagu) * 100) : 0} /></td>
                <td><BadgeStatusPagu status={p.statusPagu} /></td>
                <td>
                  <button type="button" onClick={() => setBidangTerpilih(b)}
                    className="rounded-lg bg-[#E6F4EC] px-3 py-1.5 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
                    Lihat Rincian
                  </button>
                </td>
              </tr>
            );
          })}
        </Tabel>
      </Kartu>

      <Kartu>
        <JudulKartu judul={`Rincian Alokasi Pagu Bidang ${bidangTerpilih}`}
          keterangan={`Total pagu diajukan ${formatRupiah(pagu.jumlahPagu)} — rincian kebutuhan yang disusun Waka ${bidangTerpilih}.`}
          kanan={<BadgeStatusPagu status={pagu.statusPagu} />} />
        <Tabel kolom={["Kebutuhan", "Volume", "Satuan", "Harga Satuan", "Subtotal"]}>
          {rincian.length === 0 ? (
            <tr><td colSpan={5} className="py-6 text-center text-sm text-[#5F7166]">
              Belum ada rincian alokasi tersimpan untuk bidang ini. Pagu yang sudah
              berjalan tetap berlaku sampai Waka menyusun rincian revisi berikutnya.
            </td></tr>
          ) : null}
          {rincian.map((r, i) => (
            <tr key={r.idDetailAlokasi ?? i}>
              <td className="font-semibold text-[#0F2E24]">{r.kebutuhan}</td>
              <td className="text-right tabular-nums">{r.volume}</td>
              <td>{r.satuan}</td>
              <td className="text-right tabular-nums">{formatRupiah(r.hargaSatuan)}</td>
              <td className="text-right font-semibold tabular-nums">{formatRupiah(r.subtotal)}</td>
            </tr>
          ))}
        </Tabel>
        <div className="mt-5">
          <label className="block">
            <span className={kelasLabel}>Catatan Verifikasi Pagu</span>
            <input className={kelasInput} value={catatan}
              placeholder="Wajib diisi bila meminta revisi, contoh: Kurangi volume cetak spanduk"
              onChange={(e) => setCatatan(e.target.value)} />
          </label>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className={kelasTombolUtama}
              disabled={menyimpan || pagu.statusPagu !== "Diajukan"}
              onClick={() => putuskan("setujui")}>
              <Ikon nama="check" className="h-[18px] w-[18px]" />
              {menyimpan ? "Menyimpan…" : "Setujui Pagu"}
            </button>
            <button type="button" className={kelasTombolKedua}
              disabled={menyimpan || (pagu.statusPagu !== "Diajukan" && pagu.statusPagu !== "Disetujui")}
              onClick={() => putuskan("revisi")}>
              Minta Revisi
            </button>
          </div>
          <p className="mt-3 text-[13px] text-[#5F7166]">
            Setujui Pagu hanya untuk pagu yang diajukan Waka. Minta Revisi juga bisa
            untuk pagu yang sudah disetujui, supaya Waka dapat menyusun ulang
            rinciannya; selama revisi, guru belum bisa mengajukan RAB baru ke bidang ini.
          </p>
        </div>
      </Kartu>
    </AppShell>
  );
}
