//! Antigravity (`agy`, Google's CLI), interactive: the real `agy` screen in the session's terminal,
//! as a coding agent. `agy` loads hooks, rules and skills from the `.agents/` folder of every
//! workspace folder, so the session folder is added to the workspace (`--add-dir`) with Daichi's
//! hooks in `.agents/hooks.json`: nothing goes in the game's own `.agents/` or in the user's
//! Antigravity settings. Permission rules go in `--settings` (this session only, never saved).
//! The hooks name the conversation and its transcript
//! (`~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl`), which the
//! runner tails for text, tools and tokens. It has no system-prompt flag, so the brief is an
//! always-on rule in the session's `.agents/rules/`. Its log carries tokens, not cost: cost is
//! not measured.

use std::path::{Path, PathBuf};

use serde_json::{Value, json};

use super::harness::{
    AgentEvent, CommandSpec, Harness, Launch, Role, TurnEnd, UpdatePlan, Usage, VersionSource,
    brew_package, clip, shell_line,
};

pub struct Antigravity;

const MAX_OUTPUT: usize = 2000;

/// The tools that write files (seen in `agy` 1.5.30), with the argument holding the path.
const WRITE_TOOLS: [(&str, &str); 2] = [("write_file", "Path"), ("edit_file", "Path")];

/// Claude-style rules (`Bash(git push:*)`) as `agy` command rules (`command(git push)`), which
/// match commands that start with the text. Rules for other tools are skipped.
fn command_rule(rule: &str) -> Option<String> {
    let inner = rule.strip_prefix("Bash(")?.strip_suffix(')')?;
    let inner = inner.strip_suffix(":*").unwrap_or(inner).trim();
    (!inner.is_empty()).then(|| format!("command({inner})"))
}

/// The session's `.agents/hooks.json`: Daichi's hooks, under one named entry. `PreToolUse` and
/// `PostToolUse` handlers sit under a tool matcher; the other events list handlers directly.
fn hooks_file(launch: &Launch) -> Option<Value> {
    let handler = |command: String| json!({ "type": "command", "command": command, "timeout": 10 });
    let mut hooks = serde_json::Map::new();
    if let Some(hook) = &launch.hook {
        for (event, kind) in [
            ("SessionStart", "start"),
            ("PreInvocation", "invocation"),
            ("Stop", "stop"),
        ] {
            let mut argv = hook.clone();
            argv.push(kind.into());
            hooks.insert(event.into(), json!([handler(shell_line(&argv))]));
        }
    }
    let mut pre_tool = Vec::new();
    if let Some(snapshot) = &launch.snapshot_hook {
        let names: Vec<&str> = WRITE_TOOLS.iter().map(|(name, _)| *name).collect();
        pre_tool.push(json!({
            "matcher": format!("^({})$", names.join("|")),
            "hooks": [handler(snapshot.clone())],
        }));
    }
    if !pre_tool.is_empty() {
        hooks.insert("PreToolUse".into(), Value::Array(pre_tool));
    }
    (!hooks.is_empty()).then(|| json!({ "daichi": hooks }))
}

/// The transcript writes each tool argument as JSON text (`"Path": "\"/a.ts\""`): decoded, so
/// `Path` is the path itself.
fn decoded_args(args: Option<&Value>) -> Value {
    match args {
        Some(Value::Object(map)) => Value::Object(
            map.iter()
                .map(|(k, v)| {
                    let v = v
                        .as_str()
                        .and_then(|s| serde_json::from_str::<Value>(s).ok())
                        .unwrap_or_else(|| v.clone());
                    (k.clone(), v)
                })
                .collect(),
        ),
        Some(v) => v.clone(),
        None => Value::Null,
    }
}

impl Harness for Antigravity {
    fn id(&self) -> &'static str {
        "antigravity"
    }

    fn label(&self) -> &'static str {
        "Antigravity"
    }

    fn binary(&self) -> &'static str {
        "agy"
    }

    fn roles(&self) -> &'static [Role] {
        &[Role::Coding]
    }

    /// Homebrew's copy updates with Homebrew (`agy update` is turned off there). Its install
    /// script's copy lists its newest version nowhere Daichi can read, so it updates itself.
    fn update_plan(&self, program: &Path) -> Option<UpdatePlan> {
        match brew_package(program)? {
            VersionSource::BrewCask(name) => Some(UpdatePlan {
                command: vec![
                    "brew".into(),
                    "upgrade".into(),
                    "--cask".into(),
                    name.clone(),
                ],
                source: VersionSource::BrewCask(name),
            }),
            _ => None,
        }
    }

    fn command(&self, launch: &Launch) -> CommandSpec {
        let dir = &launch.session_dir;
        let settings_path = dir.join("agy-settings.json");
        let rules = |list: &[String]| {
            list.iter()
                .filter_map(|r| command_rule(r))
                .collect::<Vec<_>>()
        };
        let settings = json!({
            "permissions": { "allow": rules(&launch.allow), "deny": rules(&launch.deny) },
        });
        let mut files = vec![(
            settings_path.clone(),
            serde_json::to_string_pretty(&settings).unwrap_or_default(),
        )];
        // Auto mode: it decides tool calls itself instead of stopping to ask the user.
        let mut args: Vec<String> = vec![
            "--mode".into(),
            "auto".into(),
            "--settings".into(),
            settings_path.display().to_string(),
        ];
        if let Some(hooks) = hooks_file(launch) {
            files.push((
                dir.join(".agents/hooks.json"),
                serde_json::to_string_pretty(&hooks).unwrap_or_default(),
            ));
        }
        // The guide is an always-on rule, which `agy` puts in its system prompt every turn: the
        // first message is only what the user (or the job) says, and an idle session waits.
        // `agy` finds no skills in Daichi's folder, so the guide lists them.
        let system = super::harness::with_skills(launch);
        if !system.is_empty() {
            files.push((
                dir.join(".agents/rules/daichi.md"),
                format!("---\ntrigger: always_on\n---\n\n{system}\n"),
            ));
        }
        // The session folder joins the workspace so `agy` finds its `.agents/` files.
        if files
            .iter()
            .any(|(p, _)| p.starts_with(dir.join(".agents")))
        {
            args.push("--add-dir".into());
            args.push(dir.display().to_string());
        }
        // Folders outside the workspace the agent reads (the user's dropped sources).
        for read in &launch.read_dirs {
            args.push("--add-dir".into());
            args.push(read.display().to_string());
        }
        if let Some(id) = &launch.resume {
            args.push("--conversation".into());
            args.push(id.clone());
        }
        if !launch.message.trim().is_empty() {
            // `-i` runs the prompt and keeps the screen open; it takes the next argument whole,
            // so a message starting with `-` is never read as a flag.
            args.push("-i".into());
            args.push(launch.message.clone());
        }
        CommandSpec {
            program: self.program(),
            args,
            env: Vec::new(),
            files,
        }
    }

    /// One step of the transcript: the user's input, the model's response (text, tool calls,
    /// tokens), or a tool's result, which is the step right after its call.
    fn parse_line(&self, line: &str) -> Vec<AgentEvent> {
        let Ok(v) = serde_json::from_str::<Value>(line) else {
            return Vec::new();
        };
        let step = v.get("step_index").and_then(Value::as_u64).unwrap_or(0);
        let s = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default();
        match s("type") {
            "PLANNER_RESPONSE" => {
                let n = |k: &str| v.get(k).and_then(Value::as_u64).unwrap_or(0);
                let mut out = vec![AgentEvent::Usage {
                    key: step.to_string(),
                    usage: Usage {
                        input: n("input_tokens"),
                        output: n("output_tokens"),
                        cache_read: n("cache_read_tokens"),
                        cache_write: 0,
                    },
                    cost: None,
                }];
                let text = s("content");
                if !text.trim().is_empty() {
                    out.push(AgentEvent::Text {
                        text: text.to_owned(),
                    });
                }
                let calls = v.get("tool_calls").and_then(Value::as_array);
                for (i, call) in calls.into_iter().flatten().enumerate() {
                    out.push(AgentEvent::Tool {
                        id: (step + 1 + i as u64).to_string(),
                        name: call
                            .get("name")
                            .and_then(Value::as_str)
                            .unwrap_or_default()
                            .to_owned(),
                        input: decoded_args(call.get("args")),
                    });
                }
                out
            }
            "GENERIC" => {
                let ok = s("status") != "ERROR"
                    && v.get("exit_code")
                        .and_then(Value::as_i64)
                        .is_none_or(|c| c == 0);
                let output = if ok || s("error").is_empty() {
                    s("content")
                } else {
                    s("error")
                };
                vec![AgentEvent::ToolResult {
                    id: step.to_string(),
                    ok,
                    output: clip(output, MAX_OUTPUT),
                }]
            }
            _ => Vec::new(),
        }
    }

    fn parse_hook(&self, kind: &str, payload: &Value) -> Vec<AgentEvent> {
        let str_of = |k: &str| {
            payload
                .get(k)
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(str::to_owned)
        };
        let mut out = Vec::new();
        if let Some(cli_session) = str_of("conversationId") {
            out.push(AgentEvent::Init {
                cli_session,
                model: str_of("modelName"),
            });
        }
        if let Some(path) = str_of("transcriptPath") {
            out.push(AgentEvent::Log { path: path.into() });
        }
        match kind {
            // The first model call of a turn: a message came in.
            "invocation" if payload.get("invocationNum").and_then(Value::as_u64) == Some(0) => {
                out.push(AgentEvent::Prompt);
            }
            "stop" if str_of("terminationReason").as_deref() == Some("USER_CANCELED") => {
                out.push(AgentEvent::Interrupted);
            }
            "stop" => out.push(AgentEvent::TurnEnd(TurnEnd {
                error: str_of("error"),
                ..TurnEnd::default()
            })),
            _ => {}
        }
        out
    }

    /// The conversation's folder (`brain/<id>/`: the transcript, the agent's artifacts) and its
    /// database (`conversations/<id>.db`) in Antigravity's data folder.
    fn conversation_files(&self, log: &Path, cli_session: &str) -> Vec<PathBuf> {
        let Some(brain) = log
            .ancestors()
            .find(|p| !cli_session.is_empty() && p.file_name().is_some_and(|n| n == cli_session))
        else {
            return Vec::new();
        };
        let mut out = vec![brain.to_path_buf()];
        if let Some(data) = brain.parent().and_then(Path::parent) {
            let db = data.join("conversations").join(format!("{cli_session}.db"));
            for suffix in ["", "-wal", "-shm"] {
                out.push(PathBuf::from(format!("{}{suffix}", db.display())));
            }
        }
        out
    }

    /// Not known whether a call is in the transcript before it runs: the pre-write hook
    /// snapshots instead.
    fn reports_writes_before(&self) -> bool {
        false
    }

    fn write_tools(&self) -> &'static [(&'static str, &'static str)] {
        &WRITE_TOOLS
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn launch() -> Launch {
        Launch {
            session_dir: "/p/.daichi/local/sessions/s1".into(),
            system: "# How Daichi works".into(),
            message: "# Task\nBuild it".into(),
            new_session: Some("u-1".into()),
            allow: vec!["Bash(daichi:*)".into(), "WebSearch".into()],
            deny: vec!["Bash(git push:*)".into(), "Read(./node_modules/**)".into()],
            hook: Some(vec!["/bin/daichi".into(), "session".into(), "hook".into()]),
            snapshot_hook: Some("daichi session snapshot".into()),
            read_dirs: vec!["/refs".into()],
            ..Launch::default()
        }
    }

    #[test]
    fn builds_a_command() {
        let spec = Antigravity.command(&launch());
        let dir = Path::new("/p/.daichi/local/sessions/s1");
        assert_eq!(
            spec.args,
            [
                "--mode",
                "auto",
                "--settings",
                &dir.join("agy-settings.json").display().to_string(),
                "--add-dir",
                "/p/.daichi/local/sessions/s1",
                "--add-dir",
                "/refs",
                "-i",
                "# Task\nBuild it",
            ]
        );
        let (_, rule) = spec
            .files
            .iter()
            .find(|(p, _)| p == &dir.join(".agents/rules/daichi.md"))
            .unwrap();
        assert_eq!(rule, "---\ntrigger: always_on\n---\n\n# How Daichi works\n");
        let file = |name: &str| -> Value {
            let (_, text) = spec
                .files
                .iter()
                .find(|(p, _)| p == &dir.join(name))
                .unwrap();
            serde_json::from_str(text).unwrap()
        };
        assert_eq!(
            file("agy-settings.json")["permissions"],
            json!({ "allow": ["command(daichi)"], "deny": ["command(git push)"] })
        );
        let hooks = file(".agents/hooks.json");
        assert_eq!(
            hooks["daichi"]["Stop"][0]["command"],
            "/bin/daichi session hook stop"
        );

        // Idle (no message yet): the guide as a rule, nothing sent.
        let idle = Antigravity.command(&Launch {
            message: String::new(),
            hook: None,
            ..launch()
        });
        assert!(!idle.args.contains(&"-i".to_owned()));
        assert!(
            idle.args
                .contains(&"/p/.daichi/local/sessions/s1".to_owned())
        );

        // Resumed: the conversation, and the message alone.
        let resumed = Antigravity.command(&Launch {
            resume: Some("c-1".into()),
            message: "more".into(),
            ..launch()
        });
        assert!(resumed.args.ends_with(&[
            "--conversation".into(),
            "c-1".into(),
            "-i".into(),
            "more".into()
        ]));
    }

    #[test]
    fn reads_the_transcript() {
        let h = Antigravity;
        let call = h.parse_line(
            r#"{"step_index":4,"source":"MODEL","type":"PLANNER_RESPONSE","status":"DONE","model":"m","input_tokens":2558,"cache_read_tokens":8239,"output_tokens":132,"tool_calls":[{"name":"edit_file","args":{"Path":"\"/g/a.txt\"","Replacement":"\"hello\""}}]}"#,
        );
        assert_eq!(
            call,
            vec![
                AgentEvent::Usage {
                    key: "4".into(),
                    usage: Usage {
                        input: 2558,
                        output: 132,
                        cache_read: 8239,
                        cache_write: 0
                    },
                    cost: None,
                },
                AgentEvent::Tool {
                    id: "5".into(),
                    name: "edit_file".into(),
                    input: json!({ "Path": "/g/a.txt", "Replacement": "hello" }),
                },
            ]
        );
        assert_eq!(
            h.parse_line(
                r#"{"step_index":5,"source":"MODEL","type":"GENERIC","status":"DONE","content":"Made 1 replacement"}"#
            ),
            vec![AgentEvent::ToolResult {
                id: "5".into(),
                ok: true,
                output: "Made 1 replacement".into()
            }]
        );
        assert!(matches!(
            &h.parse_line(r#"{"step_index":17,"type":"GENERIC","status":"ERROR","error":"tool call denied by pre-tool hook: no","content":"x"}"#)[0],
            AgentEvent::ToolResult { ok: false, output, .. } if output.contains("denied")
        ));
        let text = h.parse_line(
            r#"{"step_index":13,"type":"PLANNER_RESPONSE","input_tokens":1,"output_tokens":2,"content":"All done."}"#,
        );
        assert!(matches!(&text[1], AgentEvent::Text { text } if text == "All done."));
        // A retried API error is not the agent's.
        assert_eq!(
            h.parse_line(r#"{"step_index":1,"type":"ERROR_MESSAGE","error":"503"}"#),
            Vec::new()
        );
    }

    #[test]
    fn reads_its_hooks() {
        let h = Antigravity;
        let common = |extra: Value| {
            let mut v = json!({
                "conversationId": "c-1",
                "modelName": "gemini",
                "transcriptPath": "/h/brain/c-1/.system_generated/logs/transcript.jsonl",
            });
            v.as_object_mut()
                .unwrap()
                .extend(extra.as_object().unwrap().clone());
            v
        };
        let start = h.parse_hook("start", &common(json!({})));
        assert!(matches!(&start[0], AgentEvent::Init { cli_session, .. } if cli_session == "c-1"));
        assert!(matches!(&start[1], AgentEvent::Log { .. }));
        assert_eq!(
            h.parse_hook("invocation", &common(json!({ "invocationNum": 0 })))
                .last(),
            Some(&AgentEvent::Prompt)
        );
        assert!(
            !h.parse_hook("invocation", &common(json!({ "invocationNum": 2 })))
                .contains(&AgentEvent::Prompt)
        );
        assert!(matches!(
            h.parse_hook("stop", &common(json!({ "terminationReason": "NO_TOOL_CALL", "error": "" }))).last(),
            Some(AgentEvent::TurnEnd(end)) if end.error.is_none()
        ));
        assert_eq!(
            h.parse_hook(
                "stop",
                &common(json!({ "terminationReason": "USER_CANCELED" }))
            )
            .last(),
            Some(&AgentEvent::Interrupted)
        );
    }

    #[test]
    fn names_its_conversation_files() {
        let log = Path::new("/h/brain/c-1/.system_generated/logs/transcript.jsonl");
        let files = Antigravity.conversation_files(log, "c-1");
        assert_eq!(files[0], Path::new("/h/brain/c-1"));
        assert_eq!(files[1], Path::new("/h/conversations/c-1.db"));
        assert_eq!(
            Antigravity.conversation_files(log, "zzz"),
            Vec::<PathBuf>::new()
        );
    }
}
