import type { Inherit, Rig } from "@daichi/runtime/rig";
import { AxisField, NumberField, PropLabel, Segmented, Select } from "@/kit";
import { fromWorld, worldValues } from "../moves/jointSpace";
import type { KeyedChannel } from "../moves/keying";
import { useJointView } from "./jointView";

type Values = Record<KeyedChannel, number>;

/**
 * A joint's numbers, the same in Build and Animate: Turn, Move, Size and Slant, with **Measured
 * from** Parent or World for Turn and Move. Boxes take sums (`+10`, `*2`); drag a label to scrub
 * (Shift faster, Alt finer). In Build they set the rest pose; in a move they key this frame.
 * Rows go inside a `PropGrid`.
 */
export function JointNumbers({
  character,
  rig,
  joint,
  values,
  own,
  onEdit,
}: {
  character: string;
  /** The rig as shown (for World). */
  rig: Rig | null;
  joint: string;
  /** Its local values now. */
  values: Values;
  /** The labels to mark as set here (keyed at this frame, or changed in the rest pose). */
  own?: (ch: KeyedChannel) => boolean;
  /** `live` while a label is scrubbed (the commit at its end is the undo step). */
  onEdit: (want: Partial<Values>, live?: boolean) => void;
}) {
  const view = useJointView(character);
  const i = rig?.data.joints.findIndex((j) => j.name === joint) ?? -1;
  const world = view.edits.measure === "world" && rig && i >= 0;
  const shown = world ? { ...values, ...worldValues(rig, i) } : values;
  const round = (ch: KeyedChannel) =>
    ch.startsWith("scale") ? Math.round(shown[ch] * 100) / 100 : Math.round(shown[ch] * 10) / 10;
  /** A Turn or Move number typed in World becomes the joint's own local value. */
  const set = (want: Partial<Values>, live = false) => {
    if (world && (want.rotate !== undefined || want.x !== undefined || want.y !== undefined))
      onEdit(fromWorld(rig, i, values, want), live);
    else onEdit(want, live);
  };
  const pair = (a: KeyedChannel, b: KeyedChannel, step: number, suffix?: string) => (
    <div className="grid grid-cols-2 gap-1">
      {([a, b] as const).map((ch, k) => (
        <AxisField
          key={ch}
          axis={k ? "y" : "x"}
          value={round(ch)}
          step={step}
          {...(suffix ? { suffix } : {})}
          onCommit={(v) => set({ [ch]: v })}
          onLive={(v) => set({ [ch]: v }, true)}
        />
      ))}
    </div>
  );
  const mark = (...chs: KeyedChannel[]) => Boolean(own && chs.some(own));
  return (
    <>
      <PropLabel title="What Turn and Move are measured from: the joint it hangs from, or the stage">
        Measured
      </PropLabel>
      <Segmented
        size="sm"
        label="Measured from"
        value={view.edits.measure}
        onChange={(measure) => view.setEdits({ measure })}
        options={[
          { value: "parent", label: "Parent", hint: "From the joint it hangs from" },
          { value: "world", label: "World", hint: "On the stage, from the feet (y up)" },
        ]}
      />
      <PropLabel own={mark("rotate")} title="How far it is turned, in degrees">
        Turn
      </PropLabel>
      <NumberField
        label=""
        value={round("rotate")}
        step={1}
        suffix="°"
        onCommit={(v) => set({ rotate: v })}
        onLive={(v) => set({ rotate: v }, true)}
      />
      <PropLabel own={mark("x", "y")} title="Where it is, in pixels">
        Move
      </PropLabel>
      {pair("x", "y", 1)}
      <PropLabel own={mark("scaleX", "scaleY")} title="How big it is: 1 is as drawn">
        Size
      </PropLabel>
      {pair("scaleX", "scaleY", 0.05)}
      <PropLabel own={mark("shearX", "shearY")} title="How far it leans, in degrees">
        Slant
      </PropLabel>
      {pair("shearX", "shearY", 1, "°")}
    </>
  );
}

/** What a joint takes from the joint it hangs from (`inherit` in `body.json`), in plain words. */
const INHERITS: { value: Inherit; label: string; hint: string }[] = [
  { value: "normal", label: "Everything", hint: "Turns, sizes and flips with it" },
  { value: "noScale", label: "All but size", hint: "A tail that doesn't shrink with the body" },
  { value: "noScaleOrReflection", label: "All but size and flip", hint: "Keeps its size and side" },
  { value: "noRotationOrReflection", label: "All but turn", hint: "A head that stays level" },
  { value: "onlyTranslation", label: "Only its place", hint: "Moves with it, nothing else" },
];

/** The joint's "Follows parent" choice; rows go inside a `PropGrid`. */
export function InheritField({
  value,
  onChange,
}: {
  value: Inherit | undefined;
  onChange: (inherit: Inherit | undefined) => void;
}) {
  return (
    <>
      <PropLabel
        own={Boolean(value && value !== "normal")}
        title="What it takes from the joint it hangs from"
      >
        Follows
      </PropLabel>
      <Select
        size="sm"
        label="Follows parent's"
        value={value ?? "normal"}
        onChange={(v) => onChange(v === "normal" ? undefined : v)}
        options={INHERITS}
      />
    </>
  );
}
