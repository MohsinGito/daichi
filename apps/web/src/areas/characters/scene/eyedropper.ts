/** Pictures read so far, by URL (the eyedropper reads the same few on every move). */
const loaded = new Map<string, Promise<HTMLImageElement>>();

function load(url: string): Promise<HTMLImageElement> {
  let img = loaded.get(url);
  if (!img) {
    if (loaded.size > 40) loaded.clear();
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.src = url;
    img = el.decode().then(() => el);
    img.catch(() => loaded.delete(url));
    loaded.set(url, img);
  }
  return img;
}

let one: CanvasRenderingContext2D | null = null;

/**
 * The colour at a spot of a picture (0–1 across and down) as `#rrggbb`: an image by its URL, or a
 * canvas as painted so far. `null` where the picture is clear or can't be read.
 */
export async function pixelAt(
  from: string | HTMLCanvasElement,
  u: number,
  v: number,
): Promise<string | null> {
  try {
    const source = typeof from === "string" ? await load(from) : from;
    const [w, h] =
      source instanceof HTMLImageElement
        ? [source.naturalWidth, source.naturalHeight]
        : [source.width, source.height];
    if (!one) {
      const c = document.createElement("canvas");
      c.width = 1;
      c.height = 1;
      one = c.getContext("2d", { willReadFrequently: true });
    }
    if (!one) return null;
    const at = (t: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(t * n)));
    one.clearRect(0, 0, 1, 1);
    one.drawImage(source, at(u, w), at(v, h), 1, 1, 0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = one.getImageData(0, 0, 1, 1).data;
    if (a < 128) return null;
    return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
  } catch {
    return null;
  }
}
