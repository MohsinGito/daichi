/** Types `this.daichi` on every Phaser scene. */
import type { DaichiScene } from "./plugin";

declare global {
  namespace Phaser {
    interface Scene {
      /** Daichi content in this scene (`@daichi/runtime/phaser`). */
      daichi: DaichiScene;
    }
  }
}
