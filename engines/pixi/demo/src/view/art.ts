/** The pictures, the colours and the letters, for whoever draws. */
import { Assets, type TextStyleOptions, type Texture } from "pixi.js";

const NAMES = [
  "bat",
  "beetle",
  "burrow",
  "ferns",
  "glowcap",
  "ground",
  "heart",
  "log",
  "moon",
  "puff",
  "stone",
  "woods-far",
  "woods-mid",
  "woods-near",
] as const;
export type ArtName = (typeof NAMES)[number];

export let art: Record<ArtName, Texture>;

/** SVGs are drawn into textures at twice their size, so they stay sharp on a phone. */
export async function loadArt(): Promise<void> {
  const files = NAMES.map((alias) => ({
    alias,
    src: `${import.meta.env.BASE_URL}art/${alias}.svg`,
    data: { resolution: 2 },
  }));
  art = await Assets.load<typeof art>(files);
}

export const COLOR = {
  ink: 0x2b1a14,
  paper: 0xf6e3bd,
  glow: 0xffd95e,
  moss: 0x7d9a24,
  night: 0x14183a,
};

/** What all letters share. How big they are stands at each text, where the user can change it. */
export const letters: TextStyleOptions = {
  fontFamily: ["Trebuchet MS", "Verdana", "sans-serif"],
  fontWeight: "bold",
  fill: COLOR.paper,
  stroke: { color: COLOR.ink, width: 6, join: "round" },
};
