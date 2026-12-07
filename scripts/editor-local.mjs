import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { strToU8, zipSync } from "fflate";

const project = JSON.parse(await readFile("components/local/project.json", "utf8"));
const bundle = await build({
  entryPoints: ["components/local/LocalWriter.tsx"], bundle: true, minify: true,
  write: false, jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' },
});
const css = await readFile("app/globals.css", "utf8");
const localCss = `
.local-sheet { width: min(850px, 100%); margin: auto; padding: 24px 20px; }
.local-masthead { color: white; background: var(--red); width: fit-content; padding: 2px 12px; font: bold 25px Georgia, serif; }
.local-sheet h1 { font: bold 38px Georgia, serif; margin: 28px 0 8px; }
.local-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 20px 0; }
.local-fields label { display: grid; gap: 4px; font-weight: 600; }
.local-fields input,.local-fields select,.local-fields textarea { padding: 6px 9px; border: 1px solid var(--line); min-width: 0; font-weight: 400; }
.local-summary { grid-column: 1/-1; }
.local-sheet .write-body { font-family: Georgia,serif; }
.local-actions { display: flex; flex-wrap: wrap; gap: 10px; margin: 16px 0; }
.publication-review { width: min(720px, calc(100% - 28px)); max-height: 86vh; padding: 24px; border: 1px solid var(--line); }
.publication-review::backdrop { background: #201b1b88; }
.publication-review h3 { font: bold 30px Georgia,serif; margin: 12px 0; }
.publication-review [role=alert] { color: var(--red); }
.creator-panel { background: #faf8f5; padding: 18px; margin: 18px 0; border-top: 3px solid var(--red); }
.creator-panel fieldset { border: 0; padding: 0; }
.creator-panel legend,.creator-panel h2 { font: bold 24px Georgia,serif; }
.creator-panel li { margin: 12px 0; }
.creator-panel details { margin: 12px 0; }
.creator-panel button { margin: 4px; padding: 5px 10px; cursor:pointer; }
.recovery-key { overflow-wrap:anywhere; user-select:all; }
.official-badge { color:#9b1818; }
@media (max-width: 550px) { .local-fields { grid-template-columns: 1fr; } }
`;
const script = bundle.outputFiles[0].text.replaceAll(/<\/script/gi, "<\\/script");
const html = `<!doctype html><html lang="es-AR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src ${project.url}; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; form-action 'none'; base-uri 'none'">
<title>Editor local · Argentina Post</title><style>${css}\n${localCss}</style></head>
<body><div id="root"></div><script>${script}</script></body></html>`;
await mkdir("public/descargas", { recursive: true });
await writeFile("public/descargas/editor-local.zip", zipSync({
  "Argentina Post - Editor.html": strToU8(html),
  "LICENSE.txt": new Uint8Array(await readFile("LICENSE")),
}));
