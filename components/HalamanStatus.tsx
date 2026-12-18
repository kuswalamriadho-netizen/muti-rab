"use client";

import Link from "next/link";

export default function HalamanStatus({
  kode,
  judul,
  keterangan,
  tautanUtama = "/",
  labelUtama = "Kembali ke beranda",
  tautanKedua,
  labelKedua,
  cobaLagi,
}: {
  kode: string;
  judul: string;
  keterangan: string;
  tautanUtama?: string;
  labelUtama?: string;
  tautanKedua?: string;
  labelKedua?: string;
  cobaLagi?: () => void;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F2F8F4] px-5 py-10">
      <section className="w-full max-w-lg rounded-3xl border border-[#DCE8DF] bg-white p-7 text-center shadow-[0_8px_32px_rgba(6,57,43,0.08)] sm:p-10">
        <p className="text-sm font-extrabold tracking-[0.2em] text-[#0B6B4F]">MUTI-RAB</p>
        <p className="mt-6 text-5xl font-extrabold tracking-tight text-[#0B6B4F]">{kode}</p>
        <h1 className="mt-3 text-2xl font-extrabold text-[#0F2E24]">{judul}</h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-[#5F7166]">{keterangan}</p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          {cobaLagi ? (
            <button type="button" onClick={cobaLagi}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0B6B4F] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#084C39]">
              Coba lagi
            </button>
          ) : (
            <Link href={tautanUtama}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0B6B4F] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#084C39]">
              {labelUtama}
            </Link>
          )}
          {tautanKedua && labelKedua ? (
            <Link href={tautanKedua}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#DCE8DF] px-5 py-3 text-sm font-bold text-[#0B6B4F] transition hover:bg-[#EEF5F0]">
              {labelKedua}
            </Link>
          ) : null}
        </div>
      </section>
    </main>
  );
}
