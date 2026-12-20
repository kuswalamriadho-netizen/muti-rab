"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { Ikon } from "@/components/icons";
import {
  JudulKartu, Kartu, PesanError, PesanSukses, ProgressPagu, Tabel,
  kelasInput, kelasLabel, kelasTombolUtama,
} from "@/components/ui";
import { DAFTAR_BIDANG, TAHUN_ANGGARAN, paguAnggaran as paguAwal } from "@/lib/data";
import { ambilPaguAnggaran, hapusPagu, labelSumberPagu, simpanPagu } from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { formatRupiah } from "@/lib/format";
import type { Bidang, PaguAnggaran } from "@/lib/types";

export default function PaguBendahara() {
  const [daftar, setDaftar] = useState<PaguAnggaran[]>(paguAwal);
  const { daftar: paguAsli, sumber } = usePaguAnggaran();
  const [sudahDiubah, setSudahDiubah] = useState(false);
  useEffect(() => {
    if (!sudahDiubah) setDaftar(paguAsli);
  }, [paguAsli, sudahDiubah]);
  const [tahun, setTahun] = useState(TAHUN_ANGGARAN);
  const [bidang, setBidang] = useState<Bidang>("Humas");
  const [jumlah, setJumlah] = useState("");
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);

  const muatUlangDaftar = async () => {
    const hasil = await ambilPaguAnggaran(true);
    setSudahDiubah(false);
    setDaftar(hasil.daftar);
  };

  const tetapkan = async () => {
    const nilai = Number(jumlah.replace(/[^0-9]/g, ""));
    setPesan(null);
    setPesanError(null);
    if (!nilai) { setPesanError("Isi jumlah pagu terlebih dahulu."); return; }
    const barisAda = daftar.find(
      (p) => p.bidang === bidang && p.tahunAnggaran === tahun,
    );
    if (barisAda && nilai < barisAda.totalTerpakai) {
      setPesanError(
        `Pagu bidang ${bidang} tidak bisa ditetapkan sebesar ${formatRupiah(nilai)} ` +
          `karena total terpakai yang sudah tercatat ${formatRupiah(barisAda.totalTerpakai)}.`,
      );
      return;
    }
    setMenyimpan(true);
    const hasil = await simpanPagu(tahun, bidang, nilai);
    setMenyimpan(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setPesan(
      `${hasil.pesan} Pagu bidang ${bidang} sebesar ${formatRupiah(nilai)}.`,
    );
    setJumlah("");
    await muatUlangDaftar();
  };

  const hapus = async (p: PaguAnggaran) => {
    setPesan(null);
    setPesanError(null);
    if (p.totalTerpakai > 0) {
      setPesanError(
        `Pagu bidang ${p.bidang} tidak bisa dihapus karena sudah ada total ` +
          `terpakai ${formatRupiah(p.totalTerpakai)}.`,
      );
      return;
    }
    if (
      !window.confirm(
        `Hapus pagu bidang ${p.bidang} tahun anggaran ${p.tahunAnggaran} dari database?`,
      )
    ) {
      return;
    }
    setMenyimpan(true);
    const hasil = await hapusPagu(p.idPagu, p.bidang);
    setMenyimpan(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setPesan(hasil.pesan);
    await muatUlangDaftar();
  };

  const total = daftar.reduce((s, p) => s + p.jumlahPagu, 0);

  return (
    <AppShell peran="Bendahara" judul="Pagu Anggaran" breadcrumb="Beranda / Pagu Anggaran">
      <p className="-mt-2 text-sm text-[#5F7166]">Tetapkan pagu anggaran untuk setiap bidang Waka. {labelSumberPagu(sumber)}; perubahan di halaman ini tersimpan ke database.</p>
      {pesan ? <PesanSukses pesan={pesan} /> : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}

      <Kartu>
        <JudulKartu judul="Tetapkan Pagu Anggaran" keterangan="Pagu ditetapkan per bidang Waka untuk satu tahun anggaran. Mengubah jumlah pagu tidak mengubah total terpakai yang sudah tercatat." />
        <div className="grid items-end gap-4 md:grid-cols-[1fr_1fr_1.4fr_auto]">
          <label className="block">
            <span className={kelasLabel}>Tahun Anggaran</span>
            <select className={kelasInput} value={tahun} onChange={(e) => setTahun(e.target.value)}>
              <option>{TAHUN_ANGGARAN}</option>
              <option>2025/2026</option>
              <option>2027/2028</option>
            </select>
          </label>
          <label className="block">
            <span className={kelasLabel}>Bidang</span>
            <select className={kelasInput} value={bidang} onChange={(e) => setBidang(e.target.value as Bidang)}>
              {DAFTAR_BIDANG.map((b) => <option key={b}>{b}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={kelasLabel}>Jumlah Pagu</span>
            <span className="relative block">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-[#5F7166]">Rp</span>
              <input inputMode="numeric" placeholder="Contoh: 9000000" value={jumlah}
                onChange={(e) => setJumlah(e.target.value)} className={`${kelasInput} pl-11`} />
            </span>
          </label>
          <button type="button" onClick={tetapkan} disabled={menyimpan} className={kelasTombolUtama}>
            <Ikon nama="check" className="h-[18px] w-[18px]" /> {menyimpan ? "Menyimpan…" : "Tetapkan Pagu"}
          </button>
        </div>
      </Kartu>

      <Kartu>
        <JudulKartu judul="Rekapitulasi Pagu Anggaran"
          keterangan={`Daftar pagu anggaran aktif tahun ajaran ${TAHUN_ANGGARAN} untuk seluruh bidang Waka`}
          kanan={<span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">Total Pagu: {formatRupiah(total)}</span>} />
        <Tabel kolom={["Tahun Anggaran", "Bidang", "Jumlah Pagu", "Total Terpakai", "Sisa Pagu", "Persentase Terpakai", "Aksi"]}>
          {daftar.length === 0 ? (
            <tr><td colSpan={7} className="py-6 text-center text-sm text-[#5F7166]">
              Belum ada pagu yang ditetapkan di database untuk tahun anggaran {TAHUN_ANGGARAN}. Tetapkan pagu bidang pertama lewat formulir di atas.
            </td></tr>
          ) : null}
          {daftar.map((p) => (
            <tr key={p.idPagu}>
              <td>{p.tahunAnggaran}</td>
              <td className="font-semibold text-[#0F2E24]">{p.bidang}</td>
              <td className="text-right tabular-nums">{formatRupiah(p.jumlahPagu)}</td>
              <td className="text-right tabular-nums">{formatRupiah(p.totalTerpakai)}</td>
              <td className="text-right font-semibold tabular-nums">{formatRupiah(p.sisaPagu)}</td>
              <td><ProgressPagu persen={p.jumlahPagu > 0 ? Math.round((p.totalTerpakai / p.jumlahPagu) * 100) : 0} /></td>
              <td>
                <span className="flex gap-2">
                  <button type="button" onClick={() => { setTahun(p.tahunAnggaran); setBidang(p.bidang); setJumlah(String(p.jumlahPagu)); }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#E6F4EC] px-3 py-1.5 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
                    <Ikon nama="edit" className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button type="button" onClick={() => hapus(p)} disabled={menyimpan}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FEE2E2] px-3 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA] disabled:opacity-50">
                    <Ikon nama="trash" className="h-3.5 w-3.5" /> Hapus
                  </button>
                </span>
              </td>
            </tr>
          ))}
        </Tabel>
      </Kartu>
    </AppShell>
  );
}
