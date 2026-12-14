import { useEffect, useState } from "react";
import project from "./local/project.json";
import { section } from "@/lib/catalog";

type Totals={count:number;likes:number;first:string;topics:string[]};
type Row={category:string;likes:number;published_at:string};

export async function totalsFor(id:string,signal:AbortSignal){
  const totals:Totals={count:0,likes:0,first:"",topics:[]};
  const topics=new Set<string>();
  for(;;){
    const query=new URLSearchParams({select:"category,likes,published_at",author_id:"eq."+id,order:"published_at.asc,id.asc",limit:"500",offset:String(totals.count)});
    const response=await fetch(project.url+"/rest/v1/post_reader?"+query,{headers:{apikey:project.publishableKey},signal});
    if(!response.ok)throw Error();
    const rows:Row[]=await response.json();
    for(const row of rows){
      totals.first ||= row.published_at;
      totals.likes+=Number(row.likes);
      totals.count++;
      topics.add(row.category);
    }
    if(rows.length<500)break;
  }
  totals.topics=[...topics];
  return totals;
}
export function CreatorStats({id,drafts,version,publicPage=false}:{id:string;drafts?:number;version?:number;publicPage?:boolean}){
  const [stats,setStats]=useState<Totals|null>(null);
  const [failed,setFailed]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setFailed(false);
    totalsFor(id,controller.signal).then(data=>{if(!controller.signal.aborted)setStats(data)})
    .catch(()=>{if(!controller.signal.aborted)setFailed(true)});
    return ()=>controller.abort();
  },[id,version,attempt]);
  return <div className="signature-stats">
    <dl>
      <div><dt>Publicaciones</dt><dd>{stats?.count??"—"}</dd></div>
      <div><dt>Me gusta</dt><dd>{stats?.likes??"—"}</dd></div>
      <div><dt>Categorías</dt><dd>{stats?.topics.length??"—"}</dd></div>
      {drafts!==undefined&&<div><dt>Borradores locales</dt><dd>{drafts}</dd></div>}
    </dl>
    {failed&&<button type="button" onClick={()=>retry(n=>n+1)}>Actualizar estadísticas</button>}
    {publicPage&&stats?.first&&<small>Publica desde {new Date(stats.first).toLocaleDateString("es-AR",{month:"long",year:"numeric"})}</small>}
    {publicPage&&stats&&stats.topics.length>1&&<nav aria-label="Filtrar por categoría del autor"><a href={"/autor/"+id}>Todas</a>{stats.topics.map(slug=><a key={slug} href={"/autor/"+id+"?seccion="+encodeURIComponent(slug)}>{section(slug)?.name}</a>)}</nav>}
  </div>
}
