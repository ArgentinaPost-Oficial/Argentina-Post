"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search, X, PenLine, Bell, Menu, ChevronDown } from "lucide-react";
import { sections } from "@/lib/catalog";
import type { User } from "@/lib/session";
import { Avatar } from "./Avatar";
export function Wordmark() {
  return (
    <span className="wordmark">
      Argentina<span>Post</span>
    </span>
  );
}
export function Header({
  user,
  unread,
  weekday,
  date,
}: {
  user: User | null;
  unread: number;
  weekday: string;
  date: string;
}) {
  const path = usePathname(),
    params = useSearchParams();
  const [search, setSearch] = useState(false),
    [menu, setMenu] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setSearch(false);
    setMenu(false);
  }, [path, params]);
  useEffect(() => {
    if (search) input.current?.focus();
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSearch(false);
        setMenu(false);
      }
    };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [search]);
  const nav = [{ slug: "", name: "Portada" }, ...sections];
  return (
    <header className="site-head">
      <div className="container mast">
        <div className="edition-date">
          <span className="date-rule" />
          <span>
            <strong>{weekday}</strong>
            {date}
          </span>
        </div>
        <button
          className="icon-btn mobile-menu"
          aria-label="Menú de secciones"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
        <Link className="brand" href="/" aria-label="Argentina Post, portada">
          <Wordmark />
        </Link>
        <div className="account-links">
          {user ? (
            <>
              <Link
                href="/novedades"
                className="bell icon-btn"
                aria-label={"Novedades, " + unread + " sin leer"}
              >
                <Bell size={18} />
                {unread > 0 && <i />}
              </Link>
              <Link
                href="/mi-post"
                className="account-mini"
                aria-label="Mi POST"
              >
                <Avatar {...user} size={29} />
                <span>Mi POST</span>
              </Link>
            </>
          ) : (
            <Link
              className="login-link"
              href={"/cuenta?modo=ingresar&volver=" + encodeURIComponent(path)}
            >
              Ingresar
            </Link>
          )}
          <Link className="btn red write-link" href="/escribir">
            <PenLine size={15} />
            <span>Escribir</span>
          </Link>
        </div>
      </div>
      <div className="nav-border">
        <div className="container nav-row">
          <nav className="sections" aria-label="Secciones">
            {nav.map((s) => {
              const href = s.slug ? "/seccion/" + s.slug : "/";
              return (
                <Link
                  key={href}
                  className={path === href && !params.get("q") ? "active" : ""}
                  href={href}
                >
                  {s.name}
                </Link>
              );
            })}
          </nav>
          <button
            className="search-toggle"
            aria-expanded={search}
            aria-label="Buscar publicaciones"
            onClick={() => setSearch(!search)}
          >
            {search ? <X size={18} /> : <Search size={19} />}
          </button>
        </div>
      </div>
      {menu && (
        <nav
          className="mobile-drawer container"
          aria-label="Todas las secciones"
        >
          {nav.map((s) => (
            <Link key={s.slug} href={s.slug ? "/seccion/" + s.slug : "/"}>
              {s.name}
            </Link>
          ))}
          {user && <Link href="/mi-post">Mi POST</Link>}
          <Link href="/como-funciona">Cómo funciona</Link>
        </nav>
      )}
      {search && (
        <div className="search-bar">
          <form action="/" className="container">
            <Search size={19} />
            <input
              ref={input}
              aria-label="Texto de búsqueda"
              name="q"
              defaultValue={params.get("q") || ""}
              placeholder="Buscar por título, tema o autor"
              maxLength={120}
            />
            <button className="btn dark">Buscar</button>
          </form>
        </div>
      )}
    </header>
  );
}
