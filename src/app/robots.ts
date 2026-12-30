import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  // Vẫn cho mở trang chủ để Zalo, Teams hiện được ảnh xem trước
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/btc", "/login"] } };
}
