"use client";

import HalamanStatus from "@/components/HalamanStatus";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <HalamanStatus
      kode="500"
      judul="Terjadi gangguan"
      keterangan="Halaman mengalami masalah saat dimuat. Coba muat ulang, atau kembali ke beranda."
      cobaLagi={reset}
      tautanKedua="/"
      labelKedua="Ke halaman masuk"
    />
  );
}
