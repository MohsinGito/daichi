/** What is drawn: the lagoon built from its actors, and where the camera looks from. */
import type { Object3D } from "three";
import {
  CanvasTexture,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  Vector3,
} from "three";
import { content } from "./content-loader";
import { CRYSTALS, HALF, ISLANDS, PATROLS } from "./level";

const DUSK = { water: new Color("#4f8cc4"), sky: new Color("#7f7cc4"), light: 2.4 };
const NIGHT = { water: new Color("#232a5c"), sky: new Color("#2b2950"), light: 0.9 };

export class World {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(38, 1, 0.1, 200);
  readonly skiff = content.actor("skiff");
  readonly crystals = CRYSTALS.map(() => content.actor("crystal"));
  readonly glows = CRYSTALS.map((at) => this.put(content.actor("glow"), at));
  readonly drones = PATROLS.map(() => content.actor("drone"));
  private readonly water = new MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 });
  private readonly sun = new DirectionalLight("#ffd9b0", DUSK.light);
  private readonly fog = new Fog(DUSK.sky, 34, 78);

  constructor() {
    const { scene } = this;
    scene.fog = this.fog;
    scene.background = this.fog.color;
    this.water.map = ripples();
    const sea = new Mesh(new PlaneGeometry(240, 240), this.water);
    sea.name = "Water";
    sea.rotation.x = -Math.PI / 2;
    this.sun.position.set(-8, 14, 9);
    scene.add(sea, this.sun, new HemisphereLight("#cfd6ff", "#4a3f6b", 1.5));
    scene.add(this.skiff, ...this.crystals, ...this.drones);
    for (const i of ISLANDS) {
      const island = this.put(content.actor("island"), i);
      island.rotation.y = (i.turn * Math.PI) / 180;
      island.scale.setScalar(i.size);
    }
    for (let x = 2 - HALF.x; x < HALF.x; x += 4)
      for (const z of [-HALF.z - 0.7, HALF.z + 0.7]) this.put(content.actor("buoy"), { x, z });
    for (let z = -6; z <= 6; z += 4)
      for (const x of [-HALF.x - 0.7, HALF.x + 0.7]) this.put(content.actor("buoy"), { x, z });
  }

  private put(o: Object3D, at: { x: number; z: number }): Object3D {
    o.position.set(at.x, 0, at.z);
    this.scene.add(o);
    return o;
  }

  /** The evening: 1 is dusk, 0 is night. */
  daylight(left: number): void {
    this.water.color.lerpColors(NIGHT.water, DUSK.water, left);
    this.fog.color.lerpColors(NIGHT.sky, DUSK.sky, left);
    this.sun.intensity = NIGHT.light + (DUSK.light - NIGHT.light) * left;
  }

  /** Looks at the skiff: 0 is the title's low view, 1 the round's view from above. */
  look(view: number): void {
    const { camera, skiff } = this;
    // A tall phone sees less to the sides, so it follows the skiff more and stands further back.
    const wide = Math.min(1, camera.aspect / 1.6);
    const follow = 0.95 - 0.45 * wide;
    const back = 1.45 - 0.45 * wide;
    const at = new Vector3(skiff.position.x * follow, 0, skiff.position.z * follow - 2);
    const above = new Vector3(at.x, 23 * back, at.z + 15.6 * back);
    const low = new Vector3(skiff.position.x - 5, 3.6, skiff.position.z + 8.6);
    const ahead = new Vector3(skiff.position.x + 0.4, 1.35, skiff.position.z - 1);
    camera.position.lerpVectors(low, above, view);
    camera.lookAt(ahead.lerp(at, view));
  }
}

/** Short pale strokes on the water, the same every time. */
function ripples(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d") as CanvasRenderingContext2D;
  g.fillStyle = "#e4e8ff";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#ffffff";
  g.lineCap = "round";
  g.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const x = (i * 97) % 256;
    const y = (i * 61 + 13) % 256;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 12, y - 5, x + 24 + (i % 3) * 6, y);
    g.stroke();
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(26, 26);
  map.anisotropy = 8;
  return map;
}
