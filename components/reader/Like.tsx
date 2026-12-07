import { useState } from "react";
import { randomKey } from "@/components/CreatorIdentity";
import project from "@/components/local/project.json";
export function Like({ id, count }: { id: string; count: number }) {
  const marker = "ap.like." + id;
  const [liked, setLiked] = useState(() => {
    try {
      return localStorage.getItem(marker) === "1";
    } catch {
      return false;
    }
  });
  const [total, setTotal] = useState(count),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function toggle() {
    const next = !liked;
    setBusy(true);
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
      setLiked(next);
      setTotal(value);
    } catch {
      setError(
        "No se pudo confirmar el voto. Revisá la conexión y el almacenamiento del navegador.",
      );
    } finally {
      setBusy(false);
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
