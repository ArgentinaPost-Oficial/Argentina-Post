import { RecoveryProvider } from "@/components/editor/RecoveryNotice";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight } from "lucide-react";
import "@fontsource/spectral/latin-400.css";
import "@fontsource/spectral/latin-500.css";
import "@fontsource/spectral/latin-600.css";
import "@fontsource/spectral/latin-700.css";
import "@fontsource/spectral/latin-600-italic.css";
import "@fontsource/spectral/latin-400-italic.css";
import "@fontsource/source-sans-3/latin-400.css";
import "@fontsource/source-sans-3/latin-600.css";
import "@fontsource/source-sans-3/latin-700.css";
import "@fontsource/lora/latin-400.css";
import "@fontsource/playfair-display/latin-400.css";
import "@fontsource/crimson-text/latin-400.css";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/barlow-condensed/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./globals.css";
import { Header, Wordmark } from "@/components/Header";
import { me } from "@/lib/session";
import { unreadCount } from "@/lib/feed";
import { zone } from "@/lib/catalog";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: {
    default: "Argentina Post · Portada",
    template: "%s · Argentina Post",
  },
  description:
    "Diario abierto y gratuito. Leé publicaciones y escribí tus propias notas en Argentina Post.",
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const u = await me();
  const now = new Date();
  const weekday = new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    timeZone: zone,
  }).format(now);
  const date = new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: zone,
  }).format(now);
  return (
    <html lang="es-AR">
      <body>
        <a className="skip" href="#contenido">
          Saltar al contenido
        </a>
        <Suspense>
          <Header
            user={u}
            unread={u ? await unreadCount(u.id) : 0}
            weekday={weekday}
            date={date}
          />
        </Suspense>
        <main id="contenido" className="container main">
          <RecoveryProvider>{children}</RecoveryProvider>
        </main>
        <footer className="footer">
          <div className="container footer-in">
            <Link href="/" aria-label="Argentina Post, portada">
              <Wordmark />
            </Link>
            <nav>
              <Link href="/como-funciona">Cómo funciona</Link>
              <Link href="/creditos">Créditos</Link>
              <a href="/codigo">
                Código abierto <ArrowUpRight size={13} />
              </a>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
