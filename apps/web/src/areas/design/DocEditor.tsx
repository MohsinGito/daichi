import {
  defaultValueCtx,
  Editor,
  editorViewCtx,
  editorViewOptionsCtx,
  preserveSourceCtx,
  remarkStringifyOptionsCtx,
  rootCtx,
} from "@milkdown/kit/core";
import { clipboard } from "@milkdown/kit/plugin/clipboard";
import { history, redoCommand, undoCommand } from "@milkdown/kit/plugin/history";
import { listener, listenerCtx } from "@milkdown/kit/plugin/listener";
import {
  commonmark,
  imageSchema,
  toggleBlockquoteCommand,
  toggleBulletListCommand,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleOrderedListCommand,
  toggleStrongCommand,
  turnIntoTextCommand,
  wrapInHeadingCommand,
} from "@milkdown/kit/preset/commonmark";
import {
  gfm,
  insertTableCommand,
  remarkGFMPlugin,
  toggleStrikethroughCommand,
  toggleTaskListCommand,
} from "@milkdown/kit/preset/gfm";
import type { Node as ProseNode } from "@milkdown/kit/prose/model";
import { type EditorState, TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { $view, callCommand, replaceAll } from "@milkdown/kit/utils";
import "@milkdown/kit/prose/view/style/prosemirror.css";
import "@milkdown/kit/prose/tables/style/tables.css";
import "@milkdown/kit/prose/gapcursor/style/gapcursor.css";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { rpc } from "@/data/core";
import { IconButton, proseClass, Select } from "@/kit";
import {
  BoldIcon,
  CodeIcon,
  ImagePlusIcon,
  ItalicIcon,
  ListChecksIcon,
  ListIcon,
  ListOrderedIcon,
  QuoteIcon,
  RedoIcon,
  StrikethroughIcon,
  TableIcon,
  UndoIcon,
} from "@/kit/icons";
import { fileUrl } from "@/lib/core";
import { cn } from "@/lib/utils";
import { docRelative, linkedDoc, splitDoc } from "./doc";

/** How long typing rests before the doc is saved. */
const SAVE_AFTER_MS = 600;

/** Saved, being saved, or waiting to be (typed in the last moment). */
export type SaveState = "saved" | "saving" | "waiting";

/**
 * A doc as a page you type on, like a word processor: its markdown read into formatted text with
 * its pictures, saved back as markdown a moment after typing stops. Paragraphs not touched are
 * saved exactly as they were written; a picture dropped or pasted in is saved beside the doc.
 * `text` is the file as it is on disk; when it changes there (an agent wrote it) and nothing typed
 * here is waiting, the page follows.
 */
export function DocEditor({
  project,
  path,
  text,
  editable,
  onSaveState,
  onOpenDoc,
}: {
  project: string;
  path: string;
  text: string;
  editable: boolean;
  onSaveState: (s: SaveState) => void;
  onOpenDoc: (id: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  // The frontmatter and body on disk (or just saved), and a save waiting to run.
  const disk = useRef(splitDoc(text));
  const pending = useRef<{ timer: number; body: string } | null>(null);
  const props = useRef({ onSaveState, onOpenDoc });
  props.current = { onSaveState, onOpenDoc };
  // Adds pictures to the page (drops, pastes and the toolbar's Picture).
  const addPictures = useRef<(view: EditorView, files: File[], at?: number) => Promise<void>>(
    async () => {},
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: made once per doc; later text arrives below
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const save = async (body: string) => {
      pending.current = null;
      disk.current = { ...disk.current, body };
      props.current.onSaveState("saving");
      try {
        await rpc("doc.save", { project, path, text: disk.current.front + body });
        if (!pending.current) props.current.onSaveState("saved");
      } catch (e) {
        toast.error(`Couldn't save the doc: ${(e as Error).message}`);
      }
    };
    const flush = () => {
      const p = pending.current;
      if (!p) return;
      window.clearTimeout(p.timer);
      void save(p.body);
    };
    // Each picture is saved beside the doc, then goes in on a line of its own after the
    // paragraph at `at` (the cursor, or where it was dropped), as the doc writes its pictures.
    const pictures = async (view: EditorView, files: File[], at?: number) => {
      for (const file of files) {
        try {
          const name = pictureName(file);
          const data = await base64(file);
          const { src } = await rpc("doc.picture", { project, path, name, data });
          const { schema, selection, doc } = view.state;
          const image = schema.nodes.image?.create({ src, alt: altOf(name) });
          const line = image && schema.nodes.paragraph?.create(null, image);
          if (!line) return;
          const $at = doc.resolve(Math.min(at ?? selection.to, doc.content.size));
          const after = $at.depth > 0 ? $at.after(1) : $at.pos;
          const tr = view.state.tr.insert(after, line);
          at = after + line.nodeSize;
          // The cursor goes past it, as after typing it.
          view.dispatch(
            tr.setSelection(TextSelection.near(tr.doc.resolve(at - 1), -1)).scrollIntoView(),
          );
        } catch (e) {
          toast.error(`Couldn't add ${file.name}: ${(e as Error).message}`);
        }
      }
    };
    const picked = (data: DataTransfer | null) =>
      [...(data?.files ?? [])].filter((f) => f.type.startsWith("image/"));
    // A picture shows from the core; the doc keeps the path it wrote (`images/…`).
    const pictureView = $view(imageSchema.node, () => (node) => {
      const img = document.createElement("img");
      const show = (n: ProseNode) => {
        const src = String(n.attrs.src ?? "");
        const file = docRelative(path, src);
        img.src = file === null ? src : fileUrl(project, file);
        img.alt = String(n.attrs.alt ?? "");
        img.title = String(n.attrs.title ?? "");
      };
      show(node);
      return {
        dom: img,
        update: (n) => {
          if (n.type !== node.type) return false;
          show(n);
          return true;
        },
      };
    });

    let made: Editor | null = null;
    let gone = false;
    void Editor.make()
      .config((ctx) => {
        ctx.set(rootCtx, el);
        ctx.set(defaultValueCtx, disk.current.body);
        ctx.set(preserveSourceCtx, true);
        ctx.set(remarkGFMPlugin.options.key, { tablePipeAlign: false });
        ctx.update(remarkStringifyOptionsCtx, (o) => ({
          ...o,
          bullet: "-" as const,
          rule: "-" as const,
          emphasis: "*" as const,
          strong: "*" as const,
          fences: true,
          listItemIndent: "one" as const,
        }));
        ctx.update(editorViewOptionsCtx, (o) => ({
          ...o,
          editable: () => editable,
          attributes: { class: cn(proseClass(), "min-h-full outline-none"), spellcheck: "true" },
          handlePaste: (view, e) => {
            const files = picked(e.clipboardData);
            if (files.length === 0) return false;
            void pictures(view, files);
            return true;
          },
          handleDrop: (view, e) => {
            const files = picked(e.dataTransfer);
            if (files.length === 0) return false;
            e.preventDefault();
            void pictures(view, files, view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos);
            return true;
          },
          handleDOMEvents: {
            // Leaving the page saves it now, so Save as copies the last words typed.
            blur: () => {
              flush();
              return false;
            },
            click: (_view, e) => {
              const a = (e.target as HTMLElement | null)?.closest("a");
              const href = a?.getAttribute("href");
              if (!href) return false;
              e.preventDefault();
              // Typing on the page puts the cursor in a link; Ctrl/Cmd+click follows it.
              if (editable && !(e.metaKey || e.ctrlKey)) return true;
              const doc = linkedDoc(path, href);
              if (doc) props.current.onOpenDoc(doc);
              else if (/^https?:/.test(href)) window.open(href, "_blank", "noopener");
              return true;
            },
          },
        }));
        ctx.get(listenerCtx).markdownUpdated((_ctx, markdown) => {
          if (pending.current) window.clearTimeout(pending.current.timer);
          if (markdown === disk.current.body) {
            pending.current = null;
            props.current.onSaveState("saved");
            return;
          }
          pending.current = {
            body: markdown,
            timer: window.setTimeout(() => void save(markdown), SAVE_AFTER_MS),
          };
          props.current.onSaveState("waiting");
        });
      })
      .use(commonmark)
      .use(gfm)
      .use(history)
      .use(listener)
      .use(clipboard)
      .use(pictureView)
      .create()
      .then((e) => {
        made = e;
        if (gone) void e.destroy();
        else setEditor(e);
      });
    addPictures.current = pictures;
    return () => {
      gone = true;
      flush();
      void made?.destroy();
      setEditor(null);
    };
  }, [project, path]);

  // The file changed on disk: follow it, unless something typed here is still to be saved (then
  // that save wins, as the newest words).
  useEffect(() => {
    const next = splitDoc(text);
    disk.current = { ...disk.current, front: next.front };
    if (!editor || pending.current || next.body === disk.current.body) return;
    disk.current = next;
    editor.action(replaceAll(next.body));
  }, [text, editor]);

  return (
    <>
      {editable && editor ? (
        <Toolbar
          editor={editor}
          onPicture={(file) =>
            void addPictures.current(
              editor.action((ctx) => ctx.get(editorViewCtx)),
              [file],
            )
          }
        />
      ) : null}
      <div className="min-h-0 flex-1 overflow-auto bg-bg-2">
        <div className="mx-auto my-8 w-full max-w-[816px] rounded-[var(--radius-card)] border border-line bg-surface px-[72px] py-16 shadow-float">
          <div ref={root} className="min-h-[880px]" />
        </div>
      </div>
    </>
  );
}

type Style = "text" | "1" | "2" | "3";
const STYLES = [
  { value: "text", label: "Normal text" },
  { value: "1", label: "Title" },
  { value: "2", label: "Heading" },
  { value: "3", label: "Subheading" },
] as const;

/** What the cursor is in: the block's style, its marks and the list around it. */
function at(state: EditorState) {
  const { from, to, empty, $from } = state.selection;
  const marks = state.schema.marks;
  const has = (name: string) => {
    const type = marks[name];
    if (!type) return false;
    return empty
      ? Boolean(type.isInSet(state.storedMarks ?? $from.marks()))
      : state.doc.rangeHasMark(from, to, type);
  };
  let list = "";
  let quote = false;
  for (let d = $from.depth; d > 0; d--) {
    const n = $from.node(d);
    if (!list && n.type.name === "list_item" && n.attrs.checked != null) list = "task";
    if (!list && (n.type.name === "bullet_list" || n.type.name === "ordered_list"))
      list = n.type.name;
    if (n.type.name === "blockquote") quote = true;
  }
  const block = $from.parent;
  const style: Style =
    block.type.name === "heading" && [1, 2, 3].includes(Number(block.attrs.level))
      ? (String(block.attrs.level) as Style)
      : "text";
  return {
    style,
    strong: has("strong"),
    emphasis: has("emphasis"),
    strike: has("strike_through"),
    code: has("inlineCode"),
    list,
    quote,
  };
}

/** The page's tools, like a word processor's: undo, the paragraph's style, marks, lists, inserts. */
function Toolbar({ editor, onPicture }: { editor: Editor; onPicture: (file: File) => void }) {
  const [state, setState] = useState(() =>
    at(editor.action((ctx) => ctx.get(editorViewCtx)).state),
  );
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let live = true;
    const read = () => {
      if (live) setState(at(editor.action((ctx) => ctx.get(editorViewCtx)).state));
    };
    editor.action((ctx) => ctx.get(listenerCtx).selectionUpdated(read).updated(read));
    return () => {
      live = false;
    };
  }, [editor]);
  const run = (key: Parameters<typeof callCommand>[0], payload?: unknown) => () => {
    editor.action(callCommand(key, payload));
    editor.action((ctx) => ctx.get(editorViewCtx).focus());
  };
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-center gap-0.5 border-b border-line bg-bg px-3 py-1">
      <IconButton
        icon={UndoIcon}
        label="Undo"
        shortcut="Mod+Z"
        size="sm"
        onClick={run(undoCommand.key)}
      />
      <IconButton
        icon={RedoIcon}
        label="Redo"
        shortcut="Mod+Shift+Z"
        size="sm"
        onClick={run(redoCommand.key)}
      />
      <Gap />
      <Select<Style>
        size="sm"
        label="Paragraph style"
        className="w-32"
        value={state.style}
        options={STYLES}
        onChange={(v) =>
          v === "text" ? run(turnIntoTextCommand.key)() : run(wrapInHeadingCommand.key, Number(v))()
        }
      />
      <Gap />
      <IconButton
        icon={BoldIcon}
        label="Bold"
        shortcut="Mod+B"
        size="sm"
        active={state.strong}
        onClick={run(toggleStrongCommand.key)}
      />
      <IconButton
        icon={ItalicIcon}
        label="Italic"
        shortcut="Mod+I"
        size="sm"
        active={state.emphasis}
        onClick={run(toggleEmphasisCommand.key)}
      />
      <IconButton
        icon={StrikethroughIcon}
        label="Strikethrough"
        size="sm"
        active={state.strike}
        onClick={run(toggleStrikethroughCommand.key)}
      />
      <IconButton
        icon={CodeIcon}
        label="Code"
        shortcut="Mod+E"
        size="sm"
        active={state.code}
        onClick={run(toggleInlineCodeCommand.key)}
      />
      <Gap />
      <IconButton
        icon={ListIcon}
        label="Bulleted list"
        size="sm"
        active={state.list === "bullet_list"}
        onClick={run(toggleBulletListCommand.key)}
      />
      <IconButton
        icon={ListOrderedIcon}
        label="Numbered list"
        size="sm"
        active={state.list === "ordered_list"}
        onClick={run(toggleOrderedListCommand.key)}
      />
      <IconButton
        icon={ListChecksIcon}
        label="Checklist"
        size="sm"
        active={state.list === "task"}
        onClick={run(toggleTaskListCommand.key)}
      />
      <IconButton
        icon={QuoteIcon}
        label="Quote"
        size="sm"
        active={state.quote}
        onClick={run(toggleBlockquoteCommand.key)}
      />
      <Gap />
      <IconButton
        icon={TableIcon}
        label="Table"
        size="sm"
        onClick={run(insertTableCommand.key, { row: 3, col: 3 })}
      />
      <IconButton
        icon={ImagePlusIcon}
        label="Picture"
        size="sm"
        onClick={() => file.current?.click()}
      />
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onPicture(f);
        }}
      />
    </div>
  );
}

function Gap() {
  return <span aria-hidden className="mx-1 h-4 w-px bg-line" />;
}

/** A pasted picture has no name of its own; it gets one from its type. */
function pictureName(file: File): string {
  if (file.name && file.name !== "image.png") return file.name;
  return `picture.${file.type.split("/")[1]?.replace("jpeg", "jpg") ?? "png"}`;
}

/** What a picture shows, from its file name (`hotel-lobby.png` → `hotel lobby`). */
function altOf(name: string): string {
  return name
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim();
}

function base64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error ?? new Error("could not read the file"));
    reader.readAsDataURL(file);
  });
}
