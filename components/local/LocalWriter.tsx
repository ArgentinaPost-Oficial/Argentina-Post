import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { EditorContent, useEditor } from "@tiptap/react";
import { Toolbar } from "@/components/editor/Toolbar";
import { extensions } from "@/components/editor/extensions";
import { blank, type Draft } from "@/lib/document";
import { section, sections, slugify } from "@/lib/catalog";

// The portable text edition has no media server.
const textExtensions = extensions.filter((extension) => extension.name !== "media");
const format = "argentina-post/borrador-local/1";

function LocalWriter() {
  const [name, setName] = useState("");
  const [draft, setDraft] = useState<Draft>(blank);
  const [message, setMessage] = useState("");
  const [dirty, setDirty] = useState(false);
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
  function download() {
    if (!editor) return;
    const record = { format, name, draft: { ...draft, body: editor.getJSON() } };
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
      const body = editor.schema.nodeFromJSON(d.body);
      body.check();
      editor.commands.setContent(body, { emitUpdate: false, errorOnInvalidContent: true });
      setName(record.name);
      setDraft({ ...blank, title: d.title, category: d.category, topic: d.topic, summary: d.summary });
      setDirty(false);
      setMessage("Borrador abierto.");
    } catch {
      setMessage("No se pudo abrir el archivo. Elegí un borrador .argpost.json guardado con este editor.");
    }
  }
  return <main className="local-sheet">
    <header className="local-masthead">Argentina Post</header>
    <h1>Editor local</h1>
    <p>Escribí sin conexión. Guardá el borrador en un archivo antes de cerrar.</p>
    <div className="local-fields">
      <label>Nombre de autor<input value={name} onChange={e => { setName(e.target.value); changed(); }} /></label>
      <label>Título<input value={draft.title} maxLength={200} onChange={e => update({ title: e.target.value })} /></label>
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
      <input hidden type="file" accept=".json" ref={picker} onChange={e => { void restore(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
    <p role="status">{message || (dirty ? "Cambios sin guardar" : "")}</p>
  </main>;
}
createRoot(document.getElementById("root")!).render(<LocalWriter />);
