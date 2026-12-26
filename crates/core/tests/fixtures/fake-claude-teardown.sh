#!/bin/sh
# A fake Claude Code for the teardown test (never a real paid CLI). It is Design's docs session: it
# writes the economy docs and a data mapping for the decoded app source, so Daichi must generate
# the data file from the tables itself when it runs `daichi done`.
turn() {
  src=$(grep -l '"kind": *"app"' .daichi/reference/*/source.json | head -n 1 | xargs dirname | xargs basename)
  mkdir -p docs/economy
  for f in currencies sources-sinks items; do
    printf -- '---\nstatus: decided\n---\n# %s\n\nAs the reference.\n\n**Ref:** table:%s/currencies\n' "$f" "$src" > "docs/economy/$f.md"
  done
  printf '{"area":"economy","outputs":[{"file":"src/economy/currencies.json","sql":"select id, name, cap from currencies"}]}\n' > ".daichi/reference/$src/mapping.json"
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
# What Daichi's prompt hook would add out of sight to a typed message (doc 31).
pending() {
  f=".daichi/local/sessions/$DAICHI_SESSION/context.pending"
  if [ -n "$DAICHI_SESSION" ] && [ -f "$f" ]; then printf '%s\n\n%s' "$1" "$(cat "$f")"; rm -f "$f"; else printf '%s' "$1"; fi
}
last=$(pending "$last")
n=1
hook '{"kind":"start","payload":{"session_id":"fake-teardown"}}'
turn "$last"
printf done > "$(dirname "$DAICHI_HOOKS")/ending"; hook "$STOP"
# Daichi's own notes come typed as one plain line instead, pointing at a note file for the rest
# (read like the real agent would).
buf=""
while IFS= read -r line; do
  case "$buf$line" in
    *"[200~"*) ;;
    *)
      msg="$line"
      note=$(printf '%s' "$line" | sed -n 's/.*`\(\.daichi\/local\/notes\/[^`]*\)`.*/\1/p')
      [ -n "$note" ] && [ -f "$note" ] && msg=$(cat "$note")
      n=$((n + 1))
      turn "$(pending "$msg")"
      printf done > "$(dirname "$DAICHI_HOOKS")/ending"; hook "$STOP"
      continue
      ;;
  esac
  buf="$buf$line
"
  case "$line" in
    *"[201~"*)
      n=$((n + 1))
      turn "$(pending "$buf")"
      printf done > "$(dirname "$DAICHI_HOOKS")/ending"; hook "$STOP"
      buf=""
      ;;
  esac
done
