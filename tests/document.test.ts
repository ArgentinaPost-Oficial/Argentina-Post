import { test } from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  excerpt,
  normalizeBody,
  validateDraft,
  assetId,
  safeColor,
  type Draft,
} from "../lib/document";
test("la bajada manual prevalece y la automática usa el cuerpo", () => {
  const d: Draft = {
    ...blank,
    title: "Primera nota",
    category: "literatura",
    topic: "Libros",
    body: {
      type: "doc",
      content: [
        { type: "heading", content: [{ type: "text", text: "Mi subtítulo" }] },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "El primer párrafo explica la nota." },
          ],
        },
      ],
    },
  };
  assert.equal(excerpt(d), "El primer párrafo explica la nota.");
  assert.equal(
    excerpt({ ...d, summary: "Decisión de la autora." }),
    "Decisión de la autora.",
  );
  assert.equal(validateDraft(d, true).title, d.title);
  assert.throws(() => validateDraft({ ...d, topic: "Física" }, true));
});
test("una nota con solo medios también tiene una bajada", () => {
  const src = "/api/medios/105a57b2-97c0-48ba-aee6-fbe07a774100";
  const d = {
    ...blank,
    title: "Mi ensayo",
    category: "historia",
    topic: "Memoria",
    body: {
      type: "doc",
      content: [
        {
          type: "media",
          attrs: {
            src,
            caption: "Una calle del barrio",
            kind: "image",
            width: 37,
          },
        },
      ],
    },
  };
  assert.equal(excerpt(validateDraft(d, true)), "Una calle del barrio");
  assert.equal(assetId(src), src.slice(12));
  assert.equal(assetId("/api/medios/inexistente"), "");
});
test("el documento conserva el formato admitido", () => {
  const d = normalizeBody({
    type: "doc",
    content: [
      {
        type: "paragraph",
        attrs: { indent: 2, textAlign: "right" },
        content: [
          {
            type: "text",
            text: "Ejemplo",
            marks: [
              { type: "bold" },
              { type: "highlight", attrs: { color: "#abcdef" } },
            ],
          },
        ],
      },
    ],
  });
  assert.equal(d.content?.[0].attrs?.indent, 2);
  assert.equal(d.content?.[0].content?.[0].marks?.[1].attrs?.color, "#abcdef");
  assert.equal(safeColor("rgb(10, 20, 30)"), "#0a141e");
});
