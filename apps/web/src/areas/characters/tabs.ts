import { routeTabs } from "../shared/routeTabs";

/*
 * Animation's open tabs, per project: each of the project's characters opened from the home keeps
 * a tab beside it (like Studio's), remembering the view it was last on (Scene, Animate…). Reference
 * rigs and demos aren't the project's, so they open in place with Back and get no tab.
 * A tab's key is the character id.
 */
export const useAnimTabs = routeTabs("mosim.animation.tabs");

/** The tab a route path belongs to; undefined on the home (lists, reference rigs, demos, requests). */
export function tabKey(path: readonly string[], ref: string, demos: string): string | undefined {
  const [id] = path;
  return id && id !== ref && id !== demos ? id : undefined;
}
