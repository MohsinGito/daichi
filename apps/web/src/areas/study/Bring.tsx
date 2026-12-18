import { useState } from "react";
import { toast } from "sonner";
import { dragRef } from "@/data/attach";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import type { GamePage } from "@/generated/GamePage";
import type { Pick } from "@/generated/Pick";
import type { PickRow } from "@/generated/PickRow";
import { Button, Segmented } from "@/kit";
import { Send } from "@/kit/icons";
import { useApp } from "@/stores/app";
import { NotFound, SectionTitle } from "./parts";

const PICKS = [
  { value: "skip", label: "Skip", hint: "Leave it out" },
  { value: "idea", label: "Idea", hint: "Learn from it, make your own" },
  { value: "copy", label: "Copy", hint: "Take its exact numbers and timings" },
] as const;

/**
 * Bring to my game: Skip, Idea or Copy per area. Copied areas list what comes in; Bring them in
 * applies it (tools copy the exact numbers and timings; ideas go to Design).
 */
export function BringSection({
  page,
  onPicks,
}: {
  page: GamePage;
  onPicks: (picks: PickRow[]) => void;
}) {
  const project = useProjectId();
  const navigate = useApp((s) => s.navigate);
  const [busy, setBusy] = useState(false);
  const coming = page.picks.filter((p) => p.pick === "copy" || p.pick === "idea");
  const nameOf = (id: string) => page.areas.find((a) => a.id === id)?.name ?? id;

  const pick = async (area: string, value: Pick) => {
    if (!project) return;
    try {
      onPicks(await rpc("intake.pick", { project, source: page.id, area, pick: value }));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const bring = async () => {
    if (!project) return;
    setBusy(true);
    try {
      const out = await rpc("intake.bring", { project, source: page.id });
      for (const p of out.problems.slice(0, 3)) toast.error(p);
      const design = out.ideas.length + out.waiting.length;
      const said = [
        out.written.length ? `${out.written.length} files copied exactly` : "",
        design ? `${design} parts go to Design` : "",
      ].filter(Boolean);
      toast.success(said.join(" · ") || "Nothing picked yet", {
        ...(design
          ? { action: { label: "Open Design", onClick: () => navigate("design", []) } }
          : {}),
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="s-bring" className="grid scroll-mt-4 gap-4">
      <SectionTitle
        title="Bring it to my game"
        note="Per part: skip it, take the idea, or copy it exactly. You can change it any time."
        drag={`study:${page.id}/bring`}
      >
        <Button
          size="sm"
          variant="primary"
          icon={Send}
          loading={busy}
          disabled={coming.length === 0}
          onClick={() => void bring()}
        >
          Bring {coming.length || ""} in
        </Button>
      </SectionTitle>
      <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
        {page.picks.map((row) => {
          const area = page.areas.find((a) => a.id === row.area);
          return (
            <div
              key={row.area}
              {...dragRef(`study:${page.id}/${row.area}`, nameOf(row.area))}
              className="grid gap-1.5 border-b border-line px-4 py-3 last:border-b-0"
            >
              <div className="flex items-center gap-3">
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <b className="text-sm">{nameOf(row.area)}</b>
                  <span className="truncate text-xs text-muted">
                    {area?.summary ?? area?.facts[0]?.text ?? <NotFound>not learned yet</NotFound>}
                  </span>
                </span>
                <Segmented<Pick>
                  size="sm"
                  label={`${nameOf(row.area)}: what to take`}
                  value={row.pick ?? ("" as Pick)}
                  onChange={(v) => void pick(row.area, v)}
                  options={PICKS}
                />
              </div>
              {row.pick === "copy" ? (
                <div className="grid gap-0.5 text-xs text-muted">
                  {row.files.length === 0 && row.moments === 0 ? (
                    <span className="text-faint">
                      Nothing mapped yet: Design brings it in with the study's numbers.
                    </span>
                  ) : null}
                  {row.files.map((f) => (
                    <span key={f}>→ {f}</span>
                  ))}
                  {row.moments ? <span>→ {row.moments} feel moments, timed exactly</span> : null}
                  {row.tweaks.map((t) => (
                    <span key={t} className="text-fg">
                      Tweak: {t}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
