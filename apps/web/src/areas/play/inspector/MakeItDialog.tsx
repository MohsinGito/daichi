import type { Json } from "@daichi/runtime";
import { useState } from "react";
import { toast } from "sonner";
import { rpc } from "@/data/core";
import { Button, Dialog, Field, Input } from "@/kit";

/** A value in the code to turn into a plain one or a config. */
export interface MakeTarget {
  mode: "plain" | "config";
  site: string;
  prop: string;
  /** What the Inspector calls it. */
  label: string;
  /** The value the game shows now. */
  value: Json;
  /** The expression as written. */
  text: string;
  /** A name for the config and for the value in it, to start from. */
  config: string;
  path: string;
}

/** What a value the code works out becomes when it is written out. */
export const plainly = (value: Json | undefined) =>
  typeof value === "number" ? "a number" : "a plain value";

/** `src/scenes/Level.ts:2:14` → `level`. */
export function configIdOf(site: string): string {
  const file = site.replace(/:\d+:\d+$/, "");
  const stem = (file.split("/").pop() ?? file).replace(/\.[^.]+$/, "");
  return (
    stem
      .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "game"
  );
}

/**
 * "Make it a number" writes the value the game shows in place of what the code works out; "Make it
 * a config" adds a knob (doc 18) and points the code at it. Both are done at once, and one undo.
 */
export function MakeItDialog({
  project,
  target,
  onClose,
}: {
  project: string;
  target: MakeTarget;
  onClose: () => void;
}) {
  const [config, setConfig] = useState(target.config);
  const [path, setPath] = useState(target.path);
  const [busy, setBusy] = useState(false);
  const isConfig = target.mode === "config";
  const run = async () => {
    setBusy(true);
    try {
      const res = await rpc("code.rewrite", {
        project,
        site: target.site,
        prop: target.prop,
        value: target.value,
        ...(isConfig ? { config, path } : {}),
        draft: true,
      });
      toast.success(
        isConfig ? `${target.label} now comes from the config ${config}` : `Wrote ${res.wrote}`,
      );
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={
        isConfig ? `Make ${target.label} a config` : `Make ${target.label} ${plainly(target.value)}`
      }
      description={
        isConfig
          ? "Then you can change it in the Configs tab. No agent, one undo."
          : "Writes the value the game shows now in place of what the code works out. No agent, one undo."
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={busy || (isConfig && (!config || !path))}
            onClick={() => void run()}
          >
            {isConfig ? "Make it a config" : "Write it"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 p-4 text-xs">
        <p className="text-muted">
          In the code: <code className="selectable font-mono text-fg">{target.text}</code>
          {isConfig ? null : (
            <>
              {" → "}
              <code className="font-mono text-fg">{JSON.stringify(target.value)}</code>
            </>
          )}
        </p>
        {isConfig ? (
          <>
            <Field
              label="Config"
              hint="The one it goes in. A name that isn't there yet makes a new one."
            >
              <Input mono value={config} onChange={(e) => setConfig(e.target.value)} />
            </Field>
            <Field label="Name in it" hint="A dot puts it in a group.">
              <Input mono value={path} onChange={(e) => setPath(e.target.value)} />
            </Field>
          </>
        ) : null}
      </div>
    </Dialog>
  );
}
