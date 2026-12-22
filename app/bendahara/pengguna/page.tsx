import { redirect } from "next/navigation";

// Kelola Pengguna sudah dipindah ke Admin (revisi 22 Desember
// 2026); Bendahara hanya monitoring anggaran. Tautan lama
// diarahkan ke dashboard Bendahara.
export default function PenggunaBendaharaDipindah() {
  redirect("/bendahara");
}
