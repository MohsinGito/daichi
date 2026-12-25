import type { Json, JsonObject } from "@daichi/runtime/content/json";

type Holder = JsonObject | Json[];

const holds = (v: Json | undefined): v is Holder => typeof v === "object" && v !== null;

/** Makes `old` say what `now` says, and keeps every object in it: the game may hold any of them. */
export function putInto(old: Holder, now: Holder): void {
  const [to, from] = [old, now] as [JsonObject, JsonObject];
  if (Array.isArray(old) && Array.isArray(now)) old.length = now.length;
  for (const key of Object.keys(to)) if (!(key in from)) delete to[key];
  for (const [key, value] of Object.entries(from)) {
    const was = to[key];
    if (holds(was) && holds(value) && Array.isArray(was) === Array.isArray(value))
      putInto(was, value);
    else to[key] = structuredClone(value);
  }
}
