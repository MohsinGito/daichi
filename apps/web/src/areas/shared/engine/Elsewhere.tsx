import { Button, EmptyState } from "@/kit";
import { Bot } from "@/kit/icons";
import { useApp } from "@/stores/app";

/** Where such a game is played, and what there is for it here. */
export const playedIn = (engine: string) =>
  `You play this one in ${engine} itself. Here your agent works on its code, and you have its pictures, sounds, characters, design and releases.`;

/**
 * In place of a tab that needs the running game (`needsGame`), for a game that Daichi can't run
 * (`useElsewhere`).
 */
export function Elsewhere({ engine, tab }: { engine: string; tab: string }) {
  const toggleDock = useApp((s) => s.toggleDock);
  return (
    <EmptyState
      title={`Daichi can't run ${engine} games yet`}
      action={
        <Button icon={Bot} onClick={() => toggleDock(true)}>
          Ask Agent
        </Button>
      }
    >
      {tab === "Play" ? "" : `${tab} needs a game that runs here. `}
      {playedIn(engine)}
    </EmptyState>
  );
}
