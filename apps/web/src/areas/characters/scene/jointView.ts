import { useMemo } from "react";
import { create } from "zustand";

/** What the show-and-pick switches cover on the canvas (others: hit boxes, masks, points). */
export type ViewKind = "bones" | "pictures" | "others";

interface Stored {
  hidden: string[];
  locked: string[];
  /** Kinds turned off: not drawn, or can't be picked on the canvas. */
  unshown: ViewKind[];
  unpickable: ViewKind[];
  /** Every bone's name shows on the canvas (else only the picked and hovered one's). */
  names: boolean;
  /** How joint editing behaves (see `JointView`). */
  edits: JointEditing;
}

/** How joint editing behaves, the same in Build and Animate. */
export interface JointEditing {
  /** A joint's Turn and Move numbers: from its parent, or on the stage. */
  measure: "parent" | "world";
  /** Turning or moving a joint leaves the joints below it where they are. */
  keepKids: boolean;
  /** Turn and Shift in the rest pose move only the bone; the pictures stay where they are drawn. */
  keepArt: boolean;
}

/**
 * Joints hidden or locked on screen, by character (like Spine's eye and lock on bones), and the
 * canvas switches: show and pick bones and pictures, and every name. Screen only: nothing is saved
 * and the game never sees it. Shared by Build and Animate.
 */
const useJointViews = create<Record<string, Stored>>(() => ({}));

export interface JointView {
  hidden: ReadonlySet<string>;
  locked: ReadonlySet<string>;
  /** Hides (or shows) the named joints. */
  hide: (names: string[], on: boolean) => void;
  lock: (names: string[], on: boolean) => void;
  /** Whether a kind is drawn, and whether it can be picked on the canvas. */
  shows: (kind: ViewKind) => boolean;
  picks: (kind: ViewKind) => boolean;
  setShow: (kind: ViewKind, on: boolean) => void;
  setPick: (kind: ViewKind, on: boolean) => void;
  names: boolean;
  setNames: (on: boolean) => void;
  edits: JointEditing;
  setEdits: (change: Partial<JointEditing>) => void;
}

const NONE: Stored = {
  hidden: [],
  locked: [],
  unshown: [],
  unpickable: [],
  names: false,
  edits: { measure: "parent", keepKids: false, keepArt: false },
};

export function useJointView(character: string): JointView {
  const v = useJointViews((s) => s[character] ?? NONE);
  return useMemo(() => {
    const change = (fn: (was: Stored) => Partial<Stored>) =>
      useJointViews.setState((s) => {
        const was = s[character] ?? NONE;
        return { [character]: { ...was, ...fn(was) } };
      });
    const set = <K extends "hidden" | "locked" | "unshown" | "unpickable">(
      kind: K,
      names: Stored[K],
      on: boolean,
    ) =>
      change((was) => {
        const next = new Set<string>(was[kind]);
        for (const n of names) {
          if (on) next.add(n);
          else next.delete(n);
        }
        return { [kind]: [...next] };
      });
    return {
      hidden: new Set(v.hidden),
      locked: new Set(v.locked),
      hide: (names, on) => set("hidden", names, on),
      lock: (names, on) => set("locked", names, on),
      shows: (kind) => !v.unshown.includes(kind),
      picks: (kind) => !v.unpickable.includes(kind),
      setShow: (kind, on) => set("unshown", [kind], !on),
      setPick: (kind, on) => set("unpickable", [kind], !on),
      names: v.names,
      setNames: (on) => change(() => ({ names: on })),
      edits: v.edits,
      setEdits: (c) => change((was) => ({ edits: { ...was.edits, ...c } })),
    };
  }, [character, v]);
}

/**
 * The piece under the pointer in a list (the joint tree, Layers): the canvas lights it. One at a
 * time, for the character on screen.
 */
export const useLitPiece = create<{ piece: string | null }>(() => ({ piece: null }));
export const litPiece = (piece: string | null) => useLitPiece.setState({ piece });
