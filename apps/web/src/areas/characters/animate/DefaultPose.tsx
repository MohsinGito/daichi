import {
  applyClip,
  type BakedMove,
  type BodyFile,
  type BuiltBody,
  bakeMove,
  buildBody,
  type MoveFile,
  type Pt,
  Rig,
} from "@mosim/runtime/rig";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { MoveEntry } from "@/generated/MoveEntry";
import {
  AxisField,
  Button,
  FloatBar,
  FloatDivider,
  IconButton,
  InspectorSection,
  NumberField,
  PanelHead,
  PropGrid,
  PropLabel,
  Resizable,
  Select,
  Switch,
} from "@/kit";
import { Crosshair, Move, Pause, Play, RotateCw } from "@/kit/icons";
import { useUndoKeys } from "@/lib/history";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { type JointEdit, JointGizmo } from "../moves/JointGizmo";
import { useWornOutfit } from "../outfits/worn";
import { boneShape } from "../rig/gizmo";
import { RigStage, type StageApi } from "../rig/RigStage";
import type { BodyKit } from "../rig/useBody";
import { clearStance, setupValues, withStance } from "./stance";
import { partName, title } from "./words";

type Tool = "rotate" | "move" | "pivot";

const TOOLS: { value: Tool; label: string; icon: typeof Move; about: string }[] = [
  {
    value: "rotate",
    label: "Turn",
    icon: RotateCw,
    about: "Turn: drag around a joint to turn it. Its art turns with it.",
  },
  {
    value: "move",
    label: "Shift",
    icon: Move,
    about: "Shift: drag a joint to move it. Its art moves with it.",
  },
  {
    value: "pivot",
    label: "Move joint",
    icon: Crosshair,
    about:
      "Move joint: drag a dot to where that part should bend. The art stays still. The character shows as drawn here.",
  },
];

const r = Math.round;

/**
 * Animate's Default pose (doc 19): where each joint sits on the drawing and how the character
 * stands before any move (`joints` and `stance` in body.json). Every move starts from it. Turn and
 * Shift change the stance (the art follows; children can stay put); Move joint slides a joint's
 * spot on the drawing while the art stays still.
 */
export function DefaultPose({
  kit,
  moves,
  side,
}: {
  kit: BodyKit;
  moves: MoveEntry[];
  side: (props: { joint: string | null; onJoint: (name: string | null) => void }) => ReactNode;
}) {
  const { id, body, built, poser } = kit;
  const select = useApp((s) => s.select);
  const [tool, setTool] = useState<Tool>("rotate");
  const [keepKids, setKeepKids] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const joint = picked[0] ?? null;
  const [outfit] = useWornOutfit(id);
  useUndoKeys({ undo: kit.undo, redo: kit.redo, canUndo: kit.canUndo, canRedo: kit.canRedo });

  // Move joint shows the character as drawn, so joints line up with the art.
  const drawn = useMemo<BuiltBody | null>(() => {
    if (tool !== "pivot" || !body) return null;
    try {
      const { stance: _s, ...plain } = body;
      return buildBody(plain);
    } catch {
      return null;
    }
  }, [tool, body]);
  const shown = drawn ?? built;
  const rig = useMemo(() => (shown ? new Rig(shown.rig) : null), [shown]);
  useEffect(() => {
    rig?.wear(outfit ? [outfit] : []);
  }, [rig, outfit]);

  // Play a move here to check the pose in it.
  const playable = moves.filter((m) => !m.error && m.data);
  const [check, setCheck] = useState<string | null>(null);
  const checkName = check && playable.some((m) => m.name === check) ? check : playable[0]?.name;
  const [playing, setPlaying] = useState(false);
  const time = useRef(0);
  const baked = useMemo<BakedMove | null>(() => {
    const data = playable.find((m) => m.name === checkName)?.data as unknown as MoveFile | null;
    if (!playing || !poser || !data) return null;
    try {
      return bakeMove(poser, data);
    } catch {
      return null;
    }
  }, [playing, poser, checkName, playable]);

  useEffect(() => {
    select({
      ref: `character:${id}`,
      label: id,
      detail: joint ? `default pose · ${joint}` : "default pose",
      section: "animation",
      context:
        "the default pose every move starts from: where each joint sits on the drawing (`joints[].at`, `tip`) and its default turn and shift (`stance`) in body.json",
    });
  }, [id, joint, select]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target as HTMLElement | null)?.closest("input, textarea"))
        setPicked([]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!body || !built || !shown) return null;

  const onStance = (edits: JointEdit[], local: boolean) =>
    kit.commit(withStance(body, built, edits, keepKids), { local });
  /** Joint spots changed: bendy pieces get fresh meshes once the drag ends. */
  const onJoints = (next: BodyFile, local: boolean) =>
    local ? kit.commit(next, { local: true }) : kit.commitRemeshed(next);
  const setJoint = (name: string, change: Partial<BodyFile["joints"][number]>, local = false) =>
    onJoints(
      { ...body, joints: body.joints.map((j) => (j.name === name ? { ...j, ...change } : j)) },
      local,
    );

  const about = TOOLS.find((t) => t.value === tool)?.about ?? "";
  const kids = tool === "pivot" ? "" : keepKids ? " Children stay where they are." : "";

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      {side({ joint, onJoint: (n) => setPicked(n ? [n] : []) })}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1">
          <section className="relative min-h-[200px] min-w-0 flex-1 bg-bg-2">
            <RigStage
              rig={rig}
              resolve={kit.resolve}
              pageSource={kit.pageSource}
              live={playing}
              fitKey={id}
              bounds={{
                x: -built.height * 0.7,
                y: -built.height * 0.1,
                width: built.height * 1.4,
                height: built.height * 1.25,
              }}
              tick={(dt) => {
                if (!rig) return;
                rig.pose();
                if (playing && baked) {
                  const length = Math.max(1e-6, baked.clip.length);
                  time.current = (time.current + dt) % length;
                  rig.dangleWeight = baked.dangleWeight;
                  applyClip(rig, baked.clip, time.current);
                  rig.update(dt, "step");
                } else rig.update(0, "hold");
              }}
              overlay={(api) =>
                playing || !rig ? null : tool === "pivot" ? (
                  <PivotTool
                    api={api}
                    rig={rig}
                    built={shown}
                    body={body}
                    picked={joint}
                    onPick={(n) => setPicked(n ? [n] : [])}
                    onMove={(name, at, local) => setJoint(name, { at }, local)}
                    onTip={(name, tip, local) => setJoint(name, { tip }, local)}
                  />
                ) : (
                  <JointGizmo
                    api={api}
                    rig={rig}
                    resolve={kit.resolve}
                    tool={tool}
                    axes="parent"
                    selected={picked}
                    valuesOf={(n) => setupValues(built, n)}
                    onPick={setPicked}
                    onEdit={onStance}
                  />
                )
              }
            />
            <FloatBar className="top-3 left-1/2 -translate-x-1/2">
              {TOOLS.map((t) => (
                <Button
                  key={t.value}
                  size="sm"
                  variant="ghost"
                  icon={t.icon}
                  aria-pressed={tool === t.value}
                  title={t.about}
                  onClick={() => {
                    setTool(t.value);
                    setPlaying(false);
                  }}
                  className={cn(tool === t.value ? "bg-selected-2 text-fg" : "text-muted")}
                >
                  {t.label}
                </Button>
              ))}
              {tool !== "pivot" ? (
                <>
                  <FloatDivider />
                  <span className="flex items-center gap-2 px-2 text-xs whitespace-nowrap text-fg">
                    <Switch checked={keepKids} onChange={setKeepKids} label="Children stay put" />
                    <button
                      type="button"
                      className="text-xs"
                      onClick={() => setKeepKids(!keepKids)}
                    >
                      Children stay put
                    </button>
                  </span>
                </>
              ) : null}
            </FloatBar>
            {playing ? null : (
              <p className="pointer-events-none absolute bottom-3 left-3 max-w-[360px] rounded-[var(--radius-card)] border border-line bg-surface/85 px-3 py-2 text-xs leading-relaxed text-muted">
                {about}
                {kids}
              </p>
            )}
          </section>

          <Resizable
            as="aside"
            id="animate.right"
            edge="left"
            size={280}
            min={220}
            max={560}
            className="flex flex-col border-l border-line bg-bg"
          >
            <PanelHead title={joint ? partName(joint) : "Default pose"} />
            <div className="min-h-0 flex-1 overflow-auto">
              {joint ? (
                <JointPanel
                  name={joint}
                  body={body}
                  built={built}
                  onStance={(want) => onStance([{ joint, want }], false)}
                  onClear={() => kit.commit(clearStance(body, joint))}
                  onJoint={(change) => setJoint(joint, change)}
                />
              ) : (
                <p className="px-3 py-3 text-xs leading-relaxed text-muted">
                  Pick a joint on the character or in the list to change where it sits. Every move
                  starts from this pose.
                </p>
              )}
            </div>
          </Resizable>
        </div>

        <div className="flex h-12 shrink-0 items-center gap-3 border-t border-line bg-bg px-3">
          <span className="truncate text-xs text-muted">
            Every move starts from this pose, so changes here show in all of them.
          </span>
          {playable.length ? (
            <span className="ml-auto flex shrink-0 items-center gap-2">
              <span className="text-xs text-muted">Check in a move</span>
              <Select
                size="sm"
                label="Move to check"
                value={checkName ?? ""}
                onChange={(v) => {
                  setCheck(v);
                  time.current = 0;
                }}
                options={playable.map((m) => ({ value: m.name, label: title(m.name) }))}
              />
              <IconButton
                size="sm"
                icon={playing ? Pause : Play}
                label={playing ? "Stop" : "Play the move"}
                active={playing}
                className="text-accent hover:text-accent"
                onClick={() => {
                  time.current = 0;
                  setPlaying(!playing);
                  if (tool === "pivot") setTool("rotate");
                }}
              />
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** The picked joint's place in the default pose: what it moves with, its spot, tip, turn and shift. */
function JointPanel({
  name,
  body,
  built,
  onStance,
  onClear,
  onJoint,
}: {
  name: string;
  body: BodyFile;
  built: BuiltBody;
  onStance: (want: JointEdit["want"]) => void;
  onClear: () => void;
  onJoint: (change: Partial<BodyFile["joints"][number]>) => void;
}) {
  const index = body.joints.findIndex((j) => j.name === name);
  const j = body.joints[index];
  const values = setupValues(built, name);
  const stance = body.stance?.[name];
  // A parent must come earlier in the list (the rig is built in order), so nothing loops.
  const parents = body.joints.slice(0, Math.max(0, index));
  const hasChild = body.joints.some((c) => c.parent === name);
  return (
    <InspectorSection
      title="Joint"
      actions={
        stance ? (
          <Button size="sm" variant="ghost" onClick={onClear}>
            Reset turn
          </Button>
        ) : null
      }
    >
      <p className="mb-2 truncate font-mono text-2xs text-faint">{name}</p>
      <PropGrid>
        {j && parents.length ? (
          <>
            <PropLabel>Moves with</PropLabel>
            <Select
              size="sm"
              label="Moves with"
              value={j.parent ?? ""}
              onChange={(p) => onJoint({ parent: p })}
              options={parents.map((p) => ({ value: p.name, label: partName(p.name) }))}
            />
          </>
        ) : null}
        {j ? (
          <>
            <PropLabel title="Where it bends, in pixels on the drawing">Spot</PropLabel>
            <div className="grid grid-cols-2 gap-1">
              <AxisField
                axis="x"
                value={r(j.at[0])}
                onCommit={(x) => onJoint({ at: [x, j.at[1]] })}
              />
              <AxisField
                axis="y"
                value={r(j.at[1])}
                onCommit={(y) => onJoint({ at: [j.at[0], y] })}
              />
            </div>
          </>
        ) : null}
        {j && (j.tip || !hasChild) ? (
          <>
            <PropLabel title="Where the bone ends, in pixels on the drawing">Tip</PropLabel>
            <div className="grid grid-cols-2 gap-1">
              <AxisField
                axis="x"
                value={r(j.tip?.[0] ?? j.at[0])}
                onCommit={(x) => onJoint({ tip: [x, j.tip?.[1] ?? j.at[1]] })}
              />
              <AxisField
                axis="y"
                value={r(j.tip?.[1] ?? j.at[1])}
                onCommit={(y) => onJoint({ tip: [j.tip?.[0] ?? j.at[0], y] })}
              />
            </div>
          </>
        ) : null}
        {values ? (
          <>
            <PropLabel
              own={Boolean(stance?.rotate)}
              title="How far it is turned in the default pose"
            >
              Turn
            </PropLabel>
            <NumberField
              label=""
              value={stance?.rotate ?? 0}
              step={1}
              suffix="°"
              onCommit={(v) => onStance({ rotate: values.rotate + v - (stance?.rotate ?? 0) })}
            />
          </>
        ) : null}
      </PropGrid>
    </InspectorSection>
  );
}

/** How near (CSS px) a press must be to a dot to hold it. */
const GRAB = 12;

/**
 * Move joint: every joint's dot over the art as drawn; drag one to set where that part bends
 * (the art stays still). The picked joint's tip, when it ends in no other joint, drags too.
 */
function PivotTool({
  api,
  rig,
  built,
  body,
  picked,
  onPick,
  onMove,
  onTip,
}: {
  api: StageApi;
  rig: Rig;
  built: BuiltBody;
  body: BodyFile;
  picked: string | null;
  onPick: (name: string | null) => void;
  onMove: (name: string, at: Pt, local: boolean) => void;
  onTip: (name: string, tip: Pt, local: boolean) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ name: string; tip: boolean; last: Pt | null } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const own = body.joints.map((j) => ({ j, i: built.joint(j.name) })).filter((x) => x.i >= 0);
  const pickedJoint = body.joints.find((j) => j.name === picked);
  const tipDrags =
    pickedJoint && (pickedJoint.tip || !body.joints.some((c) => c.parent === pickedJoint.name));
  const pi = picked ? built.joint(picked) : -1;

  const local = (e: React.PointerEvent): Pt => {
    const b = svg.current?.getBoundingClientRect();
    return [e.clientX - (b?.left ?? 0), e.clientY - (b?.top ?? 0)];
  };
  const toCanvas = (p: Pt): Pt => {
    const c = built.toCanvas(api.toRig(p[0], p[1]));
    return [r(c[0]), r(c[1])];
  };
  const nearest = (p: Pt) => {
    let best: string | null = null;
    let dist = GRAB;
    for (const { j, i } of own) {
      const s = api.toScreen(rig.origin(i));
      const d = Math.hypot(s[0] - p[0], s[1] - p[1]);
      if (d < dist) {
        dist = d;
        best = j.name;
      }
    }
    return best;
  };

  return (
    <svg
      ref={svg}
      className={cn("absolute inset-0 h-full w-full", hover ? "cursor-grab" : "cursor-default")}
      role="img"
      aria-label="Drag a joint to where it should bend"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const p = local(e);
        if (tipDrags && pi >= 0) {
          const t = api.toScreen(rig.tip(pi));
          if (picked && Math.hypot(t[0] - p[0], t[1] - p[1]) < GRAB) {
            drag.current = { name: picked, tip: true, last: null };
            (e.target as Element).setPointerCapture(e.pointerId);
            return;
          }
        }
        const name = nearest(p);
        onPick(name);
        if (!name) return;
        drag.current = { name, tip: false, last: null };
        (e.target as Element).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const p = local(e);
        const d = drag.current;
        if (!d) {
          setHover(nearest(p));
          return;
        }
        const at = toCanvas(p);
        d.last = at;
        (d.tip ? onTip : onMove)(d.name, at, true);
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (d?.last) (d.tip ? onTip : onMove)(d.name, d.last, false);
      }}
      onPointerLeave={() => setHover(null)}
    >
      <g className="pointer-events-none">
        {own.map(({ j, i }) => {
          const a = api.toScreen(rig.origin(i));
          const b = api.toScreen(rig.tip(i));
          const on = j.name === picked;
          return (
            <g key={j.name}>
              {Math.hypot(b[0] - a[0], b[1] - a[1]) > 3 ? (
                <path
                  d={boneShape(a, b)}
                  className={
                    on ? "fill-bone-picked/40 stroke-bone-picked" : "fill-bone/20 stroke-bone/70"
                  }
                  strokeWidth={1}
                  strokeLinejoin="round"
                />
              ) : null}
              <circle
                cx={a[0]}
                cy={a[1]}
                r={on ? 7 : j.name === hover ? 7 : 5.5}
                className={on ? "fill-bone-picked stroke-fg" : "fill-bg stroke-bone"}
                strokeWidth={2}
              />
            </g>
          );
        })}
        {tipDrags && pi >= 0 ? (
          <rect
            x={api.toScreen(rig.tip(pi))[0] - 5}
            y={api.toScreen(rig.tip(pi))[1] - 5}
            width={10}
            height={10}
            rx={2}
            className="fill-bone-picked stroke-fg"
            strokeWidth={1.5}
          />
        ) : null}
        {picked ? (
          <text
            x={api.toScreen(rig.origin(pi))[0] + 12}
            y={api.toScreen(rig.origin(pi))[1] - 12}
            className="fill-fg text-xs"
            style={{ paintOrder: "stroke", stroke: "var(--bg)", strokeWidth: 3 }}
          >
            {partName(picked)}
          </text>
        ) : null}
      </g>
    </svg>
  );
}
