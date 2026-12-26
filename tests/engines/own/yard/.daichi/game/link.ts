/** Yard's side: its Scenarios and Actions by id, its numbers, and what is worth watching. */
import { watch } from "@daichi/kit";
import type { JsonObject } from "@daichi/runtime/content/json";
import { connect, type Paper } from "../engine/link";

interface State {
  score: number;
  coins: number;
}

const scenarios: Record<string, (paper: Paper, inputs: JsonObject) => Promise<unknown>> = {
  coin: (paper, { score }) => paper.ask("quiet", score),
};
const actions: typeof scenarios = {
  "give-coins": async (paper, { amount }) => `${await paper.ask("give", amount)} coins`,
};

connect((paper) => {
  const state = () => paper.ask<State>("state");
  watch({
    score: async () => (await state()).score,
    coins: async () => (await state()).coins,
  });
  const run = (list: typeof scenarios, id: string, inputs: JsonObject) => {
    if (!list[id]) throw new Error(`Yard has no "${id}"`);
    return list[id](paper, inputs);
  };
  return {
    game: paper,
    scenario: (id, inputs) => run(scenarios, id, inputs),
    action: (id, inputs) => run(actions, id, inputs),
    config: (_, values) => paper.ask("tune", values),
  };
});
