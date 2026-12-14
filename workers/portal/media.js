// A path is an array of child indexes, never a user-supplied database expression.
export const fileRoute=/^\/archivo\/([0-9a-f-]{36})\/(\d{1,10})\/(\d{1,5}(?:\.\d{1,5}){0,34})$/;
export function detach(row){
 const walk=(node,path)=>{
   if(!node||path.length>35)return;
   if(node.type==="media"&&node.attrs&&path.length){
     node.attrs.src="/archivo/"+row.id+"/"+row.revision+"/"+path.join(".");
   }
   if(Array.isArray(node.content))node.content.forEach((child,i)=>walk(child,[...path,i]));
 };
 walk(row.body,[]);
 if(row.body){delete row.body.thumbnail;delete row.body.web}
}
export function binary(src){
 if(typeof src!=="string"||src.length>16777300)return null;
 const header=/^data:(image\/(?:jpeg|webp|png)|video\/(?:mp4|webm));base64,/.exec(src);
 if(!header)return null;
 try{
   const encoded=src.slice(header[0].length);
   const bytes=typeof Uint8Array.fromBase64==="function"?Uint8Array.fromBase64(encoded):fallback(encoded);
   return new Response(bytes,{headers:{"Content-Type":header[1],"Content-Length":String(bytes.length),"Accept-Ranges":"bytes","Cache-Control":"public, max-age=120","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox"}});
 }catch{return null}
}
function fallback(encoded){
 const data=atob(encoded),bytes=new Uint8Array(data.length);
 for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i);
 return bytes;
}
export async function partial(response,range){
 if(!range||response.status!==200)return response;
 const size=Number(response.headers.get("content-length"));
 const match=/^bytes=(\d*)-(\d*)$/.exec(range);
 const start=match?.[1]?Number(match[1]):Math.max(0,size-Number(match?.[2]));
 const end=match?.[1]&&match[2]?Math.min(Number(match[2]),size-1):size-1;
 if(!match||(!match[1]&&!match[2])||start>end||start>=size)return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+size}});
 const headers=new Headers(response.headers);
 headers.set("Content-Range","bytes "+start+"-"+end+"/"+size);
 headers.set("Content-Length",String(end-start+1));
 return new Response((await response.arrayBuffer()).slice(start,end+1),{status:206,headers});
}
