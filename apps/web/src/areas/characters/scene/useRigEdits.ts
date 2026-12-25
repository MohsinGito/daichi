import type { BodyFile } from "@daichi/runtime/rig";
import type { MoveFile } from "@daichi/runtime/tools/anim";
import { useEffect } from "react";
import { toast } from "sonner";
import { typing } from "@/areas/shared/canvas/CanvasViewport";
import { rpc } from "@/data/core";
import { useAnim, useProjectId } from "@/data/project";
import { partName as jointWords } from "../animate/words";
import { adoptDraft, type DraftEdit, draftNow, recordTogether, undoDrafts } from "../drafts";
import { useLibrary } from "../rig/assets";
import {
  deleteJoint,
  duplicateJoint,
  jointName,
  type Rigging,
  renameJoint,
  renameMatches,
  setParent,
  splitJoint,
} from "./jointEdits";
import { useJointView } from "./jointView";
import type { Scene } from "./scene";

/**
 * Joint edits that reach the body, the scene and every move as one undo step, the same in the rest
 * pose and in a move. `picked` is the joint picked on screen; `onPicked` follows a rename, delete
 * or copy.
 */
export function useRigEdits(
  id: string,
  picked: string | null,
  onPicked: (name: string | null) => void,
) {
  const project = useProjectId();
  const anim = useAnim(id);
  const library = useLibrary();
  const jointView = useJointView(id);
  const sceneKey = `${project}/${id}/scene`;
  const bodyKey = `${project}/${id}/body`;
  const moveKey = (name: string) => `${project}/${id}/move/${name}`;
  const moveEntries = () => (anim?.moves ?? []).filter((m) => !m.error && m.data);
  const templateOf = (b: BodyFile) =>
    library?.templates.find((t) => t.id === (b.template ?? "humanoid"));

  /** The character's files as edited now (unsaved edits included). */
  const rigging = (): Rigging | null => {
    const body = (draftNow(bodyKey) ?? anim?.body ?? null) as BodyFile | null;
    if (!body) return null;
    return {
      body,
      scene: (draftNow(sceneKey) ?? anim?.scene ?? null) as Scene | null,
      moves: Object.fromEntries(
        moveEntries().map((m) => [m.name, (draftNow(moveKey(m.name)) ?? m.data) as MoveFile]),
      ),
    };
  };

  /** Puts a joint edit in every file it changed, as one undo step; `remesh`: bendy pieces too. */
  const applyRig = (before: Rigging, after: Rigging, remesh = true) => {
    if (!project) return;
    const edits: DraftEdit[] = [];
    if (after.body !== before.body)
      edits.push({
        key: bodyKey,
        saved: anim?.body,
        write: (v) => rpc("anim.body.save", { project, id, body: v as never }),
        next: () => after.body,
      });
    if (after.scene && after.scene !== before.scene) {
      const s = after.scene;
      edits.push({
        key: sceneKey,
        saved: anim?.scene,
        write: (v) => rpc("anim.scene.save", { project, id, scene: v as Scene }),
        next: () => s,
      });
    }
    for (const m of moveEntries()) {
      const a = after.moves[m.name];
      if (!a || a === before.moves[m.name]) continue;
      edits.push({
        key: moveKey(m.name),
        saved: m.data,
        write: (v) => rpc("anim.move.save", { project, id, name: m.name, data: v as never }),
        next: () => a,
      });
    }
    if (!edits.length) return;
    recordTogether(edits);
    if (!remesh || after.body === before.body) return;
    rpc("anim.body.remesh", { project, id, body: after.body as never })
      .then((meshed) => {
        if (draftNow(bodyKey) === after.body) adoptDraft(bodyKey, meshed);
      })
      .catch((e: Error) => toast.error(e.message));
  };

  const rename = (from: string, typed: string) => {
    const r = rigging();
    if (!r) return;
    const to = jointName(
      typed,
      r.body.joints.map((j) => j.name).filter((n) => n !== from),
    );
    if (to === from) return;
    applyRig(r, renameJoint(r, from, to, templateOf(r.body)), false);
    for (const [has, set] of [
      [jointView.hidden, jointView.hide],
      [jointView.locked, jointView.lock],
    ] as const)
      if (has.has(from)) {
        set([from], false);
        set([to], true);
      }
    if (picked === from) onPicked(to);
  };

  /** Find and rename: every joint named with `find` gets `replace` in its place, as one step. */
  const renameAll = (find: string, replace: string) => {
    const r = rigging();
    if (!r) return 0;
    const { rigging: next, renamed } = renameMatches(r, find, replace, templateOf(r.body));
    if (!renamed.length) return 0;
    applyRig(r, next, false);
    for (const [has, set] of [
      [jointView.hidden, jointView.hide],
      [jointView.locked, jointView.lock],
    ] as const) {
      const was = renamed.filter(([from]) => has.has(from));
      if (!was.length) continue;
      set(
        was.map(([from]) => from),
        false,
      );
      set(
        was.map(([, to]) => to),
        true,
      );
    }
    const now = renamed.find(([from]) => from === picked);
    if (now) onPicked(now[1]);
    return renamed.length;
  };

  /** Deletes the joints and the layers (scene pieces) as one undo step. */
  const remove = (names: string[], layers: string[] = []) => {
    const r = rigging();
    if (!r) return;
    let out: Rigging = r;
    for (const name of names) {
      const next = deleteJoint(out, name, templateOf(out.body));
      if (typeof next === "string") {
        toast(next);
        break;
      }
      out = next;
    }
    if (layers.length && out.scene) {
      const gone = new Set(layers);
      out = {
        ...out,
        scene: { ...out.scene, pieces: out.scene.pieces.filter((p) => !gone.has(p.name)) },
      };
    }
    if (out === r) return;
    applyRig(r, out);
    if (picked && names.includes(picked)) onPicked(null);
    const count = names.length + layers.length;
    const what =
      count > 1 ? `${count} items` : names[0] ? jointWords(names[0]) : jointWords(layers[0] ?? "");
    toast(`Deleted ${what}`, {
      action: { label: "Undo", onClick: () => undoDrafts([sceneKey, bodyKey]) },
    });
  };

  const duplicate = (name: string) => {
    const r = rigging();
    const out = r ? duplicateJoint(r, name) : null;
    if (!r || !out) return;
    applyRig(r, out.rig);
    onPicked(out.copy);
  };

  const split = (name: string, count: number, shrink: boolean) => {
    const r = rigging();
    if (!r) return;
    const out = splitJoint(r.body, name, count, shrink);
    if (typeof out === "string") {
      toast(out);
      return;
    }
    applyRig(r, { ...r, body: out.body });
  };

  const parent = (name: string, to: string) => {
    const r = rigging();
    if (!r) return;
    const next = setParent(r.body, name, to);
    if (!next) {
      toast("A joint can't hang from one below it.");
      return;
    }
    applyRig(r, { ...r, body: next });
  };

  /** Changes joints' own settings that leave the meshes as they are (colour, what they follow). */
  const setJoints = (
    names: string[],
    change: { [K in keyof BodyFile["joints"][number]]?: BodyFile["joints"][number][K] | undefined },
  ) => {
    const r = rigging();
    if (!r) return;
    const on = new Set(names);
    const joints = r.body.joints.map((j) => {
      if (!on.has(j.name)) return j;
      const next: Record<string, unknown> = { ...j, ...change };
      for (const k of Object.keys(change)) if (next[k] === undefined) delete next[k];
      return next as unknown as typeof j;
    });
    applyRig(r, { ...r, body: { ...r.body, joints } }, false);
  };
  /** Gives joints a bone colour (the editor's only: the game never draws bones). */
  const recolor = (names: string[], color: string) => setJoints(names, { color });

  return {
    rigging,
    applyRig,
    rename,
    renameAll,
    remove,
    duplicate,
    split,
    parent,
    recolor,
    setJoints,
  };
}

/**
 * The picked joint's keys, the same in Build and Animate: Mod+D copies it, F2 starts renaming it in
 * the list. Off while nothing is picked.
 */
export function useJointKeys(
  picked: string | null,
  onDuplicate: (name: string) => void,
  onRename: (name: string) => void,
) {
  useEffect(() => {
    if (!picked) return;
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || e.altKey || e.shiftKey) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "d") onDuplicate(picked);
      else if (!mod && e.key === "F2") onRename(picked);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [picked, onDuplicate, onRename]);
}
