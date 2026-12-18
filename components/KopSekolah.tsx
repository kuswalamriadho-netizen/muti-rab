// Kop surat resmi SMK Muhammadiyah 3 Terpadu Pekanbaru.
// Dipakai sama persis di laporan per pengajuan dan laporan rekapitulasi.

import Image from "next/image";

export default function KopSekolah() {
  return (
    <header className="flex items-center gap-5 border-b-4 border-double border-black pb-4">
      <Image
        src="/logo-sekolah.png"
        alt="Logo SMK Muhammadiyah 3 Terpadu Pekanbaru"
        width={88}
        height={98}
        className="h-[98px] w-[88px] shrink-0 object-contain"
        priority
      />
      <div className="min-w-0">
        <h1 className="whitespace-nowrap text-[21px] font-extrabold tracking-wide text-black">
          SMK MUHAMMADIYAH 3 TERPADU PEKANBARU
        </h1>
        <p className="mt-1.5 whitespace-nowrap text-[11px] leading-5 text-[#222]">
          Jl. Cipta Karya No. 15 Kel. Sialang Munggu, Kec. Tuah Madani, Kota Pekanbaru, Riau 28291
        </p>
        <p className="whitespace-nowrap text-[11px] leading-5 text-[#222]">
          Web: www.smkmuh3pekanbaru.sch.id&nbsp;&nbsp;|&nbsp;&nbsp;Email:
          smkmutipekanbaru@gmail.com&nbsp;&nbsp;|&nbsp;&nbsp;Telp: (0761) 562700
        </p>
      </div>
    </header>
  );
}
