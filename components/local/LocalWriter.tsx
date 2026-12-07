import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { EditorContent, useEditor } from "@tiptap/react";
import { Toolbar } from "@/components/editor/Toolbar";
import { extensions } from "@/components/editor/extensions";
import { blank, type Draft } from "@/lib/document";
import { section, sections, slugify, uuidPattern } from "@/lib/catalog";

import { cachedProfile, CreatorPanel, type RemoteNote } from "./CreatorPanel";
import { type Creator } from "@/components/CreatorIdentity";
import { Body } from "@/components/Body";
import { prepareNote, publishNote, type Publication } from "./publish";

// The portable text edition has no media server.
const textExtensions = extensions.filter((extension) => extension.name !== "media");
const format = "argentina-post/borrador-local/1";

function LocalWriter() {
  const [profile,setProfile] = useState<Creator|null>(cachedProfile);
  const [refresh,setRefresh] = useState(0);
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
    extensions: textExtensions,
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
      setRefresh(v=>v+1);
      setDirty(true);
      dialog.current?.close();
      setMessage("Publicación confirmada en Supabase. Revisión " + saved.revision + ". Guardá el borrador actualizado para volver a editar esta nota.");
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
      body.check();
      editor.commands.setContent(body, { emitUpdate: false, errorOnInvalidContent: true });
      setPublication(ref ?? { id: crypto.randomUUID(), revision: 0 });

      setDraft({ ...blank, title: d.title, category: d.category, topic: d.topic, summary: d.summary });
      setDirty(false);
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
    document.getElementById("draft-title")?.focus();
  }
  return <main className="local-sheet">
    <header className="local-masthead">Argentina Post</header>
    <h1>Editor local</h1>
    <CreatorPanel profile={profile} onProfile={setProfile} onOpen={openLive} onNew={()=>openLive()} refresh={refresh}
      onRemove={id=>{if(publication.id===id){setPublication({id:crypto.randomUUID(),revision:0});setDirty(true);setMessage("Nota retirada. Podés conservar el texto como borrador.");}}}/>
    {profile && <><p>Escribí sin conexión. Guardá el borrador en un archivo antes de cerrar.</p>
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
    <div className="editor-shell">{editor && <Toolbar editor={editor} />}<EditorContent editor={editor} /></div>
    <div className="local-actions">
      <button className="btn primary" type="button" onClick={download}>Guardar borrador</button>
      <button className="btn outline" type="button" onClick={() => picker.current?.click()}>Abrir borrador</button>
      <button className="btn outline" type="button" onClick={review}>{publication.revision ? "Revisar corrección" : "Publicar"}</button>
      <input hidden type="file" accept=".json" ref={picker} onChange={e => { void restore(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
    <dialog className="publication-review" ref={dialog} aria-labelledby="review-title"
      onCancel={e => { if (inFlight.current) e.preventDefault(); }} onClose={() => setPreview(null)}>
      {preview && <>
        <h2 id="review-title">{publication.revision ? "Revisar corrección" : "Revisar publicación"}</h2>
        <p>{section(preview.category)?.name} · {preview.topic}</p>
        <h3>{preview.title}</h3>
        <p>Por {preview.author_name}</p>
        <p>{preview.summary}</p>
        <Body doc={preview.body} />
        <p>Al confirmar, esta copia será pública. Tu sesión de autor se guarda en este navegador.</p>
        {publishError && <p role="alert">{publishError}</p>}
        <div className="local-actions">
          <button className="btn primary" type="button" disabled={sending} onClick={confirmPublication}>
            {sending ? "Enviando…" : "Confirmar publicación"}
          </button>
          <button className="btn outline" type="button" disabled={sending} onClick={() => dialog.current?.close()}>Volver al borrador</button>
        </div>
      </>}
    </dialog>
    <p role="status">{message || (dirty ? "Cambios sin guardar" : "")}</p>
    </>}
  </main>;
}
createRoot(document.getElementById("root")!).render(<LocalWriter />);
