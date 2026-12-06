"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
export function MarkRead({ through }: { through: string }) {
  const r = useRouter();
  const [busy, set] = useState(false),
    [err, setErr] = useState("");
  return (
    <>
      <button
        className="btn outline"
        disabled={busy}
        onClick={async () => {
          set(true);
          try {
            await api("novedades", "POST", { through });
            r.refresh();
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            set(false);
          }
        }}
      >
        Marcar como leídas
      </button>
      {err && <small role="alert">{err}</small>}
    </>
  );
}
export function Moderate({ id, hidden }: { id: string; hidden: boolean }) {
  const r = useRouter(),
    [msg, set] = useState("");
  return (
    <div className="actions">
      {[hidden ? "restaurar" : "ocultar", "resolver"].map((op) => (
        <button
          key={op}
          className="btn outline"
          onClick={async () => {
            try {
              await api("moderacion/" + id, "POST", { action: op });
              r.refresh();
            } catch (e) {
              set((e as Error).message);
            }
          }}
        >
          {op}
        </button>
      ))}
      {msg}
    </div>
  );
}
