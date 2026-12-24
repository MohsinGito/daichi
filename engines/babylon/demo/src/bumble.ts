import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";
import { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
import "@babylonjs/loaders/glTF/2.0";
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import type { Looks } from "./looks";
import { settings } from "./settings";

/** How near the marble must be, counted between their middles. */
const REACH = 1.2;

/** A round beetle that walks to and fro. It throws the marble back; one lands on it and it's dizzy. */
export class Bumble {
  private readonly moves = new Map<string, AnimationGroup>();
  private readonly from: Vector3;
  /** Seconds it walked, and seconds it stays dizzy. */
  private walked = 0;
  private dizzy = 0;

  /** It walks from where `node` is to `to` and back, in `seconds`. */
  constructor(
    readonly node: TransformNode,
    private readonly to: Vector3,
    private readonly seconds: number,
  ) {
    this.from = node.position.clone();
    this.turn(1);
  }

  /** Gives each of them its own copy of the model. */
  static async dress(scene: Scene, bumbles: Bumble[], looks: Looks): Promise<void> {
    const model = await LoadAssetContainerAsync("models/bumble.glb", scene);
    if (scene.isDisposed) return;
    for (const bumble of bumbles) {
      const { rootNodes, animationGroups } = model.instantiateModelsToScene((name) => name);
      for (const root of rootNodes) root.parent = bumble.node;
      for (const group of animationGroups) bumble.moves.set(group.name, group);
      looks.shade(...bumble.node.getChildMeshes());
      bumble.moves.get("walk")?.start(true).goToFrame(0).pause();
    }
  }

  /** `marble`: where it is and how fast it falls. Gives the speed it is thrown with, if they met. */
  step(dt: number, marble: { at: Vector3; falls: boolean }): { throws?: Vector3; hop?: boolean } {
    const { node, from, to } = this;
    if (this.dizzy > 0) {
      this.dizzy -= dt;
      if (this.dizzy <= 0) this.show("walk");
      return {};
    }
    if (this.walked === 0) this.show("walk");
    this.walked += dt;
    const lap = (this.walked / this.seconds) % 2;
    node.position.copyFrom(from).addInPlace(to.subtract(from).scaleInPlace(1 - Math.abs(1 - lap)));
    this.turn(lap < 1 ? 1 : -1);

    const between = marble.at.subtract(node.position);
    between.y -= 0.6;
    if (between.length() > REACH) return {};
    if (marble.falls && between.y > 0.45) {
      this.dizzy = settings.bumble.dizzy;
      this.show("dizzy");
      return { hop: true };
    }
    between.y = 0;
    const throws = between.normalize().scaleInPlace(settings.bumble.knock);
    throws.y = settings.bumble.knock * 0.4;
    return { throws };
  }

  /** It looks where it walks. */
  private turn(way: 1 | -1): void {
    const { x, z } = this.to.subtract(this.from).scaleInPlace(way);
    this.node.rotation.y = Math.atan2(x, z);
  }

  private show(name: "walk" | "dizzy"): void {
    for (const [other, move] of this.moves) if (other !== name) move.stop();
    this.moves.get(name)?.start(true);
  }
}
