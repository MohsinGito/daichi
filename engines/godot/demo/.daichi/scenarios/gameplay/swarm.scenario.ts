export const name = "In the middle of the swarm";
export const description =
  "A round that has gone on for a while: creeps everywhere, and it is getting hot.";
export const quickJump = true;
export const inputs = {
  seconds: { type: "number", label: "Seconds played", default: 60, min: 0, max: 200 },
  score: { type: "number", label: "Score", default: 84 },
  creeps: { type: "number", label: "Creeps", default: 9, max: 60 },
};
export const events = {
  more: {
    name: "Send more creeps",
    inputs: { creeps: { type: "number", label: "How many", default: 5 } },
  },
};
