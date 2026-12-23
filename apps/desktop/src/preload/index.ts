import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { AppCommand, DaichiBridge, GoogleSignIn, UpdateState } from "../shared/bridge";

// Sandboxed preloads can only require "electron", so these mirror the constants in
// ../shared/bridge.ts instead of importing them.
const CORE_URL_ARG = "--daichi-core-url=";
const CORE_TOKEN_ARG = "--daichi-core-token=";
const PROJECT_ARG = "--daichi-project=";
const IPC = {
  pickFolder: "daichi:pick-folder",
  reveal: "daichi:reveal",
  saveDoc: "daichi:save-doc",
  titleBar: "daichi:title-bar",
  menus: "daichi:menus",
  openMenu: "daichi:open-menu",
  newWindow: "daichi:new-window",
  showProject: "daichi:show-project",
  command: "daichi:command",
  fullScreen: "daichi:full-screen",
  googleSignIn: "daichi:google-sign-in",
  capture: "daichi:capture",
  update: "daichi:update",
  updateState: "daichi:update-state",
  updateDownload: "daichi:update-download",
  updateInstall: "daichi:update-install",
} as const;

function optionalArg(prefix: string): string | undefined {
  // Chromium passes an empty value as the bare switch (`--name=` arrives as `--name`).
  const bare = prefix.slice(0, -1);
  const found = process.argv.find((a) => a.startsWith(prefix) || a === bare);
  return found === undefined ? undefined : found.slice(prefix.length);
}

function arg(prefix: string): string {
  return optionalArg(prefix) ?? "";
}

const bridge: DaichiBridge = {
  coreUrl: arg(CORE_URL_ARG),
  coreToken: arg(CORE_TOKEN_ARG),
  platform: process.platform,
  initialProject: optionalArg(PROJECT_ARG),
  pickFolder: () => ipcRenderer.invoke(IPC.pickFolder) as Promise<string | null>,
  pathForFile: (file: File) => webUtils.getPathForFile(file),
  reveal: (path: string) => ipcRenderer.invoke(IPC.reveal, String(path)) as Promise<void>,
  saveDoc: (name: string, data: string | Uint8Array) =>
    ipcRenderer.invoke(IPC.saveDoc, String(name), data) as Promise<string | null>,
  setTitleBar: (color: string, symbolColor: string) =>
    ipcRenderer.invoke(IPC.titleBar, String(color), String(symbolColor)) as Promise<void>,
  menus: () => ipcRenderer.invoke(IPC.menus) as Promise<string[]>,
  openMenu: (index: number, x: number, y: number) =>
    ipcRenderer.invoke(IPC.openMenu, Number(index), Number(x), Number(y)) as Promise<void>,
  newWindow: () => ipcRenderer.invoke(IPC.newWindow) as Promise<void>,
  showProject: (root: string | null) =>
    ipcRenderer.invoke(IPC.showProject, root === null ? null : String(root)) as Promise<boolean>,
  onFullScreen: (listener: (fullScreen: boolean) => void) => {
    const handler = (_event: unknown, fullScreen: boolean) => listener(Boolean(fullScreen));
    ipcRenderer.on(IPC.fullScreen, handler);
    return () => {
      ipcRenderer.removeListener(IPC.fullScreen, handler);
    };
  },
  onCommand: (listener: (command: AppCommand) => void) => {
    const handler = (_event: unknown, command: AppCommand) => listener(command);
    ipcRenderer.on(IPC.command, handler);
    return () => {
      ipcRenderer.removeListener(IPC.command, handler);
    };
  },
  googleSignIn: () => ipcRenderer.invoke(IPC.googleSignIn) as Promise<GoogleSignIn | null>,
  capture: (rect) =>
    ipcRenderer.invoke(IPC.capture, {
      x: Number(rect.x),
      y: Number(rect.y),
      width: Number(rect.width),
      height: Number(rect.height),
    }) as Promise<string | null>,
  updateState: () => ipcRenderer.invoke(IPC.updateState) as Promise<UpdateState>,
  onUpdate: (listener: (state: UpdateState) => void) => {
    const handler = (_event: unknown, state: UpdateState) => listener(state);
    ipcRenderer.on(IPC.update, handler);
    return () => {
      ipcRenderer.removeListener(IPC.update, handler);
    };
  },
  downloadUpdate: () => ipcRenderer.invoke(IPC.updateDownload) as Promise<void>,
  installUpdate: () => ipcRenderer.invoke(IPC.updateInstall) as Promise<void>,
};

contextBridge.exposeInMainWorld("daichi", bridge);
