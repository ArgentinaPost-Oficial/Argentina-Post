"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Heart, UserRoundPlus, Check, Flag } from "lucide-react";
import { api } from "@/lib/client";
export function HeartButton({
  id,
  count,
  active = false,
  large = false,
}: {
  id: string;
  count: number;
  active?: boolean;
  large?: boolean;
}) {
  const [liked, setLiked] = useState(active),
    [n, setN] = useState(count),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  useEffect(() => {
    setLiked(active);
    setN(count);
  }, [id, active, count]);
  const router = useRouter();
  async function click() {
    setBusy(true);
    setErr("");
    try {
      const v = await api("likes/" + id, liked ? "DELETE" : "PUT");
      setLiked(v.active);
      setN(v.count);
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="inline-action">
      <button
        className={"heart " + (liked ? "liked " : "") + (large ? "large" : "")}
        aria-label={(liked ? "Quitar like" : "Dar like") + ", " + n + " likes"}
        aria-pressed={liked}
        disabled={busy}
        onClick={click}
      >
        <Heart size={large ? 18 : 14} fill={liked ? "currentColor" : "none"} />
        {large && <span>Me gusta</span>}
        <span>{n}</span>
      </button>
      {err && <small role="alert">{err}</small>}
    </span>
  );
}
export function FollowButton({
  author,
  active,
  logged,
}: {
  author: string;
  active: boolean;
  logged: boolean;
}) {
  const [on, setOn] = useState(active),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  const router = useRouter(),
    path = usePathname();
  return (
    <span className="inline-action">
      <button
        className={"btn " + (on ? "outline" : "dark")}
        aria-pressed={on}
        disabled={busy}
        onClick={async () => {
          if (!logged) {
            router.push(
              "/cuenta?para=seguir&volver=" + encodeURIComponent(path),
            );
            return;
          }
          setBusy(true);
          try {
            await api("seguir/" + author, on ? "DELETE" : "PUT");
            setOn(!on);
            router.refresh();
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {on ? <Check size={16} /> : <UserRoundPlus size={16} />}{" "}
        {on ? "Siguiendo" : "Seguir al autor"}
      </button>
      {err && <small role="alert">{err}</small>}
    </span>
  );
}
export function Report({ id, logged }: { id: string; logged: boolean }) {
  const [open, setOpen] = useState(false),
    [reason, setReason] = useState("Spam"),
    [feedback, setFeedback] = useState("");
  const path = usePathname();
  return (
    <div className="report">
      <button className="text-btn" onClick={() => setOpen(!open)}>
        <Flag size={13} />
        Reportar publicación
      </button>
      {open &&
        (logged ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api("reportes", "POST", { article: id, reason });
                setOpen(false);
                setFeedback("Reporte recibido.");
              } catch (e) {
                setFeedback((e as Error).message);
              }
            }}
          >
            <label>
              Motivo
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              >
                {[
                  "Spam",
                  "Suplantación",
                  "Derechos de autor",
                  "Otro motivo",
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <button className="btn outline">Enviar reporte</button>
          </form>
        ) : (
          <Link href={"/cuenta?volver=" + encodeURIComponent(path)}>
            Ingresar para enviar un reporte
          </Link>
        ))}
      <small role="status">{feedback}</small>
    </div>
  );
}
