/**
 * Pictures of the running game: at full size for Studio, small for a Scenario's tile (doc 29), so
 * that Daichi never starts a second copy of the game just for a picture.
 */
import { clock } from "./head";
import type { Running } from "./running";

/** The longest side of a tile's picture (px), also enough for the loading placeholder. */
export const TILE = 480;
/** Longest wait for the game's next frame. */
const WAIT_MS = 2000;

/** A PNG data URL of the game now, its longest side at most `longest`; nothing when it can't be read. */
export async function picture(running: Running, longest?: number): Promise<string | undefined> {
  const { hooks } = running;
  if (hooks.picture) {
    const png = await running.ask("picture");
    if (!png || !longest) return png;
    const image = new Image();
    image.src = png;
    await image.decode();
    return shrunk(image, image.naturalWidth, image.naturalHeight, longest);
  }
  const { canvas } = running;
  if (!canvas) return undefined;
  const read = () =>
    longest ? shrunk(canvas, canvas.width, canvas.height, longest) : canvas.toDataURL("image/png");
  try {
    if (!clock.held) return await afterFrame(read);
    if (!hooks.draw) {
      const seen = afterFrame(read);
      void clock.step(0);
      return await seen;
    }
    hooks.draw();
    return read();
  } catch (error) {
    // One drawn with a picture from another site can't be read.
    console.warn("[daichi] couldn't picture the game", error);
    return undefined;
  }
}

/** Reads the canvas right after the game drew on it: WebGL clears it before the next frame. */
function afterFrame(read: () => string | undefined): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    const end = (value: () => string | undefined) => {
      off();
      clock.real.clearTimeout(late);
      try {
        resolve(value());
      } catch (error) {
        reject(error);
      }
    };
    const off = clock.after(() => end(read));
    const late = clock.real.setTimeout(() => end(() => undefined), WAIT_MS);
  });
}

function shrunk(
  from: CanvasImageSource,
  width: number,
  height: number,
  longest: number,
): string | undefined {
  if (!width || !height) return undefined;
  const scale = Math.min(1, longest / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d")?.drawImage(from, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}
