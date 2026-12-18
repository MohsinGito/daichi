/** A colour as a picker shows it: hue (0–360), then how strong and how bright (0–1). */
export interface Hsv {
  h: number;
  s: number;
  v: number;
}

/** `#rrggbb` in lowercase from a typed code (`#rgb`, `rrggbb`, with or without `#`), else `null`. */
export function parseHex(text: string): string | null {
  const t = text.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(t)) return `#${[...t].map((c) => c + c).join("")}`;
  return /^[0-9a-f]{6}$/.test(t) ? `#${t}` : null;
}

export function hexToHsv(hex: string): Hsv {
  const n = Number.parseInt((parseHex(hex) ?? "#000000").slice(1), 16);
  const r = (n >> 16) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: (h * 60 + 360) % 360, s: max === 0 ? 0 : d / max, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const part = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  const hex = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(part(5))}${hex(part(3))}${hex(part(1))}`;
}
