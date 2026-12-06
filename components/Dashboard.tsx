"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PenLine, Trash2, ArrowUpRight, LogOut } from "lucide-react";
import { api } from "@/lib/client";
import { localDate } from "@/lib/catalog";
export type DeskRow = {
  id: string;
  title: string;
  slug: string;
  published: boolean;
  hidden: boolean;
  changed: boolean;
  updated: string;
  likes: number;
};
export function Exit() {
  const router = useRouter();
  const [msg, set] = useState("");
  return (
    <>
      <button
        className="text-btn"
        onClick={async () => {
          try {
            await api("auth/salir", "POST");
            router.replace("/");
            router.refresh();
          } catch (e) {
            set((e as Error).message);
          }
        }}
      >
        <LogOut size={14} />
        Cerrar sesión
      </button>
      {msg && <small role="alert">{msg}</small>}
    </>
  );
}
export function Desk({ articles }: { articles: DeskRow[] }) {
  const router = useRouter();
  const [tab, setTab] = useState("Todas"),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const visible = articles.filter(
    (a) =>
      tab === "Todas" ||
      (tab === "Publicadas" ? a.published : !a.published || a.changed),
  );
  return (
    <>
      <div className="tabs desk-tabs">
        {["Todas", "Publicadas", "Borradores"].map((t) => (
          <button
            key={t}
            className={t === tab ? "selected" : ""}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {visible.length ? (
        <div className="desk-list">
          {visible.map((a) => (
            <article key={a.id}>
              <div className="desk-main">
                <span className="kicker static">
                  {a.hidden
                    ? "En revisión"
                    : a.published
                      ? a.changed
                        ? "Publicada · Cambios en borrador"
                        : "Publicada"
                      : "Borrador"}
                </span>
                <h2>
                  <Link href={"/escribir/" + a.id}>
                    {a.title || "Sin título"}
                  </Link>
                </h2>
                <small>
                  {localDate(a.updated)}
                  {a.published ? " · " + a.likes + " likes" : ""}
                </small>
              </div>
              <div className="desk-tools">
                {a.published && !a.hidden && (
                  <Link
                    className="icon-btn"
                    aria-label="Ver nota"
                    href={"/articulo/" + a.slug}
                  >
                    <ArrowUpRight size={18} />
                  </Link>
                )}
                <Link className="btn outline" href={"/escribir/" + a.id}>
                  <PenLine size={14} />
                  Editar
                </Link>
                <button
                  className="icon-btn"
                  aria-label={"Eliminar " + (a.title || "borrador")}
                  onClick={() => setConfirm(a.id)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
              {confirm === a.id && (
                <div
                  className="confirm"
                  role="group"
                  aria-label="Confirmar eliminación"
                >
                  <span>
                    ¿Eliminar esta nota y sus likes? Esta acción es definitiva.
                  </span>
                  <button
                    className="btn outline"
                    disabled={busy}
                    onClick={() => setConfirm("")}
                  >
                    Cancelar
                  </button>
                  <button
                    className="btn red"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await api("articulos/" + a.id, "DELETE");
                        setConfirm("");
                        router.refresh();
                      } catch (e) {
                        setError((e as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Sí, eliminar
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="empty">
          <p>
            {tab === "Todas"
              ? "Tu primera publicación empieza con un borrador."
              : "Todavía no hay notas en esta vista."}
          </p>
          <Link className="btn red" href="/escribir">
            <PenLine size={15} />
            Escribir una nota
          </Link>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
