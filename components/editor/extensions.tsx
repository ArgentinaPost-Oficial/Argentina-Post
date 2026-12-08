"use client";
import { Node, Extension, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Highlight } from "@tiptap/extension-highlight";
import { TextStyleKit } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import { TableKit } from "@tiptap/extension-table";
import {
  ReactNodeViewRenderer,
  NodeViewWrapper,
  type NodeViewProps,
} from "@tiptap/react";
import { useRef } from "react";
import {
  ArrowUp,
  ArrowDown,
  GripVertical,
  Trash2,
  MoveHorizontal,
} from "lucide-react";
import { safeMedia } from "@/lib/document";
function Figure({
  node,
  updateAttributes,
  deleteNode,
  getPos,
  editor,
  selected,
}: NodeViewProps) {
  const a = node.attrs,
    box = useRef<HTMLDivElement>(null);
  function move(direction: number) {
    const pos = getPos();
    if (typeof pos !== "number") return;
    const resolved = editor.state.doc.resolve(pos),
      index = resolved.index() + direction;
    if (index < 0 || index >= resolved.parent.childCount) return;
    const other = resolved.parent.child(index);
    const tr = editor.state.tr.delete(pos, pos + node.nodeSize);
    tr.insert(pos + direction * other.nodeSize, node);
    editor.view.dispatch(tr);
    editor.commands.focus();
  }
  return (
    <NodeViewWrapper
      className={"editable-figure " + (selected ? "chosen-figure" : "")}
      data-kind={a.kind}
    >
      <div
        ref={box}
        className={"figure-inner align-" + a.align}
        style={{ width: a.width + "%" }}
      >
        {a.kind === "video" ? (
          <video src={a.src} controls preload="metadata" />
        ) : (
          <img src={a.src} alt={a.alt || ""} />
        )}
        <button
          type="button"
          className="resize-handle"
          aria-label="Arrastrar para redimensionar"
          contentEditable={false}
          onPointerDown={(e) => {
            e.preventDefault();
            const handle = e.currentTarget,
              startX = e.clientX,
              start = Number(a.width),
              parent =
                box.current?.parentElement?.getBoundingClientRect().width ||
                600;
            handle.setPointerCapture(e.pointerId);
            const drag = (p: PointerEvent) =>
              updateAttributes({
                width: Math.max(
                  20,
                  Math.min(
                    100,
                    Math.round(start + ((p.clientX - startX) * 100) / parent),
                  ),
                ),
              });
            const end = () => {
              handle.removeEventListener("pointermove", drag);
              handle.removeEventListener("lostpointercapture", end);
            };
            handle.addEventListener("pointermove", drag);
            handle.addEventListener("lostpointercapture", end);
          }}
        >
          <MoveHorizontal size={14} />
        </button>
      </div>
      <div className="figure-controls" contentEditable={false}>
        <span data-drag-handle draggable title="Arrastrar bloque">
          <GripVertical size={16} />
        </span>
        <button
          type="button"
          aria-label="Subir bloque"
          onClick={() => move(-1)}
        >
          <ArrowUp size={15} /> Subir
        </button>
        <button type="button" aria-label="Bajar bloque" onClick={() => move(1)}>
          <ArrowDown size={15} /> Bajar
        </button>
        <label>
          Ancho{" "}
          <input
            aria-label="Ancho del medio"
            type="range"
            min="20"
            max="100"
            value={a.width}
            onChange={(e) => updateAttributes({ width: +e.target.value })}
          />
          {a.width}%
        </label>
        <div role="group" aria-label="Alineación del medio">{[["left","Izquierda"],["center","Centrar"],["right","Derecha"]].map(([align,label])=><button key={align} type="button" aria-pressed={a.align===align} onClick={()=>updateAttributes({align})}>{label}</button>)}</div>
        <button type="button" disabled={a.width<=20} onClick={()=>updateAttributes({width:Math.max(20,a.width-10)})}>Achicar</button>
        <button type="button" disabled={a.width>=100} onClick={()=>updateAttributes({width:Math.min(100,a.width+10)})}>Agrandar</button>
        <button type="button" aria-label="Quitar medio" onClick={deleteNode}>
          <Trash2 size={14} />
        </button>
        <input
          value={a.caption}
          aria-label="Epígrafe"
          placeholder="Epígrafe"
          maxLength={500}
          onChange={(e) => updateAttributes({ caption: e.target.value })}
        />
        <input
          value={a.alt}
          aria-label="Texto alternativo"
          placeholder="Texto alternativo"
          maxLength={500}
          onChange={(e) => updateAttributes({ alt: e.target.value })}
        />
      </div>
    </NodeViewWrapper>
  );
}
const Media = Node.create({
  name: "media",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: "" },
      kind: { default: "image" },
      width: { default: 100 },
      align: { default: "left" },
      alt: { default: "" },
      caption: { default: "" },
    };
  },
  parseHTML() {
    return ["img[src]", "video[src]"].map((tag) => ({
      tag,
      getAttrs: (el: HTMLElement) =>
        safeMedia(el.getAttribute("src"))
          ? {
              src: el.getAttribute("src"),
              kind: tag.startsWith("video") ? "video" : "image",
              alt: el.getAttribute("alt") || "",
            }
          : (false as const),
    }));
  },
  renderHTML({ HTMLAttributes: a }) {
    return [
      a.kind === "video" ? "video" : "img",
      mergeAttributes({
        src: a.src,
        alt: a.alt,
        controls: a.kind === "video" ? "" : undefined,
      }),
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(Figure);
  },
});
const Indent = Extension.create({
  name: "indent",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          indent: {
            default: 0,
            parseHTML: () => 0,
            renderHTML: (a) =>
              a.indent
                ? { style: "margin-inline-start: " + a.indent + "em" }
                : {},
          },
        },
      },
    ];
  },
});
export const extensions = [
  StarterKit.configure({
    heading: { levels: [2, 3, 4] },
    link: { openOnClick: false, autolink: true },
  }),
  TextStyleKit,
  Highlight.configure({ multicolor: true }),
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  TableKit.configure({ table: { resizable: false } }),
  Indent,
  Media,
];
