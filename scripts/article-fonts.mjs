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
  return faces.join("\n");
}
