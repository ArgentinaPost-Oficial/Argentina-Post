import {createHash} from "node:crypto";

// Keep the downloadable editor self-contained. Both web apps share immutable assets.
export function externalize(source, files) {
  return source.replace(/url\(data:(font\/woff2|image\/png);base64,([a-zA-Z0-9+/=]+)\)/g, (_,mime,data)=>{
    const bytes=Buffer.from(data,"base64");
    const path="ap-"+createHash("sha256").update(bytes).digest("hex").slice(0,20)+"."+mime.split("/")[1];
    files[path]=bytes;
    return "url(/"+path+")";
  });
}
