import { useTabName } from "@/app/gameTabs";
import { dragRef } from "@/data/attach";
import { useRun, useSections } from "@/data/project";
import { runJob } from "@/dock/ask";
import type { RunSection } from "@/generated/RunSection";
import { AreaHeader, Badge, Button, Card, EmptyState, Segmented, Skeleton } from "@/kit";
import { Sparkles } from "@/kit/icons";
import { CustomPage, pageName } from "./CustomPage";
import { JobButton } from "./JobButton";
import { ViewPage } from "./ViewPage";

/**
 * A Run section (doc 09): its views as tabs along the top.
 * `path` is the area's route below the section; `go` navigates within it.
 */
export function SectionPage({
  sectionId,
  path,
  go,
}: {
  sectionId: string;
  path: string[];
  go: (path: string[]) => void;
}) {
  const run = useRun();
  const sections = useSections();
  const section = run?.sections.find((s) => s.id === sectionId);
  const title = useTabName(sectionId, section?.name ?? sectionId);
  const manifest = sections?.find((s) => s.id === sectionId);

  if (!run) return <Skeleton lines={6} className="p-8" />;
  if (!section) {
    return <EmptyState title={`No section ${sectionId}`}>It may have been removed.</EmptyState>;
  }
  const views = section.views;
  const page = path[0] ?? views[0]?.id ?? "";
  const jobs = manifest
    ? Object.entries(manifest.jobs).flatMap(([id, spec]) => (spec ? [[id, spec] as const] : []))
    : [];
  const setup = jobs.find(([id]) => id === "setup");
  const addView = jobs.find(([id]) => id === "create" || id === "view");
  const nothing = views.length === 0;

  return (
    <>
      <AreaHeader
        title={title}
        tabs={
          nothing ? null : (
            <Segmented<string>
              value={page}
              onChange={(t) => go([t])}
              options={views.map((v) => ({
                value: v.id,
                label: v.problems.length ? (
                  <>
                    {viewName(v) ?? v.id}
                    <Badge tone="bad">{v.problems.length}</Badge>
                  </>
                ) : (
                  (viewName(v) ?? v.id)
                ),
              }))}
              label={`${title} view`}
            />
          )
        }
      />
      {!run.runtime && section.adapter.exists ? (
        <p className="border-b border-line bg-[color-mix(in_srgb,var(--warn)_10%,transparent)] px-4 py-2 text-sm text-warn">
          Install Node 22.15+ (or Bun) to run {section.adapter.path}; until then the views can't
          load their data.
        </p>
      ) : null}
      {nothing ? (
        <EmptyState
          title={`${title} isn't set up yet`}
          action={
            setup ? (
              <JobButton
                section={section.id}
                job={setup[0]}
                title={`${setup[1].name} ${section.name.toLowerCase()}`}
              >
                {setup[1].name}
              </JobButton>
            ) : addView ? (
              <Button
                variant="iris"
                onClick={() =>
                  void runJob({
                    section: section.id,
                    job: addView[0],
                    title: addView[1].name,
                    task: "",
                    ask: "What should the first view show?",
                  })
                }
              >
                <Sparkles /> {addView[1].name}
              </Button>
            ) : undefined
          }
        >
          {section.description}
        </EmptyState>
      ) : (
        <div className="flex min-h-0 flex-1">
          {views.some((v) => v.id === page && (v.page || (v.spec && v.problems.length === 0))) ? (
            <Page page={page} section={section} />
          ) : (
            <div className="min-h-0 flex-1 overflow-auto bg-bg-2">
              <div className="mx-auto grid max-w-[1260px] px-7 pt-8 pb-16">
                <Page page={page} section={section} />
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** A view's name: its spec's title, or a page's file name in words. */
function viewName(v: RunSection["views"][number] | undefined): string | undefined {
  return v ? (v.spec?.title ?? (v.page ? pageName(v.id) : undefined)) : undefined;
}

function Page({ page, section }: { page: string; section: RunSection }) {
  const entry = section.views.find((v) => v.id === page);
  if (!entry) return null;
  if (entry.page) return <CustomPage section={section} path={entry.path} />;
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {entry.problems.length ? (
        <Card
          {...dragRef(`file:${entry.path}`, `${entry.id} view: problems`)}
          className="grid gap-1 border-[color-mix(in_srgb,var(--bad)_40%,transparent)]"
        >
          <span className="text-sm font-medium text-bad">{entry.path} has problems</span>
          {entry.problems.map((p) => (
            <span key={p} className="text-xs text-muted">
              {p}
            </span>
          ))}
        </Card>
      ) : null}
      {entry.spec ? <ViewPage section={section} view={entry.spec} /> : null}
    </div>
  );
}
