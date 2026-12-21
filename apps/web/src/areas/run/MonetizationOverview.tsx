import type { ReactNode } from "react";
import { dragRef, spotRef } from "@/data/attach";
import { useContent, useMissing } from "@/data/project";
import type { RunSection } from "@/generated/RunSection";
import type { ValueFormat } from "@/generated/ValueFormat";
import { Badge, Button, Card, CardHead, EmptyState, Stat } from "@/kit";
import { CircleAlert, Gem, type IconType, ImagePlay, Plus, RefreshCw, Zap } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { ago, useCall } from "./data";
import { JobButton } from "./JobButton";
import { formatValue, isObject } from "./model";

type Obj = Record<string, unknown>;

const SHOWN = 5;

/**
 * Monetization at a glance: the headline numbers the game measures, then how it makes money
 * (what's on sale, where ads show, which offers pop up when), then what needs a look. Every row
 * opens its item.
 */
export function MonetizationOverview({
  file,
  catalog,
  section,
  runtime,
  open,
  createCatalog,
}: {
  /** The catalog file, project-relative. */
  file: string;
  catalog: Obj | undefined;
  section: RunSection | undefined;
  runtime: boolean;
  open: (tab: string, id?: string) => void;
  createCatalog: () => void;
}) {
  const list = (key: string): Obj[] => {
    const value = catalog?.[key];
    return Array.isArray(value) ? (value.filter(isObject) as Obj[]) : [];
  };
  const products = list("products");
  const placements = list("placements");
  const triggers = list("triggers");
  const currency = typeof catalog?.currency === "string" ? catalog.currency : "USD";
  const measured = section?.adapter.exports.includes("overview") ?? false;
  const pages = section?.views.length ?? 0;
  const items = products.length + placements.length + triggers.length;

  if (items === 0 && !measured && pages === 0) {
    return (
      <EmptyState
        art="coin"
        title="See how this game makes money"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <JobButton section="monetization" job="setup" title="Set up monetization">
              Set up
            </JobButton>
            {runtime && !catalog ? <Button onClick={createCatalog}>Start empty</Button> : null}
          </div>
        }
      >
        The agent finds the game's purchases, ads and offers, then builds this tab around them:
        what's on sale, where ads show, and the numbers.
      </EmptyState>
    );
  }

  const offerName = (id: unknown) => {
    const hit = [...products, ...placements].find((p) => p.id === id);
    return hit ? String(hit.name ?? hit.id) : undefined;
  };

  return (
    <div className="min-h-0 flex-1 overflow-auto bg-bg-2">
      <div className="mx-auto grid max-w-[1260px] gap-7 px-7 pt-8 pb-16">
        {section ? <Numbers section={section} measured={measured} currency={currency} /> : null}
        {items > 0 || runtime ? (
          <section className="grid gap-3">
            <Heading>How it makes money</Heading>
            <div className="grid gap-3 lg:grid-cols-3">
              <Lane
                drag={dragRef(spotRef(file, "/products"), "Purchases")}
                icon={Gem}
                tone="var(--accent)"
                title="Purchases"
                what="Things players buy"
                count={products.length}
                onOpen={() => open("products")}
              >
                {products.slice(0, SHOWN).map((p) => (
                  <Row
                    key={String(p.id)}
                    drag={dragRef(`product:${String(p.id)}`, String(p.name ?? p.id))}
                    onClick={() => open("products", String(p.id))}
                    title={String(p.name ?? p.id)}
                    sub={contents(p)}
                    end={
                      isObject(p.price) && typeof p.price.usd === "number"
                        ? formatValue(p.price.usd, "money", currency)
                        : "no price"
                    }
                  />
                ))}
              </Lane>
              <Lane
                drag={dragRef(spotRef(file, "/placements"), "Ads")}
                icon={ImagePlay}
                tone="var(--info)"
                title="Ads"
                what="Where players see ads"
                count={placements.length}
                onOpen={() => open("placements")}
              >
                {placements.slice(0, SHOWN).map((p) => (
                  <Row
                    key={String(p.id)}
                    drag={dragRef(`placement:${String(p.id)}`, words(p.id))}
                    onClick={() => open("placements", String(p.id))}
                    title={words(p.id)}
                    sub={
                      isObject(p.reward)
                        ? `Gives ${String(p.reward.amount)} ${String(p.reward.item)}`
                        : typeof p.screen === "string"
                          ? `On ${p.screen}`
                          : undefined
                    }
                    end={
                      <span className="flex items-center gap-1.5">
                        {cap(p.cap)}
                        <Badge>{String(p.type ?? "ad")}</Badge>
                      </span>
                    }
                  />
                ))}
              </Lane>
              <Lane
                drag={dragRef(spotRef(file, "/triggers"), "Offers")}
                icon={Zap}
                tone="var(--iris)"
                title="Offers"
                what="What pops up, and when"
                count={triggers.length}
                onOpen={() => open("triggers")}
              >
                {triggers.slice(0, SHOWN).map((t, i) => (
                  <Row
                    key={String(t.id)}
                    drag={dragRef(spotRef(file, `/triggers/${i}`), `Offer ${words(t.id)}`)}
                    onClick={() => open("triggers", String(t.id))}
                    title={offerName(t.offer) ?? words(t.offer || "No offer")}
                    sub={`When ${typeof t.when === "string" ? words(t.when).toLowerCase() : JSON.stringify(t.when ?? "")}`}
                    end={cap(t.cap)}
                  />
                ))}
              </Lane>
            </div>
          </section>
        ) : null}
        {items > 0 ? (
          <Attention
            file={file}
            products={products}
            placements={placements}
            triggers={triggers}
            offerName={offerName}
            open={open}
          />
        ) : null}
      </div>
    </div>
  );
}

function Heading({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline gap-3">
      <h2 className="text-md font-semibold tracking-[-0.01em] text-fg">{children}</h2>
      {aside ? <span className="text-xs text-faint">{aside}</span> : null}
    </div>
  );
}

interface Tile {
  label: string;
  value: unknown;
  format?: ValueFormat;
  hint?: string;
}

/** The adapter's `overview()` tiles, or a plain line saying nothing is measured. */
function Numbers({
  section,
  measured,
  currency,
}: {
  section: RunSection;
  measured: boolean;
  currency: string;
}) {
  const { query, run } = useCall(
    section.id,
    measured ? "overview" : undefined,
    {},
    section.refresh,
    section.adapter.hash,
  );
  if (!measured) {
    return (
      <section className="grid gap-3">
        <Heading>Numbers</Heading>
        <Card className="flex items-center gap-3 px-4 py-3">
          <span className="text-sm text-muted">Sales and ad numbers: not measured yet.</span>
          <span className="ml-auto">
            <JobButton
              section="monetization"
              job="setup"
              title="Set up monetization"
              size="sm"
              variant="default"
            >
              Connect numbers
            </JobButton>
          </span>
        </Card>
      </section>
    );
  }
  const value = query.data?.value;
  const tiles = (Array.isArray(value) ? value : []).filter(
    (t): t is Tile => isObject(t) && typeof t.label === "string",
  );
  return (
    <section className="grid gap-3">
      <Heading
        aside={
          <span className="inline-flex items-center gap-2">
            measured by the game
            {query.data ? ` · ${ago(query.data.at)}` : ""}
            <button
              type="button"
              aria-label="Refresh"
              className="text-faint hover:text-fg"
              onClick={() => void run()}
            >
              <RefreshCw className={cn("size-3", query.isFetching && "animate-spin")} />
            </button>
          </span>
        }
      >
        Numbers
      </Heading>
      {query.error ? (
        <p className="flex items-center gap-2 text-sm text-bad">
          <CircleAlert className="size-4" /> {query.error.message}
        </p>
      ) : (
        <div
          {...dragRef(`file:${section.adapter.path}`, "Monetization numbers")}
          className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3"
        >
          {query.isLoading
            ? Array.from({ length: 4 }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: placeholders
                <Stat key={i} label="…" value="—" />
              ))
            : tiles.map((t) => (
                <Stat
                  key={t.label}
                  label={t.label}
                  value={formatValue(t.value, t.format ?? "number", currency)}
                  hint={t.hint}
                />
              ))}
        </div>
      )}
    </section>
  );
}

function Lane({
  drag,
  icon: Icon,
  tone,
  title,
  what,
  count,
  onOpen,
  children,
}: {
  /** What the lane drags into Ask Daichi as (its list in the catalog). */
  drag: ReturnType<typeof dragRef>;
  icon: IconType;
  tone: string;
  title: string;
  what: string;
  count: number;
  onOpen: () => void;
  children: ReactNode;
}) {
  return (
    <Card {...drag} className="flex flex-col overflow-hidden">
      <CardHead
        icon={
          <span
            className="grid size-7 place-items-center rounded-[var(--radius-control)]"
            style={{ background: `color-mix(in srgb, ${tone} 16%, transparent)`, color: tone }}
          >
            <Icon className="size-4" />
          </span>
        }
        title={title}
        description={what}
        actions={
          <Button size="sm" variant="ghost" onClick={onOpen}>
            {count > SHOWN ? `All ${count}` : "Open"}
          </Button>
        }
      />
      <div className="grid flex-1 content-start p-1.5">
        {count === 0 ? (
          <button
            type="button"
            onClick={onOpen}
            className="flex items-center gap-2 rounded-[var(--radius-control)] px-2.5 py-3 text-sm text-faint hover:bg-surface-2 hover:text-fg"
          >
            <Plus className="size-4" /> None yet. Add one
          </button>
        ) : (
          children
        )}
        {count > SHOWN ? (
          <button
            type="button"
            onClick={onOpen}
            className="px-2.5 py-1.5 text-left text-xs text-faint hover:text-fg"
          >
            {count - SHOWN} more
          </button>
        ) : null}
      </div>
    </Card>
  );
}

function Row({
  title,
  sub,
  end,
  drag,
  onClick,
}: {
  title: string;
  sub?: string | undefined;
  end?: ReactNode;
  drag: ReturnType<typeof dragRef>;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      {...drag}
      onClick={onClick}
      className="flex items-center gap-3 rounded-[var(--radius-control)] px-2.5 py-2 text-left hover:bg-surface-2"
    >
      <span className="grid min-w-0 flex-1">
        <span className="truncate text-sm font-medium text-fg">{title}</span>
        {sub ? <span className="truncate text-xs text-faint">{sub}</span> : null}
      </span>
      {end ? <span className="shrink-0 text-sm text-muted tabular-nums">{end}</span> : null}
    </button>
  );
}

/** Facts worth a look: offers nothing shows, triggers pointing nowhere, ids code asks for. */
function Attention({
  file,
  products,
  placements,
  triggers,
  offerName,
  open,
}: {
  file: string;
  products: Obj[];
  placements: Obj[];
  triggers: Obj[];
  offerName: (id: unknown) => string | undefined;
  open: (tab: string, id?: string) => void;
}) {
  const content = useContent();
  const missing = useMissing();
  const uses = (kind: string, id: unknown) =>
    content?.find((i) => i.ref === `${kind}:${String(id)}`)?.codeUses;
  const unusedProducts = products.filter((p) => uses("product", p.id) === 0);
  const unusedAds = placements.filter((p) => uses("placement", p.id) === 0);
  /** `ref`: what the row drags into Ask Daichi as. */
  const rows: { key: string; text: string; ref: string; label: string; go: () => void }[] = [
    ...(unusedProducts.length
      ? [
          {
            key: "products",
            text: `Not shown anywhere in the game yet: ${names(unusedProducts.map((p) => String(p.name ?? p.id)))}`,
            ref: spotRef(file, "/products"),
            label: "Products not shown in the game",
            go: () => open("products", String(unusedProducts[0]?.id)),
          },
        ]
      : []),
    ...(unusedAds.length
      ? [
          {
            key: "ads",
            text: `Ads not used anywhere in the game yet: ${names(unusedAds.map((p) => words(p.id)))}`,
            ref: spotRef(file, "/placements"),
            label: "Ads not used in the game",
            go: () => open("placements", String(unusedAds[0]?.id)),
          },
        ]
      : []),
    ...triggers
      .filter((t) => offerName(t.offer) === undefined)
      .map((t) => ({
        key: `t:${String(t.id)}`,
        text: `Offer "${words(t.id)}" shows ${words(t.offer || "nothing")}, which isn't on sale`,
        ref: spotRef(file, `/triggers/${triggers.indexOf(t)}`),
        label: `Offer ${words(t.id)}: not on sale`,
        go: () => open("triggers", String(t.id)),
      })),
    ...(missing?.missing ?? [])
      .filter((m) => m.kind === "product" || m.kind === "placement")
      .map((m) => {
        // The first line of code that asks for it.
        const use = m.uses[0];
        return {
          key: `m:${m.ref}`,
          text: `The game's code uses ${m.kind === "product" ? "a product" : "an ad"} "${m.id}" that isn't listed here`,
          ref: !use ? m.ref : use.line ? spotRef(use.path, use.line) : `file:${use.path}`,
          label: `${m.id}: in code, not in the catalog`,
          go: () => open(m.kind === "product" ? "products" : "placements"),
        };
      }),
  ];
  if (rows.length === 0) return null;
  return (
    <section className="grid gap-3">
      <Heading>Worth a look</Heading>
      <Card className="grid p-1.5">
        {rows.map((r) => (
          <button
            key={r.key}
            type="button"
            {...dragRef(r.ref, r.label)}
            onClick={r.go}
            className="flex items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-left text-sm text-muted hover:bg-surface-2 hover:text-fg"
          >
            <CircleAlert className="size-4 shrink-0 text-warn" />
            {r.text}
          </button>
        ))}
      </Card>
    </section>
  );
}

function contents(p: Obj): string | undefined {
  if (!Array.isArray(p.contents) || p.contents.length === 0) return undefined;
  return p.contents
    .filter(isObject)
    .map((c) => `${String(c.amount)} ${String(c.item)}`)
    .join(", ");
}

/** `{ perDay: 5 }` → "5/day". */
function cap(c: unknown): string | undefined {
  if (!isObject(c)) return undefined;
  const words: Record<string, string> = {
    perDay: "day",
    perSession: "session",
    perPlayer: "player",
  };
  return Object.entries(c)
    .map(([k, v]) => `${String(v)}/${words[k] ?? k}`)
    .join(" ");
}

/** `double_reward` → "Double reward". */
function words(id: unknown): string {
  const text = String(id).replace(/[_-]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "A, B and 3 more". */
function names(list: string[]): string {
  if (list.length <= 3) return list.join(", ");
  return `${list.slice(0, 3).join(", ")} and ${list.length - 3} more`;
}
