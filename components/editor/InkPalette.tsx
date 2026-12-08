"use client";

import { useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Baseline, Highlighter, X } from "lucide-react";

const inks = [
  ["Negro", "#202020"],
  ["Gris", "#575b65"],
  ["Bordó", "#971e3c"],
  ["Rojo", "#bc1929"],
  ["Terracota", "#964624"],
  ["Ocre", "#805b14"],
  ["Verde", "#246344"],
  ["Petróleo", "#12636a"],
  ["Azul", "#254f94"],
  ["Índigo", "#46488c"],
  ["Violeta", "#764484"],
  ["Blanco", "#ffffff"],
];
const highlights = [
  ["Limón", "#fff39d"],
  ["Crema", "#f4e5c4"],
  ["Durazno", "#ffd6ab"],
  ["Coral", "#ffc6bd"],
  ["Rosa", "#f7cadb"],
  ["Lavanda", "#e5d6fa"],
  ["Lila", "#d9d9ff"],
  ["Celeste", "#cde6ff"],
  ["Aqua", "#bdece9"],
  ["Menta", "#c9edd6"],
  ["Lima", "#dfeeb2"],
  ["Gris", "#e1e4e8"],
];
const pairs = [
  ["Tinta y crema", "#342b22", "#f4e5c4"],
  ["Azul y celeste", "#203d77", "#cde6ff"],
  ["Bosque y menta", "#175337", "#c9edd6"],
  ["Bordó y rosa", "#752039", "#f7cadb"],
];
export function InkPalette({ editor }: { editor: Editor }) {
  const [mode, setMode] = useState<"text" | "highlight" | null>(null);
  const text = mode === "text";
  const label = text ? "Color de letra" : "Color de resaltado";
  const trigger = useRef<HTMLButtonElement | null>(null);
  function apply(color: string) {
    const chain = editor.chain().focus();
    if (text) chain.setColor(color).run();
    else chain.setHighlight({ color }).run();
  }
  return (
    <>
      <div className="tool-row">
        {(["text", "highlight"] as const).map((which) => (
          <button
            type="button"
            key={which}
            aria-expanded={mode === which}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              trigger.current = e.currentTarget;
              setMode(mode === which ? null : which);
            }}
          >
            {which === "text" ? <Baseline /> : <Highlighter />}
            {which === "text" ? "Color de letra" : "Resaltado"}
          </button>
        ))}
      </div>
      {mode && (
        <div
          className="ink-panel"
          role="group"
          aria-label={label}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setMode(null);
              trigger.current?.focus();
            }
          }}
        >
          <div className="ink-heading">
            <strong>{label}</strong>
            <button
              type="button"
              aria-label="Cerrar paleta"
              onClick={() => {
                setMode(null);
                trigger.current?.focus();
              }}
            >
              <X size={16} />
            </button>
          </div>
          <div className="ink-grid">
            {(text ? inks : highlights).map(([name, color]) => (
              <button
                type="button"
                key={name}
                aria-label={name}
                title={name}
                style={{ backgroundColor: color }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => apply(color)}
              />
            ))}
          </div>
          <strong>Combinaciones</strong>
          <div className="ink-pairs">
            {pairs.map(([name, ink, paper]) => (
              <button
                type="button"
                key={name}
                title={name}
                aria-label={name}
                style={{ color: ink, backgroundColor: paper }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() =>
                  editor
                    .chain()
                    .focus()
                    .setColor(ink)
                    .setHighlight({ color: paper })
                    .run()
                }
              >
                Aa
              </button>
            ))}
          </div>
          <label>
            Personalizado{" "}
            <input
              type="color"
              aria-label={label + " personalizado"}
              value={
                (text
                  ? editor.getAttributes("textStyle").color
                  : editor.getAttributes("highlight").color) ||
                (text ? "#202020" : "#fff0a3")
              }
              onChange={(e) => apply(e.target.value)}
            />
          </label>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() =>
              text
                ? editor.chain().focus().unsetColor().run()
                : editor.chain().focus().unsetHighlight().run()
            }
          >
            {text ? "Quitar color" : "Quitar resaltado"}
          </button>
        </div>
      )}
    </>
  );
}
