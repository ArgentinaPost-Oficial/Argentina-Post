"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
export function NewDraft() {
  const router = useRouter(),
    started = useRef(false),
    [err, setErr] = useState("");
  function create() {
    if (started.current) return;
    started.current = true;
    setErr("");
    api("articulos", "POST")
      .then((v) => router.replace("/escribir/" + v.id))
      .catch((e) => {
        setErr(e.message);
        started.current = false;
      });
  }
  useEffect(create, []);
  return (
    <div className="info reading">
      <h1>Nuevo borrador</h1>
      {err ? (
        <>
          <p role="alert">{err}</p>
          <button className="btn red" onClick={create}>
            Reintentar
          </button>
        </>
      ) : (
        <p role="status">Abriendo el editor…</p>
      )}
    </div>
  );
}
