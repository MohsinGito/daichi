import { describe, expect, it } from "vitest";
import { fileName, withPictures } from "./text";

describe("withPictures", () => {
  it("keeps each picture inside the markdown once, listed at the end", async () => {
    const asked: string[] = [];
    const out = await withPictures(
      "# Pets\n![A cat](images/cat.png) and ![again](images/cat.png)\n\n![Dog](<my dog (1).png>)\n",
      async (src) => {
        asked.push(src);
        return `data:${src}`;
      },
    );
    expect(asked).toEqual(["images/cat.png", "my dog (1).png"]);
    expect(out).toBe(
      "# Pets\n![A cat][picture-1] and ![again][picture-1]\n\n![Dog][picture-2]\n\n" +
        "[picture-1]: <data:images/cat.png>\n[picture-2]: <data:my dog (1).png>\n",
    );
  });

  it("leaves a picture it can't keep as it was written", async () => {
    const text = "![Web](https://example.com/a.png)\n";
    expect(await withPictures(text, async () => null)).toBe(text);
  });
});

describe("fileName", () => {
  it("drops what a file name can't have", () => {
    expect(fileName('Fights: how / why "they" end?')).toBe("Fights how why they end");
    expect(fileName("v0.2 پلان")).toBe("v0.2 پلان");
    expect(fileName("...")).toBe("Doc");
  });
});
