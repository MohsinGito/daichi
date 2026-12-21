import { useEffect, useState } from "react";
import { Button, Dialog, Field, Input } from "@/kit";

/**
 * Asks how many frames to slide a loop by (minus goes back). Every key moves, and keys pushed off
 * one end come round to the other: a second walker steps out of sync with the first.
 */
export function ShiftLoopDialog({
  open,
  length,
  onClose,
  onShift,
}: {
  open: boolean;
  /** The loop's length in frames. */
  length: number;
  onClose: () => void;
  onShift: (by: number) => void;
}) {
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (open) setTyped(String(Math.round(length / 2)));
  }, [open, length]);
  const by = Math.round(Number(typed));
  const valid = typed.trim() !== "" && Number.isFinite(by) && by % length !== 0;
  const go = () => {
    if (!valid) return;
    onShift(by);
    onClose();
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title="Shift loop"
      description={`Every key slides; keys past frame ${length} come round to the start.`}
      footer={
        <>
          <Button size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" disabled={!valid} onClick={go}>
            Shift
          </Button>
        </>
      }
    >
      <div className="p-4">
        <Field label="Frames (minus goes back)" htmlFor="shift-loop-by">
          <Input
            id="shift-loop-by"
            autoFocus
            inputMode="numeric"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") go();
            }}
            className="w-28 font-mono"
          />
        </Field>
      </div>
    </Dialog>
  );
}
