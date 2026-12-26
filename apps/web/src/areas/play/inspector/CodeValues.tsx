import type { Field } from "@daichi/kit";
import type { TreeNode } from "@daichi/kit/messages";
import type { Json } from "@daichi/runtime";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useHandConflicts } from "@/areas/shared/HandConflicts";
import { rpc } from "@/data/core";
import { useCodeReadsConfigs } from "@/data/engine";
import { useProjectId } from "@/data/project";
import type { HandEdit } from "@/generated/HandEdit";
import { Badge, Button, Menu, type MenuItem } from "@/kit";
import { FileCog, Lock, Sparkles } from "@/kit/icons";
import { type Session, sendLink } from "../link";
import { configIdOf, MakeItDialog, type MakeTarget, plainly } from "./MakeItDialog";
import { groupsOf, inText, inWords, type Shown, same } from "./model";
import { editableAsk, inCode, nameOf, valueIn, whyNot } from "./site";
import { useAsk, useSite } from "./useSite";
import { Values } from "./Values";

/** After an edit, how long until Daichi compares it with what the game shows. */
const COMPARE_MS = 1200;

/** Whether two places (`src/scenes/Level.ts:2:14`) are on the same line. */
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
    <p className="col-start-2 flex min-w-0 flex-wrap items-center gap-1 text-2xs text-warn">
      <span>Changed by the agent just now</span>
      <Button size="sm" variant="ghost" onClick={() => void use("mine")}>
        Use mine ({String(entry.value)})
      </Button>
      <Button size="sm" variant="ghost" onClick={() => void use("agent")}>
        Keep
      </Button>
    </p>
  );
}

/** Values the user typed that the game doesn't show: it sets them itself while it runs. */
function useOverruled(fields: readonly Field[]) {
  /** Just written, too early to compare. */
  const [recent, setRecent] = useState<Record<string, Json>>({});
  const [overruled, setOverruled] = useState<Record<string, Json>>({});
  const now = useRef(fields);
  now.current = fields;
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const running = timers.current;
    return () => {
      for (const t of running) window.clearTimeout(t);
    };
  }, []);
  const wrote = (key: string, value: Json) => {
    setRecent((r) => ({ ...r, [key]: value }));
    setOverruled(({ [key]: _, ...rest }) => rest);
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      const shows = now.current.find((f) => f.key === key)?.value;
      setRecent(({ [key]: _, ...rest }) => rest);
      if (shows !== undefined && !same(shows, value)) setOverruled((o) => ({ ...o, [key]: value }));
    }, COMPARE_MS);
    timers.current.add(timer);
  };
  return { recent, overruled, wrote };
}

/** "Position X": the row's name, and which one in the row. */
const called = (f: Pick<Field, "key" | "label" | "row">) =>
  f.row ? `${f.row} ${f.label ?? ""}`.trim() : (f.label ?? inWords(f.key));

/**
 * The values of a thing the game's code made (doc 25), as the running game has them. Daichi writes
 * one into the line that made the thing, where it stands there as a plain value or can be added;
 * the others are text.
 */
export function CodeValues({
  session,
  node,
  head,
}: {
  session: Session;
  node: TreeNode;
  head: (title: string) => ReactNode;
}) {
  const project = useProjectId();
  const ask = useAsk();
  const site = useSite(node, session.props);
  const conflicts = useHandConflicts((e) => e.kind === "code");
  const [making, setMaking] = useState<MakeTarget | null>(null);
  const configs = useCodeReadsConfigs();
  const fields = session.props?.id === node.id ? session.props.fields : [];
  const { recent, overruled, wrote } = useOverruled(fields);
  const { line, place } = site;
  if (!project || fields.length === 0) return null;

  const write = async (f: Field, after: Json) => {
    const changes = [{ prop: f.key, before: f.value, after }];
    if (place) {
      // The page knows how its engine writes it.
      const edit = { site: place, id: node.id, changes, group: crypto.randomUUID() };
      void sendLink(project, session.id, { type: "code-edit", ...edit, label: `Set ${f.key}` });
      return wrote(f.key, after);
    }
    if (!line) return;
    try {
      const { refused } = await rpc("code.edit", {
        project,
        site: line,
        id: node.id,
        changes,
        label: `Set ${f.key}`,
        draft: true,
      });
      for (const r of refused) toast.error(r.reason);
      if (refused.length === 0) wrote(f.key, after);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };
  /** Turning a value in the code into a plain number, or into a config. */
  const ways = (f: Pick<Shown, "key" | "value" | "label" | "row">): MenuItem[] => {
    const v = valueIn(site, f.key);
    if (!line || !v || v.shared || (v.kind !== "computed" && v.kind !== "literal")) return [];
    const make = (mode: MakeTarget["mode"]) => () =>
      setMaking({
        mode,
        site: line,
        prop: f.key,
        label: called(f),
        value: f.value ?? null,
        text: v.text,
        config: configIdOf(line),
        path: `${(site.owner ?? nameOf(node)).replace(/^this\./, "").replace(/[^A-Za-z0-9_$]+/g, "-")}.${f.key}`,
      });
    return [
      ...(v.kind === "computed"
        ? [{ label: `Make it ${plainly(f.value)}`, onSelect: make("plain") }]
        : []),
      ...(configs ? [{ label: "Make it a config", onSelect: make("config") }] : []),
    ];
  };
  /** The game shows something else than what the user, or the code, set. */
  const flag = (f: Field): string | undefined => {
    const mine = overruled[f.key];
    if (mine !== undefined && !same(mine, f.value))
      return `You set ${inText(mine, f)} and the code has it, but the game changes it back to ${inText(f.value, f)} while it runs.`;
    const code = inCode(site, f.key);
    if (f.key in recent || code === undefined || same(code, f.value)) return undefined;
    return `The code sets ${inText(code, f)}, and the game changed it to ${inText(f.value, f)} since.`;
  };

  /** A lock marks the ones that can't be written beside those that can. */
  const some = !!site.values && fields.some((f) => !whyNot(site, f.key));
  const shown = fields.map(({ options, ...f }): Shown => {
    const why = whyNot(site, f.key);
    const changed = conflicts.find(
      (e) => e.prop === f.key && e.site && line && sameLine(e.site, line),
    );
    return {
      ...f,
      ...(options && { options: options.map((value) => ({ value, label: value })) }),
      ...(why === undefined
        ? { write: (after: Json) => void write(f, after), flag: flag(f) }
        : some && { why, ways: ways(f) }),
      ...(changed && { below: <AgentChanged key={`${f.key}-agent`} entry={changed} /> }),
    };
  });
  const reasons = Object.fromEntries(
    shown.flatMap((f) => {
      const why = whyNot(site, f.key) ?? f.flag;
      return why ? [[f.key, why]] : [];
    }),
  );
  const groups = groupsOf(shown, node.type || "Values");
  // What a lock is, once: under the first values that have one.
  const locks = line ? groups.find((g) => g.fields.some((f) => f.why)) : undefined;
  if (locks)
    locks.below = (
      <div className="grid justify-items-start pt-1.5">
        <p className="flex items-center gap-1.5 text-2xs text-faint">
          <Lock aria-hidden className="size-3 shrink-0" />
          Worked out by the game's code
        </p>
        <Button
          size="sm"
          variant="ghost"
          className="-ml-2"
          onClick={() => ask(editableAsk(node, line, reasons))}
        >
          Ask the agent to unlock {shown.filter((f) => f.why).length === 1 ? "it" : "them"}
        </Button>
      </div>
    );
  const at = line ?? place;
  const made = session.tree.filter(
    (n) => n.type !== "site" && at && "code" in n.source && n.source.code === at,
  );
  const configurable = shown.filter((f) => f.write && ways(f).length > 0);

  return (
    <>
      {made.length > 1 ? (
        <p className="flex items-center gap-1.5 border-b border-line px-2.5 py-1.5 text-2xs text-muted">
          <Badge tone="neutral">
            #{made.findIndex((n) => n.id === node.id) + 1} of {made.length}
          </Badge>
          {place
            ? `${made.length} of these come from the same place in ${place.split("#")[0]}`
            : `One line of code makes ${made.length} of these`}
          , so a change here changes all of them.
        </p>
      ) : null}
      {!site.values || place || some ? null : (
        <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-1.5 border-b border-line p-2.5">
          <p className="text-xs text-muted">
            {line
              ? "The game's code works all of this out, so its values are only shown here."
              : "Daichi doesn't know which line of the code made this, so its values are only shown here."}
          </p>
          <Button
            size="sm"
            variant="ghost"
            icon={Sparkles}
            onClick={() =>
              ask(
                line ? editableAsk(node, line, reasons) : `Change ${nameOf(node)} (${node.type}): `,
              )
            }
          >
            {line ? "Ask the agent to unlock them" : "Ask the agent to change it"}
          </Button>
        </div>
      )}
      <Values groups={groups} head={head} />
      {configurable.length > 0 ? (
        <div className="border-b border-line p-1.5">
          <Menu
            align="start"
            trigger={
              <Button size="sm" variant="ghost" icon={FileCog}>
                Make one a config…
              </Button>
            }
            items={configurable.flatMap((f) =>
              ways(f).map((w) => ({
                ...w,
                id: f.key,
                label: called(f),
              })),
            )}
          />
        </div>
      ) : null}
      {making ? (
        <MakeItDialog
          key={`${making.mode}-${making.prop}`}
          project={project}
          target={making}
          onClose={() => setMaking(null)}
        />
      ) : null}
    </>
  );
}
