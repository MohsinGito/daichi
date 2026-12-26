import type { Beat } from "@daichi/runtime/tools/anim";
import { useState } from "react";
import { useItems } from "@/data/project";
import { Badge, Button, IconButton, Input, Select } from "@/kit";
import { Play, Trash2, Volume2 } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { EFFECT_ICON } from "./Dopesheet";
import { type GameSound, playSound, useSounds } from "./sounds";
import { EFFECT_WORDS, type EffectKind, effectKind, partName } from "./words";

const KINDS: EffectKind[] = ["signal", "moment", "sound", "fx", "flash", "camera"];

export function Stepper({
  value,
  step,
  min,
  format,
  onChange,
  label,
}: {
  value: number;
  step: number;
  min: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
  label: string;
}) {
  const btn =
    "grid size-8 place-items-center text-muted hover:bg-surface-3 hover:text-fg disabled:opacity-40";
  return (
    <fieldset
      aria-label={label}
      className="flex h-8 items-center overflow-hidden rounded-[var(--radius-control)] border border-line-2 bg-surface-2"
    >
      <button
        type="button"
        className={btn}
        aria-label={`Less ${label.toLowerCase()}`}
        disabled={value - step < min - 1e-9}
        onClick={() => onChange(Math.max(min, value - step))}
      >
        −
      </button>
      <span className="min-w-16 border-x border-line-2 px-2 text-center font-mono text-xs text-fg">
        {format(value)}
      </span>
      <button
        type="button"
        className={btn}
        aria-label={`More ${label.toLowerCase()}`}
        onClick={() => onChange(value + step)}
      >
        +
      </button>
    </fieldset>
  );
}

/** The selected effect: what it is (six tiles), its options, preview and remove. */
export function EffectPanel({
  beat,
  fps,
  joints,
  onChange,
  onPreview,
  onRemove,
}: {
  beat: Beat;
  fps: number;
  joints: string[];
  onChange: (b: Beat) => void;
  onPreview: () => void;
  onRemove: () => void;
}) {
  const moments = useItems("moment");
  const kind = effectKind(beat);
  const setKind = (k: EffectKind) => {
    if (k === kind) return;
    const next: Beat = { at: beat.at };
    if (beat.for !== undefined) next.for = beat.for;
    if (beat.data !== undefined) next.data = beat.data;
    if (k === "camera") next.camera = 4;
    else if (k === "flash") next.flash = "#ffffff";
    else if (k === "signal") next.signal = "hit";
    else if (k === "moment") next.moment = moments?.[0]?.id ?? "";
    else next[k] = "";
    onChange(next);
  };
  const lasts = kind === "fx" || kind === "flash" || kind === "camera";
  return (
    <div className="grid gap-4">
      <div>
        <p className="text-xs text-faint">Effect</p>
        <h2 className="text-xl font-semibold text-fg">
          {EFFECT_WORDS[kind].label} · at {(beat.at / fps).toFixed(2)} s
        </h2>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {KINDS.map((k) => {
          const Icon = EFFECT_ICON[k];
          return (
            <button
              key={k}
              type="button"
              aria-pressed={k === kind}
              onClick={() => setKind(k)}
              className={cn(
                "grid place-items-center gap-1.5 rounded-[var(--radius-control)] border px-2 py-3 text-xs",
                k === kind
                  ? "border-accent bg-selected text-fg [&_svg]:text-accent"
                  : "border-line-2 bg-surface-2 text-muted hover:border-muted hover:text-fg",
              )}
            >
              <Icon className="size-5" aria-hidden />
              {EFFECT_WORDS[k].label}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted">{EFFECT_WORDS[kind].about}</p>
      <div className="grid gap-2.5">
        {kind === "moment" ? (
          <Select
            size="sm"
            label="Moment"
            value={beat.moment ?? ""}
            onChange={(v) => onChange({ ...beat, moment: v })}
            options={[
              ...(moments ?? []).map((m) => ({ value: m.id, label: m.id })),
              ...(beat.moment && !moments?.some((m) => m.id === beat.moment)
                ? [{ value: beat.moment, label: `${beat.moment} (missing)` }]
                : []),
            ]}
          />
        ) : kind === "signal" ? (
          <Row label="Signal">
            <Input
              value={beat.signal ?? ""}
              list="effect-signals"
              aria-label="Signal name"
              onChange={(e) => onChange({ ...beat, signal: e.target.value })}
              className="h-8 font-mono"
            />
            <datalist id="effect-signals">
              {["hit", "step", "land", "cast", "release"].map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Row>
        ) : kind === "sound" ? (
          <SoundRow value={beat.sound ?? ""} onChange={(sound) => onChange({ ...beat, sound })} />
        ) : kind === "fx" ? (
          <>
            <Row label="Effect">
              <Input
                value={beat.fx ?? ""}
                placeholder="slash-trail"
                aria-label="Effect name"
                onChange={(e) => onChange({ ...beat, fx: e.target.value })}
                className="h-8 font-mono"
              />
            </Row>
            <Row label="On">
              <Select
                size="sm"
                label="On body part"
                value={beat.on ?? "none"}
                onChange={(v) => {
                  const next = { ...beat };
                  if (v === "none") delete next.on;
                  else next.on = v;
                  onChange(next);
                }}
                options={[
                  { value: "none", label: "Whole character" },
                  ...joints.map((j) => ({ value: j, label: partName(j) })),
                ]}
              />
            </Row>
          </>
        ) : kind === "flash" ? (
          <Row label="Colour">
            <input
              type="color"
              aria-label="Flash colour"
              value={beat.flash?.slice(0, 7) ?? "#ffffff"}
              onChange={(e) => onChange({ ...beat, flash: e.target.value })}
              className="h-8 w-14 cursor-pointer rounded-[var(--radius-control)] border border-line-2 bg-surface-2"
            />
          </Row>
        ) : (
          <Row label="Strength">
            <Stepper
              label="Strength"
              value={beat.camera ?? 4}
              step={1}
              min={1}
              format={(v) => `${v} px`}
              onChange={(v) => onChange({ ...beat, camera: v })}
            />
          </Row>
        )}
        <Row label="Value">
          <Input
            value={beat.data === undefined ? "" : String(beat.data)}
            placeholder="none"
            aria-label="Value the game reads"
            title="A number or words the game reads with this beat (a hit's damage, a line to say)"
            onChange={(e) => {
              const text = e.target.value;
              const next = { ...beat };
              const n = Number(text);
              // A number when it reads back the same ("2.5"), else words.
              if (!text.trim()) delete next.data;
              else next.data = text.trim() !== "" && String(n) === text.trim() ? n : text;
              onChange(next);
            }}
            className="h-8 font-mono"
          />
        </Row>
        {lasts ? (
          <Row label="Lasts">
            <Stepper
              label="Lasts"
              value={beat.for ?? Math.round(0.15 * fps)}
              step={1}
              min={1}
              format={(v) => `${(v / fps).toFixed(2)} s`}
              onChange={(v) => onChange({ ...beat, for: v })}
            />
          </Row>
        ) : null}
        {kind === "moment" &&
        beat.moment &&
        moments &&
        !moments.some((m) => m.id === beat.moment) ? (
          <Badge tone="warn">No such moment in this project</Badge>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="primary" icon={Play} onClick={onPreview}>
          Preview
        </Button>
        <Button size="sm" variant="ghost" icon={Trash2} className="ml-auto" onClick={onRemove}>
          Remove
        </Button>
      </div>
    </div>
  );
}

/**
 * The sound a beat plays: one of the game's sounds (with a button to hear it), or a name typed
 * for one the game doesn't have yet.
 */
function SoundRow({ value, onChange }: { value: string; onChange: (sound: string) => void }) {
  const sounds = useSounds();
  const known = sounds?.find((s) => s.id === value);
  const [typing, setTyping] = useState(false);
  const list = sounds ?? [];
  if (typing || !list.length)
    return (
      <Row label="Sound">
        <Input
          value={value}
          placeholder="swoosh"
          aria-label="Sound name"
          autoFocus={typing}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => setTyping(false)}
          className="h-8 font-mono"
        />
        {!list.length ? (
          <span className="shrink-0 text-2xs text-faint" title="The game has no sounds yet">
            none in game
          </span>
        ) : null}
      </Row>
    );
  return (
    <Row label="Sound">
      <Select
        size="sm"
        label="Sound"
        value={value || NONE}
        className="min-w-0 flex-1"
        onChange={(v) => {
          if (v === TYPE) setTyping(true);
          else if (v !== NONE) onChange(v);
        }}
        options={[
          ...(value ? [] : [{ value: NONE, label: "Pick a sound…" }]),
          ...(value && !known ? [{ value, label: `${value} (not in the game)` }] : []),
          ...list.map((s: GameSound) => ({ value: s.id, label: s.id })),
          { value: TYPE, label: "Type a name…" },
        ]}
      />
      <IconButton
        size="sm"
        icon={Volume2}
        label={known?.url ? "Hear it" : "No sound file found for it"}
        disabled={!known?.url}
        onClick={() => known?.url && playSound(known.url)}
      />
    </Row>
  );
}

/** The sound list's "type a name" choice, and its resting choice before one is picked. */
const TYPE = "__type_a_name__";
const NONE = "__no_sound__";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[72px_1fr] items-center gap-2">
      <span className="text-xs text-muted">{label}</span>
      <div className="flex min-w-0 items-center gap-2">{children}</div>
    </div>
  );
}
