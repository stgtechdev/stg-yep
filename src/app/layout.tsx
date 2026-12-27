import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const bvp = localFont({
  variable: "--font-bvp",
  src: [
    { path: "../fonts/BeVietnamPro-Regular.ttf", weight: "400" },
    { path: "../fonts/BeVietnamPro-Medium.ttf", weight: "500" },
    { path: "../fonts/BeVietnamPro-SemiBold.ttf", weight: "600" },
    { path: "../fonts/BeVietnamPro-Bold.ttf", weight: "700" },
  ],
});

export const metadata: Metadata = {
  title: "Sotrans Cinema - Year-End Party 2026",
  description: "Tải thiệp mời Year-End Party 2026 của Sotrans Group",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#07204a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={bvp.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
