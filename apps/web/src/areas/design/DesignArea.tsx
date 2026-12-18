import { type ReactNode, useEffect } from "react";
import { useDirection, useDocs, useProjectId } from "@/data/project";
import { AreaHeader, Skeleton } from "@/kit";
import { BookOpen, FileText, LayoutGrid, ScrollText } from "@/kit/icons";
import { useApp } from "@/stores/app";
import { OpenTabs } from "../shared/OpenTabs";
import { routeTabs } from "../shared/routeTabs";
import { DesignBoardView } from "./DesignBoard";
import { DocPage } from "./DocPage";
import { Docs } from "./Docs";
import { parseRoute } from "./model";
import { Page } from "./Page";
import { Rules } from "./Rules";

/** Design's open docs, per project (`doc:<id>`), each a tab beside the fixed ones. */
const useDesignTabs = routeTabs("mosim.design.open");

/** Where the home was last left (a stop of the page), to come back to it. */
let lastHome: string[] = [];

/**
 * Design (area `design`): what the game is. Home is the game's page (`#/design`, a stop at
 * `#/design/<stop>`); beside it Docs (`#/design/docs`, a folder at `#/design/docs/<folder>`), Rules (`#/design/rules`) and the game
 * board (`#/design/board`). A doc opens in a tab of its own: `#/design/doc/<doc id>`.
 */
export default function DesignArea() {
  const path = useApp((s) => s.route.path);
  const project = useProjectId();
  const navigate = useApp((s) => s.navigate);
  const route = parseRoute(path);
  const pathKey = path.join("/");
  const doc = route.page === "doc" ? route.id : undefined;
  const home = route.page === "home";
  useEffect(() => {
    const p = pathKey ? pathKey.split("/") : [];
    if (home) lastHome = p;
    else if (project && doc) useDesignTabs.getState().add(project, { key: `doc:${doc}`, path: p });
  }, [project, home, doc, pathKey]);

  if (route.page === "doc") return <DocPage id={route.id} />;
  if (route.page === "board") return <DesignBoardView />;
  if (route.page === "home") return <Page stop={route.stop} />;
  return (
    <>
      <DesignTop />
      {route.page === "docs" ? (
        <Docs
          folder={route.folder}
          onFolder={(f) => navigate("design", f ? ["docs", f] : ["docs"])}
          onOpen={(id) => navigate("design", ["doc", ...id.split("/")])}
        />
      ) : (
        <main className="min-h-0 min-w-0 flex-1 overflow-auto">
          <RulesTab />
        </main>
      )}
    </>
  );
}

function RulesTab() {
  const direction = useDirection();
  if (!direction) return <Skeleton lines={6} className="p-8" />;
  return (
    <div className="px-7 pt-5 pb-10">
      <Rules cards={direction.cards.filter((c) => c.rule)} all={direction.cards} />
    </div>
  );
}

/** Design's top row: Home, Docs, Rules and The game board, then a tab for each doc opened. */
export function DesignTop({ actions }: { actions?: ReactNode }) {
  const path = useApp((s) => s.route.path);
  const navigate = useApp((s) => s.navigate);
  const project = useProjectId();
  const docs = useDocs();
  const stored = useDesignTabs((s) => (project ? s.open[project] : undefined)) ?? [];
  const tabs = stored.filter((t) => t.key.startsWith("doc:"));
  const route = parseRoute(path);
  const open = route.page === "doc" ? `doc:${route.id}` : undefined;
  const label = (key: string) => {
    const id = key.slice("doc:".length);
    return docs?.find((d) => d.id === id)?.title ?? id;
  };
  const close = (key: string) => {
    if (!project) return;
    const i = tabs.findIndex((t) => t.key === key);
    useDesignTabs.getState().remove(project, key);
    if (key !== open) return;
    const next = tabs[i + 1] ?? tabs[i - 1];
    navigate("design", next && next.key !== key ? next.path : lastHome);
  };
  const fixed = [
    { page: "docs", label: "Docs", icon: BookOpen, drag: "file:docs" },
    { page: "rules", label: "Rules", icon: ScrollText, drag: undefined },
    { page: "board", label: "The game board", icon: LayoutGrid, drag: "file:.mosim/design/board" },
  ] as const;
  return (
    <AreaHeader
      tabs={
        <OpenTabs
          label="Design tabs"
          home={route.page === "home"}
          onHome={() => navigate("design", lastHome)}
          tabs={[
            ...fixed.map((f) => ({
              key: f.page,
              label: f.label,
              icon: f.icon,
              on: route.page === f.page,
              onClick: () => navigate("design", [f.page]),
              drag: f.drag,
            })),
            ...tabs.map((t) => ({
              key: t.key,
              label: label(t.key),
              title: label(t.key),
              icon: FileText,
              on: t.key === open,
              onClick: () => navigate("design", t.path),
              onClose: () => close(t.key),
              drag: t.key,
            })),
          ]}
        />
      }
      actions={actions}
    />
  );
}
