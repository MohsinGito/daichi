/**
 * What Daichi can do with the open game: the facts of its engine (`engines/<id>/engine.json`), as
 * the core sends them with the project. The app names no engine; it asks here.
 */
import type { EnginePack } from "@/generated/EnginePack";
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

/** What each of them is called where the user reads which ones work. */
const CALLED: Record<Can, string> = {
  pause: "Pause",
  step: "One step at a time",
  speed: "Slow motion",
  scenario: "Scenarios",
  config: "Configs",
  action: "Actions",
  watch: "Live values",
  capture: "Pictures",
  record: "Clips",
  tree: "Scene",
  pick: "Click a thing",
  props: "See its values",
  edit: "Move things by hand",
  content: "Scene and screen files",
};

/**
 * What works with a game of this engine, in the user's words, and what an agent could still add. A
 * game always plays. Scene and screen files are only for engines that come with Daichi.
 */
export function whatWorks({ can }: Pick<EnginePack, "can">): {
  works: string[];
  missing: string[];
} {
  const all = Object.entries(CALLED);
  return {
    works: ["Play", ...all.filter(([what]) => can.includes(what)).map(([, called]) => called)],
    missing: all
      .filter(([what]) => !can.includes(what) && what !== "content")
      .map(([, called]) => called),
  };
}

/** Whether a game of this engine joins Daichi at all. */
export function useJoins(): boolean {
  return (useProject()?.engine.can.length ?? 0) > 0;
}

/**
 * The name of an engine that Daichi knows and can't run the games of yet, when this game is made
 * with it: it is played in the engine itself. Null for any other game, and for one that has a page
 * all the same, which plays like any page.
 */
export function useElsewhere(): string | null {
  const project = useProject();
  if (!project?.engine.known || project.engine.can.length > 0 || project.config.run.client)
    return null;
  return project.engine.label;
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
