/** What `tweens.ts` asks of GSAP, which only some games have: then the package is empty here. */
declare module "gsap" {
  export interface Tween {
    isActive(): boolean;
    /** -1: for ever. */
    repeat?(): number;
    parent?: Tween;
  }
  export const gsap: { globalTimeline: { getChildren(): Tween[] } } | undefined;
}
