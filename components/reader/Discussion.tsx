import {useEffect,useState} from "react";
type Comment={seq:number;name:string;body:string;created:string};
export function Share({title}:{title:string}){
 const [status,setStatus]=useState("");
 async function share(){
   const url=location.origin+location.pathname;
   try{if(navigator.share)await navigator.share({title,url});else{await navigator.clipboard.writeText(url);setStatus("Enlace copiado.")}}
   catch(e){if(!(e instanceof Error&&e.name==="AbortError"))setStatus(url)}
 }
 return <div><button type="button" onClick={share}>Compartir publicación ↗</button>{status&&<p role="status">{status}</p>}</div>
}
export function Discussion({id}:{id:string}){
 const url="https://argentina-post-comentarios.reddark4358.workers.dev/"+id;
 const [items,setItems]=useState<Comment[]>([]),[more,setMore]=useState(false),[busy,setBusy]=useState(false),[name,setName]=useState(""),[body,setBody]=useState(""),[message,setMessage]=useState(""),[ticket,setTicket]=useState(()=>crypto.randomUUID());
 async function load(before?:number){
  const r=await fetch(url+(before?"?before="+before:""));if(!r.ok)throw Error();
  const page=await r.json();setItems(prev=>before?[...prev,...page.items]:page.items);setMore(page.more);
 }
 useEffect(()=>{load().catch(()=>setMessage("No se pudieron cargar los comentarios."))},[id]);
 return <section className="discussion"><h2>Comentarios</h2><form onSubmit={async e=>{
 e.preventDefault();if(busy||!body.trim())return;setBusy(true);setMessage("");
 try{const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,body,ticket})});if(!r.ok)throw Error(r.status===422?"Ese nombre está reservado. Elegí otro.":r.status===429?"Esperá unos segundos antes de volver a comentar.":"No se pudo enviar. Reintentá.");setBody("");setTicket(crypto.randomUUID());setMessage("Comentario publicado.");await load()}catch(err){setMessage(err instanceof Error&&err.message?err.message:"Reintentá.")}finally{setBusy(false)}
 }}><label>Nombre (opcional)<input maxLength={50} value={name} onChange={e=>setName(e.target.value)}/></label><label>Tu comentario<textarea required maxLength={1000} value={body} onChange={e=>setBody(e.target.value)}/></label><button disabled={busy||!body.trim()}>Publicar comentario</button></form><p role="status">{message}</p>{items.map(c=><article key={c.seq}><small>Comentario de lector</small><br/><strong>{c.name}</strong><p>{c.body}</p></article>)}{more&&<button disabled={busy} onClick={async()=>{setBusy(true);try{await load(items.at(-1)?.seq)}catch{setMessage("No se pudieron cargar más comentarios.")}finally{setBusy(false)}}}>Ver más comentarios</button>}</section>
}
