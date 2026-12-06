"use client";
import {
  createContext,
  useContext,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
type Recovery = { owner: string; code: string } | null;
const AccessContext = createContext<
  [Recovery, Dispatch<SetStateAction<Recovery>>] | null
>(null);
export function RecoveryProvider({ children }: { children: React.ReactNode }) {
  const state = useState<Recovery>(null);
  return (
    <AccessContext.Provider value={state}>{children}</AccessContext.Provider>
  );
}
export function useRecovery() {
  const state = useContext(AccessContext);
  if (!state) throw Error("Falta el contexto de la cuenta.");
  return state;
}
export function RecoveryNotice({ owner }: { owner: string }) {
  const [recovery, setRecovery] = useRecovery();
  const [copied, setCopied] = useState(false);
  const code = recovery?.owner === owner ? recovery.code : "";
  if (!code) return null;
  return (
    <aside className="editor-recovery" aria-label="Código de acceso">
      <div>
        <strong>Guardá tu código de acceso</strong>
        <p>Con este código podés volver a tu cuenta desde otro dispositivo.</p>
        <code>{code}</code>
      </div>
      <div className="actions">
        <button
          className="btn outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setCopied(true);
            } catch {
              const el = document.querySelector(".editor-recovery code");
              if (el) {
                const r = document.createRange();
                r.selectNodeContents(el);
                const selection = window.getSelection();
                selection?.removeAllRanges();
                selection?.addRange(r);
              }
            }
          }}
        >
          {copied ? "Copiado" : "Copiar código"}
        </button>
        <button className="btn outline" onClick={() => setRecovery(null)}>
          Ya lo guardé
        </button>
      </div>
    </aside>
  );
}
