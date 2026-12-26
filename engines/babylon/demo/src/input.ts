type Key = "left" | "right" | "up" | "down" | "jump" | "leave";

const KEYS: Record<string, Key> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  Space: "jump",
  Enter: "jump",
  Escape: "leave",
};

/** How far a finger moves (px) for the full push. */
export const STICK = 56;

/** Arrows or WASD and Space; on a phone a stick under the left thumb and a jump under the right. */
export class Input {
  /** Where the finger that steers went down, and where it is now, in the page's pixels. */
  stick: { from: { x: number; y: number }; x: number; y: number } | undefined;
  /** Whether the player uses fingers: the hints and the jump button are for them. */
  touch = matchMedia("(pointer: coarse)").matches;
  private readonly held = new Set<Key>();
  private readonly pressed = new Set<Key>();
  private finger: number | undefined;

  constructor(canvas: HTMLCanvasElement) {
    addEventListener("keydown", (e) => {
      const key = KEYS[e.code];
      if (!key) return;
      e.preventDefault();
      if (!e.repeat) this.pressed.add(key);
      this.held.add(key);
    });
    addEventListener("keyup", (e) => {
      const key = KEYS[e.code];
      if (key) this.held.delete(key);
    });
    addEventListener("blur", () => this.letGo());

    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch") return;
      this.touch = true;
      // The buttons are along the top.
      if (e.clientY < innerHeight * 0.2) return;
      if (e.clientX > innerWidth * 0.6) this.pressed.add("jump");
      else if (this.finger === undefined) {
        this.finger = e.pointerId;
        this.stick = { from: { x: e.clientX, y: e.clientY }, x: e.clientX, y: e.clientY };
      }
    });
    canvas.addEventListener("pointermove", (e) => {
      if (e.pointerId === this.finger && this.stick)
        this.stick = { ...this.stick, x: e.clientX, y: e.clientY };
    });
    for (const end of ["pointerup", "pointercancel"] as const)
      addEventListener(end, (e) => {
        if (e.pointerId !== this.finger) return;
        this.finger = undefined;
        this.stick = undefined;
      });
  }

  /** Where the player steers: right and ahead, together at most 1. */
  get steer(): { x: number; z: number } {
    const { stick, held } = this;
    let x = Number(held.has("right")) - Number(held.has("left"));
    let z = Number(held.has("up")) - Number(held.has("down"));
    if (stick) {
      x = (stick.x - stick.from.x) / STICK;
      z = (stick.from.y - stick.y) / STICK;
    }
    const far = Math.max(1, Math.hypot(x, z));
    return { x: x / far, z: z / far };
  }

  /** Whether it was pressed since the last time somebody asked. */
  take(key: "jump" | "leave"): boolean {
    return this.pressed.delete(key);
  }

  letGo(): void {
    this.held.clear();
    this.pressed.clear();
  }
}
