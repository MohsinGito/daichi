import { toast } from "sonner";
import { rpc } from "@/data/core";

/**
 * Starts a fresh study session for one job (`message`), or to study everything when unset.
 * Every Study button gets its own session; replies in the dock go to the open one.
 */
export async function tellStudy(project: string | null, message?: string) {
  if (!project) return;
  try {
    await rpc("intake.study", { project, ...(message ? { message } : {}) });
  } catch (e) {
    toast.error((e as Error).message);
  }
}

/** How the agent is told about one game: its name and where its folder is. */
export function gameRef(game: { id: string; name: string }): string {
  return `${game.name} (\`.daichi/reference/${game.id}/\`)`;
}
