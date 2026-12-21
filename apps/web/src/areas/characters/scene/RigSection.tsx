import { type BodyFile, DANGLE_PRESETS, type DanglePreset } from "@daichi/runtime/rig";
import type { ReactNode } from "react";
import { dragRef, spotRef } from "@/data/attach";
import {
  Button,
  IconButton,
  InspectorSection,
  Menu,
  PropGrid,
  PropLabel,
  Select,
  SliderField,
  Switch,
} from "@/kit";
import { Plus, XIcon } from "@/kit/icons";
import { partName } from "../animate/words";
import { characterPath } from "../rig/assets";
import {
  above,
  addDangle,
  addFollow,
  addHandle,
  DANGLE_SETTINGS,
  type Dangle,
  FOLLOW_AMOUNTS,
  type Follow,
  followAmount,
  type Handle,
  type RigChange,
  type RigField,
  removeRig,
  rigOn,
  updateRig,
  withFollowAmount,
} from "./rigParts";

const PRESETS: { value: DanglePreset; label: string }[] = [
  { value: "hair", label: "Hair" },
  { value: "cloth", label: "Cloth" },
  { value: "tail", label: "Tail" },
  { value: "ribbon", label: "Ribbon" },
  { value: "heavy", label: "Heavy" },
  { value: "stiff", label: "Stiff" },
];

const r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * The picked joint's rig parts in Build's right panel: handles (a hand or foot reaching for a spot,
 * bending the joints above it), follows (a joint copying another) and dangles (a joint and the ones
 * below it swinging on their own), each with its few settings, and Add. Moves pose handles with
 * the Pose tool and key follows in Animate.
 */
export function RigSection({
  id,
  body,
  joint,
  onBody,
}: {
  /** The character id. */
  id: string;
  body: BodyFile;
  joint: string;
  /** A new body (one undo step). */
  onBody: (next: BodyFile) => void;
}) {
  const on = rigOn(body, joint);
  const count = on.handles.length + on.follows.length + on.dangles.length;
  const set = <F extends RigField>(
    field: F,
    name: string,
    change: RigChange<NonNullable<BodyFile[F]>[number]>,
  ) => onBody(updateRig(body, field, name, change));
  const remove = (field: RigField, name: string) => onBody(removeRig(body, field, name));
  const where = (field: RigField, name: string) => {
    const i = ((body[field] ?? []) as { name: string }[]).findIndex((x) => x.name === name);
    return dragRef(spotRef(characterPath(id, "body.json"), `/${field}/${i}`), name);
  };
  const joints = body.joints.map((j) => j.name);
  return (
    <InspectorSection
      title="Rig"
      actions={
        <Menu
          trigger={<IconButton size="sm" icon={Plus} label="Add to this joint" />}
          items={[
            {
              label: "Handle: reach for a spot",
              onSelect: () => onBody(addHandle(body, joint).body),
            },
            {
              label: "Follow: copy another joint",
              onSelect: () => onBody(addFollow(body, joint).body),
            },
            {
              label: "Dangle: swing on its own",
              onSelect: () => onBody(addDangle(body, joint).body),
            },
          ]}
        />
      }
    >
      {count === 0 ? (
        <p className="px-2.5 pb-2.5 text-2xs text-faint">
          Nothing on this joint. Add a handle to pose it by reaching, a follow to make it copy
          another joint, or a dangle to let it swing.
        </p>
      ) : (
        <div className="grid gap-3 pb-2.5">
          {on.handles.map((h) => (
            <Part
              key={`h:${h.name}`}
              kind="Handle"
              name={h.name}
              drag={where("handles", h.name)}
              onRemove={() => remove("handles", h.name)}
            >
              <HandleFields
                handle={h}
                chains={chainOptions(body, h.joint)}
                onChange={(c) => set("handles", h.name, c)}
              />
            </Part>
          ))}
          {on.follows.map((f) => (
            <Part
              key={`f:${f.name}`}
              kind="Follow"
              name={f.name}
              drag={where("follows", f.name)}
              onRemove={() => remove("follows", f.name)}
            >
              <FollowFields
                follow={f}
                joints={joints.filter((j) => !f.joints.includes(j))}
                onChange={(c) => set("follows", f.name, c)}
              />
            </Part>
          ))}
          {on.dangles.map((d) => (
            <Part
              key={`d:${d.name}`}
              kind="Dangle"
              name={d.name}
              drag={where("dangles", d.name)}
              onRemove={() => remove("dangles", d.name)}
            >
              <DangleFields dangle={d} onChange={(c) => set("dangles", d.name, c)} />
            </Part>
          ))}
        </div>
      )}
    </InspectorSection>
  );
}

/** The chains a handle at `joint` can bend: none, the joint above, or the two above. */
function chainOptions(body: BodyFile, joint: string): { value: string; label: string }[] {
  const up = above(body, joint);
  const out = [{ value: "", label: "Nothing (it only turns)" }];
  if (up[0]) out.push({ value: up[0], label: partName(up[0]) });
  if (up[0] && up[1])
    out.push({ value: `${up[1]},${up[0]}`, label: `${partName(up[1])} and ${partName(up[0])}` });
  return out;
}

function Part({
  kind,
  name,
  drag,
  onRemove,
  children,
}: {
  kind: string;
  name: string;
  drag: ReturnType<typeof dragRef>;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1.5 px-2.5">
      <div className="flex h-6 min-w-0 items-center gap-1.5">
        <span className="text-xs font-semibold text-fg" {...drag}>
          {kind}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-2xs text-faint">{name}</span>
        <IconButton
          size="sm"
          icon={XIcon}
          label={`Remove ${kind.toLowerCase()} ${name}`}
          onClick={onRemove}
        />
      </div>
      <PropGrid>{children}</PropGrid>
    </div>
  );
}

function Toggle({
  label,
  title,
  checked,
  onChange,
}: {
  label: string;
  title: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <>
      <PropLabel own={checked} title={title}>
        {label}
      </PropLabel>
      <span className="flex justify-end">
        <Switch checked={checked} onChange={onChange} label={label} />
      </span>
    </>
  );
}

function HandleFields({
  handle,
  chains,
  onChange,
}: {
  handle: Handle;
  chains: { value: string; label: string }[];
  onChange: (change: RigChange<Handle>) => void;
}) {
  const chain = handle.chain?.join(",") ?? "";
  return (
    <>
      <PropLabel title="The joints above it that bend so it reaches the spot">Bends</PropLabel>
      <Select
        size="sm"
        label="Bends"
        value={chains.some((c) => c.value === chain) ? chain : ""}
        onChange={(v) => onChange({ chain: v ? v.split(",") : undefined })}
        options={chains}
      />
      <Toggle
        label="Aims"
        title="Turns to point at the spot instead of reaching it (a gun, a head)"
        checked={handle.aim === true}
        onChange={(on) => onChange({ aim: on || undefined })}
      />
      <Toggle
        label="Pinned"
        title="Stays put while the body moves, until a pose lets it go (feet)"
        checked={handle.pin === true}
        onChange={(on) => onChange({ pin: on || undefined })}
      />
      {handle.chain?.length === 2 ? (
        <Toggle
          label="Bends the other way"
          title="Bends the opposite way from the drawing (an elbow in instead of out)"
          checked={handle.flip === true}
          onChange={(on) => onChange({ flip: on || undefined })}
        />
      ) : null}
      <Toggle
        label="Game aims"
        title="The game can point it at a spot while playing"
        checked={handle.live === true}
        onChange={(on) => onChange({ live: on || undefined })}
      />
      {handle.live ? (
        <>
          <PropLabel
            own={handle.mix !== undefined}
            title="How strongly it reaches when the game aims it"
          >
            Strength
          </PropLabel>
          <SliderField
            label="Strength"
            value={Math.round((handle.mix ?? 1) * 100)}
            min={0}
            max={100}
            step={5}
            suffix="%"
            onCommit={(v) => onChange({ mix: v === 100 ? undefined : r2(v / 100) })}
          />
          <PropLabel
            own={Boolean(handle.softness)}
            title="How many pixels before the end of its reach it starts to slow, so it doesn't snap straight"
          >
            Soft end
          </PropLabel>
          <SliderField
            label="Soft end"
            value={handle.softness ?? 0}
            min={0}
            max={60}
            step={1}
            suffix=" px"
            onCommit={(v) => onChange({ softness: v || undefined })}
          />
          <Toggle
            label="Stretch"
            title="Stretches longer to reach a spot too far away"
            checked={handle.stretch === true}
            onChange={(on) => onChange({ stretch: on || undefined })}
          />
          <Toggle
            label="Squash"
            title="Squashes shorter for a spot too close"
            checked={handle.compress === true}
            onChange={(on) => onChange({ compress: on || undefined })}
          />
        </>
      ) : null}
    </>
  );
}

function FollowFields({
  follow,
  joints,
  onChange,
}: {
  follow: Follow;
  joints: string[];
  onChange: (change: RigChange<Follow>) => void;
}) {
  return (
    <>
      <PropLabel title="The joint it copies">Copies</PropLabel>
      <Select
        size="sm"
        label="Copies"
        value={follow.target}
        onChange={(target) => onChange({ target })}
        options={[
          ...(joints.includes(follow.target)
            ? []
            : [{ value: follow.target, label: follow.target }]),
          ...joints.map((j) => ({ value: j, label: partName(j) })),
        ]}
      />
      {follow.joints.length ? (
        <>
          <PropLabel title="The joints that copy it">Joints</PropLabel>
          <span className="truncate text-xs text-fg">{follow.joints.map(partName).join(", ")}</span>
        </>
      ) : null}
      {FOLLOW_AMOUNTS.map((a) => (
        <Amount
          key={a.key}
          label={a.label}
          value={followAmount(follow, a.key)}
          onCommit={(v) => onChange({ mix: withFollowAmount(follow, a.key, v) })}
        />
      ))}
      <Toggle
        label="Own space"
        title="Copies the joint's own turn and place, not where it is in the world"
        checked={follow.local === true}
        onChange={(on) => onChange({ local: on || undefined })}
      />
      <Toggle
        label="Adds"
        title="Adds the other joint's change on top instead of matching it"
        checked={follow.relative === true}
        onChange={(on) => onChange({ relative: on || undefined })}
      />
    </>
  );
}

function Amount({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number;
  onCommit: (v: number) => void;
}) {
  return (
    <>
      <PropLabel own={value !== 0} title={`How much of the ${label.toLowerCase()} it copies`}>
        {label}
      </PropLabel>
      <SliderField
        label={label}
        value={value}
        min={0}
        max={1}
        step={0.05}
        onCommit={(v) => onCommit(r2(v))}
      />
    </>
  );
}

function DangleFields({
  dangle,
  onChange,
}: {
  dangle: Dangle;
  onChange: (change: RigChange<Dangle>) => void;
}) {
  const preset = DANGLE_PRESETS[dangle.preset ?? "hair"];
  const own = dangle.settings ?? {};
  return (
    <>
      {dangle.bones?.length ? (
        <>
          <PropLabel title="The joints that swing">Swings</PropLabel>
          <span className="truncate text-xs text-fg">{dangle.bones.map(partName).join(", ")}</span>
        </>
      ) : null}
      <PropLabel title="A starting feel; the settings below change it">Kind</PropLabel>
      <Select
        size="sm"
        label="Kind"
        value={dangle.preset ?? "hair"}
        onChange={(preset) => onChange({ preset })}
        options={PRESETS}
      />
      {DANGLE_SETTINGS.map((s) => {
        const value = own[s.key] ?? preset[s.key];
        return (
          <DangleSetting
            key={s.key}
            label={s.label}
            about={s.about}
            own={own[s.key] !== undefined}
            value={value}
            min={s.min}
            max={s.max}
            step={s.step}
            onCommit={(v) => onChange({ settings: { ...own, [s.key]: r2(v) } })}
          />
        );
      })}
      {dangle.settings ? (
        <>
          <span />
          <Button size="sm" variant="ghost" onClick={() => onChange({ settings: undefined })}>
            Back to {PRESETS.find((p) => p.value === (dangle.preset ?? "hair"))?.label}
          </Button>
        </>
      ) : null}
    </>
  );
}

function DangleSetting({
  label,
  about,
  own,
  value,
  min,
  max,
  step,
  onCommit,
}: {
  label: string;
  about: string;
  own: boolean;
  value: number;
  min: number;
  max: number;
  step: number;
  onCommit: (v: number) => void;
}) {
  return (
    <>
      <PropLabel own={own} title={about}>
        {label}
      </PropLabel>
      <SliderField
        label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        onCommit={onCommit}
      />
    </>
  );
}
