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
  // Cursor extensions can add attributes to these two elements before hydration.
  const allowExtensionAttributes = process.env.NODE_ENV === "development";

  return (
    <html lang="vi" suppressHydrationWarning={allowExtensionAttributes}>
      <head><link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous"/><link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;450;500;550;600;650;700;750;800&display=swap" rel="stylesheet"/></head>
      <body suppressHydrationWarning={allowExtensionAttributes}>{children}</body>
    </html>
  );
}
