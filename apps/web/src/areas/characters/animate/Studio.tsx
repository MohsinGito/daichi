import type { MoveFile } from "@mosim/runtime/rig";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { dragRef, spotRef } from "@/data/attach";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import { useDock } from "@/dock/store";
import type { MoveEntry } from "@/generated/MoveEntry";
import { Button, Input, Menu, PanelHead, Resizable } from "@/kit";
import {
  ChevronDown,
  type IconType,
  PlayIcon,
  Plus,
  RefreshIcon,
  SparklesIcon,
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
import { attachTo, JointTree, PicturesTray, uploadPictures } from "../scene/JointTree";
import { isPlaced, type Scene, type ScenePiece } from "../scene/scene";
import { title } from "./words";

/** Stands in until the scene is read; never edited. */
const NO_SCENE: Scene = { pieces: [], comments: [] };

/** Each kind of move's icon in the moves dropdown. */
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

/**
 * Animate's moves as one dropdown, top left: the open move, then every move (its kind's
 * icon; delete on hover), with New move and Describe a new move on top.
 */
export function MovePicker({
  id,
  moves,
  move,
  onMove,
}: {
  id: string;
  moves: MoveEntry[];
  /** The open move, if any. */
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
    <div className="relative min-w-0">
      <Menu
        align="start"
        trigger={
          <button
            type="button"
            {...(move ? dragRef(`move:${id}/${move}`, title(move)) : {})}
            className="flex h-7 max-w-56 min-w-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-bg-2 pr-1.5 pl-2.5 text-sm hover:bg-surface-2"
          >
            <span className={cn("truncate", move ? "text-fg" : "text-faint")}>
              {move ? title(move) : "No moves yet"}
            </span>
            <ChevronDown className="size-3.5 shrink-0 text-faint" />
          </button>
        }
        items={[
          { label: "New move…", icon: Plus, onSelect: () => setNaming(true) },
          { label: "Describe a new move…", icon: SparklesIcon, onSelect: describe },
        ]}
        list={moves.map((m) => ({
          id: m.name,
          label: title(m.name),
          icon: KIND_ICONS[kindOf(m) ?? ""] ?? PlayIcon,
          onSelect: () => onMove(m.name),
          onRemove: () => setDeleting(m.name),
          removeLabel: "Delete move",
          onCopy: () => void duplicate(m),
          copyLabel: "Duplicate move",
        }))}
      />
      {naming ? (
        <NewMoveField
          id={id}
          taken={moves.map((m) => m.name)}
          onCreated={(n) => {
            setNaming(false);
            onMove(n);
          }}
          onCancel={() => setNaming(false)}
          className="absolute top-full left-0 z-30 mt-1.5 w-72 rounded-[var(--radius-card)] border border-line-2 bg-surface p-1 shadow-float"
        />
      ) : null}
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

/**
 * The left column of Animate: the same tree as Build's, each joint with its pieces inside, and the
 * same Pictures under it. Picking a joint (or one of its pieces) selects it in the timeline and the
 * inspector; a dot marks the joints the open move keys. Dragging a piece or picture onto a joint
 * edits the scene's draft, the same one Build edits (Save writes it).
 */
export function CharacterPanel({
  kit,
  picked = [],
  onPick,
  keyed,
  piece = null,
  onPickPiece,
}: {
  kit: BodyKit;
  /** The picked joints; the first leads. */
  picked?: string[];
  onPick?: (names: string[]) => void;
  /** Joints the open move keys. */
  keyed?: Set<string>;
  /** The picked layer (its picture, colour and order are keyed in the move). */
  piece?: string | null;
  onPickPiece?: (name: string | null) => void;
}) {
  const project = useProjectId();
  const body = kit.body;
  const id = kit.id;
  const write = useCallback(
    async (next: Scene) => {
      if (project) await rpc("anim.scene.save", { project, id, scene: next });
    },
    [project, id],
  );
  const draft = useDraft<Scene>(`${project}/${id}/scene`, kit.anim?.scene ?? NO_SCENE, write);
  const scene = kit.anim?.scene ? draft.present : null;
  const dir = `.mosim/characters/${kit.id}`;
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
  const pictures = useMemo(
    () => (scene?.pieces ?? []).filter((p) => !p.outfit && p.image && !isPlaced(p)),
    [scene?.pieces],
  );
  const attach = (name: string, to: string) => {
    const at = body?.joints.find((j) => j.name === to)?.at;
    draft.record((s) => attachTo(s, name, to, at));
  };
  const addPictures = async (files: File[]) => {
    if (!project || !scene) return;
    const added = await uploadPictures(
      project,
      id,
      files,
      draft.present.pieces.map((p) => p.name),
    );
    if (added.length) draft.record((s) => ({ ...s, pieces: [...s.pieces, ...added] }));
  };
  return (
    <Resizable
      as="aside"
      id="animate.left"
      edge="right"
      size={232}
      min={180}
      max={480}
      className="flex flex-col border-r border-line bg-bg"
    >
      <PanelHead
        className="h-10"
        title={
          <span {...dragRef(spotRef(characterPath(kit.id, "body.json"), "/joints"), "Joints")}>
            Joints
          </span>
        }
      >
        <span className="font-mono text-2xs text-faint">{body?.joints.length ?? 0}</span>
      </PanelHead>
      <div className="min-h-0 flex-1 overflow-auto px-2 py-1.5">
        {body?.joints.length ? (
          <JointTree
            character={kit.id}
            joints={body.joints}
            pieces={pieces}
            jointOf={jointOf}
            selected={piece ? [piece] : []}
            {...(onPickPiece
              ? { onSelect: (names: string[]) => onPickPiece(names[names.length - 1] ?? null) }
              : {})}
            url={url}
            picked={picked}
            onPick={(names) => onPick?.(names)}
            multi
            keyed={keyed}
            {...(scene ? { onAttach: attach } : {})}
          />
        ) : null}
      </div>
      {scene ? (
        <PicturesTray
          pictures={pictures}
          selected={[]}
          url={url}
          onSelect={() => {}}
          onFiles={(files) => void addPictures(files)}
        />
      ) : null}
    </Resizable>
  );
}
