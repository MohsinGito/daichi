import { toast } from "sonner";
import { rpc } from "@/data/core";
import { useApp } from "@/stores/app";

/** In the desktop app, false when another window already shows `root` (and has been focused). */
async function claimWindow(root: string): Promise<boolean> {
  return (await window.daichi?.showProject(root)) ?? true;
}

/** Opens another window with no project (desktop), or another tab (browser). */
export function openNewWindow() {
  if (window.daichi) void window.daichi.newWindow();
  else window.open(window.location.pathname, "_blank", "noopener");
}

/** Opens a project folder in the core and makes it current. */
export function useOpenProject() {
  const setProject = useApp((s) => s.setProject);
  const setOpenDialog = useApp((s) => s.setOpenProjectDialog);
  const setOpening = useApp((s) => s.setOpening);
  return async (path: string) => {
    if (useApp.getState().opening) return undefined;
    setOpening(path);
    try {
      const summary = await rpc("project.open", { path });
      setOpenDialog(false);
      if (await claimWindow(summary.root)) setProject(summary.id, summary.root);
      return summary;
    } catch (error) {
      toast.error((error as Error).message);
      return undefined;
    } finally {
      setOpening(null);
    }
  };
}

/**
 * Makes a folder a Daichi project (Direction cards, agent files) and opens it. `engine` is what the
 * user picked where the folder doesn't show one (`engine.use` takes the same).
 */
export function useInitProject() {
  const setProject = useApp((s) => s.setProject);
  const setOpenDialog = useApp((s) => s.setOpenProjectDialog);
  const setOpening = useApp((s) => s.setOpening);
  return async (path: string, engine: string | null) => {
    if (useApp.getState().opening) return undefined;
    setOpening(path);
    try {
      const summary = await rpc("project.init", { path, name: null, engine });
      setOpenDialog(false);
      if (await claimWindow(summary.root)) setProject(summary.id, summary.root);
      toast.success(`${summary.config.name} is ready`, {
        description: "Direction cards and agent skills were added.",
      });
      return summary;
    } catch (error) {
      toast.error((error as Error).message);
      return undefined;
    } finally {
      setOpening(null);
    }
  };
}
