import "./env";
import { readFile } from "node:fs/promises";
import { pool, tx } from "../lib/db";
import { sections } from "../lib/catalog";
async function main() {
  const sql = await readFile("db/001.sql", "utf8");
  await tx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(1804281)");
    await c.query(sql);
    for (const s of sections)
      for (const t of s.topics)
        await c.query(
          "INSERT INTO topics VALUES ($1,$2) ON CONFLICT DO NOTHING",
          [s.slug, t],
        );
  });
  console.log("Base de Argentina Post lista.");
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
