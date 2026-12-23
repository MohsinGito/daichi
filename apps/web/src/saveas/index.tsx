import { useState } from "react";
import { toast } from "sonner";
import { rpc } from "@/data/core";
import { Button, Menu, type MenuItem } from "@/kit";
import { ArrowDownIcon } from "@/kit/icons";
import { fileName } from "./text";

/** A doc a copy of can be saved anywhere on the PC. */
export interface Doc {
  project: string;
  /** Its name, which the copy's file name starts from. */
  title: string;
  /** Its file in the project: the pictures it names are found from here. */
  path: string;
  /** Its markdown as it is now. */
  read: () => string | Promise<string>;
}

/** A doc that is a file in the project, as it is on disk when it's saved. */
export function fileDoc(project: string, path: string, title: string): Doc {
  const read = async () => (await rpc("file.read", { project, path })).text;
  return { project, path, title, read };
}

/** What a doc can be saved as. */
const TYPES = [
  { ext: "pdf", label: "PDF" },
  { ext: "docx", label: "Word" },
  { ext: "html", label: "Web page" },
  { ext: "txt", label: "Plain text" },
  { ext: "md", label: "Markdown" },
] as const;
export type Ext = (typeof TYPES)[number]["ext"];

/** Makes the copy, then asks where it goes in the system's own save window. */
async function save(doc: Doc, ext: Ext) {
  try {
    const { build, saveInBrowser } = await import("./build");
    const data = await build(doc, ext);
    const name = `${fileName(doc.title)}.${ext}`;
    if (!window.daichi) return saveInBrowser(name, data);
    const path = await window.daichi.saveDoc(name, data);
    if (path)
      toast.success(`Saved ${path.split(/[\\/]/).at(-1)}`, {
        action: { label: "Show file", onClick: () => void window.daichi?.reveal(path) },
      });
  } catch (e) {
    toast.error(`Couldn't save a copy: ${(e as Error).message}`);
  }
}

/** "Save as PDF", "Save as Word"…: a doc's rows in a right-click menu. */
export function saveAsItems(doc: Doc): MenuItem[] {
  return TYPES.map((t) => ({
    label: `Save as ${t.label}`,
    onSelect: () => void save(doc, t.ext),
  }));
}

/** An open doc's Save as button: pick a type, then where the copy goes. */
export function SaveAs({ doc }: { doc: Doc }) {
  const [busy, setBusy] = useState(false);
  return (
    <Menu
      trigger={
        <Button size="sm" icon={ArrowDownIcon} loading={busy}>
          Save as
        </Button>
      }
      items={TYPES.map((t) => ({
        label: t.label,
        shortcut: `.${t.ext}`,
        onSelect: () => {
          setBusy(true);
          void save(doc, t.ext).finally(() => setBusy(false));
        },
      }))}
    />
  );
}
