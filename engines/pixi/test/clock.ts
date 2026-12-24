/** JS: how many milliseconds a game's ticker has given it. `ticker` is JS too. */
export const clock = (ticker: string) => `(() => {
  const ticker = ${ticker};
  if (ticker.__ms === undefined) {
    ticker.__ms = 0;
    ticker.add((now) => { ticker.__ms += now.deltaMS; });
  }
  return ticker.__ms;
})()`;
