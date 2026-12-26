import type { TreeNode } from "@daichi/kit/messages";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { rpc } from "@/data/core";
import { useCan } from "@/data/engine";
import { useProjectId } from "@/data/project";
import type { Device } from "@/generated/Device";
import { Badge, Button, confirmDelete, EmptyState } from "@/kit";
import { Check, RotateCcw } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { usePlay } from "@/stores/play";
import { activeSceneSlot, useScene } from "@/stores/scene";
import type { Zoom } from "./GameFrame";
import { Hierarchy } from "./Hierarchy";
import { patchContent, refOfFile, sendLink, useEdits, useSession } from "./link";
import { ALONE, RUN_SAYS, useRunState } from "./RunState";
import { TOOLS } from "./SharedScene";

/*
 * The parts of the Scene editor (doc 05): the canvas (`SharedScene`, placed over a `SceneSlot`),
 * Save and Reset, the hierarchy and the inspector. Play puts them together with its Game view.
 */

/** Selects nodes in a session's canvas and in the Play store together. */
export function useSelectNode(session: "scene" | "game" | "scenario") {
  const projectId = useProjectId();
  return (id: string | null, all?: string[]) => {
    const play = usePlay.getState();
    if (all) play.setSelection(all, id);
    else play.setSelected(id);
    if (projectId) void sendLink(projectId, session, { type: "select", id });
  };
}

/**
 * Undo/redo while `active`, and with `tools` the scene tool keys (Q W E R T) and F to focus the
 * selection. The canvas sends its own keys.
 */
export function useSceneKeys(active: boolean, tools: boolean) {
  const projectId = useProjectId();
  const edits = useCan()("edit");
  const tree = useRef<TreeNode[]>([]);
  tree.current = useSession("scene")?.tree ?? [];
  useEffect(() => {
    if (!active || !projectId) return;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && (key === "z" || key === "y")) {
        e.preventDefault();
        const redo = key === "y" || e.shiftKey;
        void rpc(redo ? "content.redo" : "content.undo", { project: projectId });
        return;
      }
      if (mod || !tools) return;
      const play = usePlay.getState();
      if ((e.key === "Delete" || e.key === "Backspace") && play.selected) {
        // Removes a node that sits in a file's list of children (an instance placed by hand).
        const node = tree.current.find((n) => n.id === play.selected);
        const source = node && "file" in node.source ? node.source : undefined;
        if (!source || !/\/children\/\d+$/.test(source.pointer)) return;
        e.preventDefault();
        play.setSelected(null);
        void sendLink(projectId, "scene", { type: "select", id: null });
        void patchContent(
          projectId,
          source.file,
          [{ op: "remove", path: source.pointer }],
          `Delete ${node?.name ?? "node"}`,
          undefined,
          true,
        );
        return;
      }
      const t = TOOLS.find((x) => x.key.toLowerCase() === key);
      if (t && edits) play.setTool(t.tool);
      if (key === "f" && play.selected) {
        // A Scenario's stage frames it in Daichi; a scene's editor camera does in the game.
        if (activeSceneSlot(useScene.getState().slots)?.target.startsWith("scenario:"))
          play.frameSelection();
        else void sendLink(projectId, "scene", { type: "focus", id: play.selected });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, tools, projectId, edits]);
}

function typing(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
}

/**
 * Play's Save and Reset: an edit in the Scene view (a drag, a field, a Scenario) shows at once but
 * stays unsaved until Save; Reset puts everything back as it was at the last Save.
 */
export function SceneOptions() {
  const edits = useEdits();
  const projectId = useProjectId();
  const [busy, setBusy] = useState(false);
  const unsaved = edits?.unsaved.length ?? 0;
  const save = async () => {
    if (!projectId) return;
    setBusy(true);
    try {
      await rpc("edits.save", { project: projectId });
      toast.success("Saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    if (!projectId) return;
    const yes = await confirmDelete({
      title: "Reset your changes?",
      description: "Everything you changed since your last save goes back to how it was.",
      action: "Reset",
    });
    if (!yes) return;
    setBusy(true);
    try {
      const out = await rpc("edits.reset", { project: projectId });
      if (out.skipped.length > 0)
        toast.warning("Some changes were left as they are: something else changed them since");
      else toast.success("Back to your last save");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  if (unsaved === 0)
    return (
      <SaveState
        dirty={(edits?.dirty.length ?? 0) > 0}
        error={edits?.error ?? null}
        saved={edits?.saved_at ?? null}
      />
    );
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <Badge
        tone="warn"
        title={`Already in the game's files. Save keeps them, Reset puts everything back to your last save.\n\n${edits?.unsaved.join("\n") ?? ""}`}
      >
        Unsaved changes
      </Badge>
      <Button
        size="sm"
        variant="ghost"
        icon={RotateCcw}
        disabled={busy}
        onClick={() => void reset()}
      >
        Reset
      </Button>
      <Button size="sm" variant="primary" icon={Check} disabled={busy} onClick={() => void save()}>
        Save
      </Button>
    </div>
  );
}

function SaveState({
  dirty,
  saved,
  error,
}: {
  dirty: boolean;
  saved: number | null;
  error: string | null;
}) {
  if (error)
    return (
      <Badge tone="bad" title={error}>
        Not saved
      </Badge>
    );
  if (dirty) return <Badge>Saving…</Badge>;
  if (!saved) return null;
  return (
    <Badge title={`Up to date as of ${new Date(saved).toLocaleTimeString()}`}>
      <Check className="size-3 text-ok" /> Saved
    </Badge>
  );
}

export interface SceneTarget {
  /** `scene:…`, `actor:…` or `ui:…`. */
  target: string | undefined;
  device: Device | undefined;
  /** A layout's sample state. */
  state?: string | undefined;
  safeOn: boolean;
  zoom: Zoom;
}

/** Where the shared Scene view shows in a tab while `active` (see `SharedScene`). */
function SceneSlotBox({ owner, active, ...at }: SceneTarget & { owner: string; active: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const setSlot = useScene((s) => s.setSlot);
  const { target, device, state, safeOn, zoom } = at;
  useEffect(() => {
    const el = ref.current;
    if (!el || !target) return;
    setSlot(owner, { el, active, target, device, state, safeOn, zoom });
  }, [owner, active, target, device, state, safeOn, zoom, setSlot]);
  useEffect(() => () => setSlot(owner, null), [owner, setSlot]);
  return <div ref={ref} className="relative min-h-0 min-w-0 flex-1 bg-bg" />;
}

/** The Scene view: the shared canvas shows over it. */
export function SceneView({
  owner,
  active,
  className,
  ...at
}: SceneTarget & { owner: string; active: boolean; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-1 flex-col", className)}>
      {at.target ? (
        <SceneSlotBox owner={owner} active={active} {...at} />
      ) : (
        <EmptyState title="Nothing to edit yet">Ask the agent to make a scene.</EmptyState>
      )}
    </div>
  );
}

/** The hierarchy of what a session shows: the Scene view's, or the running game's. */
export function SceneHierarchy({
  session: name,
  current,
  onOpenRef,
}: {
  session: "scene" | "game" | "scenario";
  /** The ref open in the Scene view: double-clicking a node from another file opens that file. */
  current: string | undefined;
  onOpenRef: (ref: string) => void;
}) {
  const projectId = useProjectId();
  const session = useSession(name);
  const selected = usePlay((s) => s.selected);
  const selection = usePlay((s) => s.selection);
  const select = useSelectNode(name);
  // A stopped game's outliner is empty; the scene view keeps its tree.
  const live = name === "scene" || session?.connected;
  const { phase } = useRunState(name, true);
  // What the page has then is not what was asked for.
  const failed = name === "scene" && session?.opened?.ok === false;
  return (
    <Hierarchy
      empty={
        failed
          ? "It couldn't be opened, so there is nothing in it."
          : session?.connected
            ? "What is in the game shows here."
            : phase === "alone"
              ? `${ALONE}, so its things can't be listed.`
              : (RUN_SAYS[phase] ?? "Fills in once the game runs.")
      }
      tree={live && !failed ? (session?.tree ?? []) : []}
      selected={selected}
      selection={selection}
      onSelect={select}
      onOpen={(n: TreeNode) => {
        if (n.type === "actor" || /actor/i.test(n.type)) return;
        if ("file" in n.source) {
          const r = refOfFile(n.source.file);
          if (r && r !== current) onOpenRef(r);
        }
      }}
      onDropActor={(actor) => {
        if (projectId) void sendLink(projectId, "scene", { type: "drop", actor, x: 160, y: 160 });
      }}
    />
  );
}
