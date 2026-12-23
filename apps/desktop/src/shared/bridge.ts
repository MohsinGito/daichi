/**
 * API exposed to the renderer as `window.daichi` by the preload script.
 * Keep it small: every member is attack surface for untrusted page content.
 */
export interface DaichiBridge {
  /** Base URL of the core sidecar, e.g. `http://127.0.0.1:51234`. */
  readonly coreUrl: string;
  /** Token the core requires on `/ws` and `/f` (`?token=`). */
  readonly coreToken: string;
  /** `process.platform` of the host. */
  readonly platform: string;
  /**
   * The project folder this window was opened for (a restored window, or New Window on a project).
   * `""` opens it empty; `undefined` means the main process has no say (use the last project).
   */
  readonly initialProject: string | undefined;
  /** Shows the native folder picker. Resolves to the chosen path, or `null` when cancelled. */
  pickFolder(): Promise<string | null>;
  /**
   * The absolute path of a file or folder dropped onto the page (`""` for one with no path on disk,
   * like a pasted screenshot).
   */
  pathForFile(file: File): string;
  /** Reveals a file or folder in the system file manager. */
  reveal(path: string): Promise<void>;
  /**
   * Saves a copy of a doc where the user picks in the system's save window. `name` is the file name
   * it offers; its ending says the type (`.pdf`, `.docx`, `.html`, `.txt`, `.md`). A PDF is printed
   * from `data`, a web page that stands on its own. Resolves to the saved file, or `null` when
   * cancelled.
   */
  saveDoc(name: string, data: string | Uint8Array): Promise<string | null>;
  /** Colours the window controls drawn over the header (`#rrggbb`; Windows and Linux only). */
  setTitleBar(color: string, symbolColor: string): Promise<void>;
  /** Top-level application menus (File, Edit, View…) to show in the header; empty on macOS. */
  menus(): Promise<string[]>;
  /** Opens the `index`th top-level menu at window coordinates (x, y). */
  openMenu(index: number, x: number, y: number): Promise<void>;
  /** Opens another window (⌘⇧N / Ctrl+Shift+N) with no project. */
  newWindow(): Promise<void>;
  /**
   * Tells the main process which project folder this window shows (`null`: none). Resolves `false`
   * when another window already shows it: that window comes to the front and this one should
   * keep what it has.
   */
  showProject(root: string | null): Promise<boolean>;
  /**
   * Runs `listener` when the window enters or leaves full screen (macOS hides the traffic lights
   * there). Returns an unsubscribe.
   */
  onFullScreen(listener: (fullScreen: boolean) => void): () => void;
  /** Runs `listener` for application-menu commands aimed at this window. Returns an unsubscribe. */
  onCommand(listener: (command: AppCommand) => void): () => void;
  /**
   * Opens Google's sign-in page in a window of its own and resolves with what Fetch's Google
   * account needs (doc 21), or `null` when the user closed it first.
   */
  googleSignIn(): Promise<GoogleSignIn | null>;
  /**
   * A picture of part of this window as it is on screen (a PNG data URL), for comments (doc 33):
   * `rect` in CSS pixels from the window's top-left. `null` when nothing could be taken.
   */
  capture(rect: { x: number; y: number; width: number; height: number }): Promise<string | null>;
  /** The app update: none, one the user can download, downloading, or downloaded. */
  updateState(): Promise<UpdateState>;
  /** Runs `listener` whenever the update's state changes. Returns an unsubscribe. */
  onUpdate(listener: (state: UpdateState) => void): () => void;
  /** Downloads the update the header offers (only when the user asks). */
  downloadUpdate(): Promise<void>;
  /** Quits and installs the downloaded update. */
  installUpdate(): Promise<void>;
}

/** Where the app update is. Nothing downloads until the user picks Update. */
export type UpdateState =
  | { kind: "none" }
  | { kind: "available"; version: string }
  | { kind: "downloading"; version: string; percent: number }
  | { kind: "ready"; version: string };

/** What "Sign in with Google" read: the email (`""` when the page didn't show it) and the one-time token. */
export interface GoogleSignIn {
  email: string;
  /** EmbeddedSetup's `oauth_token` cookie (`oauth2_4/…`), good once, for a few minutes. */
  oauthToken: string;
}

/** Application-menu commands the main process sends to the focused window. */
export type AppCommand = "open-project";

/** Prefix of the renderer argv entry that carries the core URL (main → preload). */
export const CORE_URL_ARG = "--daichi-core-url=";
/** Prefix of the renderer argv entry that carries the core token (main → preload). */
export const CORE_TOKEN_ARG = "--daichi-core-token=";

/** Prefix of the renderer argv entry that carries the window's project folder (main → preload). */
export const PROJECT_ARG = "--daichi-project=";

/** IPC channels the preload may invoke (and `command`, which main sends). */
export const IPC = {
  pickFolder: "daichi:pick-folder",
  reveal: "daichi:reveal",
  saveDoc: "daichi:save-doc",
  titleBar: "daichi:title-bar",
  menus: "daichi:menus",
  openMenu: "daichi:open-menu",
  newWindow: "daichi:new-window",
  showProject: "daichi:show-project",
  capture: "daichi:capture",
  command: "daichi:command",
  fullScreen: "daichi:full-screen",
  googleSignIn: "daichi:google-sign-in",
  update: "daichi:update",
  updateState: "daichi:update-state",
  updateDownload: "daichi:update-download",
  updateInstall: "daichi:update-install",
} as const;
