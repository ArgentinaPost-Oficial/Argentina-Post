import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { zipSync } from "fflate";
export async function sourceArchive() {
  const paths = [
    "app",
    "components",
    "lib",
    "db",
    "supabase/migrations",
    "scripts",
    "workers",
    "tests",
    "public",
    ".env.example",
    ".gitignore",
    ".dockerignore",
    "package.json",
    "package-lock.json",
    "tsconfig.json",
    "next.config.ts",
    "next-env.d.ts",
    "Dockerfile",
    "compose.yaml",
    "README.md",
    "LICENSE",
  ];
  const files: Record<string, Uint8Array> = {};
  async function add(name: string, dir: boolean) {
    if (dir) {
      for (const entry of await readdir(name, { withFileTypes: true })) {
        if (
          entry.isSymbolicLink() ||
          entry.name.startsWith(".") ||
          entry.name.endsWith(".zip")
        )
          continue;
        await add(join(name, entry.name), entry.isDirectory());
      }
    } else {
      files["argentina-post/" + name] = new Uint8Array(await readFile(name));
    }
  }
  for (const p of paths)
    await add(p, !p.includes(".") && !["LICENSE", "Dockerfile"].includes(p));
  return zipSync(files, { level: 3 });
}
