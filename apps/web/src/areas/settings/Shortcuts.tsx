import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, Card, Kbd } from "@/kit";
import { RotateCcw } from "@/kit/icons";
import { ACTIONS, type ActionId, comboOf, reserved, useKeymap } from "@/stores/keymap";
import { Group, SettingRow } from "./common";

/** Fixed shortcuts: they follow the activity bar, the canvas, or text editing. */
const FIXED: [string, string, string][] = [
  ["Go to area 1–9", "Mod+1", "In activity bar order"],
  ["Send in a reply box", "Mod+Enter", "Dock, sessions, dialogs"],
  ["Play · tools", "Q W E R T", "Hand, move, rotate, scale, rect"],
  ["Play · local / world axes (3D)", "X", ""],
  ["Play · frame selection", "F", ""],
  ["Play · nudge", "Arrows", "Shift for 10 px"],
  ["Undo / redo an edit", "Mod+Z", "Mod+Shift+Z or Mod+Y to redo"],
  ["Character · rename the picked joint or layer", "F2", "Rest pose and Layers"],
  ["Character · duplicate the picked joint or layers", "Mod+D", "Rest pose and Layers"],
  ["Character · duplicate the picked keys", "Mod+D", "In a move: the copy starts the next frame"],
  ["Character · delete the picked joint", "Delete", "Rest pose, Joints tool"],
  [
    "Character · hang the picked joint from another",
    "P",
    "Rest pose, Joints tool: then click the joint",
  ],
  ["Character · keep the picked joints as a quick pick", "Alt+1–9", "Build and Animate"],
  ["Character · pick a quick pick again", "Shift+1–9", "Build and Animate"],
  ["Character · earlier / later pick", "Mod+[ Mod+]", "Build and Animate"],
  ["Character · Bend tool on the picked layer", "M", "Layers; in a move: bend it at this frame"],
  ["Character · remove the picked mesh points", "Delete", "Layers, Bend tool"],
  ["Character · brush smaller / bigger", "[ ]", "Bend tool: Weights, or in a move"],
  ["Character · paint the other way", "Alt+drag", "Bend tool, Weights: Add ↔ Remove"],
  ["Character · nudge the picked parts", "Arrows", "In a move; Shift for 10"],
  ["Character · a frame back / on", ", .", "In a move; arrows too with nothing picked"],
  ["Character · copy / paste a pose", "Mod+C Mod+V", "In a move, parts picked and no keys"],
  ["Character · copy / paste layers", "Mod+C Mod+V", "Layers, layers picked"],
  ["Character · key the picked parts", "K", "In a move: the tool's values and all that moved"],
  ["Character · go to start / end", "Home End", "In a move"],
  [
    "Character · picked layer back / forward",
    "[ ]",
    "In a move, keyed at this frame; Shift: all the way",
  ],
  ["Character · pick keys and poses", "Drag a box · Mod+click", "The timeline, in a move"],
  ["Character · pick the row, then everything", "Mod+A", "The timeline, in a move"],
  ["Character · slide later keys too", "Alt+drag", "The timeline, in a move"],
  ["Character · slide keys round the loop (Offset)", "Mod+Alt+drag", "The timeline, in a move"],
  ["Character · cut keys", "Mod+X", "The timeline, in a move"],
  ["Character · key every row shown", "Mod+Shift+L", "The timeline, in a move"],
  ["Character · copy keys by dragging", "Mod+Shift+drag", "The timeline, in a move"],
  ["Character · delete a key", "Double-click", "The timeline, in a move"],
  ["Character · loop part of a move", "Shift+drag the ruler", "The timeline, in a move"],
];

function Recorder({ id, onDone }: { id: ActionId; onDone: () => void }) {
  const bind = useKeymap((s) => s.bind);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") return onDone();
      const combo = comboOf(e);
      if (!combo) return;
      if (!combo.startsWith("Mod+") && !combo.startsWith("Alt+")) {
        toast.error("Use ⌘/Ctrl or Alt with a key, so typing never triggers it");
        return;
      }
      if (reserved(combo)) {
        toast.error(`${combo} is reserved`);
        return;
      }
      bind(id, combo);
      onDone();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [id, bind, onDone]);
  return <span className="animate-breathe text-xs text-accent">Press keys… (Esc cancels)</span>;
}

/** Shortcuts (doc 10): rebind the app-wide actions; the rest are listed. */
export function Shortcuts() {
  const { bindings, reset } = useKeymap();
  const [recording, setRecording] = useState<ActionId | null>(null);
  return (
    <>
      <Group
        title="Yours to change"
        description="Mod is ⌘ on macOS and Ctrl elsewhere. Click Change and press the new keys; a key taken from another action leaves that one unbound."
        actions={
          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => reset()}>
            Reset all
          </Button>
        }
      >
        <Card className="grid divide-y divide-line">
          {ACTIONS.map((a) => (
            <SettingRow key={a.id} title={a.title} hint={a.hint || undefined}>
              {recording === a.id ? (
                <Recorder id={a.id} onDone={() => setRecording(null)} />
              ) : bindings[a.id] ? (
                <Kbd>{bindings[a.id]}</Kbd>
              ) : (
                <span className="text-xs text-faint">Unbound</span>
              )}
              <Button size="sm" variant="outline" onClick={() => setRecording(a.id)}>
                Change
              </Button>
              {bindings[a.id] !== a.combo ? (
                <Button size="sm" variant="ghost" onClick={() => reset(a.id)}>
                  Reset
                </Button>
              ) : null}
            </SettingRow>
          ))}
        </Card>
      </Group>
      <Group
        title="Fixed"
        description="These follow the activity bar, the canvas and text editing."
      >
        <Card className="grid divide-y divide-line">
          {FIXED.map(([title, keys, hint]) => (
            <SettingRow key={title} title={title} hint={hint || undefined}>
              <Kbd>{keys}</Kbd>
            </SettingRow>
          ))}
        </Card>
      </Group>
    </>
  );
}
