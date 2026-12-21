import type { UpdateState } from "@daichi/desktop/bridge";
import { useEffect, useState } from "react";
import { Button, Dialog, Tooltip } from "@/kit";
import { ArrowDown, RotateCw } from "@/kit/icons";

/** Where the desktop app's update is; always `none` in the browser. */
function useUpdate(): UpdateState {
  const [state, setState] = useState<UpdateState>({ kind: "none" });
  useEffect(() => {
    const bridge = window.daichi;
    if (!bridge) return;
    bridge
      .updateState()
      .then(setState)
      .catch(() => {});
    return bridge.onUpdate(setState);
  }, []);
  return state;
}

/**
 * The header's update control, shown only when a new version is out: Update downloads it (never on
 * its own), a small ring shows the download, then a popup over the app offers the restart. After
 * Later, the button offers the restart until the app quits (which installs it too).
 */
export function UpdateButton() {
  const state = useUpdate();
  const [later, setLater] = useState<string | null>(null);
  const bridge = window.daichi;
  if (!bridge || state.kind === "none") return null;

  if (state.kind === "available") {
    return (
      <Tooltip content={`Daichi ${state.version} is out`}>
        <Button
          variant="primary"
          size="sm"
          icon={ArrowDown}
          onClick={() => bridge.downloadUpdate()}
        >
          Update
        </Button>
      </Tooltip>
    );
  }

  if (state.kind === "downloading") {
    return (
      <Tooltip content={`Downloading Daichi ${state.version} · ${state.percent}%`}>
        <span
          className="grid size-[30px] place-items-center"
          role="progressbar"
          aria-valuenow={state.percent}
        >
          <Ring percent={state.percent} />
        </span>
      </Tooltip>
    );
  }

  const install = () => void bridge.installUpdate();
  return (
    <>
      <Tooltip content={`Daichi ${state.version} is downloaded`}>
        <Button variant="primary" size="sm" icon={RotateCw} onClick={() => setLater(null)}>
          Restart to update
        </Button>
      </Tooltip>
      <Dialog
        open={later !== state.version}
        onOpenChange={(open) => setLater(open ? null : state.version)}
        title={`Daichi ${state.version} is ready`}
        className="w-[min(400px,92vw)]"
        footer={
          <>
            <Button variant="ghost" onClick={() => setLater(state.version)}>
              Later
            </Button>
            <Button variant="primary" icon={RotateCw} onClick={install}>
              Restart now
            </Button>
          </>
        }
      >
        <p className="px-4 py-3 text-sm text-muted">
          Restart now to update, or it installs the next time you quit Daichi.
        </p>
      </Dialog>
    </>
  );
}

/** A small download ring, filled to `percent`. */
function Ring({ percent }: { percent: number }) {
  const r = 7;
  const length = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 18 18" className="size-[18px] -rotate-90" aria-hidden>
      <circle cx="9" cy="9" r={r} fill="none" strokeWidth="2" className="stroke-line-2" />
      <circle
        cx="9"
        cy="9"
        r={r}
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={length}
        strokeDashoffset={length * (1 - Math.max(0.03, percent / 100))}
        className="stroke-accent transition-[stroke-dashoffset] duration-300"
      />
    </svg>
  );
}
