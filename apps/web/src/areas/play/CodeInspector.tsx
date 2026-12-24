import type { PropDef } from "@daichi/engine-phaser/link/props";
import { typeDef } from "@daichi/engine-phaser/link/props";
import type { TreeNode } from "@daichi/kit/messages";
import type { Json } from "@daichi/runtime";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useHandConflicts } from "@/areas/shared/HandConflicts";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import { useRpc } from "@/data/queries";
import { useDock } from "@/dock/store";
import type { HandEdit } from "@/generated/HandEdit";
import type { SiteValue } from "@/generated/SiteValue";
import {
  Badge,
  Button,
  Dialog,
  Field,
  IconButton,
  Input,
  InspectorSection,
  Menu,
  NumberField,
  PropGrid,
  PropLabel,
  Switch,
  Tooltip,
} from "@/kit";
import { Activity, AlertTriangle, Box, Lock, MoreHorizontal, Sparkles } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import type { Session } from "./link";

/*
 * The inspector for objects made by plain game code (doc 25), laid out like the content inspector:
 * a header, then folding sections (Transform, the type's own fields, Display) with a
 * label column and compact fields. A field is editable when Daichi can write it in the code: a
 * literal, a constant, or a value the line doesn't set yet (its setter is added). The rest are
 * locked, and a warning box at the top says why and offers to have the agent make them editable.
 */

/** `Level.ts:2:14` from `src/scenes/Level.ts:2:14`. */
function shortSite(site: string): string {
  const parts = site.split(":");
  const file = parts.slice(0, -2).join(":");
  return `${file.split("/").pop() ?? file}:${parts.slice(-2).join(":")}`;
}

/** `fillColor` → `Fill Color`. */
function pretty(name: string): string {
  const s = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** A value as the inspector shows it: numbers rounded, colors as hex. */
function show(v: Json | undefined, type?: string): string {
  if (v === undefined || v === null) return "—";
  if (type === "color" && typeof v === "number") return hex(v);
  if (typeof v === "number") return String(Math.round(v * 1000) / 1000);
  return typeof v === "string" ? v : JSON.stringify(v);
}

/** Two values are the same to the eye (numbers within rounding). */
function same(a: Json | undefined, b: Json | undefined): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-6;
  return JSON.stringify(a) === JSON.stringify(b);
}

const hex = (v: Json | undefined) =>
  typeof v === "number" ? `0x${v.toString(16).padStart(6, "0")}` : "";

/** Whether Daichi can write a field, and why not when it can't. */
type Access =
  | { mode: "edit" }
  /** Not set on the line yet: an edit adds its setter. */
  | { mode: "add" }
  | { mode: "loading" }
  | { mode: "locked"; why: string; formula?: string };

function accessOf(v: SiteValue | undefined, loading: boolean): Access {
  if (v?.kind === "literal" || v?.kind === "constant") return { mode: "edit" };
  if (v?.kind === "computed")
    return { mode: "locked", why: `Worked out in the code from ${v.text}`, formula: v.text };
  if (v?.kind === "absent") return { mode: "add" };
  if (loading) return { mode: "loading" };
  return { mode: "locked", why: "Daichi couldn't find it in the code" };
}

/** The value the code writes, when it is a plain one (to compare with what the game shows). */
function codeValue(v: SiteValue | undefined): Json | undefined {
  return (v?.kind === "literal" || v?.kind === "constant") && v.value !== undefined
    ? (v.value as Json)
    : undefined;
}

/** The pair letter in a compound row: X and Y, W and H. */
function axisOf(p: PropDef): string {
  if (p.pair === "size") return p.name === "width" ? "W" : "H";
  return /x$/i.test(p.name) ? "X" : "Y";
}

const AXIS_TINT: Record<string, string> = { X: "text-axis-x", Y: "text-axis-y" };

/** A field box that can't be typed in: the value, a lock, and (for formulas) the ways out. */
function LockedValue({
  value,
  axis,
  why,
  actions,
}: {
  value: string;
  axis?: string | undefined;
  why: string;
  actions?: ((mode: MakeTarget["mode"]) => void) | undefined;
}) {
  const box = (
    <button
      type="button"
      aria-label={`${why}${actions ? ". Click for options" : ""}`}
      className={cn(
        "flex h-[var(--control-h)] w-full min-w-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-dashed border-line-2 bg-bg-2/40 px-2 text-left font-mono text-xs text-muted",
        actions ? "hover:border-line-2 hover:bg-surface-2" : "cursor-default",
      )}
    >
      {axis ? (
        <span className={cn("text-2xs font-semibold", AXIS_TINT[axis] ?? "text-faint")}>
          {axis}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 truncate">{value}</span>
      <Lock aria-hidden className="size-3 shrink-0 text-faint" />
    </button>
  );
  if (!actions) return <Tooltip content={why}>{box}</Tooltip>;
  return (
    <Menu
      align="start"
      trigger={box}
      items={[
        { label: "Make it a number", onSelect: () => actions("number") },
        { label: "Make it a config", onSelect: () => actions("config") },
      ]}
    />
  );
}

function TextField({
  value,
  onCommit,
  label,
}: {
  value: string;
  onCommit: (v: string) => void;
  label: string;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <Input
      aria-label={label}
      mono
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== value && onCommit(draft)}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") setDraft(value);
      }}
      className="h-[var(--control-h)] text-xs"
    />
  );
}

/** One field: an input when Daichi can write it, a locked box when it can't. */
function FieldCell({
  def,
  axis,
  value,
  access,
  flag,
  onCommit,
  onMake,
}: {
  def: PropDef;
  axis?: string | undefined;
  value: Json | undefined;
  access: Access;
  /** A warning shown beside the field (the game changes it while playing). */
  flag?: string | undefined;
  onCommit: (v: Json) => void;
  onMake?: ((mode: MakeTarget["mode"]) => void) | undefined;
}) {
  const writable = access.mode === "edit" || access.mode === "add";
  let input: ReactNode;
  if (!writable) {
    input = (
      <LockedValue
        value={show(value, def.type)}
        axis={axis}
        why={access.mode === "locked" ? access.why : "Reading the code…"}
        actions={access.mode === "locked" && access.formula ? onMake : undefined}
      />
    );
  } else if (def.type === "number") {
    input = (
      <NumberField
        label={axis ?? def.name}
        {...(axis ? { labelClassName: AXIS_TINT[axis] ?? "" } : { labelClassName: "sr-only" })}
        step={def.step ?? 1}
        {...(def.min !== undefined ? { min: def.min } : {})}
        {...(def.max !== undefined ? { max: def.max } : {})}
        {...(def.name === "angle" ? { suffix: "°" } : {})}
        value={typeof value === "number" ? Math.round(value * 1000) / 1000 : 0}
        onCommit={onCommit}
      />
    );
  } else if (def.type === "boolean") {
    input = <Switch label={def.name} checked={value === true} onChange={(v) => onCommit(v)} />;
  } else if (def.type === "color") {
    input = (
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <span
          aria-hidden
          className="size-[var(--control-h)] shrink-0 rounded-[var(--radius-control)] border border-line-2"
          style={{ backgroundColor: `#${hex(value).slice(2)}` }}
        />
        <TextField
          label={def.name}
          value={hex(value)}
          onCommit={(v) => {
            const n = Number.parseInt(v.replace(/^(0x|#)/i, ""), 16);
            if (Number.isFinite(n)) onCommit(n);
          }}
        />
      </div>
    );
  } else {
    input = (
      <TextField
        label={def.name}
        value={value === undefined ? "" : String(value)}
        onCommit={onCommit}
      />
    );
  }
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <div className="min-w-0 flex-1">{input}</div>
      {flag ? (
        <Tooltip content={flag}>
          <span className="grid shrink-0 place-items-center text-warn">
            <Activity aria-label={flag} className="size-3.5" />
          </span>
        </Tooltip>
      ) : null}
    </div>
  );
}

/** Whether two sites (`src/scenes/Level.ts:2:14`) are on the same line. */
function sameLine(a: string, b: string): boolean {
  const line = (site: string) => site.slice(0, site.lastIndexOf(":"));
  return line(a) === line(b);
}

/** The agent wrote over a value the user set here by hand (doc 25 Part D). */
function AgentChanged({ entry }: { entry: HandEdit }) {
  const project = useProjectId();
  const use = async (keep: "mine" | "agent") => {
    if (!project) return;
    try {
      await rpc("hand.resolve", { project, id: entry.id, keep });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <p className="col-start-2 flex min-w-0 items-center gap-1 text-2xs text-warn">
      <span className="truncate">Changed by the agent just now</span>
      <Button size="sm" variant="ghost" onClick={() => void use("mine")}>
        Use mine ({String(entry.value)})
      </Button>
      <Button size="sm" variant="ghost" onClick={() => void use("agent")}>
        Keep
      </Button>
    </p>
  );
}

/** A value to turn into a number or a config knob. */
interface MakeTarget {
  mode: "number" | "config";
  site: string;
  prop: string;
  /** The value the game shows now. */
  value: Json | undefined;
  /** The expression as written. */
  text: string;
  /** Suggested config id and knob path. */
  config: string;
  path: string;
}

/** `src/scenes/Level.ts:2:14` → `level`. */
function configIdOf(site: string): string {
  const file = site.split(":").slice(0, -2).join(":");
  const stem = (file.split("/").pop() ?? file).replace(/\.[^.]+$/, "");
  return (
    stem
      .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "game"
  );
}

/**
 * "Make it a number" writes the value the game shows in place of a computed expression; "Make it
 * a config" adds a knob (doc 18) and points the code at it. Both are 0 tokens and one undo.
 */
function MakeItDialog({
  project,
  target,
  onClose,
}: {
  project: string;
  target: MakeTarget | null;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [config, setConfig] = useState("");
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setConfig(target?.config ?? "");
    setPath(target?.path ?? "");
  }, [target]);
  if (!target) return null;
  const isConfig = target.mode === "config";
  const missing = target.value === undefined || target.value === null;
  const run = async () => {
    setBusy(true);
    try {
      const res = await rpc("code.rewrite", {
        project,
        site: target.site,
        prop: target.prop,
        value: target.value ?? null,
        ...(isConfig ? { config, path } : {}),
        draft: true,
      });
      toast.success(isConfig ? `${target.prop} now reads ${config}.${path}` : `Wrote ${res.wrote}`);
      void client.invalidateQueries({ queryKey: ["code.site"] });
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={isConfig ? `Make ${target.prop} a config` : `Make ${target.prop} a number`}
      description={
        isConfig
          ? "Adds a knob to the Configs tab and points the code at it. No agent, one undo."
          : "Writes the value the game shows now in place of the expression. No agent, one undo."
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={busy || missing || (isConfig && (!config || !path))}
            onClick={() => void run()}
          >
            {isConfig ? "Add the knob" : "Write it"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 text-xs">
        <p className="text-muted">
          Now: <code className="selectable font-mono text-fg">{target.text}</code>
          {missing ? null : (
            <>
              {" "}
              = <code className="font-mono text-fg">{JSON.stringify(target.value)}</code>
            </>
          )}
        </p>
        {missing ? (
          <p className="text-warn">The game hasn't reported this value; select the object again.</p>
        ) : null}
        {isConfig ? (
          <>
            <Field
              label="Config"
              hint={`${config || "…"}.tuning.json in the game, read with content.config("${config || "…"}")`}
            >
              <Input mono value={config} onChange={(e) => setConfig(e.target.value)} />
            </Field>
            <Field label="Knob" hint="Dotted path inside its values">
              <Input mono value={path} onChange={(e) => setPath(e.target.value)} />
            </Field>
          </>
        ) : null}
      </div>
    </Dialog>
  );
}

const TRANSFORM = new Set(["x", "y", "angle", "scaleX", "scaleY", "originX", "originY"]);
const DISPLAY = new Set(["alpha", "depth", "visible", "tint", "flipX", "flipY"]);

/** Compound properties (position, scale, origin, size) share a row. */
function rowsOf(props: PropDef[]): PropDef[][] {
  const rows: PropDef[][] = [];
  for (const p of props) {
    const last = rows[rows.length - 1];
    if (p.pair && last?.[0]?.pair === p.pair) last.push(p);
    else rows.push([p]);
  }
  return rows;
}

/** One thing the warning box lists. */
interface Locked {
  prop: string;
  why: string;
}

/** After an edit, how long until Daichi compares it with what the game shows. */
const COMPARE_MS = 1200;

/** The thing as the game shows it: its values, and how many its line of code made. */
interface Reported {
  type: string;
  name: string;
  site: string | undefined;
  n: number;
  count: number;
  values: Record<string, Json>;
}

function reportedOf(session: Session | undefined, node: TreeNode): Reported | undefined {
  if (!session || session.props?.id !== node.id) return undefined;
  const code = "code" in node.source ? node.source.code : "";
  const made = session.tree.filter(
    (n) => n.type !== "site" && "code" in n.source && n.source.code === code,
  );
  return {
    type: node.type,
    // Without the line and the number the list adds.
    name: node.name.replace(/^[^·]+:\d+ · /, "").replace(/ #\d+$/, ""),
    site: code.startsWith("untraced") ? undefined : code,
    n: made.findIndex((n) => n.id === node.id) + 1,
    count: made.length,
    values: Object.fromEntries(session.props.fields.map((f) => [f.key, f.value])),
  };
}

/**
 * The inspector for an object made by plain game code (doc 25). The property table says which
 * fields its type has and where each lives in code; Daichi edits the literals (and constants, and
 * adds missing setters) by hand, 0 tokens. Computed values are locked.
 */
export function CodeInspector({
  project,
  session,
  node,
}: {
  project: string;
  session: Session | undefined;
  node: TreeNode;
}) {
  const client = useQueryClient();
  const setDraft = useDock((s) => s.setDraft);
  const toggleDock = useApp((s) => s.toggleDock);
  const reported = reportedOf(session, node);
  const def = reported ? typeDef(reported.type) : undefined;
  const site = useRpc("code.site", reported?.site && def ? { project, site: reported.site } : null);
  const conflicts = useHandConflicts((e) => e.kind === "code");
  const [making, setMaking] = useState<MakeTarget | null>(null);
  /** Values just written, not compared yet (so the code/game gap while they land isn't flagged). */
  const [recent, setRecent] = useState<Record<string, Json>>({});
  /** Values the user wrote that the game showed something else for afterwards. */
  const [putBack, setPutBack] = useState<Record<string, Json>>({});
  const live = useRef(reported?.values);
  live.current = reported?.values;

  const ask = (text: string) => {
    setDraft(text);
    toggleDock(true);
  };
  const askAbout = (info: Reported) =>
    ask(`Change ${node.name} (${node.type}${info.site ? `, made in ${info.site}` : ""}): `);

  const header = (extra?: ReactNode) => (
    <div className="grid gap-1.5 border-b border-line px-2.5 py-2.5">
      <div className="flex items-center gap-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-[var(--radius-control)] border border-line-2 bg-surface-2 text-muted">
          <Box aria-hidden className="size-3.5" />
        </span>
        <div className="grid min-w-0 flex-1">
          <span className="truncate text-sm font-semibold text-fg">
            {reported?.name ?? node.name}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-2xs text-faint">
            <span className="shrink-0">{reported?.type ?? node.type}</span>
            {reported?.site ? (
              <>
                <span aria-hidden>·</span>
                <code className="selectable truncate font-mono" title={reported.site}>
                  {shortSite(reported.site)}
                </code>
              </>
            ) : null}
          </span>
        </div>
        {extra}
      </div>
    </div>
  );

  if (!reported) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)]">
        {header()}
        <p className="p-2.5 text-xs text-muted">
          Made by code. Its properties show once the game reports it; select it again if they don't.
        </p>
      </div>
    );
  }
  const askButton = (
    <Button size="sm" variant="iris" icon={Sparkles} onClick={() => askAbout(reported)}>
      Ask the agent
    </Button>
  );
  if (!def || !reported.site) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)]">
        {header()}
        <div className="grid justify-items-start gap-2 p-2.5 text-xs text-muted">
          <p>
            {!def
              ? `Daichi can't edit a ${reported.type} by hand yet.`
              : "Daichi couldn't tell which line of code made it, so it can't edit it by hand."}
          </p>
          {askButton}
        </div>
      </div>
    );
  }
  const madeHere = reported.site;
  const values = site.data?.info?.props ?? {};
  const owner = (site.data?.info?.site.var ?? reported.name)
    .replace(/^this\./, "")
    .replace(/[^A-Za-z0-9_$]+/g, "-");
  const make = (p: PropDef, mode: MakeTarget["mode"]) =>
    setMaking({
      mode,
      site: madeHere,
      prop: p.name,
      value: reported.values[p.name],
      text: values[p.name]?.text ?? "",
      config: configIdOf(madeHere),
      path: `${owner}.${p.name}`,
    });
  const configurable = def.props.filter((p) => {
    const k = values[p.name]?.kind;
    return (k === "literal" || k === "computed") && !values[p.name]?.shared;
  });
  const changed = (prop: string) =>
    conflicts.find((e) => e.prop === prop && e.site && sameLine(e.site, madeHere));
  const accessFor = (p: PropDef) => accessOf(values[p.name], site.isPending);
  /** Why the game shows something other than what Daichi (or the code) set, when it does. */
  const flagFor = (p: PropDef): string | undefined => {
    const now = reported.values[p.name];
    const wrote = putBack[p.name];
    if (wrote !== undefined && !same(now, wrote))
      return `You set ${show(wrote, p.type)} (saved in the code), but the game changed it back to ${show(now, p.type)} while running.`;
    if (p.name in recent) return undefined;
    const code = codeValue(values[p.name]);
    if (code !== undefined && now !== undefined && !same(code, now))
      return `The code sets ${show(code, p.type)}, but the game changed it to ${show(now, p.type)} after making it. An edit here may be changed again while the game runs.`;
    return undefined;
  };

  const write = async (p: PropDef, after: Json) => {
    let refused = false;
    try {
      const res = await rpc("code.edit", {
        project,
        site: madeHere,
        changes: [{ prop: p.name, before: reported.values[p.name] ?? null, after }],
        label: `Set ${p.name}`,
        draft: true,
      });
      refused = res.refused.length > 0;
      for (const r of res.refused) toast.error(r.reason);
    } catch (e) {
      refused = true;
      toast.error(e instanceof Error ? e.message : String(e));
    }
    void client.invalidateQueries({ queryKey: ["code.site"] });
    if (refused) return;
    // If the game shows something else a moment later, it wrote over the edit while running, and
    // the field says so instead of silently snapping back.
    setRecent((r) => ({ ...r, [p.name]: after }));
    setPutBack(({ [p.name]: _, ...rest }) => rest);
    window.setTimeout(() => {
      const now = live.current?.[p.name];
      setRecent(({ [p.name]: _, ...rest }) => rest);
      if (now !== undefined && !same(now, after)) setPutBack((s) => ({ ...s, [p.name]: after }));
    }, COMPARE_MS);
  };

  // What the warning box lists: locked fields, and fields the game changes while it runs.
  const locked: Locked[] = [];
  const moving: Locked[] = [];
  for (const p of def.props) {
    const a = accessFor(p);
    if (a.mode === "locked") locked.push({ prop: p.name, why: a.why });
    const flag = flagFor(p);
    if (flag) moving.push({ prop: p.name, why: flag });
  }
  const makeEditable = () => {
    const lines = [
      ...locked.map((l) => `- ${l.prop}: ${l.why.toLowerCase()}`),
      ...moving.map((l) => `- ${l.prop}: ${l.why}`),
    ];
    ask(
      `Make ${reported.name} (${reported.type}, made in ${madeHere}) editable by hand in Daichi's inspector. ` +
        `These values can't be changed there right now:\n${lines.join("\n")}\n` +
        "Change how the code sets them so each one is a plain value or a config Daichi can edit, " +
        "keeping how the game looks and plays the same.",
    );
  };

  const sections: { title: string; props: PropDef[] }[] = [
    { title: "Transform", props: def.props.filter((p) => TRANSFORM.has(p.name)) },
    {
      title: reported.type,
      props: def.props.filter((p) => !TRANSFORM.has(p.name) && !DISPLAY.has(p.name)),
    },
    { title: "Display", props: def.props.filter((p) => DISPLAY.has(p.name)) },
  ].filter((s) => s.props.length > 0);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)]">
      {header(
        <>
          <IconButton
            size="sm"
            icon={Sparkles}
            label="Ask the agent to change it"
            onClick={() => askAbout(reported)}
          />
          <Menu
            trigger={<IconButton size="sm" icon={MoreHorizontal} label="More" />}
            items={[
              {
                label: "Ask the agent…",
                icon: Sparkles,
                onSelect: () => askAbout(reported),
              },
              ...(configurable.length ? (["separator"] as const) : []),
              ...configurable.map((p) => ({
                label: `Make ${pretty(p.name)} a config`,
                onSelect: () => make(p, "config"),
              })),
            ]}
          />
        </>,
      )}

      {reported.count > 1 ? (
        <p className="flex items-center gap-1.5 border-b border-line px-2.5 py-1.5 text-2xs text-muted">
          <Badge tone="neutral">
            #{reported.n} of {reported.count}
          </Badge>
          One line of code makes {reported.count} of these, so a change here changes all of them.
        </p>
      ) : null}
      {site.data?.error ? (
        <p className="border-b border-line px-2.5 py-1.5 text-2xs text-warn">{site.data.error}</p>
      ) : null}

      {locked.length || moving.length ? (
        <div className="border-b border-line p-2.5">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2 rounded-[var(--radius-card)] border border-warn/40 bg-warn/5 p-2.5">
            <div className="flex items-start gap-2">
              <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-warn" />
              <div className="grid min-w-0 gap-1">
                <p className="text-xs font-semibold text-fg">
                  {locked.length + moving.length === 1
                    ? "1 value can't be changed here"
                    : `${locked.length + moving.length} values can't be changed here`}
                </p>
                {locked.length ? (
                  <p className="text-2xs text-muted">
                    The game's code works these out itself, so Daichi can't write a new value for
                    them by hand.
                  </p>
                ) : null}
                <ul className="grid gap-0.5 text-2xs">
                  {locked.map((l) => (
                    <li key={l.prop} className="flex min-w-0 items-center gap-1.5">
                      <Lock aria-hidden className="size-3 shrink-0 text-faint" />
                      <span className="shrink-0 font-medium text-fg">{pretty(l.prop)}</span>
                      <span className="truncate text-muted" title={l.why}>
                        {l.why}
                      </span>
                    </li>
                  ))}
                  {moving.map((l) => (
                    <li key={l.prop} className="flex min-w-0 items-start gap-1.5">
                      <Activity aria-hidden className="mt-px size-3 shrink-0 text-warn" />
                      <span className="shrink-0 font-medium text-fg">{pretty(l.prop)}</span>
                      <span className="text-muted">{l.why}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-5.5">
              <Button size="sm" variant="iris" icon={Sparkles} onClick={makeEditable}>
                Make editable with the agent
              </Button>
              <span className="text-2xs text-faint">You review it before it's sent.</span>
            </div>
          </div>
        </div>
      ) : null}

      {sections.map((s) => (
        <InspectorSection key={s.title} title={s.title}>
          <PropGrid>
            {rowsOf(s.props).map((row) => {
              const label = row.length > 1 ? (row[0]?.pair ?? "") : (row[0]?.name ?? "");
              return (
                <div key={label} className="contents">
                  <PropLabel title={row.map((p) => p.doc).join(" ")}>{pretty(label)}</PropLabel>
                  <div className="flex min-w-0 items-center gap-1">
                    {row.map((p) => (
                      <FieldCell
                        key={p.name}
                        def={p}
                        axis={row.length > 1 ? axisOf(p) : undefined}
                        value={reported.values[p.name]}
                        access={accessFor(p)}
                        flag={flagFor(p)}
                        onCommit={(after) => void write(p, after)}
                        onMake={(mode) => make(p, mode)}
                      />
                    ))}
                  </div>
                  {row.map((p) => {
                    const entry = changed(p.name);
                    return entry ? <AgentChanged key={`${p.name}-agent`} entry={entry} /> : null;
                  })}
                </div>
              );
            })}
          </PropGrid>
        </InspectorSection>
      ))}

      <MakeItDialog project={project} target={making} onClose={() => setMaking(null)} />
    </div>
  );
}
