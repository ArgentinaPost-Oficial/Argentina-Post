"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Compass, ArrowUpRight } from "lucide-react";
import { api } from "@/lib/client";
import type { Card } from "@/lib/feed";
import { section } from "@/lib/catalog";
export function Suggestion({
  initial,
  exclude,
}: {
  initial: Card;
  exclude: string[];
}) {
  const [card, setCard] = useState(initial),
    key = exclude.join(",");
  useEffect(() => {
    let alive = true;
    async function pick() {
      try {
        const prev = JSON.parse(
          sessionStorage.getItem("ap-recomendada") || "null",
        );
        const fresh = prev && Date.now() - prev.at < 1800000;
        const v = fresh
          ? await api(
              "recomendada?omitir=" +
                key +
                "&conservar=" +
                encodeURIComponent(prev.id),
            )
          : { card: initial };
        if (alive && v.card) {
          setCard(v.card);
          sessionStorage.setItem(
            "ap-recomendada",
            JSON.stringify({
              id: v.card.id,
              at: fresh && prev.id === v.card.id ? prev.at : Date.now(),
            }),
          );
        }
      } catch {}
    }
    void pick();
    return () => {
      alive = false;
    };
  }, [initial, key]);
  return (
    <section className="suggestion">
      <div className="suggest-label">
        <Compass size={15} />
        Publicación recomendada
      </div>
      <Link className="suggest-link" href={"/articulo/" + card.slug}>
        <span>{section(card.category)?.name}</span>
        <h3>{card.title}</h3>
        <div>
          Leer publicación <ArrowUpRight size={15} />
        </div>
      </Link>
    </section>
  );
}
