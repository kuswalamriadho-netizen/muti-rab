import type { NextConfig } from "next";

const hostSupabase = (() => {
  try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").host; }
  catch { return "*.supabase.co"; }
})();
const nextConfig: NextConfig = {
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "Content-Security-Policy", value: [
          "default-src 'self'",
          process.env.NODE_ENV === "development"
            ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
            : "script-src 'self' 'unsafe-inline'",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "img-src 'self' data: blob:",
          "font-src 'self' data: https://fonts.gstatic.com",
          `connect-src 'self' https://${hostSupabase} wss://${hostSupabase}`,
          "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'",
        ].join("; ") },
      ],
    }];
  },
};
export default nextConfig;
