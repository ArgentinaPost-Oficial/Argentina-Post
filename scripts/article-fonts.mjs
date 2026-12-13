import { readFile } from "node:fs/promises";

export async function articleFonts() {
  const families = [
    "Spectral",
    "Source Sans 3",
    "Lora",
    "Playfair Display",
    "Crimson Text",
    "DM Sans",
    "Barlow Condensed",
    "IBM Plex Mono",
  ];
  const faces = await Promise.all(
    families.map(async (family) => {
      const slug = family.toLowerCase().replaceAll(" ", "-");
      const root = "node_modules/@fontsource/" + slug;
      const [data, license] = await Promise.all([
        readFile(root + "/files/" + slug + "-latin-400-normal.woff2"),
        readFile(root + "/LICENSE", "utf8"),
      ]);
      return (
        "/* " +
        license.replaceAll("*/", "* /") +
        " */\n@font-face{font-family:'" +
        family +
        "';font-style:normal;font-weight:400;font-display:swap;src:url(data:font/woff2;base64," +
        data.toString("base64") +
        ") format('woff2')}"
      );
    }),
  );
  const heavy=await readFile("node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2");
  faces.push("@font-face{font-family:Pared;font-weight:800;font-display:swap;src:url(data:font/woff2;base64,"+heavy.toString("base64")+")}");
  const grain=await readFile("components/local/assets/papel.png");
  faces.push(":root{--paper-grain:url(data:image/png;base64,"+grain.toString("base64")+")}");
  return faces.join("\n");
}
