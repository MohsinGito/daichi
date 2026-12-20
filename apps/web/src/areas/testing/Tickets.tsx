import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import { showInDock } from "@/dock/ask";
import type { Fix } from "@/generated/Fix";
import type { Found } from "@/generated/Found";
import type { TestCase } from "@/generated/TestCase";
import type { TestRun } from "@/generated/TestRun";
import type { TestSession } from "@/generated/TestSession";
import { Button, Dialog, Dot, Markdown, Meter, type Tone, toneBg } from "@/kit";
import { AlertTriangle, Bot, ChevronRight, Clapperboard, Eye } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { splitAt } from "../study/model";
import { Pic, Shot } from "../study/parts";
import {
  fixKey,
  fixStand,
  foundBy,
  foundKey,
  isActive,
  isFixed,
  problemsOf,
  SORT_TONE,
  SORT_WORD,
  sortOf,
  testKey,
  testStand,
} from "./model";

/** The ticket open in the pop-up. */
export type Open = { kind: "test" | "found" | "fix"; id: string };

const TYPE: Record<Open["kind"], string> = {
  test: "rounded-[3px]",
  found: "rounded-full",
  fix: "rotate-45 rounded-[2px] scale-[0.8]",
};

const KIND_WORD: Record<Open["kind"], string> = { test: "Test", found: "Problem", fix: "Fix" };

/** What kind of ticket it is, as a small shape: a square test, a round problem, a diamond fix. */
export function TypeMark({ kind, tone }: { kind: Open["kind"]; tone: Tone }) {
  return <span aria-hidden className={cn("size-3 shrink-0", TYPE[kind], toneBg[tone])} />;
}

/** The ticket's pop-up over the map: its pictures and title on top, its page and facts below. */
export function TicketDialog({
  run,
  open,
  onOpen,
  onClose,
}: {
  run: TestRun;
  open: Open | null;
  onOpen: (open: Open) => void;
  onClose: () => void;
}) {
  const test = open?.kind === "test" ? run.tests.find((t) => t.id === open.id) : undefined;
  const found = open?.kind === "found" ? run.found.find((f) => f.id === open.id) : undefined;
  const fix = open?.kind === "fix" ? run.fixes.find((f) => f.id === open.id) : undefined;
  const key = test
    ? testKey(run, test)
    : found
      ? foundKey(run, found)
      : fix
        ? fixKey(run, fix)
        : "";
  const kind = open?.kind ?? "test";
  return (
    <Dialog
      open={!!(test || found || fix)}
      onOpenChange={(o) => !o && onClose()}
      title={
        <span className="flex items-center gap-2 text-sm">
          <TypeMark kind={kind} tone="neutral" />
          <span className="font-medium text-muted">{KIND_WORD[kind]}</span>
          <span className="font-mono text-xs font-normal text-faint">{key}</span>
        </span>
      }
      className="top-[4vh] max-h-[92vh] w-[min(1100px,96vw)]"
    >
      <div className="min-h-full bg-bg">
        {test ? <TestTicket run={run} test={test} onOpen={onOpen} /> : null}
        {found ? <FoundTicket run={run} found={found} onOpen={onOpen} /> : null}
        {fix ? <FixTicket run={run} fix={fix} onOpen={onOpen} /> : null}
      </div>
    </Dialog>
  );
}

type Stand = { word: string; tone: Tone; live?: boolean };

/**
 * The top of the ticket. Many pictures lie side by side and fade into the page under the title;
 * one picture shows whole over a blur of itself.
 */
function Cover({ pictures, title, stand }: { pictures: string[]; title: string; stand: Stand }) {
  const one = pictures.length === 1 ? pictures[0] : undefined;
  const many = pictures.length > 1 ? pictures.slice(0, 5) : [];
  return (
    <header className="relative">
      {one ? (
        <div className="relative h-[320px] overflow-hidden border-b border-line bg-bg-2">
          <Pic
            path={splitAt(one).path}
            className="absolute inset-0 size-full scale-110 opacity-40 blur-2xl"
          />
          <Shot
            path={one}
            caption={title}
            small={false}
            className="relative size-full [&_img]:bg-transparent [&_img]:object-contain"
          />
        </div>
      ) : many.length ? (
        <div className="relative flex h-[260px] gap-0.5 overflow-hidden">
          {many.map((p) => (
            <Pic
              key={p}
              path={splitAt(p).path}
              small
              className="h-full min-w-0 flex-1 opacity-80"
            />
          ))}
          <span aria-hidden className="absolute inset-0 bg-linear-to-t from-bg via-bg/70 to-bg/5" />
        </div>
      ) : null}
      <div
        className={cn("relative grid gap-3 px-10", one ? "pt-7" : many.length ? "-mt-28" : "pt-10")}
      >
        <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.1em] text-muted uppercase">
          <Dot tone={stand.tone} live={stand.live ?? stand.tone === "iris"} className="size-2" />
          {stand.word}
        </span>
        <h1 className="max-w-[820px] font-display text-[30px] leading-[1.2] font-semibold text-balance text-fg">
          {title}
        </h1>
      </div>
    </header>
  );
}

/** Under the cover: the page to read on the left, the facts and actions on the right. */
function Body({ main, rail }: { main: ReactNode; rail: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_250px] gap-12 px-10 pt-8 pb-12 max-md:grid-cols-1">
      <div className="grid min-w-0 content-start gap-11">{main}</div>
      <aside className="sticky top-6 grid content-start gap-7 self-start">{rail}</aside>
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-2xs font-semibold tracking-[0.12em] text-faint uppercase">
      {children}
    </h2>
  );
}

/** One part of the page. */
function Part({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="grid gap-4">
      <Label>
        {title}
        {count === undefined ? null : <span className="text-muted">{count}</span>}
      </Label>
      {children}
    </section>
  );
}

/** A big number for the rail, with an optional bar under it. */
function BigStat({ label, value, of }: { label: string; value: number; of?: number }) {
  return (
    <div className="grid gap-2">
      <Label>{label}</Label>
      <span className="font-display text-[34px] leading-none font-semibold text-fg">
        {value}
        {of === undefined ? null : <span className="text-[20px] text-faint"> / {of}</span>}
      </span>
      {of === undefined ? null : <Meter value={value} max={of} tone="ok" />}
    </div>
  );
}

/** Label and value rows for the rail. */
function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid border-t border-line">
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="flex items-baseline justify-between gap-3 border-b border-line py-2.5 text-sm"
        >
          <dt className="shrink-0 text-faint">{label}</dt>
          <dd className="min-w-0 text-right text-fg">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A small rail part with a label. */
function RailPart({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid gap-2.5">
      <Label>{title}</Label>
      {children}
    </div>
  );
}

/** A heads-up kept quiet: only its mark is in the warning colour. */
function Careful({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-1.5 rounded-[var(--radius-card)] border border-line bg-surface px-3.5 py-3">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg">
        <AlertTriangle aria-hidden className="size-3.5 text-warn" />
        Be careful
      </span>
      <p className="text-sm leading-[1.55] text-muted">{children}</p>
    </div>
  );
}

/** A list the agent wrote as one line, shown as tags. */
function Tags({ text }: { text: string }) {
  const tags = text
    .split(/[;,]\s*/)
    .map((t) => t.trim())
    .filter(Boolean);
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <span
          key={t}
          className="rounded-[var(--radius-small)] bg-surface-2 px-2 py-0.5 font-mono text-2xs text-muted"
        >
          {t}
        </span>
      ))}
    </div>
  );
}

/** What an agent wrote, set off as its own voice. */
function AgentNote({ who, children }: { who: string; children: string }) {
  return (
    <section className="grid gap-3 border-l-2 border-line-2 pl-5">
      <span className="inline-flex items-center gap-2 text-xs font-medium text-muted">
        <Bot aria-hidden className="size-3.5" />
        {who}
      </span>
      <Markdown className="text-muted">{children}</Markdown>
    </section>
  );
}

/** How a problem is sorted, as a quiet dot and word. */
function SortTag({ found, className }: { found: Found; className?: string }) {
  const sort = sortOf(found);
  const [tone, word]: [Tone, string] = isFixed(found)
    ? ["ok", "Fixed"]
    : sort
      ? [SORT_TONE[sort], SORT_WORD[sort]]
      : ["neutral", "Not sorted"];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-muted", className)}>
      <Dot tone={tone} />
      {word}
    </span>
  );
}

/** Problems as picture cards; the ones with no picture follow as rows. A card opens its ticket. */
function Problems({
  run,
  problems,
  onOpen,
}: {
  run: TestRun;
  problems: Found[];
  onOpen: (open: Open) => void;
}) {
  const pictured = problems.filter((f) => f.picture);
  const plain = problems.filter((f) => !f.picture);
  return (
    <div className="grid gap-3">
      {pictured.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
          {pictured.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onOpen({ kind: "found", id: f.id })}
              className="group relative aspect-[16/11] overflow-hidden rounded-[var(--radius-card)] border border-line bg-bg-2 text-left"
            >
              <Pic
                path={splitAt(f.picture ?? "").path}
                small
                alt={f.title}
                className="absolute inset-0 size-full transition-transform duration-300 group-hover:scale-[1.04]"
              />
              <span
                aria-hidden
                className="absolute inset-0 bg-linear-to-t from-bg via-bg/65 via-35% to-transparent to-70%"
              />
              <SortTag
                found={f}
                className="absolute top-2 left-2 rounded-full bg-bg/75 px-2 py-0.5 text-2xs text-fg backdrop-blur"
              />
              <span className="absolute inset-x-0 bottom-0 grid gap-0.5 p-3">
                <span className="font-mono text-2xs text-muted">{foundKey(run, f)}</span>
                <span className="line-clamp-2 text-sm leading-[1.35] font-medium text-fg">
                  {f.title}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
      <Links
        rows={plain.map((f) => ({
          kind: "found",
          key: foundKey(run, f),
          title: f.title,
          word: <SortTag found={f} />,
          open: () => onOpen({ kind: "found", id: f.id }),
        }))}
      />
    </div>
  );
}

/** Linked tickets, a row each; a row opens its ticket. */
function Links({
  rows,
}: {
  rows: {
    kind: Open["kind"];
    rel?: string;
    key: string;
    title: string;
    word: ReactNode;
    open: () => void;
  }[];
}) {
  if (rows.length === 0) return null;
  return (
    <div className="grid border-t border-line">
      {rows.map((r) => (
        <button
          key={r.key}
          type="button"
          onClick={r.open}
          className="group flex w-full items-center gap-3 border-b border-line px-1 py-2.5 text-left text-sm hover:bg-surface"
        >
          <TypeMark kind={r.kind} tone="neutral" />
          {r.rel ? <span className="w-[72px] shrink-0 text-xs text-faint">{r.rel}</span> : null}
          <span className="w-[52px] shrink-0 font-mono text-2xs text-faint">{r.key}</span>
          <span className="min-w-0 flex-1 truncate text-fg">{r.title}</span>
          {r.word}
          <ChevronRight
            aria-hidden
            className="size-3.5 shrink-0 text-faint opacity-0 transition-opacity group-hover:opacity-100"
          />
        </button>
      ))}
    </div>
  );
}

/** Opens a session in the dock. */
function AgentButton({ session, label }: { session: TestSession | undefined; label: string }) {
  const project = useProjectId();
  if (!session || !project) return null;
  return (
    <Button
      variant={isActive(session) ? "iris" : "default"}
      icon={Eye}
      className="w-full"
      onClick={() => showInDock(project, `session:${session.session}`)}
    >
      {label}
    </Button>
  );
}

function pictures(problems: Found[]): string[] {
  return problems.flatMap((f) => (f.picture ? [f.picture] : []));
}

function TestTicket({
  run,
  test,
  onOpen,
}: {
  run: TestRun;
  test: TestCase;
  onOpen: (open: Open) => void;
}) {
  const stand = testStand(run, test);
  const found = foundBy(run, test);
  const starts = test.scenario ? (
    <span className="inline-flex items-center gap-1.5">
      <Clapperboard aria-hidden className="size-3.5 text-faint" />
      <code className="font-mono text-xs">{test.scenario}</code>
    </span>
  ) : (
    "The start"
  );
  return (
    <>
      <Cover pictures={pictures(found)} title={test.title} stand={stand} />
      <Body
        main={
          <>
            {test.text ? (
              <Part title="What it checks">
                <Markdown>{test.text}</Markdown>
              </Part>
            ) : null}
            {found.length ? (
              <Part title="What it found" count={found.length}>
                <Problems run={run} problems={found} onOpen={onOpen} />
              </Part>
            ) : null}
            {test.notes ? <AgentNote who="The play agent wrote">{test.notes}</AgentNote> : null}
          </>
        }
        rail={
          <>
            <BigStat label="Problems found" value={found.length} />
            <Facts
              rows={[
                ["Looks for", test.goal || "—"],
                ["Starts at", starts],
              ]}
            />
            <AgentButton
              session={test.play}
              label={stand.kind === "playing" ? "Watch it play" : "Open its agent"}
            />
          </>
        }
      />
    </>
  );
}

function FoundTicket({
  run,
  found,
  onOpen,
}: {
  run: TestRun;
  found: Found;
  onOpen: (open: Open) => void;
}) {
  const project = useProjectId();
  const [busy, setBusy] = useState<string | null>(null);
  const sort = sortOf(found);
  const test = run.tests.find((t) => t.id === found.test);
  const fix = run.fixes.find((f) => f.id === found.fix);
  const fixed = isFixed(found);
  const decide = async (sorted: "bug" | "meant to be") => {
    if (!project) return;
    setBusy(sorted);
    try {
      await rpc("tests.sort", { project, run: run.id, found: found.id, sorted });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const choices = fixed ? null : (
    <div className="grid gap-2">
      {sort !== "bug" ? (
        <Button loading={busy === "bug"} className="w-full" onClick={() => void decide("bug")}>
          It's a bug, fix it
        </Button>
      ) : null}
      {sort !== "meant" ? (
        <Button
          variant="ghost"
          loading={busy === "meant to be"}
          className="w-full"
          onClick={() => void decide("meant to be")}
        >
          It's meant to be
        </Button>
      ) : null}
    </div>
  );
  const others = test ? foundBy(run, test).filter((f) => f.id !== found.id) : [];
  const open = found.status.trim().toLowerCase() === "open";
  const links = [
    ...(test
      ? [
          {
            kind: "test" as const,
            rel: "Found by",
            key: testKey(run, test),
            title: test.title,
            word: <span className="text-xs text-faint">{testStand(run, test).word}</span>,
            open: () => onOpen({ kind: "test", id: test.id }),
          },
        ]
      : []),
    ...(fix
      ? [
          {
            kind: "fix" as const,
            rel: "Fixed in",
            key: fixKey(run, fix),
            title: fix.title,
            word: <span className="text-xs text-faint">{fixStand(run, fix).word}</span>,
            open: () => onOpen({ kind: "fix", id: fix.id }),
          },
        ]
      : []),
  ];
  return (
    <>
      <Cover
        pictures={found.picture ? [found.picture] : []}
        title={found.title}
        stand={{
          word: found.status,
          tone: fixed ? "ok" : open ? "bad" : "warn",
          live: false,
        }}
      />
      <Body
        main={
          <>
            {sort ? (
              <section className="grid gap-2.5 rounded-[var(--radius-card)] border border-line bg-surface px-5 py-4">
                <Label>
                  <Dot tone={SORT_TONE[sort]} />
                  {sort === "you"
                    ? "The fix agent needs you"
                    : `${SORT_WORD[sort]}${found.decided ? " · you said so" : ""}`}
                </Label>
                {found.why ? (
                  <p className="text-[15px] leading-[1.6] text-fg">{found.why}</p>
                ) : null}
              </section>
            ) : null}
            {found.text ? (
              <Part title="What went wrong">
                <Markdown>{found.text}</Markdown>
              </Part>
            ) : null}
            {found.steps ? (
              <Part title="Steps to see it">
                <Markdown>{found.steps}</Markdown>
              </Part>
            ) : null}
            {links.length ? (
              <Part title="Linked tickets">
                <Links rows={links} />
              </Part>
            ) : null}
            {others.length ? (
              <Part title="Same test also found" count={others.length}>
                <Problems run={run} problems={others} onOpen={onOpen} />
              </Part>
            ) : null}
          </>
        }
        rail={
          <>
            <Facts
              rows={[
                ["Sorted as", <SortTag key="sort" found={found} />],
                ["How sure", found.sure ?? "—"],
                ["Where", found.place ?? "—"],
                ["Kind", found.kind ?? "—"],
              ]}
            />
            {choices}
            <AgentButton session={test?.play} label="Open the agent that found it" />
          </>
        }
      />
    </>
  );
}

function FixTicket({ run, fix, onOpen }: { run: TestRun; fix: Fix; onOpen: (open: Open) => void }) {
  const stand = fixStand(run, fix);
  const mine = problemsOf(run, fix);
  const bugs = mine.filter((f) => sortOf(f) === "bug").length;
  const done = mine.filter(isFixed).length;
  return (
    <>
      <Cover pictures={pictures(mine)} title={fix.title} stand={stand} />
      <Body
        main={
          <>
            {fix.text ? (
              <Part title="The plan">
                <Markdown>{fix.text}</Markdown>
              </Part>
            ) : null}
            {mine.length ? (
              <Part title="What it fixes" count={mine.length}>
                <Problems run={run} problems={mine} onOpen={onOpen} />
              </Part>
            ) : null}
            {fix.notes ? <AgentNote who="The fix agent wrote">{fix.notes}</AgentNote> : null}
          </>
        }
        rail={
          <>
            <BigStat label="Fixed" value={done} of={mine.length} />
            <Facts
              rows={[
                ["Order", `${run.fixes.indexOf(fix) + 1} of ${run.fixes.length}`],
                ["Bugs", String(bugs)],
                ["Problems", String(mine.length)],
              ]}
            />
            <AgentButton
              session={fix.session}
              label={stand.live ? "Watch it fix" : "Open its agent"}
            />
            {fix.careful ? <Careful>{fix.careful}</Careful> : null}
            {fix.retest ? (
              <RailPart title="Play again after">
                <Tags text={fix.retest} />
              </RailPart>
            ) : null}
            {fix.follows ? (
              <RailPart title="Follows your plan">
                <Tags text={fix.follows} />
              </RailPart>
            ) : null}
          </>
        }
      />
    </>
  );
}
