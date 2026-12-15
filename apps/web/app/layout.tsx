import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "SmartCV — Honest AI resume tailoring",
    template: "%s · SmartCV",
  },
  description:
    "Tailor your resume to a job with reviewable before-and-after edits, an ATS job-description paste test, a real parser X-ray, and two clearly scoped scores. Free, watermark-free PDF and Overleaf-ready LaTeX export.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
