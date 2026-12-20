import { Rig } from "@mosim/runtime/rig";
import { useEffect, useMemo, useRef } from "react";
import { useProjectId } from "@/data/project";
import { Button, Spinner } from "@/kit";
import { fileUrl } from "@/lib/core";
import { useApp } from "@/stores/app";
import { CharacterBar, WithBar } from "../bar";
import { MoveWorkspace } from "../moves/MovesTab";
import { useWornOutfit } from "../outfits/worn";
import { RigStage } from "../rig/RigStage";
import { type BodyKit, useBody } from "../rig/useBody";
import { CharacterPanel, MovePicker, NewMoveField } from "./Studio";

/**
 * Animate (doc 19): one workspace for a rigged character's moves, in docked panels. The
 * moves (and joints) on the left, then the stage, the inspector and, under both, the timeline.
 * The rig comes from Build's pieces and joints. With no move open, the character stands on the
 * stage and the bottom offers a first move (or, until the rig is ready, points to Build).
 * Route: `[id, "moves", name?]`.
 */
export function AnimateTab({ id }: { id: string }) {
  const kit = useBody(id);
  const path = useApp((s) => s.route.path);
  const navigate = useApp((s) => s.navigate);
  const { anim, body, built, template } = kit;
  const ready = Boolean(body && body.pieces.length > 0 && built);
  const moves = anim?.moves ?? [];
  // The open move stays in mind, so coming back to Animate shows the same one.
  const lastMove = useRef<string | null>(null);
  if (path[1] === "moves" && path[2]) lastMove.current = path[2];
  // A remembered move that was since deleted falls back to the first one.
  const kept = moves.some((m) => m.name === lastMove.current) ? lastMove.current : null;
  const name = path[2] ?? kept ?? moves[0]?.name ?? null;
  const entry = moves.find((m) => m.name === name) ?? null;

  if (!anim || !template)
    return (
      <WithBar>
        <div className="grid flex-1 place-items-center">
          <Spinner />
        </div>
      </WithBar>
    );

  const side = (extra: {
    picked?: string[];
    onPick?: (names: string[]) => void;
    keyed?: Set<string>;
    piece?: string | null;
    onPickPiece?: (name: string | null) => void;
  }) => <CharacterPanel kit={kit} {...extra} />;
  const picker = (
    <MovePicker
      id={id}
      moves={moves}
      move={entry ? name : null}
      onMove={(n) => navigate("characters", [id, "moves", n])}
    />
  );

  return (
    <div className="relative flex min-h-0 flex-1 bg-bg">
      {entry && ready ? (
        <MoveWorkspace
          key={`${id}/${entry.name}`}
          kit={kit}
          entry={entry}
          side={side}
          picker={picker}
        />
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1">
          {side({})}
          <section className="flex min-w-0 flex-1 flex-col">
            <CharacterBar>{picker}</CharacterBar>
            <div className="relative min-h-0 flex-1 bg-bg-2">
              <StandingStill kit={kit} />
            </div>
            <div className="grid h-44 shrink-0 place-content-center justify-items-center gap-3 border-t border-line px-6 text-center">
              {ready ? (
                <>
                  <p className="text-sm text-muted">No moves yet. Name the first one:</p>
                  <NewMoveField
                    id={id}
                    taken={moves.map((m) => m.name)}
                    onCreated={(n) => navigate("characters", [id, "moves", n])}
                    className="w-80"
                  />
                </>
              ) : (
                <>
                  <p className="max-w-md text-sm text-muted">
                    Once the character's pieces and joints are in place in Build, its moves are made
                    here.
                  </p>
                  <Button variant="primary" onClick={() => navigate("characters", [id, "pose"])}>
                    Open Build
                  </Button>
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

/**
 * The character standing as Build made it, with no move open: the rig when it is ready, else the
 * main painting.
 */
function StandingStill({ kit }: { kit: BodyKit }) {
  const project = useProjectId();
  const { built, body, anim } = kit;
  const [outfit] = useWornOutfit(kit.id);
  const rig = useMemo(() => (built ? new Rig(built.rig) : null), [built]);
  useEffect(() => {
    rig?.wear(outfit ? [outfit] : []);
  }, [rig, outfit]);
  if (!rig || !built || !body?.pieces.length) {
    const master = anim?.scene?.reference ?? "master.png";
    return project ? (
      <img
        src={fileUrl(project, `.mosim/characters/${kit.id}/${master}`)}
        alt=""
        draggable={false}
        onError={(e) => {
          e.currentTarget.hidden = true;
        }}
        className="absolute inset-0 m-auto max-h-[80%] max-w-[80%] object-contain"
      />
    ) : null;
  }
  const size = body.canvas ?? [1024, 1024];
  const corner = built.toRig([0, size[1]]);
  return (
    <RigStage
      rig={rig}
      resolve={kit.resolve}
      pageSource={kit.pageSource}
      live={false}
      fitKey={kit.id}
      bounds={{ x: corner[0], y: corner[1], width: size[0], height: size[1] }}
      tick={() => {
        rig.pose();
        rig.update(0, "hold");
      }}
    />
  );
}
