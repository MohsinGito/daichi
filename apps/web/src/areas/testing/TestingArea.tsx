import { useEffect } from "react";
import { useProjectId, useTests } from "@/data/project";
import { AreaHeader, Skeleton } from "@/kit";
import { Bug } from "@/kit/icons";
import { useApp } from "@/stores/app";
import { OpenTabs } from "../shared/OpenTabs";
import { routeTabs } from "../shared/routeTabs";
import { Lightbox } from "../study/parts";
import { Home } from "./Home";
import { parseRoute, runDir, runName } from "./model";
import { RunPage } from "./RunPage";

/** Testing's open tabs, per project: each run opened from Home keeps a tab (key: its id). */
const useTestingTabs = routeTabs("daichi.testing.tabs");

/**
 * The Testing area (route `testing`, `docs/plans/testing-tab.md`): agents play the game, often
 * through the night, and the user reads what they found in the morning. Home (`#/testing`) asks
 * what to test and lists the runs; each run opens as a tab beside it (`#/testing/run/<id>`), one
 * page to scroll: its controls, its tests and what they found.
 */
export default function TestingArea() {
  const tests = useTests();
  const projectId = useProjectId();
  const path = useApp((s) => s.route.path);
  const navigate = useApp((s) => s.navigate);
  const tabs = useTestingTabs((s) => (projectId ? s.open[projectId] : undefined)) ?? [];
  const route = parseRoute(path);
  const run = route.page === "run" ? tests?.runs.find((r) => r.id === route.run) : undefined;
  const openKey = run?.id;
  const runs = tests?.runs;

  const pathKey = path.join("/");
  useEffect(() => {
    if (projectId && openKey)
      useTestingTabs.getState().add(projectId, { key: openKey, path: pathKey.split("/") });
  }, [projectId, openKey, pathKey]);
  // A run whose folder is gone takes its tab with it.
  useEffect(() => {
    if (!projectId || !runs) return;
    for (const t of useTestingTabs.getState().open[projectId] ?? [])
      if (!runs.some((r) => r.id === t.key)) useTestingTabs.getState().remove(projectId, t.key);
  }, [projectId, runs]);

  if (tests === undefined) return <Skeleton lines={6} className="p-8" />;

  const closeTab = (key: string) => {
    if (!projectId) return;
    const i = tabs.findIndex((t) => t.key === key);
    useTestingTabs.getState().remove(projectId, key);
    if (key !== openKey) return;
    const next = tabs[i + 1] ?? tabs[i - 1];
    navigate("testing", next && next.key !== key ? next.path : []);
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <AreaHeader
        tabs={
          <OpenTabs
            label="Open test runs"
            home={!openKey}
            onHome={() => navigate("testing", [])}
            tabs={tabs.map((t) => ({
              key: t.key,
              label: (() => {
                const r = tests.runs.find((x) => x.id === t.key);
                return r ? (runName(r) ?? "Naming the run…") : t.key;
              })(),
              icon: Bug,
              drag: `file:${runDir(t.key)}`,
              on: t.key === openKey,
              onClick: () => navigate("testing", t.path),
              onClose: () => closeTab(t.key),
            }))}
          />
        }
      />
      {run ? <RunPage key={run.id} run={run} /> : <Home tests={tests} />}
      <Lightbox />
    </div>
  );
}
