import { useEffect, useRef, useState } from "react";
import { Eye, Pencil, Plus, RotateCw, Trash2, X } from "lucide-react";
import { Body } from "@/components/Body";
import { section, localDate } from "@/lib/catalog";
import { normalizeBody, type Draft } from "@/lib/document";
import { authorClient, type Publication } from "./publish";

type Summary = Publication &
  Pick<Draft, "title" | "summary" | "category" | "topic"> & {
    published_at: string;
  };
export type RemoteNote = Draft & Summary;
type Action =
  { kind: "read"; note: RemoteNote } | { kind: "delete"; note: Summary };
const pageSize = 10;

export function PublishedNotes({
  author,
  name,
  onNew,
  onEdit,
  onRemoved,
}: {
  author: string;
  name: string;
  onNew: () => void;
  onEdit: (note: RemoteNote) => void;
  onRemoved: (id: string) => void;
}) {
  const [page, setPage] = useState(0),
    [version, refresh] = useState(0);
  const [rows, setRows] = useState<Summary[] | null>(null);
  const [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  const [action, setAction] = useState<Action | null>(null),
    [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true;
    setRows(null);
    void authorClient()
      .from("post_publications")
      .select("id,revision,title,summary,category,topic,published_at")
      .eq("author_id", author)
      .order("published_at", { ascending: false })
      .order("id")
      .range(page * pageSize, (page + 1) * pageSize)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setError(
            "No se pudo cargar la lista. Revisá tu conexión y pulsá Actualizar.",
          );
          return;
        }
        if (!data.length && page > 0) setPage(page - 1);
        else setRows(data);
      });
    return () => {
      active = false;
    };
  }, [author, page, version]);
  useEffect(() => {
    if (action && !dialog.current?.open) dialog.current?.showModal();
  }, [action]);
  async function open(note: Summary, edit: boolean) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data } = await authorClient()
        .from("post_publications")
        .select("*")
        .eq("id", note.id)
        .eq("author_id", author)
        .single()
        .throwOnError();
      const full = {
        ...data,
        body: normalizeBody(data.body, true),
        cover: "",
      } as RemoteNote;
      if (edit) onEdit(full);
      else setAction({ kind: "read", note: full });
    } catch {
      setError(
        "No se pudo abrir la nota. Revisá tu conexión o actualizá la lista.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function remove(note: Summary) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await authorClient()
        .from("post_publications")
        .delete()
        .eq("id", note.id)
        .eq("author_id", author)
        .eq("revision", note.revision)
        .select("id")
        .maybeSingle();
      if (res.error)
        throw Error(
          "No se pudo confirmar el borrado. Actualizá la lista para verificarlo.",
        );
      if (!res.data)
        throw Error(
          "La nota cambió o ya fue retirada. Revisá la versión vigente.",
        );
      onRemoved(note.id);
      setNotice("Publicación eliminada.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo borrar la publicación.",
      );
    } finally {
      dialog.current?.close();
      setBusy(false);
      refresh((v) => v + 1);
    }
  }
  return (
    <section aria-labelledby="library-heading">
      <div className="section-heading">
        <h1 id="library-heading">Mis publicaciones</h1>
        <div className="heading-actions">
          <button
            className="icon-control"
            title="Actualizar lista"
            aria-label="Actualizar lista"
            onClick={() => {
              setNotice("");
              setError("");
              refresh((v) => v + 1);
            }}
          >
            <RotateCw size={17} />
          </button>
          <button className="action-primary" onClick={onNew}>
            <Plus size={17} />
            Nueva nota
          </button>
        </div>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {!rows && !error && <p role="status">Cargando publicaciones…</p>}
      {rows?.length === 0 && (
        <p className="empty-copy">Todavía no publicaste ninguna nota.</p>
      )}
      {rows?.slice(0, pageSize).map((n) => (
        <article className="local-story" key={n.id}>
          <p className="story-section">
            <strong>{section(n.category)?.name || n.category}</strong> ·{" "}
            {n.topic}
          </p>
          <h2>
            <button disabled={busy} onClick={() => void open(n, false)}>
              {n.title}
            </button>
          </h2>
          <p className="story-deck">{n.summary}</p>
          <time dateTime={n.published_at}>
            {localDate(n.published_at, true)}
          </time>
          <div className="story-actions">
            <button disabled={busy} onClick={() => void open(n, false)}>
              <Eye size={16} />
              Ver
            </button>
            <button disabled={busy} onClick={() => void open(n, true)}>
              <Pencil size={15} />
              Editar
            </button>
            <button
              className="danger-link"
              disabled={busy}
              onClick={() => setAction({ kind: "delete", note: n })}
            >
              <Trash2 size={15} />
              Borrar
            </button>
          </div>
        </article>
      ))}
      <div className="story-actions">
        {page > 0 && (
          <button onClick={() => setPage(page - 1)}>Página anterior</button>
        )}
        {rows && rows.length > pageSize && (
          <button onClick={() => setPage(page + 1)}>Página siguiente</button>
        )}
      </div>
      <dialog
        ref={dialog}
        className={
          action?.kind === "delete" ? "delete-dialog" : "publication-review"
        }
        aria-labelledby="story-dialog-title"
        onClose={() => setAction(null)}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        {action?.kind === "read" && (
          <>
            <button
              autoFocus
              className="icon-control close-reading"
              aria-label="Cerrar lectura"
              onClick={() => dialog.current?.close()}
            >
              <X size={19} />
            </button>
            <p className="story-section">
              <strong>{section(action.note.category)?.name}</strong> ·{" "}
              {action.note.topic}
            </p>
            <h2 className="read-title" id="story-dialog-title">
              {action.note.title}
            </h2>
            <p className="story-deck">{action.note.summary}</p>
            <p className="story-credit">
              Por {name} · {localDate(action.note.published_at)}
            </p>
            <Body doc={action.note.body} />
            <a
              className="portal-link"
              href={
                "https://argentina-post.reddark4358.workers.dev/articulo/" +
                action.note.id
              }
              target="_blank"
              rel="noreferrer"
            >
              Abrir en el portal ↗
            </a>
          </>
        )}
        {action?.kind === "delete" && (
          <>
            <h2 id="story-dialog-title">¿Borrar esta publicación?</h2>
            <p>
              «{action.note.title}» se eliminará del portal público de{" "}
              <strong>Argentina Post</strong> y perderá sus likes. Esta acción
              es permanente.
            </p>
            <div className="story-actions">
              <button
                autoFocus
                disabled={busy}
                onClick={() => dialog.current?.close()}
              >
                Cancelar
              </button>
              <button
                className="action-danger"
                disabled={busy}
                onClick={() => void remove(action.note)}
              >
                {busy ? "Borrando…" : "Borrar del portal"}
              </button>
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}
