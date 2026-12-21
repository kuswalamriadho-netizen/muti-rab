"use client";

// Tombol cetak laporan per pengajuan RAB dan tombol cetak dokumennya.
// Semua peran yang berhak atas pengajuan itu menerima tombol ini,
// termasuk Kepala Sekolah yang memverifikasi pagu dan mencetak laporan.

import Link from "next/link";
import { useState } from "react";
import { Ikon } from "./icons";
import { kelasTombolKedua, kelasTombolUtama } from "./ui";
import { TAHUN_ANGGARAN } from "@/lib/data";
import { catatCetakLaporan } from "@/lib/data-laporan";

export function LinkCetakPengajuan({ idRAB, dari }: { idRAB: number; dari: string }) {
  return (
    <Link
      href={`/laporan-pengajuan/${idRAB}?dari=${dari}`}
      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B6B4F] px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#084C39]"
    >
      <Ikon nama="printer" className="h-3.5 w-3.5" /> Cetak
    </Link>
  );
}

export function ToolbarLaporanPengajuan({
  hrefKembali, bolehCetak, idRAB, dariDatabase = false,
}: {
  hrefKembali: string; bolehCetak: boolean;
  idRAB?: number; dariDatabase?: boolean;
}) {
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);
  const cetak = async () => {
    if (sibuk) return;
    if (!dariDatabase || !idRAB) {
      setPesan("Data database belum terbaca; cetak dinonaktifkan.");
      return;
    }
    setSibuk(true); setPesan(null);
    const tercatat = await catatCetakLaporan({
      idRAB, jenisLaporan: "Rencana Anggaran Biaya (RAB) per Pengajuan",
      periode: `Tahun Anggaran ${TAHUN_ANGGARAN}`,
    });
    setSibuk(false);
    if (!tercatat) {
      setPesan("Riwayat cetak gagal dicatat, cetak dibatalkan. Periksa SQL 20 lalu coba lagi.");
      return;
    }
    window.print();
  };
  return (
    <div className="no-print mx-auto mb-5 flex w-full max-w-[210mm] flex-wrap items-center justify-between gap-3">
      <Link href={hrefKembali} className={kelasTombolKedua}>
        ← Kembali
      </Link>
      {bolehCetak ? (
        <button type="button" onClick={() => void cetak()} disabled={sibuk || !dariDatabase} className={kelasTombolUtama}>
          <Ikon nama="printer" className="h-[18px] w-[18px]" /> Cetak Laporan
        </button>
      ) : (
        <span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">
          Hanya Melihat
        </span>
      )}
      {pesan ? <p role="alert" className="w-full rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{pesan}</p> : null}
    </div>
  );
}
