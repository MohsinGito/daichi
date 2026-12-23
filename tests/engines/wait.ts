/** Small waits the whole test shares. */

export const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Asks until `ask` answers something truthy; `undefined` when `ms` passed first. */
export async function until<T>(
  ask: () => T | Promise<T>,
  ms: number,
  every = 25,
): Promise<NonNullable<T> | undefined> {
  const end = performance.now() + ms;
  for (;;) {
    const answer = await ask();
    if (answer) return answer;
    if (performance.now() > end) return undefined;
    await sleep(every);
  }
}
