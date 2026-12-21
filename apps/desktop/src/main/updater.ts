import { app, BrowserWindow, ipcMain } from "electron";
import { autoUpdater } from "electron-updater";
import { IPC, type UpdateState } from "../shared/bridge";

const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

let state: UpdateState = { kind: "none" };

/** Tells every window where the update is (the header's Update button and restart popup). */
function set(next: UpdateState) {
  state = next;
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.update, state);
}

/**
 * Checks the update feed (the GitHub repo under `publish` in electron-builder.yml, baked into the
 * installed app as `app-update.yml`) on startup and every few hours. A new version shows as an
 * Update button in the header; it downloads (only the changed blocks) when the user clicks it,
 * then the UI offers a restart. A downloaded update also installs on the next quit.
 *
 * Only checks in packaged builds. Set `DAICHI_DISABLE_UPDATES=1` to turn it off, or `DAICHI_UPDATE_URL`
 * to use a different feed.
 */
export function startAutoUpdates(): void {
  ipcMain.handle(IPC.updateState, () => state);
  ipcMain.handle(IPC.updateDownload, () => {
    if (state.kind !== "available") return;
    set({ kind: "downloading", version: state.version, percent: 0 });
    autoUpdater.downloadUpdate().catch((err: unknown) => {
      console.error("[updater]", err);
      if (state.kind === "downloading") set({ kind: "available", version: state.version });
    });
  });
  ipcMain.handle(IPC.updateInstall, () => {
    if (state.kind === "ready") autoUpdater.quitAndInstall();
  });

  if (!app.isPackaged || process.env.DAICHI_DISABLE_UPDATES === "1") return;

  // Point an installed build at another feed, e.g. `apps/desktop/release` from `npm run dist`
  // served over HTTP, to test updates without touching the real feed.
  const feedUrl = process.env.DAICHI_UPDATE_URL;
  if (feedUrl) autoUpdater.setFeedURL({ provider: "generic", url: feedUrl });

  autoUpdater.logger = console;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("update-available", ({ version }) => {
    if (state.kind === "none" || state.kind === "available") set({ kind: "available", version });
  });
  autoUpdater.on("download-progress", ({ percent }) => {
    const rounded = Math.floor(percent);
    if (state.kind === "downloading" && rounded !== state.percent) {
      set({ ...state, percent: rounded });
    }
  });
  autoUpdater.on("update-downloaded", ({ version }) => set({ kind: "ready", version }));
  autoUpdater.on("error", (err) => console.error("[updater]", err.message));

  const check = () => {
    if (state.kind !== "none" && state.kind !== "available") return;
    autoUpdater.checkForUpdates().catch((err: unknown) => console.error("[updater]", err));
  };
  check();
  setInterval(check, CHECK_INTERVAL_MS);
}
