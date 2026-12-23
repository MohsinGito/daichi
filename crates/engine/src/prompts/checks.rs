//! What Daichi types into a session when the game's build failed after its `daichi done`.

use super::problem_list;

/// The build failed after the agent's changes. A release task's build also hears how to leave
/// what only the user can fix (`task`: its id). `beside`: the tasks other agents are building in
/// the same folder now, whose half-done files may be what fails.
#[must_use]
pub fn fix(problems: &[String], task: Option<&str>, beside: &[String]) -> String {
    let block = task.map_or_else(String::new, |id| {
        format!(
            " What only the user can fix, record with `daichi task block {id} \"<what>\" --fix \"<what the user does>\"` (a decision: add `--suggest \"<your answer and what it is based on>\"`) and leave."
        )
    });
    let others = if beside.is_empty() {
        String::new()
    } else {
        format!(
            " Other agents are building in the same folder now ({}): when what fails is in files only they are changing, leave it to them, wait and run `daichi check --gate` again until it passes, then `daichi done`.",
            beside.join(", ")
        )
    };
    format!(
        "Daichi ran the game's build after your changes and it failed:\n{}\n\nFix it, then run `daichi done`. `daichi check --gate` runs the build again.{others}{block}",
        problem_list(problems)
    )
}

/// The build failed and the context is long: write a handoff note for a fresh session.
#[must_use]
pub fn handoff_ask(problems: &[String], session: &str) -> String {
    format!(
        "Daichi ran the game's build after your changes and it failed:\n{}\n\nYour context is long. Write a short handoff note (what's done, what's left, this failure) to `.daichi/local/sessions/{session}/handoff.md`, then run `daichi handoff`. A fresh session goes on from it.",
        problem_list(problems)
    )
}

/// The user spoke while the build ran: their words, with any problems under them.
#[must_use]
pub fn queued(words: &str, problems: &[String]) -> String {
    if problems.is_empty() {
        return words.to_owned();
    }
    format!(
        "{words}\n\nDaichi also ran the game's build after your changes and it failed:\n{}\nFix this too, then run `daichi done`.",
        problem_list(problems)
    )
}
