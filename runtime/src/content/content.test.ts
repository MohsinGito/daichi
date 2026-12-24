import { describe, expect, it } from "vitest";
import { applyFile, contentFromFiles, kitFontFiles } from "./content";

describe("kit files", () => {
  it("merges the kit files over the theme", () => {
    const c = contentFromFiles({
      "/src/theme.json": {
        color: { ink: "#000", gold: "#aa0" },
        font: { body: "Arial" },
        slices: { old: { image: "ui/old.png" } },
      },
      "/src/kit/colors.json": { ink: "#111" },
      "/src/kit/fonts.json": { display: { family: "Cinzel", file: "fonts/cinzel.woff2" } },
      "/src/kit/texts.json": { title: { font: "display", size: 40 } },
      "/src/kit/sizes.json": { radius: { s: 8 }, design: { width: 1080, height: 1920 } },
      "/src/kit/slices/buttons/primary.slice.json": { image: "ui/btn.png", insets: [8, 8, 8, 8] },
    });
    expect(c.tokens.color).toEqual({ ink: "#111", gold: "#aa0" });
    expect(c.tokens.font).toEqual({ body: "Arial", display: "Cinzel" });
    expect(c.tokens.text).toEqual({ title: { font: "display", size: 40 } });
    expect(c.tokens.radius).toEqual({ s: 8 });
    expect(c.design.width).toBe(1080);
    expect(Object.keys(c.slices).sort()).toEqual(["old", "primary"]);
    expect(kitFontFiles(c)).toEqual([{ family: "Cinzel", file: "fonts/cinzel.woff2" }]);
    expect(c.files["/src/kit/colors.json"]).toEqual({ ink: "#111" });
  });

  it("updates on change", () => {
    const c = contentFromFiles({
      "/src/kit/colors.json": { ink: "#222" },
      "/src/kit/slices/panels/panel.slice.json": { image: "ui/panel.png" },
      "/src/places/hall.scene.json": { root: { name: "Hall", type: "group" } },
    });
    expect(c.tokens.color).toEqual({ ink: "#222" });
    expect(c.slices.panel).toEqual({ id: "panel", image: "ui/panel.png" });
    expect(c.scenes.hall).toBeDefined();
    applyFile(c, "/src/kit/slices/panels/panel.slice.json", undefined);
    expect(c.slices.panel).toBeUndefined();
  });
});
