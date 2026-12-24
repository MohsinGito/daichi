import type { TreeNode } from "@daichi/kit/messages";
import type { LintIssue } from "@daichi/runtime";
import { useState } from "react";
import { dragRef } from "@/data/attach";
import { useCan } from "@/data/engine";
import { useProject } from "@/data/project";
import { useDock } from "@/dock/store";
import type { Device } from "@/generated/Device";
import { Badge, Button, EmptyState, IconButton, Spinner } from "@/kit";
import { AlertTriangle, EyeOff, Play, RefreshCw, RotateCw, Sparkles } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { usePlay } from "@/stores/play";
import { GameFrame, useBox } from "../GameFrame";
import { gameUrl, orient, useLink, useSession } from "../link";
import { PanZoom } from "../PanZoom";
import { BeforePlay, RUN_SAYS, usePageLoad, useRunState } from "../RunState";
import { refOfNode } from "../refs";
import { DeviceBar } from "./DeviceBar";
import { arrange, MAX_SHOWN, useDeviceList, useDevicesView } from "./store";

const GAP = 36;
const LABEL = 48;
const BEZEL = 14;

interface DeviceProblem {
  device: Device;
  issue: LintIssue;
  /** The node it is on, when the game reported it. */
  node: TreeNode | undefined;
}

/**
 * Play › Devices (doc 05): the game on every device the game lists, side by side, each with its
 * own copy, frame, size and problems. The strip lists
 * problems with Show, and Fix all hands them to one dock job.
 */
export function DevicesView({ devUrl }: { devUrl: string | null }) {
  const playing = usePlay((s) => s.playing) && !!devUrl;
  const link = useLink();
  const setDraft = useDock((s) => s.setDraft);
  const toggleDock = useApp((s) => s.toggleDock);
  const { devices, refOf } = useDeviceList();
  const v = useDevicesView();
  const [ref, box] = useBox<HTMLDivElement>();
  const [shown, setShown] = useState<{ device: string; node: string } | null>(null);
  const onStage = devices.filter((d) => !v.hidden.includes(d.id)).slice(0, MAX_SHOWN);
  const placed = onStage.map((d) => orient(d, v.turned.includes(d.id)));
  // As thick at every zoom, like the gaps and labels.
  const pad = v.frame ? BEZEL : 0;
  const fit = arrange(
    placed.map((d) => ({ w: d.width, h: d.height })),
    { w: box.w - 48 - pad, h: box.h - 32 },
    GAP + pad,
    LABEL,
  );
  const checked = useCan()("content");
  const problems: DeviceProblem[] = onStage.flatMap((d) => {
    const s = link.find((x) => x.id === `grid-${d.id}`);
    return (s?.lint ?? []).map((issue) => ({
      device: d,
      issue,
      node: s?.tree.find((n) => n.id === issue.node),
    }));
  });
  // The world at scale 1: gaps and labels sized so they read the same at the fitted zoom.
  const k0 = fit.k || 1;
  const sizeOf = (i: number) => ({
    w: placed[i]?.width ?? 0,
    h: placed[i]?.height ?? 0,
  });
  const worldW = Math.max(
    1,
    ...fit.rows.map(
      (row) =>
        row.reduce((a, i) => a + sizeOf(i).w, 0) + (GAP * (row.length - 1) + pad * row.length) / k0,
    ),
  );
  const worldH = Math.max(
    1,
    fit.rows.reduce((a, row) => a + Math.max(...row.map((i) => sizeOf(i).h)), 0) +
      ((GAP + LABEL + pad) / k0) * fit.rows.length,
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <DeviceBar shown={onStage} />
      <div ref={ref} className="relative flex min-h-0 min-w-0 flex-1">
        {devices.length === 0 ? (
          <EmptyState compact title="No devices yet">
            Press Add device on the left to pick a phone, tablet or your own size.
          </EmptyState>
        ) : onStage.length === 0 ? (
          <EmptyState compact title="Every device is hidden">
            Click a device on the left to show it.
          </EmptyState>
        ) : (
          <PanZoom
            width={worldW}
            height={worldH}
            fixed={v.zoom === "fit" ? undefined : Number(v.zoom) / 100}
            pad={48}
          >
            {(scale) => (
              // Only the devices take the pointer: the space between them drags the canvas.
              <div
                className="pointer-events-none flex flex-col items-center"
                style={{ gap: (GAP / k0) * scale }}
              >
                {fit.rows.map((row) => (
                  <div
                    key={row.join()}
                    className="flex items-end justify-center"
                    style={{ gap: (GAP / k0) * scale }}
                  >
                    {row.map((i) => {
                      const d = placed[i];
                      return d ? (
                        <div key={d.id} className="pointer-events-auto">
                          <DeviceCell
                            device={d}
                            drag={refOf(d.id)}
                            devUrl={devUrl}
                            scale={scale}
                            playing={playing}
                            selected={shown?.device === d.id ? shown.node : null}
                          />
                        </div>
                      ) : null;
                    })}
                  </div>
                ))}
              </div>
            )}
          </PanZoom>
        )}
        {onStage.length > 0 && !playing ? <BeforePlay /> : null}
      </div>
      <div
        className={cn(
          "flex min-h-11 shrink-0 flex-wrap items-center gap-2 border-t border-line bg-bg px-3 py-2",
          !checked && "hidden",
        )}
      >
        <span className="text-2xs font-semibold tracking-[0.06em] text-faint uppercase">
          Problems across devices
        </span>
        {problems.length === 0 ? (
          <span className="text-xs text-faint">None found.</span>
        ) : (
          problems.slice(0, 8).map((p) => (
            <span
              key={`${p.device.id}-${p.issue.node}-${p.issue.code}`}
              {...(p.node
                ? dragRef(refOfNode(p.node.source), `${p.issue.code} · ${p.device.name}`)
                : {})}
              className="flex items-center gap-2 rounded-[var(--radius-card)] border border-line bg-surface py-1 pr-1 pl-2 text-xs"
            >
              <AlertTriangle
                className={cn("size-3.5", p.issue.severity === "error" ? "text-bad" : "text-warn")}
              />
              <span className="max-w-72 truncate" title={p.issue.message}>
                {p.issue.message} · <b className="font-semibold">{p.device.name}</b>
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShown({ device: p.device.id, node: p.issue.node })}
              >
                Show
              </Button>
            </span>
          ))
        )}
        {problems.length > 8 ? (
          <span className="text-xs text-faint">+{problems.length - 8} more</span>
        ) : null}
        {problems.length > 0 ? (
          <Button
            size="sm"
            variant="iris"
            icon={Sparkles}
            className="ml-auto"
            onClick={() => {
              setDraft(
                `Fix these problems the game shows across devices:\n${problems
                  .map(
                    (p) =>
                      `- ${p.device.name} (${p.device.width}×${p.device.height}): ${p.issue.message} [${p.issue.code} on ${p.issue.node}]`,
                  )
                  .join("\n")}`,
              );
              toggleDock(true);
            }}
          >
            Fix all {problems.length}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** One device: its own copy of the game in its frame, then its name, size and problems. */
function DeviceCell({
  device,
  drag,
  devUrl,
  scale,
  selected,
  playing,
}: {
  device: Device;
  /** Its entry in the project's device list, dragged into Ask Daichi by its name. */
  drag: string | undefined;
  devUrl: string | null;
  scale: number;
  selected: string | null;
  playing: boolean;
}) {
  const project = useProject();
  const name = `grid-${device.id}`;
  const session = useSession(name);
  const run = useRunState(name, playing);
  const muted = usePlay((s) => s.muted);
  const v = useDevicesView();
  const navigate = useApp((s) => s.navigate);
  const params = useApp((s) => s.route.params);
  const turned = v.turned.includes(device.id);
  // Layout problems are looked for in Daichi's own screens.
  const checked = useCan()("content");
  const count = session?.lint.length ?? 0;
  const bezel = v.frame && device.kind !== "desktop";
  const src =
    playing && devUrl && project
      ? gameUrl(devUrl, project, {
          mode: "game",
          session: name,
          device: device.id,
          safe: device.safe,
        })
      : "about:blank";
  const nonce = v.nonce[device.id] ?? 0;
  const onLoad = usePageLoad(name, `${nonce} ${src}`);
  return (
    <div className="group relative flex flex-col items-center gap-2">
      <div className={cn("relative rounded-[24px]", selected && "ring-2 ring-accent")}>
        <GameFrame
          title={`Game on ${device.name}`}
          src={src}
          width={device.width}
          height={device.height}
          scale={scale}
          bezel={bezel}
          safe={device.safe}
          showSafe={v.safe}
          nonce={nonce}
          onLoad={onLoad}
          session={playing ? session : undefined}
          selected={selected}
          showLint={v.lint}
          muted={muted}
        />
        {playing && RUN_SAYS[run.phase] ? (
          <div className="pointer-events-none absolute inset-0 grid place-items-center p-2 text-center text-2xs text-muted">
            <span className="flex items-center gap-1.5">
              {run.phase === "server" || run.phase === "loading" ? (
                <Spinner className="text-accent" />
              ) : null}
              {RUN_SAYS[run.phase]}
            </span>
          </div>
        ) : null}
      </div>
      <span
        {...(drag ? dragRef(drag, device.name) : {})}
        className="flex h-10 w-0 min-w-full flex-col items-center text-xs whitespace-nowrap"
      >
        <span className="flex h-6 items-center gap-1.5">
          <b className="font-semibold text-fg">{device.name}</b>
          {!playing || run.phase !== "running" || !checked ? null : count > 0 ? (
            <Badge tone="bad">
              {count} {count === 1 ? "problem" : "problems"}
            </Badge>
          ) : (
            <Badge tone="ok">ok</Badge>
          )}
        </span>
        <span className="text-2xs text-faint">
          {device.width}×{device.height}
        </span>
      </span>
      {/* Above the device, so they take no room from its name. */}
      <span className="absolute bottom-full left-1/2 flex -translate-x-1/2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        <IconButton
          size="sm"
          icon={RotateCw}
          label={turned ? "Portrait" : "Landscape"}
          active={turned}
          onClick={() => v.toggle("turned", device.id)}
        />
        <IconButton
          size="sm"
          icon={RefreshCw}
          label="Reload"
          onClick={() => v.reload([device.id])}
        />
        <IconButton
          size="sm"
          icon={Play}
          label="Play on this device in Game"
          onClick={() => {
            const { land: _, ...rest } = params;
            navigate("play", ["game"], {
              ...rest,
              device: device.id,
              ...(turned ? { land: "1" } : {}),
            });
          }}
        />
        <IconButton
          size="sm"
          icon={EyeOff}
          label="Hide"
          onClick={() => v.toggle("hidden", device.id)}
        />
      </span>
    </div>
  );
}
