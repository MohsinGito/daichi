/** The game's console and its uncaught errors, for Daichi's Game view. */
import type { Link } from "./link";

/** Forwards console output and uncaught errors to Daichi's Game view console. */
export function captureConsole(link: Link): () => void {
  const levels = ["log", "info", "warn", "error"] as const;
  const original = levels.map((l) => console[l]);
  const format = (args: unknown[]) =>
    args
      .map((a) => {
        if (typeof a === "string") return a;
        if (a instanceof Error) return a.stack ?? a.message;
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      })
      .join(" ")
      .slice(0, 4000);
  levels.forEach((level, i) => {
    const orig = original[i] as (...args: unknown[]) => void;
    console[level] = (...args: unknown[]) => {
      orig.apply(console, args);
      link.send({ type: "log", level, message: format(args) });
    };
  });
  const onError = (e: ErrorEvent) => {
    link.send({
      type: "error",
      message: e.message,
      ...(e.error instanceof Error && e.error.stack ? { stack: e.error.stack } : {}),
    });
  };
  const onRejection = (e: PromiseRejectionEvent) => {
    const r = e.reason;
    link.send({
      type: "error",
      message: r instanceof Error ? r.message : String(r),
      ...(r instanceof Error && r.stack ? { stack: r.stack } : {}),
    });
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    levels.forEach((level, i) => {
      console[level] = original[i] as (typeof console)[typeof level];
    });
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
