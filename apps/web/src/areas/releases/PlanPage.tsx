import { type CSSProperties, type ReactNode, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { dragRef } from "@/data/attach";
import { rpc } from "@/data/core";
import { useThumbs } from "@/data/project";
import { useRpc } from "@/data/queries";
import { NoteInput } from "@/feedback/NoteInput";
import type { Board } from "@/generated/Board";
import type { BoardItem } from "@/generated/BoardItem";
import type { Task } from "@/generated/Task";
import { Button, IconButton, Markdown, stripFrontmatter } from "@/kit";
import {
  ArrowDownIcon,
  Check,
  MaximizeIcon,
  MessageIcon,
  PointerIcon,
  Sparkles,
  X,
} from "@/kit/icons";
import { fileUrl } from "@/lib/core";
import { SaveAs } from "@/saveas";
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
import { planText } from "./planText";
import { gameVisual, type PlanStep, planStory, STEP_TYPES, writtenParts } from "./visuals";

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

/** The task's plan page, as its agent writes it: `tasks/<task>/page.md` beside the task file. */
const planFile = (task: Task) => task.path.replace(/\.md$/, "/page.md");

/**
 * The task's plan as a page to scroll. When its agent wrote one (`planFile`), that page: its words,
 * with the plan board items it names drawn in place. Otherwise drawn from the sub-plan: what gets done, each thing to see in the order the
 * player meets it (beside the game's own screen when it has one), and the choices that are the
 * user's, with a list of the steps up top saying where each stands. It is drawn from the task's
 * corner of the release's plan board: answers, picks and marks made here save to the board.
 * Expand shows it over the whole releases area.
 */
export function PlanPage({
  task,
  board,
  items,
}: {
  task: Task;
  board: Board;
  /** The sub-plan's items (`subPlan`). */
  items: BoardItem[];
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
  const file = useRpc(
    "file.read",
    plan.projectId ? { project: plan.projectId, path: planFile(task) } : null,
  );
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

  if (file.isLoading || (!file.data && items.length === 0)) return null;

  const page = file.data ? (
    <Written text={stripFrontmatter(file.data.text)} plan={plan} built={built} say={say} />
  ) : (
    <div className="grid min-w-0 gap-8">
      {story.title || story.says.length > 0 ? (
        <section className="grid gap-2">
          <Heading>What you'll get</Heading>
          {story.title ? (
            <p className="text-xl leading-snug font-semibold text-fg">{story.title}</p>
          ) : null}
          {story.says.map((n) => (
            <Words key={n.id} item={n} />
          ))}
        </section>
      ) : null}

      {story.steps.length > 1 || story.calls.length > 0 ? (
        <nav aria-label="Steps" className="grid gap-0.5 border-l-2 border-line pl-3">
          {story.steps.map((s, n) => (
            <Contents
              key={s.item.id}
              n={String(n + 1)}
              title={stepTitle(s.item)}
              to={stepAnchor(s.item.id)}
              state={stepState(s)}
            />
          ))}
          {story.calls.length > 0 ? (
            <Contents
              n="·"
              title="Your call"
              to={CALLS}
              state={story.calls.some((c) => !c.answer) ? "pick" : null}
            />
          ) : null}
        </nav>
      ) : null}

      {story.steps.map((s, n) => (
        <Step
          key={s.item.id}
          step={s}
          n={n + 1}
          title={stepTitle(s.item)}
          plan={plan}
          built={built}
          say={say}
        />
      ))}

      {story.calls.length > 0 ? (
        <section id={CALLS} className="grid scroll-mt-4 gap-2.5">
          <Heading>Your call</Heading>
          {story.calls.map((c) => (
            <Shown key={c.id} item={c} plan={plan} say={say} />
          ))}
        </section>
      ) : null}

      {story.yours.length > 0 ? (
        <section className="grid gap-2 border-t border-line pt-6">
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

  const saveAs = plan.projectId ? (
    <SaveAs
      doc={{
        project: plan.projectId,
        path: planFile(task),
        title: task.title,
        read: () =>
          planText(task.title, board, file.data && stripFrontmatter(file.data.text), story),
      }}
    />
  ) : null;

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
                {saveAs}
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
        <div className="grid gap-2">
          <span className="flex items-center gap-1.5 justify-self-end">
            {saveAs}
            <Button size="sm" variant="ghost" icon={MaximizeIcon} onClick={() => setFull(true)}>
              Expand
            </Button>
          </span>
          {page}
        </div>
      )}
      <Player plan={plan} />
    </BoardProvider>
  );
}

/** The page the agent wrote: its words, and each board item it names drawn where it names it. */
function Written({
  text,
  plan,
  built,
  say,
}: {
  text: string;
  plan: PlanBoardState;
  built: boolean;
  say: Say;
}) {
  const parts = useMemo(() => writtenParts(text), [text]);
  return (
    <div className="grid min-w-0 gap-6">
      {parts.map((p) => {
        if ("text" in p) return <Markdown key={p.key}>{p.text}</Markdown>;
        const item = plan.board.items.find((i) => i.id === p.id);
        if (!item)
          return (
            <p key={p.key} className="text-xs text-faint">
              Not in this task's corner of the plan board: {p.id}
            </p>
          );
        return STEP_TYPES.has(item.type) ? (
          <Step
            key={p.key}
            step={{ item, questions: [] }}
            n={null}
            title={p.caption || null}
            plan={plan}
            built={built}
            say={say}
          />
        ) : (
          <Shown key={p.key} item={item} plan={plan} say={say} />
        );
      })}
    </div>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <h3 className="text-2xs font-semibold tracking-wider text-accent-2 uppercase">{children}</h3>
  );
}

/** Where the "Your call" section is, for the steps list. */
const CALLS = "plan-calls";

/** Where a step stands, as the steps list says it. */
type StepState = "this" | "not" | "asks" | null;

const stepState = (s: PlanStep): StepState =>
  s.item.mark === "this" || s.item.mark === "not"
    ? s.item.mark
    : s.questions.some((q) => !q.answer)
      ? "asks"
      : null;

const STATE: Record<NonNullable<StepState> | "pick", { label: string; tone: string }> = {
  this: { label: "✓ looks right", tone: "text-accent" },
  not: { label: "✕ change it", tone: "text-bad" },
  asks: { label: "has a question", tone: "text-warn" },
  pick: { label: "pick one", tone: "text-warn" },
};

/** One line of the steps list: jumps to its part of the page. */
function Contents({
  n,
  title,
  to,
  state,
}: {
  n: string;
  title: string;
  to: string;
  state: StepState | "pick";
}) {
  return (
    <button
      type="button"
      onClick={() =>
        document.getElementById(to)?.scrollIntoView({ behavior: "smooth", block: "start" })
      }
      className="flex items-baseline gap-2.5 py-1 text-left text-sm text-muted transition-colors duration-[var(--dur-fast)] hover:text-fg"
    >
      <span className="w-3.5 shrink-0 text-faint tabular-nums">{n}</span>
      <span className="min-w-0 truncate">{title}</span>
      {state ? (
        <span className={`ml-auto shrink-0 text-xs ${STATE[state].tone}`}>
          {STATE[state].label}
        </span>
      ) : null}
    </button>
  );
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
  title,
  plan,
  built,
  say,
}: {
  step: PlanStep;
  /** Its number in the drawn page; a written page numbers its own. */
  n: number | null;
  /** Its heading; none when a written page's own words say what it is. */
  title: string | null;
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
      <Pictured label={built ? "Built" : "In the game now"} drag={`file:${game.path}`}>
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
      {title ? (
        <header className="flex flex-wrap items-center gap-2">
          {n === null ? null : <Num n={n} />}
          <h4 className="min-w-0 text-md font-semibold text-fg">{title}</h4>
          {item.by === "agent" ? (
            <Sparkles aria-label="By the agent" className="size-3.5 text-iris-2" />
          ) : null}
        </header>
      ) : null}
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
        <div className="flex items-center gap-2 pt-1 text-xs text-faint">
          <span className="h-px flex-1 bg-line" />
          <ArrowDownIcon aria-hidden className="size-3.5" />
          {step.next}
          <span className="h-px flex-1 bg-line" />
        </div>
      ) : null}
    </section>
  );
}

function Pictured({
  label,
  drag,
  children,
}: {
  label: string | null;
  /** What it drags into the agent chat as (`file:<path>`). */
  drag?: string;
  children: ReactNode;
}) {
  return (
    <figure {...(drag ? dragRef(drag) : {})} className="grid min-w-0 gap-1.5">
      {label ? <figcaption className="text-xs font-medium text-muted">{label}</figcaption> : null}
      {children}
    </figure>
  );
}
