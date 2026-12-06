"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor } from "@tiptap/react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CloudUpload,
  Eye,
  FileUp,
  ImagePlus,
  Monitor,
  PenLine,
  Save,
  Smartphone,
  Video,
  X,
} from "lucide-react";
import { sections, section } from "@/lib/catalog";
import { excerpt, figures, type Draft, type DocNode } from "@/lib/document";
import { api, ApiError, upload, waitJob } from "@/lib/client";
import { Body } from "@/components/Body";
import { extensions } from "./extensions";
import { RecoveryNotice } from "./RecoveryNotice";
import { Toolbar } from "./Toolbar";
import { selectGoogle, type GoogleConfig } from "./google";
type Initial = {
  id: string;
  draft: Draft;
  seq: number;
  slug: string | null;
  published: boolean;
  hidden: boolean;
};
export function Workspace({
  initial,
  owner,
  cfg,
}: {
  initial: Initial;
  owner: string;
  cfg: GoogleConfig;
}) {
  const router = useRouter();
  const [driveLink, setDriveLink] = useState("");
  const [draft, setDraft] = useState<Draft>(initial.draft),
    [status, setStatus] = useState("Borrador guardado"),
    [error, setError] = useState(""),
    [conflict, setConflict] = useState(false),
    [preview, setPreview] = useState(false),
    [phone, setPhone] = useState(false),
    [imports, setImports] = useState(false),
    [busy, setBusy] = useState(""),
    [publishing, setPublishing] = useState(false);
  const latest = useRef(draft),
    seq = useRef(initial.seq),
    persisted = useRef(JSON.stringify(initial.draft)),
    chain = useRef<Promise<unknown>>(Promise.resolve()),
    blocked = useRef(false),
    hydrated = useRef(false),
    alive = useRef(true);
  const docFile = useRef<HTMLInputElement>(null),
    mediaFile = useRef<HTMLInputElement>(null),
    coverFile = useRef<HTMLInputElement>(null);
  const key = "ap-borrador-" + owner + "-" + initial.id;
  const change = useCallback(
    (patch: Partial<Draft>) => {
      const d = { ...latest.current, ...patch };
      latest.current = d;
      setDraft(d);
      setStatus("Cambios pendientes");
      try {
        localStorage.setItem(
          key,
          JSON.stringify({ seq: seq.current, draft: d }),
        );
      } catch {}
    },
    [key],
  );
  const editor = useEditor({
    extensions,
    content: initial.draft.body,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "write-body article-body",
        "aria-label": "Cuerpo del artículo",
        role: "textbox",
        "aria-multiline": "true",
      },
    },
    onUpdate: ({ editor: e }) => change({ body: e.getJSON() as DocNode }),
  });
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!editor || hydrated.current) return;
    hydrated.current = true;
    try {
      const local = JSON.parse(localStorage.getItem(key) || "null");
      if (local?.draft && JSON.stringify(local.draft) !== persisted.current) {
        editor.commands.setContent(local.draft.body, { emitUpdate: false });
        latest.current = local.draft;
        setDraft(local.draft);
        if (local.seq !== seq.current) {
          blocked.current = true;
          setConflict(true);
          setError(
            "Encontramos cambios locales y una versión posterior en el servidor. Podés copiar tu trabajo antes de cargar esa versión.",
          );
        } else setStatus("Borrador local recuperado");
      }
    } catch {}
  }, [editor, key]);
  const save = useCallback(
    (publish = false) => {
      const task = chain.current
        .catch(() => {})
        .then(async () => {
          if (blocked.current)
            throw Error(
              "Resolvé el conflicto de versiones antes de continuar.",
            );
          const snapshot = latest.current,
            serial = JSON.stringify(snapshot);
          if (!publish && serial === persisted.current) return;
          setStatus(publish ? "Publicando…" : "Guardando…");
          try {
            const v = await api(
              "articulos/" + initial.id + (publish ? "/publicar" : ""),
              publish ? "POST" : "PUT",
              { seq: seq.current, draft: snapshot },
            );
            seq.current = v.seq;
            persisted.current = serial;
            const clean = serial === JSON.stringify(latest.current);
            try {
              if (clean) localStorage.removeItem(key);
              else
                localStorage.setItem(
                  key,
                  JSON.stringify({ seq: v.seq, draft: latest.current }),
                );
            } catch {}
            if (alive.current) {
              setStatus(clean ? "Borrador guardado" : "Cambios pendientes");
              setError("");
            }
            return v;
          } catch (e) {
            if (e instanceof ApiError && e.status === 409) {
              blocked.current = true;
              setConflict(true);
            }
            if (alive.current) {
              setStatus("Pendiente de guardar");
              setError((e as Error).message);
            }
            throw e;
          }
        });
      chain.current = task;
      return task;
    },
    [initial.id, key],
  );
  useEffect(() => {
    if (
      !hydrated.current ||
      blocked.current ||
      JSON.stringify(draft) === persisted.current
    )
      return;
    const timer = setTimeout(() => void save().catch(() => {}), 800);
    return () => clearTimeout(timer);
  }, [draft, save]);
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => {
      if (JSON.stringify(latest.current) !== persisted.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const online = () => void save().catch(() => {});
    window.addEventListener("beforeunload", leave);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("beforeunload", leave);
      window.removeEventListener("online", online);
    };
  }, [save]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save().catch(() => {});
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [save]);
  async function uploadMedia(file: File, cover = false) {
    setBusy(cover ? "Subiendo portada…" : "Procesando archivo…");
    setError("");
    try {
      const item = await upload(file);
      if (item.job) await waitJob(item.job);
      if (cover) {
        if (item.kind !== "image")
          throw Error("La portada tiene que ser una imagen.");
        change({ cover: item.src });
      } else
        editor
          ?.chain()
          .focus()
          .insertContent([
            {
              type: "media",
              attrs: {
                src: item.src,
                kind: item.kind,
                alt: "",
                width: 100,
                align: "left",
                caption: "",
              },
            },
            { type: "paragraph" },
          ])
          .run();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function importDoc(file?: File, publicLink?: string) {
    if (!editor) return;
    setBusy(file ? "Importando documento…" : "Abriendo Google Drive…");
    setError("");
    try {
      let job;
      if (file) {
        const f = new FormData();
        f.append("file", file);
        job = await api("importar/word", "POST", f);
      } else if (publicLink) {
        job = await api("importar/enlace", "POST", { link: publicLink });
      } else {
        const picked = await selectGoogle(cfg);
        if (!picked) return;
        job = await api("importar/google", "POST", picked);
      }
      setBusy("Convirtiendo el documento…");
      const result = await waitJob(job.job);
      const dom = new DOMParser().parseFromString(result.html, "text/html");
      const first = dom.body.firstElementChild;
      if (
        first &&
        /^H[1-4]$/.test(first.tagName) &&
        !latest.current.title.trim() &&
        dom.body.children.length > 1
      ) {
        change({ title: (first.textContent || "").slice(0, 200) });
        first.remove();
      }
      for (const h of dom.querySelectorAll("h1")) {
        const h2 = dom.createElement("h2");
        h2.append(...Array.from(h.childNodes));
        h.replaceWith(h2);
      }
      if (editor.isEmpty)
        editor.commands.setContent(dom.body.innerHTML, { emitUpdate: true });
      else editor.chain().focus("end").insertContent(dom.body.innerHTML).run();
      setImports(false);
      if (result.warnings)
        setError(
          "Documento importado. Algunos estilos se adaptaron al formato del diario. Revisá la vista previa.",
        );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function publish() {
    setPublishing(true);
    setError("");
    try {
      const r = await save(true);
      if (r?.slug) {
        router.push("/articulo/" + r.slug);
        router.refresh();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPublishing(false);
    }
  }
  const cat = section(draft.category),
    cover =
      draft.cover ||
      figures(draft.body).find((m) => m.attrs?.kind === "image")?.attrs?.src;
  return (
    <div className="editor-page">
      <div className="workspace-top">
        <Link href="/mi-post" className="back-link">
          <ArrowLeft size={15} />
          Mi POST
        </Link>
        <span role="status" className="save-state">
          <Save size={14} />
          {busy || status}
        </span>
      </div>
      <div className="workspace-title">
        <div>
          <span className="kicker static">Mesa de edición</span>
          <h1>
            {initial.published ? "Editar publicación" : "Nueva publicación"}
          </h1>
        </div>
        <button
          className="btn red"
          disabled={!!busy || publishing || conflict || initial.hidden}
          onClick={publish}
        >
          {publishing
            ? "Publicando…"
            : initial.published
              ? "Publicar cambios"
              : "Publicar"}
          <ArrowUpRight size={16} />
        </button>
      </div>
      <RecoveryNotice owner={owner} />
      {initial.hidden && (
        <p className="error">La publicación fue retirada para revisión.</p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {conflict && (
        <div className="actions">
          <button
            className="btn outline"
            onClick={async () => {
              const blob = new Blob([JSON.stringify(latest.current, null, 2)], {
                  type: "application/json",
                }),
                url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "mi-borrador.json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Descargar mis cambios
          </button>
          <button
            className="btn outline"
            onClick={() => {
              localStorage.removeItem(key);
              persisted.current = JSON.stringify(latest.current);
              location.reload();
            }}
          >
            Cargar versión del servidor
          </button>
        </div>
      )}
      <div className="editor-tabs">
        <div className="tabs">
          <button
            className={!preview ? "selected" : ""}
            onClick={() => setPreview(false)}
          >
            <PenLine size={15} />
            Redactar
          </button>
          <button
            className={preview ? "selected" : ""}
            onClick={() => setPreview(true)}
          >
            <Eye size={16} />
            Vista previa
          </button>
        </div>
        {!preview && (
          <button
            className="text-btn"
            aria-expanded={imports}
            onClick={() => setImports(!imports)}
          >
            <FileUp size={15} />
            Importar documento
          </button>
        )}
      </div>
      {imports && !preview && (
        <div className="import-panel">
          <h2>Importar un documento</h2>
          <p>
            El contenido se agrega al borrador. Podés revisar títulos, imágenes
            y tablas antes de publicar.
          </p>
          <div className="actions">
            <button
              className="btn outline"
              disabled={!!busy}
              onClick={() => docFile.current?.click()}
            >
              Subir Word (.docx)
            </button>
            {cfg.client && cfg.key && cfg.app ? (
              <button
                className="btn outline"
                disabled={!!busy}
                onClick={() => void importDoc()}
              >
                Elegir en Google Drive
              </button>
            ) : (
              <span className="import-help">
                Desde Google Docs, elegí Archivo → Descargar → Microsoft Word
                (.docx) y subí el archivo acá.
              </span>
            )}
          </div>
          <form
            className="drive-link"
            onSubmit={(e) => {
              e.preventDefault();
              void importDoc(undefined, driveLink);
            }}
          >
            <label>
              Enlace de un documento de Google con acceso público
              <input
                type="url"
                required
                value={driveLink}
                onChange={(e) => setDriveLink(e.target.value)}
                placeholder="https://docs.google.com/document/d/…"
              />
            </label>
            <button disabled={!!busy} className="btn outline">
              Importar enlace
            </button>
          </form>
        </div>
      )}
      <input
        ref={docFile}
        type="file"
        className="sr-only"
        aria-label="Archivo Word"
        accept=".docx"
        onChange={(e) => {
          if (e.target.files?.[0]) void importDoc(e.target.files[0]);
          e.target.value = "";
        }}
      />
      {preview ? (
        <>
          <div className="preview-size">
            <button
              className={"btn outline " + (!phone ? "chosen" : "")}
              onClick={() => setPhone(false)}
            >
              <Monitor size={15} />
              Escritorio
            </button>
            <button
              className={"btn outline " + (phone ? "chosen" : "")}
              onClick={() => setPhone(true)}
            >
              <Smartphone size={15} />
              Celular
            </button>
          </div>
          <article className={"preview-paper " + (phone ? "phone" : "")}>
            <span className="kicker static">{cat?.name || "Categoría"}</span>
            <h1>{draft.title || "Tu título"}</h1>
            <p className="article-deck">{excerpt(draft)}</p>
            {cover && (
              <img
                className="preview-cover"
                src={cover}
                alt="Portada de la nota"
              />
            )}
            <Body doc={draft.body} />
          </article>
        </>
      ) : (
        <div className="write-layout">
          <section className="write-column">
            <label className="title-label">
              Título
              <textarea
                rows={2}
                aria-label="Título de la publicación"
                maxLength={200}
                placeholder="Escribí el título de tu nota"
                value={draft.title}
                onChange={(e) => change({ title: e.target.value })}
              />
            </label>
            <div className="editor-shell">
              {editor && <Toolbar editor={editor} />}

              <div className="inserts">
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => {
                    if (mediaFile.current) {
                      mediaFile.current.accept =
                        "image/jpeg,image/png,image/webp,image/avif,image/gif";
                      mediaFile.current.click();
                    }
                  }}
                >
                  <ImagePlus size={16} />
                  Imagen
                </button>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => {
                    if (mediaFile.current) {
                      mediaFile.current.accept =
                        "video/mp4,video/webm,video/quicktime";
                      mediaFile.current.click();
                    }
                  }}
                >
                  <Video size={17} />
                  Video
                </button>
              </div>
              <EditorContent editor={editor} />
            </div>
            <small className="muted">
              Imágenes de hasta 12 MB. Videos de hasta 70 MB y cinco minutos.
            </small>
          </section>
          <aside className="publish-panel">
            <h2>Ficha de publicación</h2>
            <label>
              Categoría
              <select
                aria-label="Categoría"
                value={draft.category}
                onChange={(e) =>
                  change({ category: e.target.value, topic: "" })
                }
              >
                <option value="">Elegir categoría</option>
                {sections.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Ámbito
              <select
                aria-label="Ámbito"
                value={draft.topic}
                disabled={!cat}
                onChange={(e) => change({ topic: e.target.value })}
              >
                <option value="">Elegir ámbito</option>
                {cat?.topics.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Bajada <small>Opcional</small>
              <textarea
                rows={3}
                maxLength={450}
                value={draft.summary}
                onChange={(e) => change({ summary: e.target.value })}
                placeholder="Una descripción breve de tu nota"
              />
            </label>
            {!draft.summary && (
              <small className="auto-summary">
                {excerpt(draft)
                  ? "Bajada automática · " + excerpt(draft)
                  : "Si la dejás vacía, se tomará un fragmento de tu nota."}
              </small>
            )}
            <label>
              Imagen de portada <small>Opcional</small>
            </label>
            {cover && (
              <img
                className="cover-thumb"
                src={cover}
                alt="Portada seleccionada"
              />
            )}
            <div className="actions">
              <button
                className="btn outline"
                disabled={!!busy}
                onClick={() => coverFile.current?.click()}
              >
                <ImagePlus size={15} />
                {cover ? "Cambiar imagen" : "Subir imagen"}
              </button>
              {draft.cover && (
                <button
                  className="icon-btn"
                  aria-label="Quitar imagen de portada"
                  onClick={() => change({ cover: "" })}
                >
                  <X size={16} />
                </button>
              )}
            </div>
            <button
              className="btn outline full"
              disabled={conflict || publishing}
              onClick={() => void save().catch(() => {})}
            >
              <Save size={15} />
              Guardar borrador
            </button>
          </aside>
        </div>
      )}
      <input
        className="sr-only"
        type="file"
        ref={mediaFile}
        aria-label="Archivo multimedia"
        onChange={(e) => {
          if (e.target.files?.[0]) void uploadMedia(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <input
        className="sr-only"
        type="file"
        ref={coverFile}
        aria-label="Archivo de portada"
        accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={(e) => {
          if (e.target.files?.[0]) void uploadMedia(e.target.files[0], true);
          e.target.value = "";
        }}
      />
    </div>
  );
}
