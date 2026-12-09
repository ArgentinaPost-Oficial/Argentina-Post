import { gallery } from "../design/portadas/build.mjs";
import { articleFonts } from "./article-fonts.mjs";
import { readdir } from "node:fs/promises";
import sharp from "sharp";
import { webEditor } from "./editor-web.mjs";
import { zipSync } from "fflate";
import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const out = "dist-lector";
await mkdir(out, { recursive: true });
await build({ entryPoints: ["components/reader/Reader.tsx"], bundle: true, minify: true,
  jsx:"automatic", outfile: out + "/lector.js", define: { "process.env.NODE_ENV": '"production"' } });
const css = await Promise.all(["app/globals.css", "components/reader/reader.css"].map(f => readFile(f, "utf8")));
await writeFile(out + "/lector.css", [await articleFonts(), ...css].join("\n"));
await writeFile(out + "/index.html", `<!doctype html><html lang="es-AR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Argentina Post</title>
<link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/lector.css"><script defer src="/lector.js"></script>
</head><body><div id="root"></div><noscript>Activá JavaScript para leer las publicaciones.</noscript></body></html>`);
await writeFile(out + "/icon.svg", await readFile("app/icon.svg"));

// Serve the reader shell on article navigation, including in a static-only Worker.
await writeFile(out + "/_redirects", "/articulo/* / 200\n/autor/* / 200\n");

// Cloudflare Pages accepts a ZIP with index.html at the root for Direct Upload.
const assets = await webEditor(out);
await mkdir(out+"/disenos",{recursive:true});
assets["disenos/index.html"]=await readFile("design/editor.html");
assets["disenos/colon.webp"]=await sharp("public/edicion/colon.webp").resize({width:1000,withoutEnlargement:true}).webp({quality:76}).toBuffer();
for(const path of ["disenos/index.html","disenos/colon.webp"]) await writeFile(out+"/"+path,assets[path]);
for (const name of ["index.html", "lector.js", "lector.css", "icon.svg", "_redirects"]) {
  assets[name] = new Uint8Array(await readFile(out + "/" + name));
}
await mkdir(out+"/miniaturas", {recursive:true});
for (const file of await readdir("public/miniaturas")) {
  const path="miniaturas/"+file;
  assets[path]=await readFile("public/"+path);
  await writeFile(out+"/"+path,assets[path]);
}
const portadas = await gallery();
for (const [path, data] of Object.entries(portadas)) {
  await mkdir(out + "/" + path.slice(0, path.lastIndexOf("/")), { recursive: true });
  await writeFile(out + "/" + path, data);
  assets[path] = data;
}
await mkdir("public/descargas", { recursive: true });
await writeFile("public/descargas/lector-pages.zip", zipSync(assets));
