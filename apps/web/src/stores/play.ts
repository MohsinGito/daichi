import { create } from "zustand";

/** Scene view tools (doc 05). */
export type PlayTool = "hand" | "move" | "rotate" | "scale" | "rect";

export interface Overlays {
  grid: boolean;
  safe: boolean;
  bounds: boolean;
  lint: boolean;
}

/**
 * The Game view's left side: the Scenarios it starts from, its Settings (configs), its Actions,
 * the Devices it's checked on.
 */
export type PlaySide = "scenarios" | "settings" | "actions" | "devices";

const SIDES: readonly PlaySide[] = ["scenarios", "settings", "actions", "devices"];
const BOTTOMS = ["scenes", "actors", "screens", "kits", "console", "lint"] as const;

/** Play's side panels, shown or hidden from the layout menu. */
export interface Panels {
  hierarchy: boolean;
  inspector: boolean;
  bottom: boolean;
}

interface PlayState {
  tool: PlayTool;
  /** 3D gizmo axes: the object's own or the world's. */
  space: "local" | "world";
  /** The grid's step by the unit it is counted in (`px`: 8); 0 is off. */
  snap: Record<string, number>;
  overlays: Overlays;
  /** The active node (an id from the link tree): the Inspector and canvas follow it. */
  selected: string | null;
  /** Every node selected in the Hierarchy, the active one included. */
  selection: string[];
  timescale: number;
  muted: boolean;
  stats: boolean;
  /** Pause the Game view while it isn't visible. */
  pauseHidden: boolean;
  /** The user pressed Play and not Pause since: the game keeps running while hidden. */
  playing: boolean;
  /** Pick is on: the next click in the running game selects what is there. */
  picking: boolean;
  setPicking: (on: boolean) => void;
  /** The Game view's left side tab. */
  side: PlaySide;
  setSide: (side: PlaySide) => void;
  /**
   * Bottom panel tab: a content kind, the console or lint.
   */
  bottom: (typeof BOTTOMS)[number];
  /** The open folder of each Content section (a content kind, audio or art). */
  folders: Partial<Record<string, string[]>>;
  setFolder: (section: string, at: string[]) => void;
  /** The Content shelf's tile width in pixels (its size slider). */
  tile: number;
  setTile: (tile: number) => void;
  panels: Panels;
  /** Where the floating Scene tools sit, from the canvas's top-left. */
  toolsAt: { x: number; y: number };
  /** The last of the Scene and Game tabs, for going back from Split or Grid. */
  tab: "scene" | "game";
  /** An actor being dragged from the content browser (the canvas takes the drop). */
  dragging: string | null;
  setDragging: (actor: string | null) => void;
  /** Bumped by Frame selection where Daichi frames it (a Scenario's stage). */
  frameTick: number;
  frameSelection: () => void;
  setTool: (tool: PlayTool) => void;
  setSpace: (space: "local" | "world") => void;
  setSnap: (unit: string, step: number) => void;
  toggleOverlay: (key: keyof Overlays) => void;
  /** Select one node; kept inside a multi-selection that already holds it. */
  setSelected: (id: string | null) => void;
  setSelection: (ids: string[], active: string | null) => void;
  setTimescale: (s: number) => void;
  setMuted: (m: boolean) => void;
  setStats: (s: boolean) => void;
  setPauseHidden: (p: boolean) => void;
  setPlaying: (p: boolean) => void;
  setBottom: (b: PlayState["bottom"]) => void;
  togglePanel: (key: keyof Panels) => void;
  setToolsAt: (at: { x: number; y: number }) => void;
  setTab: (tab: "scene" | "game") => void;
}

const KEY = "daichi.play";

function load(): Partial<PlayState> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<PlayState>;
  } catch {
    return {};
  }
}

function save(s: PlayState) {
  try {
    const { snap, overlays, stats, pauseHidden, muted, bottom, panels, toolsAt, tile, side } = s;
    localStorage.setItem(
      KEY,
      JSON.stringify({
        snap,
        overlays,
        stats,
        pauseHidden,
        muted,
        bottom,
        panels,
        toolsAt,
        tile,
        side,
      }),
    );
  } catch {
    // storage unavailable: settings last for this session
  }
}

const stored = typeof window === "undefined" ? {} : load();

export const usePlay = create<PlayState>()((set, get) => {
  const change = (patch: Partial<PlayState>) => {
    set(patch);
    save(get());
  };
  return {
    tool: "move",
    space: "world",
    snap: { ...stored.snap },
    overlays: { grid: true, safe: true, bounds: false, lint: true, ...stored.overlays },
    selected: null,
    selection: [],
    timescale: 1,
    muted: stored.muted ?? false,
    stats: stored.stats ?? false,
    pauseHidden: true,
    playing: false,
    picking: false,
    setPicking: (picking) => set({ picking }),
    side: SIDES.find((side) => side === stored.side) ?? "scenarios",
    setSide: (side) => change({ side }),
    bottom: BOTTOMS.find((tab) => tab === stored.bottom) ?? "scenes",
    folders: {},
    setFolder: (section, at) => set({ folders: { ...get().folders, [section]: at } }),
    tile: stored.tile ?? 132,
    setTile: (tile) => change({ tile }),
    panels: { hierarchy: true, inspector: true, bottom: true, ...stored.panels },
    toolsAt: stored.toolsAt ?? { x: 12, y: 12 },
    tab: "game",
    dragging: null,
    setDragging: (dragging) => set({ dragging }),
    frameTick: 0,
    frameSelection: () => set({ frameTick: get().frameTick + 1 }),
    setTool: (tool) => set({ tool }),
    setSpace: (space) => set({ space }),
    setSnap: (unit, step) => change({ snap: { ...get().snap, [unit]: step } }),
    toggleOverlay: (key) =>
      change({ overlays: { ...get().overlays, [key]: !get().overlays[key] } }),
    setSelected: (selected) =>
      set((s) => ({
        selected,
        selection: selected ? (s.selection.includes(selected) ? s.selection : [selected]) : [],
      })),
    setSelection: (selection, selected) => set({ selection, selected }),
    setTimescale: (timescale) => set({ timescale }),
    setMuted: (muted) => change({ muted }),
    setStats: (stats) => change({ stats }),
    setPauseHidden: (pauseHidden) => change({ pauseHidden }),
    setPlaying: (playing) => set({ playing }),
    setBottom: (bottom) => change({ bottom }),
    togglePanel: (key) => change({ panels: { ...get().panels, [key]: !get().panels[key] } }),
    setToolsAt: (toolsAt) => change({ toolsAt }),
    setTab: (tab) => set({ tab }),
  };
});
