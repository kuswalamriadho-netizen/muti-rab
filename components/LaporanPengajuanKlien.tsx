"use client";

// Laporan per pengajuan RAB: satu pengajuan satu dokumen resmi A4,
// mengikuti template RAB sekolah: kop resmi, keterangan polos tanpa
// kotak, tabel hitam putih berkelompok, status tebal huruf besar,
// empat tanda tangan. Data dibaca dari database Supabase berdasarkan
// id pengajuan; bila database belum terbaca, data contoh dipakai
// sebagai cadangan dan diberi label di luar lembar cetak. Kepala
// Sekolah ikut mencetak laporan sejak revisi peran; tombol cetak
// ditentukan role sesi login, bukan asal halamannya. (Baris lama:
// tombol cetak disembunyikan bila asalnya
// dari sana.

import { Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { periksaSesiLogin, type ProfilLogin } from "@/lib/auth";
import { ToolbarLaporanPengajuan } from "./CetakPengajuan";
import KopSekolah from "./KopSekolah";
import {
  BENDAHARA, KEPALA_SEKOLAH, pengajuanRAB, penggunaByNama, wakaBidang,
} from "@/lib/data";
import {
  ambilPejabat, ambilSatuPengajuan, labelSumberPengajuan,
  type DaftarPejabat, type SumberDataPengajuan,
} from "@/lib/data-pengajuan";
import { formatRupiah, formatTanggalAjuan } from "@/lib/format";
import type { Bidang, DetailRAB, PengajuanRAB } from "@/lib/types";

const TUJUAN_KEMBALI: Record<string, string> = {
  "bendahara-laporan": "/bendahara/laporan",
  "waka-anggaran": "/waka/anggaran",
  "waka-laporan": "/waka/laporan",
  "staf-anggaran": "/staf/anggaran",
  "staf-laporan": "/staf/laporan",
  "kepala-sekolah-anggaran": "/kepala-sekolah/anggaran",
  "kepala-sekolah-laporan": "/kepala-sekolah/laporan",
};

function kelompokkan(detail: DetailRAB[]) {
  const kelompok: { nama: string; item: DetailRAB[]; subtotal: number }[] = [];
  for (const d of detail) {
    const ada = kelompok.find((k) => k.nama === d.kelompok);
    if (ada) {
      ada.item.push(d);
      ada.subtotal += d.subtotal;
    } else {
      kelompok.push({ nama: d.kelompok, item: [d], subtotal: d.subtotal });
    }
  }
  return kelompok;
}

export default function LaporanPengajuanKlien({ id, dari }: { id: number; dari: string }) {
  const router = useRouter();
  // Route guard: laporan per pengajuan hanya untuk sesi login yang
  // valid dan aktif; tanpa sesi diarahkan ke halaman login.
  const [profil, setProfil] = useState<ProfilLogin | null>(null);
  const [memeriksaSesi, setMemeriksaSesi] = useState(true);
  useEffect(() => {
    let aktif = true;
    periksaSesiLogin().then((hasil) => {
      if (!aktif) return;
      if (hasil) {
        setProfil(hasil);
        setMemeriksaSesi(false);
      } else {
        router.replace("/");
      }
    });
    return () => { aktif = false; };
  }, [router]);
  const [rab, setRab] = useState<PengajuanRAB | null>(null);
  const [sumber, setSumber] = useState<SumberDataPengajuan>("memuat");
  const [pejabat, setPejabat] = useState<DaftarPejabat | null>(null);

  useEffect(() => {
    let aktif = true;
    ambilSatuPengajuan(id).then((dariDb) => {
      if (!aktif) return;
      if (dariDb) {
        setRab(dariDb);
        setSumber("supabase");
      } else {
        setRab(pengajuanRAB.find((r) => r.idRAB === id) ?? null);
        setSumber("dummy");
      }
    });
    ambilPejabat().then((p) => { if (aktif) setPejabat(p); });
    return () => { aktif = false; };
  }, [id]);

  // Boleh cetak ditentukan role sesi login, bukan parameter URL.
  // Sejak revisi peran 21 Desember 2026 Kepala Sekolah ikut mencetak
  // laporan, sama seperti Bendahara, Waka, dan Staf/Guru pengaju.
  const bolehCetak = profil !== null;
  const hrefKembali = TUJUAN_KEMBALI[dari] ?? "/bendahara/laporan";

  if (memeriksaSesi) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#E8F0EA] px-4 py-8">
        <p className="text-sm font-semibold text-[#5F7166]">Memeriksa sesi login…</p>
      </main>
    );
  }

  if (!rab) {
    return (
      <main className="min-h-screen bg-[#E8F0EA] px-4 py-8">
        <ToolbarLaporanPengajuan hrefKembali={hrefKembali} bolehCetak={false} />
        <p className="mx-auto w-full max-w-[210mm] rounded-2xl bg-white p-8 text-center text-sm text-[#5F7166]">
          {sumber === "memuat"
            ? "Memuat laporan pengajuan dari database…"
            : "Pengajuan tidak ditemukan. Pastikan Anda login dengan akun yang berhak melihat pengajuan ini."}
        </p>
      </main>
    );
  }

  const waka = wakaBidang(rab.bidang);
  const pengaju = penggunaByNama(rab.pengaju);
  const kelompok = kelompokkan(rab.detail);

  const metaKiri: [string, string][] = [
    ["Nama Kegiatan", rab.judulKegiatan],
    ["Unit / Jurusan", rab.unitJurusan],
    ["Kategori", rab.kategori],
    ...(rab.kegiatanSumber
      ? [["Sumber Anggaran", `${rab.kegiatanSumber} (Semester ${rab.semesterKegiatanSumber ?? "-"})`] as [string, string]]
      : []),
  ];
  const metaKanan: [string, string][] = [
    ["Pengaju", rab.pengaju],
    ["Tanggal Ajuan", formatTanggalAjuan(rab.tanggalPengajuan)],
    ["Status", rab.status.toUpperCase()],
  ];

  const tandaTangan = [
    { peran: "Menyetujui,", jabatan: "Kepala Sekolah", nama: pejabat?.kepalaSekolah?.nama ?? KEPALA_SEKOLAH.nama, nbm: pejabat?.kepalaSekolah?.nbm ?? KEPALA_SEKOLAH.nbm },
    { peran: "Mengetahui,", jabatan: `WAKA ${rab.bidang}`, nama: pejabat?.wakaBidang[rab.bidang as Bidang]?.nama ?? waka?.nama ?? `Waka ${rab.bidang}`, nbm: pejabat?.wakaBidang[rab.bidang as Bidang]?.nbm ?? waka?.nbm ?? "-" },
    { peran: "Mencairkan,", jabatan: "Bendahara", nama: pejabat?.bendahara?.nama ?? BENDAHARA.nama, nbm: pejabat?.bendahara?.nbm ?? BENDAHARA.nbm },
    { peran: "Mengajukan,", jabatan: "Pengaju", nama: rab.pengaju, nbm: rab.nbmPengaju ?? pengaju?.nbm ?? "-" },
  ];

  const sel = "border border-black px-3 py-2.5";
  const selKepala = "border border-black px-3 py-2.5 font-bold uppercase tracking-wide";

  return (
    <main className="min-h-screen bg-[#E8F0EA] px-4 py-8 print:min-h-0 print:bg-white print:p-0">
      <ToolbarLaporanPengajuan hrefKembali={hrefKembali} bolehCetak={bolehCetak}
        idRAB={rab.idRAB} dariDatabase={sumber === "supabase"} />
      <p className="no-print mx-auto mb-4 w-full max-w-[210mm] text-[13px] text-[#5F7166]">
        {labelSumberPengajuan(sumber)}
      </p>

      <article className="lembar-laporan mx-auto w-full max-w-[210mm] bg-white p-[16mm] text-black shadow-[0_12px_32px_rgba(6,57,43,0.12)] print:max-w-none print:p-0 print:shadow-none">
        <KopSekolah />

        <div className="mt-7 text-center">
          <h2 className="text-[19px] font-extrabold uppercase tracking-wide">
            Rencana Anggaran Biaya (RAB)
          </h2>
          <p className="mt-1.5 text-[13.5px] font-bold text-[#333]">No. RAB: {rab.kodeRAB}</p>
        </div>

        {/* Keterangan polos dua kolom, tanpa kotak */}
        <div className="mt-6 grid gap-x-12 gap-y-2 text-[13.5px] sm:grid-cols-[1.25fr_1fr]">
          <dl className="space-y-2">
            {metaKiri.map(([label, nilai]) => (
              <div key={label} className="flex gap-2">
                <dt className="w-32 shrink-0 font-bold">{label}</dt>
                <dd>: {nilai}</dd>
              </div>
            ))}
          </dl>
          <dl className="space-y-2">
            {metaKanan.map(([label, nilai]) => (
              <div key={label} className="flex gap-2">
                <dt className="w-32 shrink-0 font-bold">{label}</dt>
                <dd>
                  :{" "}
                  {label === "Status" ? (
                    <span className="font-extrabold uppercase tracking-wide">{nilai}</span>
                  ) : (
                    nilai
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {rab.verifikasiTerakhir ? (
          <p className="mt-4 text-[13.5px]">
            <span className="font-bold">Catatan Verifikasi Waka {rab.bidang}</span>
            : {rab.verifikasiTerakhir.catatan}
          </p>
        ) : null}

        <table className="tabel-data mt-6 w-full border-collapse text-[12.5px] text-black">
          <thead>
            <tr className="bg-white text-left">
              <th className={`${selKepala} text-center`}>No</th>
              <th className={selKepala}>Uraian Kegiatan / Item</th>
              <th className={`${selKepala} text-center`}>Vol</th>
              <th className={selKepala}>Satuan</th>
              <th className={`${selKepala} text-right`}>Harga Satuan</th>
              <th className={`${selKepala} text-right`}>Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {kelompok.map((k, gi) => (
              <Fragment key={k.nama}>
                <tr key={`kelompok-${k.nama}`} className="bg-white font-extrabold">
                  <td colSpan={6} className={`${sel} uppercase`}>
                    {gi + 1}. {k.nama}
                  </td>
                </tr>
                {k.item.map((d) => (
                  <tr key={d.idDetail} className="bg-white">
                    <td className={`${sel} text-center`}>•</td>
                    <td className={sel}>{d.uraian}</td>
                    <td className={`${sel} text-center tabular-nums`}>
                      {d.volume.toLocaleString("id-ID")}
                    </td>
                    <td className={`${sel} uppercase`}>{d.satuan}</td>
                    <td className={`${sel} text-right tabular-nums`}>{formatRupiah(d.hargaSatuan)}</td>
                    <td className={`${sel} text-right font-bold tabular-nums`}>
                      {formatRupiah(d.subtotal)}
                    </td>
                  </tr>
                ))}
                <tr key={`subtotal-${k.nama}`} className="bg-white font-extrabold">
                  <td colSpan={5} className={`${sel} text-right`}>
                    Subtotal {gi + 1}. {k.nama.toUpperCase()}
                  </td>
                  <td className={`${sel} text-right tabular-nums`}>{formatRupiah(k.subtotal)}</td>
                </tr>
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-white font-extrabold uppercase">
              <td colSpan={5} className={`${sel} text-right`}>
                Total Anggaran Biaya
              </td>
              <td className={`${sel} text-right tabular-nums`}>{formatRupiah(rab.totalBiaya)}</td>
            </tr>
          </tfoot>
        </table>

        <div className="mt-10 grid grid-cols-2 gap-x-8 gap-y-10 text-center text-[12.5px] sm:grid-cols-4">
          {tandaTangan.map((t) => (
            <div key={t.jabatan}>
              <p>{t.peran}</p>
              <p>{t.jabatan}</p>
              <div className="h-[72px]" />
              <p className="font-bold underline">{t.nama}</p>
              <p className="mt-0.5">NBM. {t.nbm}</p>
            </div>
          ))}
        </div>
      </article>
    </main>
  );
}
