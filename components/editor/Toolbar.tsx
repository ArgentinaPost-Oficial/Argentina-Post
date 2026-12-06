"use client";
import { useState } from "react";
import { type Editor, useEditorState } from "@tiptap/react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  IndentIncrease,
  IndentDecrease,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Quote,
  Link as LinkIcon,
  Undo2,
  Redo2,
  Minus,
  Table2,
  Highlighter,
  Baseline,
} from "lucide-react";
import { fontFamilies, fontSizes, safeLink } from "@/lib/document";
export function Toolbar({ editor }: { editor: Editor }) {
  const [link, setLink] = useState(false),
    [url, setUrl] = useState(""),
    [err, setErr] = useState("");
  useEditorState({ editor, selector: (s) => s.transactionNumber });
  const chain = () => editor.chain().focus();
  function button(
    label: string,
    icon: React.ReactNode,
    action: () => unknown,
    active = false,
  ) {
    return (
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-pressed={active}
        className={active ? "pressed" : ""}
        onMouseDown={(e) => e.preventDefault()}
        onClick={action}
      >
        {icon}
      </button>
    );
  }
  const kind = editor.isActive("heading")
    ? "h" + editor.getAttributes("heading").level
    : "p";
  function indent(d: number) {
    if (editor.isActive("listItem")) {
      if (d > 0) chain().sinkListItem("listItem").run();
      else chain().liftListItem("listItem").run();
      return;
    }
    const which = editor.isActive("heading") ? "heading" : "paragraph";
    chain()
      .updateAttributes(which, {
        indent: Math.max(
          0,
          Math.min(5, Number(editor.getAttributes(which).indent || 0) + d),
        ),
      })
      .run();
  }
  return (
    <div className="toolbar" role="toolbar" aria-label="Formato del artículo">
      <div className="tool-row">
        <select
          aria-label="Tipo de bloque"
          value={kind}
          onChange={(e) =>
            e.target.value === "p"
              ? chain().setParagraph().run()
              : chain()
                  .setHeading({
                    level: Number(e.target.value.slice(1)) as 2 | 3 | 4,
                  })
                  .run()
          }
        >
          <option value="p">Párrafo</option>
          <option value="h2">Título</option>
          <option value="h3">Subtítulo</option>
          <option value="h4">Subtítulo menor</option>
        </select>
        <select
          aria-label="Fuente"
          value={editor.getAttributes("textStyle").fontFamily || "Spectral"}
          onChange={(e) => chain().setFontFamily(e.target.value).run()}
        >
          {fontFamilies.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <select
          aria-label="Tamaño de letra"
          value={editor.getAttributes("textStyle").fontSize || "18px"}
          onChange={(e) => chain().setFontSize(e.target.value).run()}
        >
          {fontSizes.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <span className="tool-sep" />
        {button("Deshacer", <Undo2 />, () => chain().undo().run())}
        {button("Rehacer", <Redo2 />, () => chain().redo().run())}
      </div>
      <div className="tool-row">
        {button(
          "Negrita",
          <Bold />,
          () => chain().toggleBold().run(),
          editor.isActive("bold"),
        )}
        {button(
          "Cursiva",
          <Italic />,
          () => chain().toggleItalic().run(),
          editor.isActive("italic"),
        )}
        {button(
          "Subrayado",
          <Underline />,
          () => chain().toggleUnderline().run(),
          editor.isActive("underline"),
        )}
        {button(
          "Tachado",
          <Strikethrough />,
          () => chain().toggleStrike().run(),
          editor.isActive("strike"),
        )}
        <label className="color-tool" title="Color de letra">
          <Baseline />
          <input
            aria-label="Color de letra"
            type="color"
            value={editor.getAttributes("textStyle").color || "#202020"}
            onChange={(e) => chain().setColor(e.target.value).run()}
          />
        </label>
        <label className="color-tool" title="Resaltado">
          <Highlighter />
          <input
            type="color"
            aria-label="Color de resaltado"
            value={editor.getAttributes("highlight").color || "#fff0a3"}
            onChange={(e) =>
              chain().setHighlight({ color: e.target.value }).run()
            }
          />
        </label>
        {button(
          "Quitar resaltado",
          <span className="remove-highlight">×</span>,
          () => chain().unsetHighlight().run(),
        )}
        <span className="tool-sep" />
        {button(
          "Lista con viñetas",
          <List />,
          () => chain().toggleBulletList().run(),
          editor.isActive("bulletList"),
        )}
        {button(
          "Lista numerada",
          <ListOrdered />,
          () => chain().toggleOrderedList().run(),
          editor.isActive("orderedList"),
        )}
        {button("Aumentar sangría", <IndentIncrease />, () => indent(1))}
        {button("Reducir sangría", <IndentDecrease />, () => indent(-1))}
        {button("Alinear a la izquierda", <AlignLeft />, () =>
          chain().setTextAlign("left").run(),
        )}
        {button("Centrar texto", <AlignCenter />, () =>
          chain().setTextAlign("center").run(),
        )}
        {button("Alinear a la derecha", <AlignRight />, () =>
          chain().setTextAlign("right").run(),
        )}
        {button(
          "Cita",
          <Quote />,
          () => chain().toggleBlockquote().run(),
          editor.isActive("blockquote"),
        )}
        {button(
          "Enlace",
          <LinkIcon />,
          () => {
            setUrl(editor.getAttributes("link").href || "");
            setLink(!link);
            setErr("");
          },
          editor.isActive("link"),
        )}
        {button("Separador", <Minus />, () =>
          chain().setHorizontalRule().run(),
        )}
        {button("Insertar tabla", <Table2 />, () =>
          chain().insertTable({ rows: 2, cols: 2, withHeaderRow: true }).run(),
        )}
      </div>
      {link && (
        <form
          className="toolbar-input"
          onSubmit={(e) => {
            e.preventDefault();
            const href = safeLink(url);
            if (!href) {
              setErr("Escribí una dirección válida.");
              return;
            }
            if (editor.state.selection.empty && !editor.isActive("link"))
              chain()
                .insertContent({
                  type: "text",
                  text: href,
                  marks: [{ type: "link", attrs: { href } }],
                })
                .run();
            else chain().extendMarkRange("link").setLink({ href }).run();
            setLink(false);
          }}
        >
          <input
            aria-label="Dirección del enlace"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
          />
          <button className="btn outline">Aplicar</button>
          <button
            type="button"
            onClick={() => {
              chain().extendMarkRange("link").unsetLink().run();
              setLink(false);
            }}
          >
            Quitar
          </button>
          {err && <small role="alert">{err}</small>}
        </form>
      )}
      {editor.isActive("table") && (
        <div className="tool-row">
          {button("Añadir fila", <span>+ Fila</span>, () =>
            chain().addRowAfter().run(),
          )}
          {button("Añadir columna", <span>+ Columna</span>, () =>
            chain().addColumnAfter().run(),
          )}
          {button("Eliminar tabla", <span>Quitar tabla</span>, () =>
            chain().deleteTable().run(),
          )}
        </div>
      )}
    </div>
  );
}
