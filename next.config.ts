import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'" },
          { key: "Referrer-Policy", value: "same-origin" },
          // Trang check-in cần camera để quét QR
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
  serverExternalPackages: ["@napi-rs/canvas"],
  // Mẫu thiệp và font được đọc lúc chạy nên phải khai báo để có mặt trong bản build
  outputFileTracingIncludes: { "/api/thiep/anh": ["./assets/invite/**/*"] },
};

export default nextConfig;
