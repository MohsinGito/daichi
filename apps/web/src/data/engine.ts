/**
 * What Daichi can do with the open game: the facts of its engine (`engines/<id>/engine.json`), as
 * the core sends them with the project. The app names no engine; it asks here.
 */
import { usePlay } from "@/stores/play";
import { useProject } from "./project";

/** What an engine's `can` may say. */
export type Can =
  | "pause"
  | "step"
  | "speed"
  | "scenario"
  | "action"
  | "config"
  | "watch"
  | "capture"
  | "record"
  | "tree"
  | "pick"
  | "props"
  | "edit"
  | "content";

/**
 * Whether Daichi can do something with this game while it runs: `can("pick")`. What it can't do
 * isn't shown. An engine that can nothing is a game that only plays.
 */
export function useCan(): (what: Can) => boolean {
  const can = useProject()?.engine.can;
  return (what) => can?.includes(what) ?? false;
}

/** Whether a game of this engine joins Daichi at all. */
export function useJoins(): boolean {
  return (useProject()?.engine.can.length ?? 0) > 0;
}

/**
 * Whether the game's code can have a number from a tuning file: with its content loader, or from
 * the file itself, which Vite brings in.
 */
export function useCodeReadsConfigs(): boolean {
  const project = useProject();
  const client = project?.config.run.client;
  return !!project?.engine.can.includes("content") || (!!client && "vite" in client);
}

/** The engines that draw a content file by themselves, without the game (`engines/<id>/stage.ts`). */
const STAGES = Object.keys(import.meta.glob("../../../../engines/*/stage.ts")).map((path) =>
  path.split("/").at(-2),
);

/** Whether Daichi's own stage can show a scene, actor or screen of this game. */
export function useStage(): boolean {
  return STAGES.includes(useProject()?.engine.id);
}

/** Whether the game may be open more than once at the same time. */
export function useCopies(): boolean {
  return useProject()?.engine.copies !== 1;
}

/** The names of a place's numbers: X and Y, and Z in a 3D engine. */
export function useAxes(): 2 | 3 {
  return useProject()?.engine.dimensions.includes("3d") ? 3 : 2;
}

/** The grid's steps where a distance is counted in pixels, and in anything larger (metres, units). */
const STEPS = {
  px: { steps: [4, 8, 16, 32], usual: 8, fine: 1 },
  large: { steps: [0.1, 0.25, 0.5, 1], usual: 0.1, fine: 0.01 },
};

/** What a distance is counted in, the grid's steps in it, and how finely a place is typed. */
export function useUnit(): { unit: string; steps: number[]; usual: number; fine: number } {
  const unit = useProject()?.engine.unit ?? "units";
  return { unit, ...(unit === "px" ? STEPS.px : STEPS.large) };
}

/** The grid's step as the user picked it for this unit; 0 is no grid. */
export function useSnap(): number {
  const { unit, usual } = useUnit();
  return usePlay((s) => s.snap[unit]) ?? usual;
}
