"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import { LinkCetakPengajuan } from "@/components/CetakPengajuan";
import { Ikon } from "@/components/icons";
import {
  BadgeStatus, BarisKosong, CariFilter, JudulKartu, Kartu, PesanError, PesanSukses,
  PilihFilter, Tabel, kelasTombolUtama,
} from "@/components/ui";
import { DAFTAR_BIDANG, DAFTAR_STATUS, pengajuanSaya } from "@/lib/data";
import { formatRupiah, formatTanggal, formatTanggalSingkat } from "@/lib/format";
import {
  hapusDraftPengajuan, labelSumberPengajuan, tarikPengajuan,
} from "@/lib/data-pengajuan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { ambilProfilLogin } from "@/lib/auth";
import type { PengajuanRAB } from "@/lib/types";

export default function AnggaranStaf() {
  const { daftar, sumber, setDaftar } = usePengajuan(pengajuanSaya);
  const [namaSaya, setNamaSaya] = useState("Rina Marlina, S.Kom.");
  useEffect(() => {
    const profil = ambilProfilLogin();
    if (profil) setNamaSaya(profil.nama);
    const tersimpan = new URLSearchParams(window.location.search).get("tersimpan");
    if (tersimpan) setPesan(tersimpan);
  }, []);
  const [cari, setCari] = useState("");
  const [bidang, setBidang] = useState("Semua Bidang Tujuan");
  const [status, setStatus] = useState("Semua Status");
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [tarik, setTarik] = useState<PengajuanRAB | null>(null);
  const [detail, setDetail] = useState<PengajuanRAB | null>(null);
  const [alasanTarik, setAlasanTarik] = useState("");
  const [menarik, setMenarik] = useState(false);

  const hasil = useMemo(
    () =>
      daftar.filter(
        (r) =>
          (bidang === "Semua Bidang Tujuan" || r.bidang === bidang) &&
          (status === "Semua Status" || r.status === status) &&
          r.judulKegiatan.toLowerCase().includes(cari.toLowerCase()),
      ),
    [daftar, cari, bidang, status],
  );

  const hapus = async (r: PengajuanRAB) => {
    if (sumber === "supabase") {
      const hasil = await hapusDraftPengajuan(r.idRAB);
      if (!hasil.berhasil) {
        setPesanError(hasil.pesan);
        return;
      }
      setDaftar(daftar.filter((x) => x.idRAB !== r.idRAB));
      setPesan(`Draft ${r.kodeRAB} dihapus dari database.`);
    } else {
      setDaftar(daftar.filter((x) => x.idRAB !== r.idRAB));
      setPesan(`Draft ${r.kodeRAB} dihapus (data contoh).`);
    }
  };

  const konfirmasiTarik = async () => {
    if (!tarik) return;
    if (!alasanTarik.trim()) {
      setPesanError("Alasan penarikan wajib diisi, supaya Waka tahu pengajuan ini ditarik karena apa.");
      return;
    }
    setPesan(null);
    setPesanError(null);
    if (sumber === "supabase") {
      setMenarik(true);
      const hasilTarik = await tarikPengajuan(tarik.idRAB, alasanTarik);
      setMenarik(false);
      if (!hasilTarik.berhasil) {
        setPesanError(hasilTarik.pesan);
        return;
      }
      setPesan(hasilTarik.pesan);
    } else {
      setPesan(`Pengajuan ${tarik.kodeRAB} ditarik dan berstatus Ditarik Pengaju (data contoh).`);
    }
    setDaftar(
      daftar.map((x) =>
        x.idRAB === tarik.idRAB
          ? {
              ...x,
              status: "Ditarik Pengaju" as const,
              alasanPenarikan: alasanTarik.trim(),
              catatanWaka: alasanTarik.trim(),
            }
          : x,
      ),
    );
    setTarik(null);
    setAlasanTarik("");
  };

  return (
    <AppShell peran="Staf/Guru" judul="Pengajuan RAB" breadcrumb="Beranda / Pengajuan RAB">
      {pesan ? <PesanSukses pesan={pesan} /> : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}
      <Kartu>
        <JudulKartu judul="Pengajuan RAB Saya"
          keterangan={`Menampilkan seluruh pengajuan milik ${namaSaya} pada Tahun Anggaran 2026/2027 — ${labelSumberPengajuan(sumber)}`}
          kanan={
            <Link href="/staf/buat" className={kelasTombolUtama}>
              <Ikon nama="plus" className="h-[18px] w-[18px]" /> Buat RAB Baru
            </Link>
          } />
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <CariFilter label="Cari Judul Kegiatan" nilai={cari} onChange={setCari} placeholder="Cari judul kegiatan" />
          <PilihFilter label="Bidang Tujuan" nilai={bidang} onChange={setBidang}
            opsi={["Semua Bidang Tujuan", ...DAFTAR_BIDANG]} />
          <PilihFilter label="Status" nilai={status} onChange={setStatus}
            opsi={["Semua Status", ...DAFTAR_STATUS]} />
        </div>
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Bidang Tujuan", "Tanggal", "Total Biaya", "Status", "Catatan Waka", "Aksi"]}>
          {hasil.length === 0 ? <BarisKosong kolom={8} /> : null}
          {hasil.map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.bidang}</td>
              <td className="whitespace-nowrap">{formatTanggalSingkat(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
              <td><BadgeStatus status={r.status} /></td>
              <td className="min-w-[170px] text-[13px] text-[#5F7166]">
                {r.status === "Ditarik Pengaju"
                  ? (r.alasanPenarikan ?? r.catatanWaka)
                  : r.catatanWaka}
              </td>
              <td>
                <span className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => setDetail(r)}
                    className="rounded-lg bg-[#E6F4EC] px-2.5 py-1.5 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">Lihat</button>
                  {r.status === "Draft" || r.status === "Revisi" ? (
                    <Link href={`/staf/buat?id=${r.idRAB}`}
                      className="rounded-lg bg-[#DBEAFE] px-2.5 py-1.5 text-xs font-bold text-[#1D4ED8] hover:bg-[#BFDBFE]">
                      {r.status === "Revisi" ? "Edit & Ajukan Ulang" : "Edit"}
                    </Link>
                  ) : null}
                  {r.status === "Draft" ? (
                    <button type="button" onClick={() => hapus(r)}
                      className="rounded-lg bg-[#FEE2E2] px-2.5 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA]">Hapus</button>
                  ) : null}
                  {r.status === "Diajukan" || r.status === "Revisi" ? (
                    <button type="button"
                      onClick={() => { setTarik(r); setAlasanTarik(""); setPesanError(null); }}
                      className="rounded-lg border border-[#EA580C] bg-white px-2.5 py-1.5 text-xs font-bold text-[#C2410C] hover:bg-[#FFF7ED]">
                      Tarik Pengajuan
                    </button>
                  ) : null}
                  <LinkCetakPengajuan idRAB={r.idRAB} dari="staf-anggaran" />
                  {r.status === "Ditolak" ? (
                    <span className="px-1 py-1.5 text-xs font-semibold text-[#5F7166]">Buat pengajuan baru</span>
                  ) : null}
                </span>
              </td>
            </tr>
          ))}
        </Tabel>
      </Kartu>

      {detail ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog" aria-modal="true" aria-labelledby="judul-detail-rab">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="judul-detail-rab" className="text-lg font-extrabold text-[#0F2E24]">
                  Detail Pengajuan RAB
                </h2>
                <p className="text-sm text-[#5F7166]">{detail.kodeRAB} • {formatTanggal(detail.tanggalPengajuan)}</p>
              </div>
              <button type="button" onClick={() => setDetail(null)}
                className="rounded-xl bg-[#E6F4EC] px-4 py-2 text-sm font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
                Tutup
              </button>
            </div>
            <div className="mt-4 rounded-xl bg-[#E6F4EC] px-4 py-3">
              <p className="text-base font-extrabold text-[#0F2E24]">{detail.judulKegiatan}</p>
              <p className="mt-1 text-sm text-[#5F7166]">
                Bidang Tujuan {detail.bidang} • Unit/Jurusan {detail.unitJurusan} •
                Kategori {detail.kategori} • Tahun Anggaran {detail.tahunAnggaran}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <BadgeStatus status={detail.status} />
                <span className="text-sm font-bold tabular-nums text-[#0F2E24]">
                  Total {formatRupiah(detail.totalBiaya)}
                </span>
              </div>
              {detail.kegiatanSumber ? (
                <p className="mt-2 text-sm font-semibold text-[#0B6B4F]">
                  Kegiatan sumber anggaran: {detail.kegiatanSumber}
                  {detail.semesterKegiatanSumber ? ` (Semester ${detail.semesterKegiatanSumber})` : ""}
                </p>
              ) : null}
            </div>
            <div className="mt-4 overflow-hidden rounded-xl border border-[#DCE8DF]">
              <table className="w-full table-fixed border-collapse text-sm">
                <colgroup>
                  <col className="w-[18%]" />
                  <col className="w-[28%]" />
                  <col className="w-[16%]" />
                  <col className="w-[19%]" />
                  <col className="w-[19%]" />
                </colgroup>
                <thead>
                  <tr className="bg-[#EAF4EE] text-left text-[#06392B]">
                    <th className="border-b border-[#CFE8D9] px-3 py-3 text-[13px] font-bold">Kelompok</th>
                    <th className="border-b border-[#CFE8D9] px-3 py-3 text-[13px] font-bold">Uraian</th>
                    <th className="border-b border-[#CFE8D9] px-3 py-3 text-[13px] font-bold">Volume</th>
                    <th className="border-b border-[#CFE8D9] px-3 py-3 text-right text-[13px] font-bold">Harga Satuan</th>
                    <th className="border-b border-[#CFE8D9] px-3 py-3 text-right text-[13px] font-bold">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="[&>tr]:border-b [&>tr]:border-[#EAF4EE] [&>tr:hover]:bg-[#F2F8F4] [&_td]:px-3 [&_td]:py-3 [&_td]:align-middle">
                  {detail.detail.length === 0 ? (
                    <tr><td colSpan={5} className="py-5 text-center text-sm text-[#5F7166]">
                      Belum ada rincian item pada pengajuan ini.
                    </td></tr>
                  ) : null}
                  {detail.detail.map((d) => (
                    <tr key={d.idDetail}>
                      <td className="break-words font-semibold text-[#0F2E24]">{d.kelompok}</td>
                      <td className="break-words">{d.uraian}</td>
                      <td className="break-words tabular-nums">{d.volume} {d.satuan}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(d.hargaSatuan)}</td>
                      <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(d.subtotal)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={4} className="text-right font-extrabold">Total Biaya</td>
                    <td className="whitespace-nowrap text-right font-extrabold tabular-nums">
                      {formatRupiah(detail.totalBiaya)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            {detail.catatanWaka ? (
              <p className="mt-4 rounded-xl bg-[#FEF3C7] px-4 py-3 text-sm text-[#92400E]">
                <strong>Catatan Waka:</strong> {detail.catatanWaka}
              </p>
            ) : null}
            {detail.status === "Ditarik Pengaju" && detail.alasanPenarikan ? (
              <p className="mt-3 rounded-xl bg-[#FFF7ED] px-4 py-3 text-sm text-[#9A3412]">
                <strong>Alasan Penarikan:</strong> {detail.alasanPenarikan}
              </p>
            ) : null}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              {detail.status === "Revisi" || detail.status === "Draft" ? (
                <Link href={`/staf/buat?id=${detail.idRAB}`}
                  className="rounded-xl bg-[#DBEAFE] px-4 py-2.5 text-sm font-bold text-[#1D4ED8] hover:bg-[#BFDBFE]">
                  {detail.status === "Revisi" ? "Perbaiki Pengajuan" : "Edit Pengajuan"}
                </Link>
              ) : null}
              <LinkCetakPengajuan idRAB={detail.idRAB} dari="staf-anggaran" />
              <button type="button" onClick={() => setDetail(null)}
                className="rounded-xl bg-[#E6F4EC] px-4 py-2.5 text-sm font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
                Tutup
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {tarik ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog" aria-modal="true" aria-labelledby="judul-tarik">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 id="judul-tarik" className="text-lg font-extrabold text-[#0F2E24]">
              Tarik Pengajuan ini?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5F7166]">
              Pengajuan <strong className="text-[#0F2E24]">{tarik.kodeRAB}</strong> —{" "}
              {tarik.judulKegiatan} ke Waka {tarik.bidang} akan ditarik dari
              daftar tunggu Waka dan berstatus <strong>Ditarik Pengaju</strong>.
              Riwayatnya tetap tercatat dan pagu tidak berubah. Bila masih
              perlu diajukan, buat pengajuan baru yang benar.
            </p>
            <label className="mt-4 block text-sm font-bold text-[#0F2E24]"
              htmlFor="alasan-penarikan">
              Alasan Penarikan <span className="text-[#B91C1C]">*</span>
            </label>
            <textarea id="alasan-penarikan" value={alasanTarik}
              onChange={(e) => setAlasanTarik(e.target.value)} rows={3}
              placeholder="Contoh: Salah pilih Waka tujuan"
              className="mt-1.5 w-full rounded-xl border border-[#DCE8DF] bg-[#EEF5F0] px-3.5 py-2.5 text-sm text-[#14201A] outline-none focus:border-[#0B6B4F]" />
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" disabled={menarik}
                onClick={() => { setTarik(null); setAlasanTarik(""); }}
                className="rounded-xl bg-[#E6F4EC] px-4 py-2.5 text-sm font-bold text-[#0B6B4F] hover:bg-[#DDF0E6] disabled:opacity-60">
                Batal
              </button>
              <button type="button" disabled={menarik || !alasanTarik.trim()}
                onClick={konfirmasiTarik}
                className="rounded-xl bg-[#EA580C] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#C2410C] disabled:opacity-60">
                {menarik ? "Menarik…" : "Ya, Tarik Pengajuan"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
