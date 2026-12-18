import type { Job } from "@/areas/shared/JobDialog";
import type { Journey } from "@/generated/Journey";
import type { JourneyCheck } from "@/generated/JourneyCheck";
import type { JourneyStop } from "@/generated/JourneyStop";

/** Where Design is, from its route path (`docs/plans/design.md`). */
export type DesignRoute =
  /** `#/design[/<stop>]`: the game's page, scrolled to a stop. */
  | { page: "home"; stop?: string }
  /** `#/design/docs[/<folder>]`. */
  | { page: "docs"; folder?: string }
  | { page: "rules" }
  | { page: "board" }
  /** `#/design/doc/<doc id>`. */
  | { page: "doc"; id: string };

export function parseRoute(path: readonly string[]): DesignRoute {
  const [first, second] = path;
  if (first === "doc" && second) return { page: "doc", id: path.slice(1).join("/") };
  if (first === "docs") return second ? { page: "docs", folder: second } : { page: "docs" };
  if (first === "rules" || first === "board") return { page: first };
  return first ? { page: "home", stop: first } : { page: "home" };
}

/** Where the agent writes the page: `game.json` and one file per stop. */
export const PAGE_DIR = ".mosim/design/page";

/** A page file (`game`, or a stop's id), project-relative. */
export const pageFile = (id: string) => `${PAGE_DIR}/${id}.json`;

/** A check with the stop it belongs to. */
export type Placed = { check: JourneyCheck; stop: JourneyStop };

/** Every check, from the first second of the game on. */
export function allChecks(journey: Journey): Placed[] {
  return journey.stops.flatMap((stop) => stop.checks.map((check) => ({ check, stop })));
}

/** The checks the agent picked to play first, in its order. */
export function tenChecks(journey: Journey): Placed[] {
  const all = allChecks(journey);
  return journey.ten.flatMap((key) => all.find((p) => p.check.key === key) ?? []);
}

/** How far the user is through a list of checks, and how long the whole list takes. */
export function progress(list: Placed[]): { done: number; total: number; minutes: number } {
  return {
    done: list.filter((p) => p.check.mark).length,
    total: list.length,
    minutes: Math.round(list.reduce((n, p) => n + (p.check.minutes ?? 0), 0)),
  };
}

/** Checks of a stop still waiting for the user. */
export function waiting(stop: JourneyStop): number {
  return stop.checks.filter((c) => !c.mark).length;
}

/** How much of a stop is built, in a word. */
export type StopState = "built" | "part" | "designed";

export function stopState(stop: JourneyStop): StopState {
  if (stop.built === 0) return "designed";
  return stop.built === stop.things.length ? "built" : "part";
}

export function stateWord(stop: JourneyStop): string {
  const state = stopState(stop);
  if (state === "built") return "Built";
  if (state === "designed") return "Designed, not built";
  return `${stop.built} of ${stop.things.length} built`;
}

/** The five numbers at the top: the agent's (up to three), then Mosim's two counts. */
export function topNumbers(
  journey: Journey,
): { value: string; label: string; tone?: "accent" | "warn" }[] {
  const { counts } = journey;
  return [
    ...(journey.head?.stats ?? []).slice(0, 3).map((s) => ({ value: s.value, label: s.label })),
    {
      value: `${counts.built} of ${counts.things}`,
      label: "things built",
      tone: "accent" as const,
    },
    {
      value: String(counts.waiting),
      label: counts.waiting === 1 ? "check waiting for you" : "checks waiting for you",
      ...(counts.waiting > 0 ? { tone: "warn" as const } : {}),
    },
  ];
}

/** What an agent is told when the user says something's off about a check. */
export function offJob({ check, stop }: Placed, words: string): Job {
  const lines = [
    `On the game's page (Design), I played a check and something's off.`,
    "",
    `- Part of the game: ${stop.title} (\`.mosim/design/page/${stop.id}.json\`)`,
    `- The check: ${check.ask}`,
    ...(check.look ? [`- What I should see: ${check.look}`] : []),
    ...(check.play ? [`- Scenario: \`${check.play.id}\``] : []),
    ...(check.doc ? [`- Doc: \`docs/${check.doc.id}.md\``] : []),
    "",
    "What I saw:",
    ...words.split("\n").map((l) => `> ${l}`),
    "",
    "Find what causes it and fix it in the game. Then write the check under a new id on the page (the `mosim-design` skill, `page.md`), so I look at it again.",
  ];
  return {
    section: "release",
    job: "fix",
    title: `Off: ${check.ask}`,
    task: lines.join("\n"),
  };
}

/** The job that writes the page, or brings it up to date with the game. */
export function pageJob(update: boolean): Job {
  return {
    section: "design",
    job: "page",
    title: update ? "Update the game's page" : "Write the game's page",
    task: update
      ? "Bring the game's page (`.mosim/design/page/`) up to date with the game: what was built since, the Scenarios no stop names yet (`mosim design page` lists them), and new checks for me. Load the `mosim-design` skill; its `page.md` guide says how."
      : "Write the game's page in `.mosim/design/page/`: the whole game in the order a player lives it, what is built, and what I should play and look for. Load the `mosim-design` skill; its `page.md` guide says how.",
  };
}

/** The chat that shapes a part of the game before it is built. */
export function shapeJob(stop: JourneyStop): Job {
  return {
    section: "game",
    job: "write",
    title: `Shape: ${stop.title}`,
    task: `Shape "${stop.title}" with me before anything is built (its page file is \`.mosim/design/page/${stop.id}.json\`, its docs are the ones its things name). Take what I say into those docs, ask me what they leave open, and keep the page's stop true to them.`,
    ask: `What should "${stop.title}" be like?`,
  };
}
