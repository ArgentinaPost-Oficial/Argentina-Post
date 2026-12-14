import type { Draft } from "@/lib/document";
import type { Publication } from "./publish";

export interface DeviceDraft {
  key: string;
  owner: string;
  draft: Draft;
  publication: Publication;
  modified: number;
  token: string;
}
let database: Promise<IDBDatabase> | undefined;
function open() {
  return (database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("argentina-post-editor", 2);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("media");
      if(request.result.objectStoreNames.contains("drafts"))return;
      const store = request.result.createObjectStore("drafts", {
        keyPath: "key",
      });
      store.createIndex("recent", ["owner", "modified"]);
    };
    request.onsuccess = () => {
      request.result.onversionchange=()=>{request.result.close();database=undefined};
      resolve(request.result);
    };
    request.onblocked=()=>{database=undefined;reject(Error("Cerrá otras ventanas del editor para actualizar."))};
    request.onerror = () => {
      database = undefined;
      reject(request.error);
    };
  }));
}
export type DraftEntry = { key: string; title: string; modified: number };
export async function listDrafts(owner: string): Promise<DraftEntry[]> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = db
      .transaction("drafts")
      .objectStore("drafts")
      .index("recent")
      .openCursor(
        IDBKeyRange.bound([owner, 0], [owner, Number.MAX_SAFE_INTEGER]),
        "prev",
      );
    const entries: DraftEntry[] = [];
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return resolve(entries);
      const row = cursor.value as DeviceDraft;
      entries.push({
        key: row.key,
        title: row.draft.title,
        modified: row.modified,
      });
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
  });
}
// File bytes belong to the same transaction as their draft. Only the active
// document's source strings are retained between edits.
import type { DocNode } from "@/lib/document";
type Stored = DeviceDraft & { files?:string[] };
let last:{key:string;token:string;references:Map<string,string>}|undefined;
function mapMedia(node:DocNode,fn:(src:string)=>string):DocNode{
  if(node.type==="media"&&typeof node.attrs?.src==="string")
    return {...node,attrs:{...node.attrs,src:fn(node.attrs.src)}};
  if(node.content)return {...node,content:node.content.map(child=>mapMedia(child,fn))};
  return node;
}
function decode(src:string){
  const comma=src.indexOf(",");
  const bytes=atob(src.slice(comma+1));
  const data=new Uint8Array(bytes.length);
  for(let i=0;i<bytes.length;i++)data[i]=bytes.charCodeAt(i);
  return new Blob([data],{type:src.slice(5,src.indexOf(";"))});
}
function encode(blob:Blob){
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
export async function storeDraft(record:DeviceDraft,previous:string|undefined){
  const db=await open();
  const references=new Map<string,string>();
  const writes=new Map<string,Blob>();
  const body=mapMedia(record.draft.body,src=>{
    if(!/^data:(image\/(webp|jpeg)|video\/(mp4|webm));base64,/.test(src))return src;
    let id=references.get(src)??(last?.key===record.key&&last.token===previous?last.references.get(src):undefined);
    if(!id){
      id=crypto.randomUUID();
      writes.set(id,decode(src));
    }
    references.set(src,id);
    return "local:"+id;
  });
  const files=[...references.values()];
  const stored:Stored={...record,draft:{...record.draft,body},files};
  await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(["drafts","media"],"readwrite");
    const drafts=tx.objectStore("drafts"),media=tx.objectStore("media");
    const read=drafts.get(record.key);
    read.onsuccess=()=>{
      const old:Stored|undefined=read.result;
      if(old?.token!==previous||old&&old.owner!==record.owner){tx.abort();return}
      try{
        for(const id of old?.files??[])if(!files.includes(id))media.delete([record.key,id]);
        for(const [id,blob] of writes)media.put(blob,[record.key,id]);
        drafts.put(stored);
      }catch{tx.abort()}
    };
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error??Error("El borrador cambió en otra pestaña."));
  });
  last={key:record.key,token:record.token,references};
}
export async function readDraft(key:string):Promise<DeviceDraft|undefined>{
  const db=await open();
  const refs=new Map<string,Blob>();
  const row=await new Promise<Stored|undefined>((resolve,reject)=>{
    const tx=db.transaction(["drafts","media"]);
    const req=tx.objectStore("drafts").get(key);
    req.onsuccess=()=>{
      for(const id of req.result?.files??[]){
        const file=tx.objectStore("media").get([key,id]);
        file.onsuccess=()=>refs.set(id,file.result);
      }
    };
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
  });
  if(!row?.files)return row;
  const sources=new Map<string,string>();
  for(const [id,blob] of refs){
    if(!blob)throw Error("Archivo local faltante");
    sources.set("local:"+id,await encode(blob));
  }
  row.draft.body=mapMedia(row.draft.body,src=>sources.get(src)??src);
  delete row.files;
  return row;
}
