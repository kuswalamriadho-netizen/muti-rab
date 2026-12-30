// Ikon SVG sederhana (gaya outline) untuk menu dan kartu ringkasan.

const paths: Record<string, string> = {
  dashboard: "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z",
  wallet: "M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v2H6a2 2 0 0 0 0 4h13a1 1 0 0 1 1 1v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM16.5 14.5h.01",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-5 6-5s6 1.7 6 5M16 4.6a3.5 3.5 0 0 1 0 6.3M17.5 15.4c2 .6 3.5 2.1 3.5 4.6",
  file: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  logout: "M15 4h4v16h-4M11 8l-4 4 4 4M7 12h10",
  menu: "M4 6h16M4 12h16M4 18h16",
  "shield-check": "M12 3l7 2.5V11c0 4.6-3 8.1-7 10-4-1.9-7-5.4-7-10V5.5zM9 11.5l2.2 2.2L15.5 9.5",
  search: "M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.5 15.5 21 21",
  bell: "M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15zM10 21a2.2 2.2 0 0 0 4 0",
  plus: "M12 5v14M5 12h14",
  printer: "M7 8V3h10v5M7 17H4V8h16v9h-3M7 14h10v7H7z",
  download: "M12 4v11M7 11l5 5 5-5M5 20h14",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  edit: "M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17zM13.5 6.5l3 3",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6",
  check: "M5 12.5l4.5 4.5L19 7.5",
  x: "M6 6l12 12M18 6L6 18",
  refresh: "M20 12a8 8 0 1 1-2.3-5.6M20 3v5h-5",
  calculator: "M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 15.5h.01M12 15.5h.01M15 15.5h.01M9 19h.01M12 19h.01M15 19h.01",
  chart: "M4 20V10M10 20V4M16 20v-8M21 20H3",
  monitor: "M3 5h18v11H3zM9 20h6M12 16v4",
  lock: "M6 11V8a6 6 0 1 1 12 0v3M5 11h14v10H5zM12 15.5h.01",
  user: "M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c0-3.3 3.1-5 7-5s7 1.7 7 5",
  back: "M15 5l-7 7 7 7",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2",
  note: "M6 3h9l4 4v14H6zM15 3v4h4M12 11v6M9 14h6",
  home: "M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  cap: "M12 5 2.5 9.5 12 14l9.5-4.5zM6.5 11.5V16c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3v-4.5M21.5 9.5V15",
};

export type NamaIkon = keyof typeof paths;

export function Ikon({ nama, className = "h-5 w-5" }: { nama: NamaIkon; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={paths[nama]} />
    </svg>
  );
}

// Palet ikon warna-warni, sama dengan kartu fitur halaman login.
export const WARNA_IKON = ["#22C55E", "#3B82F6", "#F59E0B", "#8B5CF6", "#EF4444", "#14B8A6"];
