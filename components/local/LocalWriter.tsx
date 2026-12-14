import {isPortableVideo,checkVideoDuration} from "@/lib/portableVideo";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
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

import { ThemeSwitch } from "./ThemeSwitch";
import { EditorUpdate } from "./EditorUpdate";
import { listDrafts, readDraft, storeDraft, type DeviceDraft, type DraftEntry } from "./deviceDrafts";

const webEditor = document.documentElement.hasAttribute("data-web-editor");
const format = "argentina-post/borrador-local/1";

function LocalWriter() {
  const [profile,setProfile] = useState<Creator|null>(cachedProfile);
  const [view,setView] = useState<"notes"|"write"|"profile"|"drafts">("notes");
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
  const [entries,setEntries] = useState<DraftEntry[]>([]);
  const [ownerReady,setOwnerReady] = useState("");
  const [saveStatus,setSaveStatus] = useState("");
  const [change,setChange] = useState(0);
  const slot = useRef(crypto.randomUUID() as string);
  const tokens = useRef(new Map<string,string>());
  const [mobilePreview,setMobilePreview]=useState(false);
  const [focus,setFocus]=useState(false);
  const [stats,setStats]=useState({words:0,chars:0});
  const queued=useRef<{key:string;flush:()=>void;cancel:()=>void}|null>(null);
  const pending = useRef(Promise.resolve(true));
  const sheet = useRef<HTMLElement>(null);
  const topbar = useRef<HTMLDivElement>(null);
  const editor = useEditor({
    extensions,
    content: blank.body,
    editorProps: { attributes: { class: "write-body", "aria-label": "Cuerpo de la nota", role: "textbox", "aria-multiline": "true" } },
    onUpdate: changed,
  });
  function loadDevice(record:DeviceDraft) {
    if (!editor) return;
    editor.commands.setContent(record.draft.body,{emitUpdate:false,errorOnInvalidContent:true});
    slot.current=record.key;
    tokens.current.set(record.key,record.token);
    setPublication(record.publication);
    setDraft(record.draft);
    setChange(0);
    setDirty(false);
    setSaveStatus("Guardado en este dispositivo");
    setMessage("");
    setView("write");
  }
  useEffect(()=>{
    if (!webEditor || !editor || !profile) return;
    let active=true;
    const owner=profile.id;
    void (async()=>{
      const found=await listDrafts(owner);
      const recent=found.length ? await readDraft(found[0].key) : undefined;
      if (active) {
        setEntries(found);
        if (recent?.owner===owner) loadDevice(recent);
      }
    })().catch(()=>{if(active)setSaveStatus("No se pudo abrir el guardado local. Exportá una copia de tu borrador.");})
      .finally(()=>{if(active)setOwnerReady(owner);});
    return ()=>{active=false;};
  },[editor,profile?.id]);
  function flush(){
    queued.current?.flush();
    return pending.current;
  }
  useEffect(()=>{
    const save=()=>{if(document.hidden)void flush()};
    document.addEventListener("visibilitychange",save);
    window.addEventListener("pagehide",flush);
    return ()=>{document.removeEventListener("visibilitychange",save);window.removeEventListener("pagehide",flush);void flush()};
  },[]);
  useEffect(()=>{
    if(view!=="write")void flush();
    if(!editor||view!=="write")return;
    const timer=setTimeout(()=>{
      const text=editor.getText().trim();
      setStats({words:text?text.split(/\s+/u).length:0,chars:text.length});
    },300);
    return ()=>clearTimeout(timer);
  },[editor,view,change,draft,publication]);
  useLayoutEffect(()=>{
    if (!webEditor || !editor || !profile || ownerReady!==profile.id || !change) return;
    let current=true;
    const key=slot.current, doc=editor.state.doc,owner=profile.id;
    if(queued.current?.key===key)queued.current.cancel();
    else void flush();
    setSaveStatus("Guardando…");
    const enqueue=()=>{
    clearTimeout(timer);
    queued.current=null;
    const record:DeviceDraft={key,owner,draft:{...draft,body:doc.toJSON()},publication,modified:Date.now(),token:crypto.randomUUID()};
    pending.current=pending.current.then(async()=>{
      try {
        await storeDraft(record,tokens.current.get(record.key));
        tokens.current.set(record.key,record.token);
        const entry={key:record.key,title:record.draft.title,modified:record.modified};
        setEntries(previous=>[entry,...previous.filter(r=>r.key!==entry.key)]);
        if(current){setDirty(false);setSaveStatus("Guardado en este dispositivo");}
        return true;
      } catch {
        if(current){setDirty(true);setSaveStatus("No se pudo guardar en este dispositivo. Exportá el borrador antes de cerrar o actualizar.");}
        return false;
      }
    });
    };
    const timer=setTimeout(enqueue,350);
    queued.current={key,flush:enqueue,cancel:()=>clearTimeout(timer)};
    return ()=>{current=false;};
  },[change, draft, publication, editor, profile?.id, ownerReady]);
  async function openDevice(key:string) {
    if (!profile || (!await flush() && dirty)) return;
    try {
      const record=await readDraft(key);
      if (record?.owner===profile.id) loadDevice(record);
    } catch {setMessage("No se pudo abrir el borrador guardado.");}
  }
  async function duplicate(key:string){
    if(!profile||!await flush())return;
    try{
      const base=await readDraft(key);
      if(!base||base.owner!==profile.id)throw Error();
      const copy={...base,key:crypto.randomUUID(),token:crypto.randomUUID(),publication:{id:crypto.randomUUID(),revision:0},modified:Date.now(),draft:{...base.draft,title:("Copia de "+base.draft.title).slice(0,200)}};
      await storeDraft(copy,undefined);
      setEntries(await listDrafts(profile.id));
      loadDevice(copy);
    }catch{setMessage("No se pudo duplicar el borrador. Revisá el almacenamiento disponible.")}
  }
  function changed() {
    setChange(n=>n+1);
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
  async function review() {
    if (!editor) return;
    try {
      const note=prepareNote({ ...draft, body: editor.getJSON() }, name);
      const videos=figures(note.body).filter(n=>n.attrs?.kind==="video");
      if(videos.length>1)throw Error("Podés agregar un video por publicación.");
      for(const n of videos)await checkVideoDuration(n.attrs!.src);
      setPreview(note);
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
      if(webEditor)setChange(n=>n+1);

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
      if (images.filter(n=>n.attrs?.kind!=="video").length > imageLimit || images.filter(n=>n.attrs?.kind==="video").length>1 || images.some(n => n.attrs?.kind==="video" ? !isPortableVideo(n.attrs.src) : !isPortableImage(n.attrs?.src)))
        throw Error();
      body.check();
      editor.commands.setContent(body, { emitUpdate: false, errorOnInvalidContent: true });
      setPublication(ref ?? { id: crypto.randomUUID(), revision: 0 });

      slot.current=crypto.randomUUID();
      if(webEditor)setChange(n=>n+1);
      setDraft({ ...blank, body:body.toJSON(), title: d.title, category: d.category, topic: d.topic, summary: d.summary });
      setDirty(false);
      setView("write");
      setMessage("Borrador abierto.");
    } catch {
      setMessage("No se pudo abrir el archivo. Elegí un borrador .argpost.json guardado con este editor.");
    }
  }
  function openLive(note?: RemoteNote) {
    if (!editor || (dirty && !window.confirm("¿Reemplazar los cambios sin guardar?"))) return;
    slot.current=crypto.randomUUID();
    setChange(0);
    setSaveStatus("");
    const next = note || blank;
    editor.commands.setContent(next.body, { emitUpdate: false });
    setDraft({title:next.title,summary:next.summary,category:next.category,topic:next.topic,cover:"",body:next.body});
    setPublication(note ? {id:note.id,revision:note.revision} : {id:crypto.randomUUID(),revision:0});
    setDirty(false);
    setMessage(note ? "Versión publicada abierta para editar." : "Nuevo borrador.");
    setView("write");
    requestAnimationFrame(()=>document.getElementById("draft-title")?.focus());
  }
  useEffect(()=>{
    const bar = topbar.current, host = sheet.current;
    if (!bar || !host) return;
    const update = () => host.style.setProperty("--desk-top-h", bar.offsetHeight + "px");
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    update();
    return () => observer.disconnect();
  },[]);
  return <main className="local-sheet" ref={sheet}>
    <div className="desk-top" ref={topbar}>
      <header className="desk-header">
        <div className="desk-brand"><span className="desk-wordmark">Argentina<span>Post</span></span><span className="desk-label">{webEditor ? "Editor" : "Editor local"}</span></div>
        <div className="desk-utilities"><ThemeSwitch/>
        {profile && <button className="account-chip" aria-label={"Mi perfil, "+profile.name} onClick={()=>setView("profile")}>
          <CreatorPicture name={profile.name} avatar={profile.avatar}/><strong>{profile.name}</strong></button>}
      </div></header>
      {profile && (!webEditor || ownerReady===profile.id) && <nav className="desk-nav" aria-label="Secciones del editor">
        <button aria-current={view==="notes"?"page":undefined} onClick={()=>setView("notes")}><BookOpen/>Publicaciones</button>
        {webEditor&&<button aria-current={view==="drafts"?"page":undefined} onClick={()=>setView("drafts")}>Borradores ({entries.length})</button>}
        <button aria-current={view==="write"?"page":undefined} onClick={()=>setView("write")}><PenLine/>Redacción</button>
        <button aria-current={view==="profile"?"page":undefined} onClick={()=>setView("profile")}><UserRound/>Mi perfil</button>
      </nav>}
    </div>
    {webEditor && <EditorUpdate save={flush} enabled={!!profile && ownerReady===profile.id && view==="write" && !preview && !sending} />}
    {webEditor && !profile && <p>¿Ya publicaste con el editor descargable? Elegí «Recuperar mi cuenta» y usá tu código privado.</p>}
    <div className="desk-section" hidden={!!profile && view!=="profile"}>
      {profile && <div className="section-heading"><h1>Mi perfil</h1></div>}
      <CreatorPanel profile={profile} onProfile={setProfile} onRegistered={()=>setView("profile")}/>
    </div>
    {profile && (!webEditor || ownerReady===profile.id) && view==="notes" && <div className="desk-section publication-library"><PublishedNotes drafts={webEditor?entries.length:undefined} author={profile.id} name={profile.name}
      onEdit={openLive} onNew={()=>openLive()} onRemoved={id=>{if(publication.id===id){setPublication({id:crypto.randomUUID(),revision:0});setDirty(true);if(webEditor)setChange(n=>n+1);setMessage("Nota retirada. Podés conservar el texto como borrador.");}}}/></div>}
    {profile && webEditor && view==="drafts" && <section className="desk-section drafts-panel">
      <div className="section-heading"><h1>Borradores</h1><button className="primary" onClick={()=>openLive()}>Nueva nota</button></div>
      <p>Guardados en este dispositivo. Al duplicar una nota se crea un artículo independiente.</p>
      {!entries.length&&<p>Todavía no hay borradores.</p>}
      {entries.map(row=><article className="draft-row" key={row.key}><div><time>{new Date(row.modified).toLocaleString("es-AR")}</time><h2>{row.title||"Sin título"}</h2></div>
        <button className="secondary-action" onClick={()=>void openDevice(row.key)}>Abrir</button>
        <button className="secondary-action" onClick={()=>void duplicate(row.key)}>Duplicar</button></article>)}
    </section>}
    {profile && <section className="desk-section composition" data-focus={focus} hidden={view!=="write"} aria-labelledby="compose-heading">
    <div className="section-heading"><h1 id="compose-heading">{publication.revision ? "Editar publicación" : "Redacción"}</h1>
      <button className="secondary-action" onClick={()=>picker.current?.click()}>Abrir borrador</button></div>
    {webEditor && entries.length>0 && <details className="device-library"><summary>Borradores en este dispositivo ({entries.length})</summary>
      {entries.map(row=><button key={row.key} className="secondary-action" onClick={()=>void openDevice(row.key)}>{row.title || "Sin título"} · {new Date(row.modified).toLocaleString("es-AR")}</button>)}
    </details>}
    <p className="draft-hint">{publication.revision ? "Al relanzar, la versión editada reemplaza a la que está en el portal." : "Podés escribir sin conexión y guardar el borrador en tu computadora."}</p>
    <div className="mesa-layout">
      <div className="mesa-sheet">
        <div className="local-fields">      <label>Título<input id="draft-title" value={draft.title} maxLength={200} onChange={e => update({ title: e.target.value })} /></label>
      <label className="local-summary">Descripción breve (opcional)<textarea value={draft.summary} maxLength={450} onChange={e => update({ summary: e.target.value })} /></label>
</div>
        <div className="writing-meter"><span>{stats.words} palabras · {stats.chars} caracteres · {Math.max(1,Math.ceil(stats.words/220))} min</span>
          <button type="button" aria-pressed={focus} onClick={()=>setFocus(!focus)}>{focus?"Mostrar herramientas":"Concentración"}</button>
        </div>
        <div className="editor-shell"><EditorContent editor={editor} /></div>
      </div>
      <aside className="mesa-rail">
        <section className="mesa-card"><h2>Formato</h2>{editor && <Toolbar editor={editor} />}
          {editor && <InsertImage key={publication.id} editor={editor} />}</section>
        <section className="mesa-card"><h2>Ficha de la nota</h2><div className="local-fields">      <label>Categoría<select value={draft.category} onChange={e => update({ category: e.target.value, topic: "" })}>
        <option value="">Elegí una categoría</option>
        {sections.map(s => <option key={s.slug} value={s.slug}>{s.name}</option>)}
      </select></label>
      <label>Ámbito<select value={draft.topic} disabled={!draft.category} onChange={e => update({ topic: e.target.value })}>
        <option value="">Elegí un ámbito</option>
        {section(draft.category)?.topics.map(t => <option key={t}>{t}</option>)}
      </select></label>
</div></section>
      </aside>
    </div>
    <div className="local-actions">
      <button className="secondary-action" type="button" onClick={download}>{webEditor ? "Exportar borrador" : "Guardar borrador"}</button>
      <button className="action-primary" type="button" onClick={review}>{publication.revision ? "Relanzar" : "Publicar artículo"}</button>
      <input hidden type="file" accept=".json" ref={picker} onChange={e => { void restore(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
    <dialog className="publication-review" ref={dialog} aria-labelledby="review-title"
      onCancel={e => { if (inFlight.current) e.preventDefault(); }} onClose={() => setPreview(null)}>
      {preview && <>
        <h2 id="review-title">{publication.revision ? "Revisar corrección" : "Revisar publicación"}</h2>
        <p className="story-section"><strong>{section(preview.category)?.name}</strong> · {preview.topic}</p>
        <button type="button" className="secondary-action" aria-pressed={mobilePreview} onClick={()=>setMobilePreview(!mobilePreview)}>{mobilePreview?"Vista de escritorio":"Vista móvil"}</button>
        <div className={mobilePreview?"preview-phone":""}>
        <h3 className="read-title">{preview.title}</h3>
        <p className="story-deck">{preview.summary}</p>
        <p className="story-credit">Por {preview.author_name}</p>
        <Body doc={preview.body} /></div>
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
    {webEditor && <p role="status">{saveStatus}</p>}
    <p role="status">{message || (dirty && !webEditor ? "Cambios sin guardar" : "")}</p>
    </section>}
  </main>;
}
createRoot(document.getElementById("root")!).render(<LocalWriter />);
