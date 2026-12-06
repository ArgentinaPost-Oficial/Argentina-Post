import "./env";
import { rows, pool } from "../lib/db";
import { uuidPattern } from "../lib/catalog";
async function main() {
  const id = process.argv[2];
  if (!uuidPattern.test(id || ""))
    throw Error("Indicá el identificador público de la cuenta.");
  const result = await rows(
    "UPDATE accounts SET moderator=true WHERE id=$1 RETURNING name",
    [id],
  );
  if (!result.length) throw Error("Cuenta inexistente.");
  console.log("Moderación habilitada para " + result[0].name);
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
