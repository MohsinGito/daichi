//! What goes into a task's session when the user acts on the task from Daichi.

/// What Continue types into a stopped session.
pub const CONTINUE: &str = "Continue where you left off.";

/// Who is talking: the user, or the agent running the release for them (`drive.md`).
fn who(for_user: bool) -> &'static str {
    if for_user {
        "The agent running this release for the user"
    } else {
        "The user"
    }
}

/// The user (or the agent running the release `for_user`) unblocked the task, with their `answer`
/// when they gave one.
#[must_use]
pub fn unblocked(blockers: &[String], answer: &str, for_user: bool) -> String {
    let list = blockers
        .iter()
        .map(|b| format!("- {b}"))
        .collect::<Vec<_>>()
        .join("\n");
    let answer = answer.trim();
    let who = who(for_user);
    if answer.is_empty() {
        format!(
            "{who} says they fixed what blocked this task:\n{list}\n\nCheck the fix is in place and finish what it held back, then run `daichi done`. If you can't see the fix, don't search for it or guess: record the blocker again with `daichi task block` and end."
        )
    } else {
        format!(
            "{who} answered what blocked this task:\n{list}\n\nTheir answer: {answer}\n\nFinish what it held back, then run `daichi done`."
        )
    }
}

/// The user (or the agent running the release `for_user`) commented on the task.
#[must_use]
pub fn task_comment(text: &str, for_user: bool) -> String {
    if for_user {
        format!("{} says: {text}", who(true))
    } else {
        format!("Comment on the task: {text}")
    }
}
