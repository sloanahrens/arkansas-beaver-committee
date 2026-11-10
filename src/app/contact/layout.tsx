import type { Metadata } from "next";

// The contact page is a client component ('use client'), which cannot export
// metadata, so the route's title and description live in this server layout.
export const metadata: Metadata = {
  title: "Contact Us | Arkansas Beaver Committee",
  description:
    "Have questions about beavers? Need help with a beaver situation? We're here to help.",
};

export default function ContactLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
