import { useEffect } from "react";
import { useComments } from "./store";

/** While comment mode is on, Esc ends it (not while typing a comment). */
export function CommentMode() {
  const on = useComments((s) => s.on);
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, [contenteditable=true]")) return;
      useComments.getState().setOn(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on]);
  return null;
}
