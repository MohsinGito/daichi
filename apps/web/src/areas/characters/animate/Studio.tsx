import type { MoveFile } from "@daichi/runtime/tools/anim";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { typing } from "@/areas/shared/canvas/CanvasViewport";
import { dragRef, spotRef } from "@/data/attach";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import { useDock } from "@/dock/store";
import type { MoveEntry } from "@/generated/MoveEntry";
import { Button, ContextMenu, Input, Resizable, Row, Segmented } from "@/kit";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  type IconType,
  PlayIcon,
  Plus,
  RefreshIcon,
  SparklesIcon,
  Trash2,
  ZapIcon,
} from "@/kit/icons";
import { fileUrl } from "@/lib/core";
import { cn, useClickAway } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { DeleteDialog } from "../DeleteDialog";
import { draftNow, dropDraft, useDraft } from "../drafts";
import { createMove, moveName } from "../moves/MovesTab";
import { characterPath } from "../rig/assets";
import type { BodyKit } from "../rig/useBody";
import { attachTo, JointTree } from "../scene/JointTree";
import { isPlaced, type Scene, type ScenePiece } from "../scene/scene";
import { useJointKeys, useRigEdits } from "../scene/useRigEdits";
import { title } from "./words";

/** Stands in until the scene is read; never edited. */
const NO_SCENE: Scene = { pieces: [], comments: [] };

/** Each kind of move's icon in the moves list. */
const KIND_ICONS: Record<string, IconType> = {
  loop: RefreshIcon,
  action: PlayIcon,
  reaction: ZapIcon,
};

/** A name box and Create: makes a blank move and opens it. */
export function NewMoveField({
  id,
  taken,
  onCreated,
  onCancel,
  className,
}: {
  id: string;
  taken: string[];
  onCreated: (name: string) => void;
  onCancel?: () => void;
  className?: string;
}) {
  const project = useProjectId();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  // A click anywhere else closes it (when it can be closed).
  useClickAway(box, onCancel);
  // Opened from a menu, which hands focus back to its button as it closes: take it after.
  useEffect(() => {
    const t = setTimeout(() => input.current?.focus());
    return () => clearTimeout(t);
  }, []);
  const create = async () => {
    if (!project || busy) return;
    setBusy(true);
    try {
      onCreated(await createMove(project, id, typed, taken));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div ref={box} className={cn("flex items-center gap-1.5", className)}>
      <Input
        ref={input}
        autoFocus
        aria-label="Move name"
        placeholder="Move name, e.g. jump"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void create();
          else if (e.key === "Escape") onCancel?.();
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
        className="min-w-0 flex-1"
      />
      <Button size="sm" variant="primary" loading={busy} onClick={() => void create()}>
        Create
      </Button>
    </div>
  );
}

/** Build makes the character (its joints and layers); Animate makes its moves. */
export type CharacterMode = "build" | "animate";

/** The one switch, top left of the list: Build | Animate. */
export function ModeSwitch({
  value,
  onChange,
}: {
  value: CharacterMode;
  onChange: (mode: CharacterMode) => void;
}) {
  return (
    <Segmented
      size="sm"
      label="Build or animate"
      value={value}
      onChange={onChange}
      options={[
        { value: "build", label: "Build" },
        { value: "animate", label: "Animate" },
      ]}
    />
  );
}

/**
 * One foldable part of the list on the left (Joints, Layers, Moves): a small heading with its count;
 * open, it takes its share of the height and scrolls on its own.
 */
export function ListSection({
  label,
  count,
  open,
  onToggle,
  grow = true,
  drag,
  children,
}: {
  label: string;
  /** Lets the heading be dragged into the agent box (from `dragRef`). */
  drag?: ReturnType<typeof dragRef>;
  count?: number;
  open: boolean;
  onToggle: () => void;
  /** Takes the free height when open (off for a short list that sizes to fit). */
  grow?: boolean;
  children: ReactNode;
}) {
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <div className={cn("flex min-h-0 flex-col", open && grow && "flex-1")}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        {...drag}
        className="flex h-7 shrink-0 items-center gap-1.5 px-3 text-2xs font-semibold tracking-wide text-faint uppercase hover:text-muted"
      >
        <Chevron className="size-3" />
        {label}
        {count !== undefined ? (
          <span className="ml-auto font-mono font-normal tracking-normal">{count}</span>
        ) : null}
      </button>
      {open ? children : null}
    </div>
  );
}

/** Which sections of the list are open, kept while the app runs. */
const openSections = new Map<string, boolean>();
export function useSection(key: string, start = true): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(openSections.get(key) ?? start);
  const set = useCallback(
    (to: boolean) => {
      openSections.set(key, to);
      setOpen(to);
    },
    [key],
  );
  return [open, set];
}

/**
 * The list on the left in Animate: the moves (picking one opens it; right-click to duplicate or
 * delete; New move; Describe a new move), then the same joint tree as Build's, each joint with its
 * pieces inside. Picking a joint selects it in the timeline and the inspector; picking pieces
 * (Mod- or Shift-click for several) picks just them, to key their picture, colour and order; a dot marks the joints the open move keys. Joints are renamed, copied, split, deleted
 * and re-hung here as in Build, and a piece dragged onto a joint moves with it (the same drafts;
 * Save writes them).
 */
export function CharacterPanel({
  kit,
  move,
  onMove,
  onMode,
  picked = [],
  onPick,
  keyed,
  pieces: picks = [],
  onPickPieces,
}: {
  kit: BodyKit;
  /** The open move. */
  move: string | null;
  onMove: (name: string) => void;
  onMode: (mode: CharacterMode) => void;
  /** The picked joints; the first leads. */
  picked?: string[];
  onPick?: (names: string[]) => void;
  /** Joints the open move keys. */
  keyed?: Set<string>;
  /** The picked layers (their picture, colour and order are keyed in the move). */
  pieces?: string[];
  onPickPieces?: (names: string[]) => void;
}) {
  const project = useProjectId();
  const body = kit.body;
  const id = kit.id;
  const [movesOpen, setMovesOpen] = useSection("animate.moves");
  const [jointsOpen, setJointsOpen] = useSection("animate.joints");
  const [renaming, setRenaming] = useState<string | null>(null);
  const rig = useRigEdits(id, picked[0] ?? null, (n) => onPick?.(n ? [n] : []));
  useJointKeys(picked[0] ?? null, rig.duplicate, setRenaming);
  const write = useCallback(
    async (next: Scene) => {
      if (project) await rpc("anim.scene.save", { project, id, scene: next });
    },
    [project, id],
  );
  const draft = useDraft<Scene>(`${project}/${id}/scene`, kit.anim?.scene ?? NO_SCENE, write);
  const scene = kit.anim?.scene ? draft.present : null;
  const dir = `.daichi/characters/${kit.id}`;
  const url = useCallback(
    (rel: string) => (project ? fileUrl(project, `${dir}/${rel}`) : ""),
    [project, dir],
  );
  const jointOf = useCallback(
    (p: ScenePiece) => p.joint ?? body?.pieces.find((b) => b.name === p.name)?.joint,
    [body?.pieces],
  );
  const pieces = useMemo(
    () => (scene?.pieces ?? []).filter((p) => !p.outfit && (isPlaced(p) || !p.image)),
    [scene?.pieces],
  );
  const attach = (name: string, to: string) => {
    const at = body?.joints.find((j) => j.name === to)?.at;
    draft.record((s) => attachTo(s, name, to, at));
  };
  return (
    <Resizable
      as="aside"
      id="animate.left"
      edge="right"
      size={248}
      min={180}
      max={480}
      className="flex flex-col border-r border-line bg-bg"
    >
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line pr-2 pl-2">
        <ModeSwitch value="animate" onChange={onMode} />
      </div>
      <ListSection
        label="Moves"
        count={kit.anim?.moves?.length ?? 0}
        open={movesOpen}
        onToggle={() => setMovesOpen(!movesOpen)}
        grow={false}
      >
        <MovesList id={id} moves={kit.anim?.moves ?? []} move={move} onMove={onMove} />
      </ListSection>
      <ListSection
        label="Joints"
        open={jointsOpen}
        onToggle={() => setJointsOpen(!jointsOpen)}
        drag={dragRef(spotRef(characterPath(kit.id, "body.json"), "/joints"), "Joints")}
      >
        {/* Delete in the list deletes every picked joint and layer (on the stage it unkeys). */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: keys for the tree inside */}
        <div
          className="min-h-0 flex-1 overflow-auto px-2 pb-1.5"
          onKeyDown={(e) => {
            if ((e.key !== "Delete" && e.key !== "Backspace") || typing(e.target)) return;
            if (!picked.length && !picks.length) return;
            e.preventDefault();
            e.stopPropagation();
            rig.remove(picked, picks);
            onPickPieces?.([]);
          }}
        >
          {body?.joints.length ? (
            <JointTree
              character={kit.id}
              joints={body.joints}
              pieces={pieces}
              jointOf={jointOf}
              selected={picks}
              {...(onPickPieces ? { onSelect: onPickPieces } : {})}
              url={url}
              picked={picked}
              onPick={(names) => onPick?.(names)}
              multi
              keyed={keyed}
              {...(scene ? { onAttach: attach } : {})}
              edit={{
                onRename: rig.rename,
                onRenameAll: rig.renameAll,
                onDuplicate: rig.duplicate,
                onDelete: rig.remove,
                onSplit: rig.split,
                onParent: rig.parent,
                onColor: rig.recolor,
              }}
              renaming={renaming}
              onRenaming={setRenaming}
            />
          ) : null}
        </div>
      </ListSection>
    </Resizable>
  );
}

/**
 * The moves: each with its kind's icon (right-click to duplicate or delete), then New move and
 * Describe a new move. Picking one opens it.
 */
function MovesList({
  id,
  moves,
  move,
  onMove,
}: {
  id: string;
  moves: MoveEntry[];
  /** The open move. */
  move: string | null;
  onMove: (name: string) => void;
}) {
  const [deleting, setDeleting] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const project = useProjectId();
  const navigate = useApp((s) => s.navigate);
  const select = useApp((s) => s.select);
  const toggleDock = useApp((s) => s.toggleDock);
  const setDraft = useDock((s) => s.setDraft);
  /** A copy of a move (with its unsaved changes) as `<name>-copy`, opened. */
  const duplicate = async (m: MoveEntry) => {
    if (!project || m.error) return;
    const data = (draftNow(`${project}/${id}/move/${m.name}`) ?? m.data) as MoveFile;
    const name = moveName(
      `${m.name}-copy`,
      moves.map((x) => x.name),
    );
    try {
      await rpc("anim.move.save", { project, id, name, data: { ...data, name } as never });
      onMove(name);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const kindOf = (m: MoveEntry) => (m.error ? null : (m.data as unknown as MoveFile | null)?.kind);
  const describe = () => {
    select({
      ref: `character:${id}`,
      label: id,
      detail: "new move",
      context: "the character's moves",
      section: "animation",
    });
    setDraft(`Make a new move for ${id}: `);
    toggleDock(true);
    requestAnimationFrame(() => document.getElementById("dock-input")?.focus());
  };
  return (
    <div className="max-h-72 shrink-0 overflow-auto px-2 pb-1.5">
      {moves.map((m) => {
        const Icon = KIND_ICONS[kindOf(m) ?? ""] ?? PlayIcon;
        return (
          <ContextMenu
            key={m.name}
            items={[
              { label: "Duplicate move", icon: Copy, onSelect: () => void duplicate(m) },
              {
                label: "Delete move",
                icon: Trash2,
                danger: true,
                onSelect: () => setDeleting(m.name),
              },
            ]}
          >
            <div {...dragRef(`move:${id}/${m.name}`, title(m.name))}>
              <Row selected={m.name === move} onClick={() => onMove(m.name)}>
                <Icon className="size-3.5 shrink-0 text-faint" />
                <span className="truncate">{title(m.name)}</span>
              </Row>
            </div>
          </ContextMenu>
        );
      })}
      {naming ? (
        <NewMoveField
          id={id}
          taken={moves.map((m) => m.name)}
          onCreated={(n) => {
            setNaming(false);
            onMove(n);
          }}
          onCancel={() => setNaming(false)}
          className="py-1"
        />
      ) : (
        <Row onClick={() => setNaming(true)} className="text-faint">
          <Plus className="size-3.5 shrink-0" />
          New move
        </Row>
      )}
      <Row onClick={describe} className="text-iris">
        <SparklesIcon className="size-3.5 shrink-0" />
        Describe a new move…
      </Row>
      {deleting ? (
        <DeleteDialog
          id={id}
          move={deleting}
          open
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            if (!project) return;
            await rpc("anim.move.delete", { project, id, name: deleting });
            dropDraft(`${project}/${id}/move/${deleting}`);
            if (deleting === move) navigate("characters", [id, "moves"]);
          }}
        />
      ) : null}
    </div>
  );
}
