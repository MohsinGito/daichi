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
import { Badge, Button, Dialog, Markdown, Status, type Tone, toneBg } from "@/kit";
import { Clapperboard, Eye } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { Shot } from "../study/parts";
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

/** What kind of ticket it is, as a small shape: a square test, a round problem, a diamond fix. */
export function TypeMark({ kind, tone }: { kind: Open["kind"]; tone: Tone }) {
  return <span aria-hidden className={cn("size-3 shrink-0", TYPE[kind], toneBg[tone])} />;
}

/** The ticket's pop-up over the map: what it is on the left, its details on the right. */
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
  const title = test?.title ?? found?.title ?? fix?.title ?? "";
  return (
    <Dialog
      open={!!(test || found || fix)}
      onOpenChange={(o) => !o && onClose()}
      title={
        <span className="flex items-baseline gap-2.5">
          <span className="font-mono text-xs font-normal text-faint">{key}</span>
          <span className="text-[18px] leading-6">{title}</span>
        </span>
      }
      className="top-[6vh] max-h-[88vh] w-[min(1040px,94vw)]"
    >
      {test ? <TestTicket run={run} test={test} onOpen={onOpen} /> : null}
      {found ? <FoundTicket run={run} found={found} onOpen={onOpen} /> : null}
      {fix ? <FixTicket run={run} fix={fix} onOpen={onOpen} /> : null}
    </Dialog>
  );
}

/** The pop-up's two columns. */
function Sheet({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-7 px-5 pt-5 pb-6">
      <div className="grid min-w-0 flex-[999_1_480px] content-start gap-5.5">{main}</div>
      <aside className="grid min-w-0 max-w-[320px] flex-[1_1_260px] content-start gap-3">
        {side}
      </aside>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** The details box: a label and a value a row. */
function Details({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line">
      <div className="border-b border-line px-3.5 py-2.5 text-sm font-semibold">Details</div>
      <dl className="grid gap-0 px-3.5 py-1.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex gap-3 py-1.5 text-sm">
            <dt className="w-[88px] shrink-0 text-faint">{label}</dt>
            <dd className="min-w-0 text-fg">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Linked tickets, a row each; a row opens its ticket. */
function Links({
  rows,
}: {
  rows: { rel: string; key: string; title: string; word: ReactNode; open: () => void }[];
}) {
  if (rows.length === 0) return null;
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-line">
      {rows.map((r) => (
        <button
          key={r.key}
          type="button"
          onClick={r.open}
          className="flex w-full items-center gap-3 border-b border-line px-3 py-2 text-left text-sm last:border-b-0 hover:bg-surface-2"
        >
          <span className="w-[76px] shrink-0 text-xs text-faint">{r.rel}</span>
          <span className="font-mono text-2xs text-iris-2">{r.key}</span>
          <span className="min-w-0 flex-1 truncate">{r.title}</span>
          {r.word}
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
      onClick={() => showInDock(project, `session:${session.session}`)}
    >
      {label}
    </Button>
  );
}

function sortBadge(f: Found) {
  const sort = sortOf(f);
  if (isFixed(f)) return <Badge tone="ok">Fixed</Badge>;
  if (!sort) return <Badge>Not sorted</Badge>;
  return <Badge tone={SORT_TONE[sort]}>{SORT_WORD[sort]}</Badge>;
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
    <span className="inline-flex items-center gap-1">
      <Clapperboard aria-hidden className="size-3" />
      <code className="font-mono text-xs">{test.scenario}</code>
    </span>
  ) : (
    "The start"
  );
  return (
    <Sheet
      main={
        <>
          {test.text ? (
            <Part title="What it checks">
              <Markdown dense className="text-base text-muted">
                {test.text}
              </Markdown>
            </Part>
          ) : null}
          {test.notes ? (
            <Part title="Its agent's notes">
              <div className="rounded-[var(--radius-card)] border border-dashed border-line-2 px-3.5 py-3">
                <Markdown dense className="text-sm text-muted">
                  {test.notes}
                </Markdown>
              </div>
            </Part>
          ) : null}
          {found.length ? (
            <Part title={`What it found · ${found.length}`}>
              <Links
                rows={found.map((f) => ({
                  rel: "Found",
                  key: foundKey(run, f),
                  title: f.title,
                  word: sortBadge(f),
                  open: () => onOpen({ kind: "found", id: f.id }),
                }))}
              />
            </Part>
          ) : null}
        </>
      }
      side={
        <>
          <Status word={stand.word} tone={stand.tone} live={stand.live} />
          <Details
            rows={[
              ["Type", "Test"],
              ["Goal", test.goal || "—"],
              ["Starts at", starts],
              ["Problems", String(found.length)],
            ]}
          />
          <AgentButton
            session={test.play}
            label={stand.kind === "playing" ? "Watch it play" : "Open its agent"}
          />
        </>
      }
    />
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
    <div className="flex flex-wrap gap-2">
      {sort !== "bug" ? (
        <Button size="sm" loading={busy === "bug"} onClick={() => void decide("bug")}>
          It's a bug, fix it
        </Button>
      ) : null}
      {sort !== "meant" ? (
        <Button
          size="sm"
          variant="ghost"
          loading={busy === "meant to be"}
          onClick={() => void decide("meant to be")}
        >
          It's meant to be
        </Button>
      ) : null}
    </div>
  );
  const others = test ? foundBy(run, test).filter((f) => f.id !== found.id) : [];
  return (
    <Sheet
      main={
        <>
          {sort ? (
            <div
              className={cn(
                "grid gap-1.5 rounded-[var(--radius-card)] border px-3.5 py-3",
                sort === "bug" && "border-bad/30 bg-bad/8",
                sort === "you" && "border-warn/40 bg-warn/10",
                sort === "meant" && "border-info/30 bg-info/8",
                (sort === "repeat" || sort === "other") && "border-line-2 bg-surface-2",
              )}
            >
              <b className="text-xs font-semibold">
                {sort === "you"
                  ? "The fix agent needs you"
                  : `${SORT_WORD[sort]}${found.decided ? " · you said so" : " · why"}`}
              </b>
              {found.why ? <p className="text-base leading-[20px] text-fg">{found.why}</p> : null}
              {sort === "you" ? choices : null}
            </div>
          ) : null}
          {found.text ? (
            <Part title="Description">
              <Markdown dense className="text-base text-muted">
                {found.text}
              </Markdown>
            </Part>
          ) : null}
          {found.steps ? (
            <Part title="Steps to see it">
              <Markdown dense className="text-base text-muted">
                {found.steps}
              </Markdown>
            </Part>
          ) : null}
          {found.picture ? (
            <Part title="Picture">
              <Shot
                path={found.picture}
                caption={found.title}
                small={false}
                className="h-[300px] w-full rounded-[var(--radius-card)] border border-line bg-bg-2 [&_img]:object-contain"
              />
            </Part>
          ) : null}
          <Part title="Linked tickets">
            <Links
              rows={[
                ...(test
                  ? [
                      {
                        rel: "Found by",
                        key: testKey(run, test),
                        title: test.title,
                        word: <Status word={testStand(run, test).word} tone="neutral" />,
                        open: () => onOpen({ kind: "test", id: test.id }),
                      },
                    ]
                  : []),
                ...(fix
                  ? [
                      {
                        rel: "Fixed in",
                        key: fixKey(run, fix),
                        title: fix.title,
                        word: <Status {...fixStand(run, fix)} />,
                        open: () => onOpen({ kind: "fix", id: fix.id }),
                      },
                    ]
                  : []),
                ...others.map((f) => ({
                  rel: "Same test",
                  key: foundKey(run, f),
                  title: f.title,
                  word: sortBadge(f),
                  open: () => onOpen({ kind: "found", id: f.id }),
                })),
              ]}
            />
          </Part>
        </>
      }
      side={
        <>
          <span>
            <Badge
              tone={fixed ? "ok" : found.status.trim().toLowerCase() === "open" ? "bad" : "warn"}
              className="h-6 px-2.5 text-xs font-semibold tracking-wide uppercase"
            >
              {found.status}
            </Badge>
          </span>
          <Details
            rows={[
              ["Type", "Problem"],
              ["Sorted as", sortBadge(found)],
              ["How sure", found.sure ?? "—"],
              ["Where", found.place ?? "—"],
              ["Kind", found.kind ?? "—"],
              ["Found by", test ? `${testKey(run, test)} · ${test.title}` : "—"],
              ["Fix", fix ? `${fixKey(run, fix)} · ${fix.title}` : "None yet"],
            ]}
          />
          {sort !== "you" ? choices : null}
          <AgentButton session={test?.play} label="Open the agent that found it" />
        </>
      }
    />
  );
}

function FixTicket({ run, fix, onOpen }: { run: TestRun; fix: Fix; onOpen: (open: Open) => void }) {
  const stand = fixStand(run, fix);
  const mine = problemsOf(run, fix);
  return (
    <Sheet
      main={
        <>
          {fix.text ? (
            <Part title="The plan">
              <Markdown dense className="text-base text-muted">
                {fix.text}
              </Markdown>
            </Part>
          ) : null}
          <table className="w-full border-collapse text-sm">
            <tbody>
              {(
                [
                  ["Follows your plan", fix.follows, "text-fg"],
                  ["Careful", fix.careful, "text-warn"],
                  ["Play again after", fix.retest, "text-fg"],
                ] as const
              ).map(([label, value, tone]) =>
                value ? (
                  <tr key={label}>
                    <th
                      scope="row"
                      className={cn(
                        "w-[140px] border border-line bg-bg-2 px-3 py-2 text-left align-top font-semibold",
                        tone,
                      )}
                    >
                      {label}
                    </th>
                    <td className="border border-line px-3 py-2">{value}</td>
                  </tr>
                ) : null,
              )}
            </tbody>
          </table>
          <Part title={`Its problems · ${mine.length}`}>
            <Links
              rows={mine.map((f) => ({
                rel: "Fixes",
                key: foundKey(run, f),
                title: f.title,
                word: sortBadge(f),
                open: () => onOpen({ kind: "found", id: f.id }),
              }))}
            />
          </Part>
          {fix.notes ? (
            <Part title="What the fix agent wrote">
              <div className="rounded-[var(--radius-card)] border border-dashed border-line-2 px-3.5 py-3">
                <Markdown dense className="text-sm text-muted">
                  {fix.notes}
                </Markdown>
              </div>
            </Part>
          ) : null}
        </>
      }
      side={
        <>
          <Status word={stand.word} tone={stand.tone} live={stand.live} />
          <Details
            rows={[
              ["Type", "Fix"],
              ["Order", `${run.fixes.indexOf(fix) + 1} of ${run.fixes.length}`],
              ["Bugs", String(mine.filter((f) => sortOf(f) === "bug").length)],
              ["Fixed", String(mine.filter(isFixed).length)],
            ]}
          />
          <AgentButton
            session={fix.session}
            label={stand.live ? "Watch it fix" : "Open its agent"}
          />
        </>
      }
    />
  );
}
