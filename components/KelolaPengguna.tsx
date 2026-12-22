"use client";

import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import { Ikon } from "@/components/icons";
import {
  BadgeAktif, BarisKosong, CariFilter, JudulKartu, Kartu, PesanError, PesanSukses,
  PilihFilter, Tabel, kelasInput, kelasLabel, kelasTombolKedua, kelasTombolUtama,
} from "@/components/ui";
import { DAFTAR_BIDANG } from "@/lib/data";
import { ambilProfilLogin, periksaSesiLogin } from "@/lib/auth";
import {
  ambilPengguna, gantiUsernamePengguna, labelSumberPengguna, resetKataSandiPengguna,
  tambahPenggunaBaru, ubahAktifPengguna, ubahProfilPengguna,
  type SumberDataPengguna,
} from "@/lib/data-pengguna";
import type { Bidang, Pengguna, Role } from "@/lib/types";

const DAFTAR_ROLE: Role[] = ["Admin", "Bendahara", "Waka", "Staf/Guru", "Kepala Sekolah"];
const ROLE_DIKELOLA: Role[] = ["Bendahara", "Waka", "Staf/Guru", "Kepala Sekolah"];
const akunAdmin = (r: Role) => r === "Admin";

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

  const muatUlangDaftar = async () => {
    const hasilDb = await ambilPengguna();
    setDaftar(hasilDb.daftar);
    setSumber(hasilDb.sumber);
  };
  useEffect(() => {
    void muatUlangDaftar();
    setUsernameSaya(ambilProfilLogin()?.username ?? null);
    void periksaSesiLogin().then((profil) => {
      if (profil) setUsernameSaya(profil.username);
    });
  }, []);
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

  const kosongkanForm = () => {
    setForm({ nama: "", nip: "", nbm: "", username: "", role: "Staf/Guru", bidang: "Humas", sandi: "", konfirmasi: "" });
    setEditId(null);
    setUsernameAwal("");
    setTampilForm(false);
  };

  const mulaiEdit = (u: Pengguna, fokusSandi = false) => {
    setPesan(null);
    setPesanError(null);
    setEditId(u.idPengguna);
    setUsernameAwal(u.username);
    setForm({
      nama: u.nama, nip: u.nip === "-" ? "" : u.nip, nbm: u.nbm === "-" ? "" : u.nbm,
      username: u.username, role: u.role, bidang: u.bidang ?? "Humas",
      sandi: "", konfirmasi: "",
    });
    setTampilForm(true);
    if (fokusSandi) {
      setPesan(`Isi Kata Sandi Baru untuk ${u.nama}, lalu klik Simpan Pengguna. Kosongkan bila kata sandinya tidak diganti.`);
    }
  };

  const tambah = async () => {
    setPesan(null);
    setPesanError(null);
    if (!form.nama.trim() || !form.username.trim()) { setPesanError("Nama dan username wajib diisi."); return; }
    const usernameBaru = form.username.trim().toLowerCase().replace(/@muti-rab\.local$/, "");
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(usernameBaru)) {
      setPesanError("Username hanya boleh huruf kecil, angka, titik, garis bawah, dan tanda hubung, tanpa spasi. Contoh: rina.guru");
      return;
    }
    if (daftar.some((u) => u.username.toLowerCase() === usernameBaru && u.idPengguna !== editId)) {
      setPesanError("Username sudah dipakai pengguna lain.");
      return;
    }
    const sandiDiisi = form.sandi.length > 0 || form.konfirmasi.length > 0;
    if (editId === null || sandiDiisi) {
      if (!(form.sandi.length >= 8 && /[a-z]/.test(form.sandi) && /[A-Z]/.test(form.sandi) && /\d/.test(form.sandi))) {
        setPesanError("Kata sandi minimal 8 karakter dan wajib memuat huruf kecil, huruf besar, dan angka."); return;
      }
      if (form.sandi !== form.konfirmasi) { setPesanError("Konfirmasi kata sandi tidak sama, periksa lagi ya."); return; }
    }
    if (sumber !== "supabase") {
      setPesanError("Data pengguna asli belum terbaca dari database, perubahan belum bisa disimpan. Pastikan Anda masuk sebagai Admin dan tabel pengguna sudah diekspos di Data API.");
      return;
    }
    setMenyimpan(true);
    try {
      if (editId !== null) {
        const pesanBagian: string[] = [];
        if (usernameBaru !== usernameAwal.toLowerCase()) {
          const hasilUsername = await gantiUsernamePengguna(editId, usernameBaru);
          if (!hasilUsername.berhasil) { setPesanError(hasilUsername.pesan); return; }
          pesanBagian.push(hasilUsername.pesan);
          if (usernameAwal === usernameSaya) setUsernameSaya(usernameBaru);
        }
        const hasilProfil = await ubahProfilPengguna(editId, {
          nama: form.nama, nip: form.nip, nbm: form.nbm,
          role: form.role, bidang: form.role === "Waka" ? form.bidang : null,
        });
        if (!hasilProfil.berhasil) {
          setPesanError([...pesanBagian, hasilProfil.pesan].join(" "));
          return;
        }
        pesanBagian.push(hasilProfil.pesan);
        if (sandiDiisi) {
          const hasilReset = await resetKataSandiPengguna(editId, form.sandi);
          if (!hasilReset.berhasil) {
            setPesanError([...pesanBagian, hasilReset.pesan].join(" "));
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
      kosongkanForm();
      await muatUlangDaftar();
    } finally {
      setMenyimpan(false);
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
    if (!window.confirm(`${u.isAktif ? "Nonaktifkan" : "Aktifkan"} akun ${u.nama}? Sesi berjalannya akan dicabut.`)) return;
    setMenyimpan(true);
    const hasil = await ubahAktifPengguna(u);
    setMenyimpan(false);
    if (!hasil.berhasil) { setPesanError(hasil.pesan); return; }
    setPesan(hasil.pesan);
    await muatUlangDaftar();
  };

  return (
    <AppShell peran="Admin" judul="Kelola Pengguna" breadcrumb="Beranda / Pengguna">
      <p className="-mt-2 text-sm text-[#5F7166]">{labelSumberPengguna(sumber)}; tambah, edit termasuk ganti username, reset kata sandi, dan aktif/nonaktif pengguna tersimpan ke database.</p>
      {pesan ? <PesanSukses pesan={pesan} /> : null}
      {pesanError ? <PesanError pesan={pesanError} /> : null}
      <Kartu>
        <JudulKartu judul="Daftar Pengguna" keterangan="Admin mengelola akun Bendahara, Waka, Staf/Guru, dan Kepala Sekolah. Akun Admin baru dibuat lewat Supabase agar kewenangan Admin tidak bertambah dari web."
          kanan={
            <button type="button" onClick={() => { if (tampilForm) kosongkanForm(); else { setEditId(null); setTampilForm(true); } }} disabled={sumber !== "supabase"} className={kelasTombolUtama}>
              <Ikon nama="plus" className="h-[18px] w-[18px]" /> Tambah Pengguna
            </button>
          } />

        {tampilForm ? (
          <div className="mb-5 rounded-2xl border border-[#DCE8DF] bg-[#F2F8F4] p-5">
            <h3 className="mb-4 text-[15px] font-bold text-[#0F2E24]">{editId !== null ? "Edit Pengguna" : "Tambah Pengguna Baru"}</h3>
            <div className="grid gap-4 md:grid-cols-3">
              <label className="block"><span className={kelasLabel}>Nama Lengkap</span>
                <input className={kelasInput} value={form.nama} placeholder="Contoh: Rina Marlina, S.Kom."
                  onChange={(e) => setForm({ ...form, nama: e.target.value })} /></label>
              <label className="block"><span className={kelasLabel}>NIP</span>
                <input className={kelasInput} value={form.nip} placeholder="Contoh: 19900317 201503 2 005"
                  onChange={(e) => setForm({ ...form, nip: e.target.value })} /></label>
              <label className="block"><span className={kelasLabel}>NBM</span>
                <input className={kelasInput} value={form.nbm} placeholder="Contoh: 1 245 810"
                  onChange={(e) => setForm({ ...form, nbm: e.target.value })} /></label>
              <label className="block"><span className={kelasLabel}>Username</span>
                <input className={kelasInput} value={form.username} placeholder="Contoh: rina.guru"
                  onChange={(e) => setForm({ ...form, username: e.target.value })} />
                {editId !== null ? (
                  <span className="mt-1.5 block text-xs leading-relaxed text-[#0B6B4F]">
                    Pengguna login memakai username baru setelah disimpan. Kata sandi dan riwayatnya tetap.
                  </span>
                ) : null}</label>
              <label className="block"><span className={kelasLabel}>Role</span>
                <select className={kelasInput} value={form.role}
                  disabled={akunAdmin(form.role)}
                  onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                  {(akunAdmin(form.role) ? [form.role] : ROLE_DIKELOLA)
                    .map((r) => <option key={r}>{r}</option>)}
                </select></label>
              <label className="block"><span className={kelasLabel}>Bidang / Waka Pembina</span>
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
              <label className="block"><span className={kelasLabel}>{editId !== null ? "Kata Sandi Baru" : "Kata Sandi Awal"}</span>
                <span className="relative block">
                  <input className={kelasInput} type={lihatSandi ? "text" : "password"} value={form.sandi}
                    placeholder={editId !== null ? "Kosongkan bila tidak diganti" : "Min. 8, huruf besar/kecil + angka"} autoComplete="new-password"
                    onChange={(e) => setForm({ ...form, sandi: e.target.value })} />
                  <button type="button" onClick={() => setLihatSandi((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#0B6B4F] hover:underline">
                    {lihatSandi ? "Sembunyi" : "Lihat"}
                  </button>
                </span>
                <span className="mt-1.5 block text-xs leading-relaxed text-[#5F7166]">
                  {editId !== null
                    ? "Reset untuk akun selain Admin; sesi lama dicabut dan kata sandi baru wajib diganti saat login."
                    : "Kata sandi awal wajib diganti sendiri oleh pengguna pada login pertama."}
                </span></label>
              <label className="block"><span className={kelasLabel}>Konfirmasi Kata Sandi</span>
                <span className="relative block">
                  <input className={kelasInput} type={lihatKonfirmasi ? "text" : "password"} value={form.konfirmasi}
                    placeholder="Ulangi kata sandi" autoComplete="new-password"
                    onChange={(e) => setForm({ ...form, konfirmasi: e.target.value })} />
                  <button type="button" onClick={() => setLihatKonfirmasi((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#0B6B4F] hover:underline">
                    {lihatKonfirmasi ? "Sembunyi" : "Lihat"}
                  </button>
                </span>
                {form.konfirmasi && form.sandi !== form.konfirmasi ? (
                  <span className="mt-1.5 block text-xs font-bold text-[#B91C1C]">Konfirmasi kata sandi tidak sama.</span>
                ) : form.konfirmasi ? (
                  <span className="mt-1.5 block text-xs font-bold text-[#0B6B4F]">Kata sandi cocok.</span>
                ) : null}</label>
            </div>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={tambah} disabled={menyimpan} className={kelasTombolUtama}>{menyimpan ? "Menyimpan…" : "Simpan Pengguna"}</button>
              <button type="button" onClick={kosongkanForm} className={kelasTombolKedua}>Batal</button>
            </div>
          </div>
        ) : null}

        <div className="mb-5 flex flex-wrap items-end gap-4">
          <CariFilter label="Cari Pengguna" nilai={cari} onChange={setCari} placeholder="Cari nama, NIP, NBM, atau username" />
          <PilihFilter label="Role" nilai={role} onChange={setRole} opsi={["Semua Role", ...DAFTAR_ROLE]} />
          <PilihFilter label="Bidang" nilai={bidang} onChange={setBidang} opsi={["Semua Bidang", ...DAFTAR_BIDANG]} />
        </div>

        <Tabel kolom={["Nama", "NIP", "NBM", "Username", "Role", "Bidang", "Status", "Aksi"]}>
          {hasil.length === 0 ? <BarisKosong kolom={8} /> : null}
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
                <span className="flex flex-wrap gap-1.5">
                  {(!akunAdmin(u.role) || u.username === usernameSaya) ? (
                    <button type="button" onClick={() => mulaiEdit(u)} disabled={sumber !== "supabase" || menyimpan}
                      className="rounded-lg bg-[#E6F4EC] px-2.5 py-1.5 text-xs font-bold text-[#0B6B4F] hover:bg-[#DDF0E6] disabled:opacity-50">Edit</button>
                  ) : <span className="text-xs text-[#5F7166]">Admin lain</span>}
                  {!akunAdmin(u.role) ? (
                    <button type="button" onClick={() => mulaiEdit(u, true)} disabled={sumber !== "supabase" || menyimpan}
                      className="whitespace-nowrap rounded-lg bg-[#FEF3C7] px-2.5 py-1.5 text-xs font-bold text-[#B45309] hover:bg-[#FDE68A] disabled:opacity-50">Reset Kata Sandi</button>
                  ) : null}
                  <button type="button" onClick={() => ubahAktif(u)}
                    disabled={menyimpan || sumber !== "supabase" || akunAdmin(u.role)}
                    title={u.username === usernameSaya
                      ? "Akun Anda sendiri tidak bisa dinonaktifkan"
                      : akunAdmin(u.role)
                        ? "Akun Admin tidak dinonaktifkan dari halaman ini"
                        : u.isAktif ? `Nonaktifkan akun ${u.nama}` : `Aktifkan akun ${u.nama}`}
                    className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-40 ${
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
        <p className="mt-3 text-[13px] text-[#5F7166]">Menampilkan {hasil.length} dari {daftar.length} pengguna.</p>
      </Kartu>
    </AppShell>
  );
}
