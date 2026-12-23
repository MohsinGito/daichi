import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { app, BrowserWindow, dialog } from "electron";

/** What a doc can be saved as, and what the save window calls it. */
const TYPES: Record<string, string> = {
  ".pdf": "PDF",
  ".docx": "Word document",
  ".html": "Web page",
  ".txt": "Plain text",
  ".md": "Markdown",
};

/** The folder the last copy went to: the next one starts there. */
let lastFolder: string | undefined;

/**
 * Saves a copy of a doc where the user picks in the system's save window. A PDF is printed from
 * `data`, a web page; anything else is written as it is. `null` when they cancel.
 */
export async function saveDoc(
  win: BrowserWindow,
  name: string,
  data: string | Uint8Array,
): Promise<string | null> {
  const ext = path.extname(name).toLowerCase();
  const type = TYPES[ext];
  if (!type) return null;
  let target = path.join(lastFolder ?? app.getPath("documents"), path.basename(name));
  for (;;) {
    const picked = await dialog.showSaveDialog(win, {
      title: "Save a copy",
      defaultPath: target,
      filters: [{ name: type, extensions: [ext.slice(1)] }],
    });
    if (picked.canceled || !picked.filePath) return null;
    target = picked.filePath;
    if (path.extname(target).toLowerCase() === ext) break;
    // Typed without its ending. The window only asked about replacing the name as typed, so when
    // the full name is taken, it asks again with that one.
    target += ext;
    if (!existsSync(target)) break;
  }
  await writeFile(target, ext === ".pdf" ? await printPdf(String(data)) : data);
  lastFolder = path.dirname(target);
  return target;
}

/** Prints a web page to a PDF in a hidden window that runs no scripts. */
async function printPdf(html: string): Promise<Uint8Array> {
  const page = path.join(app.getPath("temp"), `daichi-${randomUUID()}.html`);
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      javascript: false,
      partition: "save-doc",
    },
  });
  try {
    await writeFile(page, html, { mode: 0o600 });
    await win.loadFile(page);
    return await win.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true });
  } finally {
    win.destroy();
    await rm(page, { force: true });
  }
}
