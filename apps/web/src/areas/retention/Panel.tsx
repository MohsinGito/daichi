import type { ReactNode } from "react";
import type { dragRef } from "@/data/attach";
import { Card, CardHead } from "@/kit";
import { cn } from "@/lib/utils";

/**
 * One Retention card (doc 28): a head strip with the title and actions, a faint line saying what
 * the numbers are, then the body.
 */
export function Panel({
  title,
  badge,
  description,
  actions,
  children,
  className,
  drag,
}: {
  title: ReactNode;
  badge?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Makes the head draggable into Ask Daichi (`dragRef(...)`). */
  drag?: ReturnType<typeof dragRef> | undefined;
}) {
  return (
    <Card className="overflow-hidden p-0">
      <div {...drag}>
        <CardHead title={title} badge={badge} actions={actions} />
      </div>
      <div className={cn("grid min-w-0 gap-2 p-3.5", className)}>
        {description ? <p className="text-xs text-faint">{description}</p> : null}
        {children}
      </div>
    </Card>
  );
}
