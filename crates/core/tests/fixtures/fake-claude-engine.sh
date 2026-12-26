#!/bin/sh
# A fake Claude Code for "Teach it" (never a real paid CLI): one turn, in which it writes what it
# was asked to `.teach-brief.txt` and an engine's folder with one Scenario beside it. Hooks go to
# $DAICHI_HOOKS, as the real CLI's do.
hook() { printf '%s\n' "$1" >> "$DAICHI_HOOKS"; }
hook '{"kind":"start","payload":{"session_id":"fake-engine"}}'
printf '%s\n' "$@" > .teach-brief.txt
mkdir -p .daichi/engine/link .daichi/scenarios/gameplay
cat > .daichi/scenarios/gameplay/boss.scenario.ts <<'J'
export const name = "Boss fight";
export async function run() {}
J
echo '// joins' > .daichi/engine/link/index.ts
echo '{ "id": "odd", "label": "Odd Engine", "can": ["pause", "scenario"] }' > .daichi/engine/engine.json
printf done > "$(dirname "$DAICHI_HOOKS")/ending"
hook '{"kind":"stop","payload":{"last_assistant_message":"Pause and Scenarios work. Open Boss fight first."}}'
while IFS= read -r line; do :; done
