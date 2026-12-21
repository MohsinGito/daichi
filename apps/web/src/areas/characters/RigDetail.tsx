import { useEffect } from "react";
import { useProjectId } from "@/data/project";
import type { CharacterEntry } from "@/generated/CharacterEntry";
import { Badge, Button, IconButton } from "@/kit";
import { Redo2, Undo2 } from "@/kit/icons";
import { useUndoTop } from "@/lib/history";
import { useApp } from "@/stores/app";
import { AnimateTab } from "./animate/AnimateTab";
import type { CharacterMode } from "./animate/Studio";
import { BarParts } from "./bar";
import { saveAll, useSaving, useUnsaved } from "./drafts";
import { SceneTab } from "./scene/SceneTab";

/** `[id, "moves", name?]` is Animate; anything else (`pose`, old `layers`, `scene`…) is Build. */
function modeOf(segment: string | undefined): CharacterMode {
  return segment === "moves" || segment === "animate" ? "animate" : "build";
}

/**
 * A rigged character (doc 19): one row over the canvas (the view's own controls, the open move's
 * transport, undo and Save) and a list on the left, with Build | Animate at its top. Build makes the
 * character (its joints with their pieces, and its layers over the master painting, in the rest
 * pose every move starts from); Animate lists the moves over the same joints and opens one (the
 * last one open) with its timeline. All of it edits the same drafts, so a change shows everywhere
 * at once; one Save writes them.
 */
export function RigDetail({ entry }: { entry: CharacterEntry }) {
  const path = useApp((s) => s.route.path);
  const navigate = useApp((s) => s.navigate);
  const mode = modeOf(path[1]);
  const setMode = (m: CharacterMode) =>
    navigate("characters", [entry.id, m === "animate" ? "moves" : "pose"]);
  const select = useApp((s) => s.select);
  // A move selects itself (and its range); Build is about the character.
  useEffect(() => {
    if (mode === "animate") return;
    select({
      ref: `character:${entry.id}`,
      label: entry.id,
      detail: "pose",
      section: "animation",
      context:
        "the pose: its pieces placed over the master painting (`scene.json`), its outfits, where each joint sits on the drawing (`joints[].at`, `tip`) and the default turn and shift every move starts from (`stance` in body.json)",
    });
  }, [mode, entry.id, select]);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <BarParts.Provider value={{ actions: <EditBar entry={entry} /> }}>
        {mode === "animate" ? (
          <AnimateTab id={entry.id} onMode={setMode} />
        ) : (
          <SceneTab id={entry.id} onMode={setMode} />
        )}
      </BarParts.Provider>
    </div>
  );
}

/**
 * Top right: undo and redo for the tab on screen, and Save while any of the character's files has
 * unsaved edits (nothing is written before; Mod+S saves too) or "Saved".
 */
function EditBar({ entry }: { entry: CharacterEntry }) {
  const id = entry.id;
  const project = useProjectId();
  const prefix = `${project}/${id}`;
  const unsaved = useUnsaved(prefix);
  const saving = useSaving();
  const top = useUndoTop();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "s")
        return;
      e.preventDefault();
      void saveAll(prefix);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prefix]);
  return (
    <div className="flex items-center gap-1">
      <IconButton
        icon={Undo2}
        label="Undo"
        shortcut="Mod+Z"
        disabled={!top.canUndo}
        onClick={top.undo}
      />
      <IconButton
        icon={Redo2}
        label="Redo"
        shortcut="Shift+Mod+Z"
        disabled={!top.canRedo}
        onClick={top.redo}
      />
      {unsaved || saving ? (
        <Button
          size="sm"
          variant="primary"
          className="ml-1"
          loading={saving}
          onClick={() => void saveAll(prefix)}
        >
          Save
        </Button>
      ) : (
        <Badge className="ml-1">Saved</Badge>
      )}
      <GameCopyBadge entry={entry} />
    </div>
  );
}
/** Where the game's copy stands: made from the character as it is, or catching up. */
function GameCopyBadge({ entry }: { entry: CharacterEntry }) {
  if (!entry.registered) return null;
  const where = entry.shippedPath ?? "";
  switch (entry.gameCopy) {
    case "behind":
      return (
        <Badge tone="info" className="ml-1" title={`Updating ${where} with the latest moves`}>
          Updating game
        </Badge>
      );
    default:
      return (
        <Badge tone="ok" className="ml-1" title={where}>
          In game
        </Badge>
      );
  }
}
