import type { Metadata, Viewport } from "next";
import "./globals.css";

// viewportFit cover: halaman memakai area layar penuh termasuk
// di sekitar notch; jarak aman dijaga env(safe-area-inset-*)
// pada header, navigasi bawah, modal, login, dan ganti sandi.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "MUTI-RAB | SMK Muhammadiyah 3 Terpadu Pekanbaru",
  description: "Sistem Informasi Pengelolaan Rancangan Anggaran Biaya SMK Muhammadiyah 3 Terpadu Pekanbaru",
  icons: {
    icon: "/logo-sekolah.png",
    shortcut: "/logo-sekolah.png",
    apple: "/logo-sekolah.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      {/* suppressHydrationWarning sempit di body: ekstensi browser
          menyuntikkan atribut (mis. fdprocessedid) sebelum React
          memuat halaman. Peringatan hydration asli di komponen
          anak tetap muncul. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
