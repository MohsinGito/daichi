/**
 * How far new players get in this game, and split tests. The marks are recorded while the game is
 * made and in a playtest build; the game that players get records nothing.
 *
 * ```ts
 * import { content } from "./content-loader";
 * import { retention } from "./content-loader/retention";
 * retention.splitTests(content);                 // once, before the game reads its numbers
 * retention.step("first-win");                   // the first time a player gets here
 * retention.level("forest-1").start();           // each try; then .fail() or .done()
 * retention.hold(true);                          // an ad shows: not play time; hold(false) after
 * ```
 *
 * Split tests are in `split-tests.json`, anywhere in the game's source.
 */
import { built, DEV } from "../../content/dev";
import type { Json } from "../../content/json";
import { Retention } from "./retention";
import { runningTests } from "./splitTests";

const files = import.meta.glob<Json>(
  ["/**/split-tests.json", "!**/node_modules/**", "!**/dist/**", "!**/public/**", "!**/.daichi/**"],
  { eager: true, import: "default" },
);

/** Set in a playtest build only: where it sends what its players did. */
const playtest: string | undefined = import.meta.env.VITE_PLAYTEST_URL;

export const retention = new Retention({
  record: DEV || playtest !== undefined,
  tests: runningTests(Object.values(files)[0]),
});

if (import.meta.env.VITE_PLAYTEST_URL)
  void import("./playtest").then((m) =>
    m.sendPlaytest(retention, import.meta.env.VITE_PLAYTEST_URL),
  );
built({ kind: "part", id: "retention", object: retention });
