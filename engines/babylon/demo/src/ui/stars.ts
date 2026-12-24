import { Image } from "@babylonjs/gui/2D/controls/image";
import { StackPanel } from "@babylonjs/gui/2D/controls/stackPanel";

/** Three stars beside each other, `count` of them earned. */
export class Stars {
  readonly root: StackPanel;
  private readonly stars: Image[] = [];

  constructor(size: number, count = 0) {
    this.root = new StackPanel("Stars");
    this.root.isVertical = false;
    this.root.height = `${size}px`;
    this.root.width = `${size * 3}px`;
    for (let i = 0; i < 3; i++) {
      const star = new Image("Star", "icons/star-empty.svg");
      star.width = `${size}px`;
      star.height = `${size}px`;
      star.paddingLeft = star.paddingRight = `${size * 0.04}px`;
      this.root.addControl(star);
      this.stars.push(star);
      if (i < count) this.earn(i);
    }
  }

  earn(i: number): void {
    const star = this.stars[i];
    if (star) star.source = "icons/star.svg";
  }

  grow(i: number, by: number): void {
    const star = this.stars[i];
    if (star) star.scaleX = star.scaleY = by;
  }
}
