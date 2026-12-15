import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "SmartCV — Honest AI resume tailoring",
    template: "%s · SmartCV",
  },
  description:
    "Tailor your resume to a job with reviewable before-and-after edits, 150 editable templates, an AI Builder chat, an ATS job-description paste test, and two clearly scoped scores. Free PDF and Overleaf-ready LaTeX export.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
