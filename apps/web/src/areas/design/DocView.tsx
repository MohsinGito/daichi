import { useState } from "react";
import { toast } from "sonner";
import { Board } from "@/areas/releases/board";
import { dragRef } from "@/data/attach";
import { rpc } from "@/data/core";
import { useDesign, useDocs, useProjectId, useReleases } from "@/data/project";
import { useRpc } from "@/data/queries";
import type { DesignState } from "@/generated/DesignState";
import type { DocEntry } from "@/generated/DocEntry";
import { Button, EmptyState, Segmented, Skeleton } from "@/kit";
import { Check, FileText, LayoutGrid, Sparkles } from "@/kit/icons";
import { cn, plural } from "@/lib/utils";
import { useSeen } from "@/news";
import { fileDoc, SaveAs } from "@/saveas";
import { useApp } from "@/stores/app";
import { openInDock } from "../game/start/dock";
import { boardDrawing } from "../game/start/model";
import { DesignTop, useDocTitle } from "./DesignArea";
import { DocEditor, type SaveState } from "./DocEditor";
import { type DocState, docPath, docState, MAIN, withStatus } from "./model";

const SAVED: Record<SaveState, string> = {
  saved: "Saved",
  saving: "Saving…",
  waiting: "Editing…",
};

/** Where the design board's items start out, in canvas units (it grows with what's put on it). */
const BOARD_W = 960;

/** Starts a design session (`board`: draws on the board; `docs`: writes the docs from it). */
async function start(project: string | null, job: "board" | "docs", message?: string) {
  if (!project) return;
  try {
    const state = await rpc("design.start", { project, job, ...(message ? { message } : {}) });
    const session = (job === "board" ? state.boardJob : state.docsJob)?.session;
    if (session) openInDock(project, session);
  } catch (e) {
    toast.error((e as Error).message);
  }
}

/** Draw my game: the board agent draws the whole game, unless the board has it already. */
export async function drawMyGame(project: string | null, design: DesignState | undefined) {
  if (!design || design.board.items.length > 0 || boardDrawing(design)) return;
  await start(project, "board");
}

/** Asks the board agent to sketch one thing on the board, in a group of its own. */
export function sketch(project: string | null, what: string) {
  return start(
    project,
    "board",
    `Sketch ${what} on the board, in a group of its own. Its doc follows when I say Update the docs.`,
  );
}

/**
 * A doc in its own Design tab, as its page (`#/design/doc/<id>`: its words and pictures, typed on
 * like a word processor and saved as you go) or on the board (`#/design/board/<id>`: the game's
 * one board, zoomed in on the items its `**Board:**` line names; the main design's is all of it).
 * A skin's doc is written by the Reskin tab, so it reads here but doesn't change here.
 */
export function DocView({ id, view }: { id: string; view: "page" | "board" }) {
  const docs = useDocs();
  const project = useProjectId();
  const design = useDesign();
  const releases = useReleases()?.releases;
  const navigate = useApp((s) => s.navigate);
  const title = useDocTitle()(id);
  const doc = docs?.find((d) => d.id === id);
  const [save, setSave] = useState<SaveState>("saved");
  useSeen("doc", id);
  const editable = !!doc?.path.startsWith("docs/");
  const onBoard = view === "board";

  return (
    <>
      <DesignTop />
      <div
        {...(doc ? dragRef(`doc:${doc.id}`, title) : {})}
        className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line px-5 py-2"
      >
        <h2 className="min-w-0 truncate text-md font-semibold text-fg">{title}</h2>
        {doc ? <StateChip state={docState(doc, releases)} /> : null}
        {doc && editable && project && doc.status !== "decided" ? (
          <Decide project={project} doc={doc} />
        ) : null}
        <span className="ml-auto flex shrink-0 items-center gap-3">
          {onBoard ? (
            design ? (
              <DesignButton design={design} />
            ) : null
          ) : doc ? (
            <span className="text-xs text-faint">
              {editable ? SAVED[save] : "Written in Reskin"}
            </span>
          ) : null}
          {doc && project && !onBoard ? <SaveAs doc={fileDoc(project, doc.path, title)} /> : null}
          <Segmented<"page" | "board">
            size="sm"
            label="Show the doc as"
            value={view}
            onChange={(v) => navigate("design", docPath(id, v))}
            options={[
              { value: "page", label: "Page" },
              { value: "board", label: "Board" },
            ]}
          />
        </span>
      </div>
      {onBoard ? (
        design ? (
          <DocBoard key={id} id={id} doc={doc} design={design} />
        ) : (
          <Skeleton lines={6} className="p-8" />
        )
      ) : !docs ? (
        <Skeleton lines={6} className="p-8" />
      ) : !doc || !project ? (
        id === MAIN ? (
          <EmptyState title="No main design yet">
            Your game on one page. Draw it on the board, or use Interview me on Design's home.
          </EmptyState>
        ) : (
          <EmptyState title="This doc isn't here">It may have been renamed or removed.</EmptyState>
        )
      ) : (
        <Page key={doc.path} project={project} doc={doc} onSaveState={setSave} />
      )}
    </>
  );
}

function Page({
  project,
  doc,
  onSaveState,
}: {
  project: string;
  doc: DocEntry;
  onSaveState: (s: SaveState) => void;
}) {
  const navigate = useApp((s) => s.navigate);
  const file = useRpc("file.read", { project, path: doc.path });
  return file.data ? (
    <DocEditor
      project={project}
      path={doc.path}
      text={file.data.text}
      editable={doc.path.startsWith("docs/")}
      onSaveState={onSaveState}
      onOpenDoc={(id) => navigate("design", docPath(id))}
    />
  ) : (
    <Skeleton lines={8} className="p-8" />
  );
}

/** "This is it": the user agrees with a draft, and it becomes decided. */
function Decide({ project, doc }: { project: string; doc: DocEntry }) {
  const file = useRpc("file.read", { project, path: doc.path });
  const [busy, setBusy] = useState(false);
  const decide = async () => {
    if (!file.data) return;
    setBusy(true);
    try {
      await rpc("doc.save", {
        project,
        path: doc.path,
        text: withStatus(file.data.text, "decided"),
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button size="sm" icon={Check} loading={busy} disabled={!file.data} onClick={decide}>
      This is it
    </Button>
  );
}

/** The board, zoomed in on the doc's items; the main design's is the whole board. */
function DocBoard({
  id,
  doc,
  design,
}: {
  id: string;
  doc: DocEntry | undefined;
  design: DesignState;
}) {
  const project = useProjectId();
  const title = useDocTitle()(id);
  const focus = id === MAIN ? undefined : doc?.board;
  const there = new Set(design.board.items.map((i) => i.id));
  if (id !== MAIN && !focus?.some((i) => there.has(i)))
    return (
      <EmptyState
        title="Nothing on the board for this doc yet"
        action={
          <Button
            icon={LayoutGrid}
            disabled={boardDrawing(design)}
            onClick={() => void sketch(project, `"${title}" (\`docs/${id}.md\`)`)}
          >
            Sketch it on the board
          </Button>
        }
      >
        The agent draws it on the game's board, beside everything else. Then Update the docs brings
        what you settle there into this doc.
      </EmptyState>
    );
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Board
        boardKey="design"
        board={design.board}
        width={BOARD_W}
        label="Design board"
        liveOwner="design-board"
        focus={focus}
      />
    </div>
  );
}

const running = (s?: string) => s === "running" || s === "checking";

/** The board's one button, as it stands: Draw my game, This is my game, or Update the docs. */
function DesignButton({ design }: { design: DesignState }) {
  const project = useProjectId();
  const [busy, setBusy] = useState(false);
  const go = async (job: "board" | "docs") => {
    setBusy(true);
    await start(project, job);
    setBusy(false);
  };
  if (boardDrawing(design) || running(design.docsJob?.status)) return null;
  if (design.board.items.length === 0)
    return (
      <Button size="sm" variant="iris" icon={Sparkles} loading={busy} onClick={() => go("board")}>
        Draw my game
      </Button>
    );
  if (!design.approved)
    return (
      <Button size="sm" variant="primary" icon={Check} loading={busy} onClick={() => go("docs")}>
        This is my game
      </Button>
    );
  if (design.changes > 0)
    return (
      <Button size="sm" icon={FileText} loading={busy} onClick={() => go("docs")}>
        Update the docs · {plural(design.changes, "change")}
      </Button>
    );
  return null;
}

/** Where a doc stands, as a dot and a word. */
export function StateChip({ state }: { state: DocState }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-faint">
      <span
        aria-hidden
        className={cn(
          "inline-block size-[7px] shrink-0 rounded-full",
          state.word === "Draft"
            ? "border-[1.5px] border-warn"
            : state.word === "Decided"
              ? "bg-ok"
              : "bg-accent",
        )}
      />
      {state.word === "In the game" ? `In the game · v${state.release}` : state.word}
    </span>
  );
}
