"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import { Ikon } from "@/components/icons";
import {
  JudulKartu, Kartu, PesanError, PesanSukses, Tabel,
  kelasInput, kelasLabel, kelasTombolKedua, kelasTombolUtama,
} from "@/components/ui";
import { DAFTAR_BIDANG, DAFTAR_KATEGORI, DAFTAR_KELOMPOK_ITEM, DAFTAR_UNIT_JURUSAN, TAHUN_ANGGARAN } from "@/lib/data";
import { labelSumberPagu, paguBidangDari } from "@/lib/data-pagu";
import { usePaguAnggaran } from "@/lib/use-pagu";
import { ambilSatuPengajuan, simpanPengajuan } from "@/lib/data-pengajuan";
import { formatRupiah } from "@/lib/format";
import {
  bilanganBulatPositifDariKetik, hitungSubtotal,
} from "@/lib/validasi";
import type { Bidang } from "@/lib/types";

interface ItemForm { id: number; kelompok: string; kelompokKustom: string; modeKetikKelompok: boolean; uraian: string; volume: number; satuan: string; hargaSatuan: number }

function kunciBaru(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`;
}
const sidikForm = (judul: string, bidang: string, unit: string,
  kategori: string, items: ItemForm[]) => JSON.stringify([
  judul.trim(), bidang, unit, kategori,
  items.map((i) => [namaKelompokEfektif(i), i.uraian.trim(),
    i.volume, i.satuan.trim(), i.hargaSatuan]),
]);

const namaKelompokEfektif = (i: ItemForm) =>
  i.modeKetikKelompok ? i.kelompokKustom.trim() || "Dan Lain-Lain" : i.kelompok;

// Form pengajuan baru mulai kosong: satu item kosong, tanpa judul
// atau rincian contoh yang bisa tidak sengaja diajukan ke database.
const ITEM_AWAL: ItemForm[] = [
  { id: 1, kelompok: "Bahan", kelompokKustom: "", modeKetikKelompok: false, uraian: "", volume: 1, satuan: "Paket", hargaSatuan: 0 },
];

export default function BuatPengajuan() {
  const [judul, setJudul] = useState("");
  const [bidang, setBidang] = useState<Bidang>("Humas");
  const [unitJurusan, setUnitJurusan] = useState(DAFTAR_UNIT_JURUSAN[6]);
  const [kategori, setKategori] = useState(DAFTAR_KATEGORI[1]);
  const [items, setItems] = useState<ItemForm[]>(ITEM_AWAL);
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [idEdit, setIdEdit] = useState<number | undefined>(undefined);
  const [kodeEdit, setKodeEdit] = useState<string | null>(null);
  const [siapForm, setSiapForm] = useState(false);
  const [gagalMuat, setGagalMuat] = useState(false);
  const [muatUlang, setMuatUlang] = useState(0);
  const simpanRef = useRef(false);
  const [tampilValidasi, setTampilValidasi] = useState(false);
  const snapshotAwalRef = useRef<string | null>(null);
  const kunciSimpanRef = useRef<{ sidik: string; kunci: string } | null>(null);
  const berhasilSimpanRef = useRef(false);
  const router = useRouter();

  // Mode edit: dibuka dari tombol Edit draft/revisi di daftar Pengajuan RAB
  // (/staf/buat?id=<id_rab>), isi form dimuat dari database.
  useEffect(() => {
    const mentah = new URLSearchParams(window.location.search).get("id");
    if (!mentah) {
      snapshotAwalRef.current = sidikForm("", "Humas",
        DAFTAR_UNIT_JURUSAN[6], DAFTAR_KATEGORI[1], ITEM_AWAL);
      setSiapForm(true); return;
    }
    const id = Number(mentah);
    if (!Number.isInteger(id) || id <= 0) {
      setPesanError("ID pengajuan tidak sah.");
      return;
    }
    let aktif = true;
    setGagalMuat(false);
    ambilSatuPengajuan(id).then((rab) => {
      if (!aktif) return;
      if (!rab) {
        setGagalMuat(true);
        setPesanError("Pengajuan yang mau diedit belum terbaca dari database, tidak ditemukan, atau bukan milik Anda. Form tetap terkunci; klik Coba Lagi.");
        return;
      }
      if (rab.status !== "Draft" && rab.status !== "Revisi") {
        setPesanError(
          rab.status === "Ditolak"
            ? `Pengajuan ${rab.kodeRAB} sudah ditolak dan tidak bisa diajukan ulang. Buat pengajuan baru. Catatan Waka: ${rab.catatanWaka}`
            : `Pengajuan ${rab.kodeRAB} berstatus ${rab.status} dan tidak bisa diubah lagi.`,
        );
        return;
      }
      if (rab.status === "Revisi") {
        setPesan(`Catatan Waka ${rab.bidang}: ${rab.catatanWaka} Perbaiki lalu ajukan ulang.`);
      }
      setIdEdit(rab.idRAB);
      setKodeEdit(rab.kodeRAB);
      setJudul(rab.judulKegiatan);
      setBidang(rab.bidang);
      setUnitJurusan(rab.unitJurusan);
      setKategori(rab.kategori);
      const itemsDimuat = rab.detail.map((d, i) => ({
        id: i + 1,
        kelompok: DAFTAR_KELOMPOK_ITEM.includes(d.kelompok) ? d.kelompok : "Dan Lain-Lain",
        kelompokKustom: DAFTAR_KELOMPOK_ITEM.includes(d.kelompok) ? "" : d.kelompok,
        modeKetikKelompok: !DAFTAR_KELOMPOK_ITEM.includes(d.kelompok),
        uraian: d.uraian, volume: d.volume, satuan: d.satuan, hargaSatuan: d.hargaSatuan,
      }));
      snapshotAwalRef.current = sidikForm(rab.judulKegiatan, rab.bidang,
        rab.unitJurusan, rab.kategori, itemsDimuat);
      setItems(itemsDimuat);
      setSiapForm(true);
    }).catch(() => {
      if (!aktif) return;
      setGagalMuat(true);
      setPesanError("Sambungan ke database terputus saat memuat pengajuan. Form tetap terkunci; klik Coba Lagi.");
    });
    return () => { aktif = false; };
  }, [muatUlang]);

  const kotor = siapForm && snapshotAwalRef.current !== null
    && sidikForm(judul, bidang, unitJurusan, kategori, items)
      !== snapshotAwalRef.current;
  useEffect(() => {
    if (!kotor) return;
    const cegah = (e: BeforeUnloadEvent) => {
      if (berhasilSimpanRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", cegah);
    return () => window.removeEventListener("beforeunload", cegah);
  }, [kotor]);

  const itemTidakValid = (i: ItemForm) =>
    !i.uraian.trim() || i.uraian.trim().length > 255
    || !i.satuan.trim() || i.satuan.trim().length > 40
    || namaKelompokEfektif(i).length > 120
    || (i.modeKetikKelompok && !i.kelompokKustom.trim())
    || !Number.isSafeInteger(i.volume) || i.volume <= 0
    || !Number.isSafeInteger(i.hargaSatuan) || i.hargaSatuan <= 0;

  const simpan = async (status: "draft" | "diajukan") => {
    if (!siapForm || simpanRef.current) return;
    setTampilValidasi(true);
    if (!judul.trim() || judul.trim().length > 255) {
      setPesanError("Judul kegiatan wajib diisi (maksimal 255 karakter)."); return;
    }
    // Baris kosong/tidak lengkap tidak dibuang diam-diam: sebutkan
    // nomor barisnya supaya guru melengkapi atau menghapusnya sendiri.
    const barisBermasalah = items
      .map((i, idx) => (itemTidakValid(i) ? idx + 1 : 0)).filter(Boolean);
    if (items.length === 0 || barisBermasalah.length > 0) {
      setPesanError(items.length === 0
        ? "Rincian item masih kosong. Tambahkan minimal satu item."
        : `Item baris ${barisBermasalah.join(", ")} belum lengkap: kelompok, uraian, dan satuan wajib diisi; volume dan harga satuan harus bilangan bulat positif. Lengkapi baris itu atau hapus dengan tombol Hapus.`);
      return;
    }
    const sidik = JSON.stringify([idEdit ?? null, status,
      sidikForm(judul, bidang, unitJurusan, kategori, items)]);
    if (kunciSimpanRef.current?.sidik !== sidik)
      kunciSimpanRef.current = { sidik, kunci: kunciBaru() };
    simpanRef.current = true;
    setMenyimpan(true);
    setPesan(null);
    setPesanError(null);
    const hasil = await simpanPengajuan({
      idRAB: idEdit,
      judulKegiatan: judul,
      unitJurusan,
      kategori,
      bidang,
      status,
      kunciIdempotensi: kunciSimpanRef.current.kunci,
      items: items.map((i) => ({
        kelompok: namaKelompokEfektif(i),
        uraian: i.uraian,
        volume: i.volume || 0,
        satuan: i.satuan,
        hargaSatuan: i.hargaSatuan || 0,
      })),
    });
    setMenyimpan(false);
    simpanRef.current = false;
    if (hasil.berhasil) {
      kunciSimpanRef.current = null; // rotasi sesudah sukses
      berhasilSimpanRef.current = true;
      snapshotAwalRef.current = sidikForm(
        judul, bidang, unitJurusan, kategori, items);
      router.push(`/staf/anggaran?tersimpan=${encodeURIComponent(hasil.pesan)}`);
    } else {
      setPesanError(hasil.pesan);
    }
  };

  const { daftar: daftarPagu, sumber: sumberPagu } = usePaguAnggaran();
  const pagu = paguBidangDari(daftarPagu, bidang, sumberPagu);
  const total = useMemo(
    () => items.reduce((s, i) => s + hitungSubtotal(i.volume || 0, i.hargaSatuan || 0), 0),
    [items],
  );
  const paguDisetujui = sumberPagu === "supabase"
    && pagu.statusPagu === "Disetujui" && pagu.idPagu !== 0;
  // Nominal pagu/terpakai/sisa bidang tujuan sengaja tidak dikirim
  // ke Guru (RPC mengembalikan nol), jadi form hanya memeriksa total
  // pengajuan sendiri. Batas pagu dan sisa pagu tetap divalidasi
  // internal oleh database saat pengajuan disimpan/diajukan, tanpa
  // menampilkan nominalnya ke Guru.
  const validasiDasar = total > 0
    ? { valid: true, pesan: null }
    : { valid: false, pesan: "Total biaya masih kosong. Isi rincian item terlebih dahulu." };
  const validasi = paguDisetujui ? validasiDasar : {
    valid: false,
    pesan: sumberPagu !== "supabase"
      ? "Status pagu bidang tujuan belum terbaca dari database, pengajuan belum bisa diajukan. Tunggu/memuat ulang, atau simpan sebagai draft."
      : `Pagu bidang ${bidang} belum disetujui Kepala Sekolah (status: ${pagu.statusPagu}), pengajuan belum bisa diajukan. Simpan sebagai draft dulu.`,
  };
  const subtotalKelompok = useMemo(() => {
    const hasil: { nama: string; subtotal: number }[] = [];
    for (const i of items) {
      const nama = namaKelompokEfektif(i);
      const ada = hasil.find((k) => k.nama === nama);
      const nilai = hitungSubtotal(i.volume || 0, i.hargaSatuan || 0);
      if (ada) ada.subtotal += nilai;
      else hasil.push({ nama, subtotal: nilai });
    }
    return hasil;
  }, [items]);

  const ubahItem = (id: number, field: keyof ItemForm, nilai: string | boolean) => {
    // Volume/harga: hanya bilangan bulat positif; kosong tetap kosong
    // (0 di state, tampil kosong), ketikan desimal/eksponen/tanda
    // ditolak dan nilai lama dipertahankan.
    if ((field === "volume" || field === "hargaSatuan")
        && typeof nilai === "string") {
      const angka = bilanganBulatPositifDariKetik(nilai);
      if (angka === null) return;
      setItems((daftar) => daftar.map((i) =>
        i.id === id ? { ...i, [field]: angka } : i));
      return;
    }
    setItems((daftar) =>
      daftar.map((i) => (i.id === id ? { ...i, [field]: nilai } : i)),
    );
  };

  const tambahItem = () =>
    setItems((daftar) => [
      ...daftar,
      { id: Math.max(0, ...daftar.map((i) => i.id)) + 1, kelompok: "Bahan", kelompokKustom: "", modeKetikKelompok: false, uraian: "", volume: 1, satuan: "Paket", hargaSatuan: 0 },
    ]);

  const hapusItem = (id: number) => {
    const item = items.find((i) => i.id === id);
    const terisi = item && (item.uraian.trim() || item.hargaSatuan > 0
      || item.kelompokKustom.trim());
    if (terisi && !window.confirm(
      `Hapus item "${item.uraian.trim() || "tanpa uraian"}" dari pengajuan?`)) return;
    setItems((daftar) => daftar.filter((i) => i.id !== id));
  };

  const pilihKelompok = (id: number, nilai: string) =>
    setItems((daftar) => daftar.map((i) => i.id === id
      ? nilai === "Dan Lain-Lain"
        ? { ...i, kelompok: nilai, kelompokKustom: "", modeKetikKelompok: true }
        : { ...i, kelompok: nilai, modeKetikKelompok: false }
      : i));

  const kembaliPilihKelompok = (id: number) =>
    setItems((daftar) => daftar.map((i) => i.id === id
      ? { ...i, kelompok: "Dan Lain-Lain", modeKetikKelompok: false }
      : i));

  return (
    <AppShell peran="Staf/Guru" judul="Buat Pengajuan RAB" breadcrumb="Beranda / Pengajuan RAB / Buat Pengajuan">
      {pesan ? <PesanSukses pesan={pesan} /> : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}
      {!siapForm && !gagalMuat ? <p className="rounded-xl bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]">Memuat pengajuan yang diedit… form dikunci sampai data selesai dimuat.</p> : null}
      {!siapForm && gagalMuat ? (
        <div className="rounded-xl bg-[#FEE2E2] px-4 py-3 text-sm font-semibold text-[#991B1B]" role="alert">
          <p>Pengajuan belum terbaca, form tetap terkunci agar isian kosong tidak menimpa data.</p>
          <button type="button" onClick={() => { setPesanError(null); setMuatUlang((n) => n + 1); }}
            className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-white px-4 py-2 text-[13px] font-bold text-[#991B1B] ring-1 ring-[#FCA5A5] hover:bg-[#FEF2F2]">
            <Ikon nama="refresh" className="h-4 w-4" /> Coba Lagi Muat Pengajuan
          </button>
        </div>
      ) : null}

      <fieldset disabled={!siapForm || menyimpan} className="min-w-0 space-y-4 sm:space-y-6">
      <Kartu>
        <JudulKartu judul="Informasi Pengajuan RAB"
          keterangan={kodeEdit ? `Mengedit pengajuan ${kodeEdit} dari database. Simpan sebagai draft atau ajukan ulang ke Waka tujuan.` : "Lengkapi data kegiatan dan pilih bidang tujuan sebelum menyusun rincian item anggaran."} />
        <div className="grid gap-4 md:grid-cols-3">
          <label className="block md:col-span-1">
            <span className={kelasLabel}>Judul Kegiatan</span>
            <input className={kelasInput} value={judul} maxLength={255}
              aria-invalid={tampilValidasi && !judul.trim()}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Tulis judul kegiatan yang diajukan" />
          </label>
          <label className="block">
            <span className={kelasLabel}>Tahun Anggaran</span>
            <input className={kelasInput} value={TAHUN_ANGGARAN} readOnly
              aria-label="Tahun anggaran berjalan" />
          </label>
          <label className="block">
            <span className={kelasLabel}>Bidang / Waka Tujuan</span>
            <select className={kelasInput} value={bidang} onChange={(e) => setBidang(e.target.value as Bidang)}>
              {DAFTAR_BIDANG.map((b) => <option key={b}>{b}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={kelasLabel}>Unit / Jurusan</span>
            <select className={kelasInput} value={unitJurusan} onChange={(e) => setUnitJurusan(e.target.value)}>
              {DAFTAR_UNIT_JURUSAN.map((u) => <option key={u}>{u}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={kelasLabel}>Kategori</span>
            <select className={kelasInput} value={kategori} onChange={(e) => setKategori(e.target.value)}>
              {DAFTAR_KATEGORI.map((k) => <option key={k}>{k}</option>)}
            </select>
          </label>
        </div>

        <div className="mt-5 grid gap-4 rounded-2xl border border-[#BFE6D2] bg-[#E6F4EC] p-5 sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#0B6B4F]">Bidang Tujuan: {bidang}</p>
            <p className="mt-1 text-[13px] text-[#5F7166]">Tahun Anggaran {TAHUN_ANGGARAN} — {labelSumberPagu(sumberPagu)}</p>
            {sumberPagu !== "supabase" ? (
              <p className="mt-1 text-[13px] font-semibold text-[#B45309]">
                {sumberPagu === "memuat"
                  ? "Memuat status pagu bidang tujuan dari database…"
                  : "Status pagu bidang tujuan belum terbaca dari database; Ajukan RAB dinonaktifkan sampai terbaca."}
              </p>
            ) : !paguDisetujui ? (
              <p className="mt-1 text-[13px] font-semibold text-[#B45309]">Pagu bidang {bidang} belum disetujui Kepala Sekolah (status: {pagu.statusPagu}), pengajuan ke bidang ini belum bisa diajukan; simpan sebagai draft dulu.</p>
            ) : (
              <p className="mt-1 text-[13px] text-[#5F7166]">
                Bidang ini bisa menerima pengajuan RAB.
                Total pengajuan ini {formatRupiah(total)}.
              </p>
            )}
          </div>
          <div>
            <p className="text-xs font-semibold text-[#5F7166]">Status Bidang Tujuan</p>
            <p className={`mt-1 inline-block rounded-lg px-2.5 py-1.5 text-sm font-bold ${paguDisetujui ? "bg-[#15803D] text-white" : "bg-[#FEF3C7] text-[#92400E]"}`}>
              {paguDisetujui ? `Bisa Diajukan ke Waka ${bidang}`
                : sumberPagu !== "supabase" ? "Status Pagu Belum Terbaca"
                : `Belum Bisa Diajukan (Pagu ${pagu.statusPagu})`}
            </p>
          </div>
        </div>
      </Kartu>

      <Kartu>
        <JudulKartu judul="Rincian Item Pengajuan"
          keterangan="Ubah volume atau harga satuan untuk menghitung subtotal dan total biaya secara otomatis."
          kanan={
            <button type="button" onClick={tambahItem} className={`${kelasTombolKedua} w-full sm:w-auto`}>
              <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Item
            </button>
          } />
        <Tabel kolom={["No", "Kelompok", "Uraian", "Volume", "Satuan", "Harga Satuan", "Subtotal", "Hapus"]}>
          {items.length === 0 ? (
            <tr><td colSpan={8} className="py-6 text-center text-sm text-[#5F7166]">
              Belum ada item. Klik Tambah Item untuk menyusun rincian pengajuan.
            </td></tr>
          ) : null}
          {items.map((item, i) => (
            <tr key={item.id}>
              <td>{i + 1}</td>
              <td className="w-52">
                {item.modeKetikKelompok ? (
                  <div className="relative">
                    <input autoFocus className={`${kelasInput} border-dashed pr-10`} value={item.kelompokKustom}
                      maxLength={120} aria-invalid={tampilValidasi && !item.kelompokKustom.trim()}
                      placeholder="Ketik nama kelompok"
                      aria-label={`Nama kelompok item ${i + 1}`}
                      onChange={(e) => ubahItem(item.id, "kelompokKustom", e.target.value)} />
                    <button type="button" aria-label="Kembali ke pilihan kelompok" title="Kembali ke pilihan kelompok"
                      onClick={() => kembaliPilihKelompok(item.id)}
                      className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg font-bold text-[#0B6B4F] hover:bg-[#DDF0E6]">
                      ▾
                    </button>
                  </div>
                ) : (
                  <select className={kelasInput} value={item.kelompok}
                    aria-label={`Kelompok item ${i + 1}`}
                    onChange={(e) => pilihKelompok(item.id, e.target.value)}>
                    {DAFTAR_KELOMPOK_ITEM.map((k) => <option key={k}>{k}</option>)}
                  </select>
                )}
              </td>
              <td className="min-w-[200px]">
                <input className={kelasInput} value={item.uraian} placeholder="Uraian item"
                  aria-label={`Uraian item ${i + 1}`}
                  maxLength={255} aria-invalid={tampilValidasi && !item.uraian.trim()}
                  onChange={(e) => ubahItem(item.id, "uraian", e.target.value)} />
              </td>
              <td className="w-28">
                <input type="number" min={1} step={1} inputMode="numeric"
                  aria-label={`Volume item ${i + 1}`}
                  className={`${kelasInput} text-right`} value={item.volume || ""} placeholder="0"
                  aria-invalid={tampilValidasi && (!Number.isSafeInteger(item.volume) || item.volume <= 0)}
                  onChange={(e) => ubahItem(item.id, "volume", e.target.value)} />
              </td>
              <td className="w-32">
                <input className={kelasInput} value={item.satuan} maxLength={40}
                  aria-label={`Satuan item ${i + 1}`}
                  aria-invalid={tampilValidasi && !item.satuan.trim()}
                  onChange={(e) => ubahItem(item.id, "satuan", e.target.value)} />
              </td>
              <td className="w-40">
                <input type="number" min={1} step={1} inputMode="numeric"
                  aria-label={`Harga satuan item ${i + 1}`}
                  className={`${kelasInput} text-right`} value={item.hargaSatuan || ""} placeholder="0"
                  aria-invalid={tampilValidasi && (!Number.isSafeInteger(item.hargaSatuan) || item.hargaSatuan <= 0)}
                  onChange={(e) => ubahItem(item.id, "hargaSatuan", e.target.value)} />
              </td>
              <td className="whitespace-nowrap text-right font-bold tabular-nums">
                {formatRupiah(hitungSubtotal(item.volume || 0, item.hargaSatuan || 0))}
              </td>
              <td>
                <button type="button" aria-label={`Hapus item ${i + 1}`} onClick={() => hapusItem(item.id)}
                  className="rounded-lg bg-[#FEE2E2] p-2 text-[#B91C1C] hover:bg-[#FECACA]">
                  <Ikon nama="trash" className="h-4 w-4" />
                </button>
              </td>
            </tr>
          ))}
        </Tabel>
        {subtotalKelompok.length > 1 ? (
          <div className="mt-4 rounded-2xl border border-[#DCE8DF] bg-[#F2F8F4] p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-[#5F7166]">Subtotal per Kelompok</p>
            <ul className="mt-2 space-y-1 text-sm">
              {subtotalKelompok.map((k, i) => (
                <li key={k.nama} className="flex justify-between gap-4">
                  <span>{i + 1}. {k.nama}</span>
                  <b className="tabular-nums">{formatRupiah(k.subtotal)}</b>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-5 rounded-2xl bg-[#06392B] p-5 text-white">
          <p className="text-xs font-bold uppercase tracking-wide text-white/70">Total Biaya Pengajuan (Otomatis)</p>
          <p className="mt-1 text-[26px] font-extrabold tabular-nums">{formatRupiah(total)}</p>
        </div>

        {!validasi.valid && validasi.pesan ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-4 py-3 text-sm font-semibold text-[#92400E]" role="alert">
            <Ikon nama="clock" className="h-5 w-5 shrink-0" />
            {validasi.pesan}
          </div>
        ) : null}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-end [&>button]:w-full sm:[&>button]:w-auto">
          <button type="button" disabled={menyimpan || !siapForm} className={kelasTombolKedua}
            onClick={() => simpan("draft")}>
            {menyimpan ? "Menyimpan…" : "Simpan Draft"}
          </button>
          <button type="button" disabled={!validasi.valid || menyimpan || !siapForm} className={`${kelasTombolUtama} max-md:hidden`}
            onClick={() => simpan("diajukan")}>
            {menyimpan ? "Menyimpan…" : "Ajukan RAB"}
          </button>
        </div>
        <div className="bilah-total-form mt-4 md:hidden">
          <span>
            <span className="block text-[11px] font-bold uppercase tracking-wide text-[#5F7166]">Total Biaya</span>
            <span className="block text-lg font-extrabold tabular-nums text-[#06392B]">{formatRupiah(total)}</span>
          </span>
          <button type="button" disabled={!validasi.valid || menyimpan || !siapForm} className={kelasTombolUtama}
            onClick={() => simpan("diajukan")}>
            {menyimpan ? "Menyimpan…" : "Ajukan RAB"}
          </button>
        </div>
      </Kartu>
      </fieldset>
    </AppShell>
  );
}
