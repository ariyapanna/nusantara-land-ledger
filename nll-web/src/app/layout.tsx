import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nusantara Land Ledger (NLL) — Consortium Blockchain Pertanahan",
  description:
    "Sistem Registrasi & Verifikasi Sertifikat Tanah Berbasis Hyperledger Besu QBFT Consortium Blockchain",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen antialiased bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
