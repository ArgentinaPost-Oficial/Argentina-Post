const site = "https://argentina-post.reddark4358.workers.dev";
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
function reserved(name) {
  const variants = "аαдԁмιіıӏиηոпн4@!";
  const compact = name.normalize("NFKD").toLowerCase()
    .replace(/[аαдԁмιіıӏиηոпн4@!]/gu,c=>"aaddmiiiiinnnnaai"[variants.indexOf(c)])
    .replace(/[^\p{Letter}\p{Number}]/gu,"");
  return /^(argentinapost)?ad(m|rn)[i1l]n(istradora?|istrator)?(argentinapost|cuentaoficial|oficial|official)*[0-9]*$/.test(compact);
}
export default {
 async fetch(req, env) {
  const url = new URL(req.url), article = url.pathname.slice(1);
  const headers = {"Access-Control-Allow-Origin":site,"Access-Control-Allow-Headers":"Content-Type","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Cache-Control":"no-store"};
  const reply=(data,status=200)=>Response.json(data,{headers,status});
  if (!uuid.test(article)) return reply({},404);
  if (req.method==="OPTIONS") return new Response(null,{status:204,headers});
  if (req.method!=="GET" && req.method!=="POST") return reply({},405);
  if (req.method==="POST" && (req.headers.get("Origin")!==site || !req.headers.get("Content-Type")?.startsWith("application/json"))) return reply({},403);
  const exists=await fetch(env.SUPABASE_URL+"/rest/v1/post_reader?select=id&id=eq."+article,{headers:{apikey:env.PUBLIC_KEY}});
  if (!exists.ok) return reply({},503);
  if (!(await exists.json()).length) return reply({},404);
  if (req.method==="GET") {
    const before=Number(url.searchParams.get("before")||Number.MAX_SAFE_INTEGER);
    if(!Number.isSafeInteger(before)||before<1)return reply({},400);
    const rows=await env.DB.prepare("SELECT seq,name,body,created FROM comments WHERE article=? AND seq<? ORDER BY seq DESC LIMIT 31").bind(article,before).all();
    return reply({items:rows.results.slice(0,30),more:rows.results.length>30});
  }
  if(Number(req.headers.get("Content-Length")||0)>10000)return reply({},413);
  const raw=await req.text();
  if(raw.length>8000)return reply({},413);
  let data;try{data=JSON.parse(raw)}catch{return reply({},400)}
  const name=typeof data?.name==="string"?data.name.trim():"", body=typeof data?.body==="string"?data.body.trim():"";
  if(reserved(name))return reply({},422);
  if(!body||body.length>1000||name.length>50||!uuid.test(data.ticket))return reply({},400);
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(env.SALT+req.headers.get("CF-Connecting-IP")+Math.floor(Date.now()/30000)));
  const throttle=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
  const result=await env.DB.prepare("INSERT OR IGNORE INTO comments(article,name,body,ticket,throttle) VALUES(?,?,?,?,?)").bind(article,name||"Lector",body,data.ticket,throttle).run();
  if(!result.meta.changes && !await env.DB.prepare("SELECT seq FROM comments WHERE ticket=? AND article=? AND body=?").bind(data.ticket,article,body).first())return reply({},429);
  return reply({ok:true},201);
 }
};
