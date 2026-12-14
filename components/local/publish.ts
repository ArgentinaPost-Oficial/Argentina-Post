import {isPortableVideo} from "@/lib/portableVideo";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { excerpt, treeText, figures, validateDraft, type Draft } from "@/lib/document";
import { isPortableImage } from "@/lib/portableImage";
import project from "./project.json";

export type Publication = { id: string; revision: number };

export function prepareNote(draft: Draft, name: string) {
  const author_name = name.trim();
  if (!author_name) throw Error("Ingresá tu nombre de autor.");
  if (figures(draft.body).some(n => n.attrs?.kind === "video" ? !isPortableVideo(n.attrs.src) : !isPortableImage(n.attrs?.src)))
    throw Error("Volvé a insertar el archivo multimedia.");
  const note = validateDraft(draft, true, true);
  if (!treeText(note.body).trim()) throw Error("Escribí al menos una línea de texto en el cuerpo de la nota.");
  return {
    author_name, title: note.title, summary: excerpt(note), category: note.category,
    topic: note.topic, body: note.body,
  };
}

let client: SupabaseClient | undefined;
export function authorClient() {
  return client ??= createClient(project.url, project.publishableKey, {
    auth: { persistSession: true, detectSessionInUrl: false, storage: localStorage },
  });
}
export async function authorSession(create = false) {
  try {
    localStorage.setItem("argentina-post.storage-check", "1");
    localStorage.removeItem("argentina-post.storage-check");
  } catch {
    throw Error("Permití guardar datos en este navegador para conservar la sesión de autor.");
  }
  const client = authorClient();
  const existing = await client.auth.getSession();
  if (existing.error) throw Error("No se pudo recuperar tu sesión de autor. Volvé a intentar con conexión.");
  let session = existing.data.session;
  if (!session) {
    if (!create)
      throw Error("Falta la sesión de esta firma. Abrí el editor original en el navegador donde publicaste.");
    const login = await client.auth.signInAnonymously();
    if (login.error || !login.data.session) {
      if (login.error?.code === "anonymous_provider_disabled")
        throw Error("La publicación con nombre todavía está desactivada en Supabase.");
      throw Error("No se pudo iniciar la sesión de autor. Revisá la conexión y volvé a intentar.");
    }
    session = login.data.session;
  }
  return { db: client, author: session.user.id };
}

// JSONB can return object fields in a different order from the editor.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") {
    const entries = Object.entries(value).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0);
    return "{" + entries.map(([k,v]) => JSON.stringify(k) + ":" + canonical(v)).join(",") + "}";
  }
  return JSON.stringify(value);
}

export async function publishNote(ref: Publication, note: ReturnType<typeof prepareNote>): Promise<Publication> {
  if (!navigator.onLine) throw Error("Estás sin conexión. Podés guardar el borrador y publicar cuando vuelvas a conectarte.");
  const { db } = await authorSession();
  const cover=figures(note.body).find(n=>n.attrs?.kind==="image");
  let thumbnail="";
  if(cover){
    const img=new Image();img.src=cover.attrs!.src;await img.decode();
    const canvas=document.createElement("canvas");canvas.width=Math.min(480,img.naturalWidth);canvas.height=Math.max(1,Math.round(canvas.width*img.naturalHeight/img.naturalWidth));
    canvas.getContext("2d")!.drawImage(img,0,0,canvas.width,canvas.height);thumbnail=canvas.toDataURL("image/webp",0.73);if(!isPortableImage(thumbnail))thumbnail=canvas.toDataURL("image/jpeg",0.68);
  }
  // Keep the offline original editable. The public Worker requests only web,
  // whose media nodes retain their exact position in the original.
  const web=JSON.parse(JSON.stringify(note.body,(key,value)=>key==="src"?undefined:value));
  note={...note,body:{...note.body,...{thumbnail,web}}};
  const table = db.from("post_publications");
  const change = ref.revision === 0
    ? table.insert({ ...note, id: ref.id })
    : table.update(note).eq("id", ref.id).eq("revision", ref.revision);
  const result = await change.select("id,revision").maybeSingle();
  if (result.data) return result.data as Publication;

  // A lost response can leave the write committed. Reconcile a retry by its stable id.
  if (!result.error || result.error.code === "23505") {
    const { data: saved, error } = await table.select("*").eq("id", ref.id).maybeSingle();
    const identity = await db.rpc("post_creator_id");
    if (!error && !identity.error && saved && saved.author_id === identity.data && saved.revision === ref.revision + 1 &&
        Object.entries(note).every(([k,v]) => canonical(v) === canonical(saved[k])))
      return { id: ref.id, revision: saved.revision };
    if (!error) throw Error("La copia publicada cambió, fue retirada o pertenece a otra firma. Conservá tu borrador y abrí la copia local más reciente del autor.");
  }
  throw Error("No pudimos confirmar la publicación. Conservá esta nota y reintentá con conexión.");
}
