import {prepareVideo} from "@/lib/portableVideo";
import { useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { ImagePlus } from "lucide-react";
import { figures } from "@/lib/document";
import { imageLimit, isPortableImage } from "@/lib/portableImage";

async function compress(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw Error("Elegí una imagen JPG, PNG o WebP.");
  if (file.size > 12 * 1024 * 1024)
    throw Error("La imagen supera los 12 MB. Elegí una copia más pequeña.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("No se pudo preparar la imagen.");
    for (const size of [1600, 1280, 960, 640, 480]) {
      const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      let src = canvas.toDataURL("image/webp", 0.8);
      if (!src.startsWith("data:image/webp;")) {
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        src = canvas.toDataURL("image/jpeg", 0.8);
      }
      if (isPortableImage(src)) return src;
    }
    throw Error("No se pudo reducir la foto. Probá con una copia más pequeña.");
  } finally {
    bitmap.close();
  }
}

export function InsertImage({ editor }: { editor: Editor }) {
  const picker = useRef<HTMLInputElement>(null);
  const videoPicker=useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function insert(file: File, video=false) {
    const doc = editor.state.doc;
    setBusy(true);
    setError("");
    try {
      if(video && figures(editor.getJSON()).some(n=>n.attrs?.kind==="video"))throw Error("Podés agregar un video por publicación.");
      if (!video && figures(editor.getJSON()).filter(n=>n.attrs?.kind!=="video").length >= imageLimit)
        throw Error(
          "Podés agregar hasta " + imageLimit + " imágenes por nota.",
        );
      const src = video?await prepareVideo(file):await compress(file);
      if (editor.isDestroyed || editor.state.doc !== doc)
        throw Error(
          "La nota cambió mientras se preparaba la imagen. Volvé a insertarla.",
        );
      const media={type:"media",attrs:{kind:video?"video":"image",src}};
      const selection=editor.state.selection;
      const chain=editor.chain().focus();
      if("node" in selection)chain.insertContentAt(selection.to,media).run();
      else chain.insertContent(media).run();
    } catch (cause) {
      setError(
        cause instanceof Error && cause.name === "Error"
          ? cause.message
          : "No se pudo leer la imagen. Probá con otro archivo.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="local-actions">
      <button
        type="button"
        className="secondary-action"
        disabled={busy}
        onClick={() => picker.current?.click()}
      >
        <ImagePlus size={17} />
        {busy ? "Preparando imagen…" : "Añadir imagen"}
      </button>
      <input
        hidden
        ref={picker}
        type="file"
        aria-label="Archivo de imagen"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void insert(file);
        }}
      />
      <button type="button" className="secondary-action" disabled={busy} onClick={()=>videoPicker.current?.click()}>Añadir video</button><small>MP4 o WebM · hasta 3 min y 12 MB</small><input hidden ref={videoPicker} aria-label="Archivo de video" type="file" accept="video/mp4,video/webm" onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void insert(file,true)}}/>
      {error && <span role="alert">{error}</span>}
    </div>
  );
}
