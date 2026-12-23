import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { docRelative } from "@/areas/design/doc";
import { stripFrontmatter } from "@/kit/Markdown";
import { fileUrl, previewUrl } from "@/lib/core";
import { blobBase64, pngUrl } from "@/lib/image";
import { sketchSrc } from "@/lib/sketch";
import type { Doc, Ext } from ".";
import { PAPER, webPage } from "./paper";
import { toText, withPictures } from "./text";

/**
 * A copy of a doc that stands on its own outside the project: its pictures are inside it, and
 * links to other docs are plain words. A PDF is handed over as the web page it is printed from.
 */
export async function build(doc: Doc, ext: Ext): Promise<string | Uint8Array> {
  const text = stripFrontmatter(await doc.read());
  const picture = (src: string) => pictureOf(doc, src);
  if (ext === "md") return withPictures(text, picture);
  const page = await drawn(text, picture);
  if (ext === "txt") return `${toText(page)}\n`;
  if (ext === "docx") return (await import("./word")).toWord(doc.title, page);
  return webPage(doc.title, page.innerHTML);
}

/** The doc drawn as a page (not on screen). */
async function drawn(text: string, picture: (src: string) => Promise<string | null>) {
  const html = renderToStaticMarkup(
    createElement(ReactMarkdown, { remarkPlugins: [remarkGfm], skipHtml: true }, text),
  );
  const page = new DOMParser().parseFromString(html, "text/html").body;
  for (const img of page.querySelectorAll("img")) {
    const url = await picture(img.getAttribute("src") ?? "");
    if (url) img.src = url;
    else img.replaceWith(img.alt ? `[${img.alt}]` : "");
  }
  for (const a of page.querySelectorAll("a")) {
    if (a.hasAttribute("data-footnote-backref")) a.remove();
    else if (!/^(https?|mailto):/i.test(a.getAttribute("href") ?? ""))
      a.replaceWith(...a.childNodes);
  }
  // Markdown leaves a line break in the text after each <br>; it isn't a space.
  for (const br of page.querySelectorAll("br")) {
    const next = br.nextSibling;
    if (next instanceof Text) next.data = next.data.trimStart();
  }
  return page;
}

/** A picture a doc names, as a `data:` URL; `null` when it's on the web or can't be read. */
async function pictureOf(doc: Doc, src: string): Promise<string | null> {
  const path = docRelative(doc.path, src);
  if (path === null) return null;
  try {
    if (/\.(mp4|webm|mov|m4v)$/i.test(path)) return await firstFrame(fileUrl(doc.project, path));
    // A mockup's page is shown as Daichi's picture of it.
    const url = /\.html$/i.test(path) ? previewUrl(doc.project, path) : fileUrl(doc.project, path);
    const res = await fetch(url);
    const blob = await res.blob();
    if (!res.ok || !blob.type.startsWith("image/")) return null;
    if (blob.type.startsWith("image/svg")) return sketchSrc(await blob.text(), PAPER);
    return `data:${blob.type};base64,${await blobBase64(blob)}`;
  } catch {
    return null;
  }
}

/** A clip's first picture. */
async function firstFrame(src: string): Promise<string> {
  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  await new Promise((ok, fail) => {
    video.onseeked = ok;
    video.onerror = () => fail(new Error("couldn't read the clip"));
    video.onloadeddata = () => {
      video.currentTime = 0.1;
    };
    video.src = src;
  });
  return pngUrl(video, video.videoWidth, video.videoHeight);
}

/** Daichi in a browser: the browser saves the file, and its print window saves the PDF. */
export function saveInBrowser(name: string, data: string | Uint8Array) {
  if (name.endsWith(".pdf")) {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.srcdoc = String(data);
    frame.onload = () => {
      frame.contentWindow?.addEventListener("afterprint", () => frame.remove());
      frame.contentWindow?.print();
    };
    document.body.append(frame);
    return;
  }
  const url = URL.createObjectURL(new Blob([data as BlobPart]));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
