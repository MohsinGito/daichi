const BLOCK = /^(P|H[1-6]|UL|OL|TABLE|PRE|BLOCKQUOTE|HR|SECTION|DIV)$/;

/** What's in a part of the page, in order: its blocks, and the runs of words between them. */
export function pieces(el: Element): (Element | Node[])[] {
  const out: (Element | Node[])[] = [];
  for (const n of el.childNodes) {
    const last = out.at(-1);
    if (n instanceof Element && BLOCK.test(n.tagName)) out.push(n);
    else if (Array.isArray(last)) last.push(n);
    else if (n.textContent?.trim() || n instanceof Element) out.push([n]);
  }
  return out;
}

/** The page as plain text: lists keep their marks, a table's cells are a tab apart. */
export function toText(el: Element): string {
  return pieces(el).map(block).filter(Boolean).join("\n\n");
}

function block(p: Element | Node[]): string {
  if (Array.isArray(p)) return p.map(words).join("").trim();
  switch (p.tagName) {
    case "UL":
    case "OL": {
      const first = p instanceof HTMLOListElement ? p.start : null;
      return [...p.children]
        .map((li, i) => {
          const mark = first === null ? "- " : `${first + i}. `;
          const inner = pieces(li).map(block).filter(Boolean).join("\n");
          return mark + inner.replaceAll("\n", `\n${" ".repeat(mark.length)}`);
        })
        .join("\n");
    }
    case "TABLE":
      return [...p.querySelectorAll("tr")]
        .map((tr) => [...tr.children].map((c) => words(c).trim()).join("\t"))
        .join("\n");
    case "PRE":
      return (p.textContent ?? "").trimEnd();
    case "HR":
      return "-".repeat(20);
    case "BLOCKQUOTE":
      return toText(p).replace(/^/gm, "  ");
    case "SECTION":
    case "DIV":
      return toText(p);
    default:
      return words(p).trim();
  }
}

function words(n: Node): string {
  if (n instanceof Text) return n.data.replace(/\s+/g, " ");
  if (n instanceof HTMLImageElement) return n.alt ? `[${n.alt}]` : "";
  if (n instanceof HTMLBRElement) return "\n";
  if (n instanceof HTMLInputElement) return n.defaultChecked ? "[x]" : "[ ]";
  return [...n.childNodes].map(words).join("");
}

const PICTURE = /!\[([^\]]*)\]\(\s*(?:<([^>]+)>|([^)\s]+))(?:\s+"[^"]*")?\s*\)/g;

/** Markdown with the pictures it names kept inside it, listed at its end. */
export async function withPictures(
  text: string,
  picture: (src: string) => Promise<string | null>,
): Promise<string> {
  const names = new Map<string, string>();
  const list: string[] = [];
  for (const m of text.matchAll(PICTURE)) {
    const src = m[2] ?? m[3] ?? "";
    const url = names.has(src) ? null : await picture(src);
    if (!url) continue;
    names.set(src, `picture-${names.size + 1}`);
    list.push(`[${names.get(src)}]: <${url}>`);
  }
  if (list.length === 0) return text;
  const body = text.replace(PICTURE, (whole, alt: string, a?: string, b?: string) => {
    const name = names.get(a ?? b ?? "");
    return name ? `![${alt}][${name}]` : whole;
  });
  return `${body.trimEnd()}\n\n${list.join("\n")}\n`;
}

/** A title as a file name every system takes. */
export function fileName(title: string): string {
  const clean = title
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+|[. ]+$/g, "")
    .slice(0, 120);
  return clean || "Doc";
}
