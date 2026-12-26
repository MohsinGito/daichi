import { type ComponentType, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { dragRef } from "@/data/attach";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import { runJob } from "@/dock/ask";
import {
  AreaBar,
  AreaHeader,
  Button,
  Chip,
  EmptyState,
  IconButton,
  Menu,
  type MenuItem,
  PropGrid,
  PropLabel,
  SearchInput,
  Segmented,
  Select,
  Skeleton,
  Switch,
} from "@/kit";
import { Box, Film, ImageIcon, Music, PencilIcon, Play, Plus, TypeIcon } from "@/kit/icons";
import { fileUrl, previewUrl } from "@/lib/core";
import { cn } from "@/lib/utils";
import { NewDot, NewMark, useNewIds, useNewsStore } from "@/news";
import { useApp } from "@/stores/app";
import { type LightPreset, Viewer3D } from "../characters/Viewer3D";
import { AskBar } from "../directions/Top";
import type { AskBoxHandle, Sent } from "../shared/AskBox";
import { openInStudio } from "../studio/formats";
import { type Entry, type Kind, USED_BY, useEntries } from "./entries";

/*
 * Assets (area `assets`): every file the game shows or plays, in one grid. Pictures, videos,
 * models, sounds and fonts come from the index's asset list. Effects live in Play › Scenarios (VFX).
 * Groups are only what is measured: the file's folder, and the content that uses it.
 */

const KINDS: { value: "all" | Kind; label: string }[] = [
  { value: "all", label: "All" },
  { value: "image", label: "Images" },
  { value: "video", label: "Videos" },
  { value: "model", label: "Models" },
  { value: "audio", label: "Sounds" },
  { value: "font", label: "Fonts" },
];

const ICON: Record<Kind, ComponentType<{ className?: string }>> = {
  image: ImageIcon,
  video: Film,
  model: Box,
  audio: Music,
  font: TypeIcon,
};

const KIND_LABEL: Record<Kind, string> = {
  image: "Image",
  video: "Video",
  model: "3D model",
  audio: "Sound",
  font: "Font",
};

/** A font file loaded under its own family name, for showing it. */
function useFontFamily(project: string | null, path: string): string | undefined {
  const [family, setFamily] = useState<string>();
  useEffect(() => {
    if (!project) return;
    const name = `asset-${path.replace(/[^a-z0-9]/gi, "-")}`;
    const face = new FontFace(name, `url(${fileUrl(project, path)})`);
    face.load().then(
      (f) => {
        document.fonts.add(f);
        setFamily(name);
      },
      () => setFamily(undefined),
    );
  }, [project, path]);
  return family;
}

function FontSample({ path, className }: { path: string; className?: string }) {
  const family = useFontFamily(useProjectId(), path);
  return (
    <span className={className} style={family ? { fontFamily: family } : undefined}>
      Aa
    </span>
  );
}

function Thumb({ entry }: { entry: Entry }) {
  const project = useProjectId() ?? "";
  const Icon = ICON[entry.kind];
  if (entry.kind === "image")
    return (
      <img
        src={previewUrl(project, entry.path)}
        alt=""
        loading="lazy"
        className="absolute inset-0 size-full object-contain p-2"
      />
    );
  if (entry.kind === "video")
    return (
      <>
        <video
          src={fileUrl(project, entry.path)}
          muted
          preload="metadata"
          className="size-full object-cover"
        />
        <span className="absolute grid size-8 place-items-center rounded-full bg-scrim">
          <Play className="size-3.5 text-fg" />
        </span>
      </>
    );
  if (entry.kind === "font") return <FontSample path={entry.path} className="text-4xl text-fg" />;
  return <Icon className="size-8 text-faint" />;
}

type Backdrop = "dark" | "light" | "checker";
const BACKDROP: Record<Backdrop, string> = {
  dark: "bg-stage",
  light: "bg-fg",
  checker: "checker",
};

/** How the preview shows the file; changes only the view, never the file. */
interface View {
  backdrop: Backdrop;
  actual: boolean;
  crisp: boolean;
  loop: boolean;
  sound: boolean;
  clip: string;
  light: LightPreset;
  ground: boolean;
}

const VIEW: View = {
  backdrop: "dark",
  actual: false,
  crisp: false,
  loop: true,
  sound: true,
  clip: "",
  light: "studio",
  ground: true,
};

function ViewSettings({
  kind,
  view,
  set,
  clips,
}: {
  kind: Kind;
  view: View;
  set: (v: Partial<View>) => void;
  clips: string[];
}) {
  const rows: [string, ReactNode][] = [];
  const toggle = (label: string, key: "crisp" | "loop" | "sound" | "ground") =>
    rows.push([
      label,
      <Switch key={key} label={label} checked={view[key]} onChange={(v) => set({ [key]: v })} />,
    ]);
  if (kind === "image") {
    rows.push(
      [
        "Back",
        <Segmented
          key="b"
          size="sm"
          label="Background"
          value={view.backdrop}
          onChange={(backdrop) => set({ backdrop })}
          options={[
            { value: "dark", label: "Dark" },
            { value: "light", label: "Light" },
            { value: "checker", label: "Clear" },
          ]}
        />,
      ],
      [
        "Size",
        <Segmented
          key="s"
          size="sm"
          label="Size"
          value={view.actual ? "actual" : "fit"}
          onChange={(v) => set({ actual: v === "actual" })}
          options={[
            { value: "fit", label: "Fit" },
            { value: "actual", label: "Actual" },
          ]}
        />,
      ],
    );
    toggle("Crisp", "crisp");
  }
  if (kind === "video" || kind === "audio") toggle("Loop", "loop");
  if (kind === "video") toggle("Sound", "sound");
  if (kind === "model") {
    if (clips.length > 0)
      rows.push([
        "Animation",
        <Select
          key="c"
          size="sm"
          label="Animation"
          value={view.clip}
          onChange={(clip) => set({ clip })}
          options={[{ value: "", label: "None" }, ...clips.map((c) => ({ value: c, label: c }))]}
        />,
      ]);
    rows.push([
      "Light",
      <Segmented
        key="li"
        size="sm"
        label="Light"
        value={view.light}
        onChange={(light) => set({ light })}
        options={[
          { value: "studio", label: "Studio" },
          { value: "warm", label: "Warm" },
          { value: "night", label: "Night" },
        ]}
      />,
    ]);
    toggle("Ground", "ground");
  }
  if (rows.length === 0) return null;
  return (
    <section className="grid gap-2">
      <h3 className="text-2xs font-semibold tracking-wider text-faint uppercase">View</h3>
      <PropGrid>
        {rows.map(([label, control]) => (
          <div key={label} className="contents">
            <PropLabel>{label}</PropLabel>
            <div className="min-w-0">{control}</div>
          </div>
        ))}
      </PropGrid>
    </section>
  );
}

/**
 * The pencil: a picture or video opens in Studio's editor on its copy there (the game's file stays
 * as it is). Other kinds have no editor.
 */
async function openEditor(project: string, entry: Entry) {
  try {
    const path = await rpc("studio.importGameFile", { project, path: entry.path });
    openInStudio(project, { kind: entry.kind === "image" ? "picture" : "video", path });
  } catch (e) {
    toast.error((e as Error).message);
  }
}

const EDITABLE = new Set<Kind>(["image", "video"]);

/** Folder and Used by groups in one menu; several can be on, none on shows everything. */
function GroupPicker({
  entries,
  picked,
  onPick,
}: {
  entries: Entry[];
  picked: string[];
  onPick: (next: string[]) => void;
}) {
  const folders = [...new Set(entries.map((e) => e.folder))].sort();
  const usedBy = [...new Set(entries.flatMap((e) => e.uses.map((u) => u.group)))].sort();
  const row = (key: string, label: string): MenuItem => ({
    id: key,
    label,
    checked: picked.includes(key),
    onSelect: () =>
      onPick(picked.includes(key) ? picked.filter((p) => p !== key) : [...picked, key]),
  });
  const head = (label: string): MenuItem => ({ label, disabled: true, onSelect: () => {} });
  const label =
    picked.length === 0
      ? "All groups"
      : picked.length === 1
        ? (picked[0]?.slice(2) ?? "")
        : `${picked.length} groups`;
  return (
    <Menu
      align="end"
      items={[
        { label: "All groups", checked: picked.length === 0, onSelect: () => onPick([]) },
        "separator",
        head("Folder"),
        ...folders.map((f) => row(`f:${f}`, f)),
        ...(usedBy.length > 0
          ? ["separator" as const, head("Used by"), ...usedBy.map((g) => row(`u:${g}`, g))]
          : []),
      ]}
      trigger={
        <Chip menu on={picked.length > 0}>
          {label}
        </Chip>
      }
    />
  );
}

function Preview({ entry }: { entry: Entry }) {
  const project = useProjectId() ?? "";
  const navigate = useApp((s) => s.navigate);
  const [noModel, setNoModel] = useState<string>();
  const [view, setView] = useState(VIEW);
  const [clips, setClips] = useState<string[]>([]);
  const set = (v: Partial<View>) => setView((old) => ({ ...old, ...v }));
  const url = fileUrl(project, entry.path);
  const Icon = ICON[entry.kind];
  const gltf = /\.(glb|gltf)$/i.test(entry.path);
  return (
    <aside className="flex w-[340px] shrink-0 flex-col overflow-auto border-l border-line bg-bg">
      <div
        className={cn(
          "relative grid h-64 shrink-0 place-items-center border-b border-line",
          entry.kind === "image" ? BACKDROP[view.backdrop] : "bg-stage",
          entry.kind === "image" && view.actual ? "overflow-auto" : "overflow-hidden",
        )}
      >
        {entry.kind === "image" ? (
          <img
            src={url}
            alt={entry.name}
            {...dragRef(`file:${entry.path}`, entry.name)}
            className={cn(
              view.actual ? "max-w-none" : "max-h-full max-w-full object-contain p-4",
              view.crisp && "[image-rendering:pixelated]",
            )}
          />
        ) : entry.kind === "video" ? (
          <video
            key={url}
            src={url}
            controls
            loop={view.loop}
            muted={!view.sound}
            className="max-h-full max-w-full"
          />
        ) : entry.kind === "audio" ? (
          <div className="grid w-full justify-items-center gap-4 px-4">
            <Music className="size-10 text-faint" />
            {/* biome-ignore lint/a11y/useMediaCaption: sound effects and music have no words */}
            <audio key={url} src={url} controls loop={view.loop} className="w-full" />
          </div>
        ) : entry.kind === "model" && gltf && !noModel ? (
          <Viewer3D
            key={url}
            url={url}
            clip={view.clip || undefined}
            preset={view.light}
            ground={view.ground}
            onClips={setClips}
            className="size-full"
            onError={setNoModel}
          />
        ) : entry.kind === "font" ? (
          <div className="grid justify-items-center gap-2 text-fg">
            <FontSample path={entry.path} className="text-6xl" />
          </div>
        ) : (
          <div className="grid justify-items-center gap-2 px-6 text-center">
            <Icon className="size-10 text-faint" />
            {entry.kind === "model" ? (
              <p className="text-sm text-faint">
                {noModel ?? "Daichi shows .glb and .gltf models here."}
              </p>
            ) : null}
          </div>
        )}
      </div>
      <div className="grid gap-5 p-4">
        <div className="grid gap-0.5" {...dragRef(`file:${entry.path}`, entry.name)}>
          <h2 className="truncate text-md font-semibold text-fg" title={entry.path}>
            {entry.name}
          </h2>
          <p className="text-sm text-muted">
            {KIND_LABEL[entry.kind]} · in {entry.folder}
            {entry.asset?.width && entry.asset.height
              ? ` · ${entry.asset.width} × ${entry.asset.height}`
              : ""}
          </p>
        </div>
        <ViewSettings kind={entry.kind} view={view} set={set} clips={clips} />
        <section className="grid gap-2">
          <h3 className="text-2xs font-semibold tracking-wider text-faint uppercase">Used in</h3>
          {entry.uses.length === 0 ? (
            <p className="text-sm text-faint">No scene, screen or actor names it.</p>
          ) : (
            <ul className="grid gap-1">
              {entry.uses.map((u) => (
                <li key={u.ref ?? u.label} {...dragRef(u.drag, u.label)}>
                  <button
                    type="button"
                    disabled={!u.ref || !USED_BY[u.ref.split(":")[0] ?? ""]}
                    onClick={() => u.ref && navigate("play", ["scene", u.ref])}
                    className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-control)] bg-surface px-2.5 py-2 text-left text-sm text-fg enabled:hover:bg-surface-2"
                  >
                    <span className="truncate">{u.label}</span>
                    <span className="shrink-0 text-xs text-faint">{u.group}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  );
}

type Sort = "big" | "name";

/**
 * Biggest first, by file size. In All, kinds stay together in the tab order.
 */
function sorted(list: Entry[], sort: Sort) {
  const order = (e: Entry) => KINDS.findIndex((k) => k.value === e.kind);
  const size = (e: Entry) => Number(e.asset?.bytes ?? 0);
  return [...list].sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name);
    return order(a) - order(b) || size(b) - size(a) || a.name.localeCompare(b.name);
  });
}

/** The agent section that makes or changes this kind of thing, and its job for a new one or a change. */
function jobFor(kind: Kind | "all", change: boolean): { section: string; job: string } {
  if (kind === "image") return { section: "art", job: change ? "redraw" : "draw" };
  const section = kind === "audio" ? "audio" : "play";
  return { section, job: change ? "tweak" : "create" };
}

export default function AssetsArea() {
  const project = useProjectId();
  const params = useApp((s) => s.route.params);
  const setParams = useApp((s) => s.setAreaParams);
  const entries = useEntries();
  const kind = (KINDS.find((k) => k.value === params.kind)?.value ?? "all") as "all" | Kind;
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<string[]>([]);
  const [sort, setSort] = useState<Sort>("big");
  const box = useRef<AskBoxHandle>(null);
  const ofKind = useMemo(
    () => (entries ?? []).filter((e) => kind === "all" || e.kind === kind),
    [entries, kind],
  );
  const shown = sorted(
    ofKind.filter(
      (e) =>
        (groups.length === 0 ||
          groups.includes(`f:${e.folder}`) ||
          e.uses.some((u) => groups.includes(`u:${u.group}`))) &&
        (!query || e.name.toLowerCase().includes(query.toLowerCase())),
    ),
    sort,
  );
  const picked = entries?.find((e) => e.key === params.pick);
  // The kinds holding something new carry the dot, so it leads to the new file.
  const fresh = useNewsStore((s) => s.fresh.asset);
  const newKinds = new Set(entries?.filter((e) => fresh?.[e.key]).map((e) => e.kind));
  // What's new this visit sits in its own group on top, like Scenarios.
  const newIds = useNewIds("asset");
  const newShown = shown.filter((e) => newIds.has(e.key));
  const sections =
    newShown.length === 0
      ? [{ name: "", items: shown }]
      : [
          { name: "New and updated", items: newShown },
          { name: "Everything else", items: shown.filter((e) => !newIds.has(e.key)) },
        ].filter((g) => g.items.length > 0);

  const ask = async ({ words, paths }: Sent) => {
    if (!project || (!words && paths.length === 0)) return;
    const target = picked ? `asset:${picked.path}` : undefined;
    await runJob({
      ...jobFor(picked?.kind ?? kind, Boolean(picked)),
      title: words.slice(0, 60) || "Assets",
      task: words,
      targets: target ? [target] : [],
      attachments: paths,
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <AreaHeader title="Assets" />
      <AreaBar
        search={
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Find by name"
            className="w-56"
          />
        }
        tabs={
          <Segmented
            size="sm"
            label="Kind"
            value={kind}
            onChange={(v) => {
              setGroups([]);
              setParams("assets", { kind: v === "all" ? undefined : v });
            }}
            options={KINDS.map((k) =>
              k.value !== "all" && newKinds.has(k.value)
                ? {
                    ...k,
                    label: (
                      <>
                        {k.label} <NewMark />
                      </>
                    ),
                  }
                : k,
            )}
          />
        }
        actions={
          <>
            <Select
              size="sm"
              label="Sort"
              value={sort}
              onChange={setSort}
              options={[
                { value: "big", label: "Biggest first" },
                { value: "name", label: "A–Z" },
              ]}
            />
            <GroupPicker entries={ofKind} picked={groups} onPick={setGroups} />
            <Button
              size="sm"
              icon={Plus}
              onClick={() => {
                // A new one, not a change to the one open.
                setParams("assets", { pick: undefined });
                const what = kind === "all" ? "" : `${KIND_LABEL[kind].toLowerCase()} `;
                box.current?.put(`Make a new ${what}`);
                box.current?.focus();
              }}
            >
              New
            </Button>
          </>
        }
      />
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col bg-bg-2">
          <div className="min-h-0 flex-1 overflow-auto px-6 pt-5 pb-4">
            {!entries ? (
              <Skeleton lines={4} />
            ) : shown.length === 0 ? (
              query || groups.length > 0 ? (
                <p className="text-sm text-faint">Nothing matches. Clear the search or groups.</p>
              ) : (
                <EmptyState title="Nothing here yet">
                  Ask the agent below to make one, or drop a file in.
                </EmptyState>
              )
            ) : (
              sections.map((g) => (
                <section key={g.name} className="mb-5 last:mb-0">
                  {g.name ? (
                    <h3 className="mb-2 flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wider text-faint uppercase">
                      {g.name}
                      <span className="ml-auto font-medium tracking-normal normal-case">
                        {g.items.length}
                      </span>
                    </h3>
                  ) : null}
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
                    {g.items.map((e) => (
                      <div key={e.key} className="group relative grid">
                        <button
                          type="button"
                          {...dragRef(`file:${e.path}`, e.name)}
                          aria-pressed={e.key === picked?.key}
                          onClick={() =>
                            setParams("assets", { pick: e.key === picked?.key ? undefined : e.key })
                          }
                          className={cn(
                            "grid overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface text-left transition-colors hover:border-line-2",
                            e.key === picked?.key && "bg-selected",
                          )}
                        >
                          <div className="relative grid h-28 place-items-center overflow-hidden bg-stage">
                            <Thumb entry={e} />
                          </div>
                          <div className="grid gap-0.5 px-2.5 py-2">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate text-sm font-medium text-fg" title={e.path}>
                                {e.name}
                              </span>
                              <NewDot kind="asset" id={e.key} />
                            </span>
                            <span className="text-2xs text-faint">{KIND_LABEL[e.kind]}</span>
                          </div>
                        </button>
                        {project && EDITABLE.has(e.kind) ? (
                          <IconButton
                            icon={PencilIcon}
                            label="Edit"
                            size="sm"
                            onClick={() => void openEditor(project, e)}
                            className="absolute top-1.5 right-1.5 bg-scrim opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
                          />
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>
          <AskBar
            boxRef={box}
            placeholder={
              picked
                ? `Ask the agent to change ${picked.name}…`
                : "Ask the agent: swap the tree model, add a video, draw a new icon…"
            }
            onSend={ask}
          />
        </div>
        {picked ? <Preview key={picked.key} entry={picked} /> : null}
      </div>
    </div>
  );
}
