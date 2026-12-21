import { useEffect, useState } from "react";
import { useIntake, useProjectId, useStudy } from "@/data/project";
import { AreaHeader, Button, Skeleton } from "@/kit";
import { ArrowLeft, GamepadIcon, Search, Send } from "@/kit/icons";
import { useApp } from "@/stores/app";
import { CopyStep } from "../game/start/Copy";
import { ToolsNeeded } from "../game/start/Tools";
import { OpenTabs } from "../shared/OpenTabs";
import { routeTabs } from "../shared/routeTabs";
import { BringPrompt, StudyBar } from "./BringPrompt";
import { GamePage } from "./GamePage";
import { Home } from "./Home";
import { Library } from "./library/Library";
import { allPath, parseRoute } from "./model";
import { Lightbox } from "./parts";

/** Study's open tabs, per project: each game opened from the home keeps a tab (key: its id). */
const useStudyTabs = routeTabs("daichi.study.tabs");

/**
 * The Study area (route `study`, `docs/plans/study.md`): taking other games apart. Your games
 * (`#/study`) and Bring a game (`#/study/bring`), each game opened as a tab beside them: one page
 * to scroll (`#/study/game/<game>`) and everything it has (`#/study/game/<game>/all`). Each job
 * starts a fresh study agent on the side; the pages fill in as it learns.
 */
export default function StudyArea() {
  const intake = useIntake();
  const study = useStudy();
  const projectId = useProjectId();
  const path = useApp((s) => s.route.path);
  const navigate = useApp((s) => s.navigate);
  const [toolsOpen, setToolsOpen] = useState(false);
  const tabs = useStudyTabs((s) => (projectId ? s.open[projectId] : undefined)) ?? [];
  const games = study?.games;
  let route = parseRoute(path);
  if (route.page === "home" && games?.length === 0 && !intake?.study) route = { page: "bring" };
  const asked = route.page === "game" || route.page === "all" ? route.game : undefined;
  // A part of a game (the app fetched from its store page) opens as the game.
  const card = asked
    ? games?.find((g) => g.id === asked || g.parts.some((p) => p.id === asked))
    : undefined;
  if ((route.page === "game" || route.page === "all") && games && !card) route = { page: "home" };
  const openKey = card?.id;

  // What's opened gets its tab, which remembers the page it's on.
  const pathKey = path.join("/");
  useEffect(() => {
    if (projectId && openKey)
      useStudyTabs.getState().add(projectId, { key: openKey, path: pathKey.split("/") });
  }, [projectId, openKey, pathKey]);
  // A deleted game's tab goes with it.
  useEffect(() => {
    if (!projectId || !games) return;
    for (const t of useStudyTabs.getState().open[projectId] ?? [])
      if (!games.some((g) => g.id === t.key)) useStudyTabs.getState().remove(projectId, t.key);
  }, [projectId, games]);

  if (intake === undefined || study === undefined) return <Skeleton lines={6} className="p-8" />;
  if (intake === null || study === null) return null;

  const closeTab = (key: string) => {
    if (!projectId) return;
    const i = tabs.findIndex((t) => t.key === key);
    useStudyTabs.getState().remove(projectId, key);
    if (key !== openKey) return;
    const next = tabs[i + 1] ?? tabs[i - 1];
    navigate("study", next && next.key !== key ? next.path : []);
  };
  const toBring = () => {
    navigate("study", ["game", card?.id ?? "", "bring"]);
    document.getElementById("s-bring")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <AreaHeader
        tabs={
          <OpenTabs
            label="Open games"
            home={!openKey}
            onHome={() => navigate("study", [])}
            tabs={tabs.map((t) => ({
              key: t.key,
              label: games?.find((g) => g.id === t.key)?.name ?? t.key,
              icon: GamepadIcon,
              on: t.key === openKey,
              onClick: () => navigate("study", t.path),
              onClose: () => closeTab(t.key),
              drag: `study:${t.key}`,
            }))}
          />
        }
        actions={
          <>
            <ToolsNeeded intake={intake} open={toolsOpen} onOpenChange={setToolsOpen} />
            {route.page === "game" && card ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={Search}
                  onClick={() => navigate("study", allPath(card.id))}
                >
                  See all
                </Button>
                <Button size="sm" variant="primary" icon={Send} onClick={toBring}>
                  Bring to my game
                </Button>
              </>
            ) : route.page === "all" && card ? (
              <Button
                size="sm"
                variant="ghost"
                icon={ArrowLeft}
                onClick={() => navigate("study", ["game", card.id])}
              >
                Back to the page
              </Button>
            ) : null}
          </>
        }
      />
      {route.page === "game" && card ? (
        <GamePage key={card.id} card={card} intake={intake} section={route.section} />
      ) : route.page === "all" && card ? (
        <Library
          key={card.id}
          game={card.id}
          stamp={card.stamp}
          {...(route.kind ? { kind: route.kind } : {})}
          {...(route.item ? { item: route.item } : {})}
        />
      ) : route.page === "bring" ? (
        <BringPrompt />
      ) : route.page === "ours" ? (
        <div className="min-h-0 flex-1 overflow-auto">
          <CopyStep intake={intake} onProceed={() => navigate("design", [])} />
        </div>
      ) : (
        <>
          <Home study={study} intake={intake} onTools={() => setToolsOpen(true)} />
          <StudyBar />
        </>
      )}
      <Lightbox />
    </div>
  );
}
