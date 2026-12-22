"use client";

// Verifikasi Pagu Kepala Sekolah: melihat pengajuan pagu semua
// bidang beserta rincian nama kebutuhan dan jumlah anggaran per
// kegiatan (tanpa volume), menyetujui pagu, atau meminta revisi
// dengan catatan. Kepala Sekolah juga melihat semua anggaran dan
// mencetak laporan (menu Rincian Anggaran dan Monitoring RAB).

import { useEffect, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import { Ikon } from "@/components/icons";
import {
  BadgeStatusPagu, JudulKartu, Kartu, KartuRingkasan, PesanError,
  PesanSukses, ProgressPagu, Tabel, kelasInput, kelasLabel,
  kelasTombolKedua, kelasTombolUtama,
} from "@/components/ui";
import { DAFTAR_BIDANG, TAHUN_ANGGARAN } from "@/lib/data";
import {
  ambilKegiatanAlokasiHasil, labelSumberPagu, paguBidangDari,
  subtotalKegiatan, totalDari, verifikasiPaguKepalaSekolah,
} from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { ambilTambahanPaguHasil, putuskanTambahanPagu } from "@/lib/data-tambahan";
import { formatRupiah } from "@/lib/format";
import type {
  Bidang, KegiatanAlokasiPagu, PengajuanTambahanPagu,
} from "@/lib/types";

export default function VerifikasiPaguKepalaSekolah() {
  const { daftar, sumber, segarkan } = usePaguAnggaran();
  const { totalPagu, totalTerpakai, totalSisaPagu } = totalDari(daftar);
  const [bidangTerpilih, setBidangTerpilih] = useState<Bidang>("Humas");
  const [kegiatan, setKegiatan] = useState<KegiatanAlokasiPagu[]>([]);
  const [catatan, setCatatan] = useState("");
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const pagu = paguBidangDari(daftar, bidangTerpilih, sumber);
  const menunggu = daftar.filter((p) => p.statusPagu === "Diajukan").length;
  const [tambahan, setTambahan] = useState<PengajuanTambahanPagu[]>([]);
  const [errorTambahan, setErrorTambahan] = useState<string | null>(null);
  const [memuatDetail, setMemuatDetail] = useState(false);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const nomorDetail = useRef(0);
  const [catatanTambahan, setCatatanTambahan] = useState<Record<number, string>>({});
  const [memutuskanTambahan, setMemutuskanTambahan] = useState(0);
  const muatTambahan = () => {
    ambilTambahanPaguHasil().then((hasil) => {
      setTambahan(hasil.daftar); setErrorTambahan(hasil.error);
    });
  };
  useEffect(muatTambahan, []);
  const tambahanMenunggu = tambahan.filter((t) => t.status === "Diajukan");
  const putuskanTambahan = async (
    t: PengajuanTambahanPagu, keputusan: "setujui" | "revisi",
  ) => {
    if (keputusan === "revisi" && !(catatanTambahan[t.idTambahan] ?? "").trim()) {
      setPesanError("Catatan wajib diisi bila meminta revisi tambahan.");
      return;
    }
    setPesan(null); setPesanError(null); setMemutuskanTambahan(t.idTambahan);
    const hasil = await putuskanTambahanPagu(
      t.idTambahan, keputusan, catatanTambahan[t.idTambahan] ?? "");
    setMemutuskanTambahan(0);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setPesan(hasil.pesan);
    muatTambahan();
    segarkan();
  };
  const refDetail = useRef<HTMLDivElement>(null);

  // Lihat Rincian aktif di semua baris, termasuk bidang yang sedang
  // terpilih: klik membuka detail bidang itu dan menggulir ke panel
  // detail supaya Kepala Sekolah memeriksa rincian sebelum memutuskan.
  const lihatRincian = (b: Bidang) => {
    setBidangTerpilih(b);
    setCatatan("");
    setKegiatan([]);
    setErrorDetail(null);
    requestAnimationFrame(() => {
      refDetail.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  useEffect(() => {
    const nomor = ++nomorDetail.current;
    if (!pagu.idPagu) { setKegiatan([]); setMemuatDetail(false); return; }
    setMemuatDetail(true); setErrorDetail(null);
    ambilKegiatanAlokasiHasil(pagu.idPagu).then((hasil) => {
      if (nomorDetail.current !== nomor) return;
      setKegiatan(hasil.kegiatan);
      setErrorDetail(hasil.error);
      setMemuatDetail(false);
    });
  }, [pagu.idPagu, bidangTerpilih]);

  const putuskan = async (keputusan: "setujui" | "revisi") => {
    if (sumber !== "supabase" || memuatDetail || errorDetail) {
      setPesanError("Detail pagu belum terbaca dari database; keputusan dinonaktifkan.");
      return;
    }
    if (keputusan === "revisi" && !catatan.trim()) {
      setPesanError("Catatan wajib diisi bila meminta revisi.");
      return;
    }
    setPesan(null); setPesanError(null); setMenyimpan(true);
    const hasil = await verifikasiPaguKepalaSekolah(
      pagu.idPagu, bidangTerpilih, keputusan, catatan,
    );
    setMenyimpan(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setPesan(hasil.pesan);
    setCatatan("");
    segarkan();
  };

  return (
    <AppShell peran="Kepala Sekolah" judul="Verifikasi Pagu"
      breadcrumb="Beranda / Verifikasi Pagu • Pengajuan pagu semua bidang">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KartuRingkasan label="Total Pagu Disetujui" nilai={formatRupiah(totalPagu)} ikon="wallet" indeksWarna={0} />
        <KartuRingkasan label="Total Terpakai" nilai={formatRupiah(totalTerpakai)} ikon="chart" indeksWarna={1} />
        <KartuRingkasan label="Sisa Pagu" nilai={formatRupiah(totalSisaPagu)} ikon="calculator" indeksWarna={2} />
        <KartuRingkasan label="Pagu Menunggu Persetujuan" nilai={String(menunggu)} ikon="clock" indeksWarna={3} />
      </div>

      {pesan ? <PesanSukses pesan={pesan} /> : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}

      <Kartu>
        <JudulKartu judul="Pengajuan Pagu Bidang Waka"
          keterangan={`Alokasi pagu disusun dan diajukan Waka tiap bidang, disetujui Kepala Sekolah — ${labelSumberPagu(sumber)}`} />
        <Tabel kolom={["Bidang", "Total Pagu Diajukan", "Total Terpakai", "Sisa Pagu", "Persentase Terpakai", "Status Pagu", "Aksi"]}>
          {DAFTAR_BIDANG.map((b) => {
            const p = paguBidangDari(daftar, b, sumber);
            return (
              <tr key={b} className={b === bidangTerpilih ? "bg-[#E6F4EC]" : undefined}>
                <td className="font-semibold text-[#0F2E24]">{b}</td>
                <td className="text-right tabular-nums">{formatRupiah(p.jumlahPagu)}</td>
                <td className="text-right tabular-nums">{formatRupiah(p.totalTerpakai)}</td>
                <td className="text-right font-semibold tabular-nums">{formatRupiah(p.sisaPagu)}</td>
                <td><ProgressPagu persen={p.jumlahPagu > 0 ? Math.round((p.totalTerpakai / p.jumlahPagu) * 100) : 0} /></td>
                <td><BadgeStatusPagu status={p.statusPagu} /></td>
                <td>
                  <button type="button" onClick={() => lihatRincian(b)}
                    aria-pressed={b === bidangTerpilih}
                    className={b === bidangTerpilih
                      ? "rounded-lg bg-[#0B6B4F] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#084C39]"
                      : "rounded-lg bg-[#E6F4EC] px-3 py-1.5 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]"}>
                    Lihat Rincian
                  </button>
                </td>
              </tr>
            );
          })}
        </Tabel>
      </Kartu>

      <div ref={refDetail} className="scroll-mt-24">
      <Kartu>
        <JudulKartu judul={`Detail Rincian Pagu Bidang ${bidangTerpilih}`}
          keterangan={`Total pagu diajukan ${formatRupiah(pagu.jumlahPagu)} — periksa detail kegiatan dan rincian kebutuhan yang disusun Waka ${bidangTerpilih} terlebih dahulu, baru Setujui Pagu atau Minta Revisi di bawah detail ini.`}
          kanan={<BadgeStatusPagu status={pagu.statusPagu} />} />
        {pagu.alasanPenarikanPagu && pagu.statusPagu === "Draft" ? (
          <p className="mb-4 rounded-xl bg-[#FFF7ED] px-4 py-3 text-sm font-semibold text-[#9A3412]">
            Pengajuan pagu ditarik Waka {bidangTerpilih}: {pagu.alasanPenarikanPagu}.
            Pagu kembali Draft dan akan diajukan ulang setelah diperbaiki Waka.
          </p>
        ) : null}
        {memuatDetail ? (
          <p className="mb-4 rounded-xl bg-[#F2F8F4] px-4 py-6 text-center text-sm text-[#5F7166]">
            Memuat detail rincian bidang {bidangTerpilih}…
          </p>
        ) : null}
        {errorDetail ? <PesanError pesan={errorDetail} /> : null}
        {!memuatDetail && !errorDetail && kegiatan.length === 0 ? (
          <p className="rounded-xl bg-[#F2F8F4] px-4 py-6 text-center text-sm text-[#5F7166]">
            Belum ada kegiatan alokasi tersimpan untuk bidang ini. Pagu dimulai
            dari kosong sampai Waka menyusun kegiatan dan rinciannya.
          </p>
        ) : null}
        <div className="grid gap-5">
          {kegiatan.map((k, i) => (
            <section key={k.idKegiatan ?? `kegiatan-${i}`}
              className="rounded-2xl border border-[#DCE8DF] bg-white p-5">
              <div className="mb-3 flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B6B4F] text-sm font-extrabold text-white">
                  {i + 1}
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#5F7166]">
                    Kegiatan {i + 1}
                  </p>
                  <h3 className="text-base font-extrabold text-[#0F2E24]">{k.namaKegiatan}</h3>
                  <p className="text-[13px] text-[#5F7166]">
                    Semester {k.semester} {TAHUN_ANGGARAN} — anggaran {formatRupiah(k.anggaranKegiatan)},
                    terpakai {formatRupiah(k.totalTerpakaiKegiatan)},
                    sisa {formatRupiah(k.sisaAnggaranKegiatan)}
                  </p>
                </div>
              </div>
              <Tabel kolom={["Nama Kebutuhan", "Jumlah Anggaran"]}>
                {k.rincian.length === 0 ? (
                  <tr><td colSpan={2} className="py-5 text-center text-sm text-[#5F7166]">
                    Belum ada rincian kebutuhan untuk kegiatan ini.
                  </td></tr>
                ) : null}
                {k.rincian.map((r, j) => (
                  <tr key={r.idDetailAlokasi ?? j}>
                    <td className="font-semibold text-[#0F2E24]">{r.kebutuhan}</td>
                    <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                      {formatRupiah(r.jumlahAnggaran)}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="text-right font-extrabold">Subtotal Kegiatan</td>
                  <td className="whitespace-nowrap text-right font-extrabold tabular-nums">
                    {formatRupiah(subtotalKegiatan(k))}
                  </td>
                </tr>
              </Tabel>
            </section>
          ))}
        </div>
        {kegiatan.length > 0 ? (
          <p className="mt-4 rounded-xl bg-[#E6F4EC] px-4 py-3 text-right text-sm font-extrabold text-[#06392B]">
            Total Pagu Diajukan: {formatRupiah(
              kegiatan.reduce((s, k) => s + (k.anggaranKegiatan || subtotalKegiatan(k)), 0))}
          </p>
        ) : null}
        <div className="mt-5">
          <label className="block">
            <span className={kelasLabel}>Catatan Verifikasi Pagu</span>
            <input className={kelasInput} value={catatan}
              placeholder="Wajib diisi bila meminta revisi, contoh: Kurangi jumlah anggaran cetak spanduk"
              onChange={(e) => setCatatan(e.target.value)} />
          </label>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className={kelasTombolUtama}
              disabled={menyimpan || sumber !== "supabase" || memuatDetail || Boolean(errorDetail) || pagu.statusPagu !== "Diajukan"}
              onClick={() => putuskan("setujui")}>
              <Ikon nama="check" className="h-[18px] w-[18px]" />
              {menyimpan ? "Menyimpan…" : "Setujui Pagu"}
            </button>
            <button type="button" className={kelasTombolKedua}
              disabled={menyimpan || sumber !== "supabase" || memuatDetail || Boolean(errorDetail) || (pagu.statusPagu !== "Diajukan" && pagu.statusPagu !== "Disetujui")}
              onClick={() => putuskan("revisi")}>
              Minta Revisi
            </button>
          </div>
          <p className="mt-3 text-[13px] text-[#5F7166]">
            Setujui Pagu hanya untuk pagu yang diajukan Waka. Minta Revisi juga bisa
            untuk pagu yang sudah disetujui, supaya Waka dapat menyusun ulang
            kegiatan dan rinciannya; selama revisi, guru belum bisa mengajukan RAB baru ke bidang ini.
          </p>
        </div>
      </Kartu>
      </div>

      <Kartu>
        <JudulKartu judul="Verifikasi Tambahan Pagu"
          keterangan="Tambahan pagu sesudah pagu awal disetujui: kegiatan baru atau tambahan anggaran kegiatan yang sudah ada. Periksa detail tambahannya saja terlebih dahulu, baru Setujui Tambahan atau Minta Revisi. Kegiatan lama tidak berubah dan tidak perlu disetujui ulang." />
        {errorTambahan ? <PesanError pesan={errorTambahan} /> : null}
        {tambahanMenunggu.length === 0 ? (
          <p className="rounded-xl bg-[#F2F8F4] px-4 py-6 text-center text-sm text-[#5F7166]">
            Belum ada pengajuan tambahan pagu dari Waka.
          </p>
        ) : null}
        <div className="grid gap-5">
          {tambahanMenunggu.map((t) => {
            const paguBidang = paguBidangDari(daftar, t.bidang, sumber);
            return (
              <section key={t.idTambahan}
                className="rounded-2xl border border-[#DCE8DF] bg-white p-5">
                <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#5F7166]">
                      {t.jenis} — Bidang {t.bidang} — Semester {t.semester} {TAHUN_ANGGARAN}
                    </p>
                    <h3 className="text-base font-extrabold text-[#0F2E24]">
                      {t.namaKegiatan}
                    </h3>
                    <p className="text-sm text-[#5F7166]">
                      Total tambahan {formatRupiah(t.totalTambahan)}
                      {t.alasan ? ` — Alasan Waka: ${t.alasan}` : ""}
                    </p>
                  </div>
                  <BadgeStatusPagu status={t.status} />
                </div>
                <Tabel kolom={["Nama Kebutuhan Tambahan", "Jumlah Anggaran"]}>
                  {t.rincian.map((r, j) => (
                    <tr key={r.idRincianTambahan ?? j}>
                      <td className="font-semibold text-[#0F2E24]">{r.kebutuhan}</td>
                      <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                        {formatRupiah(r.jumlahAnggaran)}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td className="text-right font-extrabold">Total Tambahan</td>
                    <td className="whitespace-nowrap text-right font-extrabold tabular-nums">
                      {formatRupiah(t.totalTambahan)}
                    </td>
                  </tr>
                </Tabel>
                <p className="mt-3 rounded-xl bg-[#E6F4EC] px-4 py-3 text-sm text-[#0F2E24]">
                  Total pagu bidang {t.bidang} berubah dari{" "}
                  <strong>{formatRupiah(paguBidang.jumlahPagu)}</strong> menjadi{" "}
                  <strong>{formatRupiah(paguBidang.jumlahPagu + t.totalTambahan)}</strong>{" "}
                  sesudah tambahan ini disetujui.
                </p>
                {t.catatanVerifikasi && t.status === "Revisi" ? (
                  <p className="mt-3 rounded-xl bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]">
                    Catatan revisi: {t.catatanVerifikasi}
                  </p>
                ) : null}
                {t.alasanPenarikan && t.status === "Draft" ? (
                  <p className="mt-3 rounded-xl bg-[#FFF7ED] px-4 py-3 text-sm font-semibold text-[#9A3412]">
                    Tambahan pagu ditarik Waka: {t.alasanPenarikan}.
                  </p>
                ) : null}
                {t.status === "Diajukan" ? (
                  <div className="mt-4">
                    <label className="block">
                      <span className={kelasLabel}>Catatan Verifikasi Tambahan</span>
                      <input className={kelasInput}
                        value={catatanTambahan[t.idTambahan] ?? ""}
                        placeholder="Wajib diisi bila meminta revisi tambahan"
                        onChange={(e) => setCatatanTambahan({
                          ...catatanTambahan, [t.idTambahan]: e.target.value,
                        })} />
                    </label>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button type="button" className={kelasTombolUtama}
                        disabled={memutuskanTambahan !== 0 || sumber !== "supabase"}
                        onClick={() => void putuskanTambahan(t, "setujui")}>
                        <Ikon nama="check" className="h-[18px] w-[18px]" />
                        {memutuskanTambahan === t.idTambahan
                          ? "Menyimpan…" : "Setujui Tambahan"}
                      </button>
                      <button type="button" className={kelasTombolKedua}
                        disabled={memutuskanTambahan !== 0 || sumber !== "supabase"}
                        onClick={() => void putuskanTambahan(t, "revisi")}>
                        Minta Revisi
                      </button>
                    </div>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
        {tambahanMenunggu.length > 0 ? (
          <p className="mt-4 text-[13px] text-[#5F7166]">
            {tambahanMenunggu.length} tambahan pagu menunggu persetujuan Kepala Sekolah.
          </p>
        ) : null}
      </Kartu>
    </AppShell>
  );
}
