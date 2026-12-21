#!/bin/sh
# A fake Claude Code for the testing test (never a real paid CLI). Each turn logs the message it
# got to `.fake-log` and answers with `daichi done`. Asked to plan a run, it writes three tests;
# asked to play one, it saves a problem for the second test only (and plays on while `.hold`
# is there); asked to plan the fixes, it sorts each problem a bug in one fix; asked to make a fix,
# it marks each problem it was given fixed.
log="$PWD/.fake-transcript.jsonl"
turn() {
  printf '{"type":"assistant","message":{"id":"m%s","usage":{"input_tokens":1000,"output_tokens":500},"content":[{"type":"text","text":"Testing."}]}}\n' "$n" >> "$log"
  printf '=== turn %s\n%s\n' "$n" "$1" >> "$PWD/.fake-log"
  case "$1" in
    *"Make one fix from the fix plan"*)
      for f in $(printf '%s' "$1" | grep -o '\.daichi/tests/[0-9-]*/found/[a-z0-9-]*\.md' | sort -u); do
        sed 's/^status: open$/status: fixed/' "$f" > "$f.new" && mv "$f.new" "$f"
      done
      ;;
    *"Plan the fixes for what testing found"*)
      run=$(printf '%s' "$1" | grep -o '\.daichi/tests/[0-9-]*' | head -1)
      for f in $(printf '%s' "$1" | grep -o '\.daichi/tests/[0-9-]*/found/[a-z0-9-]*\.md' | sort -u); do
        sed -e '/^status: open$/a\
sorted: bug\
why: The plan says coins never go below zero.\
fix: 01-coins' "$f" > "$f.new" && mv "$f.new" "$f"
      done
      mkdir -p "$run/fixes"
      printf -- '---\ntitle: Coins never go below zero\nfollows: Shop\nretest: 02-shop\n---\nCheck the price before buying.\n' > "$run/fixes/01-coins.md"
      ;;
    *"Play one test of this game"*)
      test=$(printf '%s' "$1" | grep -o '\.daichi/tests/[0-9-]*/tests/[a-z0-9-]*\.md' | head -1)
      id=$(basename "$test" .md)
      run=$(dirname "$(dirname "$test")")
      while [ -f "$PWD/.hold" ]; do sleep 0.1; done
      sleep 0.3
      if [ "$id" = "02-shop" ]; then
        mkdir -p "$run/found"
        printf -- '---\ntitle: Coins go below zero\ntest: %s\nstatus: open\n---\nIt let me buy with too few coins.\n\n## Steps\n1. Open the shop.\n' "$id" > "$run/found/$id-1.md"
      fi
      ;;
    *"Plan a test run of this game"*)
      run=$(printf '%s' "$1" | grep -o '\.daichi/tests/[0-9-]*' | head -1)
      mkdir -p "$run/tests"
      printf -- '---\ntitle: First minutes\ngoal: First-time player\n---\nPlay the start.\n' > "$run/tests/01-start.md"
      printf -- '---\ntitle: The shop\ngoal: Bugs\n---\nBuy things.\n' > "$run/tests/02-shop.md"
      printf -- '---\ntitle: Small phone\ngoal: Looks\n---\nLook at every screen.\n' > "$run/tests/03-looks.md"
      ;;
  esac
}
STOP='{"kind":"stop","payload":{"last_assistant_message":"Done."}}'

# Like the real CLI in its terminal: the first message is the last argument; later ones are
# typed in as a bracketed paste ending in ESC[201~ and Enter. Hooks go to $DAICHI_HOOKS.
hook() { printf '%s\n' "$1" >> "$DAICHI_HOOKS"; }
for last; do :; done
# Like the real CLI: Daichi's brief rides in --append-system-prompt and the first message is only
# the session's title (doc 31); a fake reads them as one.
sys=""; prev=""
for a; do [ "$prev" = "--append-system-prompt" ] && sys="$a"; prev="$a"; done
[ -n "$sys" ] && last="$sys

$last"
n=1
hook "{\"kind\":\"start\",\"payload\":{\"session_id\":\"fake-testing-$$\",\"transcript_path\":\"$log\"}}"
turn "$last"
printf done > "$(dirname "$DAICHI_HOOKS")/ending"; hook "$STOP"
while IFS= read -r line; do :; done
