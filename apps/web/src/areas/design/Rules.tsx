import { useState } from "react";
import { toast } from "sonner";
import { dragRef } from "@/data/attach";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import type { DirectionCard } from "@/generated/DirectionCard";
import { Button, Dialog, Input, Markdown } from "@/kit";
import { Plus } from "@/kit/icons";
import { CardEdit } from "../directions/CardEdit";

/**
 * The rules every agent reads (Pitch, Code, Responsive, Done and any the game adds), each in full
 * with Edit, and Add a rule for one of the user's own.
 */
export function Rules({ cards, all }: { cards: DirectionCard[]; all: DirectionCard[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <section className="mx-auto grid w-full max-w-[760px] gap-4">
      <p className="text-sm text-muted">
        How the game is made. Every agent reads these, whatever it works on.
      </p>
      {cards.map((c) => (
        <Rule
          key={c.id}
          card={c}
          editing={editing === c.id}
          onEdit={(on) => setEditing(on ? c.id : null)}
        />
      ))}
      <AddRule taken={all.map((c) => c.id)} onAdded={setEditing} />
    </section>
  );
}

function Rule({
  card,
  editing,
  onEdit,
}: {
  card: DirectionCard;
  editing: boolean;
  onEdit: (on: boolean) => void;
}) {
  // The title shows above; the words start after it.
  const words = card.body.replace(/^\s*# .*\n?/, "").trim();
  return (
    <article
      // Not while its words are being edited.
      {...(editing ? {} : dragRef(`direction:${card.id}`, card.title))}
      className="grid gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-5 py-4"
    >
      <div className="flex items-center gap-3">
        <h3 className="min-w-0 flex-1 text-base font-semibold text-fg">{card.title}</h3>
        {editing ? null : (
          <Button size="sm" variant="ghost" onClick={() => onEdit(true)}>
            Edit
          </Button>
        )}
      </div>
      {editing ? (
        <CardEdit card={card} onDone={() => onEdit(false)} />
      ) : words ? (
        <Markdown dense>{words}</Markdown>
      ) : (
        <p className="text-sm text-faint">Not written yet.</p>
      )}
    </article>
  );
}

/** A new rule of the user's own: a name, then its words in the editor. */
function AddRule({ taken, onAdded }: { taken: string[]; onAdded: (id: string) => void }) {
  const project = useProjectId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const id = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const add = async () => {
    if (!project || !id) return;
    try {
      await rpc("direction.card.save", {
        project,
        card: id,
        text: `---\ncard: ${id}\nrule: true\n---\n# ${name.trim()}\n`,
      });
      setOpen(false);
      setName("");
      onAdded(id);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <>
      <Button icon={Plus} className="justify-self-start" onClick={() => setOpen(true)}>
        Add a rule
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="A new rule"
        footer={
          <Button variant="primary" disabled={!id || taken.includes(id)} onClick={add}>
            Add
          </Button>
        }
      >
        <div className="p-4">
          <Input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && id && !taken.includes(id)) void add();
            }}
            placeholder="Naming, Performance, Accessibility…"
          />
        </div>
      </Dialog>
    </>
  );
}
