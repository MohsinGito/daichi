//! The gate: the game's own typecheck, tests and build, from `project.json`.

use std::io::Read;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use daichi_project::Project;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::{CheckKind, CheckReport, CheckStatus, Issue, Severity, elapsed_ms, ran_at};

/// Lines of output kept per failing step.
const TAIL_LINES: usize = 40;

/// One gate command's result.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GateStep {
    pub cmd: String,
    pub ok: bool,
    pub exit_code: Option<i32>,
    pub duration_ms: u32,
    /// The last lines of output (stdout and stderr), for failures.
    pub tail: String,
    pub timed_out: bool,
}

pub(crate) fn shell(cmd: &str) -> Command {
    #[cfg(windows)]
    let c = {
        let mut c = Command::new("cmd");
        // As it is written: `arg` would put a \ before its quotes, which cmd doesn't take away.
        std::os::windows::process::CommandExt::raw_arg(&mut c, format!("/S /C \"{cmd}\""));
        c
    };
    #[cfg(not(windows))]
    let c = {
        let mut c = Command::new("sh");
        c.args(["-c", cmd]);
        c
    };
    c
}

/// Runs one command in the project root, killing it after `timeout`.
pub(crate) fn run_step(project: &Project, cmd: &str, timeout: Duration) -> GateStep {
    let started = Instant::now();
    let mut command = shell(&format!("{cmd} 2>&1"));
    crate::util::game_env(&mut command);
    let child = command
        .current_dir(project.root())
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .env("CI", "1")
        .env("FORCE_COLOR", "0")
        .spawn();
    let mut child = match child {
        Ok(c) => c,
        Err(err) => {
            return GateStep {
                cmd: cmd.to_owned(),
                ok: false,
                exit_code: None,
                duration_ms: elapsed_ms(started),
                tail: format!("failed to start: {err}"),
                timed_out: false,
            };
        }
    };
    let mut stdout = child.stdout.take();
    let reader = std::thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(out) = stdout.as_mut() {
            let _ = out.read_to_end(&mut buf);
        }
        buf
    });
    let mut timed_out = false;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Some(status),
            Ok(None) if started.elapsed() > timeout => {
                timed_out = true;
                let _ = child.kill();
                break child.wait().ok();
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(25)),
            Err(_) => break None,
        }
    };
    let output = String::from_utf8_lossy(&reader.join().unwrap_or_default()).into_owned();
    let ok = !timed_out && status.is_some_and(|s| s.success());
    let lines: Vec<&str> = output.lines().collect();
    let tail = if ok {
        String::new()
    } else {
        lines[lines.len().saturating_sub(TAIL_LINES)..].join("\n")
    };
    GateStep {
        cmd: cmd.to_owned(),
        ok,
        exit_code: status.and_then(|s| s.code()),
        duration_ms: elapsed_ms(started),
        tail,
        timed_out,
    }
}

/// Runs every gate command in order and stops at the first failure.
#[must_use]
pub fn run(project: &Project, timeout: Duration) -> CheckReport {
    let started = Instant::now();
    let commands = project.config.gate.clone();
    if commands.is_empty() {
        return CheckReport {
            kind: CheckKind::Gate,
            status: CheckStatus::Skip,
            summary: "No gate commands in project.json".into(),
            issues: Vec::new(),
            duration_ms: 0,
            ran_at: ran_at(),
            steps: Vec::new(),
        };
    }
    let mut steps = Vec::new();
    let mut issues = Vec::new();
    for cmd in &commands {
        let step = run_step(project, cmd, timeout);
        let failed = !step.ok;
        if failed {
            let why = if step.timed_out {
                format!("timed out after {}s", timeout.as_secs())
            } else {
                step.exit_code
                    .map_or_else(|| "was killed".to_owned(), |c| format!("exited with {c}"))
            };
            issues.push(Issue {
                severity: Severity::Error,
                code: "gate.failed".into(),
                message: format!("`{cmd}` {why}"),
                ..Issue::default()
            });
        }
        steps.push(step);
        if failed {
            break;
        }
    }
    let passed = steps.iter().filter(|s| s.ok).count();
    let (status, summary) = if issues.is_empty() {
        (
            CheckStatus::Pass,
            format!("{passed}/{} commands passed", commands.len()),
        )
    } else {
        (
            CheckStatus::Fail,
            format!(
                "Failed at `{}`",
                steps.last().map_or("", |s| s.cmd.as_str())
            ),
        )
    };
    CheckReport {
        kind: CheckKind::Gate,
        status,
        summary,
        issues,
        duration_ms: elapsed_ms(started),
        ran_at: ran_at(),
        steps,
    }
}
