#!/bin/sh
# A fake Claude Code for the Build fix test (never a real paid CLI). Its first answer misses the
# real cause (it fixes the plugin line only); after Daichi's rebuild nudges it with the error, it
# fixes the dependency line. Both turns run daichi done.
turn() {
  case "$1" in
    *"Daichi rebuilt"*)
      sed 's/compile /implementation /' android/app/build.gradle > android/app/build.gradle.new
      mv android/app/build.gradle.new android/app/build.gradle
      ;;
    *)
      printf '%s' "$1" > .fix-brief.txt
      sed 's/apply plugin: "com.android.aplication"/apply plugin: "com.android.application"/' \
        android/app/build.gradle > android/app/build.gradle.new
      mv android/app/build.gradle.new android/app/build.gradle
      ;;
  esac
}
STOP='{"kind":"stop","payload":{"last_assistant_message":"Fixed the Gradle config."}}'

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
hook '{"kind":"start","payload":{"session_id":"fake-build"}}'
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
