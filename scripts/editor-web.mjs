import {externalize} from "./web-assets.mjs";
import { createHash } from "node:crypto";
import { strFromU8, unzipSync } from "fflate";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";
import "./editor-local.mjs";

export async function webEditor(out) {
  const zip = unzipSync(await readFile("public/descargas/editor-local.zip"));
  const media = {};
  const html = externalize(strFromU8(zip["Argentina Post - Editor.html"]),media)
    .replace(/<script>([\s\S]*)<\/script>/,(_,code)=>{
      const path="ap-"+createHash("sha256").update(code).digest("hex").slice(0,20)+".js";
      media[path]=Buffer.from(code);
      return '<script defer src="/'+path+'"></script>';
    })
    .replace("script-src 'unsafe-inline'", "script-src 'self'")
    .replace("font-src data:", "font-src 'self' data:")
    .replace("</head>", '<meta name="robots" content="noindex"></head>')
    .replace('<html lang="es-AR">', '<html lang="es-AR" data-web-editor>')
    .replace(
      "img-src data:",
      "worker-src 'self'; manifest-src 'self'; img-src 'self' data:",
    )
    .replace(
      "</head>",
      '<link rel="manifest" href="/editor/manifest.webmanifest"><link rel="apple-touch-icon" href="/editor/icon-192.png"><meta name="theme-color" content="#bd101c"></head>',
    );
  const manifest = {
    id: "/editor/",
    name: "Argentina Post · Editor",
    short_name: "Editor POST",
    lang: "es-AR",
    scope: "/editor/",
    start_url: "/editor/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#bd101c",
    icons: [192, 512].map((n) => ({
      src: "icon-" + n + ".png",
      sizes: n + "x" + n,
      type: "image/png",
    })),
  };
  const files = {
    ...media,
    "editor/index.html": Buffer.from(html),
    "editor/manifest.webmanifest": Buffer.from(JSON.stringify(manifest)),
  };
  for (const n of [192, 512])
    files["editor/icon-" + n + ".png"] = await sharp("app/icon.svg", {
      density: 576,
    })
      .resize(n, n)
      .png()
      .toBuffer();
  const template = (await readFile("scripts/editor-sw.js", "utf8")).replace("/* media */", JSON.stringify(Object.keys(media).map(path=>"/"+path)).slice(1,-1));
  const hash = createHash("sha256").update(template);
  for (const data of Object.values(files)) hash.update(data);
  files["editor/sw.js"] = Buffer.from(
    template
      .replace("__VERSION__", hash.digest("hex"))
      .replace(
        "__SHELL_HASH__",
        createHash("sha256").update(html).digest("hex"),
      ),
  );
  await mkdir(out + "/editor", { recursive: true });
  for (const [path, data] of Object.entries(files))
    await writeFile(out + "/" + path, data);
  return files;
}
