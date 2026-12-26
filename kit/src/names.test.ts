import { expect, it } from "vitest";
import { namesIn } from "./names";

it("names a file from the page's folder and from the project's", () => {
  const top = namesIn("", "");
  expect(top.toDaichi("/src/shop.screen.json")).toBe("/src/shop.screen.json");
  expect(top.toPage("/src/shop.screen.json")).toBe("/src/shop.screen.json");
  expect(top.served("http://localhost:5173/src/Level.ts")).toBe("src/Level.ts");
  expect(top.served("http://localhost:5173/@fs/home/me/other/a.ts")).toBeUndefined();

  const client = namesIn("client/", "/@fs/home/me/my game");
  expect(client.toDaichi("/src/shop.screen.json")).toBe("/client/src/shop.screen.json");
  expect(client.toPage("/client/src/shop.screen.json")).toBe("/src/shop.screen.json");
  expect(client.served("http://localhost:5173/src/Level.ts")).toBe("client/src/Level.ts");
  expect(client.served("/@fs/home/me/my%20game/shared/hero.ts")).toBe("shared/hero.ts");
  expect(client.served("/@fs/home/me/another/hero.ts")).toBeUndefined();
  expect(client.issue({ code: "a", message: "b", file: "/src/a.feel.json" }).file).toBe(
    "/client/src/a.feel.json",
  );
});
