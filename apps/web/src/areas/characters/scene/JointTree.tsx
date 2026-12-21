import type { BodyFile } from "@daichi/runtime/rig";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { setRef } from "@/data/attach";
import { rpc } from "@/data/core";
import {
  Button,
  ColorPicker,
  ContextMenu,
  Dialog,
  Field,
  IconButton,
  Input,
  Menu,
  type MenuItem,
  NumberField,
  SearchInput,
  Segmented,
  Tooltip,
} from "@/kit";
import {
  BoneIcon,
  Box,
  ChevronDown,
  ChevronRight,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  ImageIcon,
  Lock,
  PaletteIcon,
  Pencil,
  ScissorsIcon,
  SlidersIcon,
  SquareDashed,
  Trash2,
} from "@/kit/icons";
import { fileUrl } from "@/lib/core";
import { blobBase64 } from "@/lib/image";
import { cn, useClickAway } from "@/lib/utils";
import { partName } from "../animate/words";
import { BONE_COLORS } from "./JointColor";
import { subtree } from "./jointEdits";
import { litPiece, useJointView } from "./jointView";
import { OTHER_WORDS, type Other, type OtherKind } from "./others";
import { isPlaced, partName as pieceName, type Scene, type ScenePiece, updatePiece } from "./scene";

/** What a dragged layer, piece or picture carries (the layers list uses the same). */
const PIECE = "text/x-piece";

type Joint = BodyFile["joints"][number];

/** What a dragged joint carries (drop it on another to hang it from that one). */
const JOINT = "text/x-joint";

/** Joint edits the tree offers (the same in the rest pose and in a move). */
export interface JointTreeEdits {
  /** Renames a joint as typed (the name is made valid and unique). */
  onRename: (from: string, typed: string) => void;
  onDuplicate: (name: string) => void;
  /** Deletes the joints (the ones picked, when the right-clicked one is among them). */
  onDelete: (names: string[]) => void;
  onSplit: (name: string, count: number, shrink: boolean) => void;
  /** Hangs `name` from `parent`. */
  onParent: (name: string, parent: string) => void;
  /** Picks the layers on the joint and every joint below it (the rest pose). */
  onSelectLayers?: (name: string) => void;
  /** Gives joints a bone colour. */
  onColor?: (names: string[], color: string) => void;
  /** Find and rename: `find` becomes `replace` in every joint name; how many were renamed. */
  onRenameAll?: (find: string, replace: string) => number;
}

/** Hit boxes, masks and points in the tree, each under its joint. */
export interface TreeOthers {
  items: Other[];
  picked: string | null;
  onPick: (name: string) => void;
  /** New ones: a hit box or point from a joint's menu, a mask from a layer's (its first layer). */
  onNew?: (kind: OtherKind, joint: string, piece?: string) => void;
  onRename?: (name: string) => void;
  onDelete?: (name: string) => void;
  /** For each layer a mask cuts, the mask. */
  cuts?: Map<string, string>;
}

const OTHER_ICONS = { hitbox: Box, mask: SquareDashed, point: Crosshair } as const;

/** A tree this long gets a search box. */
const SEARCH_FROM = 14;

/**
 * The list by joint, like Spine's tree: each joint with the pieces that move with it inside.
 * Click a joint to pick it (Mod-click adds and Shift-click picks a range with `multi`); Alt-click
 * an arrow opens or closes them all. The eye and lock on a joint row hide or lock it on screen
 * only (right-click the eye for its children too). With `edit`, right-click a joint (or
 * double-click its name) to rename, copy, split or delete it, drag it onto another to hang it
 * from that one, and drag a piece (or a picture from the tray) onto a joint to make it move with
 * it. A dot marks the joints the open move keys.
 */
export function JointTree({
  character,
  joints,
  pieces,
  jointOf,
  selected,
  url,
  onSelect,
  onAttach,
  picked,
  onPick,
  multi = false,
  keyed,
  edit,
  renaming = null,
  onRenaming,
  others,
}: {
  character: string;
  joints: Joint[];
  /** The pieces to list (placed ones and ones not drawn yet). */
  pieces: ScenePiece[];
  /** The joint a piece moves with, when it has one. */
  jointOf: (p: ScenePiece) => string | undefined;
  /** The picked layers (Build). */
  selected: string[];
  url: (rel: string) => string;
  /** Picks layers (Build); without it a piece row picks its joint. */
  onSelect?: (names: string[]) => void;
  onAttach?: (piece: string, joint: string) => void;
  /** The picked joints; the first leads. */
  picked: string[];
  onPick: (names: string[]) => void;
  /** Mod-click and Shift-click pick several joints. */
  multi?: boolean;
  /** Joints the open move keys. */
  keyed?: Set<string> | undefined;
  edit?: JointTreeEdits;
  /** The joint whose name is being typed. */
  renaming?: string | null;
  onRenaming?: (name: string | null) => void;
  /** Hit boxes, masks and points, under their joints. */
  others?: TreeOthers;
}) {
  const view = useJointView(character);
  const [filter, setFilter] = useState("");
  const query = filter.trim().toLowerCase();
  /** The filter menu: which rows the list shows (joints, pieces, only what the move keys). */
  const [kinds, setKinds] = useState({ joints: true, pieces: true, keyed: false });
  const keyedOnly = kinds.keyed && keyed !== undefined;
  const filtering = Boolean(query) || !kinds.joints || !kinds.pieces || keyedOnly;
  const [renamingAll, setRenamingAll] = useState(false);
  const { kids, on, loose, below, extras } = useMemo(() => {
    const names = new Set(joints.map((j) => j.name));
    const kids = new Map<string | null, Joint[]>();
    for (const j of joints) {
      const p = j.parent && names.has(j.parent) ? j.parent : null;
      kids.set(p, [...(kids.get(p) ?? []), j]);
    }
    const on = new Map<string, ScenePiece[]>();
    const loose: ScenePiece[] = [];
    // Front first, like the layers.
    for (const p of [...pieces].reverse()) {
      const j = jointOf(p);
      if (j && names.has(j)) on.set(j, [...(on.get(j) ?? []), p]);
      else loose.push(p);
    }
    const below = (name: string) => subtree(joints, name);
    const extras = new Map<string, Other[]>();
    for (const o of others?.items ?? [])
      if (names.has(o.joint)) extras.set(o.joint, [...(extras.get(o.joint) ?? []), o]);
    return { kids, on, loose, below, extras };
  }, [joints, pieces, jointOf, others?.items]);

  /**
   * While searching or filtering: the joints to show (matches, and the joints above them) and the
   * pieces (with hit boxes, masks and points).
   */
  const found = useMemo(() => {
    if (!filtering) return null;
    const matches = (name: string) =>
      !query ||
      name.toLowerCase().includes(query.replaceAll(" ", "_")) ||
      partName(name).toLowerCase().includes(query);
    const ok = (joint: string) => !keyedOnly || Boolean(keyed?.has(joint));
    const show = new Set<string>();
    const pieceShown = new Set<string>();
    const walk = (j: Joint): boolean => {
      const self = ok(j.name) && matches(j.name);
      let any = self && kinds.joints;
      if (kinds.pieces && ok(j.name))
        for (const p of [...(on.get(j.name) ?? []), ...(extras.get(j.name) ?? [])])
          if (self || matches(p.name)) {
            pieceShown.add(p.name);
            any = true;
          }
      for (const k of kids.get(j.name) ?? []) any = walk(k) || any;
      if (any) show.add(j.name);
      return any;
    };
    for (const j of kids.get(null) ?? []) walk(j);
    if (kinds.pieces && !keyedOnly)
      for (const p of loose) if (matches(p.name)) pieceShown.add(p.name);
    return { show, pieceShown };
  }, [filtering, query, kinds, keyedOnly, keyed, kids, on, loose, extras]);

  /** Joints holding pieces (or with pieces further in) start open; a click flips that. */
  const full = useMemo(() => {
    const out = new Set<string>();
    const walk = (j: Joint): boolean => {
      let any = (on.get(j.name)?.length ?? 0) + (extras.get(j.name)?.length ?? 0) > 0;
      for (const k of kids.get(j.name) ?? []) any = walk(k) || any;
      if (any) out.add(j.name);
      return any;
    };
    for (const j of kids.get(null) ?? []) walk(j);
    return out;
  }, [kids, on, extras]);
  const [flipped, setFlipped] = useState<Set<string>>(new Set());
  const open = (name: string) => found !== null || full.has(name) !== flipped.has(name);
  const flip = (name: string) =>
    setFlipped((s) => {
      const n = new Set(s);
      if (!n.delete(name)) n.add(name);
      return n;
    });
  /** Opens (or closes) every joint. */
  const all = (to: boolean) =>
    setFlipped(new Set(joints.filter((j) => full.has(j.name) !== to).map((j) => j.name)));
  const [over, setOver] = useState<{ name: string; what: "piece" | "joint" } | null>(null);
  /** The joint being dragged in the tree (its own branch can't take it). */
  const dragging = useRef<string | null>(null);
  /** The joint whose split is being set up, and how. */
  const [splitting, setSplitting] = useState<{
    name: string;
    count: number;
    shrink: boolean;
  } | null>(null);
  const [typed, setTyped] = useState("");
  /** The joints whose bone colour is being picked, under the row right-clicked. */
  const [coloring, setColoring] = useState<{ row: string; names: string[] } | null>(null);
  /** Where Shift-click ranges start. */
  const anchor = useRef<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLElement>());

  // A joint picked on the canvas shows in the tree: the joints above it open, and it scrolls in.
  const lead = picked[0] ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the lead changes
  useEffect(() => {
    if (!lead) return;
    const up: string[] = [];
    let p = joints.find((j) => j.name === lead)?.parent;
    while (p) {
      if (!open(p)) up.push(p);
      const q = p;
      p = joints.find((j) => j.name === q)?.parent;
    }
    if (up.length)
      setFlipped((s) => {
        const n = new Set(s);
        for (const a of up) if (!n.delete(a)) n.add(a);
        return n;
      });
    requestAnimationFrame(() => rowRefs.current.get(lead)?.scrollIntoView({ block: "nearest" }));
  }, [lead]);
  useEffect(() => {
    if (renaming) setTyped(renaming);
  }, [renaming]);
  // A hit box, mask or point picked on the canvas shows in the tree: its joint opens.
  const lit = others?.picked ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the pick changes
  useEffect(() => {
    const j = lit ? others?.items.find((o) => o.name === lit)?.joint : undefined;
    if (!j) return;
    const up: string[] = [];
    let p: string | undefined = j;
    while (p) {
      if (!open(p)) up.push(p);
      const q: string = p;
      p = joints.find((x) => x.name === q)?.parent;
    }
    if (up.length)
      setFlipped((s) => {
        const n = new Set(s);
        for (const a of up) if (!n.delete(a)) n.add(a);
        return n;
      });
    requestAnimationFrame(() =>
      rowRefs.current.get(`o:${lit}`)?.scrollIntoView({ block: "nearest" }),
    );
  }, [lit]);

  /** The joint rows in order, as shown (for Shift-click ranges). */
  const shownOrder = (): string[] => {
    const out: string[] = [];
    const walk = (j: Joint) => {
      if (found && !found.show.has(j.name)) return;
      out.push(j.name);
      if (open(j.name)) for (const k of kids.get(j.name) ?? []) walk(k);
    };
    for (const j of kids.get(null) ?? []) walk(j);
    return out;
  };

  const pickJoint = (e: React.MouseEvent | React.KeyboardEvent, name: string) => {
    if (multi && e.shiftKey && anchor.current) {
      const order = shownOrder();
      const a = order.indexOf(anchor.current);
      const b = order.indexOf(name);
      if (a >= 0 && b >= 0) {
        onPick(order.slice(Math.min(a, b), Math.max(a, b) + 1));
        return;
      }
    }
    anchor.current = name;
    if (multi && (e.metaKey || e.ctrlKey))
      onPick(picked.includes(name) ? picked.filter((n) => n !== name) : [...picked, name]);
    else onPick([name]);
  };

  const clickPiece = (e: React.MouseEvent, p: ScenePiece) => {
    if (!onSelect) {
      const j = jointOf(p);
      if (j) pickJoint(e, j);
      return;
    }
    const name = p.name;
    if (e.metaKey || e.ctrlKey || e.shiftKey)
      onSelect(selected.includes(name) ? selected.filter((n) => n !== name) : [...selected, name]);
    else onSelect([name]);
  };

  const finishRename = () => {
    if (renaming && typed.trim()) edit?.onRename(renaming, typed);
    onRenaming?.(null);
  };

  const pieceRow = (p: ScenePiece, depth: number) => {
    const sel = selected.includes(p.name);
    const cut = others?.cuts?.get(p.name);
    const onNew = others?.onNew;
    const joint = jointOf(p);
    const row = (
      <Tooltip
        key={`p:${p.name}`}
        side="right"
        content={p.image ? <PicturePreview src={url(p.image)} /> : "Not drawn yet"}
      >
        <button
          type="button"
          onPointerEnter={() => litPiece(p.name)}
          onPointerLeave={() => litPiece(null)}
          draggable
          onDragStart={(e) => {
            if (onAttach) e.dataTransfer.setData(PIECE, p.name);
            setRef(e.dataTransfer, `part:${character}/${p.name}`, p.name);
          }}
          onClick={(e) => clickPiece(e, p)}
          className={cn(
            "flex h-8 w-full items-center gap-2 rounded-[var(--radius-card)] pr-2 text-left transition-colors duration-[var(--dur-fast)]",
            sel ? "bg-selected" : "hover:bg-surface-2",
          )}
          style={{ paddingLeft: 6 + depth * 12 + 14 }}
        >
          <span
            className={cn(
              "checker grid size-6 shrink-0 place-items-center overflow-hidden rounded-[var(--radius-small)] border",
              sel ? "border-accent/60" : "border-line",
              p.hidden && "opacity-40",
            )}
          >
            {p.image ? (
              <img
                src={url(p.image)}
                alt=""
                draggable={false}
                className="max-h-5 max-w-5 object-contain"
              />
            ) : null}
          </span>
          <span
            className={cn(
              "truncate text-sm first-letter:uppercase",
              !isPlaced(p) || p.hidden ? "text-faint" : "text-muted",
            )}
          >
            {partName(p.name)}
          </span>
          {cut ? (
            <span className="ml-auto shrink-0 truncate text-2xs text-faint" title="A mask cuts it">
              cut by {partName(cut)}
            </span>
          ) : null}
        </button>
      </Tooltip>
    );
    if (!onNew || !joint) return row;
    return (
      <ContextMenu
        key={`p:${p.name}`}
        items={[
          {
            label: "New mask",
            icon: SquareDashed,
            onSelect: () => onNew("mask", joint, p.name),
          },
        ]}
      >
        {row}
      </ContextMenu>
    );
  };

  const otherRow = (o: Other, depth: number) => {
    const Icon = OTHER_ICONS[o.kind];
    const on = others?.picked === o.name;
    const items: (MenuItem | "separator")[] = [
      ...(others?.onRename
        ? [{ label: "Rename", icon: Pencil, onSelect: () => others.onRename?.(o.name) }]
        : []),
      ...(others?.onDelete
        ? [
            {
              label: "Delete",
              icon: Trash2,
              danger: true,
              onSelect: () => others.onDelete?.(o.name),
            },
          ]
        : []),
    ];
    const button = (
      <button
        key={`o:${o.name}`}
        ref={(el) => {
          if (el) rowRefs.current.set(`o:${o.name}`, el);
          else rowRefs.current.delete(`o:${o.name}`);
        }}
        type="button"
        title={`${OTHER_WORDS[o.kind]}: ${o.name}`}
        onClick={() => others?.onPick(o.name)}
        onContextMenu={() => others?.onPick(o.name)}
        className={cn(
          "flex h-7 w-full items-center gap-2 rounded-[var(--radius-card)] pr-2 text-left text-sm transition-colors duration-[var(--dur-fast)]",
          on ? "bg-selected text-fg" : "text-muted hover:bg-surface-2",
        )}
        style={{ paddingLeft: 6 + depth * 12 + 14 }}
      >
        <Icon className="size-3.5 shrink-0 text-faint" />
        <span className="truncate first-letter:uppercase">{partName(o.name)}</span>
        <span className="ml-auto shrink-0 text-2xs text-faint">{OTHER_WORDS[o.kind]}</span>
      </button>
    );
    return items.length ? (
      <ContextMenu key={`o:${o.name}`} items={items}>
        {button}
      </ContextMenu>
    ) : (
      button
    );
  };

  const menu = (j: Joint): (MenuItem | "separator")[] =>
    edit
      ? [
          { label: "Rename", icon: Pencil, shortcut: "F2", onSelect: () => onRenaming?.(j.name) },
          {
            label: "Duplicate",
            icon: Copy,
            shortcut: "Mod+D",
            onSelect: () => edit.onDuplicate(j.name),
          },
          {
            label: "Split into…",
            icon: ScissorsIcon,
            onSelect: () => setSplitting({ name: j.name, count: 3, shrink: false }),
          },
          ...(edit.onColor
            ? [
                {
                  label:
                    picked.includes(j.name) && picked.length > 1
                      ? `Colour ${picked.length} joints…`
                      : "Colour…",
                  icon: PaletteIcon,
                  onSelect: () =>
                    setColoring({
                      row: j.name,
                      names: picked.includes(j.name) ? picked : [j.name],
                    }),
                },
              ]
            : []),
          ...(edit.onSelectLayers
            ? [{ label: "Select its layers", onSelect: () => edit.onSelectLayers?.(j.name) }]
            : []),
          ...(others?.onNew
            ? [
                "separator" as const,
                {
                  label: "New hit box",
                  icon: Box,
                  onSelect: () => others.onNew?.("hitbox", j.name),
                },
                {
                  label: "New point",
                  icon: Crosshair,
                  onSelect: () => others.onNew?.("point", j.name),
                },
              ]
            : []),
          ...(multi ? [{ label: "Select children", onSelect: () => onPick(below(j.name)) }] : []),
          "separator",
          {
            label:
              picked.includes(j.name) && picked.length > 1
                ? `Delete ${picked.length} joints`
                : "Delete",
            icon: Trash2,
            danger: true,
            shortcut: "Delete",
            onSelect: () => edit.onDelete(picked.includes(j.name) ? picked : [j.name]),
          },
        ]
      : [{ label: "Select children", onSelect: () => onPick(below(j.name)) }];

  const jointRows = (j: Joint, depth: number): React.ReactNode[] => {
    if (found && !found.show.has(j.name)) return [];
    const own = (on.get(j.name) ?? []).filter((p) => !found || found.pieceShown.has(p.name));
    const mine = (extras.get(j.name) ?? []).filter((o) => !found || found.pieceShown.has(o.name));
    const inside = [...own, ...mine, ...(kids.get(j.name) ?? [])];
    const isOpen = open(j.name);
    const isPicked = picked.includes(j.name);
    const hidden = view.hidden.has(j.name);
    const locked = view.locked.has(j.name);
    const target = over?.name === j.name ? over.what : null;
    const rows: React.ReactNode[] = [
      <ContextMenu key={`j:${j.name}`} items={menu(j)}>
        <div
          ref={(el) => {
            if (el) rowRefs.current.set(j.name, el);
            else rowRefs.current.delete(j.name);
          }}
          role="treeitem"
          aria-expanded={inside.length ? isOpen : undefined}
          aria-selected={isPicked}
          tabIndex={-1}
          draggable={Boolean(edit) && renaming !== j.name}
          onDragStart={(e) => {
            dragging.current = j.name;
            e.dataTransfer.setData(JOINT, j.name);
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragEnd={() => {
            dragging.current = null;
            setOver(null);
          }}
          onDragOver={(e) => {
            const t = e.dataTransfer.types;
            const what =
              onAttach && t.includes(PIECE) ? "piece" : edit && t.includes(JOINT) ? "joint" : null;
            if (!what) return;
            if (what === "joint" && dragging.current && below(dragging.current).includes(j.name))
              return;
            e.preventDefault();
            if (over?.name !== j.name || over.what !== what) setOver({ name: j.name, what });
          }}
          onDragLeave={() => setOver((o) => (o?.name === j.name ? null : o))}
          onDrop={(e) => {
            const piece = e.dataTransfer.getData(PIECE);
            const joint = e.dataTransfer.getData(JOINT);
            setOver(null);
            dragging.current = null;
            if (piece) onAttach?.(piece, j.name);
            else if (joint && joint !== j.name) edit?.onParent(joint, j.name);
          }}
          onClick={(e) => pickJoint(e, j.name)}
          onDoubleClick={() => edit && onRenaming?.(j.name)}
          onContextMenu={() => {
            if (!isPicked) onPick([j.name]);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") pickJoint(e, j.name);
          }}
          className={cn(
            "group flex h-8 cursor-default items-center gap-1.5 rounded-[var(--radius-card)] pr-1 text-sm text-fg",
            target
              ? "bg-selected-2 outline-1 -outline-offset-1 outline-accent outline-dashed"
              : isPicked
                ? "bg-selected"
                : "hover:bg-surface-2",
          )}
          style={{ paddingLeft: 6 + depth * 12 }}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label={isOpen ? "Fold" : "Unfold"}
            title="Alt-click: all"
            onClick={(e) => {
              e.stopPropagation();
              if (e.altKey) all(!isOpen);
              else if (inside.length) flip(j.name);
            }}
            className="grid size-3.5 shrink-0 place-items-center text-faint hover:text-fg"
          >
            {inside.length ? (
              isOpen ? (
                <ChevronDown className="size-3" />
              ) : (
                <ChevronRight className="size-3" />
              )
            ) : null}
          </button>
          <BoneIcon
            className={cn("size-3.5 shrink-0", hidden ? "text-faint/50" : "text-faint")}
            style={j.color && !hidden ? { color: j.color } : undefined}
          />
          {renaming === j.name ? (
            <RenameField
              label="Joint name"
              value={typed}
              onChange={setTyped}
              onDone={finishRename}
              onCancel={() => onRenaming?.(null)}
            />
          ) : (
            <span className={cn("truncate", hidden && "text-faint")} title={j.name}>
              {partName(j.name)}
            </span>
          )}
          <span className="ml-auto flex shrink-0 items-center">
            {target ? (
              <span className="pr-1 text-2xs text-accent">
                {target === "piece" ? "Moves with this" : "Hangs from this"}
              </span>
            ) : keyed?.has(j.name) ? (
              <span
                title="The open move keys this joint"
                className="mr-1 size-1.5 rounded-full bg-accent"
              />
            ) : null}
            <button
              type="button"
              tabIndex={-1}
              aria-label={hidden ? `Show ${j.name}` : `Hide ${j.name}`}
              title={`${hidden ? "Show" : "Hide"} on screen · right-click: with its children`}
              onClick={(e) => {
                e.stopPropagation();
                view.hide([j.name], !hidden);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                view.hide(below(j.name), !hidden);
              }}
              className={cn(
                "grid size-6 place-items-center rounded-[var(--radius-control)] text-faint hover:text-fg",
                !hidden && "opacity-0 group-hover:opacity-100",
              )}
            >
              {hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={locked ? `Unlock ${j.name}` : `Lock ${j.name}`}
              title={
                locked
                  ? "Unlock: pick it on the canvas again"
                  : "Lock: can't be picked on the canvas"
              }
              onClick={(e) => {
                e.stopPropagation();
                view.lock([j.name], !locked);
              }}
              className={cn(
                "grid size-6 place-items-center rounded-[var(--radius-control)] hover:text-fg",
                locked ? "text-fg" : "text-faint opacity-0 group-hover:opacity-100",
              )}
            >
              <Lock className="size-3.5" />
            </button>
          </span>
        </div>
      </ContextMenu>,
    ];
    if (splitting?.name === j.name && edit) {
      rows.push(
        <SplitRow
          key={`s:${j.name}`}
          depth={depth}
          count={splitting.count}
          shrink={splitting.shrink}
          onChange={(count, shrink) => setSplitting({ name: j.name, count, shrink })}
          onSplit={() => {
            edit.onSplit(j.name, splitting.count, splitting.shrink);
            setSplitting(null);
          }}
          onCancel={() => setSplitting(null)}
        />,
      );
    }
    if (coloring?.row === j.name && edit?.onColor) {
      const onColor = edit.onColor;
      const names = coloring.names;
      rows.push(
        <ColorRow
          key={`c:${j.name}`}
          depth={depth}
          value={j.color}
          onPick={(color) => onColor(names, color)}
          onCancel={() => setColoring(null)}
        />,
      );
    }
    if (!isOpen) return rows;
    for (const p of own) rows.push(pieceRow(p, depth + 1));
    for (const o of mine) rows.push(otherRow(o, depth + 1));
    for (const k of kids.get(j.name) ?? []) rows.push(...jointRows(k, depth + 1));
    return rows;
  };

  const looseShown = found ? loose.filter((p) => found.pieceShown.has(p.name)) : loose;
  const rows = (kids.get(null) ?? []).flatMap((j) => jointRows(j, 0));
  return (
    <>
      {joints.length + pieces.length >= SEARCH_FROM ? (
        <div className="flex items-center gap-1 pb-1.5">
          <SearchInput
            value={filter}
            onChange={setFilter}
            placeholder="Find a joint or piece"
            className="min-w-0 flex-1"
          />
          <Menu
            trigger={
              <IconButton
                icon={SlidersIcon}
                label="Filter the list"
                active={!kinds.joints || !kinds.pieces || keyedOnly}
              />
            }
            items={[
              {
                label: "Joints",
                checked: kinds.joints,
                onSelect: () => setKinds((k) => ({ ...k, joints: !k.joints })),
              },
              {
                label: "Pieces",
                checked: kinds.pieces,
                onSelect: () => setKinds((k) => ({ ...k, pieces: !k.pieces })),
              },
              ...(keyed
                ? [
                    {
                      label: "Keyed in this move",
                      checked: kinds.keyed,
                      onSelect: () => setKinds((k) => ({ ...k, keyed: !k.keyed })),
                    },
                  ]
                : []),
              ...(edit?.onRenameAll
                ? [
                    "separator" as const,
                    {
                      label: "Find and rename…",
                      icon: Pencil,
                      onSelect: () => setRenamingAll(true),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      ) : null}
      {edit?.onRenameAll ? (
        <FindRename
          open={renamingAll}
          find={query.replaceAll(" ", "_")}
          joints={joints.map((j) => j.name)}
          onClose={() => setRenamingAll(false)}
          onRename={edit.onRenameAll}
        />
      ) : null}
      <div role="tree" aria-label="Joints and their pieces" className="grid gap-px">
        {rows}
        {found && !rows.length && !looseShown.length ? (
          <p className="px-2 py-2 text-xs text-faint">Nothing found.</p>
        ) : null}
        {looseShown.length ? (
          <>
            <p className="px-2 pt-3 pb-1 text-2xs tracking-wide text-faint uppercase">
              Not on a joint
            </p>
            {looseShown.map((p) => pieceRow(p, -1))}
          </>
        ) : null}
      </div>
    </>
  );
}

/**
 * Find and rename: a word in every joint name swapped for another at once (`arm_l_` to
 * `arm_left_`), so the scene and every move follow. Shows the joints it will rename.
 */
function FindRename({
  open,
  find: start,
  joints,
  onClose,
  onRename,
}: {
  open: boolean;
  /** The search box's word, to start from. */
  find: string;
  joints: string[];
  onClose: () => void;
  onRename: (find: string, replace: string) => number;
}) {
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  useEffect(() => {
    if (open) {
      setFind(start);
      setReplace(start);
    }
  }, [open, start]);
  const word = find.trim().toLowerCase();
  const hits = word ? joints.filter((n) => n.includes(word)) : [];
  const go = () => {
    if (!hits.length) return;
    const n = onRename(find, replace);
    toast.success(`Renamed ${n} joint${n === 1 ? "" : "s"}`);
    onClose();
  };
  const enter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") go();
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title="Find and rename"
      description="Swaps a word in every joint name; the pictures and every move follow."
      footer={
        <>
          <Button size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" disabled={!hits.length} onClick={go}>
            Rename {hits.length || ""}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Find" htmlFor="rename-find">
            <Input
              id="rename-find"
              autoFocus
              value={find}
              onChange={(e) => setFind(e.target.value)}
              onKeyDown={enter}
              placeholder="arm_l_"
              className="font-mono"
            />
          </Field>
          <Field label="Rename to" htmlFor="rename-to">
            <Input
              id="rename-to"
              value={replace}
              onChange={(e) => setReplace(e.target.value)}
              onKeyDown={enter}
              placeholder="arm_left_"
              className="font-mono"
            />
          </Field>
        </div>
        <p className="max-h-48 overflow-auto font-mono text-xs whitespace-pre-line text-muted">
          {word
            ? hits.length
              ? hits
                  .map((n) => `${n} → ${n.split(word).join(replace.trim().toLowerCase())}`)
                  .join("\n")
              : "No joint has that in its name."
            : "Type part of a name."}
        </p>
      </div>
    </Dialog>
  );
}

/** A piece's picture, large, with its size in pixels (the list's hover preview). */
export function PicturePreview({ src }: { src: string }) {
  const [size, setSize] = useState<[number, number] | null>(null);
  return (
    <span className="grid justify-items-center gap-1.5 py-1">
      <span className="checker grid size-48 place-items-center overflow-hidden rounded-[var(--radius-small)]">
        <img
          src={src}
          alt=""
          draggable={false}
          onLoad={(e) => setSize([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])}
          className="max-h-48 max-w-48 object-contain"
        />
      </span>
      <span className="font-mono text-2xs text-muted">
        {size ? `${size[0]} × ${size[1]} px` : "\u00a0"}
      </span>
    </span>
  );
}

/**
 * Under a joint row: a colour picker for the bone (or every picked joint's). Each colour chosen
 * applies at once; clicking away or Esc closes it.
 */
function ColorRow({
  depth,
  value,
  onPick,
  onCancel,
}: {
  depth: number;
  value: string | undefined;
  onPick: (color: string) => void;
  onCancel: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useClickAway(box, onCancel);
  const [now, setNow] = useState(value ?? BONE_COLORS[0] ?? "");
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && cancel.current();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  return (
    <div
      ref={box}
      className="my-1 rounded-[var(--radius-card)] border border-line-2 bg-surface p-2 shadow-float"
      style={{ marginLeft: 6 + depth * 12 }}
    >
      <ColorPicker value={now} swatches={BONE_COLORS} onChange={setNow} onCommit={onPick} />
    </div>
  );
}

/** Under a joint row: how many joints to split it into, even or each shorter. */
function SplitRow({
  depth,
  count,
  shrink,
  onChange,
  onSplit,
  onCancel,
}: {
  depth: number;
  count: number;
  shrink: boolean;
  onChange: (count: number, shrink: boolean) => void;
  onSplit: () => void;
  onCancel: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useClickAway(box, onCancel);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && cancel.current();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  return (
    <div
      ref={box}
      className="my-1 grid gap-2 rounded-[var(--radius-card)] border border-line-2 bg-surface p-2 shadow-float"
      style={{ marginLeft: 6 + depth * 12 }}
    >
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted">Split into</span>
        <NumberField
          label=""
          value={count}
          min={2}
          max={8}
          onCommit={(n) => onChange(n, shrink)}
          className="w-16"
        />
      </div>
      <Segmented
        size="sm"
        label="Lengths"
        value={shrink ? "shrink" : "even"}
        onChange={(v) => onChange(count, v === "shrink")}
        options={[
          { value: "even", label: "Even" },
          { value: "shrink", label: "Shorter each" },
        ]}
      />
      <div className="flex justify-end gap-1">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" variant="primary" onClick={onSplit}>
          Split
        </Button>
      </div>
    </div>
  );
}

/** The name box over a list row; Enter or clicking away keeps the name, Esc drops it. */
export function RenameField({
  label = "Layer name",
  value,
  onChange,
  onDone,
  onCancel,
}: {
  label?: string;
  value: string;
  onChange: (text: string) => void;
  onDone: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  /** Enter or Esc already ended it (the blur as the box goes doesn't count). */
  const ended = useRef(false);
  const end = (fn: () => void) => {
    if (ended.current) return;
    ended.current = true;
    fn();
  };
  // Focused after a menu that opened it hands focus back to its button.
  useEffect(() => {
    const t = setTimeout(() => {
      ref.current?.focus();
      ref.current?.select();
    }, 0);
    return () => clearTimeout(t);
  }, []);
  return (
    <Input
      ref={ref}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={() => end(onDone)}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Enter") end(onDone);
        else if (e.key === "Escape") end(onCancel);
        else return;
        e.preventDefault();
        e.stopPropagation();
      }}
      className="h-7 min-w-0 flex-1"
    />
  );
}

/**
 * Pictures that are in the character but not on the canvas yet, like Spine's Images: drop image
 * files here, then drag one onto a joint (or onto the canvas) to place it.
 */
export function PicturesTray({
  pictures,
  selected,
  url,
  onSelect,
  onFiles,
}: {
  pictures: ScenePiece[];
  selected: string[];
  url: (rel: string) => string;
  onSelect: (names: string[]) => void;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const images = (list: FileList | null) =>
    [...(list ?? [])].filter((f) => f.type.startsWith("image/"));
  return (
    <section
      aria-label="Pictures"
      className={cn("shrink-0 border-t border-line px-2 pt-2 pb-2", over && "bg-selected")}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(false);
        const files = images(e.dataTransfer.files);
        if (files.length) onFiles(files);
      }}
    >
      <p className="flex items-center gap-2 px-1 pb-1.5 text-2xs tracking-wide text-faint uppercase">
        Pictures
        {pictures.length ? (
          <span className="ml-auto tracking-normal normal-case">{pictures.length} not placed</span>
        ) : null}
      </p>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={cn(
          "flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-card)] border border-dashed text-xs transition-colors duration-[var(--dur-fast)]",
          over
            ? "border-accent text-accent"
            : "border-line-2 text-faint hover:border-faint hover:text-muted",
        )}
      >
        <ImageIcon className="size-3.5" />
        Drop pictures here
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = images(e.currentTarget.files);
          e.currentTarget.value = "";
          if (files.length) onFiles(files);
        }}
      />
      {pictures.length ? (
        <div className="mt-2 grid max-h-40 grid-cols-3 gap-1.5 overflow-y-auto">
          {pictures.map((p) => (
            <button
              key={p.name}
              type="button"
              draggable
              title={`${partName(p.name)}: drag onto a joint or the canvas`}
              onDragStart={(e) => e.dataTransfer.setData(PIECE, p.name)}
              onClick={() => onSelect([p.name])}
              className="grid min-w-0 gap-1 text-center"
            >
              <span
                className={cn(
                  "checker grid h-14 place-items-center overflow-hidden rounded-[var(--radius-card)] border",
                  selected.includes(p.name) ? "border-accent/60" : "border-line",
                )}
              >
                {p.image ? (
                  <img
                    src={url(p.image)}
                    alt=""
                    draggable={false}
                    className="max-h-12 max-w-full object-contain"
                  />
                ) : null}
              </span>
              <span className="truncate text-2xs text-muted">{partName(p.name)}</span>
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}

/**
 * Makes a piece move with a joint; a picture not on the canvas yet is placed on that joint (`at`,
 * where it bends).
 */
export function attachTo(scene: Scene, name: string, joint: string, at?: [number, number]): Scene {
  const placed = scene.pieces.some((p) => p.name === name && isPlaced(p));
  return updatePiece(scene, name, { joint, ...(at && !placed ? { x: at[0], y: at[1] } : {}) });
}

/**
 * Saves dropped image files as pictures of the character and returns them as new pieces (placed at
 * `at` when dropped on the canvas). `taken`: the scene's piece names.
 */
export async function uploadPictures(
  project: string,
  id: string,
  files: File[],
  taken: string[],
  at?: [number, number],
): Promise<ScenePiece[]> {
  const names = [...taken];
  const added: ScenePiece[] = [];
  for (const f of files) {
    try {
      const name = pieceName(f.name.replace(/\.[^.]+$/, ""), names);
      const image = await rpc("anim.piece.image", {
        project,
        id,
        piece: name,
        data: await blobBase64(await asPng(f)),
      });
      names.push(name);
      added.push(at ? { name, image, x: at[0], y: at[1] } : { name, image });
    } catch (e) {
      toast.error(`${f.name} wasn't added: ${(e as Error).message}`);
    }
  }
  return added;
}

/**
 * A picture of another character, saved into this one as `piece`'s picture; returns its path
 * there.
 */
export async function copyPicture(
  project: string,
  from: string,
  image: string,
  id: string,
  piece: string,
): Promise<string> {
  const res = await fetch(fileUrl(project, `.daichi/characters/${from}/${image}`));
  if (!res.ok) throw new Error(`${image} can't be read`);
  return rpc("anim.piece.image", {
    project,
    id,
    piece,
    data: await blobBase64(await res.blob()),
  });
}

/** A dropped image file as PNG (the format piece pictures are kept in). */
async function asPng(file: File): Promise<Blob> {
  if (file.type === "image/png") return file;
  const bitmap = await createImageBitmap(file);
  const c = document.createElement("canvas");
  c.width = bitmap.width;
  c.height = bitmap.height;
  c.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
  if (!blob) throw new Error(`${file.name} couldn't be read`);
  return blob;
}
