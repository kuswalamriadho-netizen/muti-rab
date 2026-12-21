"use client";

// Notifikasi Bendahara yang tidak menumpuk: dashboard hanya
// menampilkan 3 notifikasi terbaru yang belum dibaca, daftar
// lengkapnya di halaman Notifikasi (filter bidang/status), dan
// tiap notifikasi bisa dibuka rinciannya (detail pagu bidang:
// semester, kegiatan, rincian kebutuhan, perubahan terkait).
// Bendahara hanya memonitoring, tanpa tombol aksi persetujuan.

import Link from "next/link";
import { useEffect, useState } from "react";
import { JudulKartu, Kartu, kelasTombolKedua, kelasTombolUtama } from "./ui";
import {
  ambilKegiatanAlokasi, ambilPaguAnggaran, ambilPembukuanKegiatan,
  paguBidangDari,
} from "@/lib/data-pagu";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";
import type {
  KegiatanAlokasiPagu, NotifikasiBendahara, PaguAnggaran,
  PembukuanKegiatan,
} from "@/lib/types";

interface DetailPagu {
  pagu: PaguAnggaran | null;
  kegiatan: KegiatanAlokasiPagu[];
  perubahan: (PembukuanKegiatan & { namaKegiatan: string })[];
}

async function muatDetailPagu(
  notifikasi: NotifikasiBendahara,
): Promise<DetailPagu> {
  if (!notifikasi.bidang) return { pagu: null, kegiatan: [], perubahan: [] };
  const { daftar, sumber } = await ambilPaguAnggaran();
  const pagu = paguBidangDari(daftar, notifikasi.bidang, sumber);
  const kegiatan = pagu.idPagu ? await ambilKegiatanAlokasi(pagu.idPagu) : [];
  const pembukuan = await ambilPembukuanKegiatan(notifikasi.bidang, kegiatan);
  const perubahan = kegiatan.flatMap((k) =>
    (k.idKegiatan ? pembukuan.get(k.idKegiatan) ?? [] : [])
      .map((p) => ({ ...p, namaKegiatan: k.namaKegiatan })))
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  return { pagu, kegiatan, perubahan };
}

/** Panel Detail Rincian Pagu yang terbuka dari Lihat Rincian. */
export function PanelDetailRincianPagu({
  notifikasi, onTutup,
}: {
  notifikasi: NotifikasiBendahara;
  onTutup: () => void;
}) {
  const [detail, setDetail] = useState<DetailPagu | null>(null);
  useEffect(() => {
    let aktif = true;
    muatDetailPagu(notifikasi).then((d) => { if (aktif) setDetail(d); });
    return () => { aktif = false; };
  }, [notifikasi]);

  const semester = detail
    ? [...new Set(detail.kegiatan.map((k) => k.semester))]
    : [];
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-8"
      role="dialog" aria-modal="true" aria-label="Detail Rincian Pagu">
      <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-[#0F2E24]">
              Detail Rincian Pagu
            </h2>
            <p className="mt-0.5 text-sm text-[#5F7166]">
              {notifikasi.judul} • {formatTanggalSingkat(notifikasi.tanggal)}
            </p>
          </div>
          <button type="button" onClick={onTutup}
            className="rounded-lg bg-[#EEF5F0] px-3 py-1.5 text-sm font-bold text-[#0B6B4F]">
            Tutup
          </button>
        </div>

        <div className="mt-4 rounded-2xl border border-[#BFE3D2] bg-[#E6F4EC] px-5 py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-base font-extrabold text-[#0B6B4F]">
              Bidang {notifikasi.bidang ?? "-"}
            </p>
            <p className="text-sm font-bold text-[#0B6B4F]">
              {semester.length > 0
                ? `Semester ${semester.join(" & ")} ${detail?.pagu?.tahunAnggaran ?? ""}`
                : `Tahun Anggaran ${detail?.pagu?.tahunAnggaran ?? ""}`}
            </p>
          </div>
          <p className="mt-1 text-sm text-[#5F7166]">{notifikasi.pesan}</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-sm text-[#5F7166]">Total Pagu</span>
            <span className="text-lg font-extrabold tabular-nums text-[#0F2E24]">
              {detail?.pagu ? formatRupiah(detail.pagu.jumlahPagu) : "…"}
            </span>
          </div>
        </div>

        {detail === null ? (
          <p className="mt-5 text-sm text-[#5F7166]">Memuat rincian pagu…</p>
        ) : detail.kegiatan.length === 0 ? (
          <p className="mt-5 text-sm text-[#5F7166]">
            Rincian kegiatan bidang ini belum terbaca dari database.
          </p>
        ) : detail.kegiatan.map((k, i) => (
          <div key={k.idKegiatan ?? i} className="mt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#DCE8DF] pb-1.5">
              <h3 className="font-extrabold text-[#0F2E24]">
                Kegiatan {i + 1} — {k.namaKegiatan}
                <span className="ml-2 text-[13px] font-semibold text-[#5F7166]">
                  Semester {k.semester}
                </span>
              </h3>
              <span className="font-extrabold tabular-nums text-[#0B6B4F]">
                {formatRupiah(k.anggaranKegiatan)}
              </span>
            </div>
            {k.rincian.length === 0 ? (
              <p className="mt-2 text-sm text-[#5F7166]">
                Belum ada rincian kebutuhan.
              </p>
            ) : k.rincian.map((r, j) => (
              <div key={r.idDetailAlokasi ?? j}
                className="flex items-baseline justify-between gap-3 border-b border-[#EEF5F0] py-1.5 text-sm">
                <span className="text-[#5F7166]">{r.kebutuhan}</span>
                <span className="tabular-nums text-[#14201A]">
                  {formatRupiah(r.jumlahAnggaran)}
                </span>
              </div>
            ))}
            <p className="mt-1.5 text-[13px] text-[#5F7166]">
              Terpakai {formatRupiah(k.totalTerpakaiKegiatan)} • Sisa{" "}
              {formatRupiah(k.sisaAnggaranKegiatan)}
            </p>
          </div>
        ))}

        {detail && detail.perubahan.length > 0 ? (
          <div className="mt-5 rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] px-5 py-4">
            <p className="text-sm font-extrabold text-[#92400E]">
              Perubahan terkait
            </p>
            {detail.perubahan.slice(0, 6).map((p) => (
              <p key={`${p.idPembukuan}-${p.namaKegiatan}`}
                className="mt-1.5 text-sm text-[#5F7166]">
                {formatTanggalSingkat(p.tanggal)} • {p.namaKegiatan}:{" "}
                {p.keterangan}{" "}
                <span className="font-bold tabular-nums text-[#14201A]">
                  {p.jumlah < 0 ? "−" : "+"}
                  {formatRupiah(Math.abs(p.jumlah))}
                </span>
                {p.alasan ? <> — Alasan: {p.alasan}</> : null}
              </p>
            ))}
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onTutup} className={kelasTombolKedua}>
            Tutup
          </button>
          <Link href="/bendahara/pagu" className={kelasTombolUtama}>
            Buka Rincian Terpakai
          </Link>
        </div>
      </div>
    </div>
  );
}

/** Satu baris notifikasi ringkas dengan tombol Lihat Rincian. */
export function BarisNotifikasi({
  notifikasi, onLihatRincian, onTandaiDibaca,
}: {
  notifikasi: NotifikasiBendahara;
  onLihatRincian: (n: NotifikasiBendahara) => void;
  onTandaiDibaca?: (id: number) => void;
}) {
  const belum = !notifikasi.dibacaPada;
  return (
    <div className={`rounded-2xl border px-5 py-4 ${belum
      ? "border-[#F59E0B] bg-[#FFFBEB]" : "border-[#DCE8DF] bg-white"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-extrabold text-[#0F2E24]">
          {belum ? (
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#F59E0B]" />
          ) : null}
          {notifikasi.judul}
          {notifikasi.bidang ? (
            <span className="rounded-full bg-[#E6F4EC] px-2 py-0.5 text-[11px] font-bold text-[#0B6B4F]">
              {notifikasi.bidang}
            </span>
          ) : null}
        </p>
        <span className={`text-[13px] font-bold ${belum
          ? "text-[#B45309]" : "text-[#5F7166]"}`}>
          {belum ? "Belum Dibaca" : "Sudah Dibaca"} •{" "}
          {formatTanggalSingkat(notifikasi.tanggal)}
        </span>
      </div>
      <p className="mt-1 text-sm text-[#5F7166]">{notifikasi.pesan}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button type="button" onClick={() => onLihatRincian(notifikasi)}
          className="rounded-lg bg-[#0B6B4F] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#084C39]">
          Lihat Rincian
        </button>
        {belum && onTandaiDibaca ? (
          <button type="button"
            onClick={() => onTandaiDibaca(notifikasi.idNotifikasi)}
            className="rounded-lg bg-[#E6F4EC] px-3 py-1.5 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
            Tandai Dibaca
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Kartu Notifikasi Terbaru dashboard Bendahara: maksimal 3
 * notifikasi belum dibaca, sisanya di halaman Notifikasi.
 */
export function KartuNotifikasiTerbaru({
  notifikasi, onTandaiDibaca,
}: {
  notifikasi: NotifikasiBendahara[];
  onTandaiDibaca: (id: number) => void;
}) {
  const [detail, setDetail] = useState<NotifikasiBendahara | null>(null);
  const belumDibaca = notifikasi.filter((n) => !n.dibacaPada);
  return (
    <Kartu>
      <JudulKartu judul="Notifikasi Terbaru"
        keterangan="Pagu baru semester, pengalihan, dan tambahan pagu yang disetujui. Maksimal 3 di dashboard, sisanya di halaman Notifikasi."
        kanan={belumDibaca.length > 0 ? (
          <span className="rounded-full bg-[#FEE2E2] px-3 py-1 text-xs font-extrabold text-[#B91C1C]">
            {belumDibaca.length} belum dibaca
          </span>
        ) : undefined} />
      {belumDibaca.length === 0 ? (
        <p className="text-sm text-[#5F7166]">
          Tidak ada notifikasi baru. Notifikasi yang sudah dibaca masuk
          arsip di halaman Notifikasi.
        </p>
      ) : (
        <div className="space-y-3">
          {belumDibaca.slice(0, 3).map((n) => (
            <BarisNotifikasi key={n.idNotifikasi} notifikasi={n}
              onLihatRincian={setDetail} onTandaiDibaca={onTandaiDibaca} />
          ))}
        </div>
      )}
      <Link href="/bendahara/notifikasi"
        className={`${kelasTombolUtama} mt-4 w-full justify-center`}>
        Lihat Semua Notifikasi
      </Link>
      {detail ? (
        <PanelDetailRincianPagu notifikasi={detail}
          onTutup={() => setDetail(null)} />
      ) : null}
    </Kartu>
  );
}
