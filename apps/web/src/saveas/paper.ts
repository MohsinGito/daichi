import type { SketchColors } from "@/lib/sketch";

/** A saved doc's colours: ink on white paper, whatever theme Daichi is in (the light theme's). */
export const PAPER = {
  fg: "#1b1b1f",
  muted: "#55555e",
  faint: "#6f6f79",
  "line-2": "#c9c9cf",
  "surface-2": "#f3f3f5",
  accent: "#e58a54",
  iris: "#277352",
  "iris-2": "#1f6345",
  ok: "#3f7a26",
  warn: "#8f6410",
  bad: "#bf3648",
  info: "#2f6fb3",
} satisfies Required<SketchColors>;

/** The tallest a picture is drawn, in pixels, as on a doc's page in Daichi. */
export const PICTURE_H = 560;

const CSS = `
@page { size: A4; margin: 20mm; }
body { margin: 0 auto; max-width: 720px; padding: 48px 24px; color: ${PAPER.fg}; background: #fff;
  font: 15px/1.6 Inter, "Segoe UI", "Helvetica Neue", Arial, "Noto Sans", sans-serif; overflow-wrap: break-word; }
body > :first-child { margin-top: 0; }
h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.6em 0 0.5em; break-after: avoid; }
h1 { font-size: 2em; } h2 { font-size: 1.45em; } h3 { font-size: 1.2em; } h4, h5, h6 { font-size: 1em; }
h1, h2 { border-bottom: 1px solid ${PAPER["line-2"]}; padding-bottom: 0.25em; }
p, ul, ol, table, pre, blockquote { margin: 0.8em 0; }
p:has(+ p > img) { break-after: avoid; }
ul, ol { padding-left: 1.7em; } li { margin: 0.25em 0; } li > ul, li > ol, li > p { margin: 0.25em 0; }
.contains-task-list { list-style: none; padding-left: 0.4em; }
a { color: ${PAPER.info}; }
table { border-collapse: collapse; font-size: 0.92em; max-width: calc(100% - 2px); } tr { break-inside: avoid; }
th, td { border: 1px solid ${PAPER["line-2"]}; padding: 6px 10px; text-align: left; vertical-align: top; }
th { background: ${PAPER["surface-2"]}; }
code { font: 0.88em "JetBrains Mono", Consolas, Menlo, monospace; background: ${PAPER["surface-2"]}; border-radius: 4px; padding: 1px 5px; }
pre { background: ${PAPER["surface-2"]}; border-radius: 6px; padding: 12px 14px; white-space: pre-wrap; } pre code { padding: 0; }
:not(pre) > code { overflow-wrap: anywhere; }
blockquote { margin-inline: 0; border-left: 3px solid ${PAPER["line-2"]}; padding-left: 14px; color: ${PAPER.muted}; }
hr { border: 0; border-top: 1px solid ${PAPER["line-2"]}; margin: 2em 0; }
img { display: block; margin: 0.6em auto; max-width: 100%; max-height: ${PICTURE_H}px; break-inside: avoid; }
@media print { body { max-width: none; padding: 0; font-size: 11pt; } }
`;

/** A doc's page as a web page of its own. */
export function webPage(title: string, body: string): string {
  const name = title.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name}</title>
<style>${CSS}</style>
</head>
<body>
${body}
</body>
</html>
`;
}
