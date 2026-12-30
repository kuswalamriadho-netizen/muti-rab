"use client";

// Laporan per pengajuan RAB: satu pengajuan satu dokumen resmi A4,
// mengikuti template RAB sekolah: kop resmi, keterangan polos tanpa
// kotak, tabel hitam putih berkelompok, status tebal huruf besar,
// empat tanda tangan. Data dibaca dari database Supabase berdasarkan
// id pengajuan. Kepala Sekolah ikut mencetak laporan sejak revisi
// peran; tombol cetak ditentukan role sesi login, bukan asal
// halamannya.
//
// Cetak terkunci selama pengajuan/pejabat dimuat dan selama data
// wajib dokumen belum lengkap: nama pengaju, nama pejabat
// penanda tangan (Kepala Sekolah, Waka bidang tujuan, Bendahara),
// kegiatan sumber anggaran untuk RAB Terverifikasi, serta rincian
// item yang totalnya cocok. NBM yang belum diisi tidak mengunci
// cetak: tanda tangan tetap dicetak dengan NBM "-" dan diberi
// catatan di luar lembar cetak. Draft hanya boleh dibuka/dicetak
// pengajunya sendiri (Staf/Guru); peran monitoring tidak melihat
// Draft. Cakupan baris per peran tetap dijaga RLS database:
// Staf/Guru hanya miliknya, Waka hanya bidangnya, Admin/Bendahara/
// Kepala Sekolah sesuai kebijakan database.

import { Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { periksaSesiLogin, type ProfilLogin } from "@/lib/auth";
import { ToolbarLaporanPengajuan } from "./CetakPengajuan";
import KopSekolah from "./KopSekolah";
import {
  ambilPejabat, ambilSatuPengajuan, labelSumberPengajuan,
  type DaftarPejabat, type SumberDataPengajuan,
} from "@/lib/data-pengajuan";
import { formatRupiah, formatTanggalAjuan } from "@/lib/format";
import { sidikIsiLaporan } from "@/lib/data-laporan";
import type { Bidang, DetailRAB, PengajuanRAB } from "@/lib/types";

const TUJUAN_KEMBALI: Record<string, string> = {
  "admin-laporan": "/admin",
  "bendahara-laporan": "/bendahara/laporan",
  "waka-anggaran": "/waka/anggaran",
  "waka-laporan": "/waka/laporan",
  "staf-anggaran": "/staf/anggaran",
  "staf-laporan": "/staf/laporan",
  "kepala-sekolah-anggaran": "/kepala-sekolah/anggaran",
  "kepala-sekolah-laporan": "/kepala-sekolah/laporan",
};

const TUJUAN_PERAN: Record<ProfilLogin["role"], string> = {
  admin: "/admin",
  bendahara: "/bendahara/laporan",
  waka: "/waka/laporan",
  staf_guru: "/staf/laporan",
  kepala_sekolah: "/kepala-sekolah/laporan",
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

/** Nilai dianggap lengkap hanya bila terisi sungguhan, bukan "-". */
function terisi(nilai: string | null | undefined): boolean {
  const bersih = nilai?.trim();
  return Boolean(bersih && bersih !== "-");
}

type StatusPejabat = "memuat" | "siap" | "gagal";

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
    }).catch(() => {
      if (aktif) router.replace("/");
    });
    return () => { aktif = false; };
  }, [router]);
  const [rab, setRab] = useState<PengajuanRAB | null>(null);
  const [sumber, setSumber] = useState<SumberDataPengajuan>("memuat");
  const [pejabat, setPejabat] = useState<DaftarPejabat | null>(null);
  const [statusPejabat, setStatusPejabat] = useState<StatusPejabat>("memuat");

  useEffect(() => {
    let aktif = true;
    setRab(null);
    setSumber("memuat");
    setPejabat(null);
    setStatusPejabat("memuat");
    if (!Number.isInteger(id) || id <= 0) {
      setSumber("dummy");
    } else {
      ambilSatuPengajuan(id).then((dariDb) => {
        if (!aktif) return;
        if (dariDb) {
          setRab(dariDb);
          setSumber("supabase");
        } else {
          setRab(null);
          setSumber("dummy");
        }
      }).catch(() => {
        if (!aktif) return;
        setRab(null);
        setSumber("dummy");
      });
    }
    ambilPejabat().then((p) => {
      if (!aktif) return;
      setPejabat(p);
      setStatusPejabat(p ? "siap" : "gagal");
    }).catch(() => {
      if (!aktif) return;
      setPejabat(null);
      setStatusPejabat("gagal");
    });
    return () => { aktif = false; };
  }, [id]);

  // Tujuan kembali mengikuti asal halaman yang dikenal; asal tak
  // dikenal kembali ke halaman laporan peran yang login, bukan
  // membabi buta ke Bendahara.
  const hrefKembali = TUJUAN_KEMBALI[dari]
    ?? (profil ? TUJUAN_PERAN[profil.role] : "/");

  if (memeriksaSesi) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#E8F0EA] px-4 py-8">
        <p role="status" className="text-sm font-semibold text-[#5F7166]">Memeriksa sesi login…</p>
      </main>
    );
  }

  if (!rab) {
    const memuat = sumber === "memuat";
    return (
      <main className="min-h-screen bg-[#E8F0EA] px-4 py-8">
        <ToolbarLaporanPengajuan hrefKembali={hrefKembali} bolehCetak={false}
          alasanNonaktif={memuat
            ? "Memuat pengajuan dari database; cetak terkunci sampai data terbaca."
            : undefined} />
        <p role={memuat ? "status" : "alert"}
          className="mx-auto w-full max-w-[210mm] rounded-2xl bg-white p-8 text-center text-sm text-[#5F7166]">
          {memuat
            ? "Memuat laporan pengajuan dari database…"
            : "Pengajuan tidak ditemukan atau belum bisa dibaca dari database. " +
              "Pastikan Anda login dengan akun yang berhak melihat pengajuan ini, lalu muat ulang halaman."}
        </p>
      </main>
    );
  }

  // Draft adalah draf pribadi pengaju: peran monitoring (Admin,
  // Bendahara, Waka, Kepala Sekolah) tidak membuka/mencetaknya,
  // sama seperti Monitoring RAB yang mengecualikan Draft.
  if (rab.status === "Draft" && profil?.role !== "staf_guru") {
    return (
      <main className="min-h-screen bg-[#E8F0EA] px-4 py-8">
        <ToolbarLaporanPengajuan hrefKembali={hrefKembali} bolehCetak={false} />
        <p role="alert"
          className="mx-auto w-full max-w-[210mm] rounded-2xl bg-white p-8 text-center text-sm text-[#5F7166]">
          Pengajuan ini masih berstatus Draft dan hanya dapat
          dibuka oleh pengajunya sendiri. Pengajuan baru tampil di
          Monitoring RAB sesudah diajukan ke Waka.
        </p>
      </main>
    );
  }

  const totalRincian = rab.detail.reduce((t, d) => t + d.subtotal, 0);
  const totalCocok = totalRincian === rab.totalBiaya;
  const kelompok = kelompokkan(rab.detail);

  // Kelengkapan wajib dokumen resmi. Peringatan parsial ditampilkan
  // di luar lembar cetak dan mengunci tombol cetak sampai lengkap.
  const pejabatWaka = pejabat?.wakaBidang[rab.bidang as Bidang];
  const peringatan: string[] = [];
  // Catatan NBM kosong tidak mengunci cetak; dokumen tetap bisa
  // dicetak dengan NBM "-" pada tanda tangan yang belum lengkap.
  const catatanNbm: string[] = [];
  if (statusPejabat === "memuat") {
    peringatan.push("Memuat nama pejabat penanda tangan dari database; cetak terkunci.");
  } else if (statusPejabat === "gagal") {
    peringatan.push("Nama pejabat penanda tangan belum terbaca dari database; cetak terkunci.");
  } else {
    if (!terisi(pejabat?.kepalaSekolah?.nama))
      peringatan.push("Nama Kepala Sekolah belum lengkap; cetak terkunci.");
    else if (!terisi(pejabat?.kepalaSekolah?.nbm))
      catatanNbm.push("NBM Kepala Sekolah belum diisi; tanda tangan dicetak dengan NBM -.");
    if (!terisi(pejabatWaka?.nama))
      peringatan.push(`Nama Waka ${rab.bidang} belum lengkap; cetak terkunci.`);
    else if (!terisi(pejabatWaka?.nbm))
      catatanNbm.push(`NBM Waka ${rab.bidang} belum diisi; tanda tangan dicetak dengan NBM -.`);
    if (!terisi(pejabat?.bendahara?.nama))
      peringatan.push("Nama Bendahara belum lengkap; cetak terkunci.");
    else if (!terisi(pejabat?.bendahara?.nbm))
      catatanNbm.push("NBM Bendahara belum diisi; tanda tangan dicetak dengan NBM -.");
  }
  if (!terisi(rab.pengaju))
    peringatan.push("Nama pengaju belum lengkap; cetak terkunci.");
  else if (!terisi(rab.nbmPengaju))
    catatanNbm.push("NBM pengaju belum diisi; tanda tangan dicetak dengan NBM -.");
  if (rab.status === "Terverifikasi"
    && (!terisi(rab.kegiatanSumber) || !rab.semesterKegiatanSumber)) {
    peringatan.push(
      "Kegiatan sumber anggaran RAB Terverifikasi ini belum lengkap; cetak terkunci.");
  } else if (rab.kegiatanSumber && !rab.semesterKegiatanSumber) {
    peringatan.push("Semester kegiatan sumber anggaran belum lengkap; cetak terkunci.");
  }
  if (!terisi(rab.kodeRAB) || !terisi(rab.judulKegiatan)
    || !terisi(rab.unitJurusan) || !terisi(rab.kategori)
    || !terisi(rab.tahunAnggaran) || !terisi(rab.tanggalPengajuan)) {
    peringatan.push("Keterangan pengajuan (kode/judul/unit/kategori/tahun/tanggal) belum lengkap; cetak terkunci.");
  }
  if (rab.detail.length === 0) {
    peringatan.push("Rincian item pengajuan masih kosong; cetak terkunci.");
  } else if (rab.detail.some((d) =>
    !terisi(d.kelompok) || !terisi(d.uraian) || !terisi(d.satuan)
    || !(d.volume > 0) || !(d.hargaSatuan >= 0)
    || d.subtotal !== d.volume * d.hargaSatuan)) {
    peringatan.push("Ada rincian item yang belum lengkap atau subtotalnya tidak cocok; cetak terkunci.");
  }
  if (!totalCocok) {
    peringatan.push("Total rincian tidak sama dengan total pengajuan; cetak terkunci.");
  }

  // Boleh cetak ditentukan role sesi login, bukan parameter URL,
  // dengan whitelist peran: Bendahara, Waka, Staf/Guru pengaju, dan
  // Kepala Sekolah (sejak revisi peran 21 Desember 2026). Admin
  // mengelola pengguna dan tidak mencetak laporan RAB di klien,
  // walau membuka halaman ini langsung lewat URL.
  const peranBolehCetak = profil !== null
    && ["bendahara", "waka", "staf_guru", "kepala_sekolah"]
      .includes(profil.role);
  const bolehCetak = peranBolehCetak && sumber === "supabase"
    && peringatan.length === 0;
  const alasanNonaktif = profil !== null && !peranBolehCetak
    ? "Akun Admin mengelola pengguna dan tidak mencetak laporan RAB."
    : peringatan.length > 0
      ? peringatan.join(" ")
      : sumber !== "supabase"
        ? "Data pengajuan belum terbaca dari database; cetak terkunci."
        : undefined;
  // Periode riwayat mengikuti tahun anggaran pengajuan ini, bukan
  // tahun berjalan saat tombol cetak ditekan.
  const periodeRiwayat = `TA ${rab.tahunAnggaran} • ${rab.kodeRAB}`;
  // Sidik dari isi lengkap dokumen yang tercetak (seluruh field
  // pengajuan termasuk rincian item dan pejabat penanda tangan),
  // bukan hanya id/status/total: perubahan isi apa pun adalah
  // cetakan baru dengan kunci riwayat baru.
  const sidikDokumen = sidikIsiLaporan({
    aksi: "cetak-pengajuan",
    rab,
    pejabat: {
      kepalaSekolah: pejabat?.kepalaSekolah ?? null,
      waka: pejabatWaka ?? null,
      bendahara: pejabat?.bendahara ?? null,
    },
  });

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
    { peran: "Mengetahui,", jabatan: "Kepala Sekolah", nama: pejabat?.kepalaSekolah?.nama ?? "-", nbm: pejabat?.kepalaSekolah?.nbm ?? "-" },
    { peran: rab.status === "Terverifikasi" ? "Menyetujui," : "Mengetahui,", jabatan: `WAKA ${rab.bidang}`, nama: pejabatWaka?.nama ?? `Waka ${rab.bidang}`, nbm: pejabatWaka?.nbm ?? "-" },
    { peran: "Mengetahui,", jabatan: "Bendahara", nama: pejabat?.bendahara?.nama ?? "-", nbm: pejabat?.bendahara?.nbm ?? "-" },
    { peran: "Mengajukan,", jabatan: "Pengaju", nama: rab.pengaju, nbm: rab.nbmPengaju ?? "-" },
  ];

  const sel = "border border-black px-3 py-2.5";
  const selKepala = "border border-black px-3 py-2.5 font-bold uppercase tracking-wide";

  return (
    <main className="min-h-screen bg-[#E8F0EA] px-3 py-5 sm:px-4 sm:py-8 print:min-h-0 print:bg-white print:p-0">
      <ToolbarLaporanPengajuan hrefKembali={hrefKembali} bolehCetak={bolehCetak}
        idRAB={rab.idRAB} dariDatabase={sumber === "supabase"}
        periode={periodeRiwayat} sidik={sidikDokumen}
        alasanNonaktif={alasanNonaktif}
        labelAkses={`Cetak laporan ${rab.kodeRAB} — ${rab.judulKegiatan}`} />
      <div className="no-print mx-auto mb-4 w-full max-w-[210mm] space-y-3">
        <p className="text-[13px] text-[#5F7166]">
          {labelSumberPengajuan(sumber)}
          {statusPejabat === "memuat" ? " Memuat pejabat penanda tangan…" : ""}
        </p>
        {peringatan.length > 0 || catatanNbm.length > 0 ? (
          <div role="alert" className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]">
            <p>{peringatan.length > 0 ? "Data dokumen belum lengkap:" : "Catatan tanda tangan:"}</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {[...peringatan, ...catatanNbm].map((p) => <li key={p}>{p}</li>)}
            </ul>
          </div>
        ) : null}
      </div>

      {/* Dokumen belum lengkap tidak ikut tercetak lewat Ctrl+P. */}
      <div className="pratinjau-cetak print:overflow-visible">
      <article className={`lembar-laporan mx-auto w-full max-w-[210mm] bg-white p-[16mm] text-black shadow-[0_12px_32px_rgba(6,57,43,0.12)] print:max-w-none print:p-0 print:shadow-none ${bolehCetak ? "" : "print:hidden"}`}>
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
      </div>
    </main>
  );
}
