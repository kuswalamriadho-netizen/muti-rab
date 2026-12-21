"use client";

// Halaman Notifikasi Bendahara: semua notifikasi pagu baru
// semester, pengalihan antar kegiatan, dan tambahan pagu yang
// disetujui Kepala Sekolah, terfilter per bidang dan status
// dibaca. Yang sudah dibaca masuk arsip dan tidak memenuhi
// dashboard. Bendahara hanya memonitoring, tanpa tombol aksi.

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import {
  BarisNotifikasi, PanelDetailRincianPagu,
} from "@/components/NotifikasiBendahara";
import { JudulKartu, Kartu, PilihFilter, kelasTombolKedua } from "@/components/ui";
import { DAFTAR_BIDANG } from "@/lib/data";
import {
  ambilNotifikasiBendahara, tandaiNotifikasiDibaca,
} from "@/lib/data-pagu";
import type { NotifikasiBendahara } from "@/lib/types";

export default function NotifikasiBendaharaPage() {
  const [notifikasi, setNotifikasi] = useState<NotifikasiBendahara[]>([]);
  const [filterBidang, setFilterBidang] = useState("Semua Bidang");
  const [filterStatus, setFilterStatus] = useState("Belum Dibaca");
  const [detail, setDetail] = useState<NotifikasiBendahara | null>(null);

  useEffect(() => { ambilNotifikasiBendahara().then(setNotifikasi); }, []);

  const belumDibaca = notifikasi.filter((n) => !n.dibacaPada).length;
  const hasil = notifikasi.filter((n) =>
    (filterBidang === "Semua Bidang" || n.bidang === filterBidang)
    && (filterStatus === "Semua Status"
      || (filterStatus === "Belum Dibaca" ? !n.dibacaPada : !!n.dibacaPada)));

  const tandaiDibaca = async (id: number) => {
    await tandaiNotifikasiDibaca(id);
    setNotifikasi((lama) => lama.map((n) => n.idNotifikasi === id
      ? { ...n, dibacaPada: new Date().toISOString() } : n));
  };
  const tandaiSemuaDibaca = async () => {
    await tandaiNotifikasiDibaca();
    setNotifikasi((lama) => lama.map((n) => ({
      ...n, dibacaPada: n.dibacaPada ?? new Date().toISOString(),
    })));
  };

  return (
    <AppShell peran="Bendahara" judul="Notifikasi"
      breadcrumb="Beranda / Notifikasi • Monitoring semua bidang">
      <Kartu>
        <JudulKartu judul="Notifikasi Bendahara"
          keterangan={`Pagu baru semester, pengalihan antar kegiatan, dan tambahan pagu yang disetujui Kepala Sekolah. ${belumDibaca} notifikasi belum dibaca; yang sudah dibaca masuk arsip.`}
          kanan={belumDibaca > 0 ? (
            <button type="button" onClick={() => void tandaiSemuaDibaca()}
              className={kelasTombolKedua}>
              Tandai Semua Dibaca
            </button>
          ) : undefined} />
        <div className="flex flex-wrap items-end gap-4">
          <PilihFilter label="Bidang" nilai={filterBidang}
            onChange={setFilterBidang} opsi={["Semua Bidang", ...DAFTAR_BIDANG]} />
          <PilihFilter label="Status" nilai={filterStatus}
            onChange={setFilterStatus}
            opsi={["Belum Dibaca", "Sudah Dibaca", "Semua Status"]} />
        </div>
      </Kartu>

      {hasil.length === 0 ? (
        <Kartu>
          <p className="py-4 text-center text-sm text-[#5F7166]">
            {filterStatus === "Belum Dibaca"
              ? "Tidak ada notifikasi yang belum dibaca untuk filter ini."
              : "Belum ada notifikasi untuk filter ini."}
          </p>
        </Kartu>
      ) : (
        <div className="space-y-3">
          {hasil.map((n) => (
            <BarisNotifikasi key={n.idNotifikasi} notifikasi={n}
              onLihatRincian={setDetail} onTandaiDibaca={tandaiDibaca} />
          ))}
        </div>
      )}

      {detail ? (
        <PanelDetailRincianPagu notifikasi={detail}
          onTutup={() => setDetail(null)} />
      ) : null}
    </AppShell>
  );
}
