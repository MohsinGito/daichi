import type { TreeNode } from "@daichi/kit/messages";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { usePartPush, useProject, useProjectId } from "@/data/project";
import { useRpc } from "@/data/queries";
import { useDock } from "@/dock/store";
import { useApp } from "@/stores/app";
import type { Session } from "../link";
import { inPlace, lineOf, placeOf, type Site } from "./site";

/**
 * Where the values of a thing are set that isn't from a content file, kept up to date with every
 * edit: the line of code that made it, or its place in one of the engine's own files.
 */
export function useSite(node: TreeNode | undefined, props: Session["props"] = null): Site {
  const project = useProjectId();
  const writes = !!useProject()?.engine.write;
  const client = useQueryClient();
  const line = lineOf(node);
  const { data } = useRpc("code.site", project && line ? { project, site: line } : null);
  // Any edit may be in that line: typed, dragged, undone, or an agent's.
  usePartPush("edits", () => void client.invalidateQueries({ queryKey: ["code.site"] }));
  const place = writes ? placeOf(node) : undefined;
  const fields = props && props.id === node?.id ? props.fields : undefined;
  return useMemo(
    () =>
      place
        ? inPlace(place, fields ?? [])
        : {
            line,
            values: line && !data ? undefined : (data?.info?.props ?? {}),
            owner: data?.info?.site.var,
          },
    [place, fields, line, data],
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
