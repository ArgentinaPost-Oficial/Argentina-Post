import { articleFonts } from "./article-fonts.mjs";
import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { strToU8, zipSync } from "fflate";

const project = JSON.parse(await readFile("components/local/project.json", "utf8"));
const bundle = await build({
  entryPoints: ["components/local/LocalWriter.tsx"], bundle: true, minify: true,
  write: false, jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' },
});
const css = await readFile("app/globals.css", "utf8");
const localCss = await readFile("components/local/editor.css", "utf8");
const script = bundle.outputFiles[0].text.replaceAll(/<\/script/gi, "<\\/script");
const html = `<!doctype html><html lang="es-AR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src ${project.url}; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; media-src data:; form-action 'none'; base-uri 'none'">
<title>Editor local · Argentina Post</title><style>${await articleFonts()}
${css}\n${localCss}</style></head>
<body><div id="root"></div><script>${script}</script></body></html>`;
await mkdir("public/descargas", { recursive: true });
await writeFile("public/descargas/editor-local.zip", zipSync({
  "Argentina Post - Editor.html": strToU8(html),
  "LICENSE.txt": new Uint8Array(await readFile("LICENSE")),
}));
