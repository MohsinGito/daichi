// What a game's `.daichi/types/*.d.ts` declare (the Vite plugin writes them), with narrow ids. The runtime
// ships as source, so a game's `tsc` checks it with these in scope; `tsconfig.typed.json` does the same.
interface DaichiConfigs {
  player: { speed: number };
}
interface DaichiContent {
  actor: "hero";
  layout: "hud";
  scene: "forest";
  moment: "coin.pickup";
}
