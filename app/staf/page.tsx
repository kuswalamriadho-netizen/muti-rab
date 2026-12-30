"use client";

import Link from "next/link";
import AppShell from "@/components/AppShell";
import { Ikon, WARNA_IKON } from "@/components/icons";
import { BadgeStatus, BarisKosong, JudulKartu, Kartu, KartuRingkasan, PesanError, Tabel, kelasTombolUtama } from "@/components/ui";
import { DAFTAR_BIDANG, TAHUN_ANGGARAN } from "@/lib/data";
import { labelSumberPagu } from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { labelSumberPengajuan } from "@/lib/data-pengajuan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";
import { KartuNotifikasiTerbaru } from "@/components/NotifikasiPeran";

export default function DashboardStaf() {
  const { daftar: paguAnggaran, sumber } = usePaguAnggaran();
  const { daftar: daftarSaya, sumber: sumberPengajuan, peringatan, muatUlang } = usePengajuan();
  const hitung = (status: string) => daftarSaya.filter((r) => r.status === status).length;
  const nilaiHitung = (n: number) => sumberPengajuan === "supabase" ? String(n) : "—";
  return (
    <AppShell peran="Staf/Guru" judul="Dashboard Staf/Guru" breadcrumb="Beranda / Dashboard">
      <p className="-mt-2 text-sm text-[#5F7166]">
        Tahun Anggaran {TAHUN_ANGGARAN} — Pantau status pengajuan RAB Anda.
      </p>

      <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        <KartuRingkasan label="Total Pengajuan Saya" nilai={nilaiHitung(daftarSaya.length)} href="/staf/anggaran" ikon="file" indeksWarna={1} />
        <KartuRingkasan label="Draft" nilai={nilaiHitung(hitung("Draft"))} href="/staf/anggaran?status=Draft" ikon="note" indeksWarna={3} />
        <KartuRingkasan label="Diajukan" nilai={nilaiHitung(hitung("Diajukan"))} href="/staf/anggaran?status=Diajukan" ikon="clock" indeksWarna={2} />
        <KartuRingkasan label="Terverifikasi" nilai={nilaiHitung(hitung("Terverifikasi"))} href="/staf/anggaran?status=Terverifikasi" ikon="check" indeksWarna={0} />
        <KartuRingkasan label="Revisi" nilai={nilaiHitung(hitung("Revisi"))} href="/staf/anggaran?status=Revisi" ikon="refresh" indeksWarna={5} />
        <KartuRingkasan label="Ditolak" nilai={nilaiHitung(hitung("Ditolak"))} href="/staf/anggaran?status=Ditolak" ikon="x" indeksWarna={4} />
        <KartuRingkasan label="Ditarik Pengaju" nilai={nilaiHitung(hitung("Ditarik Pengaju"))} href="/staf/anggaran?status=Ditarik%20Pengaju" ikon="back" indeksWarna={3} />
      </div>

      {sumberPengajuan === "memuat" || sumber === "memuat" ? (
        <p role="status" className="rounded-xl bg-[#E6F4EC] px-4 py-3 text-sm font-semibold text-[#0B6B4F]">Memuat data dashboard…</p>
      ) : null}
      {sumberPengajuan === "dummy" || sumber === "dummy" ? (
        <div><PesanError pesan="Sebagian data dashboard belum terbaca. Angka ditampilkan sebagai — agar tidak disalahartikan sebagai nol." />
        <button type="button" onClick={muatUlang} className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#0B6B4F] px-5 py-2 text-sm font-bold text-white">Coba Lagi</button></div>
      ) : null}
      {peringatan?.length ? <PesanError pesan={peringatan.join(" ")} /> : null}
      <Link href="/staf/buat"
        className={`${kelasTombolUtama} w-full px-6 py-4 text-base sm:w-auto sm:min-w-[420px]`}>
        <Ikon nama="plus" className="h-5 w-5" /> Tambah RAB Baru
      </Link>

      <KartuNotifikasiTerbaru peran="Staf/Guru"
        keterangan="Status pengajuan RAB Anda beserta catatan Waka. Maksimal 3 di dashboard, sisanya di halaman Notifikasi." />

      <Kartu>
        <JudulKartu judul="Bidang Tujuan Pengajuan"
          keterangan={`Pilih bidang/Waka tujuan saat membuat pengajuan RAB. Guru bebas mengajukan ke bidang mana saja, tidak terikat satu bidang. Tahun Anggaran ${TAHUN_ANGGARAN} — ${labelSumberPagu(sumber)}`}
          kanan={<span className="rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0B6B4F]">5 Bidang Tujuan</span>} />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
          {DAFTAR_BIDANG.map((bidang, i) => {
            const bisa = paguAnggaran.find((p) => p.bidang === bidang)?.statusPagu === "Disetujui";
            return (
              <Link key={bidang} href={`/staf/buat?bidang=${encodeURIComponent(bidang)}`}
                aria-label={`Buat pengajuan ke bidang ${bidang}`}
                className={`block rounded-2xl border p-4 ${bisa ? "border-2 border-[#0B6B4F] bg-[#E6F4EC]" : "border-[#DCE8DF] bg-[#F2F8F4]"}`}>
                <span className="flex h-11 w-11 items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: bisa ? "#15803D" : WARNA_IKON[(i + 1) % WARNA_IKON.length] }}>
                  <Ikon nama={bisa ? "check" : "clock"} className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-extrabold text-[#06392B]">{bidang}</p>
                <p className={`mt-2 inline-block rounded-lg px-2.5 py-1.5 text-xs font-bold ${bisa ? "bg-[#15803D] text-white" : "bg-[#FEF3C7] text-[#92400E]"}`}>
                  {bisa ? "Bisa Diajukan" : "Belum Disetujui Kepala Sekolah"}
                </p>
              </Link>
            );
          })}
        </div>
        <p className="mt-4 text-[13px] text-[#5F7166]">
          Bidang berstatus Belum Disetujui Kepala Sekolah belum bisa menerima pengajuan RAB. Draft tetap bisa disimpan.
        </p>
      </Kartu>

      <Kartu>
        <JudulKartu judul="Pengajuan Saya"
          keterangan={`Daftar rancangan anggaran biaya yang Anda susun beserta status verifikasinya — ${labelSumberPengajuan(sumberPengajuan)}`} />
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Bidang Tujuan", "Tanggal", "Total Biaya", "Status", "Aksi"]}>
          {daftarSaya.length === 0 ? (
            <BarisKosong kolom={7} pesan={sumberPengajuan === "memuat" ? "Memuat pengajuan…" : "Belum ada pengajuan. Klik Tambah RAB Baru untuk membuat pengajuan pertama."} />
          ) : null}
          {daftarSaya.slice(0, 5).map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.bidang}</td>
              <td className="whitespace-nowrap">{formatTanggalSingkat(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
              <td><BadgeStatus status={r.status} /></td>
              <td><Link href={r.status === "Draft" || r.status === "Revisi" ? `/staf/buat?id=${r.idRAB}` : `/staf/anggaran?id=${r.idRAB}`}
                aria-label={`${r.status === "Draft" || r.status === "Revisi" ? "Edit" : "Lihat"} ${r.kodeRAB}`}
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#E6F4EC] px-3 py-2 text-xs font-bold text-[#0B6B4F]">
                {r.status === "Draft" || r.status === "Revisi" ? "Edit" : "Lihat"}</Link></td>
            </tr>
          ))}
        </Tabel>
      </Kartu>
    </AppShell>
  );
}
