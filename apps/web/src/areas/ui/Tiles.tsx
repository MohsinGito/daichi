import type { JsonObject } from "@daichi/runtime";
import { expandStates } from "@daichi/runtime";
import { useMemo } from "react";
import { useJsonFiles } from "@/data/files";
import { useContent, useKit, useProject, useProjectId, useThumbs } from "@/data/project";
import type { Device } from "@/generated/Device";
import type { ItemSummary } from "@/generated/ItemSummary";
import { Skeleton } from "@/kit";
import { fileUrl } from "@/lib/core";
import { Preview } from "./Preview";

/** Shared data for tiles: the screens, their sample states, and the actors screens place. */
export function useTileData(layouts: ItemSummary[]) {
  const all = useContent();
  const files = useJsonFiles(useMemo(() => layouts.map((l) => l.path), [layouts]));
  const actorFiles = useJsonFiles(
    useMemo(() => (all ?? []).filter((i) => i.kind === "actor").map((i) => i.path), [all]),
  );
  const actors = useMemo(() => {
    const out: Record<string, JsonObject> = {};
    for (const [path, json] of Object.entries(actorFiles)) {
      const name = path.split("/").pop()?.replace(".actor.json", "");
      if (name) out[name] = json;
    }
    return out;
  }, [actorFiles]);
  const states = useMemo(() => {
    const out: Record<string, Record<string, JsonObject>> = {};
    for (const l of layouts)
      out[l.id] = expandStates(files[l.path]?.states as JsonObject | undefined) as Record<
        string,
        JsonObject
      >;
    return out;
  }, [layouts, files]);
  const byId = useMemo(() => {
    const out: Record<string, JsonObject | undefined> = {};
    for (const l of layouts) out[l.id] = files[l.path];
    return out;
  }, [layouts, files]);
  return { layouts: byId, states, actors };
}

export type TileData = ReturnType<typeof useTileData>;

/** A real render when the gallery has one; else the schematic preview from the same engine. */
export function TileImage({
  id,
  state,
  device,
  data,
  height,
  fill = false,
}: {
  id: string;
  state: string;
  device: Device;
  data: TileData;
  height: number;
  /** Fit inside the parent box (a content tile) instead of a fixed height. */
  fill?: boolean;
}) {
  const projectId = useProjectId();
  const project = useProject();
  const thumbs = useThumbs();
  const kit = useKit() as JsonObject | undefined;
  const key = `${id}@${state}.${device.id}`;
  const at = thumbs?.shots[key];
  if (projectId && thumbs && at !== undefined) {
    const url = fileUrl(projectId, `${thumbs.dir}/${key}.png`);
    return (
      <img
        src={`${url}${url.includes("?") ? "&" : "?"}t=${at}`}
        alt={`${id} · ${state} on ${device.name}`}
        className={
          fill
            ? "absolute inset-0 size-full object-contain"
            : "max-h-full max-w-full rounded-[var(--radius-small)] object-contain shadow-raised"
        }
        style={fill ? undefined : { height }}
        draggable={false}
      />
    );
  }
  const root = data.layouts[id]?.root as JsonObject | undefined;
  if (!root || !project || !projectId) return <Skeleton lines={2} className="p-0" />;
  return (
    <div className="pointer-events-none">
      <Preview
        project={projectId}
        root={root}
        state={data.states[id]?.[state] ?? {}}
        tokens={kit ?? {}}
        slices={(kit?.slices as JsonObject | undefined) ?? {}}
        actors={data.actors}
        design={project.config.design}
        device={device}
        served={project.served}
        issues={new Set()}
        selected={null}
        onSelect={() => {}}
        height={height}
      />
    </div>
  );
}
