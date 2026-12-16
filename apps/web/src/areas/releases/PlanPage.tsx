import { type CSSProperties, type ReactNode, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { rpc } from "@/data/core";
import { useThumbs } from "@/data/project";
import { NoteInput } from "@/feedback/NoteInput";
import type { Board } from "@/generated/Board";
import type { BoardItem } from "@/generated/BoardItem";
import type { Task } from "@/generated/Task";
import { Button, IconButton } from "@/kit";
import {
  ArrowDownIcon,
  Check,
  ChevronRight,
  MaximizeIcon,
  MessageIcon,
  PointerIcon,
  Sparkles,
  X,
} from "@/kit/icons";
import { fileUrl, previewUrl } from "@/lib/core";
import {
  BoardProvider,
  ItemBody,
  Mockup,
  type PlanBoardState,
  Player,
  useCanvasView,
  usePlanBoard,
} from "./board";
import { useUi } from "./board/state";
import { itemSize } from "./plan";
import { gameVisual, type PlanStep, planStory } from "./visuals";

/** What a step is called when its item has no title. */
const KIND: Record<string, string> = {
  mockup: "Screen",
  image: "Picture",
  sketch: "Sketch",
  clip: "Clip",
  storyboard: "Storyboard",
  card: "Moment",
};

const stepTitle = (item: BoardItem) => item.title ?? item.shows ?? KIND[item.type] ?? item.type;
const stepAnchor = (id: string) => `plan-step-${id}`;
/** What one part of a storyboard or compare is called. */
const partKind = (item: BoardItem) => (item.type === "compare" ? "option" : "panel");

/** Sends the user's words about an item (or one panel or option of it) to the task. */
type Say = (item: BoardItem, part: number | null, text: string) => void;

/**
 * The task's sub-plan as a page to scroll: what gets done, each thing to see in the order the
 * player meets it (beside the game's own screen when it has one), and the choices that are the
 * user's. It is the same corner of the release's plan board as `PlanCanvas`, drawn from the same
 * items: answers, picks and marks made here save to the board. `bar` sits at its top left (the
 * switch to the board). Expand shows it over the whole releases area.
 */
export function PlanPage({
  task,
  board,
  items,
  bar,
}: {
  task: Task;
  board: Board;
  /** The sub-plan's items (`subPlan`). */
  items: BoardItem[];
  bar?: ReactNode;
}) {
  const canvas = useCanvasView(`task-page:${task.id}`);
  const sub = useMemo(() => ({ ...board, items, changed: [], removed: [] }), [board, items]);
  // The release's own board key, so what's changed here is saved to the plan board.
  const plan = usePlanBoard({ key: task.release, board: sub }, 0, canvas.viewCenter);
  const ctx = useMemo(() => ({ plan, canvas }), [plan, canvas]);
  const story = useMemo(
    () => planStory(plan.board.items, task.from),
    [plan.board.items, task.from],
  );
  const built = task.status === "review" || task.status === "done";
  // What the user says about a picture is a comment on the task, naming the board item.
  const say: Say = (item, part, text) => {
    if (!plan.projectId) return;
    const title = `"${stepTitle(item)}"`;
    const where = part === null ? title : `${partKind(item)} ${part} of ${title}`;
    const ref = `${item.id}${part === null ? "" : `#${part}`}`;
    rpc("task.comment", {
      project: plan.projectId,
      id: task.id,
      text: `About ${where} on the plan (board item \`${ref}\`): ${text.trim()}`,
    }).catch((e: Error) => toast.error(e.message));
  };
  const [full, setFull] = useState(false);
  const area = full ? document.getElementById("releases-body") : null;

  useEffect(() => {
    if (!full) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || (e.target as Element | null)?.closest("textarea,input")) return;
      e.stopPropagation();
      setFull(false);
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [full]);

  const page = (
    <div className="grid min-w-0 gap-7">
      {story.title || story.says.length > 0 ? (
        <section className="grid gap-2">
          <Heading>What you'll get</Heading>
          {story.title ? (
            <p className="text-lg leading-snug font-semibold text-fg">{story.title}</p>
          ) : null}
          {story.says.map((n) => (
            <Words key={n.id} item={n} />
          ))}
        </section>
      ) : null}

      {story.steps.length > 1 ? (
        <section className="grid gap-2">
          <Heading>How it plays</Heading>
          <ol className="flex flex-wrap items-center gap-1.5">
            {story.steps.map((s, n) => (
              <li key={s.item.id} className="flex items-center gap-1.5">
                {n > 0 ? <ChevronRight aria-hidden className="size-3.5 text-faint" /> : null}
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById(stepAnchor(s.item.id))
                      ?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                  className="flex items-center gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-1.5 pr-2.5 text-left transition-colors duration-[var(--dur-fast)] hover:border-line-2 hover:bg-surface-2"
                >
                  <Peek item={s.item} plan={plan} />
                  <Num n={n + 1} />
                  <span className="max-w-36 truncate text-xs text-fg">{stepTitle(s.item)}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {story.steps.map((s, n) => (
        <Step key={s.item.id} step={s} n={n + 1} plan={plan} built={built} say={say} />
      ))}

      {story.calls.length > 0 ? (
        <section className="grid gap-2.5">
          <Heading>Your call</Heading>
          {story.calls.map((c) => (
            <Shown key={c.id} item={c} plan={plan} say={say} />
          ))}
        </section>
      ) : null}

      {story.yours.length > 0 ? (
        <section className="grid gap-2">
          <Heading>Your notes</Heading>
          {story.yours.map((n) =>
            n.type === "voice" ? (
              <Shown key={n.id} item={n} plan={plan} />
            ) : (
              <Words key={n.id} item={n} />
            ),
          )}
        </section>
      ) : null}
    </div>
  );

  return (
    <BoardProvider value={ctx}>
      {area ? (
        createPortal(
          <div className="absolute inset-0 z-30 overflow-auto bg-bg">
            <div className="mx-auto grid max-w-3xl gap-5 px-6 py-5">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-muted">
                  {task.title} · Plan
                </span>
                <IconButton
                  icon={X}
                  label="Close full screen"
                  size="sm"
                  onClick={() => setFull(false)}
                />
              </div>
              {page}
            </div>
          </div>,
          area,
        )
      ) : (
        <>
          <div className="flex items-center gap-2">
            {bar}
            <span className="ml-auto">
              <Button size="sm" variant="ghost" icon={MaximizeIcon} onClick={() => setFull(true)}>
                Expand
              </Button>
            </span>
          </div>
          {page}
        </>
      )}
      <Player plan={plan} />
    </BoardProvider>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return <h3 className="text-xs font-semibold text-accent-2">{children}</h3>;
}

function Num({ n }: { n: number }) {
  return (
    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-surface-3 text-2xs font-semibold text-fg tabular-nums">
      {n}
    </span>
  );
}

/** A note's words, as the page's own text. */
function Words({ item }: { item: BoardItem }) {
  return (
    <div className="text-base leading-relaxed text-fg">
      {item.title ? <div className="font-semibold">{item.title}</div> : null}
      <div className="break-words whitespace-pre-wrap">{item.text}</div>
    </div>
  );
}

/** A step's small picture in the strip (Mosim's preview of it), when it has one. */
function Peek({ item, plan }: { item: BoardItem; plan: PlanBoardState }) {
  const [missing, setMissing] = useState(false);
  const pictured = item.type === "mockup" || item.type === "image";
  if (!pictured || !item.src || !plan.projectId || missing) return null;
  return (
    <img
      src={previewUrl(plan.projectId, `${plan.board.dir}/${item.src}`)}
      alt=""
      draggable={false}
      decoding="async"
      onError={() => setMissing(true)}
      className="h-12 w-8 shrink-0 rounded-[var(--radius-small)] border border-line bg-bg-2 object-cover object-top"
    />
  );
}

/** The box a board item is drawn in on the page: its own shape, wide enough to read. */
function shownBox(item: BoardItem): { style: CSSProperties; scrolls: boolean } {
  const [w, h] = itemSize(item);
  if (item.type === "storyboard" || item.type === "compare" || item.type === "card")
    return { style: { width: w, height: h }, scrolls: true };
  if (item.type === "question" || item.type === "voice")
    return { style: { width: "100%", maxWidth: 520 }, scrolls: false };
  if (item.type === "mockup") {
    const [sw, sh] = item.size ?? [390, 844];
    return {
      style: { width: sw > sh ? 520 : 260, maxWidth: "100%", aspectRatio: `${sw} / ${sh}` },
      scrolls: false,
    };
  }
  return {
    style: { width: Math.min(520, Math.max(280, w)), maxWidth: "100%", aspectRatio: `${w} / ${h}` },
    scrolls: false,
  };
}

/**
 * One board item as the board draws it, sized for the page. With `say`, the speech bubble on one
 * of its panels or options opens a box for words about that part.
 */
function Shown({ item, plan, say }: { item: BoardItem; plan: PlanBoardState; say?: Say }) {
  const editing = useUi(plan, (s) => s.editing === item.id);
  const part = useUi(plan, (s) => (s.part?.id === item.id ? s.part.n : null));
  const closePart = () => plan.ui.setState({ part: null });
  const { style, scrolls } = shownBox(item);
  const body =
    item.type === "mockup" ? (
      <div
        style={style}
        className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface"
      >
        {item.src ? <Mockup item={item} plan={plan} open={editing} play /> : null}
      </div>
    ) : (
      <div style={style}>
        <ItemBody item={item} plan={plan} editing={false} onEdited={() => {}} />
      </div>
    );
  return (
    <>
      {scrolls ? <div className="max-w-full overflow-x-auto pb-1">{body}</div> : body}
      {say && part !== null ? (
        <NoteInput
          label={`${partKind(item)} ${part}`}
          onSave={(text) => {
            say(item, part, text);
            closePart();
          }}
          onCancel={closePart}
        />
      ) : null}
    </>
  );
}

/** One thing to see: its picture, the game's own screen beside it, and what the user says. */
function Step({
  step,
  n,
  plan,
  built,
  say,
}: {
  step: PlanStep;
  n: number;
  plan: PlanBoardState;
  /** The task is built: the game's screen is what it made. */
  built: boolean;
  say: Say;
}) {
  const { item } = step;
  const thumbs = useThumbs();
  const [saying, setSaying] = useState(false);
  const editing = useUi(plan, (s) => s.editing === item.id);
  const game = item.shows && thumbs ? gameVisual(item.shows, thumbs.shots, thumbs.dir) : null;
  const html = item.type === "mockup" && !!item.src?.toLowerCase().endsWith(".html");
  const mark = (value: "this" | "not") =>
    plan.act.update(
      item.id,
      ({ mark: was, ...rest }) => (was === value ? rest : { ...rest, mark: value }),
      `mark:${item.id}`,
    );
  const planned = (
    <Pictured label={game ? "The plan" : null}>
      <Shown item={item} plan={plan} say={say} />
    </Pictured>
  );
  const inGame =
    game && plan.projectId ? (
      <Pictured label={built ? "Built" : "In the game now"}>
        <img
          src={fileUrl(plan.projectId, game.path)}
          alt={`${stepTitle(item)} in the game`}
          draggable={false}
          className="w-[260px] max-w-full rounded-[var(--radius-card)] border border-line bg-bg-2"
        />
      </Pictured>
    ) : null;
  return (
    <section id={stepAnchor(item.id)} className="grid scroll-mt-4 gap-2.5">
      <header className="flex flex-wrap items-center gap-2">
        <Num n={n} />
        <h4 className="min-w-0 text-md font-semibold text-fg">{stepTitle(item)}</h4>
        {item.by === "agent" ? (
          <Sparkles aria-label="By the agent" className="size-3.5 text-iris-2" />
        ) : null}
      </header>
      <div className="flex flex-wrap items-start gap-4">
        {/* Before the build: the game now, then the plan. After it: the plan, then what got built. */}
        {built ? planned : inGame}
        {built ? inGame : planned}
      </div>
      <div className="flex flex-wrap items-center gap-1.5" data-float>
        <Button
          size="sm"
          variant={item.mark === "this" ? "primary" : "default"}
          icon={Check}
          aria-pressed={item.mark === "this"}
          onClick={() => mark("this")}
        >
          This is it
        </Button>
        <Button
          size="sm"
          variant={item.mark === "not" ? "danger" : "default"}
          icon={X}
          aria-pressed={item.mark === "not"}
          onClick={() => mark("not")}
        >
          Not like this
        </Button>
        {html ? (
          <Button
            size="sm"
            variant={editing ? "iris" : "default"}
            icon={PointerIcon}
            aria-pressed={editing}
            onClick={() => plan.ui.setState({ editing: editing ? null : item.id })}
          >
            {editing ? "Click a part, or highlight words" : "Point at a part"}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="default"
          icon={MessageIcon}
          aria-expanded={saying}
          onClick={() => setSaying((on) => !on)}
        >
          Say what to change
        </Button>
      </div>
      {saying ? (
        <NoteInput
          label={stepTitle(item)}
          onSave={(text) => {
            say(item, null, text);
            setSaying(false);
          }}
          onCancel={() => setSaying(false)}
        />
      ) : null}
      {step.questions.map((q) => (
        <Shown key={q.id} item={q} plan={plan} />
      ))}
      {step.next ? (
        <div className="flex items-center gap-1.5 pt-1 text-xs text-muted">
          <ArrowDownIcon aria-hidden className="size-3.5" />
          {step.next}
        </div>
      ) : null}
    </section>
  );
}

function Pictured({ label, children }: { label: string | null; children: ReactNode }) {
  return (
    <figure className="grid min-w-0 gap-1.5">
      {label ? <figcaption className="text-xs font-medium text-muted">{label}</figcaption> : null}
      {children}
    </figure>
  );
}
