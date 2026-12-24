import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { rpc } from "@/data/core";
import { useConfigs, useContent, useProject, useProjectId } from "@/data/project";
import {
  AreaBar,
  Badge,
  Button,
  Dialog,
  FloatBar,
  FloatDivider,
  Handle,
  IconButton,
  Menu,
  Pane,
  PanelHead,
  PanelToggle,
  Resizable,
  SearchInput,
  Segmented,
  Split,
  Tabs,
} from "@/kit";
import {
  AlertTriangle,
  Box,
  ChevronDown,
  Clapperboard,
  ColumnsIcon as Columns,
  ExternalLink,
  FileCog,
  Folder,
  LayoutGrid,
  MonitorIcon as Monitor,
  Play,
  RotateCcw,
  SquareTerminal,
  X,
  Zap,
} from "@/kit/icons";
import { cn } from "@/lib/utils";
import { NewMark, useHasNew } from "@/news";
import { useApp } from "@/stores/app";
import { type GameSession, useGame } from "@/stores/game";
import { usePlay } from "@/stores/play";
import { useAskBack, useOpenRequest } from "../shared/TaskAsks";
import { type KitStart, KitView } from "../ui/KitView";
import { ActionsPanel } from "./actions/ActionsPanel";
import {
  Console,
  ContentBrowser,
  type ContentTab,
  countBadge,
  inPlay,
  isContentTab,
  LintList,
  useScenarios,
} from "./Bottom";
import { ConfigsPanel } from "./configs/ConfigsPanel";
import { ConfigsStage } from "./configs/ConfigsStage";
import { CompareTransport } from "./configs/SideBySide";
import { pickScope } from "./configs/scope";
import { endCompare, resetTuning, SESSION, useTune } from "./configs/store";
import { UnsavedBar } from "./configs/UnsavedBar";
import { DevicesPanel } from "./devices/DevicesPanel";
import { DevicesView } from "./devices/DevicesView";
import { DevicePicker, GameTransport, GameView, useGameDevice } from "./GameView";
import { ContentDrawer, sectionLabel } from "./Library";
import { LiveInspector } from "./LiveInspector";
import {
  madeByCode,
  type Session,
  sendLink,
  targetOf,
  useDevUrl,
  useLink,
  usePlayParams,
} from "./link";
import { playScenarioInGame, useStartServer } from "./RunState";
import {
  SceneHierarchy,
  SceneInspector,
  SceneOptions,
  SceneView,
  useSceneKeys,
  useSelectNode,
} from "./SceneEditor";
import { scenarioName } from "./scenarios/model";
import { KnobPanel, ScenarioInspector } from "./scenarios/ScenarioInspector";
import { ScenarioList } from "./scenarios/ScenarioList";
import { inputsOf, useScenarioPick } from "./scenarios/store";

type View = "scene" | "game" | "split";
const VIEWS: View[] = ["scene", "game", "split"];
/**
 * Scene view, Game view and Split (doc 05). Play stays mounted across areas. The views,
 * hierarchy and inspector are the standard ones (`SceneEditor`, `GameView`) every tab shares.
 * The Game view's left side has three tabs: Scenarios (where the game starts: its own start or a
 * Scenario), Configs (the knobs, doc 18), Actions (the game's buttons: "Give coins", "Clear
 * save") and Devices (the game on many screens at once). The inspector follows that tab.
 */
export default function PlayArea() {
  const route = useApp((s) => s.route);
  const navigate = useApp((s) => s.navigate);
  const select = useApp((s) => s.select);
  const project = useProject();
  const projectId = useProjectId();
  const content = useContent();
  const devUrl = useDevUrl();
  const { device, zoom, safeOn } = useGameDevice();
  const playParams = usePlayParams();
  const play = usePlay();
  const newScenarios = useHasNew("scenario");
  const newKnobs = useHasNew("knob");
  const newActions = useHasNew("action");
  // The Game view's left side holds them: its switch and its closed panel point the way there.
  const newInGame = newScenarios || newKnobs || newActions;
  const link = useLink();
  const scene = link.find((x) => x.id === "scene");
  const view: View = VIEWS.includes(route.path[0] as View) ? (route.path[0] as View) : "game";
  const gameSession: GameSession = "game";
  const game = link.find((x) => x.id === gameSession);
  const items = content ?? [];
  const editable = items.filter((i) => ["scene", "actor", "ui"].includes(i.kind) && inPlay(i));
  const ref = route.path[1] ?? editable.find((i) => i.kind === "scene")?.ref ?? editable[0]?.ref;
  const target = targetOf(ref);
  const scenarios = useScenarios();
  const showScene = view === "scene" || view === "split";
  // The Game view's Devices side shows the game on every device instead of the one game.
  const devicesOn = view === "game" && play.side === "devices";
  const showGame = (view === "game" && !devicesOn) || view === "split";
  // Where the game starts: a Scenario (the `scenario` param) or, without one, its own start. The
  // game runs it when it isn't on it yet (a new pick, a game that started over).
  const scenarioId = route.area === "play" ? route.params.scenario : undefined;
  const scenarioOpen = scenarios.find((s) => s.id === scenarioId);
  const scenarioPath = scenarioOpen?.path;
  const gameConnected = !!game?.connected;
  const scenarioOn = useGame((s) => s.on.game);
  // Why the Scenario the game opened on isn't there (it threw, took too long, or isn't a file).
  const opened = game?.opened;
  const openFailed =
    opened?.id === scenarioOn && opened && !opened.ok ? (opened.reason ?? "") : undefined;
  const { start: startServer } = useStartServer();
  const replayScenario = useCallback(() => {
    if (!projectId || !scenarioId) return;
    useTune.getState().set({ run: null, lastScenario: scenarioId });
    usePlay.getState().setPlaying(true);
    playScenarioInGame(scenarioId, "game", inputsOf(scenarioPath), scenarioOpen?.quickJump);
  }, [projectId, scenarioId, scenarioPath, scenarioOpen?.quickJump]);
  useEffect(() => {
    if (showGame && scenarioId && scenarioOn !== scenarioId) replayScenario();
  }, [showGame, scenarioId, scenarioOn, replayScenario]);
  const playFrom = (id: string | null) => {
    useScenarioPick.getState().setPick(null);
    if (projectId) endCompare(projectId);
    // Picking where to start plays it: the game starts if it isn't running yet.
    if (!play.playing) {
      usePlay.getState().setPlaying(true);
      startServer();
    }
    const { scenario: _, ...rest } = route.params;
    if (id) {
      navigate("play", [view === "split" ? "split" : "game"], {
        ...rest,
        scenario: id,
      });
      return;
    }
    // The start: a game on a Scenario starts over.
    if (scenarioOn) useGame.getState().reload("game", null);
    navigate("play", [view === "split" ? "split" : "game"], rest);
  };
  // Old and new side by side take the game's place: its own frame steps aside meanwhile.
  const compareRun = useTune((s) => s.run);
  const comparing = compareRun !== null;
  // A moment's link (`moment:<id>`) starts the game from a Scenario that plays it, with its
  // effects showing.
  const askedMoment = route.area === "play" ? route.params.moment : undefined;
  useEffect(() => {
    if (!askedMoment) return;
    const plays = scenarios.find((s) => s.trace?.moments.includes(askedMoment));
    if (!plays) return;
    useScenarioPick.getState().setPick(`moment:${askedMoment}`);
    usePlay.getState().setSide("scenarios");
    const { moment: _, ...rest } = route.params;
    navigate("play", ["game"], { ...rest, scenario: plays.id });
  }, [askedMoment, scenarios, route.params, navigate]);
  // A newly opened setting (a ref, the dock) shows in Configs; coming back to Play keeps the tab.
  const knobParam = route.area === "play" ? route.params.knob : undefined;
  const shownKnob = useRef<string>(undefined);
  useEffect(() => {
    if (!knobParam || knobParam === shownKnob.current) return;
    shownKnob.current = knobParam;
    usePlay.getState().setSide("settings");
  }, [knobParam]);
  const side = play.side;
  const visible = route.area === "play";
  const request = useOpenRequest("play", "brush");
  const askBack = useAskBack();
  useEffect(() => {
    if (view === "scene" || view === "game") usePlay.getState().setTab(view);
  }, [view]);
  // Links can ask for a bottom tab (`bottom=screens`) or the kit's tokens and slices (`kit=1`).
  const askedBottom = route.params.bottom;
  useEffect(() => {
    if (askedBottom && ["scenes", "actors", "screens", "kits", "lint"].includes(askedBottom))
      usePlay.getState().setBottom(askedBottom as "scenes");
  }, [askedBottom]);
  const kitOpen = visible && route.params.kit === "1";
  // The tab (and slice) the kit opens on: Kits › Colors, Text styles, Fonts, a slice.
  const kitStart: KitStart = {
    ...(route.params.kitTab ? { tab: route.params.kitTab as KitStart["tab"] } : {}),
    ...(route.params.kitSlice ? { slice: route.params.kitSlice } : {}),
  };
  const setKitOpen = (open: boolean, start?: KitStart) => {
    const { kit: _, kitTab: _t, kitSlice: _s, ...rest } = route.params;
    navigate(
      "play",
      route.path,
      open
        ? {
            ...rest,
            kit: "1",
            ...(start?.tab ? { kitTab: start.tab } : {}),
            ...(start?.slice ? { kitSlice: start.slice } : {}),
          }
        : rest,
    );
  };
  // Gameplay left the file list (Scenarios are in the Game view's list).
  useEffect(() => {
    if ((play.bottom as string) === "gameplay") play.setBottom("scenes");
  }, [play.bottom, play.setBottom]);
  // A screen's states (empty, full, …): the Scene view shows the one picked.
  const stateNames =
    (target?.mode === "layout" ? items.find((i) => i.ref === ref)?.states : undefined) ?? [];
  const stateName =
    playParams.state && stateNames.includes(playParams.state)
      ? playParams.state
      : (stateNames[0] ?? "default");

  const send = useCallback(
    (session: string | undefined, msg: Parameters<typeof sendLink>[2]) => {
      if (projectId) void sendLink(projectId, session, msg);
    },
    [projectId],
  );

  // Canvas sync (selection, tool, snap, grid) is the shared Scene view's (SharedScene); mute and
  // pausing while hidden are the shared game's (SharedGame).

  // The selected node, from whichever session the hierarchy shows.
  const treeSession = showScene ? scene : game;
  const node = treeSession?.tree.find((n) => n.id === play.selected);
  const source = node && "file" in node.source ? node.source : undefined;
  // An object made by plain game code (doc 25), not a site group.
  const codeNode = node && madeByCode(node) ? node : undefined;
  // Only while Play is in view: it stays mounted, and another area's selection is that area's.
  const inView = route.area === "play";
  const configs = useConfigs();
  const knobPath = route.area === "play" ? route.params.knob : undefined;
  const openKnob = configs?.files
    .flatMap((f) => f.knobs)
    .find((k) => `${k.config}.${k.path}` === knobPath);
  const scenarioPick = useScenarioPick((p) => p.pick);
  // Unsaved knob changes and old and new side by side belong to where they were made: leaving
  // the tab, the Scenario, the knob or Play puts the game back on the saved values.
  const configFiles = useRef(configs?.files ?? []);
  configFiles.current = configs?.files ?? [];
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the place changes.
  useEffect(() => {
    if (projectId) resetTuning(projectId, SESSION, configFiles.current);
  }, [projectId, side, view, scenarioId, knobPath, visible]);
  useEffect(() => {
    if (!inView) return;
    // Actions: the dock's agent adds or changes the game's action buttons.
    if (view === "game" && side === "actions") {
      select({
        ref: "",
        label: "Actions",
        context:
          "Play › Actions: the game's action buttons, files in `.daichi/actions/<group>/<id>.action.ts` (the daichi-test skill).",
        section: "play",
      });
      return;
    }
    if (devicesOn) {
      select({
        ref: "",
        label: "Devices",
        context:
          "Play › Devices: the game side by side on each screen size it lists (project.json `devices`), with layout problems per device.",
        section: "play",
      });
      return;
    }
    // Scenarios: an opened moment or effect goes to the feel agent, else the Scenario the game
    // starts from.
    if (showGame && side === "scenarios" && scenarioOpen) {
      const [kind, a = ""] = (scenarioPick ?? "").split(":");
      if (kind === "moment" || kind === "effect")
        select({ ref: `moment:${a}`, label: a, section: "feel" });
      else
        select({
          ref: `scenario:${scenarioOpen.id}`,
          label: scenarioName(scenarioOpen),
        });
      return;
    }
    // An open knob is what the dock works on: its config agent tunes it.
    if (openKnob) {
      select({
        ref: `config:${openKnob.config}.${openKnob.path}`,
        label: openKnob.name,
        section: "config",
      });
      return;
    }
    if (!target) return;
    select({
      ref: ref ?? "",
      label: node ? `${target.id} · ${node.name}` : target.id,
      ...(source ? { detail: `${source.file}${source.pointer}` } : {}),
    });
  }, [
    inView,
    ref,
    target,
    node,
    source,
    select,
    openKnob,
    showGame,
    side,
    scenarioPick,
    scenarioOpen,
    view,
    devicesOn,
  ]);

  const selectNode = useSelectNode(showScene ? "scene" : gameSession);

  const openRef = (r: string, nodeId?: string | null) => {
    if (r.startsWith("style:")) {
      setKitOpen(true, { tab: "text" });
      return;
    }
    // Opening something always leaves the kit dialog: it would cover the Scene view.
    const { kit: _, ...params } = route.params;
    navigate("play", [view === "split" ? "split" : "scene", r], params);
    play.setSelected(nodeId ?? null);
    if (nodeId) setTimeout(() => send("scene", { type: "select", id: nodeId }), 1500);
  };

  // Undo/redo while Play has focus; tool keys while the Scene view shows.
  useSceneKeys(visible, showScene);

  const [contentQuery, setContentQuery] = useState("");
  // The Content tab reopens on the kind last shown.
  const [lastContent, setLastContent] = useState<ContentTab>("scenes");
  const inContent = isContentTab(play.bottom);
  const bottom = play.bottom;
  useEffect(() => {
    if (isContentTab(play.bottom)) setLastContent(play.bottom);
  }, [play.bottom]);

  if (!project || !projectId) return null;
  const lintCount = (showScene ? scene : game)?.lint.length ?? 0;
  const go = (v: View) => navigate("play", [v, ...(ref ? [ref] : [])], route.params);
  const live = play.playing;

  const header = (
    <header
      className={cn(
        "relative flex h-11 shrink-0 items-center gap-2 border-b border-line bg-bg pr-3 pl-2.5",
        live && "border-accent/25 bg-linear-to-b from-accent/7 to-bg",
      )}
    >
      <Segmented
        label="View"
        value={view}
        onChange={go}
        options={[
          {
            value: "scene",
            label: (
              <>
                <Box aria-hidden /> Scene
              </>
            ),
          },
          {
            value: "game",
            label: (
              <>
                <Play aria-hidden /> Game
                {newInGame && view !== "game" ? <NewMark /> : null}
              </>
            ),
          },
        ]}
      />
      {/* The Game view's unsaved changes are saved from its inspector. */}
      {showScene ? <SceneOptions /> : null}
      {/* The transport sits in the space left in the middle of the bar. The Scene's server runs
          on its own in the background, so the Scene shows no transport. */}
      <div className="flex min-w-0 flex-1 justify-center">
        {view === "scene" ? null : comparing && view !== "split" ? (
          <CompareTransport run={compareRun} />
        ) : (
          <GameTransport session={gameSession} />
        )}
      </div>
      <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1.5 bg-inherit">
        {(showGame || (target && !devicesOn)) && device ? <DevicePicker /> : null}
        {devicesOn ? null : (
          <Menu
            trigger={
              <Button size="sm" variant="ghost" className="text-fg">
                {view === "split" ? (
                  <Columns aria-hidden className="text-faint" />
                ) : (
                  <Monitor aria-hidden className="text-faint" />
                )}
                <span>{view === "split" ? "Side by side" : "Single"}</span>
                <ChevronDown aria-hidden className="size-3 text-faint" />
              </Button>
            }
            items={[
              {
                label: "Single",
                icon: Monitor,
                onSelect: () => {
                  if (view === "split") go("game");
                },
              },
              {
                label: "Side by side",
                icon: Columns,
                onSelect: () => go("split"),
              },
            ]}
          />
        )}
      </div>
    </header>
  );

  // Configs show the knobs of what's open: the selected object's actor, else the open actor,
  // scene or screen, else the scene the game runs.
  const scope = pickScope({
    showScene,
    ref,
    title: editable.find((i) => i.ref === ref)?.title ?? undefined,
    session: treeSession,
    selected: play.selected,
  });

  // The Game view's left side has tabs: Scenarios, Configs, Actions. Other views show the outliner.
  const tabbed = view === "game";
  const shownSide = tabbed ? side : "outliner";
  const sideTabs = tabbed ? (
    <Tabs
      size="sm"
      value={side}
      onChange={play.setSide}
      tabs={[
        {
          value: "scenarios",
          label: "Scenarios",
          icon: Clapperboard,
          badge: newScenarios ? <NewMark /> : undefined,
        },
        {
          value: "settings",
          label: "Configs",
          icon: FileCog,
          badge: newKnobs ? <NewMark /> : undefined,
        },
        {
          value: "actions",
          label: "Actions",
          icon: Zap,
          badge: newActions ? <NewMark /> : undefined,
        },
        { value: "devices", label: "Devices", icon: LayoutGrid },
      ]}
    />
  ) : (
    <span className="text-xs font-semibold text-fg">Outliner</span>
  );

  const outliner =
    shownSide === "devices" ? (
      <DevicesPanel tabs={sideTabs} />
    ) : shownSide === "actions" ? (
      <ActionsPanel tabs={sideTabs} session={game} />
    ) : shownSide === "scenarios" ? (
      <ScenarioList
        tabs={sideTabs}
        selected={scenarioId}
        playing={play.playing && gameConnected ? scenarioOn : null}
        onSelect={(id) => playFrom(id)}
        onEdit={(id) => openRef(`scenario:${id}`)}
      />
    ) : shownSide === "settings" ? (
      <ConfigsPanel tabs={sideTabs} scope={scope} session={game} selected={knobPath} />
    ) : (
      <div className="flex h-full min-h-0 flex-col">
        <PanelHead
          className={tabbed ? "pl-1.5" : ""}
          actions={
            !showScene && game?.connected ? (
              <Badge tone="accent" className="h-4">
                live
              </Badge>
            ) : null
          }
        >
          {sideTabs}
        </PanelHead>
        <div className="min-h-0 flex-1 p-1">
          <SceneHierarchy
            session={showScene ? "scene" : gameSession}
            current={ref}
            onOpenRef={(r) => openRef(r)}
          />
        </div>
      </div>
    );

  // The inspector follows the left tab: the Scenario the game starts from, the open setting, or
  // what's picked in the game.
  const inspector =
    shownSide === "scenarios" && scenarioOpen ? (
      <WithUnsaved session={game}>
        <ScenarioInspector
          scenario={scenarioOpen}
          session={game}
          onReplay={replayScenario}
          onSelect={(id) => playFrom(id)}
        />
      </WithUnsaved>
    ) : shownSide === "settings" ? (
      <WithUnsaved session={game}>
        <KnobPanel path={knobPath} scenario={undefined} session={game} />
      </WithUnsaved>
    ) : (
      <div className="flex h-full min-h-0 flex-col bg-bg">
        <PanelHead title="Inspector" />
        <div className="min-h-0 flex-1 overflow-auto">
          {showScene && target ? (
            <SceneInspector target={ref} device={device} onOpenRef={(r) => openRef(r)} />
          ) : showGame ? (
            <LiveInspector
              projectId={projectId}
              session={game}
              node={node}
              codeNode={codeNode}
              onOpenRef={(r, id) => openRef(r, id)}
            />
          ) : null}
        </div>
      </div>
    );

  return (
    <>
      {header}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <Split className="min-h-0 flex-1">
          {play.panels.hierarchy ? (
            <>
              <Pane
                id="play.side"
                defaultSize="360px"
                minSize="360px"
                maxSize="560px"
                className="overflow-hidden"
              >
                {outliner}
              </Pane>
              <Handle />
            </>
          ) : null}
          <Pane id="play.main" minSize="320px" className="min-w-0">
            <div className="flex h-full min-h-0 min-w-0 flex-col">
              <div className="relative flex min-h-0 min-w-0 flex-1 flex-row">
                <ConfigsStage session={game} game={showGame && view !== "split"} />
                {showScene ? (
                  <SceneView
                    owner="play"
                    active={visible && showScene}
                    target={target ? ref : undefined}
                    device={device}
                    state={target?.mode === "layout" ? stateName : playParams.state}
                    safeOn={safeOn}
                    zoom={zoom}
                    className={view === "split" ? "border-r border-line" : ""}
                  />
                ) : null}
                <GameView
                  owner="play"
                  session={gameSession}
                  tab="game"
                  active={visible && showGame && !(comparing && view !== "split")}
                  className={showGame ? "" : "hidden"}
                  selected={showGame && !showScene ? play.selected : null}
                  tools={
                    <>
                      {/* No editing here: the Game and Scenarios tabs only play. Things are moved
                          in the Scene tab, which opens a Scenario to edit too. */}
                      <JumpTo session={game} onOpen={(r) => openRef(r)} />
                    </>
                  }
                  banner={
                    view !== "split" && play.playing && scenarioOn && gameConnected ? (
                      <ScenarioBanner
                        name={scenarioName(
                          scenarios.find((s) => s.id === scenarioOn) ?? {
                            id: scenarioOn,
                          },
                        )}
                        failed={openFailed}
                        onReplay={() => useGame.getState().reload()}
                        onStart={() => playFrom(null)}
                      />
                    ) : null
                  }
                />
                {devicesOn ? <DevicesView devUrl={devUrl} /> : null}
                <PanelToggle
                  side="left"
                  name="the outliner"
                  open={play.panels.hierarchy}
                  dot={newInGame && view === "game"}
                  onToggle={() => play.togglePanel("hierarchy")}
                  className="z-20"
                />
                <PanelToggle
                  side="right"
                  name="the inspector"
                  open={play.panels.inspector}
                  onToggle={() => play.togglePanel("inspector")}
                  className="z-20"
                />
                <PanelToggle
                  side="bottom"
                  name="the bottom panel"
                  open={play.panels.bottom}
                  onToggle={() => play.togglePanel("bottom")}
                  className="z-20"
                />
              </div>
              {play.panels.bottom ? (
                <Resizable
                  id="play.bottom"
                  edge="top"
                  size={224}
                  min={120}
                  max={640}
                  className="flex flex-col border-t border-line bg-bg"
                >
                  <PanelHead className="pl-1.5">
                    <Tabs
                      size="sm"
                      value={inContent ? "content" : bottom}
                      onChange={(t) => play.setBottom(t === "content" ? lastContent : t)}
                      tabs={[
                        { value: "content", label: "Content", icon: Folder },
                        {
                          value: "console",
                          label: "Console",
                          icon: SquareTerminal,
                          badge: countBadge(
                            game?.logs.filter((l) => l.level === "error").length,
                            "bad",
                          ),
                        },
                        {
                          value: "lint",
                          label: "Problems",
                          icon: AlertTriangle,
                          badge: countBadge(lintCount, "warn"),
                        },
                      ]}
                    />
                    {isContentTab(play.bottom) ? (
                      <SearchInput
                        value={contentQuery}
                        onChange={setContentQuery}
                        placeholder={`Search ${sectionLabel(play.bottom).toLowerCase()}`}
                        className="ml-auto w-48 min-w-24 shrink"
                      />
                    ) : null}
                  </PanelHead>
                  {isContentTab(play.bottom) ? (
                    <ContentDrawer section={play.bottom} onSection={play.setBottom}>
                      <ContentBrowser
                        tab={play.bottom}
                        query={contentQuery}
                        current={ref}
                        onOpen={(r) => openRef(r)}
                        onOpenKit={(start) => setKitOpen(true, start)}
                      />
                    </ContentDrawer>
                  ) : bottom === "console" ? (
                    <Console
                      session={game}
                      onClear={() =>
                        void rpc("link.clear", {
                          project: projectId,
                          session: gameSession,
                        })
                      }
                    />
                  ) : (
                    <LintList
                      issues={(showScene ? scene : game)?.lint ?? []}
                      tree={(showScene ? scene : game)?.tree}
                      onSelect={(id) => selectNode(id)}
                    />
                  )}
                </Resizable>
              ) : null}
            </div>
          </Pane>
          {play.panels.inspector && !devicesOn ? (
            <>
              <Handle />
              <Pane
                id="play.inspector"
                defaultSize="260px"
                minSize="240px"
                maxSize="520px"
                className="overflow-hidden"
              >
                {inspector}
              </Pane>
            </>
          ) : null}
        </Split>
        {request ? (
          // A release task's picture request opens over Play; Back (or Esc) returns to it.
          <div className="absolute inset-0 z-20 flex flex-col bg-bg">
            <AreaBar onBack={askBack} />
            {request}
          </div>
        ) : null}
      </div>
      <Dialog
        open={kitOpen}
        onOpenChange={setKitOpen}
        title={
          { text: "Text", colours: "Colors", fonts: "Fonts", slices: "Slices" }[
            kitStart.slice ? "slices" : (kitStart.tab ?? "text")
          ]
        }
        description="Part of the kit every screen builds from."
        className="w-[min(1100px,92vw)]"
      >
        <KitView
          key={`${kitStart.tab ?? ""}~${kitStart.slice ?? ""}`}
          start={kitStart}
          onOpenRef={(r) => openRef(r)}
        />
      </Dialog>
    </>
  );
}

/** An inspector with the unsaved changes' Save and Reset at its foot. */
function WithUnsaved({ session, children }: { session: Session | undefined; children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1">{children}</div>
      <UnsavedBar session={session} />
    </div>
  );
}

/**
 * Over the game while it plays from a Scenario: which one (or that it couldn't open), play it
 * again, or the game's start.
 */
function ScenarioBanner({
  name,
  failed,
  onReplay,
  onStart,
}: {
  name: string;
  /** Why it couldn't open. */
  failed: string | undefined;
  onReplay: () => void;
  onStart: () => void;
}) {
  return (
    <FloatBar className="static mx-auto min-w-0 gap-1.5 pl-2.5">
      {failed !== undefined ? (
        <AlertTriangle aria-hidden className="size-3.5 shrink-0 text-warn" />
      ) : (
        <Clapperboard aria-label="Scenario" className="size-3.5 shrink-0 text-iris-2" />
      )}
      {failed === undefined ? (
        <span className="max-w-40 min-w-0 truncate text-sm font-semibold text-fg">{name}</span>
      ) : (
        <span role="alert" className="flex min-w-0 items-baseline gap-1.5">
          <span className="max-w-60 truncate text-sm font-semibold text-fg">
            Couldn't open {name}
          </span>
          <span className="max-w-80 min-w-0 truncate text-xs text-muted" title={failed}>
            {failed}
          </span>
        </span>
      )}
      <FloatDivider />
      <IconButton
        size="sm"
        icon={RotateCcw}
        label={failed !== undefined ? "Try again" : "Play again"}
        onClick={onReplay}
      />
      <IconButton size="sm" icon={X} label="Back to the start" onClick={onStart} />
    </FloatBar>
  );
}

function JumpTo({
  session,
  onOpen,
}: {
  session: Session | undefined;
  onOpen: (ref: string) => void;
}) {
  const files = useContent();
  // Scene view opens scenes with a file of their own.
  const scene = files?.find((f) => f.kind === "scene" && f.id === session?.status?.scene)?.id;
  if (!scene) return null;
  return (
    <>
      <FloatDivider />
      <Menu
        align="start"
        trigger={<IconButton size="sm" icon={ExternalLink} label="Jump to Scene view" />}
        items={[{ label: `Scene · ${scene}`, onSelect: () => onOpen(`scene:${scene}`) }]}
      />
    </>
  );
}
