import { type ReactNode, useEffect } from "react";
import { useDirection, useDocs, useProjectId } from "@/data/project";
import { AreaHeader, Skeleton } from "@/kit";
import { FileText, ScrollText } from "@/kit/icons";
import { useApp } from "@/stores/app";
import { OpenTabs } from "../shared/OpenTabs";
import { routeTabs } from "../shared/routeTabs";
import { DocView } from "./DocView";
import { Home } from "./Home";
import { MAIN, parseRoute } from "./model";
import { Rules } from "./Rules";

/** Design's open tabs, per project: a doc (`doc:<id>`, on its page or its board) or the rules. */
const useDesignTabs = routeTabs("daichi.design.open");

/** Where the home was last left (a folder), to come back to it. */
let lastHome: string[] = [];

/**
 * Design (area `design`): what the game is, as docs. Home shows the main design and the rules
 * first, then every doc as a card. A doc opens in a tab of its own, as its page or its part of
 * the game's one board; the rules open in a tab too.
 */
export default function DesignArea() {
  const path = useApp((s) => s.route.path);
  const project = useProjectId();
  const route = parseRoute(path);
  const pathKey = path.join("/");
  const key = route.page === "doc" ? `doc:${route.id}` : route.page === "rules" ? "rules" : null;
  useEffect(() => {
    const p = pathKey ? pathKey.split("/") : [];
    if (!key) lastHome = p;
    else if (project) useDesignTabs.getState().add(project, { key, path: p });
  }, [project, key, pathKey]);

  if (route.page === "doc") return <DocView id={route.id} view={route.view} />;
  if (route.page === "rules")
    return (
      <>
        <DesignTop />
        <main className="min-h-0 min-w-0 flex-1 overflow-auto">
          <RulesPage />
        </main>
      </>
    );
  return <Home folder={route.folder} />;
}

function RulesPage() {
  const direction = useDirection();
  if (!direction) return <Skeleton lines={6} className="p-8" />;
  return (
    <div className="px-7 pt-5 pb-10">
      <Rules cards={direction.cards.filter((c) => c.rule)} all={direction.cards} />
    </div>
  );
}

/** A doc's name in Design: the main design goes by that name. */
export function useDocTitle(): (id: string) => string {
  const docs = useDocs();
  return (id) => (id === MAIN ? "Main design" : (docs?.find((d) => d.id === id)?.title ?? id));
}

/** Design's top row: Home, then a tab for each doc opened and the rules. */
export function DesignTop({ actions }: { actions?: ReactNode }) {
  const path = useApp((s) => s.route.path);
  const navigate = useApp((s) => s.navigate);
  const project = useProjectId();
  const title = useDocTitle();
  const tabs = useDesignTabs((s) => (project ? s.open[project] : undefined)) ?? [];
  const route = parseRoute(path);
  const open = route.page === "doc" ? `doc:${route.id}` : route.page === "rules" ? "rules" : null;
  const label = (key: string) => (key === "rules" ? "Rules" : title(key.slice("doc:".length)));
  const close = (key: string) => {
    if (!project) return;
    const i = tabs.findIndex((t) => t.key === key);
    useDesignTabs.getState().remove(project, key);
    if (key !== open) return;
    const next = tabs[i + 1] ?? tabs[i - 1];
    navigate("design", next && next.key !== key ? next.path : lastHome);
  };
  return (
    <AreaHeader
      tabs={
        <OpenTabs
          label="Design tabs"
          home={route.page === "home"}
          onHome={() => navigate("design", lastHome)}
          tabs={tabs.map((t) => ({
            key: t.key,
            label: label(t.key),
            title: label(t.key),
            icon: t.key === "rules" ? ScrollText : FileText,
            on: t.key === open,
            onClick: () => navigate("design", t.path),
            onClose: () => close(t.key),
            drag: t.key === "rules" ? undefined : t.key,
          }))}
        />
      }
      actions={actions}
    />
  );
}
