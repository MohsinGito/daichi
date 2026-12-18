import { describe, expect, it } from "vitest";
import { docRelative, linkedDoc, splitDoc } from "./doc";

describe("splitDoc", () => {
  it("keeps the frontmatter as written and gives back the file", () => {
    const text = "---\nstatus: draft\n---\n\n# Pets\n\nText.\n";
    const { front, body } = splitDoc(text);
    expect(body).toBe("# Pets\n\nText.\n");
    expect(front + body).toBe(text);
  });

  it("is all body without frontmatter", () => {
    expect(splitDoc("# Pets\n")).toEqual({ front: "", body: "# Pets\n" });
  });
});

describe("docRelative", () => {
  it("reads paths from the doc's folder", () => {
    expect(docRelative("docs/features/pets.md", "images/pets/a.png")).toBe(
      "docs/features/images/pets/a.png",
    );
    expect(docRelative("docs/features/pets.md", "../brief.md#v01")).toBe("docs/brief.md");
    expect(docRelative("docs/brief.md", "my%20shot.png")).toBe("docs/my shot.png");
  });

  it("leaves web addresses alone", () => {
    expect(docRelative("docs/brief.md", "https://example.com/a.png")).toBeNull();
    expect(docRelative("docs/brief.md", "data:image/png;base64,x")).toBeNull();
  });
});

describe("linkedDoc", () => {
  it("names the doc a link opens", () => {
    expect(linkedDoc("docs/features/home.md", "idle.md")).toBe("features/idle");
    expect(linkedDoc("docs/features/home.md", "../gdd/meta.md#hotel")).toBe("gdd/meta");
    expect(linkedDoc("docs/features/home.md", "images/home/a.png")).toBeNull();
  });
});
