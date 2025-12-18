import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Arkansas Beaver Committee | Restoring Arkansas Ecosystems",
  description:
    "The Arkansas Beaver Committee works to promote beaver conservation and help landowners coexist with these remarkable ecosystem engineers. Learn about the benefits of beavers and how to live alongside them.",
  keywords: [
    "beaver conservation",
    "Arkansas wildlife",
    "ecosystem restoration",
    "wetland habitat",
    "beaver coexistence",
    "water quality",
    "flood control",
  ],
  openGraph: {
    title: "Arkansas Beaver Committee",
    description: "Restoring Arkansas's waterways with nature's engineers",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <Header />
        <main className="min-h-screen">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
