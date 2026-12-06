import "./env";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join, dirname } from "node:path";
import { rows, pool } from "../lib/db";
import { get, put } from "../lib/storage";
type Entry = { key: string; mime: string; sha256: string };
const digest = (data: Buffer) =>
  createHash("sha256").update(data).digest("hex");
async function main() {
  const [action, folder] = process.argv.slice(2);
  if (!folder || !["exportar", "restaurar"].includes(action))
    throw Error("Uso: medios-archivo.ts exportar|restaurar DIRECTORIO");
  const dir = resolve(folder);
  const checked = (k: string) => {
    if (
      !/^(images|videos|incoming|imports)\/[a-f0-9-]{36}(?:\.webp|\.mp4)?$/.test(
        k,
      )
    )
      throw Error("Ruta de medio inválida.");
    return join(dir, k);
  };
  if (action === "exportar") {
    await mkdir(dir, { recursive: true });
    const files = await rows(
      "SELECT storage_key key,mime FROM assets WHERE status='ready' UNION SELECT CASE WHEN kind='video' THEN 'incoming/'||target ELSE target END key,'application/octet-stream' mime FROM jobs WHERE state IN ('queued','running')",
    );
    const entries: Entry[] = [];
    for (const { key, mime } of files) {
      const path = checked(key);
      const bytes = await get(key);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, bytes, { mode: 0o600 });
      entries.push({ key, mime, sha256: digest(bytes) });
    }
    await writeFile(
      join(dir, "manifest.json"),
      JSON.stringify(entries, null, 2),
      { mode: 0o600 },
    );
    console.log("Medios guardados:", entries.length);
    return;
  }
  const entries: Entry[] = JSON.parse(
    await readFile(join(dir, "manifest.json"), "utf8"),
  );
  for (const e of entries) {
    const bytes = await readFile(checked(e.key));
    if (digest(bytes) !== e.sha256)
      throw Error("La copia no coincide con su suma de verificación.");
    await put(e.key, bytes, e.mime);
    if (digest(await get(e.key)) !== e.sha256)
      throw Error("Falló la verificación de restauración.");
  }
  console.log("Medios restaurados y verificados:", entries.length);
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
