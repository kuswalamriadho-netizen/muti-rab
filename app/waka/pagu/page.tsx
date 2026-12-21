"use client";

// Alokasi Anggaran Waka per Kegiatan per semester: di dalam tiap
// kegiatan dirincikan kebutuhan beserta jumlah anggarannya
// langsung, tanpa volume/satuan/harga satuan. Subtotal per
// kegiatan adalah jumlah rincian itu, lalu Total Pagu Diajukan
// adalah jumlah subtotal semua kegiatan.
// Pagu dimulai dari kosong (Rp 0). Pagu yang sudah Disetujui
// terkunci sampai Kepala Sekolah meminta revisi.

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { Ikon } from "@/components/icons";
import {
  BadgeStatusPagu, JudulKartu, Kartu, KartuRingkasan, PesanError,
  PesanSukses, ProgressPagu, Tabel, kelasInput, kelasLabel,
  kelasTombolKedua, kelasTombolUtama,
} from "@/components/ui";
import { pengajuanRAB } from "@/lib/data";
import {
  alihkanAnggaranKegiatan, ambilKegiatanAlokasi, paguBidangAtauKosong,
  simpanAlokasiWaka, subtotalKegiatan, tarikPengajuanPagu,
} from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { usePengajuan } from "@/lib/use-pengajuan";
import { useBidangWaka } from "@/lib/use-profil";
import { formatRupiah, formatTanggal } from "@/lib/format";
import type { DetailAlokasiPagu, KegiatanAlokasiPagu } from "@/lib/types";

const rincianKosong = (): DetailAlokasiPagu => ({
  kebutuhan: "", jumlahAnggaran: 0,
});
const kegiatanKosong = (urutan: number): KegiatanAlokasiPagu => ({
  namaKegiatan: "", semester: "Ganjil", urutan,
  anggaranKegiatan: 0, totalTerpakaiKegiatan: 0, sisaAnggaranKegiatan: 0,
  rincian: [rincianKosong()],
});

export default function AlokasiWaka() {
  const bidang = useBidangWaka();
  const namaBidang = bidang ?? "Bidang Anda";
  const { daftar, sumber, segarkan } = usePaguAnggaran();
  const pagu = paguBidangAtauKosong(daftar, bidang, sumber);
  const bisaEdit = pagu.statusPagu === "Draft" || pagu.statusPagu === "Revisi";
  const [kegiatan, setKegiatan] = useState<KegiatanAlokasiPagu[]>([]);
  const [sudahDimuat, setSudahDimuat] = useState(0);
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [asalAlih, setAsalAlih] = useState(0);
  const [tujuanAlih, setTujuanAlih] = useState(0);
  const [jumlahAlih, setJumlahAlih] = useState(0);
  const [alasanAlih, setAlasanAlih] = useState("");
  const [mengalihkan, setMengalihkan] = useState(false);
  const [modalTarik, setModalTarik] = useState(false);
  const [alasanTarik, setAlasanTarik] = useState("");
  const [menarik, setMenarik] = useState(false);

  useEffect(() => {
    if (!pagu.idPagu || sudahDimuat === pagu.idPagu) return;
    setSudahDimuat(pagu.idPagu);
    ambilKegiatanAlokasi(pagu.idPagu).then(setKegiatan);
  }, [pagu.idPagu, sudahDimuat]);

  const total = kegiatan.reduce((s, k) => s + subtotalKegiatan(k), 0);

  const ubahKegiatan = (i: number, patch: Partial<KegiatanAlokasiPagu>) =>
    setKegiatan((lama) => lama.map((k, j) => (j === i ? { ...k, ...patch } : k)));
  const ubahRincian = (i: number, j: number, patch: Partial<DetailAlokasiPagu>) =>
    setKegiatan((lama) => lama.map((k, a) => (a === i
      ? { ...k, rincian: k.rincian.map((r, b) => (b === j ? { ...r, ...patch } : r)) }
      : k)));

  const simpan = async (ajukan: boolean) => {
    if (!bidang) return;
    setPesan(null); setPesanError(null); setMenyimpan(true);
    const hasil = await simpanAlokasiWaka(bidang, kegiatan, ajukan);
    setMenyimpan(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setPesan(hasil.pesan);
    segarkan();
  };

  const alihkan = async () => {
    setPesan(null); setPesanError(null); setMengalihkan(true);
    const hasil = await alihkanAnggaranKegiatan(
      asalAlih, tujuanAlih, jumlahAlih, alasanAlih);
    setMengalihkan(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setPesan(hasil.pesan);
    setJumlahAlih(0); setAlasanAlih("");
    setSudahDimuat(0);
    segarkan();
  };
  const tarikPagu = async () => {
    if (!bidang) return;
    setPesan(null); setPesanError(null); setMenarik(true);
    const hasil = await tarikPengajuanPagu(bidang, alasanTarik);
    setMenarik(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setModalTarik(false); setAlasanTarik("");
    setPesan(hasil.pesan);
    segarkan();
  };
  const kegiatanAsal = kegiatan.find((k) => k.idKegiatan === asalAlih);
  const kegiatanTujuan = kegiatan.find((k) => k.idKegiatan === tujuanAlih);

  const dummyBidang = pengajuanRAB.filter((r) => r.bidang === bidang);
  const { daftar: daftarBidang } = usePengajuan(dummyBidang);
  const terverifikasi = daftarBidang.filter((r) => r.status === "Terverifikasi");

  return (
    <AppShell peran="Waka" judul={`Alokasi Anggaran Bidang ${namaBidang}`}
      breadcrumb="Beranda / Alokasi Anggaran • Susun kegiatan per semester, rincikan kebutuhan langsung jumlah anggarannya">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KartuRingkasan label="Pagu Bidang" nilai={formatRupiah(pagu.jumlahPagu)} ikon="wallet" indeksWarna={0} />
        <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(pagu.totalTerpakai)} ikon="chart" indeksWarna={1}
          keterangan={pagu.jumlahPagu === 0 && pagu.totalTerpakai > 0
            ? "Riwayat pengajuan terverifikasi; pagu belum disusun" : undefined} />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(pagu.sisaPagu)} ikon="calculator" indeksWarna={2} />
        <KartuRingkasan label="Total Pagu Diajukan" nilai={formatRupiah(total)} ikon="file" indeksWarna={3} />
      </div>

      {pesan ? <PesanSukses pesan={pesan} /> : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}

      <Kartu>
        <JudulKartu judul={`Kegiatan Alokasi Pagu Bidang ${namaBidang}`}
          keterangan="Pecah alokasi per kegiatan per semester, rincikan kebutuhan langsung jumlah anggarannya tanpa volume; total pagu adalah jumlah subtotal semua kegiatan."
          kanan={<BadgeStatusPagu status={pagu.statusPagu} />} />
        {pagu.catatanVerifikasiPagu ? (
          <p className="mb-4 rounded-xl bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]">
            Catatan Kepala Sekolah: {pagu.catatanVerifikasiPagu}
          </p>
        ) : null}
        {pagu.alasanPenarikanPagu && pagu.statusPagu === "Draft" ? (
          <p className="mb-4 rounded-xl bg-[#FFF7ED] px-4 py-3 text-sm font-semibold text-[#9A3412]">
            Pengajuan pagu ditarik Waka: {pagu.alasanPenarikanPagu}. Kegiatan
            bisa diedit lagi, lalu pagu diajukan ulang ke Kepala Sekolah.
          </p>
        ) : null}
        {!bisaEdit ? (
          <p className="mb-4 rounded-xl bg-[#E6F4EC] px-4 py-3 text-sm font-semibold text-[#0B6B4F]">
            {pagu.statusPagu === "Disetujui"
              ? "Pagu bidang ini sudah disetujui Kepala Sekolah dan terkunci. Perubahan alokasi baru bisa disusun setelah Kepala Sekolah meminta revisi."
              : "Pagu bidang ini sedang menunggu persetujuan Kepala Sekolah, kegiatan dan rincian belum bisa diubah."}
          </p>
        ) : null}

        {kegiatan.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-[#B9D8C6] bg-[#F2F8F4] px-6 py-8 text-center">
            <p className="text-lg font-extrabold text-[#0F2E24]">Belum ada kegiatan</p>
            <p className="mt-1 text-sm text-[#5F7166]">
              Total pagu Rp 0 — mulai dengan kegiatan pertama Waka {namaBidang},
              lalu rincikan kebutuhan beserta jumlah anggarannya di dalam kegiatan itu.
            </p>
            {bisaEdit ? (
              <button type="button" className={`${kelasTombolUtama} mt-4`}
                onClick={() => setKegiatan([kegiatanKosong(1)])}>
                <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Kegiatan Pertama
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="grid gap-5">
          {kegiatan.map((k, i) => (
            <section key={k.idKegiatan ?? `baru-${i}`}
              className="rounded-2xl border border-[#DCE8DF] bg-white p-5">
              <div className="mb-4 flex flex-wrap items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0B6B4F] text-base font-extrabold text-white">
                  {i + 1}
                </span>
                <label className="min-w-[240px] flex-1">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#5F7166]">
                    Kegiatan {i + 1}
                  </span>
                  <input className={`${kelasInput} mt-1 text-base font-bold`}
                    value={k.namaKegiatan} disabled={!bisaEdit}
                    placeholder="Nama kegiatan, contoh: Kegiatan Magang"
                    onChange={(e) => ubahKegiatan(i, { namaKegiatan: e.target.value })} />
                </label>
                <label className="w-44">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#5F7166]">
                    Semester
                  </span>
                  <select className={`${kelasInput} mt-1`} value={k.semester}
                    disabled={!bisaEdit}
                    onChange={(e) => ubahKegiatan(i, {
                      semester: e.target.value as KegiatanAlokasiPagu["semester"],
                    })}>
                    <option value="Ganjil">Ganjil 2026/2027</option>
                    <option value="Genap">Genap 2026/2027</option>
                  </select>
                </label>
                {bisaEdit ? (
                  <button type="button"
                    onClick={() => setKegiatan((lama) => lama.filter((_, j) => j !== i))}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA]">
                    <Ikon nama="trash" className="h-3.5 w-3.5" /> Hapus Kegiatan
                  </button>
                ) : null}
              </div>
              <div className="mb-4 grid gap-3 rounded-xl bg-[#F2F8F4] px-4 py-3 text-sm sm:grid-cols-3">
                <span>Anggaran Kegiatan<br /><strong className="tabular-nums">{formatRupiah(bisaEdit ? subtotalKegiatan(k) : k.anggaranKegiatan)}</strong></span>
                <span>Sudah Terpakai<br /><strong className="tabular-nums">{formatRupiah(k.totalTerpakaiKegiatan)}</strong></span>
                <span>Sisa Anggaran Kegiatan<br /><strong className="tabular-nums">{formatRupiah(Math.max(0, (bisaEdit ? subtotalKegiatan(k) : k.anggaranKegiatan) - k.totalTerpakaiKegiatan))}</strong></span>
              </div>
              <Tabel kolom={["Nama Kebutuhan", "Jumlah Anggaran", "Aksi"]}>
                {k.rincian.length === 0 ? (
                  <tr><td colSpan={3} className="py-5 text-center text-sm text-[#5F7166]">
                    Belum ada rincian kebutuhan untuk kegiatan ini.
                  </td></tr>
                ) : null}
                {k.rincian.map((r, j) => (
                  <tr key={r.idDetailAlokasi ?? `baru-${j}`}>
                    <td>
                      <input className={kelasInput} value={r.kebutuhan} disabled={!bisaEdit}
                        placeholder="Contoh: Uang Transportasi"
                        onChange={(e) => ubahRincian(i, j, { kebutuhan: e.target.value })} />
                    </td>
                    <td className="w-56">
                      <input className={`${kelasInput} text-right tabular-nums`}
                        type="number" min="0" disabled={!bisaEdit}
                        value={r.jumlahAnggaran || ""} placeholder="0"
                        onChange={(e) => ubahRincian(i, j, {
                          jumlahAnggaran: Number(e.target.value),
                        })} />
                    </td>
                    <td className="w-28">
                      {bisaEdit ? (
                        <button type="button"
                          onClick={() => ubahKegiatan(i, {
                            rincian: k.rincian.filter((_, b) => b !== j),
                          })}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#FEE2E2] px-3 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA]">
                          <Ikon nama="trash" className="h-3.5 w-3.5" /> Hapus
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="text-right font-extrabold">Subtotal Kegiatan</td>
                  <td className="whitespace-nowrap text-right font-extrabold tabular-nums">
                    {formatRupiah(subtotalKegiatan(k))}
                  </td>
                  <td />
                </tr>
              </Tabel>
              {bisaEdit ? (
                <button type="button" className={`${kelasTombolKedua} mt-4`}
                  onClick={() => ubahKegiatan(i, {
                    rincian: [...k.rincian, rincianKosong()],
                  })}>
                  <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Rincian
                </button>
              ) : null}
            </section>
          ))}
        </div>

        {bisaEdit && kegiatan.length > 0 ? (
          <div className="mt-5 flex justify-end">
            <button type="button" className={kelasTombolKedua}
              onClick={() => setKegiatan((lama) => [
                ...lama, kegiatanKosong(lama.length + 1),
              ])}>
              <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Kegiatan
            </button>
          </div>
        ) : null}

        {pagu.statusPagu === "Diajukan" ? (
          <div className="mt-5 flex justify-end">
            <button type="button"
              onClick={() => { setModalTarik(true); setAlasanTarik(""); setPesanError(null); }}
              className="rounded-xl border border-[#EA580C] bg-white px-4 py-2.5 text-sm font-bold text-[#C2410C] hover:bg-[#FFF7ED]">
              Tarik Pengajuan Pagu
            </button>
          </div>
        ) : null}

        {kegiatan.length > 0 ? (
          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-[#E6F4EC] px-5 py-4">
            <div className="min-w-[220px] flex-1">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#5F7166]">
                Total Pagu Diajukan ke Kepala Sekolah
              </p>
              <p className="text-2xl font-extrabold tabular-nums text-[#06392B]">
                {formatRupiah(total)}
              </p>
              <p className="text-[13px] text-[#5F7166]">
                Jumlah subtotal {kegiatan.length} kegiatan bidang {namaBidang}.
              </p>
            </div>
            {bisaEdit ? (
              <>
                <button type="button" className={kelasTombolKedua} disabled={menyimpan}
                  onClick={() => simpan(false)}>
                  {menyimpan ? "Menyimpan…" : "Simpan Draft"}
                </button>
                <button type="button" className={kelasTombolUtama} disabled={menyimpan}
                  onClick={() => simpan(true)}>
                  <Ikon nama="check" className="h-[18px] w-[18px]" />
                  {menyimpan ? "Mengajukan…" : "Ajukan Pagu ke Kepala Sekolah"}
                </button>
              </>
            ) : null}
          </div>
        ) : null}
      </Kartu>

      {pagu.statusPagu === "Disetujui" && kegiatan.length >= 2 ? (
        <Kartu>
          <JudulKartu judul="Alihkan Anggaran Antar Kegiatan"
            keterangan="Kelebihan anggaran satu kegiatan bisa dialihkan ke kegiatan lain yang kekurangan. Pengalihan langsung berlaku, total pagu bidang tetap, dan Bendahara menerima notifikasinya." />
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className={kelasLabel}>Dari Kegiatan (berlebih)</span>
              <select className={kelasInput} value={asalAlih}
                onChange={(e) => setAsalAlih(Number(e.target.value))}>
                <option value={0}>Pilih kegiatan asal</option>
                {kegiatan.map((k) => (
                  <option key={k.idKegiatan} value={k.idKegiatan}>
                    {k.namaKegiatan} — Semester {k.semester} (sisa {formatRupiah(k.sisaAnggaranKegiatan)})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={kelasLabel}>Ke Kegiatan (kekurangan)</span>
              <select className={kelasInput} value={tujuanAlih}
                onChange={(e) => setTujuanAlih(Number(e.target.value))}>
                <option value={0}>Pilih kegiatan tujuan</option>
                {kegiatan.map((k) => (
                  <option key={k.idKegiatan} value={k.idKegiatan}>
                    {k.namaKegiatan} — Semester {k.semester} (sisa {formatRupiah(k.sisaAnggaranKegiatan)})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={kelasLabel}>Jumlah Dialihkan</span>
              <input className={kelasInput} type="number" min="0"
                value={jumlahAlih || ""} placeholder="Contoh: 1000000"
                onChange={(e) => setJumlahAlih(Number(e.target.value))} />
            </label>
            <label className="block">
              <span className={kelasLabel}>Alasan Pengalihan</span>
              <input className={kelasInput} value={alasanAlih}
                placeholder="Contoh: Kelebihan anggaran magang untuk kekurangan publikasi"
                onChange={(e) => setAlasanAlih(e.target.value)} />
            </label>
          </div>
          {kegiatanAsal && kegiatanTujuan && jumlahAlih > 0 ? (
            <p className="mt-4 rounded-xl bg-[#E6F4EC] px-4 py-3 text-sm text-[#0F2E24]">
              Setelah dialihkan: anggaran {kegiatanAsal.namaKegiatan} menjadi{" "}
              <strong>{formatRupiah(kegiatanAsal.anggaranKegiatan - jumlahAlih)}</strong>{" "}
              (sisa {formatRupiah(kegiatanAsal.sisaAnggaranKegiatan - jumlahAlih)}),
              anggaran {kegiatanTujuan.namaKegiatan} menjadi{" "}
              <strong>{formatRupiah(kegiatanTujuan.anggaranKegiatan + jumlahAlih)}</strong>{" "}
              (sisa {formatRupiah(kegiatanTujuan.sisaAnggaranKegiatan + jumlahAlih)}).
              Total pagu bidang tetap {formatRupiah(pagu.jumlahPagu)}.
            </p>
          ) : null}
          <button type="button" className={`${kelasTombolUtama} mt-4`}
            disabled={mengalihkan} onClick={() => void alihkan()}>
            <Ikon nama="refresh" className="h-[18px] w-[18px]" />
            {mengalihkan ? "Mengalihkan…" : "Alihkan Anggaran"}
          </button>
        </Kartu>
      ) : null}

      <Kartu>
        <JudulKartu judul="Riwayat Pemakaian Pagu"
          keterangan={`Pengajuan RAB Bidang ${namaBidang} berstatus Terverifikasi pada Tahun Anggaran 2026/2027`} />
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Kegiatan Sumber", "Pengaju", "Tanggal", "Total Biaya"]}>
          {terverifikasi.length === 0 ? (
            <tr><td colSpan={6} className="py-6 text-center text-sm text-[#5F7166]">
              Belum ada pengajuan terverifikasi bidang ini.
            </td></tr>
          ) : null}
          {terverifikasi.map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.kegiatanSumber ? `${r.kegiatanSumber} (${r.semesterKegiatanSumber ?? "-"})` : "-"}</td>
              <td>{r.pengaju}</td>
              <td className="whitespace-nowrap">{formatTanggal(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                {formatRupiah(r.totalBiaya)}
              </td>
            </tr>
          ))}
        </Tabel>
      </Kartu>
      {modalTarik ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog" aria-modal="true" aria-labelledby="judul-tarik-pagu">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 id="judul-tarik-pagu" className="text-lg font-extrabold text-[#0F2E24]">
              Tarik Pengajuan Pagu ini?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5F7166]">
              Pengajuan pagu bidang {namaBidang} sebesar{" "}
              <strong className="text-[#0F2E24]">{formatRupiah(pagu.jumlahPagu)}</strong>{" "}
              akan ditarik dari daftar tunggu Kepala Sekolah dan kembali
              menjadi <strong>Draft</strong>. Kegiatan dan rinciannya bisa
              diedit lagi, lalu pagu diajukan ulang. Kepala Sekolah melihat
              statusnya kembali Draft beserta alasan penarikannya.
            </p>
            <label className="mt-4 block text-sm font-bold text-[#0F2E24]"
              htmlFor="alasan-penarikan-pagu">
              Alasan Penarikan <span className="text-[#B91C1C]">*</span>
            </label>
            <textarea id="alasan-penarikan-pagu" value={alasanTarik}
              onChange={(e) => setAlasanTarik(e.target.value)} rows={3}
              placeholder="Contoh: Salah input jumlah anggaran ATK"
              className="mt-1.5 w-full rounded-xl border border-[#DCE8DF] bg-[#EEF5F0] px-3.5 py-2.5 text-sm text-[#14201A] outline-none focus:border-[#0B6B4F]" />
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" disabled={menarik}
                onClick={() => { setModalTarik(false); setAlasanTarik(""); }}
                className="rounded-xl bg-[#E6F4EC] px-4 py-2.5 text-sm font-bold text-[#0B6B4F] hover:bg-[#DDF0E6] disabled:opacity-60">
                Kembali
              </button>
              <button type="button" disabled={menarik || !alasanTarik.trim()}
                onClick={tarikPagu}
                className="rounded-xl bg-[#EA580C] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#C2410C] disabled:opacity-60">
                {menarik ? "Menarik…" : "Ya, Tarik Pengajuan Pagu"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
