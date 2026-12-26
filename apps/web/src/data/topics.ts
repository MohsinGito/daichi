import { replaceEqualDeep } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useSyncExternalStore } from "react";
import { core } from "./core";

interface TopicEntry {
  data: unknown;
  /** What {@link useTopicPick} takes out of the data, by its `pick`, and the data it was taken from. */
  picked: Map<unknown, { from: unknown; value: unknown }>;
  error: string | undefined;
  /** Components reading this topic. */
  refs: number;
  unsubscribe: (() => void) | undefined;
  listeners: Set<() => void>;
  /** Pending release timer, so a quick unmount/mount (tab switch) keeps the subscription. */
  release: ReturnType<typeof setTimeout> | undefined;
}

/** Keep a topic's subscription this long after its last reader unmounts. */
const LINGER_MS = 15_000;
/** Closed topics whose last state is kept for an instant return; older ones are dropped. */
const KEEP_CLOSED = 24;
const entries = new Map<string, TopicEntry>();
/** Closed topics, oldest first. */
const closed = new Set<string>();

function entry(topic: string): TopicEntry {
  let e = entries.get(topic);
  if (!e) {
    e = {
      data: undefined,
      picked: new Map(),
      error: undefined,
      refs: 0,
      unsubscribe: undefined,
      listeners: new Set(),
      release: undefined,
    };
    entries.set(topic, e);
  }
  return e;
}

/** Keeps a topic subscribed, `listener` called on every push; the returned function lets go. */
export function retain(topic: string, listener: () => void): () => void {
  const e = entry(topic);
  e.listeners.add(listener);
  e.refs += 1;
  closed.delete(topic);
  clearTimeout(e.release);
  e.release = undefined;
  if (!e.unsubscribe) {
    e.unsubscribe = core.subscribe(topic, (data, error) => {
      // Each push is the topic's whole state: the parts that didn't change stay the same objects,
      // so only what shows a change draws again.
      e.data = error ? e.data : replaceEqualDeep(e.data, data);
      e.error = error;
      if (error) {
        // The core ends a subscription that fails; drop ours too, or a later reader would wait
        // on it forever instead of subscribing again.
        e.unsubscribe?.();
        e.unsubscribe = undefined;
      }
      for (const l of e.listeners) l();
    });
  }
  return () => {
    e.listeners.delete(listener);
    e.refs -= 1;
    if (e.refs === 0) {
      e.release = setTimeout(() => {
        if (e.refs === 0) {
          e.unsubscribe?.();
          e.unsubscribe = undefined;
          // A closed session's transcript is big and rarely reopened: its state goes too, and
          // the next reader subscribes and gets it fresh. Other parts stay for an instant return,
          // the last few only, so opening many things (characters, boards) doesn't pile them up.
          if (topic.includes("/session/")) entries.delete(topic);
          else closed.add(topic);
          for (const old of closed) {
            if (closed.size <= KEEP_CLOSED) break;
            closed.delete(old);
            if (entries.get(old)?.refs === 0) entries.delete(old);
          }
        }
      }, LINGER_MS);
    }
  };
}

const noop = () => () => {};

/** A topic's latest state. */
export const stateOf = (topic: string): unknown => entries.get(topic)?.data;

/** What `pick` takes out of a topic's latest state: the same object until that changes. */
export function pickedOf<T, P>(topic: string, pick: (data: T) => P): P | undefined {
  const e = entries.get(topic);
  if (!e || e.data === undefined) return undefined;
  const last = e.picked.get(pick);
  if (last && last.from === e.data) return last.value as P;
  const value = replaceEqualDeep(last?.value, pick(e.data as T));
  e.picked.set(pick, { from: e.data, value });
  return value;
}

/**
 * Reads a topic's latest state and re-renders when it changes. Two components reading the same
 * topic share one subscription. Pass `null` to read nothing.
 */
export function useTopic<T>(topic: string | null): T | undefined {
  return useSyncExternalStore(topic ? (notify) => retain(topic, notify) : noop, () =>
    topic ? (stateOf(topic) as T | undefined) : undefined,
  );
}

/**
 * Reads only what `pick` takes out of a topic, and re-renders only when that changes: for a
 * view that shows a little of a topic that changes all the time. `pick` is a fixed function
 * (not made in the render): what it took is kept by it.
 */
export function useTopicPick<T, P>(topic: string | null, pick: (data: T) => P): P | undefined {
  return useSyncExternalStore(topic ? (notify) => retain(topic, notify) : noop, () =>
    topic ? pickedOf(topic, pick) : undefined,
  );
}

/**
 * Runs `onPush` now and on every push of a topic, one that changed nothing in it too: for asking
 * again about what the topic only stands for (a content file's text isn't in `content`). It draws
 * nothing itself.
 */
export function useTopicPush(topic: string | null, onPush: () => void): void {
  const push = useEffectEvent(onPush);
  useEffect(() => {
    push();
    return topic ? retain(topic, () => push()) : undefined;
  }, [topic]);
}
