import { useState } from "react";
import { dragRef } from "@/data/attach";
import { useDocs, useJourney, useProjectId } from "@/data/project";
import { useRpc } from "@/data/queries";
import type { DocEntry } from "@/generated/DocEntry";
import { EmptyState, Skeleton } from "@/kit";
import { useSeen } from "@/news";
import { useApp } from "@/stores/app";
import { DesignTop } from "./DesignArea";
import { DocEditor, type SaveState } from "./DocEditor";
import { StateLine } from "./StateLine";

const SAVED: Record<SaveState, string> = {
  saved: "Saved",
  saving: "Saving…",
  waiting: "Editing…",
};

/**
 * One doc (`#/design/doc/<doc id>`), in its own Design tab: a page with its words and pictures,
 * typed on like a word processor and saved as you go. A skin's doc is written by the Reskin tab,
 * so it reads here but doesn't change here.
 */
export function DocPage({ id }: { id: string }) {
  const docs = useDocs();
  const project = useProjectId();
  const doc = docs?.find((d) => d.id === id);
  useSeen("doc", id);
  return (
    <>
      <DesignTop />
      {!docs ? (
        <Skeleton lines={6} className="p-8" />
      ) : !doc || !project ? (
        <EmptyState title="This doc isn't here">It may have been renamed or removed.</EmptyState>
      ) : (
        <Doc key={doc.path} project={project} doc={doc} />
      )}
    </>
  );
}

function Doc({ project, doc }: { project: string; doc: DocEntry }) {
  const journey = useJourney();
  const navigate = useApp((s) => s.navigate);
  const file = useRpc("file.read", { project, path: doc.path });
  const [save, setSave] = useState<SaveState>("saved");
  const editable = doc.path.startsWith("docs/");
  // The thing of the game's page that names this doc says how far it is.
  const thing = journey?.stops.flatMap((s) => s.things).find((t) => t.doc?.id === doc.id);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        {...dragRef(`doc:${doc.id}`, doc.title)}
        className="flex shrink-0 items-center gap-3 border-b border-line px-5 py-2"
      >
        <h2 className="min-w-0 truncate text-md font-semibold text-fg">{doc.title}</h2>
        {thing ? <StateLine state={thing.state} /> : null}
        <span className="ml-auto shrink-0 text-xs text-faint">
          {editable ? SAVED[save] : "Written in Reskin"}
        </span>
      </div>
      {file.data ? (
        <DocEditor
          project={project}
          path={doc.path}
          text={file.data.text}
          editable={editable}
          onSaveState={setSave}
          onOpenDoc={(id) => navigate("design", ["doc", ...id.split("/")])}
        />
      ) : (
        <Skeleton lines={8} className="p-8" />
      )}
    </div>
  );
}
