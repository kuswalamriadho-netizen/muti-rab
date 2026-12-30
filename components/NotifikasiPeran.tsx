"use client";

// Notifikasi per role yang tidak menumpuk: dashboard tiap role
// hanya menampilkan 3 notifikasi terbaru yang belum dibaca,
// daftar lengkapnya di halaman Notifikasi role itu (filter
// status, Bendahara juga filter bidang), dan tiap notifikasi
// bisa dibuka rinciannya sesuai jenisnya:
// - RAB guru: detail pengajuan, rincian item bervolume, total,
//   status, kegiatan sumber, catatan Waka.
// - Pagu: detail pagu bidang, kegiatan per semester, rincian
//   kebutuhan langsung jumlah, perubahan terkait, catatan
//   Kepala Sekolah.
// - Tambahan pagu: detail kegiatan baru/tambahan kegiatan,
//   rincian tambahan, total, perubahan total pagu.
// Isi notifikasi sesuai tugas role: Waka RAB masuk dan
// keputusan pagu/tambahan, guru status RAB-nya, Kepala Sekolah
// pagu/tambahan menunggu verifikasi, Bendahara monitoring.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BadgeStatus, ChipFilter, JudulKartu, Kartu, PilihFilter, kelasTombolKedua,
  kelasTombolUtama,
} from "./ui";
import {
  ambilKegiatanAlokasi, ambilPaguAnggaran, ambilPembukuanKegiatan,
  paguBidangDari,
} from "@/lib/data-pagu";
import {
  ambilNotifikasiSayaHasil, dedupeNotifikasi,
  tandaiNotifikasiSayaDibaca,
} from "@/lib/data-notifikasi";
import { PesanError } from "./ui";
import { ambilSatuPengajuan } from "@/lib/data-pengajuan";
import { ambilTambahanPagu } from "@/lib/data-tambahan";
import { DAFTAR_BIDANG } from "@/lib/data";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";
import type {
  KegiatanAlokasiPagu, NotifikasiUmum, PaguAnggaran,
  PembukuanKegiatan, PengajuanRAB, PengajuanTambahanPagu, Role,
} from "@/lib/types";

/** Keadaan notifikasi role ini beserta aksi tandai dibaca. */
export function useNotifikasi(peran: Role) {
  const [notifikasi, setNotifikasi] = useState<NotifikasiUmum[]>([]);
  const [totalBelumDibaca, setTotalBelumDibaca] = useState(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [memuatLagi, setMemuatLagi] = useState(false);
  const [memuatAwal, setMemuatAwal] = useState(true);
  const [sudahMuat, setSudahMuat] = useState(false);
  const geserRef = useRef(0);
  // Urutan request: hanya respons request terakhir yang boleh
  // menimpa keadaan; refresh lama yang datang belakangan dibuang.
  const nomorRequestRef = useRef(0);
  // Guard tandai dibaca per id: klik dobel tidak mengurangi badge 2x.
  const menandaiRef = useRef(new Set<string>());
  const menandaiSemuaRef = useRef(false);
  const muat = useCallback(async (awal: boolean) => {
    const nomor = ++nomorRequestRef.current;
    // Refresh (awal) memuat ulang sebanyak yang sudah termuat agar
    // halaman yang sudah dibuka tidak terpangkas kembali ke 50.
    const batas = awal ? Math.max(50, geserRef.current) : 50;
    const geser = awal ? 0 : geserRef.current;
    if (!awal) setMemuatLagi(true);
    const hasil = await ambilNotifikasiSayaHasil(peran, batas, geser);
    if (nomorRequestRef.current !== nomor) return;
    setMemuatLagi(false);
    setMemuatAwal(false);
    if (hasil.error) { setError(hasil.error); return; }
    setError(null);
    setSudahMuat(true);
    setTotalBelumDibaca(hasil.totalBelumDibaca);
    setTotal(hasil.total);
    geserRef.current = geser + (hasil.jumlahMentah ?? hasil.daftar.length);
    setNotifikasi((lama) => awal ? hasil.daftar
      : dedupeNotifikasi([...lama, ...hasil.daftar]));
  }, [peran]);
  useEffect(() => {
    void muat(true);
    const fokus = () => {
      if (document.visibilityState === "visible") void muat(true);
    };
    window.addEventListener("focus", fokus);
    document.addEventListener("visibilitychange", fokus);
    return () => {
      window.removeEventListener("focus", fokus);
      document.removeEventListener("visibilitychange", fokus);
    };
  }, [muat]);
  const tandaiDibaca = async (n: NotifikasiUmum) => {
    if (n.dibacaPada) return;
    const kunci = `${n.sumber}-${n.idNotifikasi}`;
    if (menandaiRef.current.has(kunci)) return;
    menandaiRef.current.add(kunci);
    try {
      const berhasil = await tandaiNotifikasiSayaDibaca(peran, n);
      if (!berhasil) { setError("Notifikasi gagal ditandai dibaca."); return; }
      setTotalBelumDibaca((t) => Math.max(0, t - 1));
      setNotifikasi((lama) => lama.map((x) =>
        x.idNotifikasi === n.idNotifikasi && x.sumber === n.sumber
          ? { ...x, dibacaPada: new Date().toISOString() } : x));
    } finally {
      menandaiRef.current.delete(kunci);
    }
  };
  const tandaiSemuaDibaca = async () => {
    if (menandaiSemuaRef.current) return;
    if (!window.confirm("Tandai semua notifikasi Anda sebagai sudah dibaca?")) return;
    menandaiSemuaRef.current = true;
    try {
      const berhasil = await tandaiNotifikasiSayaDibaca(peran);
      if (!berhasil) { setError("Notifikasi gagal ditandai dibaca."); return; }
      setTotalBelumDibaca(0);
      setNotifikasi((lama) => lama.map((x) => ({
        ...x, dibacaPada: x.dibacaPada ?? new Date().toISOString(),
      })));
    } finally {
      menandaiSemuaRef.current = false;
    }
  };
  return { notifikasi, tandaiDibaca, tandaiSemuaDibaca,
    totalBelumDibaca, total, error, memuatLagi, memuatAwal, sudahMuat,
    muatLagi: () => muat(false),
    adaLagi: geserRef.current < total };
}

const HREF_NOTIFIKASI: Record<Role, string> = {
  Admin: "/admin",
  Bendahara: "/bendahara/notifikasi",
  Waka: "/waka/notifikasi",
  "Staf/Guru": "/staf/notifikasi",
  "Kepala Sekolah": "/kepala-sekolah/notifikasi",
};

function KerangkaPanel({
  judul, keterangan, onTutup, children,
}: {
  judul: string;
  keterangan: string;
  onTutup: () => void;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sebelumnya = document.activeElement as HTMLElement | null;
    const overflowLama = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("button, a[href]")?.focus();
    const tutup = (e: KeyboardEvent) => {
      if (e.key === "Escape") onTutup();
      if (e.key === "Tab" && panelRef.current) {
        const fokus = [...panelRef.current.querySelectorAll<HTMLElement>(
          "button:not([disabled]), a[href], input, select, textarea")]
          .filter((el) => el.offsetParent !== null);
        if (fokus.length === 0) return;
        const pertama = fokus[0], terakhir = fokus[fokus.length - 1];
        if (e.shiftKey && document.activeElement === pertama) {
          e.preventDefault(); terakhir.focus();
        } else if (!e.shiftKey && document.activeElement === terakhir) {
          e.preventDefault(); pertama.focus();
        }
      }
    };
    window.addEventListener("keydown", tutup);
    return () => {
      window.removeEventListener("keydown", tutup);
      document.body.style.overflow = overflowLama;
      sebelumnya?.focus?.();
    };
  }, [onTutup]);
  return (
    <div className="modal-layar fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-8"
      role="dialog" aria-modal="true" aria-label={judul}
      onClick={(e) => { if (e.target === e.currentTarget) onTutup(); }}>
      <div ref={panelRef} className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-[#0F2E24]">{judul}</h2>
            <p className="mt-0.5 text-sm text-[#5F7166]">{keterangan}</p>
          </div>
          <button type="button" onClick={onTutup}
            className="min-h-[44px] shrink-0 rounded-lg bg-[#EEF5F0] px-3 py-1.5 text-sm font-bold text-[#0B6B4F]">
            Tutup
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

interface DetailPagu {
  pagu: PaguAnggaran | null;
  kegiatan: KegiatanAlokasiPagu[];
  perubahan: (PembukuanKegiatan & { namaKegiatan: string })[];
}

async function muatDetailPagu(
  notifikasi: NotifikasiUmum,
): Promise<DetailPagu> {
  if (!notifikasi.bidang) return { pagu: null, kegiatan: [], perubahan: [] };
  const { daftar, sumber } = await ambilPaguAnggaran();
  const pagu = paguBidangDari(daftar, notifikasi.bidang, sumber);
  const kegiatan = pagu.idPagu ? await ambilKegiatanAlokasi(pagu.idPagu) : [];
  const pembukuan = await ambilPembukuanKegiatan(notifikasi.bidang, kegiatan)
    .catch(() => new Map<number, PembukuanKegiatan[]>());
  const waktuNotif = Date.parse(notifikasi.tanggal);
  const perubahan = kegiatan.flatMap((k) =>
    (k.idKegiatan ? pembukuan.get(k.idKegiatan) ?? [] : [])
      .map((p) => ({ ...p, namaKegiatan: k.namaKegiatan })))
    .filter((p) => Number.isNaN(waktuNotif)
      || Date.parse(p.tanggal) <= waktuNotif + 60_000)
    .sort((a, b) => Date.parse(b.tanggal) - Date.parse(a.tanggal));
  return { pagu, kegiatan, perubahan };
}

/** Tombol aksi panel detail sesuai role penerima. */
function aksiPanel(peran: Role, n: NotifikasiUmum):
  { href: string; label: string } | null {
  if (n.idRab) {
    if (peran === "Waka")
      return { href: `/waka/verifikasi?id=${n.idRab}`, label: "Buka Verifikasi RAB" };
    if (peran === "Staf/Guru")
      return n.jenis === "rab_revisi"
        ? { href: `/staf/buat?id=${n.idRab}`, label: "Perbaiki Pengajuan" }
        : { href: "/staf/anggaran", label: "Buka Pengajuan RAB" };
    return null;
  }
  if (peran === "Kepala Sekolah")
    return { href: "/kepala-sekolah/pagu", label: "Buka Verifikasi Pagu" };
  if (peran === "Waka")
    return { href: "/waka/pagu", label: "Buka Perencanaan Anggaran" };
  if (peran === "Bendahara")
    return { href: "/bendahara/pagu", label: "Buka Rincian Anggaran" };
  return null;
}

/** Panel Detail Rincian Pagu yang terbuka dari Lihat Rincian. */
export function PanelDetailRincianPagu({
  notifikasi, peran, onTutup,
}: {
  notifikasi: NotifikasiUmum;
  peran: Role;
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
  const aksi = aksiPanel(peran, notifikasi);
  return (
    <KerangkaPanel judul="Detail Rincian Pagu"
      keterangan={`${notifikasi.judul} • ${formatTanggalSingkat(notifikasi.tanggal)} • detail keadaan terbaru`}
      onTutup={onTutup}>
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
          <span className="text-sm text-[#5F7166]">
            Total Pagu{detail?.pagu ? ` • Status ${detail.pagu.statusPagu}` : ""}
          </span>
          <span className="text-lg font-extrabold tabular-nums text-[#0F2E24]">
            {detail?.pagu ? formatRupiah(detail.pagu.jumlahPagu) : "…"}
          </span>
        </div>
        {detail?.pagu?.catatanVerifikasiPagu ? (
          <p className="mt-2 text-sm text-[#92400E]">
            Catatan Kepala Sekolah: {detail.pagu.catatanVerifikasiPagu}
          </p>
        ) : null}
      </div>

      {detail === null ? (
        <p className="mt-5 text-sm text-[#5F7166]">Memuat rincian pagu…</p>
      ) : detail.kegiatan.length === 0 ? (
        <p className="mt-5 text-sm text-[#5F7166]">
          Rincian kegiatan saat ini belum terbaca. Panel menampilkan keadaan terbaru, bukan snapshot saat notifikasi dibuat.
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
        {aksi ? (
          <Link href={aksi.href} className={kelasTombolUtama}>{aksi.label}</Link>
        ) : null}
      </div>
    </KerangkaPanel>
  );
}

/** Panel detail pengajuan RAB guru (Waka dan guru pengaju). */
function PanelDetailRAB({
  notifikasi, peran, onTutup,
}: {
  notifikasi: NotifikasiUmum;
  peran: Role;
  onTutup: () => void;
}) {
  const [rab, setRab] = useState<PengajuanRAB | null | undefined>(undefined);
  useEffect(() => {
    let aktif = true;
    if (notifikasi.idRab)
      ambilSatuPengajuan(notifikasi.idRab)
        .then((r) => { if (aktif) setRab(r); });
    return () => { aktif = false; };
  }, [notifikasi]);
  const aksi = aksiPanel(peran, notifikasi);
  return (
    <KerangkaPanel judul="Detail Pengajuan RAB"
      keterangan={`${notifikasi.judul} • ${formatTanggalSingkat(notifikasi.tanggal)} • detail keadaan terbaru`}
      onTutup={onTutup}>
      <div className="mt-4 rounded-2xl border border-[#BFE3D2] bg-[#E6F4EC] px-5 py-4">
        <p className="text-sm text-[#5F7166]">{notifikasi.pesan}</p>
      </div>
      {rab === undefined ? (
        <p className="mt-5 text-sm text-[#5F7166]">Memuat detail pengajuan…</p>
      ) : rab === null ? (
        <p className="mt-5 text-sm text-[#5F7166]">
          Detail pengajuan belum terbaca dari database.
        </p>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-extrabold text-[#0F2E24]">{rab.judulKegiatan}</h3>
              <p className="mt-0.5 text-[13px] text-[#5F7166]">
                {rab.kodeRAB} • Pengaju {rab.pengaju} • Bidang {rab.bidang}
                {rab.unitJurusan ? ` • ${rab.unitJurusan}` : ""}
                {rab.kategori ? ` • ${rab.kategori}` : ""}
              </p>
            </div>
            <BadgeStatus status={rab.status} />
          </div>
          <div className="mt-3">
            {rab.detail.map((d) => (
              <div key={d.idDetail}
                className="flex items-baseline justify-between gap-3 border-b border-[#EEF5F0] py-1.5 text-sm">
                <span className="text-[#5F7166]">
                  <span className="font-semibold text-[#14201A]">{d.uraian}</span>
                  {" "}({d.kelompok}) — {d.volume} {d.satuan} ×{" "}
                  {formatRupiah(d.hargaSatuan)}
                </span>
                <span className="whitespace-nowrap tabular-nums text-[#14201A]">
                  {formatRupiah(d.subtotal)}
                </span>
              </div>
            ))}
            <div className="flex items-baseline justify-between py-2 text-sm font-extrabold">
              <span>Total Biaya</span>
              <span className="tabular-nums">{formatRupiah(rab.totalBiaya)}</span>
            </div>
          </div>
          {rab.kegiatanSumber ? (
            <p className="mt-2 text-sm text-[#0B6B4F]">
              Kegiatan sumber anggaran: {rab.kegiatanSumber}
              {rab.semesterKegiatanSumber
                ? ` (Semester ${rab.semesterKegiatanSumber})` : ""}
            </p>
          ) : null}
          {rab.catatanWaka ? (
            <div className="mt-3 rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] px-5 py-4">
              <p className="text-sm font-extrabold text-[#92400E]">Catatan Waka</p>
              <p className="mt-1 text-sm text-[#5F7166]">{rab.catatanWaka}</p>
            </div>
          ) : null}
        </>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onTutup} className={kelasTombolKedua}>
          Tutup
        </button>
        {aksi ? (
          <Link href={aksi.href} className={kelasTombolUtama}>{aksi.label}</Link>
        ) : null}
      </div>
    </KerangkaPanel>
  );
}

/** Panel detail tambahan pagu (Waka dan Kepala Sekolah). */
function PanelDetailTambahan({
  notifikasi, peran, onTutup,
}: {
  notifikasi: NotifikasiUmum;
  peran: Role;
  onTutup: () => void;
}) {
  const [tambahan, setTambahan] =
    useState<PengajuanTambahanPagu | null | undefined>(undefined);
  const [totalPagu, setTotalPagu] = useState<number | null>(null);
  useEffect(() => {
    let aktif = true;
    if (notifikasi.bidang) {
      ambilTambahanPagu(notifikasi.bidang).then((daftar) => {
        if (aktif)
          setTambahan(daftar.find((t) => t.idTambahan === notifikasi.idTambahan) ?? null);
      });
      ambilPaguAnggaran().then(({ daftar, sumber }) => {
        if (aktif && notifikasi.bidang)
          setTotalPagu(paguBidangDari(daftar, notifikasi.bidang, sumber).jumlahPagu);
      });
    }
    return () => { aktif = false; };
  }, [notifikasi]);
  const aksi = aksiPanel(peran, notifikasi);
  const sebelum = tambahan && totalPagu !== null
    ? (tambahan.status === "Disetujui"
        ? totalPagu - tambahan.totalTambahan : totalPagu)
    : null;
  const sesudah = tambahan && sebelum !== null
    ? sebelum + tambahan.totalTambahan : null;
  return (
    <KerangkaPanel judul="Detail Tambahan Pagu"
      keterangan={`${notifikasi.judul} • ${formatTanggalSingkat(notifikasi.tanggal)} • detail keadaan terbaru`}
      onTutup={onTutup}>
      <div className="mt-4 rounded-2xl border border-[#BFE3D2] bg-[#E6F4EC] px-5 py-4">
        <p className="text-sm text-[#5F7166]">{notifikasi.pesan}</p>
      </div>
      {tambahan === undefined ? (
        <p className="mt-5 text-sm text-[#5F7166]">Memuat detail tambahan…</p>
      ) : tambahan === null ? (
        <p className="mt-5 text-sm text-[#5F7166]">
          Detail tambahan belum terbaca dari database.
        </p>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2 border-b border-[#DCE8DF] pb-1.5">
            <h3 className="font-extrabold text-[#0F2E24]">
              {tambahan.jenis} — {tambahan.namaKegiatan}
              <span className="ml-2 text-[13px] font-semibold text-[#5F7166]">
                Bidang {tambahan.bidang} • Semester {tambahan.semester} •
                Status {tambahan.status}
              </span>
            </h3>
            <span className="font-extrabold tabular-nums text-[#0B6B4F]">
              {formatRupiah(tambahan.totalTambahan)}
            </span>
          </div>
          {tambahan.rincian.map((r, i) => (
            <div key={r.idRincianTambahan ?? i}
              className="flex items-baseline justify-between gap-3 border-b border-[#EEF5F0] py-1.5 text-sm">
              <span className="text-[#5F7166]">{r.kebutuhan}</span>
              <span className="tabular-nums text-[#14201A]">
                {formatRupiah(r.jumlahAnggaran)}
              </span>
            </div>
          ))}
          {tambahan.alasan ? (
            <p className="mt-3 text-sm text-[#5F7166]">
              Alasan: {tambahan.alasan}
            </p>
          ) : null}
          {sebelum !== null && sesudah !== null ? (
            <div className="mt-3 rounded-2xl border border-[#DCE8DF] bg-[#F2F8F4] px-5 py-4 text-sm">
              <div className="flex justify-between">
                <span className="text-[#5F7166]">Total pagu sebelum tambahan ini (perkiraan dari data terbaru)</span>
                <span className="font-bold tabular-nums">{formatRupiah(sebelum)}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-[#5F7166]">
                  Total pagu sesudah tambahan
                  {tambahan.status === "Disetujui" ? "" : " (bila disetujui)"}
                </span>
                <span className="font-extrabold tabular-nums text-[#0B6B4F]">
                  {formatRupiah(sesudah)}
                </span>
              </div>
            </div>
          ) : null}
          {tambahan.catatanVerifikasi ? (
            <div className="mt-3 rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] px-5 py-4">
              <p className="text-sm font-extrabold text-[#92400E]">
                Catatan Kepala Sekolah
              </p>
              <p className="mt-1 text-sm text-[#5F7166]">
                {tambahan.catatanVerifikasi}
              </p>
            </div>
          ) : null}
        </>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onTutup} className={kelasTombolKedua}>
          Tutup
        </button>
        {aksi ? (
          <Link href={aksi.href} className={kelasTombolUtama}>{aksi.label}</Link>
        ) : null}
      </div>
    </KerangkaPanel>
  );
}

/** Panel Lihat Rincian sesuai jenis notifikasi. */
export function PanelDetailNotifikasi({
  notifikasi, peran, onTutup,
}: {
  notifikasi: NotifikasiUmum;
  peran: Role;
  onTutup: () => void;
}) {
  if (notifikasi.idRab)
    return <PanelDetailRAB notifikasi={notifikasi} peran={peran} onTutup={onTutup} />;
  if (notifikasi.idTambahan)
    return <PanelDetailTambahan notifikasi={notifikasi} peran={peran} onTutup={onTutup} />;
  return <PanelDetailRincianPagu notifikasi={notifikasi} peran={peran} onTutup={onTutup} />;
}

/** Satu baris notifikasi ringkas dengan tombol Lihat Rincian. */
export function BarisNotifikasi({
  notifikasi, onLihatRincian, onTandaiDibaca,
}: {
  notifikasi: NotifikasiUmum;
  onLihatRincian: (n: NotifikasiUmum) => void;
  onTandaiDibaca?: (n: NotifikasiUmum) => void;
}) {
  const belum = !notifikasi.dibacaPada;
  return (
    <div className={`rounded-2xl border px-4 py-4 sm:px-5 ${belum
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
      <div className="mt-3 flex flex-wrap gap-2 [&>button]:min-h-[46px] [&>button]:flex-1 sm:[&>button]:flex-none">
        <button type="button" onClick={() => onLihatRincian(notifikasi)}
          className="min-h-10 rounded-lg bg-[#0B6B4F] px-3 py-2 text-xs font-bold text-white hover:bg-[#084C39]">
          Lihat Rincian
        </button>
        {belum && onTandaiDibaca ? (
          <button type="button" onClick={() => onTandaiDibaca(notifikasi)}
            className="min-h-10 rounded-lg bg-[#E6F4EC] px-3 py-2 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
            Tandai Dibaca
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Kartu Notifikasi Terbaru dashboard: hanya muncul bila ada
 * notifikasi belum dibaca, maksimal 3, sisanya di halaman
 * Notifikasi role ini. Semua sudah dibaca: kartu hilang bersih
 * dari dashboard, arsip tetap di halaman Notifikasi.
 */
export function KartuNotifikasiTerbaru({
  peran, keterangan,
}: {
  peran: Role;
  keterangan: string;
}) {
  const { notifikasi, tandaiDibaca, totalBelumDibaca, error,
    memuatAwal, sudahMuat } = useNotifikasi(peran);
  const [detail, setDetail] = useState<NotifikasiUmum | null>(null);
  const belumDibaca = notifikasi.filter((n) => !n.dibacaPada);
  if (memuatAwal && !sudahMuat && !error) {
    return (
      <Kartu>
        <JudulKartu judul="Notifikasi Terbaru" keterangan={keterangan} />
        <p className="text-sm text-[#5F7166]" role="status">
          Memuat notifikasi…
        </p>
      </Kartu>
    );
  }
  if (belumDibaca.length === 0 && totalBelumDibaca === 0 && !error) {
    return detail ? (
      <PanelDetailNotifikasi notifikasi={detail} peran={peran}
        onTutup={() => setDetail(null)} />
    ) : null;
  }
  return (
    <Kartu>
      <JudulKartu judul="Notifikasi Terbaru"
        keterangan={keterangan}
        kanan={totalBelumDibaca > 0 ? (
          <span className="rounded-full bg-[#FEE2E2] px-3 py-1 text-xs font-extrabold text-[#B91C1C]">
            {totalBelumDibaca} belum dibaca
          </span>
        ) : undefined} />
      {error ? <PesanError pesan={error} /> : null}
      {belumDibaca.length === 0 && totalBelumDibaca > 0 ? (
        <p className="text-sm text-[#5F7166]">
          Ada {totalBelumDibaca} notifikasi belum dibaca. Buka halaman
          Notifikasi untuk melihat semuanya.
        </p>
      ) : null}
      <div className="space-y-3">
        {belumDibaca.slice(0, 3).map((n) => (
          <BarisNotifikasi key={`${n.sumber}-${n.idNotifikasi}`}
            notifikasi={n} onLihatRincian={setDetail}
            onTandaiDibaca={(x) => void tandaiDibaca(x)} />
        ))}
      </div>
      <Link href={HREF_NOTIFIKASI[peran]}
        className={`${kelasTombolUtama} mt-4 w-full justify-center`}>
        Lihat Semua Notifikasi
      </Link>
      {detail ? (
        <PanelDetailNotifikasi notifikasi={detail} peran={peran}
          onTutup={() => setDetail(null)} />
      ) : null}
    </Kartu>
  );
}

/**
 * Isi halaman Notifikasi satu role: filter status (Bendahara
 * juga filter bidang), Tandai Semua Dibaca, arsip yang sudah
 * dibaca tidak memenuhi dashboard.
 */
export function IsiHalamanNotifikasi({
  peran, judulKartu, keterangan,
}: {
  peran: Role;
  judulKartu: string;
  keterangan: string;
}) {
  const { notifikasi, tandaiDibaca, tandaiSemuaDibaca, totalBelumDibaca,
    error, adaLagi, memuatLagi, muatLagi, memuatAwal,
    sudahMuat } = useNotifikasi(peran);
  const [filterBidang, setFilterBidang] = useState("Semua Bidang");
  const [filterStatus, setFilterStatus] = useState("Belum Dibaca");
  const [detail, setDetail] = useState<NotifikasiUmum | null>(null);
  const belumDibaca = totalBelumDibaca;
  const hasil = notifikasi.filter((n) =>
    (peran !== "Bendahara" || filterBidang === "Semua Bidang"
      || n.bidang === filterBidang)
    && (filterStatus === "Semua Status"
      || (filterStatus === "Belum Dibaca" ? !n.dibacaPada : !!n.dibacaPada)));
  return (
    <>
      <Kartu>
        <JudulKartu judul={judulKartu}
          keterangan={`${keterangan} ${belumDibaca} notifikasi belum dibaca; yang sudah dibaca masuk arsip.`}
          kanan={belumDibaca > 0 ? (
            <button type="button" onClick={() => void tandaiSemuaDibaca()}
              className={`${kelasTombolKedua} w-full sm:w-auto`}>
              Tandai Semua Dibaca
            </button>
          ) : undefined} />
        <div className="filter-chip mb-1 md:hidden" role="group" aria-label="Filter status notifikasi">
          {["Belum Dibaca", "Sudah Dibaca", "Semua Status"].map((s) => (
            <ChipFilter key={s} label={s === "Semua Status" ? "Semua" : s}
              aktif={filterStatus === s} onClick={() => setFilterStatus(s)} />
          ))}
        </div>
        {peran === "Bendahara" ? (
          <div className="mt-3 md:hidden">
            <PilihFilter label="Bidang" nilai={filterBidang}
              onChange={setFilterBidang} opsi={["Semua Bidang", ...DAFTAR_BIDANG]} />
          </div>
        ) : null}
        <div className="hidden flex-wrap items-end gap-4 md:flex">
          {peran === "Bendahara" ? (
            <PilihFilter label="Bidang" nilai={filterBidang}
              onChange={setFilterBidang} opsi={["Semua Bidang", ...DAFTAR_BIDANG]} />
          ) : null}
          <PilihFilter label="Status" nilai={filterStatus}
            onChange={setFilterStatus}
            opsi={["Belum Dibaca", "Sudah Dibaca", "Semua Status"]} />
        </div>
        <p className="mt-3 text-[13px] text-[#5F7166]">
          Filter berlaku pada {notifikasi.length} notifikasi yang sudah
          dimuat{adaLagi ? "; muat berikutnya untuk mencari yang lebih lama" : ""}.
        </p>
      </Kartu>

      {error ? <PesanError pesan={error} /> : null}
      {memuatAwal && !sudahMuat ? (
        <Kartu>
          <p className="py-4 text-center text-sm text-[#5F7166]" role="status">
            Memuat notifikasi…
          </p>
        </Kartu>
      ) : hasil.length === 0 ? (
        <Kartu>
          <p className="py-4 text-center text-sm text-[#5F7166]">
            {filterStatus === "Belum Dibaca" && belumDibaca > 0
              ? `Masih ada ${belumDibaca} notifikasi belum dibaca, tetapi belum tampil pada ${notifikasi.length} notifikasi yang sudah dimuat untuk filter ini.${adaLagi ? " Klik Muat Notifikasi Berikutnya di bawah untuk memuatnya." : ""}`
              : filterStatus === "Belum Dibaca"
                ? "Tidak ada notifikasi yang belum dibaca untuk filter ini."
                : "Belum ada notifikasi untuk filter ini."}
          </p>
        </Kartu>
      ) : (
        <div className="space-y-3">
          {hasil.map((n) => (
            <BarisNotifikasi key={`${n.sumber}-${n.idNotifikasi}`}
              notifikasi={n} onLihatRincian={setDetail}
              onTandaiDibaca={(x) => void tandaiDibaca(x)} />
          ))}
        </div>
      )}

      {filterStatus === "Belum Dibaca" && hasil.length > 0
        && belumDibaca > hasil.length ? (
        <p className="rounded-xl bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]">
          Menampilkan {hasil.length} dari {belumDibaca} notifikasi belum
          dibaca; sisanya ada pada halaman berikutnya.
        </p>
      ) : null}
      {adaLagi ? (
        <button type="button" disabled={memuatLagi}
          onClick={() => void muatLagi()}
          className={`${kelasTombolKedua} w-full justify-center`}>
          {memuatLagi ? "Memuat…" : "Muat Notifikasi Berikutnya"}
        </button>
      ) : null}
      {detail ? (
        <PanelDetailNotifikasi notifikasi={detail} peran={peran}
          onTutup={() => setDetail(null)} />
      ) : null}
    </>
  );
}
