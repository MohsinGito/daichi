import { useEffect, useMemo, useState } from "react";
import { useItems, useProjectId } from "@/data/project";
import { useRpc } from "@/data/queries";
import { fileUrl } from "@/lib/core";

/**
 * The game's sounds for sound beats (doc 19, beats): each sound the game knows (an event in
 * `audio/events.json`, or one its code loads), with the first clip file the index finds for it,
 * so the beat panel can play it and the timeline can draw its wave.
 */

export interface GameSound {
  id: string;
  /** The clip's URL, when the index found its file. */
  url: string | null;
}

const clean = (p: string) => p.replace(/^\.?\/+/, "");

export function useSounds(): GameSound[] | undefined {
  const project = useProjectId();
  const items = useItems("sound");
  const assets = useRpc("index.assets", project ? { project } : null);
  const refs = useRpc("index.refs", project ? { project, kind: "asset" } : null);
  return useMemo(() => {
    if (!items) return undefined;
    const audio = (assets.data ?? []).filter((a) => a.kind === "audio");
    const out = new Map<string, GameSound>();
    for (const item of items) {
      // A `*` id is a pattern (a pack, or a key built at run time), not one sound.
      if (out.has(item.id) || item.id.includes("*")) continue;
      const use = (refs.data ?? []).find((u) => u.fromRef === item.ref);
      const file = use ? clean(use.toRef.slice("asset:".length)) : null;
      const found = file ? audio.find((a) => a.path === file || a.path.endsWith(`/${file}`)) : null;
      out.set(item.id, {
        id: item.id,
        url: found && project ? fileUrl(project, found.path) : null,
      });
    }
    return [...out.values()].sort((a, b) => a.id.localeCompare(b.id));
  }, [items, assets.data, refs.data, project]);
}

/** A sound's loudness over its length: the biggest swing in each of `peaks.length` slices, 0..1. */
export interface Wave {
  seconds: number;
  peaks: Float32Array;
}

const SLICES = 240;
const waves = new Map<string, Promise<Wave | null>>();

/** Reads and measures a clip once per URL. */
function loadWave(url: string): Promise<Wave | null> {
  let hit = waves.get(url);
  if (!hit) {
    hit = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
      .then((buf) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(buf))
      .then((audio) => {
        const data = audio.getChannelData(0);
        const peaks = new Float32Array(SLICES);
        const per = Math.max(1, Math.floor(data.length / SLICES));
        let top = 0;
        for (let i = 0; i < SLICES; i++) {
          let m = 0;
          const end = Math.min(data.length, (i + 1) * per);
          for (let k = i * per; k < end; k++) m = Math.max(m, Math.abs(data[k] ?? 0));
          peaks[i] = m;
          top = Math.max(top, m);
        }
        if (top > 0) for (let i = 0; i < SLICES; i++) peaks[i] = (peaks[i] ?? 0) / top;
        return { seconds: audio.duration, peaks };
      })
      .catch(() => null);
    waves.set(url, hit);
  }
  return hit;
}

/** The clip's wave, once read (null without a clip or while reading). */
export function useWave(url: string | null): Wave | null {
  const [wave, setWave] = useState<{ url: string; wave: Wave | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    let on = true;
    void loadWave(url).then((w) => {
      if (on) setWave({ url, wave: w });
    });
    return () => {
      on = false;
    };
  }, [url]);
  return wave && wave.url === url ? wave.wave : null;
}

/** Plays a clip once (one at a time: a new one stops the last). */
let playing: HTMLAudioElement | null = null;
export function playSound(url: string): void {
  playing?.pause();
  playing = new Audio(url);
  void playing.play().catch(() => {});
}
