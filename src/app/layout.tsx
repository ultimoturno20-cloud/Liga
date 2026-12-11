import type { Metadata, Viewport } from "next";
import { Chakra_Petch, Inter } from "next/font/google";
import { Suspense } from "react";
import { Header, HeaderFallback } from "@/components/Header";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const chakra = Chakra_Petch({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-chakra" });

export const metadata: Metadata = {
  title: { default: "Ultimo Turno Liga", template: "%s · Ultimo Turno Liga" },
  description: "Ligas de Pokémon TCG de Ultimo Turno: rondas en vivo, resultados, tablas y créditos.",
  icons: { icon: "/logo-mark.png" },
};

export const viewport: Viewport = { themeColor: "#08080a", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${inter.variable} ${chakra.variable}`}>
      <body>
        <Suspense fallback={<HeaderFallback />}>
          <Header />
        </Suspense>
        <main className="wrap">{children}</main>
      </body>
    </html>
  );
}
