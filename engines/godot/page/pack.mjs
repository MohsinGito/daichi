// Godot's own container for a game's files (`.pck`, its format 2: every Godot 4 reads it).

const WHOLE = 16;
const padding = (/** @type {number} */ size) => (WHOLE - (size % WHOLE)) % WHOLE;

/** @param {number[]} values */
function numbers(...values) {
  const out = Buffer.alloc(values.length * 4);
  values.forEach((value, i) => {
    out.writeUInt32LE(value, i * 4);
  });
  return out;
}

/** @param {number} value */
function long(value) {
  const out = Buffer.alloc(8);
  out.writeBigUInt64LE(BigInt(value));
  return out;
}

/**
 * The pieces of a pack, one after the other.
 * @param {Iterable<[path: string, bytes: Buffer]>} files by their path in the project
 */
export function packed(files) {
  /** @type {Buffer[]} */
  const list = [];
  /** @type {Buffer[]} */
  const data = [];
  let at = 0;
  for (const [path, bytes] of files) {
    const name = Buffer.from(`res://${path}`);
    const fill = Buffer.alloc((4 - (name.length % 4)) % 4);
    // Where it is, how long, no checksum, nothing special about it.
    list.push(numbers(name.length + fill.length), name, fill, long(at), long(bytes.length));
    list.push(Buffer.alloc(16), numbers(0));
    data.push(bytes, Buffer.alloc(padding(bytes.length)));
    at += bytes.length + padding(bytes.length);
  }
  const directory = Buffer.concat([numbers(data.length / 2), ...list]);
  const head = 24 + 8 + 64 + directory.length;
  return [
    // "GDPC", the format, made with 4.0.0, and that places are counted from the pack's beginning.
    numbers(0x43504447, 2, 4, 0, 0, 2),
    long(head + padding(head)),
    Buffer.alloc(64),
    directory,
    Buffer.alloc(padding(head)),
    ...data,
  ];
}
