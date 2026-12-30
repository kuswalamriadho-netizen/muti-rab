"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Ikon } from "@/components/icons";
import {
  gantiKataSandiSendiri, keluar, periksaSesiLoginHasil,
  PESAN_SANDI_KUAT, type ProfilLogin,
} from "@/lib/auth";
import {
  BATAS_GANGGUAN_GUARD_MS, tujuanDariRoleDb,
} from "@/lib/auth-logika";

type StatusHalaman = "memeriksa" | "siap" | "gangguan";

export default function GantiKataSandi() {
  const router = useRouter();
  const [status, setStatus] = useState<StatusHalaman>("memeriksa");
  const [profil, setProfil] = useState<ProfilLogin | null>(null);
  const [lama, setLama] = useState("");
  const [baru, setBaru] = useState("");
  const [konfirmasi, setKonfirmasi] = useState("");
  const [lihatSandi, setLihatSandi] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const refStatus = useRef<StatusHalaman>("memeriksa");

  const periksa = useCallback(() => {
    // Gangguan sambungan TIDAK mengarahkan ke halaman masuk:
    // sesi mungkin masih sah, tampilkan pesan + Coba Lagi.
    // Hanya sesi yang terbukti tidak sah yang kembali ke login.
    const timer = setTimeout(() => {
      if (refStatus.current === "memeriksa") {
        refStatus.current = "gangguan";
        setStatus("gangguan");
      }
    }, BATAS_GANGGUAN_GUARD_MS);
    periksaSesiLoginHasil()
      .then((hasil) => {
        if (hasil.status === "sah") {
          refStatus.current = "siap";
          setProfil(hasil.profil);
          setStatus("siap");
        } else if (hasil.status === "tidak-sah") {
          router.replace("/");
        } else {
          refStatus.current = "gangguan";
          setStatus("gangguan");
        }
      })
      .catch(() => {
        refStatus.current = "gangguan";
        setStatus("gangguan");
      })
      .finally(() => clearTimeout(timer));
  }, [router]);
  useEffect(periksa, [periksa]);

  const cobaLagi = () => {
    refStatus.current = "memeriksa";
    setStatus("memeriksa");
    periksa();
  };

  const kembali = async () => {
    if (menyimpan) return;
    if (profil?.wajibGantiSandi) {
      // Sandi awal wajib diganti: Kembali berarti keluar ke
      // halaman masuk, dashboard akan mengembalikan ke sini.
      await keluar(true);
      router.replace("/");
      return;
    }
    router.push(profil ? tujuanDariRoleDb(profil.role) : "/");
  };

  const simpan = async () => {
    if (menyimpan) return;
    if (baru !== konfirmasi) {
      setPesan("Konfirmasi kata sandi baru tidak sama.");
      return;
    }
    setMenyimpan(true);
    setPesan(null);
    setPesanSukses(null);
    try {
      const hasil = await gantiKataSandiSendiri(lama, baru);
      if (!hasil.berhasil) {
        setPesan(hasil.pesan);
        return;
      }
      if (hasil.keluarGagal) {
        // Sandi sudah diganti, keluar otomatis yang gagal:
        // jangan arahkan diam-diam, beri jalan masuk lagi.
        setPesanSukses(hasil.pesan);
        return;
      }
      router.push(hasil.tujuan ?? "/");
    } catch {
      setPesan(
        "Sambungan ke server terputus. Periksa koneksi lalu coba lagi.");
    } finally {
      setMenyimpan(false);
    }
  };

  const kelasIsian =
    "mt-1.5 block h-[50px] w-full rounded-xl border border-[#DCE8DF] "
    + "bg-[#EEF5F0] px-4 pr-12 text-base outline-none "
    + "focus:border-[#0B6B4F] focus:ring-2 focus:ring-[#0B6B4F]/25 sm:text-sm";
  const isianSandi = (
    label: string, nilai: string, ubah: (v: string) => void,
    autoComplete: string, minLength?: number,
  ) => (
    <label className="block text-sm font-semibold text-[#0F2E24]">
      {label}
      <span className="relative block">
        <input required minLength={minLength} maxLength={72}
          type={lihatSandi ? "text" : "password"}
          autoComplete={autoComplete} aria-label={label}
          aria-invalid={Boolean(pesan)} className={kelasIsian}
          value={nilai}
          onChange={(e) => { ubah(e.target.value); setPesan(null); }} />
        <button type="button"
          aria-label={lihatSandi
            ? `Sembunyikan ${label.toLowerCase()}`
            : `Lihat ${label.toLowerCase()}`}
          aria-pressed={lihatSandi}
          onClick={() => setLihatSandi((v) => !v)}
          className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#5F7166] hover:text-[#0B6B4F]">
          <Ikon nama="eye" className="h-5 w-5" />
        </button>
      </span>
    </label>
  );

  return (
    <main className="flex min-h-dvh items-start justify-center bg-[#F2F8F4] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))] sm:items-center sm:p-6">
      <section className="w-full max-w-md rounded-3xl bg-white p-5 shadow-sm sm:p-8">
        <h1 className="text-2xl font-extrabold text-[#06392B]">Ganti Kata Sandi</h1>
        <p className="mt-2 text-sm leading-6 text-[#5F7166]">
          Kata sandi awal/reset wajib diganti sendiri. {PESAN_SANDI_KUAT} Maksimal 72 karakter. Sesudah berhasil Anda masuk lagi dengan kata sandi baru.
        </p>
        {status === "memeriksa" ? (
          <p role="status" className="mt-6 text-sm font-semibold text-[#5F7166]">
            Memeriksa sesi…
          </p>
        ) : status === "gangguan" ? (
          <div className="mt-6">
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold leading-6 text-red-700">
              Sambungan ke server bermasalah, sesi login belum bisa
              diperiksa. Periksa koneksi internet Anda, lalu coba lagi.
            </p>
            <button type="button" onClick={cobaLagi}
              className="mt-4 min-h-[44px] w-full rounded-xl bg-[#0B6B4F] px-4 py-3 font-bold text-white hover:bg-[#084C39]">
              Coba Lagi
            </button>
          </div>
        ) : (
          <form className="mt-6 grid gap-4" onSubmit={(e) => { e.preventDefault(); void simpan(); }}>
            {isianSandi("Kata sandi lama", lama, setLama, "current-password")}
            {isianSandi("Kata sandi baru", baru, setBaru, "new-password", 8)}
            {isianSandi("Konfirmasi kata sandi baru", konfirmasi, setKonfirmasi, "new-password", 8)}
            {pesan ? (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold leading-6 text-red-700">{pesan}</p>
            ) : null}
            {pesanSukses ? (
              <div role="status" className="rounded-xl border border-[#BFE6D2] bg-[#E6F4EC] px-4 py-3 text-sm font-semibold leading-6 text-[#0B6B4F]">
                <p>{pesanSukses}</p>
                <button type="button" onClick={() => router.replace("/")}
                  className="mt-3 min-h-[44px] w-full rounded-xl bg-[#0B6B4F] px-4 py-3 font-bold text-white hover:bg-[#084C39]">
                  Ke Halaman Masuk
                </button>
              </div>
            ) : null}
            <button type="submit" disabled={menyimpan || Boolean(pesanSukses)}
              className="min-h-[50px] w-full rounded-xl bg-[#0B6B4F] px-4 py-3 font-bold text-white hover:bg-[#084C39] disabled:opacity-60">
              {menyimpan ? "Menyimpan…" : "Simpan Kata Sandi Baru"}
            </button>
            <button type="button" disabled={menyimpan}
              onClick={() => void kembali()}
              className="min-h-[44px] w-full rounded-xl border border-[#0B6B4F] bg-white px-4 py-3 font-bold text-[#0B6B4F] hover:bg-[#E6F4EC] disabled:opacity-60">
              Kembali
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
