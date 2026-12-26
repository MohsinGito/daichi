import type { Json } from "@daichi/runtime";
import { type ReactNode, useEffect, useState } from "react";
import {
  IconButton,
  Input,
  InspectorSection,
  Menu,
  NumberField,
  PropGrid,
  PropLabel,
  Select,
  Switch,
  Tooltip,
} from "@/kit";
import { Activity, Lock } from "@/kit/icons";
import { cn } from "@/lib/utils";
import {
  cssColor,
  type Group,
  inText,
  inWords,
  rowsOf,
  type Shown,
  tidy,
  typedColor,
} from "./model";

const AXIS_TINT: Record<string, string> = {
  X: "text-axis-x",
  Y: "text-axis-y",
  Z: "text-axis-z",
};

export function TextBox({
  value,
  onCommit,
  label,
  mono = false,
}: {
  value: string;
  onCommit: (v: string) => void;
  label: string;
  mono?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <Input
      aria-label={label}
      mono={mono}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== value && onCommit(draft)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setDraft(value);
      }}
      className="h-[var(--control-h)] text-xs"
    />
  );
}

/** A select's "none" (it can't have an empty value). */
const NONE = "__none";

export function Choice({
  value,
  options,
  label,
  onChange,
}: {
  value: string;
  options: { value: string; label: string }[];
  label: string;
  onChange: (v: string) => void;
}) {
  return (
    <Select
      size="sm"
      label={label}
      value={value || NONE}
      onChange={(v) => onChange(v === NONE ? "" : v)}
      options={options.map((o) => ({ ...o, value: o.value || NONE }))}
    />
  );
}

function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      className="size-4 shrink-0 rounded-[var(--radius-small)] border border-line-2"
      style={{ backgroundColor: color }}
    />
  );
}

/** The letter of a value that shares its row: X, Y, Z in their axis's colour. */
const letterOf = (f: Shown) => (f.row ? f.label : undefined);

const Letter = ({ of }: { of: string }) => (
  <span aria-hidden className={cn("text-2xs font-semibold", AXIS_TINT[of] ?? "text-faint")}>
    {of}
  </span>
);

/** A value that can only be read. */
function AsText({ field }: { field: Shown }) {
  const { value, kind, why, ways } = field;
  const letter = letterOf(field);
  const name = letter ?? field.label ?? inWords(field.key);
  const lock = <IconButton size="sm" icon={Lock} label={why ?? ""} className="size-5 text-faint" />;
  return (
    <span className="flex min-h-[var(--control-h)] min-w-0 items-center gap-1.5">
      {letter ? <Letter of={letter} /> : null}
      {kind === "color" ? <Swatch color={cssColor(value)} /> : null}
      <output
        aria-label={name}
        title={inText(value, field)}
        className="selectable min-w-0 truncate font-mono text-xs text-fg"
      >
        {inText(value, field)}
      </output>
      {!why ? null : ways?.length ? <Menu align="start" trigger={lock} items={ways} /> : lock}
    </span>
  );
}

function Box({ field, write }: { field: Shown; write: (v: Json) => void }) {
  const { value, kind, options, as } = field;
  const letter = letterOf(field);
  const name = letter ?? field.label ?? inWords(field.key);
  if (options)
    return (
      <Choice
        label={name}
        value={typeof value === "string" ? value : ""}
        options={options}
        onChange={write}
      />
    );
  if (kind === "color")
    return (
      <div className="flex min-w-0 items-center gap-1.5">
        <Swatch color={cssColor(value)} />
        <TextBox
          mono
          label={name}
          value={cssColor(value)}
          onCommit={(typed) => {
            const color = typedColor(typed, value);
            if (color !== undefined) write(color);
          }}
        />
      </div>
    );
  if (typeof value === "boolean" || as === "switch")
    return (
      <span className="flex min-h-[var(--control-h)] items-center gap-1.5">
        {letter ? <Letter of={letter} /> : null}
        <Switch label={name} checked={value === true} onChange={write} />
      </span>
    );
  if (typeof value === "number" || as === "number")
    return (
      <NumberField
        label={name}
        labelClassName={letter ? (AXIS_TINT[letter] ?? "") : "sr-only"}
        step={field.step ?? 1}
        {...(field.min !== undefined && { min: field.min })}
        {...(field.max !== undefined && { max: field.max })}
        {...(field.unit !== undefined && { suffix: field.unit })}
        value={typeof value === "number" ? tidy(value) : 0}
        onCommit={write}
      />
    );
  return (
    <TextBox mono label={name} value={value === undefined ? "" : String(value)} onCommit={write} />
  );
}

/**
 * Three boxes, or two with buttons, are too narrow beside their label to read the numbers: they go
 * under it. So do two in a narrow panel.
 */
const spanOf = (row: Shown[]) =>
  row.length > 2 || (row.length > 1 && row.some((f) => f.actions !== undefined))
    ? "col-span-2"
    : row.length > 1
      ? "@max-[210px]:col-span-2"
      : "";

/** Values under their headings: a box where Daichi can write one, text where it can't. */
export function Values({
  groups,
  head = (title) => title,
}: {
  groups: Group[];
  head?: (title: string) => ReactNode;
}) {
  return groups.map((g) => (
    <InspectorSection key={g.title} title={head(g.title)} actions={g.actions}>
      <div className="@container">
        <PropGrid>
          {rowsOf(g.fields)
            .map((row) => ({ ...row, span: spanOf(row.fields) }))
            .map((row) => (
              <div key={row.fields[0]?.key} className="contents">
                <PropLabel
                  className={row.span}
                  own={row.fields.some((f) => f.own)}
                  title={row.fields.flatMap((f) => f.about ?? []).join(" ") || undefined}
                >
                  {row.label}
                </PropLabel>
                <div className={cn("flex min-w-0 flex-wrap items-center gap-1", row.span)}>
                  {row.fields.map((f) => (
                    <div
                      key={f.key}
                      className={cn(
                        "flex flex-1 items-center gap-1",
                        f.why || f.flag ? "min-w-16" : "min-w-12",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        {f.write ? <Box field={f} write={f.write} /> : <AsText field={f} />}
                      </div>
                      {f.flag ? (
                        <Tooltip content={f.flag}>
                          <span className="grid shrink-0 place-items-center text-warn">
                            <Activity aria-label={f.flag} className="size-3.5" />
                          </span>
                        </Tooltip>
                      ) : null}
                    </div>
                  ))}
                  {row.fields.map((f) => f.actions)}
                </div>
                {row.fields.map((f) => f.below)}
              </div>
            ))}
        </PropGrid>
        {g.below}
      </div>
    </InspectorSection>
  ));
}
