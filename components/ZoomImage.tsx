"use client";
import {useRef} from "react";

export function ZoomImage({src,alt}:{src:string;alt:string}){
 const dialog=useRef<HTMLDialogElement>(null);
 const open=()=>{
   const target=dialog.current;
   if(!target)return;
   target.querySelector("img")!.src=src;
   target.showModal();
 };
 return <>
   <img src={src} alt={alt} loading="lazy" decoding="async" role="button" aria-label={"Ampliar imagen "+alt} tabIndex={0} onClick={open}
     onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();open()}}}/>
   <dialog className="photo-dialog" ref={dialog} aria-label="Imagen ampliada" onClick={()=>dialog.current?.close()}>
     <button type="button">Cerrar ×</button><img alt={alt}/>
   </dialog>
 </>;
}
