import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "UniRegBot — Traceable University Regulations Assistant",
  description:
    "Source-constrained academic policy assistant with page-level PDF provenance, deterministic Decimal calculators, and role-scoped governance.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans bg-[#F8FAFC] text-[#0B172A] antialiased selection:bg-teal-100 selection:text-teal-950">
        {children}
      </body>
    </html>
  );
}
