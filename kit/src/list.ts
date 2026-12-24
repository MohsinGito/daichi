/**
 * The list of what is in the game, as Daichi shows it. What one line of code made more than once is
 * together (`coin ×5`).
 */
import type { Thing } from "./hooks";
import type { TreeNode } from "./messages";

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
    if (together.length < 2) {
      list.push(node);
      continue;
    }
    const parent = `site:${code}`;
    if (node === together[0])
      list.push({
        id: parent,
        name: `${node.name} ×${together.length}`,
        type: "site",
        source: { code },
        visible: true,
      });
    list.push({ ...node, name: `${node.name} #${together.indexOf(node) + 1}`, parent });
  }
  return list;
}
