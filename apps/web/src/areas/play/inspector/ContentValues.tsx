import type { TreeNode } from "@daichi/kit/messages";
import type { Json, JsonObject, PatchOp, Rect } from "@daichi/runtime";
import {
  applyToActorOps,
  isOverridden,
  nodeValue,
  pointerSegment,
  resolveValue,
  revertOps,
  setOverrideOps,
  uiScale,
} from "@daichi/runtime";
import { type ReactNode, useState } from "react";
import { useAxes, useUnit } from "@/data/engine";
import { useContent, useKit, useProject, useProjectId } from "@/data/project";
import type { Device } from "@/generated/Device";
import { Button, IconButton, InspectorSection } from "@/kit";
import { ExternalLink, Play, RotateCcw, Upload } from "@/kit/icons";
import { nodeAt, patchContent, type Session, sendLink, useContentFile, useFileOf } from "../link";
import { axesOf, type Group, type Shown } from "./model";
import { RectPanel, SafeAreaRow } from "./RectPanel";
import { Choice, TextBox, Values } from "./Values";

const objectOf = (v: Json | undefined): JsonObject =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as JsonObject) : {};

/** The names in a list of tokens, slices or props. */
const namesIn = (v: Json | undefined) => Object.keys(objectOf(v)).filter((k) => !k.startsWith("$"));

/** Choices from `names`, and none of them. */
const choices = (names: readonly string[], none = "—") => [
  { value: "", label: none },
  ...names.map((v) => ({ value: v, label: v })),
];

/**
 * The values of a thing in a content file, from its file: written there also when the thing was
 * picked in the running game. An actor placed in a scene shows what it takes from the actor's own
 * file, and in bold what it says itself.
 */
export function ContentValues({
  session,
  node: thing,
  source,
  device,
  head,
  onOpenRef,
}: {
  session: Session;
  node: TreeNode;
  source: { file: string; pointer: string };
  device: Device | undefined;
  head: (title: string) => ReactNode;
  onOpenRef: (ref: string) => void;
}) {
  const { file, pointer } = source;
  const project = useProjectId();
  const design = useProject()?.config.design;
  const axes = useAxes();
  const { fine } = useUnit();
  const tokens = useKit() as JsonObject | undefined;
  const moments = (useContent() ?? []).filter((i) => i.kind === "moment").map((i) => i.id);
  const [moment, setMoment] = useState("");
  const json = useContentFile(file);
  const node = nodeAt(json, pointer);
  const fileOf = useFileOf();
  const actorId = typeof node?.actor === "string" ? node.actor : undefined;
  const actorFile = actorId ? fileOf("actor", actorId) : null;
  const actor = useContentFile(actorFile);

  if (!project || !design || !json) return null;
  if (!node) return <p className="p-2.5 text-xs text-faint">This isn't in its file any more.</p>;

  const patch = (ops: PatchOp[], label: string, group?: string) =>
    patchContent(project, file, ops, label, group, true).catch(() => undefined);
  const atPath = (path: string) =>
    path.split("/").reduce<Json | undefined>((v, k) => objectOf(v)[k], node);
  /** Writes a value; nothing, or no words, takes it out of the file. */
  const set = (path: string, value: Json | undefined, label: string) => {
    const full = `${pointer}/${path.split("/").map(pointerSegment).join("/")}`;
    if (value === undefined || value === "") {
      if (atPath(path) !== undefined) void patch([{ op: "remove", path: full }], label);
      return;
    }
    const [parent = "", ...rest] = path.split("/");
    const made: PatchOp[] =
      rest.length > 0 && node[parent] === undefined
        ? [{ op: "add", path: `${pointer}/${pointerSegment(parent)}`, value: {} }]
        : [];
    void patch([...made, { op: "add", path: full, value }], label, `${file}${full}`);
  };

  const type = typeof node.type === "string" ? node.type : actorId ? "actor" : "group";
  const isUi = file.endsWith(".screen.json") || node.rect !== undefined;
  const colors = namesIn(tokens?.color);
  const text = (key: string) => (typeof node[key] === "string" ? (node[key] as string) : "");
  const words = (key: string, label: string, more: Partial<Shown> = {}): Shown => ({
    key,
    label,
    value: text(key),
    write: (v) => set(key, v, label),
    ...more,
  });
  const choice = (key: string, label: string, names: readonly string[], none?: string): Shown =>
    words(key, label, { options: choices(names, none) });
  /** A colour of the game's, by name; one written out stays, and is what "none" says. */
  const colour = (key: string, label: string): Shown =>
    words(key, label, {
      value: colors.includes(text(key)) ? text(key) : "",
      options: choices(colors, text(key) || "—"),
    });

  // An actor placed here (doc 25 C2): a value is its own, or the actor's.
  const instance = actorId !== undefined && !isUi;
  const actorRoot = actor?.root === undefined ? undefined : objectOf(actor.root);
  const valueAt = (key: string): Json | undefined =>
    instance
      ? resolveValue(node, key, (id) => (id === actorId ? actorRoot : undefined))
      : objectOf(node.transform)[key];
  const setOwn = (key: string, path: string, value: Json | undefined, label: string) => {
    if (!instance) return set(path, value, label);
    if (value === undefined) void patch(revertOps(pointer, node, key), label);
    else void patch(setOverrideOps(pointer, node, key, value), label, `${file}${pointer}/${key}`);
  };
  const ownButtons = (key: string, revert: () => void, apply: () => void) => (
    <span key={`${key}-own`} className="flex shrink-0 items-center">
      <IconButton size="sm" icon={RotateCcw} label="Revert to the actor's value" onClick={revert} />
      <IconButton
        size="sm"
        icon={Upload}
        label="Apply to actor (changes every one of them)"
        onClick={apply}
      />
    </span>
  );
  const applyOwn = async (key: string) => {
    const value = nodeValue(node, key);
    if (!actorFile || !actorRoot || value === undefined) return;
    const group = `apply-${key}-${Date.now().toString(36)}`;
    const ops = applyToActorOps(actorRoot, key, value);
    await patchContent(project, actorFile, ops, `Apply ${key} to actor`, group, true);
    await patch(revertOps(pointer, node, key), `Apply ${key}`, group);
  };
  const own = (key: string): Partial<Shown> =>
    instance && isOverridden(node, key)
      ? {
          own: true,
          actions: ownButtons(
            key,
            () => void patch(revertOps(pointer, node, key), `Revert ${key}`),
            () => void applyOwn(key).catch(() => undefined),
          ),
        }
      : {};
  /** A row of the transform: one box for each axis. */
  const across = (
    key: "pos" | "rot" | "scale",
    row: string,
    count: number,
    more: Partial<Shown> = {},
  ): Shown[] => {
    const all = axesOf(valueAt(key), count, key);
    return all.map((value, i) => ({
      key: `${key}${i}`,
      ...(all.length > 1 ? { row, label: "XYZ"[i] ?? "" } : { label: row }),
      value,
      write: (v) => {
        const next = all.map((was, at) => (at === i ? (v as number) : was));
        setOwn(key, `transform/${key}`, all.length === 1 ? (next[0] as number) : next, row);
      },
      ...more,
      ...(i === all.length - 1 && own(key)),
    }));
  };

  const inScene = /^\/root\/children\/\d+$/.test(pointer) && file.endsWith(".scene.json");
  const layers = inScene && Array.isArray(json.layers) ? json.layers.map(String) : [];
  const groups: Group[] = [];
  if (!isUi)
    groups.push({
      title: "Place",
      fields: [
        ...across("pos", "Position", axes, { step: fine }),
        ...across("rot", "Rotation", axes === 3 ? 3 : 1, { unit: "°" }),
        ...across("scale", "Scale", axes, { step: 0.05 }),
        ...(layers.length > 0 ? [choice("layer", "Layer", layers)] : []),
      ],
    });
  if (type === "text")
    groups.push({
      title: "Text",
      fields: [
        words("text", "Text"),
        choice("style", "Style", namesIn(tokens?.text)),
        choice("fit", "Fit", ["shrink"], "none"),
        choice("overflow", "Overflow", ["wrap", "ellipsis"], "clip"),
      ],
    });
  if (type === "slice")
    groups.push({
      title: "Slice",
      fields: [choice("slice", "Slice", namesIn(tokens?.slices))],
    });
  if (type === "sprite") groups.push({ title: "Picture", fields: [words("image", "Image")] });
  if (type === "shape")
    groups.push({
      title: "Shape",
      fields: [
        choice("shape", "Shape", ["rect", "rounded", "circle"]),
        colour("fill", "Fill"),
        colour("stroke", "Stroke"),
      ],
    });
  if (type === "stack")
    groups.push({
      title: "Stack",
      fields: [
        {
          ...words("dir", "Direction"),
          value: text("dir") || "column",
          options: ["row", "column", "grid"].map((v) => ({ value: v, label: v })),
        },
        {
          key: "gap",
          label: "Gap",
          as: "number",
          min: 0,
          value: node.gap,
          write: (v) => set("gap", v, "Gap"),
        },
        choice("align", "Align", ["start", "center", "end", "stretch"]),
        choice("justify", "Justify", ["start", "center", "end", "between"]),
        {
          key: "wrap",
          label: "Wrap",
          as: "switch",
          value: node.wrap,
          write: (v) => set("wrap", v || undefined, "Wrap"),
        },
      ],
    });
  if (actorId) {
    const given = objectOf(node.props);
    const declared = objectOf(actor?.props);
    const tint = valueAt("tint");
    const alpha = valueAt("alpha");
    groups.push({
      title: "Actor",
      actions: (
        <Button
          size="sm"
          variant="ghost"
          icon={ExternalLink}
          onClick={() => onOpenRef(`actor:${actorId}`)}
        >
          Open {actorId}
        </Button>
      ),
      fields: [
        ...(instance
          ? ([
              {
                key: "tint",
                value: typeof tint === "string" && colors.includes(tint) ? tint : "",
                options: choices(colors, "none"),
                write: (v) => setOwn("tint", "tint", v || undefined, "Tint"),
                ...own("tint"),
              },
              {
                key: "alpha",
                min: 0,
                max: 1,
                step: 0.05,
                value: typeof alpha === "number" ? alpha : 1,
                write: (v) => setOwn("alpha", "alpha", v, "Alpha"),
                ...own("alpha"),
              },
            ] satisfies Shown[])
          : []),
        ...namesIn(declared).map((key): Shown => {
          const { type: kind, default: usual } = objectOf(declared[key]);
          const path = `props/${key}`;
          const value = given[key] ?? usual;
          const revert = (label: string) => set(path, undefined, label);
          const apply = async () => {
            if (!actorFile || value === undefined) return;
            const at = `/props/${pointerSegment(key)}/default`;
            const ops: PatchOp[] = [{ op: "add", path: at, value }];
            await patchContent(project, actorFile, ops, `Apply ${key} to actor`, undefined, true);
            revert(`Apply ${key}`);
          };
          return {
            key: path,
            label: key,
            as: kind === "number" ? "number" : "text",
            value,
            write: (v) => set(path, v, `Set ${key}`),
            ...(given[key] !== undefined && {
              own: true,
              actions: ownButtons(
                path,
                () => revert(`Revert ${key}`),
                () => void apply().catch(() => undefined),
              ),
            }),
          };
        }),
      ],
    });
  }
  const { visible } = node;
  groups.push({
    title: "Data",
    fields: [
      words("bind", "Bind", { about: "The value of the game's this shows." }),
      {
        key: "visible",
        label: "Visible",
        about: "When it shows: empty is always, false is never, or the name of a value.",
        value: visible === undefined || visible === true ? "" : String(visible),
        write: (v) =>
          set("visible", v === "false" ? false : v === "true" ? undefined : v, "Visible"),
      },
      ...(type === "stack" || node.repeat
        ? (["each", "actor"] as const).map(
            (key): Shown => ({
              key: `repeat/${key}`,
              label: key === "each" ? "Repeat for" : "Repeat",
              about:
                key === "each"
                  ? "A list in the game's data: there is one of it for each."
                  : "The actor there is one of for each.",
              value: String(objectOf(node.repeat)[key] ?? ""),
              write: (v) => set(`repeat/${key}`, v, "Repeat"),
            }),
          )
        : []),
    ],
  });

  const rect = objectOf(node.rect);
  // Outlines are in the picture's pixels, a screen file in those of its design.
  const scale = uiScale(design, device?.width ?? 390, device?.height ?? 844) || 1;
  const inDesign = (id: string | undefined): Rect | undefined => {
    const r = id === undefined ? undefined : session.rects[id];
    return r && { x: r.x / scale, y: r.y / scale, w: r.w / scale, h: r.h / scale };
  };

  return (
    <>
      <div className="border-b border-line p-2.5">
        <TextBox label="Name" value={text("name")} onCommit={(v) => set("name", v, "Rename")} />
      </div>
      {isUi ? (
        <RectPanel
          title={head("Place")}
          rect={rect}
          live={inDesign(thing.id)}
          parent={inDesign(thing.parent)}
          onChange={(next, label) =>
            void patch([{ op: "add", path: `${pointer}/rect`, value: next }], label)
          }
          extra={
            <SafeAreaRow
              on={rect.safe === true}
              onChange={(v) => set("rect/safe", v || undefined, "Safe area")}
            />
          }
        />
      ) : null}
      <Values groups={groups} head={head} />
      {moments.length > 0 && session.connected ? (
        <InspectorSection title={head("Moments")}>
          <div className="flex items-center gap-1">
            <Choice
              label="Moment"
              value={moment}
              onChange={setMoment}
              options={choices(moments, "Pick a moment")}
            />
            <IconButton
              size="sm"
              icon={Play}
              label="Play it here"
              disabled={!moment}
              onClick={() =>
                void sendLink(project, session.id, {
                  type: "moment",
                  id: moment,
                  at: { node: thing.id },
                })
              }
            />
          </div>
        </InspectorSection>
      ) : null}
    </>
  );
}
