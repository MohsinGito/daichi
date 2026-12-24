import type { TreeNode } from "@daichi/kit/messages";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { usePartPush, useProjectId } from "@/data/project";
import { useRpc } from "@/data/queries";
import { useDock } from "@/dock/store";
import { useApp } from "@/stores/app";
import { lineOf, type Site } from "./site";

/** Where the code sets the values of a thing it made, kept up to date with every edit. */
export function useSite(node: TreeNode | undefined): Site {
  const project = useProjectId();
  const client = useQueryClient();
  const line = lineOf(node);
  const { data } = useRpc("code.site", project && line ? { project, site: line } : null);
  // Any edit may be in that line: typed, dragged, undone, or an agent's.
  usePartPush("edits", () => void client.invalidateQueries({ queryKey: ["code.site"] }));
  return useMemo(
    () => ({
      line,
      values: line && !data ? undefined : (data?.info?.props ?? {}),
      owner: data?.info?.site.var,
    }),
    [line, data],
  );
}

/** Writes to the agent in the dock; the user reads it and sends it. */
export function useAsk(): (text: string) => void {
  const setDraft = useDock((s) => s.setDraft);
  const toggleDock = useApp((s) => s.toggleDock);
  return (text) => {
    setDraft(text);
    toggleDock(true);
  };
}
