import { useState } from "react";
import type { EngineChoice } from "@/generated/EngineChoice";
import { Input, Segmented } from "@/kit";
import { cn } from "@/lib/utils";

/**
 * What a game is made with: 2D or 3D, then the engines Daichi knows and those of the user's other
 * games, or any other by its name. `value` is what `engine.use` takes; empty is "not sure yet",
 * which only a game that starts can say (`unsure`); null is nothing yet.
 */
export function EnginePicker({
  choices,
  value,
  onChange,
  unsure = false,
  start = "2d",
}: {
  choices: EngineChoice[];
  value: string | null;
  onChange: (value: string | null) => void;
  unsure?: boolean;
  /** Which of 2D and 3D shows first. */
  start?: string | undefined;
}) {
  const [dimension, setDimension] = useState(start);
  const [other, setOther] = useState(false);
  const pick = (value: string | null, other = false) => {
    setOther(other);
    onChange(value);
  };
  return (
    <div className="grid gap-3 p-4">
      <Segmented
        size="sm"
        label="2D or 3D"
        value={dimension}
        onChange={(d) => {
          setDimension(d);
          // One of the other kind may not be made for this one.
          if (!other && value) pick(null);
        }}
        options={[
          { value: "2d", label: "2D" },
          { value: "3d", label: "3D" },
        ]}
        className="justify-self-start"
      />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2">
        {choices
          .filter((c) => c.dimensions.length === 0 || c.dimensions.includes(dimension))
          .map((c) => (
            <Tile
              key={c.pick}
              name={c.label}
              says={c.from ? `from ${c.from}` : c.joins ? "ready now" : "doesn't run here yet"}
              on={!other && value === c.pick}
              onClick={() => pick(c.pick)}
            />
          ))}
        <Tile
          name="Another engine…"
          says="your agent can teach it"
          on={other}
          onClick={() => pick(null, true)}
        />
        {unsure ? (
          <Tile
            name="Not sure yet"
            says="decide later"
            on={!other && value === ""}
            onClick={() => pick("")}
          />
        ) : null}
      </div>
      {other ? (
        <Input
          autoFocus
          aria-label="The engine's name"
          placeholder="The engine's name"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value || null)}
        />
      ) : null}
    </div>
  );
}

function Tile({
  name,
  says,
  on,
  onClick,
}: {
  name: string;
  says: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "grid min-w-0 gap-0.5 rounded-[var(--radius-card)] border px-3 py-2.5 text-left transition-colors",
        on ? "border-accent bg-selected" : "border-line-2 bg-surface-2 hover:border-faint",
      )}
    >
      <span className="truncate text-base font-medium text-fg">{name}</span>
      <span className="truncate text-xs text-muted" title={says}>
        {says}
      </span>
    </button>
  );
}
