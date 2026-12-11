import { Inter } from "next/font/google";
import { SessionProvider } from "@/lib/session/SessionProvider";
import { CatalogSync } from "@/components/course/CatalogSync";
import { CanonicalHost } from "@/components/layout/CanonicalHost";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata = {
  title: {
    default: "Tutorial.com: Learn programming with verified courses",
    template: "%s · Tutorial.com",
  },
  description:
    "Tutorial.com is a web-based educational platform for recorded programming courses, with AskTutor AI and smart multilingual subtitles.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2563eb",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} h-full`}>
      <body className="min-h-full">
        <CanonicalHost />
        <SessionProvider>
          <CatalogSync />
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}
