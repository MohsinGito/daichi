import Phaser from "phaser";
import { content, type LayoutHandle, type SceneHandle } from "../content-loader";
import { characters, RIG_SIGNAL, type RigSprite } from "../content-loader/characters";
import { arenaReady } from "./api";
import { heroCharacter } from "./boot";
import { ARENA, type EnemyKind, type RunState, type StartOptions } from "./state";

// ---- tuning (Play › Configs) -------------------------------------------------------------------

interface HeroTuning {
  run: { speed: number; accel: number };
  jump: { height: number; gravity: number };
  dodge: { distance: number; safeMs: number; cooldownMs: number };
  attack: { damage: number; reach: number; critChance: number; critTimes: number; knockback: number };
  maxHearts: number;
  hurtSafeMs: number;
}
interface EnemyTuning {
  speed: number;
  boarlet: { speed: number; hp: number; coins: number; pauseMs: number };
  pangolin: { speed: number; hp: number; coins: number; reach: number; swingEveryMs: number };
  coinValue: number;
}
interface WaveTuning {
  size: number;
  growth: number;
  spawnGapMs: number;
  pangolinFrom: number;
  bossWave: number;
  clearBonus: number;
  shopDelayMs: number;
}
interface BossTuning {
  hp: number;
  speed: number;
  slamEveryMs: number;
  swipeEveryMs: number;
  waveSpeed: number;
  rageAt: number;
  rageSpeedUp: number;
  coins: number;
}
interface ShopTuning {
  fork: { price: number; priceStep: number; damage: number };
  boots: { price: number; priceStep: number; hearts: number };
}

const hero = () => content.config<HeroTuning & Record<string, never>>("hero");
const foes = () => content.config<EnemyTuning & Record<string, never>>("enemies");
const waves = () => content.config<WaveTuning & Record<string, never>>("waves");
const bossT = () => content.config<BossTuning & Record<string, never>>("boss");
const shopT = () => content.config<ShopTuning & Record<string, never>>("shop");
const backdrop = () => content.config<{ wind: number; windmillSpin: number } & Record<string, never>>("backdrop");

/** Clouds that drift wrap around inside this span of the sky, out of sight at both ends. */
const CLOUD_SPAN = { left: -700, right: ARENA.width + 700 };

// ---- the things in the arena ----------------------------------------------------------------------

type Phase = "fight" | "clear" | "shop" | "won" | "over";

interface Hero {
  holder: Phaser.GameObjects.Container;
  rig: RigSprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  action: "free" | "attack" | "dodge" | "hurt" | "dead";
  /** The attack move playing: on the ground or in the air. */
  attackMove: "attack" | "air-attack";
  actionMs: number;
  struck: boolean;
  attackQueued: boolean;
  dodgeReadyMs: number;
  safeMs: number;
  move: string;
}

interface Enemy {
  kind: EnemyKind;
  obj: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Container;
  rig: RigSprite;
  x: number;
  vx: number;
  hp: number;
  maxHp: number;
  state: "chase" | "pause" | "hurt" | "attack" | "dead";
  stateMs: number;
  struck: boolean;
  facing: 1 | -1;
  move: string;
}

interface Boss {
  obj: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Container;
  rig: RigSprite;
  shadow: Phaser.GameObjects.GameObject & { x: number; y: number; alpha: number; scaleX: number };
  x: number;
  y: number;
  baseY: number;
  hp: number;
  maxHp: number;
  facing: 1 | -1;
  state: "enter" | "hover" | "swipe" | "rise" | "dive" | "recover" | "dead";
  stateMs: number;
  slamInMs: number;
  swipeInMs: number;
  struck: boolean;
  hover: number;
  enraged: boolean;
}

interface Coin {
  obj: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ageMs: number;
  landed: boolean;
}

interface Shockwave {
  obj: Phaser.GameObjects.GameObject & { x: number; y: number; alpha: number; scaleX: number; scaleY: number };
  x: number;
  dir: 1 | -1;
  hit: boolean;
  ageMs: number;
}


/** Feel moments land on a character's body: its feet up to its height (rig bounds are loose). */
function bodyBox(obj: Phaser.GameObjects.Container, width: number, height: number, lift = 0): void {
  (obj as unknown as { getBounds: () => Phaser.Geom.Rectangle }).getBounds = () =>
    new Phaser.Geom.Rectangle(obj.x - width / 2, obj.y - height - lift, width, height);
}

const HERO_HEIGHT = 190;
const BOSS_HEIGHT = 300;

/** Keys a player can use (several per action). */
const KEYS = {
  left: ["LEFT", "A"],
  right: ["RIGHT", "D"],
  jump: ["UP", "W", "SPACE"],
  attack: ["J", "X", "ENTER"],
  dodge: ["K", "SHIFT", "L"],
} as const;

export class ArenaScene extends Phaser.Scene {
  run!: RunState;
  phase: Phase = "fight";
  private place!: SceneHandle;
  private hero!: Hero;
  private enemies: Enemy[] = [];
  private boss: Boss | undefined;
  private coins: Coin[] = [];
  private shockwaves: Shockwave[] = [];
  private queue: EnemyKind[] = [];
  private spawnInMs = 0;
  private spawnSide: 1 | -1 = 1;
  private luckyHit = false;
  private hud!: LayoutHandle;
  private shop: LayoutHandle | undefined;
  private banner: LayoutHandle | undefined;
  private hudKey = "";
  private keys: Record<keyof typeof KEYS, Phaser.Input.Keyboard.Key[]> = {
    left: [],
    right: [],
    jump: [],
    attack: [],
    dodge: [],
  };
  private touch = { left: false, right: false };
  private pressed = { jump: false, attack: false, dodge: false };
  private touchDevice = false;
  private parallax: { obj: Phaser.GameObjects.GameObject & { scrollFactorX: number }; f: number }[] = [];
  private clouds: { obj: Phaser.GameObjects.Container; pace: number }[] = [];
  private windmills: Phaser.GameObjects.Container[] = [];

  constructor() {
    super("arena");
  }

  init(options: StartOptions): void {
    const maxHearts = this.maxHearts(options.boots ?? 0);
    this.run = {
      wave: Math.max(1, options.wave ?? 1),
      coins: options.coins ?? 0,
      hearts: Math.min(maxHearts, options.hearts ?? maxHearts),
      fork: options.fork ?? 0,
      boots: options.boots ?? 0,
    };
    this.phase = "fight";
    this.enemies = [];
    this.boss = undefined;
    this.coins = [];
    this.shockwaves = [];
    this.queue = [];
    this.spawnInMs = 600;
    this.spawnSide = 1;
    this.luckyHit = options.luckyHit ?? false;
    this.shop = undefined;
    this.banner = undefined;
    this.hudKey = "";
    this.parallax = [];
    this.clouds = [];
    this.windmills = [];
    this.touch = { left: false, right: false };
    this.pressed = { jump: false, attack: false, dodge: false };
  }

  create(options: StartOptions): void {
    this.time.timeScale = 1;
    this.tweens.timeScale = 1;
    this.place = content.scene(this, "arena");
    this.setupParallax();
    this.setupHero(options.heroX);
    this.setupInput();
    this.touchDevice = this.sys.game.device.input.touch && !this.sys.game.device.os.desktop;

    this.hud = content.screen(this, "hud", this.hudData());
    for (const b of ["left", "right", "jump", "attack", "dodge"] as const) this.bindTouch(b);

    this.events.on(RIG_SIGNAL, this.onSignal, this);
    this.scale.on("resize", this.placeCamera, this);
    this.events.once("shutdown", () => {
      this.scale.off("resize", this.placeCamera, this);
      this.events.off(RIG_SIGNAL, this.onSignal, this);
    });

    if (options.shop) this.openShop();
    else if (options.enemies) {
      for (const e of options.enemies) this.spawnEnemy(e.kind, e.x, e.hp);
    } else this.startWave(options);

    this.placeCamera();
    this.exposeState();
    arenaReady(this);
  }

  // ---- setup ------------------------------------------------------------------------------------

  private setupParallax(): void {
    const factors: Record<string, number> = {
      Sky: 0.12,
      Barnyard: 0.45,
      Barnyard2: 0.45,
      Barnyard3: 0.45,
      Fence: 0.8,
      Fence2: 0.8,
      Fence3: 0.8,
      Fence4: 0.8,
      Fence5: 0.8,
    };
    for (const [name, f] of Object.entries(factors)) {
      const obj = this.place.get(name) as (Phaser.GameObjects.GameObject & { scrollFactorX: number }) | undefined;
      if (obj) this.parallax.push({ obj, f });
    }
    // Clouds and windmill wheels are placed in the arena scene; any node named Cloud… or Windmill… joins in.
    for (const child of this.children.list) this.collectBackdrop(child);
  }

  private collectBackdrop(obj: Phaser.GameObjects.GameObject): void {
    const name = obj.name ?? "";
    if (/^Cloud\d*$/.test(name)) {
      const c = obj as Phaser.GameObjects.Container;
      // Bigger clouds read as nearer: they scroll and drift a little faster than small far ones.
      const near = Phaser.Math.Clamp(Math.abs(c.scaleX), 0.2, 0.6);
      const f = 0.1 + near * 0.25;
      this.parallax.push({ obj: c as never, f });
      this.clouds.push({ obj: c, pace: f / 0.2 });
    } else if (/^Windmill\d*$/.test(name)) {
      this.windmills.push(obj as Phaser.GameObjects.Container);
      this.parallax.push({ obj: obj as never, f: 0.45 });
    } else if (obj instanceof Phaser.GameObjects.Container) {
      for (const child of obj.list) this.collectBackdrop(child);
    }
  }

  private updateBackdrop(dt: number): void {
    const { wind, windmillSpin } = backdrop();
    const span = CLOUD_SPAN.right - CLOUD_SPAN.left;
    for (const c of this.clouds) {
      c.obj.x -= wind * c.pace * dt;
      if (c.obj.x < CLOUD_SPAN.left) c.obj.x += span;
      else if (c.obj.x > CLOUD_SPAN.right) c.obj.x -= span;
    }
    for (const w of this.windmills) w.angle += 360 * windmillSpin * dt;
  }

  private setupHero(x?: number): void {
    const holder = this.place.get("Hero") as Phaser.GameObjects.Container;
    // She fights among critters the game spawns, so she leaves the backdrop's container and
    // stands on the units depth with them (in front of the ones beside her).
    if (holder.parentContainer) {
      const { x, y } = holder;
      holder.parentContainer.remove(holder);
      this.add.existing(holder);
      holder.setPosition(x, y);
    }
    holder.setDepth(1000);
    let rig = holder.list.find((c) => (c as RigSprite).live !== undefined) as RigSprite | undefined;
    if (!rig) {
      rig = characters.add(this, heroCharacter(), 0, 0);
      holder.add(rig);
    }
    bodyBox(holder, 90, HERO_HEIGHT);
    this.hero = {
      holder,
      rig,
      x: x ?? holder.x,
      y: ARENA.ground,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: true,
      action: "free",
      attackMove: "attack",
      actionMs: 0,
      struck: false,
      attackQueued: false,
      dodgeReadyMs: 0,
      safeMs: 0,
      move: "idle",
    };
  }

  private setupInput(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    for (const [action, names] of Object.entries(KEYS) as [keyof typeof KEYS, readonly string[]][]) {
      this.keys[action] = names.map((n) => kb.addKey(n));
    }
    kb.on("keydown", (e: KeyboardEvent) => {
      const code = e.code.replace(/^Key/, "").toUpperCase();
      const name =
        e.key === " " ? "SPACE" : e.key === "Enter" ? "ENTER" : e.key === "Shift" ? "SHIFT" : code.replace("ARROW", "");
      for (const action of ["jump", "attack", "dodge"] as const) {
        if ((KEYS[action] as readonly string[]).includes(name)) this.pressed[action] = true;
      }
    });
    // A click on the arena swings the fork (desktop).
    this.input.on("pointerdown", (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!this.touchDevice && over.length === 0 && this.phase === "fight") this.pressed.attack = true;
    });
  }

  private bindTouch(name: "left" | "right" | "jump" | "attack" | "dodge"): void {
    this.hud.on(name, () => {});
    const holder = this.hud.holder(name);
    if (!holder) return;
    const down = () => {
      if (name === "left" || name === "right") this.touch[name] = true;
      else this.pressed[name] = true;
      holder.setScale(0.92);
    };
    const up = () => {
      if (name === "left" || name === "right") this.touch[name] = false;
      holder.setScale(1);
    };
    holder.on("pointerdown", down);
    holder.on("pointerup", up);
    holder.on("pointerout", up);
  }

  private held(action: keyof typeof KEYS): boolean {
    return this.keys[action].some((k) => k.isDown);
  }

  // ---- waves ------------------------------------------------------------------------------------

  private startWave(options: StartOptions = {}): void {
    const w = waves();
    this.phase = "fight";
    if (this.run.wave >= w.bossWave) {
      this.spawnBoss(options.bossHp ?? 1, options.bossSlamNow ?? false);
      return;
    }
    const count = Math.max(1, Math.round(w.size + w.growth * (this.run.wave - 1)));
    this.queue = [];
    for (let i = 0; i < count; i++) {
      const pangolin = this.run.wave >= w.pangolinFrom && i % 3 === 2;
      this.queue.push(pangolin ? "pangolin" : "boarlet");
    }
    this.spawnInMs = 500;
  }

  private nextWave(): void {
    this.run.wave += 1;
    this.closeShop();
    this.startWave();
  }

  private waveCleared(): void {
    if (this.phase !== "fight") return;
    this.phase = "clear";
    const w = waves();
    this.run.coins += w.clearBonus;
    content.feel(this, "wave-clear", this.hero.holder);
    this.playHero("cheer");
    this.hero.action = "free";
    for (const c of this.coins) c.ageMs = Math.max(c.ageMs, 400);
    this.banner = content.screen(this, "wave-clear", {
      title: `Wave ${this.run.wave} Clear!`,
      sub: `+${w.clearBonus} coins`,
      retry: false,
    });
    this.popIn(this.banner);
    this.time.delayedCall(w.shopDelayMs, () => {
      if (this.phase !== "clear") return;
      this.banner?.close();
      this.banner = undefined;
      this.openShop();
    });
  }

  // ---- shop -------------------------------------------------------------------------------------

  private price(item: "fork" | "boots"): number {
    const s = shopT()[item];
    return s.price + s.priceStep * this.run[item];
  }

  private shopData() {
    const fork = this.price("fork");
    const boots = this.price("boots");
    const nextWave = this.run.wave + 1;
    return {
      coins: this.run.coins,
      forkLevel: `Lv ${this.run.fork}`,
      forkPrice: fork,
      forkCan: this.run.coins >= fork,
      bootsLevel: `Lv ${this.run.boots}`,
      bootsPrice: boots,
      bootsCan: this.run.coins >= boots,
      next: nextWave >= waves().bossWave ? "Boss" : `Wave ${nextWave}`,
    };
  }

  openShop(): void {
    this.phase = "shop";
    this.shop?.close();
    this.shop = content.screen(this, "shop", this.shopData());
    this.popIn(this.shop);
    this.shop.on("buy-fork", () => this.buy("fork"));
    this.shop.on("buy-boots", () => this.buy("boots"));
    this.shop.on("next", () => this.nextWave());
  }

  private buy(item: "fork" | "boots"): void {
    const cost = this.price(item);
    if (this.run.coins < cost) return;
    this.run.coins -= cost;
    this.run[item] += 1;
    if (item === "boots") this.run.hearts = this.maxHearts(this.run.boots);
    this.shop?.set(this.shopData());
    const card = this.shop?.holder(item === "fork" ? "Fork" : "Boots");
    if (card) {
      this.tweens.add({ targets: card, scale: 1.08, duration: 90, yoyo: true, ease: "Quad.easeOut" });
    }
  }

  private closeShop(): void {
    this.shop?.close();
    this.shop = undefined;
  }

  private popIn(handle: LayoutHandle): void {
    const root = handle.holder("Banner") ?? handle.holder("Panel");
    if (!root) return;
    const s = root.scale;
    root.setScale(s * 0.6);
    this.tweens.add({ targets: root, scale: s, duration: 260, ease: "Back.easeOut" });
  }

  // ---- spawning ---------------------------------------------------------------------------------

  spawnEnemy(kind: EnemyKind, x?: number, hp?: number): void {
    const side = this.spawnSide;
    this.spawnSide = side === 1 ? -1 : 1;
    const startX = x ?? (side === 1 ? ARENA.right + 140 : ARENA.left - 140);
    const obj = content.actor(this, kind, startX, ARENA.ground) as Phaser.GameObjects.Container;
    obj.setDepth(this.unitDepth() - 1);
    const body = obj.getByName("Body") as Phaser.GameObjects.Container;
    let rig = body.list.find((c) => (c as RigSprite).live !== undefined) as RigSprite | undefined;
    if (!rig) {
      rig = characters.add(this, kind, 0, 0);
      body.add(rig);
    }
    bodyBox(obj, kind === "pangolin" ? 130 : 90, kind === "pangolin" ? 80 : 90);
    const t = foes()[kind];
    const maxHp = t.hp;
    const e: Enemy = {
      kind,
      obj,
      body,
      rig,
      x: startX,
      vx: 0,
      hp: Math.min(maxHp, hp ?? maxHp),
      maxHp,
      state: "chase",
      stateMs: 0,
      struck: false,
      facing: startX > this.hero.x ? -1 : 1,
      move: "",
    };
    this.playEnemy(e, "run");
    this.enemies.push(e);
  }

  spawnBoss(hpShare = 1, slamNow = false): void {
    if (this.boss) return;
    const b = bossT();
    const perch = this.place.get("BossPerch") as Phaser.GameObjects.Container | undefined;
    const baseY = perch?.y ?? 400;
    const x = ARENA.right + 260;
    const shadow = content.actor(this, "boss-shadow", x, ARENA.ground + 4) as Boss["shadow"];
    (shadow as unknown as Phaser.GameObjects.Components.Depth).setDepth?.(this.unitDepth() - 2);
    const obj = content.actor(this, "mothqueen", x, baseY - 120) as Phaser.GameObjects.Container;
    obj.setDepth(this.unitDepth() - 1);
    bodyBox(obj, 220, BOSS_HEIGHT * 0.8, 20);
    const body = obj.getByName("Body") as Phaser.GameObjects.Container;
    let rig = body.list.find((c) => (c as RigSprite).live !== undefined) as RigSprite | undefined;
    if (!rig) {
      rig = characters.add(this, "mothqueen", 0, 0);
      body.add(rig);
    }
    this.boss = {
      obj,
      body,
      rig,
      shadow,
      x,
      y: baseY - 120,
      baseY,
      hp: Math.max(1, Math.round(b.hp * Phaser.Math.Clamp(hpShare, 0.01, 1))),
      maxHp: b.hp,
      facing: -1,
      state: "enter",
      stateMs: 0,
      slamInMs: slamNow ? 0 : b.slamEveryMs * 0.6,
      swipeInMs: b.swipeEveryMs,
      struck: false,
      hover: 0,
      enraged: false,
    };
    if (slamNow) {
      this.boss.x = Phaser.Math.Clamp(this.hero.x + 380, ARENA.left + 200, ARENA.right - 100);
      this.boss.y = baseY;
      this.boss.state = "hover";
    }
    rig.play("run", { loop: true });
    this.updateBossLook();
  }

  /** Units (characters) draw on this depth, from the scene's layers. */
  private unitDepth(): number {
    return this.hero.holder.depth;
  }

  // ---- update -----------------------------------------------------------------------------------

  override update(_time: number, deltaMs: number): void {
    const scale = this.time.timeScale;
    const dt = Math.min(0.05, (deltaMs / 1000) * scale);
    const ms = dt * 1000;
    for (const rig of this.rigs()) rig.timeScale = scale;
    // Her run cycle keeps pace with her speed, so the feet don't skate.
    if (this.hero.move === "run") this.hero.rig.timeScale = scale * this.runRate();

    this.updateHero(dt, ms);
    this.updateSpawns(ms);
    for (const e of [...this.enemies]) this.updateEnemy(e, dt, ms);
    if (this.boss) this.updateBoss(this.boss, dt, ms);
    this.updateShockwaves(dt, ms);
    this.updateCoins(dt, ms);
    this.updateBackdrop(dt);

    if (
      this.phase === "fight" &&
      this.queue.length === 0 &&
      this.enemies.length === 0 &&
      !this.boss
    )
      this.waveCleared();

    this.pressed = { jump: false, attack: false, dodge: false };
    this.placeCamera();
    this.refreshHud();
  }

  private rigs(): RigSprite[] {
    const list = [this.hero.rig, ...this.enemies.map((e) => e.rig)];
    if (this.boss) list.push(this.boss.rig);
    return list;
  }

  // ---- hero -------------------------------------------------------------------------------------

  private updateHero(dt: number, ms: number): void {
    const h = this.hero;
    const t = hero();
    const fighting = this.phase === "fight" || this.phase === "clear";
    h.safeMs = Math.max(0, h.safeMs - ms);
    h.dodgeReadyMs = Math.max(0, h.dodgeReadyMs - ms);

    let dir = 0;
    if (fighting && this.phase !== "clear") {
      if (this.held("left") || this.touch.left) dir -= 1;
      if (this.held("right") || this.touch.right) dir += 1;
    }

    if (h.action !== "free") h.actionMs -= ms;

    // Start actions.
    if (fighting && this.phase === "fight") {
      if (this.pressed.dodge && h.action !== "dodge" && h.action !== "hurt" && h.dodgeReadyMs <= 0) {
        h.action = "dodge";
        h.actionMs = t.dodge.safeMs;
        h.safeMs = Math.max(h.safeMs, t.dodge.safeMs);
        h.dodgeReadyMs = t.dodge.cooldownMs;
        if (dir !== 0) h.facing = dir > 0 ? 1 : -1;
        h.vx = h.facing * (t.dodge.distance / (t.dodge.safeMs / 1000));
        this.playHero("dodge", true);
        content.feel(this, "dodge", { x: h.x, y: h.y - 20 });
      } else if (this.pressed.attack) {
        if (h.action === "free") this.startAttack();
        else if (h.action === "attack") h.attackQueued = true;
      }
      if (this.pressed.jump && h.onGround && h.action !== "hurt" && h.action !== "dead") {
        h.vy = -Math.sqrt(2 * t.jump.gravity * t.jump.height);
        h.onGround = false;
        if (h.action === "free") this.playHero("jump", true);
        content.feel(this, "jump", { x: h.x, y: h.y });
      }
    }

    // Finish actions.
    if (h.action === "attack" && !h.struck && h.actionMs < this.attackLength() * 0.45 && !h.rig.live.has(h.attackMove)) {
      this.strike();
    }
    if (h.action !== "free" && h.action !== "dead" && h.actionMs <= 0) {
      const was = h.action;
      h.action = "free";
      if (was === "attack" && h.attackQueued) this.startAttack();
    }

    // Move.
    if (h.action === "dodge") {
      // keeps its dash speed
    } else if (h.action === "hurt" || h.action === "dead") {
      h.vx *= Math.pow(h.onGround ? 0.002 : 0.3, dt);
    } else {
      const speed = t.run.speed * (h.action === "attack" && h.onGround ? 0.35 : 1);
      const target = dir * speed;
      const step = t.run.accel * dt;
      h.vx = Math.abs(target - h.vx) <= step ? target : h.vx + Math.sign(target - h.vx) * step;
      if (dir !== 0 && h.action === "free") h.facing = dir > 0 ? 1 : -1;
    }
    h.vy += t.jump.gravity * dt;
    h.x = Phaser.Math.Clamp(h.x + h.vx * dt, ARENA.left, ARENA.right);
    h.y += h.vy * dt;
    if (h.y >= ARENA.ground) {
      if (!h.onGround && h.vy > 300) content.feel(this, "land", { x: h.x, y: ARENA.ground });
      h.y = ARENA.ground;
      h.vy = 0;
      h.onGround = true;
      // An air stab that already landed ends on touchdown, so her feet take over at once.
      if (h.action === "attack" && h.attackMove === "air-attack" && h.struck) h.action = "free";
    }

    h.holder.setPosition(h.x, h.y);
    h.rig.scaleX = h.facing;
    const blink = h.safeMs > 0 && h.action !== "dodge" && h.action !== "dead";
    h.holder.setAlpha(blink ? (Math.floor(h.safeMs / 70) % 2 ? 0.45 : 1) : 1);

    // Pick the move.
    if (h.action === "free" && h.move !== "cheer") {
      if (!h.onGround) {
        // Rising plays the quick jump; once she tips over the top she reaches down for the landing.
        if (h.vy < 0) {
          if (h.move !== "jump") this.playHero("jump", true);
        } else if (h.move !== "fall") this.playHero("fall", true);
      } else if (Math.abs(h.vx) > 30) this.playHero("run");
      else this.playHero("idle");
    } else if (h.move === "cheer" && (Math.abs(h.vx) > 30 || this.phase === "fight")) {
      if (this.phase === "fight") this.playHero("idle");
    }
  }

  /**
   * How fast the run move plays: the new Cowgirl's stride carries her about 750 art px a second
   * at normal speed, so at her on-screen size the move speeds up with her (within limits).
   */
  private runRate(): number {
    const h = this.hero;
    const stride = 750 * Math.abs(h.holder.scaleX || 1);
    return Phaser.Math.Clamp(Math.abs(h.vx) / stride, 0.8, 1.8);
  }

  private attackLength(): number {
    const len = this.moveSeconds(this.hero.rig, this.hero.attackMove);
    return (len ?? 0.4) * 1000;
  }

  private moveSeconds(rig: RigSprite, name: string): number | undefined {
    if (!rig.live.has(name)) return undefined;
    const cur = rig.current();
    if (cur && cur.name === name) return cur.length;
    return undefined;
  }

  private startAttack(): void {
    const h = this.hero;
    h.action = "attack";
    h.struck = false;
    h.attackQueued = false;
    h.attackMove = h.onGround ? "attack" : "air-attack";
    this.playHero(h.attackMove, true);
    h.actionMs = this.attackLength();
  }

  private playHero(name: string, restart = false): void {
    const h = this.hero;
    if (!restart && h.move === name) return;
    const ok = h.rig.play(name, { loop: name === "run" || name === "idle" });
    h.move = ok ? name : h.move;
    if (!ok && name !== "idle" && h.move !== "idle") {
      h.rig.play("idle", { loop: true });
      h.move = "idle";
    }
  }

  /** The swing connects: everything in front of her within reach takes a hit. */
  private strike(): void {
    const h = this.hero;
    if (h.struck) return;
    h.struck = true;
    const t = hero();
    const reach = t.attack.reach;
    const air = h.attackMove === "air-attack";
    // The slash lands with the fork: on the move's hit frame, at its tines.
    content.feel(this, h.facing > 0 ? "swing" : "swing-left", {
      x: h.x + h.facing * (air ? 120 : 95),
      y: h.y - (air ? 15 : 85),
    });
    const lowest = ARENA.ground - (air ? 330 : 120);
    for (const e of [...this.enemies]) {
      if (e.state === "dead") continue;
      const dx = (e.x - h.x) * h.facing;
      if (dx > -40 && dx < reach + 30 && h.y > lowest) this.damageEnemy(e);
    }
    const b = this.boss;
    if (b && b.state !== "dead" && b.state !== "enter") {
      const dx = (b.x - h.x) * h.facing;
      const heroTop = h.y - HERO_HEIGHT;
      const bossTop = b.y - BOSS_HEIGHT;
      if (dx > -60 && dx < reach + 110 && heroTop < b.y && h.y > bossTop) this.damageBoss(b);
    }
  }

  private rollDamage(): { amount: number; crit: boolean } {
    const t = hero();
    const base = t.attack.damage + this.run.fork * shopT().fork.damage;
    const crit = this.luckyHit || Math.random() < t.attack.critChance;
    this.luckyHit = false;
    const amount = Math.max(1, Math.round(base * (0.85 + Math.random() * 0.3) * (crit ? t.attack.critTimes : 1)));
    return { amount, crit };
  }

  private damageEnemy(e: Enemy): void {
    const { amount, crit } = this.rollDamage();
    e.hp -= amount;
    content.feel(this, crit ? "crit" : "hit", e.obj, { amount });
    if (e.hp <= 0) {
      this.defeatEnemy(e);
      return;
    }
    e.vx = this.hero.facing * hero().attack.knockback * (crit ? 1.5 : 1);
    e.state = "hurt";
    e.stateMs = 320;
    this.playEnemy(e, "hit", true);
  }

  private defeatEnemy(e: Enemy): void {
    e.state = "dead";
    this.enemies = this.enemies.filter((x) => x !== e);
    content.feel(this, "enemy-defeat", e.obj);
    this.dropCoins(e.x, ARENA.ground - 40, foes()[e.kind].coins);
    this.tweens.add({
      targets: e.obj,
      scaleX: 1.25,
      scaleY: 0.6,
      alpha: 0,
      duration: 180,
      ease: "Quad.easeIn",
      onComplete: () => e.obj.destroy(),
    });
  }

  private hurtHero(fromX: number): void {
    const h = this.hero;
    if (h.safeMs > 0 || this.phase !== "fight") return;
    this.run.hearts -= 1;
    if (this.run.hearts <= 0) {
      this.killHero(fromX);
      return;
    }
    h.safeMs = hero().hurtSafeMs;
    h.action = "hurt";
    h.actionMs = 380;
    h.vx = (h.x >= fromX ? 1 : -1) * 320;
    h.vy = Math.min(h.vy, -380);
    h.onGround = false;
    this.playHero("hit", true);
    content.feel(this, "hero-hurt", h.holder);
  }

  /** The last heart: she's knocked back, sits down hard and falls flat; then the run ends. */
  private killHero(fromX: number): void {
    const h = this.hero;
    this.phase = "over";
    this.queue = [];
    h.action = "dead";
    h.safeMs = 0;
    h.attackQueued = false;
    h.vx = (h.x >= fromX ? 1 : -1) * 260;
    // She falls away from the hit: face the one who hit her.
    h.facing = h.x >= fromX ? -1 : 1;
    this.playHero("die", true);
    content.feel(this, "hero-defeat", h.holder);
    this.time.delayedCall(1700, () => this.runOver());
  }

  private runOver(): void {
    this.phase = "over";
    this.queue = [];
    this.closeShop();
    this.banner = content.screen(this, "wave-clear", {
      title: "Run Over",
      sub: `Reached wave ${this.run.wave}`,
      retry: true,
    });
    this.popIn(this.banner);
    this.banner.on("retry", () => this.scene.restart({}));
  }

  // ---- enemies ----------------------------------------------------------------------------------

  private updateSpawns(ms: number): void {
    if (this.phase !== "fight" || this.queue.length === 0) return;
    this.spawnInMs -= ms;
    if (this.spawnInMs > 0) return;
    const kind = this.queue.shift() as EnemyKind;
    this.spawnEnemy(kind);
    this.spawnInMs = waves().spawnGapMs;
  }

  private playEnemy(e: Enemy, name: string, restart = false): void {
    if (!restart && e.move === name) return;
    if (e.rig.play(name, { loop: name === "run" || name === "idle" })) e.move = name;
    if (name === "hit" || name === "attack") e.rig.queue("run", { loop: true });
  }

  private updateEnemy(e: Enemy, dt: number, ms: number): void {
    const f = foes();
    const t = f[e.kind];
    const h = this.hero;
    const dx = h.x - e.x;
    const toward: 1 | -1 = dx >= 0 ? 1 : -1;
    const fighting = this.phase === "fight";
    e.stateMs -= ms;

    switch (e.state) {
      case "chase": {
        e.facing = toward;
        const speed = t.speed * f.speed;
        e.vx = fighting ? toward * speed : 0;
        this.playEnemy(e, fighting ? "run" : "idle");
        if (!fighting) break;
        if (e.kind === "boarlet") {
          if (Math.abs(dx) < 62 && h.y > ARENA.ground - 70) {
            this.hurtHero(e.x);
            e.state = "pause";
            e.stateMs = f.boarlet.pauseMs;
            e.vx = -toward * 260;
            this.playEnemy(e, "idle");
          }
        } else if (Math.abs(dx) < f.pangolin.reach && e.stateMs <= 0) {
          e.state = "attack";
          e.stateMs = 700;
          e.struck = false;
          e.vx = 0;
          this.playEnemy(e, "attack", true);
        }
        break;
      }
      case "pause":
        e.vx *= Math.pow(0.01, dt);
        if (e.stateMs <= 0) e.state = "chase";
        break;
      case "hurt":
        e.vx *= Math.pow(0.02, dt);
        if (e.stateMs <= 0) {
          e.state = "chase";
          e.stateMs = e.kind === "pangolin" ? 400 : 0;
        }
        break;
      case "attack":
        e.vx = 0;
        if (!e.struck && e.stateMs < 300 && !e.rig.live.has("attack")) this.enemyStrike(e);
        if (e.stateMs <= 0) {
          e.state = "chase";
          e.stateMs = f.pangolin.swingEveryMs - 700;
        }
        break;
      case "dead":
        return;
    }

    e.x += e.vx * dt;
    // Critters walk in from off-screen, then stay inside the fence.
    if (e.x > ARENA.left && e.x < ARENA.right) e.x = Phaser.Math.Clamp(e.x, ARENA.left, ARENA.right);
    e.obj.setPosition(e.x, ARENA.ground);
    const sx = Math.abs(e.body.scaleX);
    e.body.scaleX = sx * e.facing;
  }

  private enemyStrike(e: Enemy): void {
    if (e.struck) return;
    e.struck = true;
    const h = this.hero;
    if (Math.abs(h.x - e.x) < foes().pangolin.reach + 20 && h.y > ARENA.ground - 80) this.hurtHero(e.x);
  }

  // ---- boss -------------------------------------------------------------------------------------

  private updateBoss(b: Boss, dt: number, ms: number): void {
    const t = bossT();
    const h = this.hero;
    const fighting = this.phase === "fight";
    const rage = b.enraged ? t.rageSpeedUp : 1;
    b.stateMs -= ms;
    b.hover += dt;

    switch (b.state) {
      case "enter": {
        const tx = Math.min(ARENA.right - 160, h.x + 420);
        b.x += (tx - b.x) * Math.min(1, dt * 2.2);
        b.y += (b.baseY - b.y) * Math.min(1, dt * 2.2);
        if (Math.abs(tx - b.x) < 20) {
          b.state = "hover";
          b.rig.play("idle", { loop: true });
        }
        break;
      }
      case "hover": {
        if (!fighting) break;
        b.slamInMs -= ms * rage;
        b.swipeInMs -= ms * rage;
        const side = b.x >= h.x ? 1 : -1;
        const tx = Phaser.Math.Clamp(h.x + side * 230, ARENA.left + 80, ARENA.right - 80);
        const speed = t.speed * rage;
        b.x += Phaser.Math.Clamp(tx - b.x, -speed * dt, speed * dt);
        b.y = b.baseY + Math.sin(b.hover * 2.4) * 14;
        b.facing = h.x >= b.x ? 1 : -1;
        if (b.slamInMs <= 0) {
          b.state = "rise";
          b.stateMs = 420 / rage;
          b.rig.play("skill", { loop: false });
        } else if (b.swipeInMs <= 0 && Math.abs(h.x - b.x) < 300) {
          b.state = "swipe";
          b.stateMs = 1100 / rage;
          b.struck = false;
          b.swipeInMs = t.swipeEveryMs;
          b.rig.play("attack", { loop: false });
          b.rig.queue("idle", { loop: true });
        }
        break;
      }
      case "swipe": {
        // Lunges a little toward her on the strike.
        b.x += b.facing * 90 * dt;
        if (b.stateMs <= 0) b.state = "hover";
        break;
      }
      case "rise": {
        b.y += ((b.baseY - 150) - b.y) * Math.min(1, dt * 8);
        b.x += ((h.x) - b.x) * Math.min(1, dt * 2);
        if (b.stateMs <= 0) {
          b.state = "dive";
          b.stateMs = 220;
        }
        break;
      }
      case "dive": {
        b.y += 2600 * dt;
        if (b.y >= ARENA.ground - 10) {
          b.y = ARENA.ground - 10;
          this.slam(b);
          b.state = "recover";
          b.stateMs = 900 / rage;
        }
        break;
      }
      case "recover": {
        if (b.stateMs < 500 / rage) b.y += (b.baseY - b.y) * Math.min(1, dt * 4);
        if (b.stateMs <= 0) {
          b.state = "hover";
          b.slamInMs = t.slamEveryMs;
          b.rig.play("idle", { loop: true });
        }
        break;
      }
      case "dead":
        break;
    }

    b.obj.setPosition(b.x, b.y);
    const sx = Math.abs(b.body.scaleX);
    b.body.scaleX = sx * b.facing;
    b.shadow.x = b.x;
    const lift = Phaser.Math.Clamp((ARENA.ground - b.y) / 300, 0, 1);
    b.shadow.alpha = 1 - lift * 0.6;
    b.shadow.scaleX = 1 - lift * 0.35;
  }

  private slam(b: Boss): void {
    content.feel(this, "boss-slam", { x: b.x, y: ARENA.ground - 30 });
    for (const dir of [-1, 1] as const) {
      const obj = content.actor(this, "shockwave", b.x, ARENA.ground - 14) as Shockwave["obj"];
      (obj as unknown as Phaser.GameObjects.Components.Depth).setDepth?.(this.unitDepth() + 1);
      if (dir < 0) obj.scaleX = -Math.abs(obj.scaleX);
      this.shockwaves.push({ obj, x: b.x, dir, hit: false, ageMs: 0 });
    }
    // Close to the slam itself hurts too.
    const h = this.hero;
    if (Math.abs(h.x - b.x) < 110 && h.y > ARENA.ground - 60) this.hurtHero(b.x);
  }

  private updateShockwaves(dt: number, ms: number): void {
    const speed = bossT().waveSpeed;
    const h = this.hero;
    for (const w of [...this.shockwaves]) {
      w.ageMs += ms;
      const prev = w.x;
      w.x += w.dir * speed * dt;
      w.obj.x = w.x;
      w.obj.alpha = Phaser.Math.Clamp(1.4 - w.ageMs / 1600, 0, 1);
      const crossed = (prev - h.x) * (w.x - h.x) <= 0 || Math.abs(w.x - h.x) < 40;
      if (!w.hit && crossed && h.y > ARENA.ground - 50) {
        w.hit = true;
        this.hurtHero(w.x - w.dir * 10);
      }
      if (w.ageMs > 2400 || w.x < ARENA.left - 200 || w.x > ARENA.right + 200) {
        w.obj.destroy();
        this.shockwaves = this.shockwaves.filter((x) => x !== w);
      }
    }
  }

  private bossStrike(b: Boss): void {
    if (b.struck) return;
    b.struck = true;
    const h = this.hero;
    if (Math.abs(h.x - b.x) < 250 && h.y > b.y - BOSS_HEIGHT - 40) this.hurtHero(b.x);
  }

  private damageBoss(b: Boss): void {
    const { amount, crit } = this.rollDamage();
    b.hp -= amount;
    content.feel(this, crit ? "crit" : "hit", b.obj, { amount });
    if (b.hp <= 0) {
      this.defeatBoss(b);
      return;
    }
    if (b.state === "hover" && Math.random() < 0.4) {
      b.rig.play("hit", { loop: false });
      b.rig.queue("idle", { loop: true });
    }
    this.updateBossLook();
  }

  private updateBossLook(): void {
    const b = this.boss;
    if (!b) return;
    const enraged = b.hp / b.maxHp <= bossT().rageAt;
    if (enraged && !b.enraged) {
      b.enraged = true;
      content.feel(this, "boss-rage", b.obj);
    }
    b.enraged = enraged;
    // An angry queen glows hot.
    for (const m of b.rig.list) (m as unknown as { tint: number }).tint = enraged ? 0xffb3c8 : 0xffffff;
  }

  private defeatBoss(b: Boss): void {
    b.state = "dead";
    this.phase = "won";
    content.feel(this, "boss-slam", b.obj);
    content.feel(this, "wave-clear", this.hero.holder);
    this.dropCoins(b.x, b.y - 120, bossT().coins);
    this.playHero("cheer", true);
    this.tweens.add({
      targets: b.obj,
      y: b.y - 500,
      alpha: 0,
      angle: 20,
      duration: 1400,
      ease: "Quad.easeIn",
      onComplete: () => {
        b.obj.destroy();
        (b.shadow as unknown as Phaser.GameObjects.GameObject).destroy();
      },
    });
    this.boss = undefined;
    this.time.delayedCall(900, () => {
      this.banner = content.screen(this, "wave-clear", {
        title: "Prairie Saved!",
        sub: "The Moth Queen flew off",
        retry: true,
      });
      this.popIn(this.banner);
      this.banner.on("retry", () => this.scene.restart({}));
    });
  }

  // ---- coins ------------------------------------------------------------------------------------

  private dropCoins(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const obj = content.actor(this, "coin", x, y) as Phaser.GameObjects.Image;
      obj.setDepth(this.unitDepth() + 2);
      this.coins.push({
        obj,
        x,
        y,
        vx: Phaser.Math.Between(-220, 220),
        vy: Phaser.Math.Between(-720, -460),
        ageMs: 0,
        landed: false,
      });
    }
  }

  private updateCoins(dt: number, ms: number): void {
    const h = this.hero;
    const value = foes().coinValue;
    for (const c of [...this.coins]) {
      c.ageMs += ms;
      const hx = h.x;
      const hy = h.y - HERO_HEIGHT * 0.45;
      if (c.ageMs > 650) {
        // Flies to her pocket.
        const k = Math.min(1, dt * (6 + c.ageMs / 120));
        c.x += (hx - c.x) * k;
        c.y += (hy - c.y) * k;
      } else {
        c.vy += 2000 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        if (c.y > ARENA.ground - 14) {
          c.y = ARENA.ground - 14;
          c.vy = -Math.abs(c.vy) * 0.4;
          c.vx *= 0.6;
          c.landed = true;
        }
      }
      c.obj.setPosition(c.x, c.y);
      c.obj.scaleX = Math.abs(c.obj.scaleY) * Math.cos(c.ageMs / 90);
      if (c.ageMs > 650 && Phaser.Math.Distance.Between(c.x, c.y, hx, hy) < 40) {
        this.run.coins += value;
        content.feel(this, "coin-pickup", { x: hx, y: hy - 70 }, { amount: value });
        c.obj.destroy();
        this.coins = this.coins.filter((x) => x !== c);
      }
    }
  }

  // ---- signals from the moves --------------------------------------------------------------------

  private onSignal(e: { signal: string; character: string; sprite: Phaser.GameObjects.GameObject }): void {
    const h = this.hero;
    if (e.character === h.rig.character && e.signal === "fall" && h.action === "dead") {
      content.feel(this, "hero-thud", { x: h.x - h.facing * 60, y: ARENA.ground });
      return;
    }
    if (e.signal !== "hit") return;
    if (e.character === h.rig.character && h.action === "attack") this.strike();
    else if (e.character === "pangolin") {
      const foe = this.enemies.find((x) => x.body === e.sprite || x.rig === e.sprite);
      if (foe && foe.state === "attack") this.enemyStrike(foe);
    } else if (e.character === "mothqueen" && this.boss && this.boss.state === "swipe") {
      this.bossStrike(this.boss);
    }
  }

  // ---- camera and HUD ----------------------------------------------------------------------------

  private placeCamera(): void {
    const cam = this.cameras.main;
    const w = this.scale.width;
    const hgt = this.scale.height;
    // Landscape shows the whole arena height; tall phones see a narrower, taller slice.
    const zoom = Math.max(Math.min(hgt / 720, w / 900), hgt / 1300);
    cam.setZoom(zoom);
    const viewW = w / zoom;
    const viewH = hgt / zoom;
    const focusX = this.hero ? this.hero.x + this.hero.facing * 60 : ARENA.width / 2;
    const minX = 0;
    const maxX = Math.max(minX, ARENA.width - viewW);
    const left = Phaser.Math.Clamp(focusX - viewW / 2, minX, maxX);
    const top = ARENA.ground + Math.max(120, viewH * 0.2) - viewH;
    // Phaser scrolls from the view's centre when zoomed: centre the camera on the wanted view.
    cam.centerOn(left + viewW / 2, top + viewH / 2);
    for (const p of this.parallax) {
      const o = p.obj as unknown as Phaser.GameObjects.Components.ScrollFactor;
      o.setScrollFactor?.(p.f, 1);
    }
  }

  private maxHearts(boots: number): number {
    return Math.max(1, Math.round(hero().maxHearts + boots * shopT().boots.hearts));
  }

  private hudData() {
    const max = this.maxHearts(this.run.boots);
    const hearts = Array.from({ length: max }, (_, i) => ({ tint: i < this.run.hearts ? "#ffffff" : "#5a3d36" }));
    const w = waves();
    return {
      hearts,
      coins: this.run.coins,
      wave: this.run.wave >= w.bossWave ? "Boss" : `Wave ${this.run.wave}`,
      boss: this.boss !== undefined,
      bossName: "Eclipse Moth Queen",
      touch: this.touchDevice && this.phase === "fight",
    };
  }

  private refreshHud(): void {
    const data = this.hudData();
    const key = JSON.stringify(data);
    if (key !== this.hudKey) {
      this.hudKey = key;
      this.hud.set(data);
    }
    const fill = this.hud.get("bossFill") as (Phaser.GameObjects.GameObject & { scaleX: number; x: number }) | undefined;
    if (fill && this.boss) {
      const share = Phaser.Math.Clamp(this.boss.hp / this.boss.maxHp, 0, 1);
      fill.scaleX = Math.max(0.001, share);
      fill.x = -(1 - share) * 274;
    }
  }

  private exposeState(): void {
    (globalThis as unknown as { __daichiState: () => unknown }).__daichiState = () => ({
      phase: this.phase,
      ...this.run,
      heroX: Math.round(this.hero.x),
      enemies: this.enemies.map((e) => ({ kind: e.kind, x: Math.round(e.x), hp: e.hp, state: e.state })),
      waiting: this.queue.length,
      boss: this.boss ? { hp: this.boss.hp, maxHp: this.boss.maxHp, state: this.boss.state } : null,
    });
  }

  // ---- for Scenarios and Actions --------------------------------------------------------------

  /** Coins added to the wallet (Action: give coins). */
  giveCoins(amount: number): number {
    this.run.coins += amount;
    if (this.shop) this.shop.set(this.shopData());
    return this.run.coins;
  }

  /** The boss arrives now, mid-wave or not. */
  summonBoss(hpShare = 1): void {
    this.closeShop();
    this.banner?.close();
    this.phase = "fight";
    this.queue = [];
    this.run.wave = Math.max(this.run.wave, waves().bossWave);
    this.spawnBoss(hpShare);
  }

  /** Every critter in the arena pops (Action: clear the wave). */
  defeatAll(): void {
    for (const e of [...this.enemies]) this.defeatEnemy(e);
    this.queue = [];
  }

  /** A swing, as if the player pressed attack. */
  swing(): void {
    this.pressed.attack = true;
  }

  /** A hit lands on her from this side (1 = from her right), as if a critter struck. */
  hitHero(fromSide: 1 | -1 = 1): void {
    this.hurtHero(this.hero.x + fromSide * 80);
  }

  /** A jump, as if the player pressed jump. */
  jump(): void {
    this.pressed.jump = true;
  }

  /** The hero's state, for Scenarios waiting on her. */
  get heroMove(): string {
    return this.hero.move;
  }

  get heroAirborne(): boolean {
    return !this.hero.onGround;
  }

  /** The boss slams right away. */
  bossSlam(): void {
    if (this.boss && (this.boss.state === "hover" || this.boss.state === "enter")) {
      this.boss.state = "hover";
      this.boss.slamInMs = 0;
    }
  }

  get bossState(): string | undefined {
    return this.boss?.state;
  }

  get heroX(): number {
    return this.hero.x;
  }
}
