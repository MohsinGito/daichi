import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  type ILevelsOptions,
  ImageRun,
  type IParagraphOptions,
  type IRunOptions,
  LevelFormat,
  Packer,
  Paragraph,
  type ParagraphChild,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { loadImage, pngUrl } from "@/lib/image";
import { PAPER, PICTURE_H } from "./paper";
import { pieces } from "./text";

/** An A4 page with 2 cm margins, in Word's units (a twentieth of a point); its text is this wide. */
const PAGE = { width: 11906, height: 16838, margin: 1134 };
const TEXT_W = PAGE.width - 2 * PAGE.margin;
/** The same width in pixels, for pictures. */
const PICTURE_W = Math.floor(TEXT_W / 15);
/** How far each list level is set in. */
const STEP = 500;

const hex = (color: string) => color.slice(1);
const LINE = { style: BorderStyle.SINGLE, size: 4, color: hex(PAPER["line-2"]) };
const SHADE = { type: ShadingType.CLEAR, fill: hex(PAPER["surface-2"]) };
const HEADINGS = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
];

/** What the page's walk carries: its pictures, ready to place, and the numbered lists it met. */
interface Walk {
  pictures: Map<Element, ImageRun>;
  numbered: { reference: string; levels: ILevelsOptions[] }[];
}

/** The page as a Word file (Google Docs and LibreOffice open it too). */
export async function toWord(title: string, page: HTMLElement): Promise<Uint8Array> {
  const walk: Walk = { pictures: new Map(), numbered: [] };
  for (const img of page.querySelectorAll("img")) {
    if (img.src.startsWith("data:")) walk.pictures.set(img, await picture(img));
  }
  const children = blocks(page, walk, {});
  const heading = (size: number) => ({
    run: { size, bold: true, color: hex(PAPER.fg) },
    paragraph: { spacing: { before: 320, after: 120 }, keepNext: true },
  });
  const doc = new Document({
    title,
    creator: "Daichi",
    styles: {
      default: {
        document: {
          run: { font: "Arial", size: 22, color: hex(PAPER.fg) },
          paragraph: { spacing: { after: 140, line: 288 } },
        },
        heading1: heading(40),
        heading2: heading(30),
        heading3: heading(25),
        heading4: heading(22),
        heading5: heading(22),
        heading6: heading(22),
      },
    },
    numbering: { config: walk.numbered },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE.width, height: PAGE.height },
            margin: {
              top: PAGE.margin,
              bottom: PAGE.margin,
              left: PAGE.margin,
              right: PAGE.margin,
            },
          },
        },
        children,
      },
    ],
  });
  return new Uint8Array(await (await Packer.toBlob(doc)).arrayBuffer());
}

/** The blocks in a part of the page; `look` is how its paragraphs sit (in a list, in a quote). */
function blocks(
  el: Element,
  walk: Walk,
  look: IParagraphOptions,
  depth = 0,
): (Paragraph | Table)[] {
  return pieces(el).flatMap((p) => {
    if (Array.isArray(p)) return new Paragraph({ ...look, children: inline(p, walk) });
    switch (p.tagName) {
      case "UL":
      case "OL":
        return list(p, walk, depth);
      case "TABLE":
        return [table(p, walk), new Paragraph({ spacing: { after: 60 } })];
      case "PRE":
        return (p.textContent ?? "")
          .trimEnd()
          .split("\n")
          .map(
            (line) =>
              new Paragraph({
                ...look,
                shading: SHADE,
                spacing: { after: 0 },
                children: [new TextRun({ text: line, font: "Courier New", size: 19 })],
              }),
          );
      case "HR":
        return new Paragraph({ border: { bottom: LINE } });
      case "BLOCKQUOTE":
        return blocks(p, walk, {
          ...look,
          indent: { left: depth * STEP + 240 },
          border: { left: { ...LINE, size: 18, space: 10 } },
        });
      case "SECTION":
      case "DIV":
        return blocks(p, walk, look, depth);
      default: {
        const level = HEADINGS[Number(/^H(\d)$/.exec(p.tagName)?.[1]) - 1];
        return new Paragraph({
          ...look,
          ...(level ? { heading: level } : {}),
          // A picture's name stays on its page.
          keepNext: p.nextElementSibling?.firstElementChild?.tagName === "IMG",
          // A picture on a line of its own sits in the middle, as on the page.
          ...(p.querySelector("img") && !p.textContent?.trim()
            ? { alignment: AlignmentType.CENTER }
            : {}),
          children: inline([...p.childNodes], walk),
        });
      }
    }
  });
}

/** A list: each item's first paragraph has its mark, what follows it lines up under the words. */
function list(el: Element, walk: Walk, depth: number): (Paragraph | Table)[] {
  const left = (depth + 1) * STEP;
  const indent = { left, hanging: 340 };
  const spacing = { after: 60 };
  let numbering: IParagraphOptions["numbering"];
  if (el instanceof HTMLOListElement) {
    const reference = `list-${walk.numbered.length + 1}`;
    walk.numbered.push({
      reference,
      levels: [
        {
          level: 0,
          format: LevelFormat.DECIMAL,
          text: "%1.",
          start: el.start,
          style: { paragraph: { indent } },
        },
      ],
    });
    numbering = { reference, level: 0 };
  }
  return [...el.children].flatMap((li) => {
    const box = li.querySelector(":scope > input, :scope > p > input");
    const mark: IParagraphOptions = numbering
      ? { numbering }
      : box
        ? { indent }
        : { bullet: { level: Math.min(depth, 8) }, indent };
    const [first, ...rest] = pieces(li);
    if (!first) return [];
    const words = Array.isArray(first) || first.tagName === "P";
    const run = Array.isArray(first) ? first : [...first.childNodes];
    const start = new Paragraph({ ...mark, spacing, children: words ? inline(run, walk) : [] });
    const after = document.createElement("div");
    after.append(...(words ? rest : [first, ...rest]).flat());
    return [start, ...blocks(after, walk, { indent: { left }, spacing }, depth + 1)];
  });
}

function table(el: Element, walk: Walk): Table {
  const rows = [...el.querySelectorAll("tr")];
  // Each column gets room for its longest cell (or a picture), within reason.
  const longest: number[] = [];
  for (const tr of rows)
    for (const [i, c] of [...tr.children].entries()) {
      const needs = c.querySelector("img") ? 48 : (c.textContent?.length ?? 0);
      longest[i] = Math.min(48, Math.max(8, longest[i] ?? 0, needs));
    }
  const all = longest.reduce((a, b) => a + b, 0);
  const columnWidths = longest.map((n) => Math.floor((n / all) * TEXT_W));
  return new Table({
    width: { size: TEXT_W, type: WidthType.DXA },
    columnWidths,
    borders: {
      top: LINE,
      bottom: LINE,
      left: LINE,
      right: LINE,
      insideHorizontal: LINE,
      insideVertical: LINE,
    },
    rows: rows.map((tr) => {
      const head = tr.parentElement?.tagName === "THEAD";
      return new TableRow({
        tableHeader: head,
        cantSplit: true,
        children: [...tr.children].map(
          (c, i) =>
            new TableCell({
              width: { size: columnWidths[i] ?? 0, type: WidthType.DXA },
              margins: { top: 60, bottom: 60, left: 100, right: 100 },
              ...(head ? { shading: SHADE } : {}),
              children: [
                new Paragraph({
                  spacing: { after: 0 },
                  alignment: align(c),
                  children: inline([...c.childNodes], walk, { bold: head }),
                }),
              ],
            }),
        ),
      });
    }),
  });
}

function align(cell: Element) {
  const to = (cell as HTMLElement).style.textAlign;
  return to === "right"
    ? AlignmentType.RIGHT
    : to === "center"
      ? AlignmentType.CENTER
      : AlignmentType.LEFT;
}

/** Words, links and pictures in a line. */
function inline(nodes: Node[], walk: Walk, look: IRunOptions = {}): ParagraphChild[] {
  return nodes.flatMap((n): ParagraphChild[] => {
    if (n instanceof Text) return [new TextRun({ ...look, text: n.data.replace(/\s+/g, " ") })];
    if (!(n instanceof Element)) return [];
    const inside = (more: IRunOptions) => inline([...n.childNodes], walk, { ...look, ...more });
    switch (n.tagName) {
      case "BR":
        return [new TextRun({ break: 1 })];
      case "IMG": {
        const run = walk.pictures.get(n);
        return run ? [run] : [];
      }
      case "INPUT":
        // The ticked box Word itself uses.
        return [new TextRun({ ...look, text: (n as HTMLInputElement).defaultChecked ? "☒" : "☐" })];
      case "A":
        return [
          new ExternalHyperlink({
            link: n.getAttribute("href") ?? "",
            children: inside({ style: "Hyperlink" }),
          }),
        ];
      case "STRONG":
        return inside({ bold: true });
      case "EM":
        return inside({ italics: true });
      case "DEL":
        return inside({ strike: true });
      case "SUP":
        return inside({ superScript: true });
      case "CODE":
        return inside({ font: "Courier New", shading: SHADE });
      default:
        return inside({});
    }
  });
}

/** A picture in a kind Word reads, no bigger than the page. */
async function picture(img: HTMLImageElement): Promise<ImageRun> {
  const drawn = await loadImage(img.src);
  const { naturalWidth: w, naturalHeight: h } = drawn;
  // In a table, no wider than its share of the row.
  const row = img.closest("tr");
  const room = row ? PICTURE_W / row.children.length - 14 : PICTURE_W;
  const fit = Math.min(1, room / w, PICTURE_H / h);
  const kind = /^data:image\/(png|jpeg|gif);base64,/.exec(img.src)?.[1];
  // Anything else (a drawing, a WebP) goes in as a PNG, at twice its size on the page to stay sharp.
  const url = kind ? img.src : pngUrl(drawn, Math.ceil(w * fit * 2), Math.ceil(h * fit * 2));
  const data = Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  return new ImageRun({
    type: kind === "jpeg" ? "jpg" : kind === "gif" ? "gif" : "png",
    data,
    transformation: { width: Math.round(w * fit), height: Math.round(h * fit) },
    altText: { name: img.alt || "Picture", title: img.alt, description: img.alt },
  });
}
