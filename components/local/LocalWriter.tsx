import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { EditorContent, useEditor } from "@tiptap/react";
import { Toolbar } from "@/components/editor/Toolbar";
import { extensions } from "@/components/editor/extensions";
import { InsertImage } from "./InsertImage";
import { blank, figures, type Draft } from "@/lib/document";
import { imageLimit, isPortableImage } from "@/lib/portableImage";
import { section, sections, slugify, uuidPattern } from "@/lib/catalog";

import { cachedProfile, CreatorPanel } from "./CreatorPanel";
import { PublishedNotes, type RemoteNote } from "./PublishedNotes";
import { BookOpen, PenLine, UserRound } from "lucide-react";
import { type Creator, CreatorPicture } from "@/components/CreatorIdentity";
import { Body } from "@/components/Body";
import { prepareNote, publishNote, type Publication } from "./publish";

const format = "argentina-post/borrador-local/1";

function LocalWriter() {
  const [profile,setProfile] = useState<Creator|null>(cachedProfile);
  const [view,setView] = useState<"notes"|"write"|"profile">("notes");
  const name = profile?.name || "";
  const [draft, setDraft] = useState<Draft>(blank);
  const [message, setMessage] = useState("");
  const [dirty, setDirty] = useState(false);
  const [publication, setPublication] = useState<Publication>(() => ({ id: crypto.randomUUID(), revision: 0 }));
  const [preview, setPreview] = useState<ReturnType<typeof prepareNote> | null>(null);
  const [sending, setSending] = useState(false);
  const [publishError, setPublishError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const picker = useRef<HTMLInputElement>(null);
  const editor = useEditor({
    extensions,
    content: blank.body,
    editorProps: { attributes: { class: "write-body", "aria-label": "Cuerpo de la nota", role: "textbox", "aria-multiline": "true" } },
    onUpdate: changed,
  });
  function changed() {
    setDirty(true);
    setMessage("");
  }
  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty]);
  function update(fields: Partial<Draft>) {
    setDraft((previous) => ({ ...previous, ...fields }));
    changed();
  }
  function review() {
    if (!editor) return;
    try {
      setPreview(prepareNote({ ...draft, body: editor.getJSON() }, name));
      setPublishError("");
      dialog.current?.showModal();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Revisá los datos de la nota.");
    }
  }
  async function confirmPublication() {
    if (!preview || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setPublishError("");
    try {
      const saved = await publishNote(publication, preview);
      setPublication(saved);

      setDirty(true);
      dialog.current?.close();
      setMessage(publication.revision
        ? "Publicación actualizada. Conserva el mismo enlace y sus likes."
        : "Artículo publicado. Ya podés abrirlo desde Mis publicaciones.");
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : "No se pudo confirmar la publicación.");
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }
  function download() {
    if (!editor) return;
    const record = { format, name, publication, draft: { ...draft, body: editor.getJSON() } };
    const blob = new Blob([JSON.stringify(record)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = (slugify(draft.title) || "borrador") + ".argpost.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 30000);
    setDirty(false);
    setMessage("Descarga iniciada. Conservá el archivo para seguir escribiendo.");
  }
  async function restore(file?: File) {
    if (!file || !editor) return;
    if (dirty && !window.confirm("¿Reemplazar los cambios sin guardar por el borrador elegido?")) return;
    try {
      const record = JSON.parse(await file.text());
      const d = record?.draft;
      if (record.format !== format || typeof record.name !== "string" || !d ||
          !["title", "summary", "category", "topic"].every((field) => typeof d[field] === "string") ||
          d.body?.type !== "doc") throw Error();
      const ref = record.publication;
      if (ref !== undefined && (!ref || typeof ref.id !== "string" || !uuidPattern.test(ref.id) ||
          !Number.isSafeInteger(ref.revision) || ref.revision < 0)) throw Error();
      const body = editor.schema.nodeFromJSON(d.body);
      const images = figures(body.toJSON());
      if (images.length > imageLimit || images.some(n => n.attrs?.kind !== "image" || !isPortableImage(n.attrs?.src)))
        throw Error();
      body.check();
      editor.commands.setContent(body, { emitUpdate: false, errorOnInvalidContent: true });
      setPublication(ref ?? { id: crypto.randomUUID(), revision: 0 });

      setDraft({ ...blank, title: d.title, category: d.category, topic: d.topic, summary: d.summary });
      setDirty(false);
      setView("write");
      setMessage("Borrador abierto.");
    } catch {
      setMessage("No se pudo abrir el archivo. Elegí un borrador .argpost.json guardado con este editor.");
    }
  }
  function openLive(note?: RemoteNote) {
    if (!editor || (dirty && !window.confirm("¿Reemplazar los cambios sin guardar?"))) return;
    const next = note || blank;
    editor.commands.setContent(next.body, { emitUpdate: false });
    setDraft({title:next.title,summary:next.summary,category:next.category,topic:next.topic,cover:"",body:next.body});
    setPublication(note ? {id:note.id,revision:note.revision} : {id:crypto.randomUUID(),revision:0});
    setDirty(false);
    setMessage(note ? "Versión publicada abierta para editar." : "Nuevo borrador.");
    setView("write");
    requestAnimationFrame(()=>document.getElementById("draft-title")?.focus());
  }
  return <main className="local-sheet">
    <header className="desk-header">
      <div className="desk-brand"><span className="desk-wordmark">Argentina<span>Post</span></span><span className="desk-label">Editor local</span></div>
      {profile && <button className="account-chip" aria-label={"Mi perfil, "+profile.name} onClick={()=>setView("profile")}>
        <CreatorPicture name={profile.name} avatar={profile.avatar}/><strong>{profile.name}</strong></button>}
    </header>
    {profile && <nav className="desk-nav" aria-label="Secciones del editor">
      <button aria-current={view==="notes"?"page":undefined} onClick={()=>setView("notes")}><BookOpen/>Publicaciones</button>
      <button aria-current={view==="write"?"page":undefined} onClick={()=>setView("write")}><PenLine/>Redacción</button>
      <button aria-current={view==="profile"?"page":undefined} onClick={()=>setView("profile")}><UserRound/>Mi perfil</button>
    </nav>}
    <div className="desk-section" hidden={!!profile && view!=="profile"}>
      {profile && <div className="section-heading"><h1>Mi perfil</h1></div>}
      <CreatorPanel profile={profile} onProfile={setProfile} onRegistered={()=>setView("profile")}/>
    </div>
    {profile && view==="notes" && <div className="desk-section"><PublishedNotes author={profile.id} name={profile.name}
      onEdit={openLive} onNew={()=>openLive()} onRemoved={id=>{if(publication.id===id){setPublication({id:crypto.randomUUID(),revision:0});setDirty(true);setMessage("Nota retirada. Podés conservar el texto como borrador.");}}}/></div>}
    {profile && <section className="desk-section composition" hidden={view!=="write"} aria-labelledby="compose-heading">
    <div className="section-heading"><h1 id="compose-heading">{publication.revision ? "Editar publicación" : "Redacción"}</h1>
      <button className="secondary-action" onClick={()=>picker.current?.click()}>Abrir borrador</button></div>
    <p className="draft-hint">{publication.revision ? "Al relanzar, la versión editada reemplaza a la que está en el portal." : "Podés escribir sin conexión y guardar el borrador en tu computadora."}</p>
    <div className="local-fields">

      <label>Título<input id="draft-title" value={draft.title} maxLength={200} onChange={e => update({ title: e.target.value })} /></label>
      <label>Categoría<select value={draft.category} onChange={e => update({ category: e.target.value, topic: "" })}>
        <option value="">Elegí una categoría</option>
        {sections.map(s => <option key={s.slug} value={s.slug}>{s.name}</option>)}
      </select></label>
      <label>Ámbito<select value={draft.topic} disabled={!draft.category} onChange={e => update({ topic: e.target.value })}>
        <option value="">Elegí un ámbito</option>
        {section(draft.category)?.topics.map(t => <option key={t}>{t}</option>)}
      </select></label>
      <label className="local-summary">Descripción breve (opcional)<textarea value={draft.summary} maxLength={450} onChange={e => update({ summary: e.target.value })} /></label>
    </div>
    {editor && <InsertImage key={publication.id} editor={editor} />}
    <div className="editor-shell">{editor && <Toolbar editor={editor} />}<EditorContent editor={editor} /></div>
    <div className="local-actions">
      <button className="secondary-action" type="button" onClick={download}>Guardar borrador</button>
      <button className="action-primary" type="button" onClick={review}>{publication.revision ? "Relanzar" : "Publicar artículo"}</button>
      <input hidden type="file" accept=".json" ref={picker} onChange={e => { void restore(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
    <dialog className="publication-review" ref={dialog} aria-labelledby="review-title"
      onCancel={e => { if (inFlight.current) e.preventDefault(); }} onClose={() => setPreview(null)}>
      {preview && <>
        <h2 id="review-title">{publication.revision ? "Revisar corrección" : "Revisar publicación"}</h2>
        <p className="story-section"><strong>{section(preview.category)?.name}</strong> · {preview.topic}</p>
        <h3 className="read-title">{preview.title}</h3>
        <p className="story-deck">{preview.summary}</p>
        <p className="story-credit">Por {preview.author_name}</p>
        <Body doc={preview.body} />
        <p>{publication.revision ? "Se actualizará la nota publicada y conservará su enlace y sus likes." : "Al confirmar, esta nota será pública en Argentina Post."}</p>
        {publishError && <p role="alert">{publishError}</p>}
        <div className="local-actions">
          <button className="btn primary" type="button" disabled={sending} onClick={confirmPublication}>
            {sending ? "Enviando…" : publication.revision ? "Confirmar relanzamiento" : "Confirmar publicación"}
          </button>
          <button className="btn outline" type="button" disabled={sending} onClick={() => dialog.current?.close()}>Volver al borrador</button>
        </div>
      </>}
    </dialog>
    <p role="status">{message || (dirty ? "Cambios sin guardar" : "")}</p>
    </section>}
  </main>;
}
createRoot(document.getElementById("root")!).render(<LocalWriter />);
