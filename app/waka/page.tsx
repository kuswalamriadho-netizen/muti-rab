"use client";

// Dashboard Waka: bidang mengikuti profil akun yang login (bukan
// hardcode satu bidang), pagu dan daftar pengajuan bidang itu saja.

import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { BadgeStatus, BarisKosong, JudulKartu, Kartu, PanelDashboardAnggaran, PesanError, ProgressPagu, Tabel } from "@/components/ui";
import { TAHUN_ANGGARAN } from "@/lib/data";
import { ambilKegiatanAlokasiHasil, ambilPembukuanKegiatan, paguBidangAtauKosong, subtotalKegiatan } from "@/lib/data-pagu";
import type { KegiatanAlokasiPagu, PembukuanKegiatan } from "@/lib/types";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { labelSumberPengajuan } from "@/lib/data-pengajuan";
import { usePengajuan } from "@/lib/use-pengajuan";
import { useBidangWaka } from "@/lib/use-profil";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { KartuNotifikasiTerbaru } from "@/components/NotifikasiPeran";

export default function DashboardWaka() {
  const bidang = useBidangWaka();
  const namaBidang = bidang ?? "Bidang Anda";
  const { daftar, sumber, segarkan } = usePaguAnggaran();
  const pagu = paguBidangAtauKosong(daftar, bidang, sumber) ?? {
    idPagu: 0, tahunAnggaran: TAHUN_ANGGARAN, bidang: bidang ?? "Humas",
    jumlahPagu: 0, totalTerpakai: 0, sisaPagu: 0, statusPagu: "Draft" as const,
    catatanVerifikasiPagu: null, alasanPenarikanPagu: null };
  const { daftar: daftarBidang, sumber: sumberPengajuan, peringatan, muatUlang } = usePengajuan();
  const pengajuanTerverifikasi = daftarBidang.filter((r) => r.status === "Terverifikasi");
  const menunggu = daftarBidang.filter((r) => r.status === "Diajukan");
  const [kegiatan, setKegiatan] = useState<KegiatanAlokasiPagu[]>([]);
  // Beberapa rincian kegiatan bisa terbuka bersamaan: klik baris hanya
  // membuka/menutup baris itu, kegiatan lain tidak ikut tertutup.
  const [terbuka, setTerbuka] = useState<ReadonlySet<number>>(new Set());
  const alihkanTerbuka = (kunci: number) =>
    setTerbuka((sebelumnya) => {
      const berikutnya = new Set(sebelumnya);
      if (berikutnya.has(kunci)) berikutnya.delete(kunci);
      else berikutnya.add(kunci);
      return berikutnya;
    });
  const [pembukuan, setPembukuan] = useState<Map<number, PembukuanKegiatan[]>>(new Map());
  const [memuatKegiatan, setMemuatKegiatan] = useState(false);
  const [errorKegiatan, setErrorKegiatan] = useState<string | null>(null);
  const [errorPembukuan, setErrorPembukuan] = useState<string | null>(null);
  const [muatUlangKegiatan, setMuatUlangKegiatan] = useState(0);
  useEffect(() => {
    if (!bidang || !pagu.idPagu) { setKegiatan([]); return; }
    let aktif = true; setMemuatKegiatan(true);
    ambilKegiatanAlokasiHasil(pagu.idPagu).then((hasil) => {
      if (!aktif) return;
      setKegiatan(hasil.kegiatan); setErrorKegiatan(hasil.error);
      setMemuatKegiatan(false);
    });
    const fokus = () => { if (document.visibilityState === "visible") setMuatUlangKegiatan((n) => n + 1); };
    window.addEventListener("focus", fokus);
    document.addEventListener("visibilitychange", fokus);
    return () => { aktif = false; window.removeEventListener("focus", fokus);
      document.removeEventListener("visibilitychange", fokus); };
  }, [bidang, pagu.idPagu, muatUlangKegiatan]);
  useEffect(() => {
    if (bidang && kegiatan.length > 0)
      ambilPembukuanKegiatan(bidang, kegiatan).then((hasil) => {
        setPembukuan(hasil); setErrorPembukuan(null);
      }).catch(() => {
        setPembukuan(new Map());
        setErrorPembukuan("Pembukuan pengalihan/tambahan belum terbaca.");
      });
  }, [bidang, kegiatan]);
  const totalAwal = kegiatan.reduce(
    (s, k) => s + (k.anggaranAwalKegiatan ?? k.anggaranKegiatan), 0);
  const totalSekarang = kegiatan.reduce((s, k) => s + k.anggaranKegiatan, 0);
  const totalTerpakaiKegiatan = kegiatan.reduce(
    (s, k) => s + k.totalTerpakaiKegiatan, 0);
  const totalSisaKegiatan = kegiatan.reduce(
    (s, k) => s + k.sisaAnggaranKegiatan, 0);
  const persen = pagu.statusPagu === "Disetujui" && pagu.jumlahPagu > 0 ? Math.round((pagu.totalTerpakai / pagu.jumlahPagu) * 100) : 0;
  const anggaranMasuk = pagu.statusPagu === "Disetujui" ? pagu.jumlahPagu : 0;
  const sudahTerpakai = pagu.statusPagu === "Disetujui" ? pagu.totalTerpakai : 0;
  const sisaAnggaran = pagu.statusPagu === "Disetujui" ? pagu.sisaPagu : 0;
  const dataSiap = Boolean(bidang) && sumber === "supabase" && sumberPengajuan === "supabase" && !errorKegiatan;
  const nilai = (n: number) => dataSiap ? formatRupiah(n) : "—";
  return (
    <AppShell peran="Waka" judul={`Dashboard Waka Bidang ${namaBidang}`} breadcrumb="Beranda / Dashboard">
      <PanelDashboardAnggaran
        anggaranMasuk={nilai(anggaranMasuk)}
        sudahTerpakai={nilai(sudahTerpakai)}
        sisaAnggaran={nilai(sisaAnggaran)}
        persenTerpakai={anggaranMasuk > 0 ? `${(sudahTerpakai / anggaranMasuk * 100).toFixed(1).replace(".", ",")}%` : "0,0%"}
        persenSisa={anggaranMasuk > 0 ? `${(sisaAnggaran / anggaranMasuk * 100).toFixed(1).replace(".", ",")}%` : "0,0%"}
        jumlahTerverifikasi={pengajuanTerverifikasi.length}
        hrefRincianAnggaran="/waka/rincian-anggaran"
        hrefMonitoringRAB="/waka/laporan?status=Terverifikasi" />
      {!bidang ? <PesanError pesan="Bidang Waka belum terkonfirmasi dari profil server. Data anggaran belum ditampilkan agar tidak salah bidang." /> : null}
      {sumber === "memuat" || sumberPengajuan === "memuat" || memuatKegiatan ? (
        <p role="status" className="rounded-xl bg-[#E6F4EC] px-4 py-3 text-sm font-semibold text-[#0B6B4F]">Memuat data dashboard…</p>) : null}
      {sumber === "dummy" || sumberPengajuan === "dummy" || errorKegiatan || errorPembukuan ? (
        <div><PesanError pesan={errorKegiatan ?? errorPembukuan ?? "Sebagian data dashboard belum terbaca. Angka ditampilkan sebagai — agar tidak disalahartikan sebagai Rp 0."} />
        <button type="button" onClick={() => { segarkan(); muatUlang(); setMuatUlangKegiatan((n) => n + 1); }}
          className="inline-flex min-h-[44px] items-center rounded-lg bg-[#0B6B4F] px-4 py-2 text-sm font-bold text-white">Coba Lagi</button></div>) : null}
      {peringatan?.length ? <PesanError pesan={peringatan.join(" ")} /> : null}

      <KartuNotifikasiTerbaru peran="Waka"
        keterangan="RAB guru baru masuk dan keputusan Kepala Sekolah atas pagu/tambahan bidang Anda. Maksimal 3 di dashboard, sisanya di halaman Notifikasi." />

      <Kartu>
        <JudulKartu judul={`Pemakaian Pagu Bidang ${namaBidang}`}
          keterangan={`Tahun Anggaran ${TAHUN_ANGGARAN} — Status pagu: ${pagu.statusPagu}. Perencanaan disusun di menu Perencanaan Anggaran dan disetujui Kepala Sekolah.`} />
        <ProgressPagu persen={persen} />
        <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm text-[#5F7166]">
          <span>Terpakai: <strong className="text-[#0F2E24]">{formatRupiah(pagu.totalTerpakai)}</strong> dari {formatRupiah(pagu.statusPagu === "Disetujui" ? pagu.jumlahPagu : 0)}</span>
          <span>Sisa Pagu: <strong className="text-[#0B6B4F]">{formatRupiah(pagu.statusPagu === "Disetujui" ? pagu.sisaPagu : 0)}</strong></span>
        </div>
      </Kartu>


      <Kartu>
        <JudulKartu judul="Rekap Anggaran Kegiatan"
          keterangan="Klik baris kegiatan untuk membuka rincian kebutuhannya, klik lagi untuk menutup baris itu saja — beberapa kegiatan bisa terbuka bersamaan. Pengalihan dan tambahan anggaran tercatat di pembukuan dalam rincian tiap kegiatan." />
        {kegiatan.length > 0 ? (
          <div className="mb-3 flex flex-wrap justify-end gap-2">
            <button type="button"
              onClick={() => setTerbuka(new Set(kegiatan.map((k, i) => k.idKegiatan ?? i)))}
              className="min-h-[44px] flex-1 rounded-lg bg-[#0B6B4F] px-3 py-2 text-xs font-bold text-white hover:bg-[#084C39] sm:flex-none">
              Buka Semua Rincian
            </button>
            <button type="button"
              onClick={() => setTerbuka(new Set())}
              className="min-h-[44px] flex-1 rounded-lg border border-[#0B6B4F] bg-white px-3 py-2 text-xs font-bold text-[#0B6B4F] hover:bg-[#F2F8F4] sm:flex-none">
              Tutup Semua
            </button>
          </div>
        ) : null}
        <Tabel kolom={["Kegiatan", "Semester", "Anggaran Awal", "Anggaran Sekarang", "Terpakai", "Sisa"]}>
          {kegiatan.length === 0 ? (
            <tr><td colSpan={6} className="py-6 text-center text-sm text-[#5F7166]">
              {memuatKegiatan ? "Memuat kegiatan…" : errorKegiatan ? "Kegiatan belum terbaca. Klik Coba Lagi." : "Belum ada kegiatan perencanaan. Susun kegiatan di menu Perencanaan Anggaran."}
            </td></tr>
          ) : null}
          {kegiatan.map((k, i) => {
            const awal = k.anggaranAwalKegiatan ?? k.anggaranKegiatan;
            const kunci = k.idKegiatan ?? i;
            const iniTerbuka = terbuka.has(kunci);
            return (
              <Fragment key={kunci}>
                <tr className="hover:bg-[#F2F8F4]">
                  <td className="font-semibold text-[#0F2E24]">
                    <button type="button" onClick={() => alihkanTerbuka(kunci)}
                      aria-expanded={iniTerbuka}
                      aria-controls={`rincian-kegiatan-${kunci}`}
                      className="flex min-h-[44px] items-center text-left font-semibold text-[#0F2E24]">
                      <span aria-hidden="true" className="mr-2 inline-block text-[#0B6B4F]">
                        {iniTerbuka ? "▾" : "▸"}
                      </span>
                      {k.namaKegiatan}
                    </button>
                  </td>
                  <td className="whitespace-nowrap">{k.semester} {TAHUN_ANGGARAN}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(awal)}</td>
                  <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(k.anggaranKegiatan)}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(k.totalTerpakaiKegiatan)}</td>
                  <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(k.sisaAnggaranKegiatan)}</td>
                </tr>
                {iniTerbuka ? (
                  <tr id={`rincian-kegiatan-${kunci}`}>
                    <td colSpan={6} className="bg-[#F2F8F4]">
                      <div className="px-2 py-2">
                        <p className="mb-2 text-sm font-extrabold text-[#0F2E24]">
                          Rincian {k.namaKegiatan} — Semester {k.semester} {TAHUN_ANGGARAN}
                        </p>
                        {k.rincian.length === 0 ? (
                          <p className="text-sm text-[#5F7166]">Belum ada rincian kebutuhan untuk kegiatan ini.</p>
                        ) : (
                          <table className="w-full text-sm">
                            <tbody>
                              {k.rincian.map((r, j) => (
                                <tr key={r.idDetailAlokasi ?? j} className="border-b border-[#DCE8DF]">
                                  <td className="py-1.5 font-semibold text-[#0F2E24]">{r.kebutuhan}</td>
                                  <td className="py-1.5 text-right font-semibold tabular-nums">{formatRupiah(r.jumlahAnggaran)}</td>
                                </tr>
                              ))}
                              <tr>
                                <td className="py-1.5 text-right font-extrabold">Subtotal Rincian Sekarang</td>
                                <td className="py-1.5 text-right font-extrabold tabular-nums">{formatRupiah(subtotalKegiatan(k))}</td>
                              </tr>
                            </tbody>
                          </table>
                        )}
                        <div className="mt-3 rounded-xl border border-[#DCE8DF] bg-white p-3">
                          <p className="mb-2 text-sm font-extrabold text-[#0F2E24]">
                            Pembukuan Pengalihan / Tambahan
                          </p>
                          {(k.idKegiatan ? pembukuan.get(k.idKegiatan) ?? [] : []).length === 0 ? (
                            <p className="text-sm text-[#5F7166]">
                              Belum ada pengalihan atau tambahan anggaran untuk kegiatan ini.
                            </p>
                          ) : (
                            <table className="w-full text-sm">
                              <tbody>
                                {(k.idKegiatan ? pembukuan.get(k.idKegiatan) ?? [] : []).map((b) => (
                                  <tr key={b.idPembukuan} className="border-b border-[#DCE8DF]">
                                    <td className="py-1.5">
                                      <span className="font-semibold text-[#0F2E24]">{b.keterangan}</span>
                                      <span className="block text-xs text-[#5F7166]">
                                        {formatTanggal(b.tanggal.slice(0, 10))}
                                        {b.alasan ? ` — ${b.alasan}` : ""}
                                      </span>
                                      {(b.rincianPembukuan ?? []).map((r) => (
                                        <span key={r.kebutuhan}
                                          className="mt-1 block rounded-lg bg-[#F2F8F4] px-2 py-1 text-xs text-[#0F2E24]">
                                          <span className="font-semibold">{r.kebutuhan}</span>
                                          {b.jenis === "Tambahan Disetujui"
                                            ? `: sebelum tambahan ${formatRupiah(r.sebelum)} + tambahan disetujui ${formatRupiah(r.perubahan)} = sesudah tambahan ${formatRupiah(r.sesudah)}`
                                            : b.jenis === "Pengalihan Keluar"
                                              ? `: sebelum pengalihan ${formatRupiah(r.sebelum)} − pengalihan keluar ${formatRupiah(Math.abs(r.perubahan))} = sesudah pengalihan ${formatRupiah(r.sesudah)}`
                                              : `: sebelum pengalihan ${formatRupiah(r.sebelum)} + pengalihan masuk ${formatRupiah(r.perubahan)} = sesudah pengalihan ${formatRupiah(r.sesudah)}`}
                                          {b.jenis === "Tambahan Disetujui" ? (
                                            <span className="block text-[#5F7166]">
                                              Disetujui Kepala Sekolah — digabung ke baris rincian {r.kebutuhan}
                                            </span>
                                          ) : null}
                                        </span>
                                      ))}
                                    </td>
                                    <td className={`py-1.5 text-right font-semibold tabular-nums ${b.jumlah < 0 ? "text-[#B91C1C]" : "text-[#0B6B4F]"}`}>
                                      {b.jumlah < 0 ? "−" : "+"}{formatRupiah(Math.abs(b.jumlah))}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                          <table className="mt-2 w-full text-sm">
                            <tbody>
                              <tr>
                                <td className="py-1 text-right font-extrabold">Anggaran Sekarang</td>
                                <td className="py-1 text-right font-extrabold tabular-nums">{formatRupiah(k.anggaranKegiatan)}</td>
                              </tr>
                              <tr>
                                <td className="py-1 text-right text-[#5F7166]">Terpakai</td>
                                <td className="py-1 text-right tabular-nums">{formatRupiah(k.totalTerpakaiKegiatan)}</td>
                              </tr>
                              <tr>
                                <td className="py-1 text-right font-semibold text-[#0B6B4F]">Sisa</td>
                                <td className="py-1 text-right font-semibold tabular-nums text-[#0B6B4F]">{formatRupiah(k.sisaAnggaranKegiatan)}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                        {pagu.statusPagu === "Disetujui" && k.idKegiatan ? (
                          <Link href={`/waka/pagu?tambahan=${k.idKegiatan}`}
                            className="mt-3 inline-block rounded-lg bg-[#0B6B4F] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#084C39]">
                            Ajukan Tambahan Anggaran
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
          {kegiatan.length > 0 ? (
            <tr className="bg-[#E6F4EC] font-extrabold">
              <td>Total</td>
              <td />
              <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(totalAwal)}</td>
              <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(totalSekarang)}</td>
              <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(totalTerpakaiKegiatan)}</td>
              <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(totalSisaKegiatan)}</td>
            </tr>
          ) : null}
        </Tabel>
      </Kartu>

      <Kartu>
        <JudulKartu judul="Pengajuan Menunggu Verifikasi"
          keterangan={`Daftar pengajuan RAB Bidang ${namaBidang} yang memerlukan pemeriksaan Waka ${namaBidang} — ${labelSumberPengajuan(sumberPengajuan)}`} />
        <Tabel kolom={["Kode RAB", "Judul Kegiatan", "Pengaju", "Tanggal Pengajuan", "Total Biaya", "Status", "Aksi"]}>
          {menunggu.length === 0 ? (
            <BarisKosong kolom={7} pesan={sumberPengajuan === "memuat" ? "Memuat pengajuan…" : "Tidak ada pengajuan yang menunggu verifikasi."} />
          ) : null}
          {menunggu.map((r) => (
            <tr key={r.idRAB}>
              <td className="whitespace-nowrap font-semibold text-[#0B6B4F]">{r.kodeRAB}</td>
              <td className="font-semibold text-[#0F2E24]">{r.judulKegiatan}</td>
              <td>{r.pengaju}</td>
              <td className="whitespace-nowrap">{formatTanggal(r.tanggalPengajuan)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatRupiah(r.totalBiaya)}</td>
              <td><BadgeStatus status={r.status} /></td>
              <td>
                <Link href={`/waka/verifikasi?id=${r.idRAB}`}
                  className="inline-flex min-h-[44px] items-center rounded-lg bg-[#0B6B4F] px-3 py-2 text-xs font-bold text-white hover:bg-[#084C39]">
                  Periksa
                </Link>
              </td>
            </tr>
          ))}
        </Tabel>
      </Kartu>
    </AppShell>
  );
}
