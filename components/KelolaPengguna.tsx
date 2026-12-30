"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import { Ikon } from "@/components/icons";
import {
  BadgeAktif, BarisKosong, CariFilter, DialogKonfirmasi, JudulKartu, Kartu,
  FilterLembar, PesanError, PesanSukses, PilihFilter, Tabel, kelasInput, kelasLabel,
  kelasTombolKedua, kelasTombolUtama,
} from "@/components/ui";
import { DAFTAR_BIDANG } from "@/lib/data";
import { ambilProfilLogin, ambilTokenAksesSegarTerkoordinasi, periksaSesiLogin } from "@/lib/auth";
import {
  ambilPengguna, gantiUsernamePengguna, labelSumberPengguna, resetKataSandiPengguna,
  tambahPenggunaBaru, type SumberDataPengguna,
} from "@/lib/data-pengguna";
import { roleDbDariPeran } from "@/lib/auth-logika";
import { supabase } from "@/lib/supabase";
import {
  sandiPenggunaValid, usernamePenggunaValid,
} from "@/lib/validasi";
import type { Bidang, Pengguna, Role } from "@/lib/types";

const DAFTAR_ROLE: Role[] = ["Admin", "Bendahara", "Waka", "Staf/Guru", "Kepala Sekolah"];
const ROLE_DIKELOLA: Role[] = ["Bendahara", "Waka", "Staf/Guru", "Kepala Sekolah"];
const akunAdmin = (r: Role) => r === "Admin";

/** Nilai lama saat form edit dibuka, dikirim sebagai "expected" agar
 *  server menolak menyimpan bila data sudah diubah Admin lain. */
interface ProfilAwal {
  nama: string; nip: string | null; nbm: string | null;
  username: string; role: Role; bidang: Bidang | null; isAktif: boolean;
}

/**
 * Panggilan API pengguna khusus aksi yang membawa nilai "expected"
 * (ubah-profil dan ubah-aktif); lib/data-pengguna belum meneruskan
 * field itu. Aksi lain tetap memakai fungsi lib seperti sebelumnya.
 */
async function panggilApiDenganExpected(
  isi: Record<string, unknown>,
): Promise<{ berhasil: boolean; pesan: string }> {
  if (!supabase) {
    return { berhasil: false,
      pesan: "Sambungan ke database belum terpasang. Muat ulang halaman ini, lalu coba lagi." };
  }
  try {
    const token = await ambilTokenAksesSegarTerkoordinasi();
    if (!token) {
      return { berhasil: false,
        pesan: "Sesi login sudah berakhir. Keluar lalu masuk lagi sebagai Admin." };
    }
    const jawaban = await fetch("/api/pengguna", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(isi),
    });
    const data = (await jawaban.json().catch(() => null)) as { pesan?: string } | null;
    if (!jawaban.ok) {
      return { berhasil: false,
        pesan: data?.pesan ?? "Permintaan ke server gagal. Coba lagi sebentar lagi." };
    }
    return { berhasil: true, pesan: data?.pesan ?? "Berhasil." };
  } catch {
    return { berhasil: false,
      pesan: "Sambungan ke server terputus. Periksa koneksi internet, lalu coba lagi." };
  }
}

export default function KelolaPengguna() {
  const [daftar, setDaftar] = useState<Pengguna[]>([]);
  const [cari, setCari] = useState("");
  const [role, setRole] = useState("Semua Role");
  const [bidang, setBidang] = useState("Semua Bidang");
  const [tampilForm, setTampilForm] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [sumber, setSumber] = useState<SumberDataPengguna>("memuat");
  const [menyimpan, setMenyimpan] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [usernameAwal, setUsernameAwal] = useState("");
  const [usernameSaya, setUsernameSaya] = useState<string | null>(null);
  const [profilAwal, setProfilAwal] = useState<ProfilAwal | null>(null);
  const [konfirmasi, setKonfirmasi] = useState<
    | { jenis: "simpan" }
    | { jenis: "aktif"; pengguna: Pengguna }
    | null>(null);
  const sedangMuat = useRef(false);
  const sumberRef = useRef<SumberDataPengguna>("memuat");
  const menyimpanRef = useRef(false);
  const aksiAwalDiproses = useRef(false);
  const refNama = useRef<HTMLInputElement>(null);
  const refSandi = useRef<HTMLInputElement>(null);

  const muatUlangDaftar = useCallback(async () => {
    if (sedangMuat.current) return;
    sedangMuat.current = true;
    try {
      const hasilDb = await ambilPengguna();
      if (hasilDb.sumber !== "supabase") {
        // Refresh gagal: daftar lama yang sudah terbaca dipertahankan
        // (sumber tetap supabase agar form/aksi tidak ikut terkunci),
        // hanya beri tahu Admin. Muat pertama yang gagal tetap dummy.
        if (sumberRef.current === "supabase") {
          setPesanError("Daftar pengguna gagal dimuat ulang; daftar terakhir yang terbaca tetap ditampilkan. Periksa sambungan, lalu coba lagi.");
        } else {
          sumberRef.current = hasilDb.sumber;
          setSumber(hasilDb.sumber);
        }
        return;
      }
      setDaftar(hasilDb.daftar);
      sumberRef.current = hasilDb.sumber;
      setSumber(hasilDb.sumber);
    } finally {
      sedangMuat.current = false;
    }
  }, []);
  useEffect(() => {
    void muatUlangDaftar();
    setUsernameSaya(ambilProfilLogin()?.username ?? null);
    void periksaSesiLogin().then((profil) => {
      if (profil) setUsernameSaya(profil.username);
    });
    // Segarkan daftar saat Admin kembali ke tab ini (mis. sesudah
    // mengubah pengguna di tab lain), tanpa mengutak-atik form yang
    // sedang diisi dan tanpa mengganggu penyimpanan yang berjalan.
    const segarkan = () => { if (!menyimpanRef.current) void muatUlangDaftar(); };
    const saatTerlihat = () => {
      if (document.visibilityState === "visible") segarkan();
    };
    window.addEventListener("focus", segarkan);
    document.addEventListener("visibilitychange", saatTerlihat);
    return () => {
      window.removeEventListener("focus", segarkan);
      document.removeEventListener("visibilitychange", saatTerlihat);
    };
  }, [muatUlangDaftar]);
  const [form, setForm] = useState({ nama: "", nip: "", nbm: "", username: "", role: "Staf/Guru" as Role, bidang: "Humas" as Bidang, sandi: "", konfirmasi: "" });
  const [lihatSandi, setLihatSandi] = useState(false);
  const [lihatKonfirmasi, setLihatKonfirmasi] = useState(false);

  const hasil = useMemo(
    () =>
      daftar.filter(
        (u) =>
          (role === "Semua Role" || u.role === role) &&
          (bidang === "Semua Bidang" || u.bidang === bidang) &&
          (`${u.nama} ${u.nip} ${u.nbm} ${u.username}`.toLowerCase().includes(cari.toLowerCase())),
      ),
    [daftar, cari, role, bidang],
  );

  const formKotor = () => {
    if (editId !== null && profilAwal) {
      return form.nama !== profilAwal.nama
        || (form.nip.trim() || null) !== profilAwal.nip
        || (form.nbm.trim() || null) !== profilAwal.nbm
        || form.username.trim().toLowerCase()
          .replace(/@muti-rab\.local$/, "")
          !== profilAwal.username.toLowerCase()
        || form.role !== profilAwal.role
        || (form.role === "Waka" ? form.bidang : null) !== profilAwal.bidang
        || form.sandi.length > 0 || form.konfirmasi.length > 0;
    }
    return Boolean(form.nama.trim() || form.nip.trim() || form.nbm.trim()
      || form.username.trim() || form.sandi || form.konfirmasi
      || form.role !== "Staf/Guru");
  };
  const konfirmasiBuangForm = () => !tampilForm || !formKotor()
    || window.confirm("Form pengguna belum tersimpan. Buang isian ini?");
  const kosongkanForm = (paksa = false) => {
    if (!paksa && !konfirmasiBuangForm()) return;
    setForm({ nama: "", nip: "", nbm: "", username: "", role: "Staf/Guru", bidang: "Humas", sandi: "", konfirmasi: "" });
    setEditId(null);
    setUsernameAwal("");
    setProfilAwal(null);
    setTampilForm(false);
  };

  const mulaiEdit = (u: Pengguna, fokusSandi = false) => {
    if (menyimpanRef.current) return;
    if (!konfirmasiBuangForm()) return;
    setPesan(null);
    setPesanError(null);
    setEditId(u.idPengguna);
    setUsernameAwal(u.username);
    setProfilAwal({
      nama: u.nama, nip: u.nip === "-" ? null : u.nip,
      nbm: u.nbm === "-" ? null : u.nbm, username: u.username,
      role: u.role, bidang: u.bidang, isAktif: u.isAktif,
    });
    setForm({
      nama: u.nama, nip: u.nip === "-" ? "" : u.nip, nbm: u.nbm === "-" ? "" : u.nbm,
      username: u.username, role: u.role, bidang: u.bidang ?? "Humas",
      sandi: "", konfirmasi: "",
    });
    setTampilForm(true);
    if (fokusSandi) {
      setPesan(`Isi Kata Sandi Baru untuk ${u.nama}, lalu klik Simpan Pengguna. Kosongkan bila kata sandinya tidak diganti.`);
    }
    window.setTimeout(() => {
      (fokusSandi ? refSandi.current : refNama.current)?.focus();
      (fokusSandi ? refSandi.current : refNama.current)
        ?.scrollIntoView({ block: "center" });
    }, 50);
  };

  // Deep-link dari Dashboard Admin: ?aksi=tambah membuka form tambah,
  // ?aksi=reset meminta memilih pengguna (atau langsung membuka reset
  // bila ada &id=<idPengguna> / &pengguna=<username>). Dibaca dari
  // location agar tidak perlu Suspense boundary baru di halaman.
  useEffect(() => {
    if (aksiAwalDiproses.current || sumber === "memuat") return;
    const parameter = new URLSearchParams(window.location.search);
    const aksi = parameter.get("aksi");
    if (aksi !== "tambah" && aksi !== "reset") {
      aksiAwalDiproses.current = true;
      return;
    }
    if (sumber !== "supabase") {
      aksiAwalDiproses.current = true;
      setPesanError("Data pengguna belum bisa dibaca, jadi aksi dari Dashboard Admin belum dapat dibuka. Coba muat lagi.");
      return;
    }
    aksiAwalDiproses.current = true;
    if (aksi === "tambah") {
      setEditId(null);
      setProfilAwal(null);
      setTampilForm(true);
      window.setTimeout(() => refNama.current?.focus(), 50);
      return;
    }
    const idTarget = Number(parameter.get("id"));
    const usernameTarget = parameter.get("pengguna")?.toLowerCase();
    const target = daftar.find((u) =>
      (Number.isInteger(idTarget) && u.idPengguna === idTarget)
      || (usernameTarget && u.username.toLowerCase() === usernameTarget));
    if (target && !akunAdmin(target.role)) {
      mulaiEdit(target, true);
    } else if (target) {
      setPesanError("Kata sandi Admin tidak direset dari halaman ini. Gunakan Ganti Kata Sandi sendiri.");
    } else {
      setPesan("Pilih tombol Reset Kata Sandi pada baris pengguna yang kata sandinya akan direset.");
    }
  }, [sumber, daftar]);

  const perubahanSensitif = () => {
    if (editId === null || !profilAwal) return [];
    const daftarPerubahan: string[] = [];
    const usernameBaru = form.username.trim().toLowerCase()
      .replace(/@muti-rab\.local$/, "");
    if (usernameBaru !== profilAwal.username.toLowerCase())
      daftarPerubahan.push(`username diganti menjadi ${usernameBaru} dan sesi lama pengguna dicabut`);
    if (form.role !== profilAwal.role
        || (form.role === "Waka" ? form.bidang : null) !== profilAwal.bidang)
      daftarPerubahan.push("role/bidang diubah dan sesi lama pengguna dicabut");
    if (form.sandi.length > 0 || form.konfirmasi.length > 0)
      daftarPerubahan.push("kata sandi direset, sesi lama dicabut, dan kata sandi baru wajib diganti saat login");
    return daftarPerubahan;
  };

  const tambah = async (sudahDikonfirmasi = false) => {
    if (menyimpanRef.current) return;
    setPesan(null);
    setPesanError(null);
    if (!form.nama.trim() || form.nama.trim().length > 120) {
      setPesanError("Nama wajib diisi (maksimal 120 karakter)."); return;
    }
    if (form.nip.trim().length > 30) { setPesanError("NIP maksimal 30 karakter."); return; }
    if (form.nbm.trim().length > 30) { setPesanError("NBM maksimal 30 karakter."); return; }
    if (form.nip.trim() && form.nip.trim() !== "-"
        && !/^[0-9][0-9 .\-/]*$/.test(form.nip.trim())) {
      setPesanError("Format NIP tidak dikenal."); return;
    }
    if (form.nbm.trim() && form.nbm.trim() !== "-"
        && !/^[0-9][0-9 .\-/]*$/.test(form.nbm.trim())) {
      setPesanError("Format NBM tidak dikenal."); return;
    }
    const usernameBaru = form.username.trim().toLowerCase().replace(/@muti-rab\.local$/, "");
    if (!usernamePenggunaValid(usernameBaru)) {
      setPesanError("Username 2-60 karakter huruf kecil/angka/titik/garis bawah/tanda hubung, diawali dan diakhiri huruf atau angka. Contoh: rina.guru");
      return;
    }
    if (daftar.some((u) => u.username.toLowerCase() === usernameBaru && u.idPengguna !== editId)) {
      setPesanError("Username sudah dipakai pengguna lain.");
      return;
    }
    const sandiDiisi = form.sandi.length > 0 || form.konfirmasi.length > 0;
    if (editId === null || sandiDiisi) {
      if (!sandiPenggunaValid(form.sandi)) {
        setPesanError("Kata sandi 8-72 karakter dan wajib memuat huruf kecil, huruf besar, dan angka."); return;
      }
      if (form.sandi !== form.konfirmasi) { setPesanError("Konfirmasi kata sandi tidak sama, periksa lagi ya."); return; }
    }
    if (sumber !== "supabase") {
      setPesanError("Data pengguna asli belum terbaca dari database, perubahan belum bisa disimpan. Pastikan Anda masuk sebagai Admin, lalu coba muat lagi.");
      return;
    }
    // Aksi sensitif/destruktif selalu lewat dialog konfirmasi yang sama.
    if (!sudahDikonfirmasi && perubahanSensitif().length > 0) {
      setKonfirmasi({ jenis: "simpan" });
      return;
    }
    setMenyimpan(true);
    menyimpanRef.current = true;
    try {
      if (editId !== null) {
        const pesanBagian: string[] = [];
        if (usernameBaru !== usernameAwal.toLowerCase()) {
          const hasilUsername = await gantiUsernamePengguna(editId, usernameBaru);
          if (!hasilUsername.berhasil) {
            setPesanError(hasilUsername.pesan);
            await muatUlangDaftar();
            return;
          }
          pesanBagian.push(hasilUsername.pesan);
          // Langkah ini sudah tersimpan: perbarui snapshot agar retry
          // sesudah langkah berikutnya gagal tidak mengulang ganti
          // username (dan expected profil memakai username baru).
          setUsernameAwal(usernameBaru);
          setProfilAwal((lama) => lama
            ? { ...lama, username: usernameBaru } : lama);
          if (usernameAwal === usernameSaya) setUsernameSaya(usernameBaru);
        }
        const hasilProfil = await panggilApiDenganExpected({
          aksi: "ubah-profil", idPengguna: editId,
          nama: form.nama, nip: form.nip, nbm: form.nbm,
          role: roleDbDariPeran(form.role),
          bidang: form.role === "Waka" ? form.bidang : null,
          expected: profilAwal ? {
            nama: profilAwal.nama, nip: profilAwal.nip, nbm: profilAwal.nbm,
            // Username mungkin baru diganti pada langkah sebelumnya.
            username: usernameBaru,
            role: roleDbDariPeran(profilAwal.role), bidang: profilAwal.bidang,
          } : undefined,
        });
        if (!hasilProfil.berhasil) {
          setPesanError([...pesanBagian, hasilProfil.pesan].join(" "));
          await muatUlangDaftar();
          return;
        }
        pesanBagian.push(hasilProfil.pesan);
        // Profil sudah tersimpan: snapshot = nilai form sekarang,
        // retry hanya mengulang reset kata sandi bila itu yang gagal.
        setProfilAwal({
          nama: form.nama.trim(),
          nip: form.nip.trim() && form.nip.trim() !== "-" ? form.nip.trim() : null,
          nbm: form.nbm.trim() && form.nbm.trim() !== "-" ? form.nbm.trim() : null,
          username: usernameBaru, role: form.role,
          bidang: form.role === "Waka" ? form.bidang : null,
          isAktif: profilAwal?.isAktif ?? true,
        });
        if (sandiDiisi) {
          const hasilReset = await resetKataSandiPengguna(editId, form.sandi);
          if (!hasilReset.berhasil) {
            setPesanError([...pesanBagian, hasilReset.pesan].join(" "));
            await muatUlangDaftar();
            return;
          }
          pesanBagian.push(hasilReset.pesan);
        }
        setPesan(pesanBagian.join(" "));
      } else {
        const hasil = await tambahPenggunaBaru({
          nama: form.nama, nip: form.nip, nbm: form.nbm,
          username: usernameBaru,
          role: form.role, bidang: form.role === "Waka" ? form.bidang : null,
          kataSandiAwal: form.sandi,
        });
        if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
        setPesan(hasil.pesan);
      }
      kosongkanForm(true);
      await muatUlangDaftar();
    } finally {
      setMenyimpan(false);
      menyimpanRef.current = false;
    }
  };

  const ubahAktif = async (u: Pengguna) => {
    setPesan(null);
    setPesanError(null);
    if (u.username === usernameSaya) {
      setPesanError("Akun Anda sendiri tidak bisa dinonaktifkan dari halaman ini, supaya Admin tidak terkunci dari sistem.");
      return;
    }
    if (sumber !== "supabase") {
      setPesanError("Data pengguna asli belum terbaca dari database, perubahan belum bisa disimpan.");
      return;
    }
    setKonfirmasi({ jenis: "aktif", pengguna: u });
  };

  const jalankanUbahAktif = async (u: Pengguna) => {
    if (menyimpanRef.current) return;
    setKonfirmasi(null);
    setMenyimpan(true);
    menyimpanRef.current = true;
    try {
      const hasil = await panggilApiDenganExpected({
        aksi: "ubah-aktif", idPengguna: u.idPengguna,
        expectedIsAktif: u.isAktif,
      });
      if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
      setPesan(hasil.pesan);
    } finally {
      setMenyimpan(false);
      menyimpanRef.current = false;
      await muatUlangDaftar();
    }
  };

  return (
    <AppShell peran="Admin" judul="Kelola Pengguna" breadcrumb="Beranda / Pengguna">
      <p className="-mt-2 text-sm text-[#5F7166]" role="status" aria-live="polite">{labelSumberPengguna(sumber)}; tambah, edit termasuk ganti username, reset kata sandi, dan aktif/nonaktif pengguna tersimpan ke database.</p>
      {pesan ? <PesanSukses pesan={pesan} /> : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}
      {sumber === "dummy" ? (
        <button type="button" onClick={() => void muatUlangDaftar()} className={kelasTombolKedua}>
          Coba muat lagi
        </button>
      ) : null}
      <Kartu>
        <JudulKartu judul="Daftar Pengguna" keterangan="Admin mengelola akun Bendahara, Waka, Staf/Guru, dan Kepala Sekolah. Akun Admin baru dibuat lewat Supabase agar kewenangan Admin tidak bertambah dari web."
          kanan={
            <button type="button" onClick={() => { if (tampilForm) kosongkanForm(); else { setEditId(null); setUsernameAwal(""); setProfilAwal(null); setTampilForm(true); } }} disabled={sumber !== "supabase" || menyimpan} className={`${kelasTombolUtama} w-full sm:w-auto`}>
              <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Pengguna
            </button>
          } />

        {tampilForm ? (
          <div className="mb-5 rounded-2xl border border-[#DCE8DF] bg-[#F2F8F4] p-4 sm:p-5">
            <h3 className="mb-4 text-[15px] font-bold text-[#0F2E24]">{editId !== null ? "Edit Pengguna" : "Tambah Pengguna Baru"}</h3>
            <fieldset disabled={menyimpan} className="min-w-0">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <label className="block min-w-0"><span className={kelasLabel}>Nama Lengkap</span>
                <input ref={refNama} autoComplete="name" maxLength={120} className={kelasInput} value={form.nama} placeholder="Contoh: Rina Marlina, S.Kom."
                  onChange={(e) => setForm({ ...form, nama: e.target.value })} /></label>
              <label className="block min-w-0"><span className={kelasLabel}>NIP</span>
                <input className={kelasInput} maxLength={30} value={form.nip} placeholder="Contoh: 19900317 201503 2 005"
                  onChange={(e) => setForm({ ...form, nip: e.target.value })} /></label>
              <label className="block min-w-0"><span className={kelasLabel}>NBM</span>
                <input className={kelasInput} maxLength={30} value={form.nbm} placeholder="Contoh: 1 245 810"
                  onChange={(e) => setForm({ ...form, nbm: e.target.value })} /></label>
              <label className="block min-w-0"><span className={kelasLabel}>Username</span>
                <input autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={75} className={kelasInput} value={form.username} placeholder="Contoh: rina.guru"
                  onChange={(e) => setForm({ ...form, username: e.target.value })} />
                {editId !== null ? (
                  <span className="mt-1.5 block text-xs leading-relaxed text-[#0B6B4F]">
                    Pengguna login memakai username baru setelah disimpan. Kata sandi dan riwayatnya tetap.
                  </span>
                ) : null}</label>
              <label className="block min-w-0"><span className={kelasLabel}>Role</span>
                <select className={kelasInput} value={form.role}
                  disabled={akunAdmin(form.role)}
                  onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                  {(akunAdmin(form.role) ? [form.role] : ROLE_DIKELOLA)
                    .map((r) => <option key={r}>{r}</option>)}
                </select></label>
              <label className="block min-w-0"><span className={kelasLabel}>Bidang / Waka Pembina</span>
                <select className={kelasInput} value={form.bidang}
                  disabled={form.role !== "Waka"}
                  onChange={(e) => setForm({ ...form, bidang: e.target.value as Bidang })}>
                  {form.role !== "Waka" ? <option value={form.bidang}>{form.role === "Staf/Guru" || form.role === "Admin" ? "Tidak terikat bidang" : "Semua Bidang"}</option> : null}
                  {DAFTAR_BIDANG.map((b) => <option key={b}>{b}</option>)}
                </select>
                <span className="mt-1.5 block text-xs leading-relaxed text-[#5F7166]">
                  {form.role === "Waka"
                    ? "Bidang yang dipimpin Waka ini, ia hanya melihat dan memverifikasi pengajuan yang ditujukan ke bidangnya."
                    : form.role === "Staf/Guru"
                      ? "Staf/Guru bebas mengajukan RAB ke Waka mana pun, bidang tujuan dipilih saat membuat pengajuan."
                      : form.role === "Admin"
                        ? "Admin hanya mengelola akun, tidak terikat bidang dan tidak mengubah anggaran."
                        : "Bendahara dan Kepala Sekolah memantau semua bidang, jadi bidangnya tidak dipilih."}
                </span></label>
              <label className="block min-w-0"><span className={kelasLabel}>{editId !== null ? "Kata Sandi Baru" : "Kata Sandi Awal"}</span>
                <span className="relative block">
                  <input ref={refSandi} disabled={akunAdmin(form.role)} className={`${kelasInput} pr-24 disabled:opacity-60`} type={lihatSandi ? "text" : "password"} value={form.sandi}
                    placeholder={editId !== null ? "Kosongkan bila tidak diganti" : "8-72, huruf besar/kecil + angka"} autoComplete="new-password" maxLength={72}
                    onChange={(e) => setForm({ ...form, sandi: e.target.value })} />
                  <button type="button" aria-label={lihatSandi ? "Sembunyikan kata sandi" : "Lihat kata sandi"} aria-pressed={lihatSandi} onClick={() => setLihatSandi((v) => !v)}
                    className="absolute right-1 top-1/2 flex min-h-[40px] min-w-[64px] -translate-y-1/2 items-center justify-center rounded-lg px-2 text-xs font-bold text-[#0B6B4F] hover:bg-[#E6F4EC] hover:underline">
                    {lihatSandi ? "Sembunyi" : "Lihat"}
                  </button>
                </span>
                <span className="mt-1.5 block text-xs leading-relaxed text-[#5F7166]">
                  {akunAdmin(form.role)
                    ? "Kata sandi Admin diganti lewat menu Ganti Kata Sandi, bukan dari halaman ini."
                    : editId !== null
                      ? "Reset untuk akun selain Admin; sesi lama dicabut dan kata sandi baru wajib diganti saat login."
                      : "Kata sandi awal wajib diganti sendiri oleh pengguna pada login pertama."}
                </span></label>
              <label className="block min-w-0"><span className={kelasLabel}>Konfirmasi Kata Sandi</span>
                <span className="relative block">
                  <input disabled={akunAdmin(form.role)} className={`${kelasInput} pr-24 disabled:opacity-60`} type={lihatKonfirmasi ? "text" : "password"} value={form.konfirmasi}
                    placeholder="Ulangi kata sandi" autoComplete="new-password" maxLength={72}
                    onChange={(e) => setForm({ ...form, konfirmasi: e.target.value })} />
                  <button type="button" aria-label={lihatKonfirmasi ? "Sembunyikan konfirmasi kata sandi" : "Lihat konfirmasi kata sandi"} aria-pressed={lihatKonfirmasi} onClick={() => setLihatKonfirmasi((v) => !v)}
                    className="absolute right-1 top-1/2 flex min-h-[40px] min-w-[64px] -translate-y-1/2 items-center justify-center rounded-lg px-2 text-xs font-bold text-[#0B6B4F] hover:bg-[#E6F4EC] hover:underline">
                    {lihatKonfirmasi ? "Sembunyi" : "Lihat"}
                  </button>
                </span>
                {form.konfirmasi && form.sandi !== form.konfirmasi ? (
                  <span role="status" className="mt-1.5 block text-xs font-bold text-[#B91C1C]">Konfirmasi kata sandi tidak sama.</span>
                ) : form.konfirmasi ? (
                  <span role="status" className="mt-1.5 block text-xs font-bold text-[#0B6B4F]">Kata sandi cocok.</span>
                ) : null}</label>
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap [&>button]:w-full sm:[&>button]:w-auto">
              <button type="button" onClick={() => void tambah()} disabled={menyimpan} className={kelasTombolUtama}>{menyimpan ? "Menyimpan…" : "Simpan Pengguna"}</button>
              <button type="button" onClick={() => kosongkanForm()} className={kelasTombolKedua}>Batal</button>
            </div>
            </fieldset>
          </div>
        ) : null}

        <div className="mb-5">
          <CariFilter label="Cari Pengguna" nilai={cari} onChange={setCari} placeholder="Cari nama, NIP, NBM, atau username" />
          <div className="mt-3"><FilterLembar labelTombol="Filter Pengguna">
          <PilihFilter label="Role" nilai={role} onChange={setRole} opsi={["Semua Role", ...DAFTAR_ROLE]} />
          <PilihFilter label="Bidang" nilai={bidang} onChange={setBidang} opsi={["Semua Bidang", ...DAFTAR_BIDANG]} />
          </FilterLembar></div>
        </div>

        <Tabel caption="Daftar pengguna yang dikelola Admin"
          kolom={["Nama", "NIP", "NBM", "Username", "Role", "Bidang", "Status", "Aksi"]}>
          {sumber === "memuat" ? (
            <BarisKosong kolom={8} pesan="Memuat data pengguna…" />
          ) : sumber === "dummy" ? (
            <BarisKosong kolom={8} pesan="Data pengguna belum bisa dibaca. Periksa sambungan dan pastikan Anda masuk sebagai Admin, lalu coba muat lagi." />
          ) : daftar.length === 0 ? (
            <BarisKosong kolom={8} pesan="Belum ada pengguna yang tercatat. Klik Tambah Pengguna untuk membuat akun pertama." />
          ) : hasil.length === 0 ? (
            <BarisKosong kolom={8} pesan="Tidak ada pengguna yang cocok dengan pencarian/filter." />
          ) : null}
          {hasil.map((u) => (
            <tr key={u.idPengguna}>
              <td className="font-semibold text-[#0F2E24]">{u.nama}</td>
              <td className="whitespace-nowrap text-[13px]">{u.nip}</td>
              <td className="whitespace-nowrap text-[13px]">{u.nbm}</td>
              <td>{u.username}</td>
              <td>{u.role}</td>
              <td>{u.bidang ?? (u.role === "Staf/Guru" || u.role === "Admin" ? "Tidak terikat bidang" : "Semua Bidang")}</td>
              <td><BadgeAktif aktif={u.isAktif} /></td>
              <td>
                <span className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:gap-1.5 [&>button:last-child]:col-span-2 sm:[&>button:last-child]:col-span-1">
                  {(!akunAdmin(u.role) || u.username === usernameSaya) ? (
                    <button type="button" onClick={() => mulaiEdit(u)} disabled={sumber !== "supabase" || menyimpan}
                      aria-label={`Edit pengguna ${u.nama}`} className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#E6F4EC] px-3 py-2 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6] disabled:opacity-50">Edit</button>
                  ) : <span className="text-xs text-[#5F7166]">Admin lain</span>}
                  {!akunAdmin(u.role) ? (
                    <button type="button" onClick={() => mulaiEdit(u, true)} disabled={sumber !== "supabase" || menyimpan}
                      aria-label={`Reset kata sandi ${u.nama}`} className="inline-flex min-h-[40px] items-center justify-center whitespace-nowrap rounded-lg bg-[#FEF3C7] px-3 py-2 text-xs font-bold text-[#B45309] hover:bg-[#FDE68A] disabled:opacity-50">Reset Kata Sandi</button>
                  ) : null}
                  <button type="button" onClick={() => ubahAktif(u)}
                    disabled={menyimpan || sumber !== "supabase" || akunAdmin(u.role)}
                    title={u.username === usernameSaya
                      ? "Akun Anda sendiri tidak bisa dinonaktifkan"
                      : akunAdmin(u.role)
                        ? "Akun Admin tidak dinonaktifkan dari halaman ini"
                        : u.isAktif ? `Nonaktifkan akun ${u.nama}` : `Aktifkan akun ${u.nama}`}
                    className={`inline-flex min-h-[40px] items-center justify-center whitespace-nowrap rounded-lg px-3 py-2 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-40 ${
                      u.isAktif
                        ? "bg-[#FEE2E2] text-[#B91C1C] hover:bg-[#FECACA]"
                        : "bg-[#0B6B4F] text-white hover:bg-[#09573F]"}`}>
                    {u.isAktif ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                </span>
              </td>
            </tr>
          ))}
        </Tabel>
        <p className="mt-3 text-[13px] text-[#5F7166]" role="status" aria-live="polite">
          {sumber === "memuat"
            ? "Memuat daftar pengguna…"
            : sumber === "dummy"
              ? "Daftar pengguna belum dapat ditampilkan."
              : `Menampilkan ${hasil.length} dari ${daftar.length} pengguna.`}
        </p>
      </Kartu>
      <DialogKonfirmasi
        terbuka={konfirmasi !== null}
        judul={konfirmasi?.jenis === "aktif"
          ? `${konfirmasi.pengguna.isAktif ? "Nonaktifkan" : "Aktifkan"} akun ${konfirmasi.pengguna.nama}?`
          : "Simpan perubahan sensitif?"}
        pesan={konfirmasi?.jenis === "aktif"
          ? (konfirmasi.pengguna.isAktif
              ? "Pengguna tidak dapat masuk lagi dan sesi berjalannya dicabut. Riwayat RAB-nya tetap tersimpan dan akun dapat diaktifkan kembali."
              : "Pengguna dapat masuk kembali dengan username dan kata sandinya. Ia perlu login ulang.")
          : `Perubahan berikut akan disimpan: ${perubahanSensitif().join("; ")}. Lanjutkan?`}
        labelKonfirmasi={konfirmasi?.jenis === "aktif"
          ? (konfirmasi.pengguna.isAktif ? "Ya, nonaktifkan" : "Ya, aktifkan")
          : "Ya, simpan perubahan"}
        destruktif={konfirmasi?.jenis === "aktif"
          ? konfirmasi.pengguna.isAktif
          : perubahanSensitif().some((t) => t.includes("kata sandi direset"))}
        sibuk={menyimpan}
        onBatal={() => setKonfirmasi(null)}
        onKonfirmasi={() => {
          if (konfirmasi?.jenis === "aktif") void jalankanUbahAktif(konfirmasi.pengguna);
          else { setKonfirmasi(null); void tambah(true); }
        }} />
    </AppShell>
  );
}
