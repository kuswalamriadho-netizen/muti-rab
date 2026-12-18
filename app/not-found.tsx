import HalamanStatus from "@/components/HalamanStatus";

export default function NotFound() {
  return (
    <HalamanStatus
      kode="404"
      judul="Halaman tidak ditemukan"
      keterangan="Alamat mungkin salah atau halaman sudah dipindahkan. Periksa kembali tautannya."
    />
  );
}
