import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
const token = () => randomBytes(32).toString("hex");
try {
  await writeFile(
    ".env",
    [
      "POSTGRES_PASSWORD=" + token(),
      "S3_SECRET_KEY=" + token(),
      "WEB_PORT=3000",
      "APP_ORIGIN=",
      "GOOGLE_CLIENT_ID=",
      "GOOGLE_API_KEY=",
      "GOOGLE_APP_ID=",
      "",
    ].join("\n"),
    { flag: "wx", mode: 0o600 },
  );
  console.log("Configuración creada en .env.");
} catch (e) {
  if (e.code === "EEXIST") console.log("Se usará el archivo .env existente.");
  else throw e;
}
