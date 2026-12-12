import type { Metadata } from "next";
import "./globals.css";
import "./completion.css";
import "./flow.css";
import "./editorial.css";

export const metadata: Metadata = {
  title: "GIỮ LÔ — Kiểm soát từng lô trà",
  description: "Giữ rõ nguồn gốc. Kiểm soát chất lượng, phê duyệt trước phối trộn và truy xuất từng lô trà.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
  manifest:'/manifest.webmanifest',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <head><link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous"/><link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..600;1,9..144,300..500&family=Be+Vietnam+Pro:wght@400;450;500;550;600;650;700;750;800&display=swap" rel="stylesheet"/></head>
      <body>{children}</body>
    </html>
  );
}
