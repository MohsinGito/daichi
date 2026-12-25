/** What the player steers with: arrows or WASD and Space, or a finger that drags. */

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};
/** CSS pixels a finger drags for full speed. */
const DRAG = 48;

export class Input {
  private held = new Set<string>();
  private stick: { id: number; x: number; y: number; dx: number; dy: number } | undefined;

  /** Space boosts, Enter and Space confirm, Escape leaves: each is called as it is pressed. */
  constructor(
    target: HTMLElement,
    on: { boost: () => void; confirm: () => void; leave: () => void },
  ) {
    window.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      this.held.add(e.code);
      if (e.code === "Space") on.boost();
      if (e.code === "Enter" || e.code === "Space") on.confirm();
      if (e.code === "Escape") on.leave();
    });
    window.addEventListener("keyup", (e) => this.held.delete(e.code));
    window.addEventListener("blur", () => this.held.clear());
    target.addEventListener("pointerdown", (e) => {
      if (this.stick) on.boost();
      else this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    });
    window.addEventListener("pointermove", (e) => {
      if (this.stick?.id !== e.pointerId) return;
      this.stick.dx = (e.clientX - this.stick.x) / DRAG;
      this.stick.dy = (e.clientY - this.stick.y) / DRAG;
    });
    const release = (e: PointerEvent) => {
      if (this.stick?.id === e.pointerId) this.stick = undefined;
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
  }

  /** Where the player steers: x right, z towards the player, never longer than 1. */
  steer(): { x: number; z: number } {
    let x = this.stick?.dx ?? 0;
    let z = this.stick?.dy ?? 0;
    for (const code of this.held) {
      x += KEYS[code]?.[0] ?? 0;
      z += KEYS[code]?.[1] ?? 0;
    }
    const length = Math.hypot(x, z);
    return length > 1 ? { x: x / length, z: z / length } : { x, z };
  }
}
