import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["@napi-rs/canvas"],
  // Mẫu thiệp và font được đọc lúc chạy nên phải khai báo để có mặt trong bản build
  outputFileTracingIncludes: { "/api/thiep/anh": ["./assets/invite/**/*"] },
};

export default nextConfig;
