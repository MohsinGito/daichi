import { useState } from "react";
import { toast } from "sonner";
import { rpc } from "@/data/core";
import { useProject, useProjectId } from "@/data/project";
import type { TestRun } from "@/generated/TestRun";
import { Button, confirmDelete, Dialog, IconButton, Input, Menu, type MenuItem } from "@/kit";
import { ArrowUpRight, FolderOpen, MoreHorizontal, Pencil, Square, Trash2 } from "@/kit/icons";
import { useApp } from "@/stores/app";
import { isActive, runDir, runName, runPath } from "./model";

/** Some agent of the run is at work, or its round is going (or paused). */
const working = (run: TestRun) =>
  !!run.going ||
  isActive(run.plan) ||
  isActive(run.sort) ||
  run.tests.some((t) => isActive(t.play)) ||
  run.fixes.some((f) => isActive(f.session));

/** A run's "…" menu, on its card and on its page: Open, Rename, Stop, Show in folder, Delete. */
export function RunMenu({ run, withOpen = false }: { run: TestRun; withOpen?: boolean }) {
  const projectId = useProjectId();
  const project = useProject();
  const navigate = useApp((s) => s.navigate);
  const [renaming, setRenaming] = useState(false);
  const name = runName(run) ?? "this run";
  const call = async (f: () => Promise<unknown>) => {
    try {
      await f();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const ref = projectId ? { project: projectId, run: run.id } : undefined;
  const remove = async () => {
    if (!ref) return;
    const yes = await confirmDelete({
      title: `Delete ${name}?`,
      description:
        "Its agents stop, and its tests, what they found and its fix plan are deleted. Fixes already made to the game stay.",
    });
    if (!yes) return;
    await call(async () => {
      await rpc("tests.delete", ref);
      navigate("testing", []);
    });
  };
  const items: MenuItem[] = [
    ...(withOpen
      ? [
          {
            label: "Open",
            icon: ArrowUpRight,
            onSelect: () => navigate("testing", runPath(run.id)),
          },
        ]
      : []),
    { label: "Rename", icon: Pencil, onSelect: () => setRenaming(true) },
    ...(working(run) && ref
      ? [{ label: "Stop", icon: Square, onSelect: () => void call(() => rpc("tests.stop", ref)) }]
      : []),
    ...(project && window.daichi
      ? [
          {
            label: "Show in folder",
            icon: FolderOpen,
            onSelect: () => void window.daichi?.reveal(`${project.root}/${runDir(run.id)}`),
          },
        ]
      : []),
    { label: "Delete", icon: Trash2, danger: true, onSelect: () => void remove() },
  ];
  return (
    <>
      <Menu trigger={<IconButton icon={MoreHorizontal} label="More" size="sm" />} items={items} />
      {renaming ? (
        <RenameDialog
          run={run}
          onClose={() => setRenaming(false)}
          onSave={(title) =>
            ref ? call(() => rpc("tests.rename", { ...ref, title })) : Promise.resolve()
          }
        />
      ) : null}
    </>
  );
}

function RenameDialog({
  run,
  onClose,
  onSave,
}: {
  run: TestRun;
  onClose: () => void;
  onSave: (title: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(runName(run) ?? "");
  const save = async () => {
    if (!title.trim()) return;
    await onSave(title.trim());
    onClose();
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Rename the run"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            Rename
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Name"
        />
      </form>
    </Dialog>
  );
}
