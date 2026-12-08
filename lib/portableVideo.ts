export const videoBytes=12*1024*1024;
export function isPortableVideo(value:unknown):value is string {
 return typeof value==="string" && value.length<=Math.ceil(videoBytes/3)*4+32 &&
   /^data:video\/(?:mp4|webm);base64,/.test(value);
}
export async function checkVideoDuration(src:string){
 const video=document.createElement("video");
 try{
  const seconds=await new Promise<number>((resolve,reject)=>{
   const fail=()=>{clearTimeout(timer);reject(Error("No se pudo comprobar la duración. Elegí un MP4 o WebM con duración conocida."))};
   const timer=setTimeout(fail,15000);
   video.onloadedmetadata=()=>{clearTimeout(timer);resolve(video.duration)};
   video.onerror=fail;video.preload="metadata";video.src=src;
  });
  if(!Number.isFinite(seconds)||seconds<=0||seconds>180)throw Error("El video debe durar como máximo 3 minutos y tener una duración verificable.");
 }finally{video.onloadedmetadata=null;video.onerror=null;video.removeAttribute("src");video.load()}
}
export async function prepareVideo(file:File){
 if(!["video/mp4","video/webm"].includes(file.type)||file.size>videoBytes)throw Error("Elegí un MP4 o WebM de hasta 12 MB.");
 const src=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(Error("No se pudo leer el video."));r.readAsDataURL(file)});
 await checkVideoDuration(src);return src;
}
