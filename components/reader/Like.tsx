import { useState, useSyncExternalStore } from "react";
import { randomKey } from "@/components/CreatorIdentity";
import project from "@/components/local/project.json";
// Both front-page lists can display the same publication.
type Vote = { liked: boolean; total: number; busy: boolean };
const votes = new Map<string, Vote>();
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function notify(id: string, vote: Vote) {
  votes.set(id, vote);
  for (const listener of listeners) listener();
}

export function Like({ id, count }: { id: string; count: number }) {
  const marker = "ap.like." + id;
  const [initialLiked] = useState(() => {
    try {
      return localStorage.getItem(marker) === "1";
    } catch {
      return false;
    }
  });
  const vote = useSyncExternalStore(subscribe, () => votes.get(id));
  const {liked,total,busy} = vote ?? {liked:initialLiked,total:count,busy:false};
  const [error,setError] = useState("");
  async function toggle() {
    if (votes.get(id)?.busy) return;
    const next = !liked;
    notify(id,{liked,total,busy:true});
    setError("");
    try {
      let key = localStorage.getItem("ap.visitor");
      if (!key) {
        key = randomKey();
        localStorage.setItem("ap.visitor", key);
      }
      const res = await fetch(project.url + "/rest/v1/rpc/post_set_like", {
        method: "POST",
        headers: {
          apikey: project.publishableKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ article_id: id, visitor_key: key, liked: next }),
      });
      if (!res.ok) throw Error();
      const value = await res.json();
      if (!Number.isSafeInteger(value)) throw Error();
      if (next) localStorage.setItem(marker, "1");
      else localStorage.removeItem(marker);
      notify(id,{liked:next,total:value,busy:false});
    } catch {
      notify(id,{liked,total,busy:false});
      setError(
        "No se pudo confirmar el voto. Revisá la conexión y el almacenamiento del navegador.",
      );

    }
  }
  return (
    <div className="reader-like">
      <button
        type="button"
        disabled={busy}
        aria-pressed={liked}
        onClick={() => void toggle()}
      >
        {liked ? "♥" : "♡"} Me gusta · {total}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
