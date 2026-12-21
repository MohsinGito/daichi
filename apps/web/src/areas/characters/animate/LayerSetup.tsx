import { useCallback } from "react";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import { useApp } from "@/stores/app";
import { useDraft } from "../drafts";
import { type BodyKit, useBodyEdits } from "../rig/useBody";
import {
  bendJoints,
  clearMesh,
  meshSource,
  meshSources,
  pointCount,
  setBendJoints,
  setMeshOf,
} from "../scene/meshEdits";
import { PieceSections } from "../scene/SceneInspector";
import {
  type Change,
  flippedUpsideDown,
  normalTurn,
  type Scene,
  type ScenePiece,
  updatePiece,
} from "../scene/scene";

const NO_SCENE: Scene = { pieces: [], comments: [] };

/**
 * Build's panel for one picked layer, in Animate: the joint it moves with, where it sits, how it
 * bends and blends. These are the rest pose, so they change it in every move (Save writes them).
 * Its order is keyed in the move instead; Edit mesh opens Build.
 */
export function LayerSetup({ kit, name }: { kit: BodyKit; name: string }) {
  const project = useProjectId();
  const id = kit.id;
  const navigate = useApp((s) => s.navigate);
  const write = useCallback(
    async (next: Scene) => {
      if (project) await rpc("anim.scene.save", { project, id, scene: next });
    },
    [project, id],
  );
  const draft = useDraft<Scene>(`${project}/${id}/scene`, kit.anim?.scene ?? NO_SCENE, write);
  const bodyEdits = useBodyEdits(id);
  const body = bodyEdits.present;
  const piece = draft.present.pieces.find((p) => p.name === name);
  if (!piece) return null;
  const edit = (change: Change<ScenePiece>) => draft.record((s) => updatePiece(s, name, change));
  const bodyPiece = body?.pieces.find((p) => p.name === name);
  const meshPiece = body && bodyPiece ? meshSource(body, bodyPiece) : undefined;
  return (
    <PieceSections
      character={id}
      piece={piece}
      joint={piece.joint ?? bodyPiece?.joint}
      joints={body?.joints.map((j) => j.name) ?? []}
      onJoint={(joint) => edit({ joint })}
      onChange={edit}
      onLive={(change) => draft.preview((s) => updatePiece(s, name, change))}
      onBlend={(blend) => edit({ blend })}
      order={false}
      actions={{
        locked: piece.locked === true,
        mirrored: piece.flip === true,
        onTurn: (by) => edit({ rotate: normalTurn((piece.rotate ?? 0) + by) || undefined }),
        onMirror: () => edit({ flip: piece.flip ? undefined : true }),
        onFlip: () => edit(flippedUpsideDown(piece)),
        onStep: () => {},
        canForward: false,
        canBackward: false,
      }}
      bend={
        body && bodyPiece && meshPiece
          ? {
              joints: bendJoints(meshPiece),
              own: bodyPiece.joint,
              all: body.joints.map((j) => j.name),
              points: meshPiece.mesh ? pointCount(meshPiece.mesh) : null,
              editing: false,
              onJoints: (joints) =>
                bodyEdits.commitRemeshed(setBendJoints(body, bodyPiece.name, joints)),
              onEdit: () => navigate("characters", [id, "pose"]),
              onAuto: () => bodyEdits.commitRemeshed(clearMesh(body, meshPiece.name)),
              shared: bodyPiece.meshOf ?? null,
              sources: meshSources(body, bodyPiece.name),
              onShare: (from) => bodyEdits.commitRemeshed(setMeshOf(body, bodyPiece.name, from)),
              paint: null,
            }
          : undefined
      }
    />
  );
}
