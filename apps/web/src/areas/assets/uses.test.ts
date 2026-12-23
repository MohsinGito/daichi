import { expect, test } from "vitest";
import type { Asset } from "@/generated/Asset";
import type { Usage } from "@/generated/Usage";
import { usesByFile } from "./uses";

const file = (path: string) => ({ path }) as Asset;
const use = (toRef: string, path: string) => ({ toRef, path }) as Usage;

test("a use finds the file its path ends with, the first one when several do", () => {
  const files = [
    file("public/assets/ui/gem.png"),
    file("public/assets/shop/gem.png"),
    file("public/assets/ui/big-gem.png"),
    file("top.png"),
  ];
  const refs = [
    use("asset:gem.png", "a"),
    use("asset:shop/gem.png", "b"),
    use("asset:./ui/gem.png", "c"),
    use("asset:top.png", "d"),
    use("asset:/public/assets/ui/big-gem.png", "e"),
    use("asset:nope.png", "f"),
    use("asset:op/gem.png", "g"),
  ];
  const got = [...usesByFile(files, refs)].map(([path, uses]) => [path, uses.map((u) => u.path)]);
  expect(got).toEqual([
    ["public/assets/ui/gem.png", ["a", "c"]],
    ["public/assets/shop/gem.png", ["b"]],
    ["top.png", ["d"]],
    ["public/assets/ui/big-gem.png", ["e"]],
  ]);
});
