import { isPortableVideo } from "./portableVideo";
import { section, uuidPattern } from "./catalog";
import { isPortableImage, imageLimit } from "./portableImage";
export type Attrs = Record<string, any>;
export type Mark = { type: string; attrs?: Attrs };
export type DocNode = {
  type: string;
  text?: string;
  attrs?: Attrs;
  marks?: Mark[];
  content?: DocNode[];
};
export type Draft = {
  title: string;
  summary: string;
  category: string;
  topic: string;
  cover: string;
  body: DocNode;
};
export const blank: Draft = {
  title: "",
  summary: "",
  category: "",
  topic: "",
  cover: "",
  body: { type: "doc", content: [{ type: "paragraph" }] },
};
export const fontFamilies = [
  "Spectral",
  "Source Sans 3",
  "Lora",
  "Playfair Display",
  "Crimson Text",
  "DM Sans",
  "Barlow Condensed",
  "IBM Plex Mono",
  "Georgia",
  "Arial",
  "monospace",
];
export const fontSizes = [
  "14px",
  "16px",
  "18px",
  "20px",
  "24px",
  "30px",
  "36px",
];
export const widths = [25, 35, 50, 65, 75, 85, 100];
export const alignments = ["left", "center", "right", "justify"];
const colors = /^#[0-9a-f]{6}$/i;
export function safeColor(value: unknown) {
  if (typeof value !== "string") return undefined;
  if (colors.test(value)) return value;
  const rgb = /^rgb\(\s*(\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})\s*\)$/.exec(value);
  if (rgb && rgb.slice(1).every((x) => Number(x) <= 255))
    return (
      "#" +
      rgb
        .slice(1)
        .map((n) => Number(n).toString(16).padStart(2, "0"))
        .join("")
    );
}
export function safeLink(value: unknown) {
  try {
    const u = new URL(String(value));
    return ["http:", "https:", "mailto:"].includes(u.protocol) ? u.href : "";
  } catch {
    return "";
  }
}
export function assetId(src: unknown) {
  if (typeof src !== "string" || !src.startsWith("/api/medios/")) return "";
  const id = src.slice(12);
  return uuidPattern.test(id) ? id : "";
}
export function safeMedia(s: unknown) {
  return typeof s === "string" &&
    (assetId(s) || /^\/archivo\/[a-f0-9-]{36}\/\d{1,10}\/\d{1,5}(?:\.\d{1,5}){0,34}$/.test(s) || /^\/edicion\/[a-z0-9-]+\.webp$/.test(s))
    ? s
    : "";
}
function cleanMark(mark: Mark): Mark[] {
  if (["bold", "italic", "strike", "underline", "code"].includes(mark?.type))
    return [{ type: mark.type }];
  const a = mark?.attrs || {};
  if (mark?.type === "link" && safeLink(a.href))
    return [{ type: "link", attrs: { href: safeLink(a.href) } }];
  if (mark?.type === "highlight")
    return [
      { type: "highlight", attrs: { color: safeColor(a.color) || "#fff0a3" } },
    ];
  if (mark?.type === "textStyle")
    return [
      {
        type: "textStyle",
        attrs: {
          color: safeColor(a.color),
          fontFamily: fontFamilies.includes(a.fontFamily)
            ? a.fontFamily
            : undefined,
          fontSize: fontSizes.includes(a.fontSize) ? a.fontSize : undefined,
        },
      },
    ];
  return [];
}
const allowed = [
  "doc",
  "paragraph",
  "heading",
  "bulletList",
  "orderedList",
  "listItem",
  "blockquote",
  "horizontalRule",
  "hardBreak",
  "codeBlock",
  "table",
  "tableRow",
  "tableHeader",
  "tableCell",
  "media",
];
export function normalizeBody(input: unknown, portable = false): DocNode {
  let size = 0;
  let images = 0;
  function node(n: DocNode, depth: number): DocNode | null {
    if (!n || typeof n !== "object" || depth > 35 || ++size > 18000)
      throw Error("La estructura del documento es demasiado grande.");
    if (n.type === "text")
      return typeof n.text === "string" && n.text
        ? {
            type: "text",
            text: n.text,
            marks: (Array.isArray(n.marks) ? n.marks : [])
              .slice(0, 12)
              .flatMap(cleanMark),
          }
        : null;
    if (!allowed.includes(n.type)) return null;
    const a = n.attrs || {},
      attrs: Attrs = {};
    if (n.type === "media") {
      let src = safeMedia(a.src);
      if (portable && a.kind === "video" && isPortableVideo(a.src)) src=a.src;
      if (portable && a.kind !== "video" && isPortableImage(a.src)) {
        if (++images > imageLimit) throw Error("Podés agregar hasta " + imageLimit + " imágenes por nota.");
        src = a.src;
      }

      if (!src) return null;
      return {
        type: "media",
        attrs: {
          src,
          kind: a.kind === "video" ? "video" : "image",
          width: Math.max(
            20,
            Math.min(100, Math.round(Number(a.width) || 100)),
          ),
          align: ["center", "right"].includes(a.align) ? a.align : "left",
          alt: String(a.alt || "").slice(0, 500),
          caption: String(a.caption || "").slice(0, 500),
        },
      };
    }
    if (n.type === "heading")
      attrs.level = Math.max(2, Math.min(4, Number(a.level) || 2));
    if (["paragraph", "heading"].includes(n.type)) {
      attrs.textAlign = alignments.includes(a.textAlign) ? a.textAlign : "left";
      attrs.indent = Math.max(
        0,
        Math.min(5, Math.floor(Number(a.indent) || 0)),
      );
    }
    if (["tableHeader", "tableCell"].includes(n.type)) {
      attrs.colspan = Math.min(20, Math.max(1, Number(a.colspan) || 1));
      attrs.rowspan = Math.min(30, Math.max(1, Number(a.rowspan) || 1));
    }
    if (n.type === "orderedList")
      attrs.start = Math.max(1, Math.min(10000, Number(a.start) || 1));
    const children = Array.isArray(n.content)
      ? n.content
          .map((c) => node(c, depth + 1))
          .filter((c): c is DocNode => !!c)
      : [];
    return {
      type: n.type,
      attrs,
      ...(children.length ? { content: children } : {}),
    };
  }
  if (!input || typeof input !== "object" || (input as DocNode).type !== "doc")
    throw Error("El cuerpo de la nota es inválido.");
  return node(input as DocNode, 0)!;
}
export const treeText = (n: DocNode): string =>
  n.type === "text"
    ? n.text || ""
    : (n.content || [])
        .map(treeText)
        .join(
          ["doc", "bulletList", "orderedList", "table", "tableRow"].includes(
            n.type,
          )
            ? " "
            : "",
        );
export function figures(n: DocNode): DocNode[] {
  return n.type === "media" ? [n] : (n.content || []).flatMap(figures);
}
const shorten = (s: string, max: number) =>
  s.length <= max
    ? s
    : s
        .slice(0, max - 1)
        .replace(/\s+\S*$/, "")
        .trimEnd() + "…";
export function excerpt(d: Draft) {
  if (d.summary.trim()) return d.summary.trim();
  const p = (d.body.content || [])
    .filter((n) => !["heading", "media"].includes(n.type))
    .map(treeText)
    .find((t) => t.trim());
  const source =
    p ||
    figures(d.body).find((f) => f.attrs?.caption)?.attrs?.caption ||
    [d.title, d.topic].filter(Boolean).join(" · ");
  return shorten(String(source).replace(/\s+/g, " ").trim(), 210);
}
export const readingTime = (n: DocNode) =>
  Math.max(1, Math.ceil(treeText(n).trim().split(/\s+/).length / 200));
export function validateDraft(raw: Draft, publishing: boolean, portable = false): Draft {
  if (!raw || typeof raw !== "object") throw Error("Falta el borrador.");
  const str = (key: keyof Draft, limit: number) => {
    const v = raw[key];
    if (typeof v !== "string" || v.length > limit)
      throw Error("Revisá el campo " + key + ".");
    return v;
  };
  const d: Draft = {
    title: str("title", 200),
    summary: str("summary", 450),
    category: str("category", 80),
    topic: str("topic", 100),
    cover: safeMedia(raw.cover),
    body: normalizeBody(raw.body, portable),
  };
  if (publishing) {
    d.title = d.title.trim();
    const cat = section(d.category);
    if (
      !d.title ||
      !cat ||
      !(cat.topics as readonly string[]).includes(d.topic)
    )
      throw Error(
        "Completá el título, la categoría y el ámbito antes de publicar.",
      );
    if (!treeText(d.body).trim() && !figures(d.body).length)
      throw Error("Agregá texto, una imagen o un video a la nota.");
  }
  return d;
}
