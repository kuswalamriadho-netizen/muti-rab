"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { gantiKataSandiSendiri, periksaSesiLogin, PESAN_SANDI_KUAT } from "@/lib/auth";

export default function GantiKataSandi() {
  const router = useRouter();
  const [siap, setSiap] = useState(false);
  const [lama, setLama] = useState("");
  const [baru, setBaru] = useState("");
  const [konfirmasi, setKonfirmasi] = useState("");
  const [pesan, setPesan] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  useEffect(() => {
    periksaSesiLogin().then((profil) => {
      if (!profil) router.replace("/");
      else setSiap(true);
    });
  }, [router]);
  const simpan = async () => {
    if (menyimpan) return;
    if (baru !== konfirmasi) { setPesan("Konfirmasi kata sandi baru tidak sama."); return; }
    setMenyimpan(true); setPesan(null);
    const hasil = await gantiKataSandiSendiri(lama, baru);
    setMenyimpan(false);
    if (!hasil.berhasil) { setPesan(hasil.pesan); return; }
    router.push(hasil.tujuan ?? "/");
  };
  const kelas = "w-full rounded-xl border border-[#DCE8DF] bg-[#EEF5F0] px-4 py-3";
  return (
    <main className="flex min-h-screen items-start justify-center bg-[#F2F8F4] p-4 pt-10 sm:items-center sm:p-6">
      <section className="w-full max-w-md rounded-3xl bg-white p-5 shadow-sm sm:p-8">
        <h1 className="text-2xl font-extrabold text-[#06392B]">Ganti Kata Sandi</h1>
        <p className="mt-2 text-sm text-[#5F7166]">
          Kata sandi awal/reset wajib diganti sendiri. {PESAN_SANDI_KUAT} Maksimal 72 karakter. Sesudah berhasil Anda masuk lagi dengan kata sandi baru.
        </p>
        {!siap ? <p className="mt-6">Memeriksa sesi…</p> : (
          <form className="mt-6 grid gap-4" onSubmit={(e) => { e.preventDefault(); void simpan(); }}>
            <label>Kata sandi lama<input required maxLength={72} type="password" autoComplete="current-password" aria-invalid={Boolean(pesan)} className={kelas} value={lama} onChange={(e) => setLama(e.target.value)} /></label>
            <label>Kata sandi baru<input required minLength={8} maxLength={72} type="password" autoComplete="new-password" aria-invalid={Boolean(pesan)} className={kelas} value={baru} onChange={(e) => setBaru(e.target.value)} /></label>
            <label>Konfirmasi kata sandi baru<input required minLength={8} maxLength={72} type="password" autoComplete="new-password" aria-invalid={Boolean(pesan)} className={kelas} value={konfirmasi} onChange={(e) => setKonfirmasi(e.target.value)} /></label>
            {pesan ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{pesan}</p> : null}
            <button type="submit" disabled={menyimpan}
              className="min-h-[50px] w-full rounded-xl bg-[#0B6B4F] px-4 py-3 font-bold text-white disabled:opacity-60">
              {menyimpan ? "Menyimpan…" : "Simpan Kata Sandi Baru"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
