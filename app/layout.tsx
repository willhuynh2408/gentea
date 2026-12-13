import type { Metadata } from "next";
import "./globals.css";
import "./completion.css";
import "./flow.css";
import "./assurance.css";

export const metadata: Metadata = {
  title: "GIỮ LÔ — Đúng lô trà, đúng đơn hàng, đúng hồ sơ",
  description: "Quản lý lô trà, đối chiếu đơn hàng, cấp phát và tra cứu hồ sơ Tea Passport đã công bố.",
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
