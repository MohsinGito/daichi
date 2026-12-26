/**
 * The names of the game's files. In the page a file is named from the folder Vite serves
 * (`/src/shop.screen.json`), as the game's own code names it; Daichi names it from the project's
 * folder (`/client/src/shop.screen.json`). `Link` is where one becomes the other.
 */
import type { RuntimeIssue } from "@daichi/runtime/content/dev";

/**
 * `folder`: where the page is in the project (`client/`, or empty). `project`: the project's folder
 * as the page's server serves it (`/@fs/home/me/game`), empty when that is the page's own folder.
 */
export function namesIn(folder: string, project: string) {
  /** Daichi's name for one of the page's content files. */
  const toDaichi = (file: string) => `/${folder}${file.slice(1)}`;
  return {
    toDaichi,
    /** The page's name for a content file Daichi names. */
    toPage: (file: string) =>
      file.startsWith(`/${folder}`) ? `/${file.slice(folder.length + 1)}` : file,
    /** An issue with its file as Daichi names it. */
    issue: (issue: RuntimeIssue): RuntimeIssue =>
      issue.file ? { ...issue, file: toDaichi(issue.file) } : issue,
    /** The project's file at a served URL (`client/src/Level.ts`), if it is one. */
    served: (url: string): string | undefined => {
      const path = decodeURI(url.replace(/^https?:\/\/[^/]+/, ""));
      if (!path.startsWith("/@fs/")) return folder + path.replace(/^\/+/, "");
      return project && path.startsWith(`${project}/`) ? path.slice(project.length + 1) : undefined;
    },
  };
}

/** What Daichi's Vite plugin wrote on the script that loads the link. */
const script =
  typeof document === "undefined"
    ? null
    : document.querySelector<HTMLScriptElement>("script[data-daichi-folder]");

export const names = namesIn(
  script?.dataset.daichiFolder ?? "",
  // This file is in the project's `.daichi/local/`.
  decodeURI(new URL(import.meta.url).pathname).split("/.daichi/local/")[0] ?? "",
);
