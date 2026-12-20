import { useCallback, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import * as H from "@/lib/history";
import { merge3, same } from "@/lib/merge";

/**
 * Unsaved edits to a rigged character's files (its scene, body and moves). Nothing is written until
 * Save: each file's draft and undo steps live here, by `project/character/file`, so they survive
 * switching tabs, and one Save writes every changed file of the character. When someone else (an
 * agent) writes a file meanwhile, its changes are put together with the edits here.
 */
export interface Draft {
  h: H.History<unknown>;
  /** What the file holds, as far as the editor knows. */
  synced: unknown;
  /** Writes a value to the file. */
  write: (value: unknown) => Promise<unknown>;
  /**
   * The step number of each undo step (one per `h.past`) and redo step (one per `h.future`).
   * Numbers only grow, so the latest edit across files is the highest; an edit made in several
   * files at once (a joint renamed everywhere) has one number in each, and undoes as one.
   */
  steps?: number[];
  undone?: number[];
}

const useDrafts = create<{
  drafts: Record<string, Draft>;
  /** Work not in a draft yet (a picture being painted), by key: Save keeps it first. */
  pending: Record<string, () => Promise<unknown>>;
  saving: boolean;
}>(() => ({
  drafts: {},
  pending: {},
  saving: false,
}));

const dirty = (d: Draft) => d.h.present !== d.synced;

/**
 * The draft after its file changed to `saved`: what changed in the file goes into every undo
 * state, so the edits here stay on top of it and undo takes back only this user's own steps.
 * Where both changed the same thing, the edit here wins.
 */
export function fileChanged(d: Draft, saved: unknown): Draft {
  const base = d.synced;
  if (base === saved || same(base, saved)) return d;
  return { ...d, h: H.rebase(d.h, (s) => merge3(base, s, saved)), synced: saved };
}

/** The last step number given out, and the one edits share while `together` runs. */
let lastStep = 0;
let shared: number | null = null;

/** The draft with history `h` after an edit: a new undo step gets the next step number. */
function edited(d: Draft, h: H.History<unknown>): Draft {
  const steps = d.steps ?? [];
  const undone = h.future.length ? (d.undone ?? []) : [];
  if (h.past === d.h.past) return { ...d, h, undone };
  const n = shared ?? ++lastStep;
  return { ...d, h, steps: [...steps, n].slice(-H.LIMIT), undone };
}

/** One step back in a draft (a drag in progress ends first). */
function back(d: Draft): Draft {
  const x = d.h.start ? edited(d, H.settle(d.h)) : d;
  if (!x.h.past.length) return x;
  const steps = x.steps ?? [];
  return {
    ...x,
    h: H.undo(x.h),
    steps: steps.slice(0, -1),
    undone: [steps[steps.length - 1] ?? 0, ...(x.undone ?? [])],
  };
}

function forward(d: Draft): Draft {
  const x = d.h.start ? edited(d, H.settle(d.h)) : d;
  if (!x.h.future.length) return x;
  const [n = 0, ...rest] = x.undone ?? [];
  return { ...x, h: H.redo(x.h), steps: [...(x.steps ?? []), n], undone: rest };
}

const top = (d: Draft | undefined) =>
  d && (d.h.start ? Number.POSITIVE_INFINITY : (d.steps?.[d.steps.length - 1] ?? 0));

/**
 * Undo across the drafts under `keys`: the latest step among them goes back, in every file it
 * changed. A file that has newer steps on top of a shared one goes back past them too, so the
 * files never disagree (a joint's old name in one, its new one in another).
 */
export function undoDrafts(keys: string[]) {
  useDrafts.setState((s) => {
    let n = 0;
    let found = false;
    for (const k of keys) {
      const d = s.drafts[k];
      if (!d || !H.canUndo(d.h)) continue;
      found = true;
      n = Math.max(n, top(d) ?? 0);
    }
    if (!found) return s;
    const drafts = { ...s.drafts };
    if (n === Number.POSITIVE_INFINITY) {
      // A drag still showing: it goes back on its own.
      for (const k of keys) {
        const d = drafts[k];
        if (d?.h.start) drafts[k] = back(d);
      }
      return { drafts };
    }
    for (const [k, d] of Object.entries(drafts)) {
      if (!(d.steps ?? []).includes(n)) continue;
      let x = d;
      while (x.h.past.length && (top(x) ?? 0) >= n) x = back(x);
      drafts[k] = x;
    }
    return { drafts };
  });
}

/** Redo across the drafts under `keys`: the step undone last comes back in every file it changed. */
export function redoDrafts(keys: string[]) {
  useDrafts.setState((s) => {
    let n = Number.POSITIVE_INFINITY;
    for (const k of keys) {
      const d = s.drafts[k];
      if (d?.h.future.length) n = Math.min(n, d.undone?.[0] ?? 0);
    }
    if (n === Number.POSITIVE_INFINITY) return s;
    const drafts = { ...s.drafts };
    for (const [k, d] of Object.entries(drafts)) {
      if (!(d.undone ?? []).includes(n)) continue;
      let x = d;
      while (x.h.future.length && (x.undone?.[0] ?? 0) <= n) x = forward(x);
      drafts[k] = x;
    }
    return { drafts };
  });
}

/** Whether undo and redo have anything to do across the drafts under `keys`. */
export function useDraftsUndo(keys: string[]) {
  const can = useDrafts((s) => {
    let u = false;
    let r = false;
    for (const k of keys) {
      const d = s.drafts[k];
      if (!d) continue;
      u ||= H.canUndo(d.h);
      r ||= H.canRedo(d.h);
    }
    return (u ? 1 : 0) + (r ? 2 : 0);
  });
  const joined = keys.join("\n");
  // biome-ignore lint/correctness/useExhaustiveDependencies: `joined` stands for the keys
  return useMemo(
    () => ({
      undo: () => undoDrafts(keys),
      redo: () => redoDrafts(keys),
      canUndo: (can & 1) > 0,
      canRedo: (can & 2) > 0,
    }),
    [joined, can],
  );
}

/** A file's draft to edit outside its screen (a move that isn't open). */
export interface DraftEdit {
  key: string;
  /** What the file holds, when its draft isn't made yet. */
  saved: unknown;
  write: (value: unknown) => Promise<unknown>;
  next: (present: unknown) => unknown;
}

/**
 * Edits several files' drafts as one undo step (a joint renamed in the body, the scene and every
 * move). Drafts not made yet start from what their file holds. Nothing is written until Save.
 */
export function recordTogether(edits: DraftEdit[]) {
  const n = ++lastStep;
  shared = n;
  try {
    useDrafts.setState((s) => {
      const drafts = { ...s.drafts };
      for (const e of edits) {
        const d: Draft = drafts[e.key] ?? {
          h: H.initial<unknown>(e.saved),
          synced: e.saved,
          write: e.write,
        };
        const settled = d.h.start ? edited(d, H.settle(d.h)) : d;
        const next = e.next(settled.h.present);
        drafts[e.key] = edited(settled, H.record(settled.h, next));
      }
      return { drafts };
    });
  } finally {
    shared = null;
  }
}

/** Replaces what a draft shows without an undo step (a slow answer for the step just made). */
export function adoptDraft(key: string, value: unknown) {
  update(key, (d) => ({ ...d, h: H.adopt(d.h, value) }));
}

function update(key: string, fn: (d: Draft) => Draft) {
  useDrafts.setState((s) => {
    const d = s.drafts[key];
    return d ? { drafts: { ...s.drafts, [key]: fn(d) } } : s;
  });
}

export type Next<T> = T | ((present: T) => T);
const resolve = <T>(next: Next<T>, present: T): T =>
  typeof next === "function" ? (next as (p: T) => T)(present) : next;

export interface DraftKit<T> extends H.HistoryKit<T> {
  /** The draft differs from the file. */
  dirty: boolean;
  /** Writes the draft to the file. */
  save: () => Promise<void>;
}

/**
 * A file's draft with undo: like `useHistory`, kept in the shared store under `key`. The file's
 * own changes (the agent's) come in under the edits here (`fileChanged`), once a drag has ended.
 */
export function useDraft<T>(
  key: string,
  saved: T,
  write: (value: T) => Promise<unknown>,
): DraftKit<T> {
  const stored = useDrafts((s) => s.drafts[key]);
  const writeRef = useRef(write);
  writeRef.current = write;
  const savedRef = useRef(saved);
  savedRef.current = saved;
  // Made on the first edit; until then the file is the draft.
  const ensure = useCallback(() => {
    if (useDrafts.getState().drafts[key]) return;
    const s = savedRef.current;
    useDrafts.setState((x) => ({
      drafts: {
        ...x.drafts,
        [key]: {
          h: H.initial<unknown>(s),
          synced: s,
          write: (v) => writeRef.current(v as T),
        },
      },
    }));
  }, [key]);
  useEffect(() => {
    update(key, (d) => ({ ...d, write: (v) => writeRef.current(v as T) }));
  }, [key]);
  const dragging = Boolean(stored?.h.start);
  useEffect(() => {
    if (!dragging) update(key, (d) => fileChanged(d, saved));
  }, [key, saved, dragging]);

  const actions = useMemo(() => {
    const step = (fn: (h: H.History<T>) => H.History<T>) => {
      ensure();
      update(key, (d) => edited(d, fn(d.h as H.History<T>) as H.History<unknown>));
    };
    return {
      record: (next: Next<T>, options?: { merge?: string }) =>
        step((h) => H.record(h, resolve(next, h.present), options)),
      preview: (next: Next<T>) => step((h) => H.preview(h, resolve(next, h.present))),
      settle: () => step(H.settle),
      undo: () => undoDrafts([key]),
      redo: () => redoDrafts([key]),
      adopt: (present: T) => step((h) => H.adopt(h, present)),
      reset: (present: T) => {
        ensure();
        update(key, (d) => ({ ...d, h: H.initial(present), steps: [], undone: [] }));
      },
      save: () => saveDraft(key),
    };
  }, [key, ensure]);

  const h = (stored?.h ?? H.initial(saved)) as H.History<T>;
  return {
    present: h.present,
    ...actions,
    canUndo: H.canUndo(h),
    canRedo: H.canRedo(h),
    dragging,
    dirty: stored ? dirty(stored) : false,
  };
}

async function saveDraft(key: string) {
  const d = useDrafts.getState().drafts[key];
  if (!d || !dirty(d)) return;
  const value = d.h.present;
  // The file holds this from here on, so what comes back while it is written is read against it.
  update(key, (x) => ({ ...x, synced: value }));
  try {
    await d.write(value);
  } catch (e) {
    update(key, (x) => (x.synced === value ? { ...x, synced: d.synced } : x));
    throw e;
  }
}

/**
 * Work that isn't in a draft yet, under `key` (`project/character/...`): while `keep` is set it
 * counts as unsaved, and Save runs it before writing the files.
 */
export function usePending(key: string, keep: (() => Promise<unknown>) | null) {
  const ref = useRef(keep);
  ref.current = keep;
  const on = keep !== null;
  useEffect(() => {
    if (!on) return;
    useDrafts.setState((s) => ({
      pending: { ...s.pending, [key]: async () => ref.current?.() },
    }));
    return () =>
      useDrafts.setState((s) => {
        const { [key]: _, ...rest } = s.pending;
        return { pending: rest };
      });
  }, [key, on]);
}

/** Whether any file of the character (`project/character`) has unsaved edits. */
export function useUnsaved(prefix: string) {
  return useDrafts(
    (s) =>
      Object.keys(s.pending).some((k) => k.startsWith(`${prefix}/`)) ||
      Object.entries(s.drafts).some(([k, d]) => k.startsWith(`${prefix}/`) && dirty(d)),
  );
}

export const useSaving = () => useDrafts((s) => s.saving);

/** Writes every changed file of the character; a failure is shown and the rest still save. */
export async function saveAll(prefix: string) {
  if (useDrafts.getState().saving) return;
  useDrafts.setState({ saving: true });
  try {
    for (const [k, keep] of Object.entries(useDrafts.getState().pending)) {
      if (!k.startsWith(`${prefix}/`)) continue;
      try {
        await keep();
      } catch (e) {
        toast.error((e as Error).message);
      }
    }
    const keys = Object.keys(useDrafts.getState().drafts).filter((k) => k.startsWith(`${prefix}/`));
    for (const k of keys) {
      try {
        await saveDraft(k);
      } catch (e) {
        toast.error((e as Error).message);
      }
    }
  } finally {
    useDrafts.setState({ saving: false });
  }
}

/** What a file's draft holds now (`undefined` before its first edit). */
export function draftNow(key: string): unknown {
  return useDrafts.getState().drafts[key]?.h.present;
}

/** Forgets a file's draft (the file was deleted). */
export function dropDraft(key: string) {
  useDrafts.setState((s) => {
    const { [key]: _, ...rest } = s.drafts;
    return { drafts: rest };
  });
}
