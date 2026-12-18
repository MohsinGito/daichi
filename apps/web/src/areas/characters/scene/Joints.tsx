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
import { dragRef, spotRef } from "@/data/attach";
import {
  AxisField,
  Button,
  IconButton,
  InspectorSection,
  NumberField,
  PanelHead,
  PropGrid,
  PropLabel,
  Select,
  Switch,
} from "@/kit";
import { Pause, Play } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { clearStance, setupValues, withStance } from "../animate/stance";
import { partName, title } from "../animate/words";
import { type JointEdit, JointGizmo } from "../moves/JointGizmo";
import { useWornOutfit } from "../outfits/worn";
import { characterPath } from "../rig/assets";
import { boneShape } from "../rig/gizmo";
import { RigStage } from "../rig/RigStage";
import { useBody } from "../rig/useBody";

/**
 * The Pose tab's joint tools (doc 19): Joints slides where each part bends, right on the drawing
 * (`joints[].at`, `tip`); Turn and Shift set how the character stands before any move (`stance`),
 * on the character standing. Every move starts from this pose.
 */
export type RigTool = "joints" | "turn" | "shift";

/** What Turn and Shift do, shown under the character standing. */
const ABOUT: { tool: RigTool; about: string }[] = [
  {
    tool: "turn",
    about: "Turn: drag around a joint to turn it in the pose every move starts from.",
  },
  { tool: "shift", about: "Shift: drag a joint to move it in the pose every move starts from." },
];

const r = Math.round;

/** The strip over the stage: the canvases and the stage's settings. */
export function PoseStrip({ children }: { children: ReactNode }) {
  return (
    <div className="relative z-30 flex h-10 min-w-0 shrink-0 items-center border-b border-line px-1.5">
      {children}
    </div>
  );
}

/** How near (screen pixels) a press must be to a dot to hold it. */
const GRAB = 12;

/**
 * Joints on the drawing: every joint's dot and bone over the layers, in canvas pixels (the
 * board's own), drawn the same size at any zoom. Drag a dot to set where that part bends; the
 * picked joint's tip, when it ends in no other joint, drags too.
 */
export function JointsOverlay({
  body,
  zoom,
  picked,
  world,
  onPick,
  onMove,
  onTip,
}: {
  body: BodyFile;
  zoom: number;
  picked: string | null;
  /** The canvas point under the pointer. */
  world: (e: { clientX: number; clientY: number }) => Pt;
  onPick: (name: string | null) => void;
  onMove: (name: string, at: Pt, local: boolean) => void;
  onTip: (name: string, tip: Pt, local: boolean) => void;
}) {
  const drag = useRef<{ name: string; tip: boolean; last: Pt | null } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  // The body as drawn (no stance): its joints sit on the art.
  const bones = useMemo(() => {
    let built: BuiltBody;
    try {
      const { stance: _s, ...plain } = body;
      built = buildBody(plain);
    } catch {
      return [];
    }
    const rig = new Rig(built.rig);
    rig.update(0, "off");
    return body.joints.flatMap((j) => {
      const i = built.joint(j.name);
      return i < 0
        ? []
        : [{ name: j.name, at: built.toCanvas(rig.origin(i)), tip: built.toCanvas(rig.tip(i)) }];
    });
  }, [body]);
  const pickedJoint = body.joints.find((j) => j.name === picked);
  const tipDrags =
    pickedJoint && (pickedJoint.tip || !body.joints.some((c) => c.parent === pickedJoint.name));
  const pickedBone = bones.find((b) => b.name === picked);
  const z = zoom || 1;
  const screen = (p: Pt): Pt => [p[0] * z, p[1] * z];

  const nearest = (p: Pt) => {
    let best: string | null = null;
    let dist = GRAB / z;
    for (const b of bones) {
      const d = Math.hypot(b.at[0] - p[0], b.at[1] - p[1]);
      if (d < dist) {
        dist = d;
        best = b.name;
      }
    }
    return best;
  };
  const rounded = (e: React.PointerEvent): Pt => {
    const p = world(e);
    return [r(p[0]), r(p[1])];
  };

  return (
    <svg
      className={cn(
        "absolute inset-0 size-full overflow-visible",
        hover ? "cursor-grab" : "cursor-default",
      )}
      role="img"
      aria-label="Drag a joint to where it should bend"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const p = world(e);
        const tip =
          tipDrags &&
          pickedBone &&
          Math.hypot(pickedBone.tip[0] - p[0], pickedBone.tip[1] - p[1]) < GRAB / z;
        const name = tip ? picked : nearest(p);
        // Off every dot the press goes on to the canvas (pan, and nothing picked).
        if (!name) return;
        e.stopPropagation();
        e.preventDefault();
        onPick(name);
        drag.current = { name, tip: Boolean(tip), last: null };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) {
          setHover(nearest(world(e)));
          return;
        }
        d.last = rounded(e);
        (d.tip ? onTip : onMove)(d.name, d.last, true);
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (d?.last) (d.tip ? onTip : onMove)(d.name, d.last, false);
      }}
      onPointerLeave={() => setHover(null)}
    >
      <g className="pointer-events-none" transform={`scale(${1 / z})`}>
        {bones.map((b) => {
          const a = screen(b.at);
          const t = screen(b.tip);
          const on = b.name === picked;
          return (
            <g key={b.name}>
              {Math.hypot(t[0] - a[0], t[1] - a[1]) > 3 ? (
                <path
                  d={boneShape(a, t)}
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
                r={on || b.name === hover ? 7 : 5.5}
                className={on ? "fill-bone-picked stroke-fg" : "fill-bg stroke-bone"}
                strokeWidth={2}
              />
            </g>
          );
        })}
        {tipDrags && pickedBone ? (
          <rect
            x={screen(pickedBone.tip)[0] - 5}
            y={screen(pickedBone.tip)[1] - 5}
            width={10}
            height={10}
            rx={2}
            className="fill-bone-picked stroke-fg"
            strokeWidth={1.5}
          />
        ) : null}
        {pickedBone ? (
          <text
            x={screen(pickedBone.at)[0] + 12}
            y={screen(pickedBone.at)[1] - 12}
            className="fill-fg text-xs"
            style={{ paintOrder: "stroke", stroke: "var(--bg)", strokeWidth: 3 }}
          >
            {partName(pickedBone.name)}
          </text>
        ) : null}
      </g>
    </svg>
  );
}

/**
 * The character standing in its default pose, in place of the drawing while Turn or Shift is on:
 * drag a joint to turn or shift it (the art follows), and play a move to check the pose in it.
 * It stands where it is drawn on the canvas.
 */
export function Standing({
  id,
  tool,
  size,
  picked,
  onPick,
  keepKids,
  onKeepKids,
  palette,
  outfitSwitch,
  layersUnsaved,
}: {
  id: string;
  tool: "turn" | "shift";
  /** The canvas, in pixels. */
  size: Pt;
  picked: string | null;
  onPick: (name: string | null) => void;
  keepKids: boolean;
  onKeepKids: (on: boolean) => void;
  palette: ReactNode;
  outfitSwitch: ReactNode;
  /** The layers have unsaved changes: the character standing shows them once saved. */
  layersUnsaved: boolean;
}) {
  const kit = useBody(id);
  const { body, built, poser } = kit;
  const [outfit] = useWornOutfit(id);
  const rig = useMemo(() => (built ? new Rig(built.rig) : null), [built]);
  useEffect(() => {
    rig?.wear(outfit ? [outfit] : []);
  }, [rig, outfit]);

  // Play a move here to check the pose in it.
  const playable = (kit.anim?.moves ?? []).filter((m) => !m.error && m.data);
  const [check, setCheck] = useState<string | null>(null);
  const checkName = check && playable.some((m) => m.name === check) ? check : playable[0]?.name;
  const [playing, setPlaying] = useState(false);
  const time = useRef(0);
  const data = playable.find((m) => m.name === checkName)?.data as unknown as MoveFile | undefined;
  const baked = useMemo<BakedMove | null>(() => {
    if (!playing || !poser || !data) return null;
    try {
      return bakeMove(poser, data);
    } catch {
      return null;
    }
  }, [playing, poser, data]);

  const onStance = (edits: JointEdit[], local: boolean) => {
    if (body && built) kit.commit(withStance(body, built, edits, keepKids), { local });
  };
  const about = ABOUT.find((t) => t.tool === tool)?.about ?? "";
  // The canvas in rig space (y up), so the character stands where it is drawn.
  const corner = built?.toRig([0, size[1]]) ?? [0, 0];

  return (
    <>
      <PoseStrip>
        <span className="truncate px-2 text-xs text-muted">
          {layersUnsaved
            ? "Layer changes show on the character standing once saved."
            : "Every move starts from this pose, so changes here show in all of them."}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-2 pl-2">
          <span className="flex items-center gap-2 text-xs whitespace-nowrap text-fg">
            <Switch checked={keepKids} onChange={onKeepKids} label="Children stay put" />
            <button type="button" className="text-xs" onClick={() => onKeepKids(!keepKids)}>
              Children stay put
            </button>
          </span>
          {playable.length ? (
            <>
              <span className="mx-1 h-4 w-px bg-line" />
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
                }}
              />
            </>
          ) : null}
          <span className="mx-1 h-4 w-px bg-line" />
          {outfitSwitch}
        </div>
      </PoseStrip>
      <section className="relative min-h-0 min-w-0 flex-1 bg-bg-2">
        <RigStage
          rig={rig}
          resolve={kit.resolve}
          pageSource={kit.pageSource}
          live={playing}
          fitKey={id}
          bounds={{ x: corner[0], y: corner[1], width: size[0], height: size[1] }}
          tick={(dt) => {
            if (!rig) return;
            rig.pose();
            if (playing && baked) {
              time.current = (time.current + dt) % Math.max(1e-6, baked.clip.length);
              rig.dangleWeight = baked.dangleWeight;
              applyClip(rig, baked.clip, time.current);
              rig.update(dt, "step");
            } else rig.update(0, "hold");
          }}
          overlay={(api) =>
            playing || !rig || !built ? null : (
              <JointGizmo
                api={api}
                rig={rig}
                resolve={kit.resolve}
                tool={tool === "turn" ? "rotate" : "move"}
                axes="parent"
                selected={picked ? [picked] : []}
                valuesOf={(n) => setupValues(built, n)}
                onPick={(names) => onPick(names[0] ?? null)}
                onEdit={onStance}
              />
            )
          }
        />
        <div
          data-float
          className="absolute top-3 left-3 z-20 flex cursor-default flex-col items-center gap-0.5 rounded-[var(--radius-card)] border border-line-2 bg-surface p-1 shadow-float"
        >
          {palette}
        </div>
        {playing ? null : (
          <p className="pointer-events-none absolute bottom-3 left-3 max-w-[360px] rounded-[var(--radius-card)] border border-line bg-surface/85 px-3 py-2 text-xs leading-relaxed text-muted">
            {about}
            {keepKids ? " Children stay where they are." : ""}
          </p>
        )}
      </section>
    </>
  );
}

/**
 * The right panel while a joint tool is on (so the canvas doesn't shift on a pick): the picked
 * joint's parent, spot, tip and turn.
 */
export function JointInspector({
  id,
  name,
  body,
  keepKids,
  onBody,
  onJoint,
}: {
  /** The character id. */
  id: string;
  name: string | null;
  body: BodyFile;
  keepKids: boolean;
  /** A new body (its stance changed). */
  onBody: (next: BodyFile) => void;
  /** The joint's own fields changed (bendy pieces get fresh meshes). */
  onJoint: (change: Partial<BodyFile["joints"][number]>) => void;
}) {
  const built = useMemo(() => {
    try {
      return buildBody(body);
    } catch {
      return null;
    }
  }, [body]);
  if (!name)
    return (
      <aside className="flex w-64 shrink-0 flex-col border-l border-line">
        <PanelHead
          className="h-10"
          title={
            <span {...dragRef(spotRef(characterPath(id, "body.json"), "/joints"), "Joints")}>
              Joints
            </span>
          }
        />
        <p className="px-3 py-3 text-xs leading-relaxed text-muted">
          Pick a joint on the character to change where it bends or how it stands. Every move starts
          from this pose.
        </p>
      </aside>
    );
  const index = body.joints.findIndex((j) => j.name === name);
  const j = body.joints[index];
  const values = built ? setupValues(built, name) : null;
  const stance = body.stance?.[name];
  // A parent must come earlier in the list (the rig is built in order), so nothing loops.
  const parents = body.joints.slice(0, Math.max(0, index));
  const hasChild = body.joints.some((c) => c.parent === name);
  return (
    <aside className="flex w-64 shrink-0 flex-col border-l border-line">
      <PanelHead
        className="h-10"
        title={
          <span
            {...dragRef(
              spotRef(characterPath(id, "body.json"), `/joints/${index}`),
              partName(name),
            )}
          >
            {partName(name)}
          </span>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <InspectorSection
          title="Joint"
          actions={
            stance ? (
              <Button size="sm" variant="ghost" onClick={() => onBody(clearStance(body, name))}>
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
            {built && values ? (
              <>
                <PropLabel
                  own={Boolean(stance?.rotate)}
                  title="How far it is turned in the pose every move starts from"
                >
                  Turn
                </PropLabel>
                <NumberField
                  label=""
                  value={stance?.rotate ?? 0}
                  step={1}
                  suffix="°"
                  onCommit={(v) =>
                    onBody(
                      withStance(
                        body,
                        built,
                        [
                          {
                            joint: name,
                            want: { rotate: values.rotate + v - (stance?.rotate ?? 0) },
                          },
                        ],
                        keepKids,
                      ),
                    )
                  }
                />
              </>
            ) : null}
          </PropGrid>
        </InspectorSection>
      </div>
    </aside>
  );
}
