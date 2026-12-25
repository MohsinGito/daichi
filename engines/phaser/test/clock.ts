/** JS for a scene's own time in ms, by a timer of the scene: it follows the game's speed and starts over with it. */
export function clock(scene: string): string {
  return `((scene) => {
    if (!scene.__clock) {
      scene.__clock = scene.time.addEvent({ delay: 1e9 });
      scene.events.once("shutdown", () => delete scene.__clock);
    }
    return scene.__clock.elapsed;
  })(game.scene.getScene(${JSON.stringify(scene)}))`;
}
