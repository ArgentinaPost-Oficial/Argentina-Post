import {ZoomImage} from "./ZoomImage";
import React, { createElement, Fragment } from "react";
import { type DocNode } from "@/lib/document";
export function Body({ doc,zoom=false }: { doc: DocNode;zoom?:boolean }) {
  function render(n: DocNode, i: number): React.ReactNode {
    const a = n.attrs || {},
      children = n.content?.map(render);
    if (n.type === "text") {
      let value: React.ReactNode = n.text;
      for (const m of n.marks || []) {
        const at = m.attrs || {};
        const tag: Record<string, string> = {
          bold: "strong",
          italic: "em",
          strike: "s",
          underline: "u",
          code: "code",
        };
        if (tag[m.type]) value = createElement(tag[m.type], {}, value);
        if (m.type === "link")
          value = (
            <a href={at.href} rel="ugc noopener noreferrer" target="_blank">
              {value}
            </a>
          );
        if (m.type === "highlight")
          value = <mark style={{ backgroundColor: at.color }}>{value}</mark>;
        if (m.type === "textStyle")
          value = (
            <span
              style={{
                color: at.color,
                fontFamily: at.fontFamily,
                fontSize: at.fontSize,
              }}
            >
              {value}
            </span>
          );
      }
      return <Fragment key={i}>{value}</Fragment>;
    }
    if (n.type === "media")
      return (
        <figure
          key={i}
          className={"body-media align-" + a.align}
          style={{ width: a.width + "%" }}
        >
          {a.kind === "video" ? (
            <video
              controls
              preload="none" playsInline
              aria-label={a.alt || a.caption || "Video de la publicación"}
              src={a.src}
            />
          ) : (
            zoom?<ZoomImage src={a.src} alt={a.alt||a.caption||""}/>:<img src={a.src} alt={a.alt || ""} loading="lazy" />
          )}
          {a.caption && <figcaption>{a.caption}</figcaption>}
        </figure>
      );
    if (n.type === "doc") return <Fragment key={i}>{children}</Fragment>;
    if (n.type === "table")
      return (
        <div key={i} className="table-scroll">
          <table>
            <tbody>{children}</tbody>
          </table>
        </div>
      );
    const tags: Record<string, string> = {
      paragraph: "p",
      heading: "h" + (a.level || 2),
      bulletList: "ul",
      orderedList: "ol",
      listItem: "li",
      blockquote: "blockquote",
      horizontalRule: "hr",
      hardBreak: "br",
      codeBlock: "pre",
      tableRow: "tr",
      tableHeader: "th",
      tableCell: "td",
    };
    const tag = tags[n.type];
    if (!tag) return null;
    const props: any = { key: i };
    if (a.textAlign || a.indent)
      props.style = {
        textAlign: a.textAlign,
        marginInlineStart: a.indent ? a.indent + "em" : undefined,
      };
    if (tag === "td" || tag === "th") {
      props.colSpan = a.colspan;
      props.rowSpan = a.rowspan;
    }
    if (tag === "ol") props.start = a.start;
    return createElement(tag, props, ...(children || []));
  }
  return <div className="article-body">{render(doc, 0)}</div>;
}
