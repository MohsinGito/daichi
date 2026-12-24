/**
 * The list of what is in the game, as Daichi shows it. A thing that code made is called by the line
 * that made it (`Level.ts:9 · coin`), and what one line made more than once is together
 * (`Level.ts:9 · coin ×5`).
 */
import type { Thing } from "./hooks";
import type { TreeNode } from "./messages";

/** `Level.ts:9` for `src/scenes/Level.ts:9:14`. One made in a file of the engine's has no line. */
const line = (code: string) => /([^/]+:\d+):\d+$/.exec(code)?.[1];

export function listOf(things: readonly Thing[]): TreeNode[] {
  const nodes = things.map(
    ({ type = "", visible = true, source = { code: "" }, ...thing }): TreeNode => ({
      ...thing,
      type,
      visible,
      source,
    }),
  );
  /** What each line of code made, apart from the parts of something else. */
  const made = new Map<string, TreeNode[]>();
  for (const node of nodes) {
    if (!("code" in node.source) || node.parent !== undefined || !node.source.code) continue;
    const { code } = node.source;
    made.set(code, [...(made.get(code) ?? []), node]);
  }
  const list: TreeNode[] = [];
  for (const node of nodes) {
    const code = "code" in node.source ? node.source.code : "";
    const together = node.parent === undefined ? (made.get(code) ?? []) : [];
    const at = line(code);
    const name = at ? `${at} · ${node.name}` : node.name;
    if (together.length < 2) {
      list.push({ ...node, name });
      continue;
    }
    const parent = `site:${code}`;
    if (node === together[0])
      list.push({
        id: parent,
        name: `${name} ×${together.length}`,
        type: "site",
        source: { code },
        visible: true,
      });
    list.push({ ...node, name: `${node.name} #${together.indexOf(node) + 1}`, parent });
  }
  return list;
}
