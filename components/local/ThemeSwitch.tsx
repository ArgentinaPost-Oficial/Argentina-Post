import { useEffect, useLayoutEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const key = "argentina-post.editor-theme";
export function ThemeSwitch() {
  const [manual, setManual] = useState<string | null>(() => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const [system, setSystem] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const dark = manual ? manual === "dark" : system;
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setSystem(query.matches);
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  useLayoutEffect(() => {
    document.documentElement.dataset.editorTheme = dark ? "dark" : "light";
  }, [dark]);
  return (
    <button
      className="icon-control theme-switch"
      type="button"
      aria-label="Modo oscuro"
      aria-pressed={dark}
      title={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      onClick={() => {
        const next = dark ? "light" : "dark";
        setManual(next);
        try {
          localStorage.setItem(key, next);
        } catch {
          /* Session-only preference. */
        }
      }}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
