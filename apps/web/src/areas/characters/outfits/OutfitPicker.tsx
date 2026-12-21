import { Menu, type MenuItem } from "@/kit";
import { ChevronDown } from "@/kit/icons";

/**
 * Which outfits the character wears, ticked in a menu: none is the base look, and several can be
 * worn at once (a hat from one, a coat from another). Where two set the same piece, the lower one
 * in the list covers the upper. `extra` rows go under the list (New outfit…, Remove…).
 */
export function OutfitPicker({
  outfits,
  worn,
  onWear,
  extra = [],
}: {
  outfits: string[];
  worn: string[];
  onWear: (worn: string[]) => void;
  extra?: MenuItem[];
}) {
  const label = worn.length ? worn.map((o) => o.replaceAll("_", " ")).join(" + ") : "Base look";
  return (
    <Menu
      align="start"
      trigger={
        <button
          type="button"
          aria-label="Outfit"
          title="Outfits worn: tick several to wear them together"
          className="inline-flex h-6 max-w-48 min-w-0 items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-surface-2 pr-2.5 pl-2 text-xs text-fg shadow-raised hover:border-line-2 focus:outline-none data-[state=open]:border-line-2"
        >
          <span className="min-w-0 flex-1 truncate text-left">{label}</span>
          <ChevronDown className="size-3.5 shrink-0 text-faint" />
        </button>
      }
      items={[
        { label: "Base look", checked: worn.length === 0, onSelect: () => onWear([]) },
        ...outfits.map((o) => ({
          id: `outfit:${o}`,
          label: o.replaceAll("_", " "),
          checked: worn.includes(o),
          onSelect: () =>
            onWear(outfits.filter((x) => (x === o ? !worn.includes(o) : worn.includes(x)))),
        })),
        ...(extra.length ? ["separator" as const, ...extra] : []),
      ]}
    />
  );
}
