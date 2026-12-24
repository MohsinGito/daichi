// Godot's text files (`project.godot`, `.tscn`, `.tres`, `.import`, `.cfg`): sections that begin with
// a tag in brackets, and values below. Read for where things stand, so that one can be changed and
// every other letter stays.

/**
 * @typedef {{ name: string, from: number, value: number, to: number }} Value one `name = value`:
 *   where it begins, where its value begins, and where that ends
 * @typedef {{ tag: string, from: number, to: number, values: Value[] }} Section `tag` without its
 *   brackets ("" for what stands before the first); `to` is where its last value ends
 */

/**
 * Where the string that begins at `at` ends.
 * @param {string} text
 * @param {number} at
 */
function afterString(text, at) {
  let end = at + 1;
  while (end < text.length && text[end] !== '"') end += text[end] === "\\" ? 2 : 1;
  return end + 1;
}

/**
 * From `at` on, the end of a value: of its line, unless a bracket or a string is still open.
 * @param {string} text
 * @param {number} at
 */
function afterValue(text, at, last = "\n") {
  let open = 0;
  let end = at;
  while (end < text.length) {
    const c = text.charAt(end);
    if (c === '"') {
      end = afterString(text, end);
      continue;
    }
    if (open === 0 && c === last) return end;
    if ("([{".includes(c)) open++;
    else if (")]}".includes(c)) open--;
    end++;
  }
  return end;
}

/**
 * @param {string} text
 * @returns {Section[]}
 */
export function sections(text) {
  let section = /** @type {Section} */ ({ tag: "", from: 0, to: 0, values: [] });
  const all = [section];
  let at = 0;
  while (at < text.length) {
    const c = text.charAt(at);
    if (/\s/.test(c)) at++;
    else if (c === ";") at = afterValue(text, at);
    else if (c === "[") {
      const end = afterValue(text, at + 1, "]");
      section = { tag: text.slice(at + 1, end), from: at, to: end + 1, values: [] };
      all.push(section);
      at = end + 1;
    } else {
      const equals = text.indexOf("=", c === '"' ? afterString(text, at) : at);
      if (equals < 0) break;
      const value =
        equals + 1 + (/^[ \t]*/.exec(text.slice(equals + 1, equals + 20))?.[0].length ?? 0);
      const to = afterValue(text, value);
      const name = text
        .slice(at, equals)
        .trim()
        .replace(/^"(.*)"$/, "$1");
      section.values.push({ name, from: at, value, to });
      section.to = to;
      at = to;
    }
  }
  return all;
}

/**
 * What a tag says: `node name="Hero" parent="."` is `{ name: '"Hero"', parent: '"."' }`.
 * @param {string} tag
 */
export function fields(tag) {
  /** @type {Record<string, string>} */
  const out = {};
  let at = tag.indexOf(" ");
  while (at >= 0 && at < tag.length) {
    const equals = tag.indexOf("=", at);
    if (equals < 0) break;
    const to = afterValue(tag, equals + 1, " ");
    out[tag.slice(at, equals).trim()] = tag.slice(equals + 1, to).trim();
    at = to;
  }
  return out;
}

/**
 * The words of a string as Godot writes one: `"a \"b\""`. Nothing for any other value.
 * @param {string | undefined} value
 */
export function words(value) {
  const inside = /^&?"([\s\S]*)"$/.exec(value ?? "")?.[1];
  return inside?.replace(/\\([\s\S])/g, (_, c) => (c === "n" ? "\n" : c === "t" ? "\t" : c));
}

/**
 * The text of a value in a section, by its tag and name.
 * @param {string} text
 * @param {string} tag
 * @param {string} name
 */
export function textOf(text, tag, name) {
  for (const section of sections(text)) {
    if (section.tag !== tag) continue;
    const found = section.values.find((v) => v.name === name);
    if (found) return text.slice(found.value, found.to);
  }
  return undefined;
}

/**
 * The same text with these values in a section, which is added when it isn't there.
 * @param {string} text
 * @param {string} tag
 * @param {Record<string, string>} values
 */
export function withValues(text, tag, values) {
  let out = text;
  for (const [name, value] of Object.entries(values)) {
    const section = sections(out).find((s) => s.tag === tag);
    if (!section) {
      out = `${out.trimEnd()}\n\n[${tag}]\n\n${name}=${value}\n`;
      continue;
    }
    const old = section.values.find((v) => v.name === name);
    out = old
      ? `${out.slice(0, old.value)}${value}${out.slice(old.to)}`
      : `${out.slice(0, section.to)}\n${name}=${value}${out.slice(section.to)}`;
  }
  return out;
}
