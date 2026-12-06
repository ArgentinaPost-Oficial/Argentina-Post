import "./env";
import { processOne } from "../lib/jobs";
import { pool, rows } from "../lib/db";
let active = true;
process.on("SIGTERM", () => {
  active = false;
});
process.on("SIGINT", () => {
  active = false;
});
async function main() {
  console.log("Procesador de Argentina Post en marcha.");
  let cleanup = 0;
  while (active) {
    try {
      if (Date.now() > cleanup) {
        await rows("DELETE FROM rate_buckets WHERE expires<now()");
        await rows("DELETE FROM sessions WHERE expires<now()");
        await rows("DELETE FROM challenges WHERE expires<now()");
        await rows(
          "DELETE FROM jobs WHERE state IN ('done','failed') AND created<now()-interval '2 days'",
        );
        cleanup = Date.now() + 3600000;
      }
      if (await processOne()) continue;
    } catch (e) {
      console.error("Error del procesador", (e as Error).name);
    }
    await new Promise((r) => setTimeout(r, 750));
  }
  await pool.end();
}
void main();
