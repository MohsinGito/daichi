/**
 * What the game writes to its console, and the errors it doesn't catch, from its first line on
 * (dev only). Many libraries keep `console.log` for themselves, so this is in the page before them
 * (`head.ts`).
 */

export interface Line {
  level: "log" | "info" | "warn" | "error";
  message: string;
  stack?: string;
}

export interface GameConsole {
  /** Calls `fn` with every line so far, then with each new one. */
  onLine(fn: (line: Line) => void): void;
}

const LEVELS = ["log", "info", "warn", "error"] as const;
/** Most lines kept until somebody listens. */
const EARLY = 500;
const LONGEST = 4000;

function text(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Error) return value.stack ?? value.message;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

export function installConsole(): GameConsole {
  const early: Line[] = [];
  let listener: ((line: Line) => void) | undefined;
  const say = (line: Line) => {
    if (listener) listener(line);
    else if (early.length < EARLY) early.push(line);
  };
  const thrown = (error: unknown, message: string) =>
    say({
      level: "error",
      message,
      ...(error instanceof Error && error.stack ? { stack: error.stack } : {}),
    });
  for (const level of LEVELS) {
    const write = console[level];
    console[level] = (...args: unknown[]) => {
      write.apply(console, args);
      say({ level, message: args.map(text).join(" ").slice(0, LONGEST) });
    };
  }
  addEventListener("error", (e) => {
    // A picture or script that didn't load comes by here too, without a message.
    if (e.message) thrown(e.error, e.message);
  });
  addEventListener("unhandledrejection", ({ reason }) =>
    thrown(reason, reason instanceof Error ? reason.message : String(reason)),
  );
  return {
    onLine(fn) {
      listener = fn;
      for (const line of early.splice(0)) fn(line);
    },
  };
}
