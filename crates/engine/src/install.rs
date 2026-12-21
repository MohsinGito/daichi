//! Wiring a game for agents (doc 02, "How it's delivered"). Everything Daichi writes for its own
//! sessions stays in `.daichi/`: the skills ([`crate::skills`] builds them: Daichi's guides, the
//! tabs', and one per direction) in `.daichi/local/agents/skills/`, which each
//! harness loads for its session (the brief also names the path). Every agent in the game, Daichi's
//! or one the user opens on their own, gets a short Daichi block in `CLAUDE.md`/`AGENTS.md` pointing
//! at the `daichi` guide. The rest of the game's agent files (`.claude/`, `.agents/`) are written
//! only when asked ([`InstallOptions::game_files`]).

use daichi_project::{Project, fsutil};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use ts_rs::TS;

use crate::error::Result;
use crate::sections::Registry;

const BLOCK_START: &str = "<!-- daichi:start -->";
const BLOCK_END: &str = "<!-- daichi:end -->";

/// Daichi's agent folder, project-relative (derived, git-ignored with the rest of `local/`).
pub const AGENT_DIR: &str = ".daichi/local/agents";
/// Its skills: `<name>/SKILL.md` and the guides beside it.
pub const SKILLS_DIR: &str = ".daichi/local/agents/skills";

/// Where each agent CLI finds a repo's skills (the same `SKILL.md` format): written only with
/// [`InstallOptions::game_files`].
const GAME_SKILL_DIRS: [&str; 2] = [".claude/skills", ".agents/skills"];

/// What [`install`] may touch.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase", default)]
#[ts(export)]
pub struct InstallOptions {
    /// Also write the game's own agent files: the skills in `.claude/skills/` and
    /// `.agents/skills/`, and the permission rules in `.claude/settings.json`. Only when the user
    /// asks; Daichi's sessions never need them.
    pub game_files: bool,
}

/// Reads agents never need: dependencies, build output, and Daichi's own state and keys.
/// `.daichi/local/build/` stays readable: a build fix edits the wrapper project there, and so do
/// `.daichi/local/shots/` and `.daichi/local/show/`: agents look at the pictures `daichi show` writes.
/// In a session's folder only the records are denied: Claude Code won't write a file a Read rule
/// covers, and agents write their `handoff.md` there.
pub const DENY_READ: [&str; 15] = [
    "Read(./node_modules/**)",
    "Read(./dist/**)",
    "Read(./build/**)",
    "Read(./.daichi/local/sessions/*/*.jsonl)",
    "Read(./.daichi/local/sessions/*/*.log)",
    "Read(./.daichi/local/sessions/*/snapshots/**)",
    "Read(./.daichi/local/cache/**)",
    "Read(./.daichi/local/runtime/**)",
    "Read(./.daichi/local/ops/**)",
    "Read(./.daichi/local/attachments/**)",
    "Read(./.daichi/local/index.db*)",
    "Read(./.daichi/local/device-link.token)",
    "Read(./.daichi/local/keys*)",
    "Read(./.daichi/local/build/**/node_modules/**)",
    "Read(./**/*.min.js)",
];

/// What [`install`] changed.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct InstallReport {
    /// Skill files written or updated (project-relative).
    pub skills: Vec<String>,
    /// Instruction files whose Daichi block was written or updated.
    pub instructions: Vec<String>,
    /// Whether `.claude/settings.json` changed.
    pub permissions: bool,
    /// Skill folders older installs wrote outside `.daichi/` that were removed.
    pub removed: Vec<String>,
}

impl InstallReport {
    #[must_use]
    pub fn changed(&self) -> bool {
        !self.skills.is_empty()
            || !self.instructions.is_empty()
            || self.permissions
            || !self.removed.is_empty()
    }
}

fn daichi_block() -> String {
    format!(
        "{BLOCK_START}\n## Daichi\n\nThis game is made in Daichi, an editor where the user jumps anywhere in the game and \
         tunes it by hand. Before building, read Daichi's guide, `{SKILLS_DIR}/daichi/SKILL.md`: what the user \
         expects after you build something (a Scenario for it, a few Settings, Moments) and where everything is in \
         the app, so you can guide the user. `daichi --help` lists the commands. Pushing, deploying and publishing \
         are the user's.\n{BLOCK_END}\n"
    )
}

/// Replaces the Daichi block in `text`, or appends it. Returns `None` when nothing changes.
fn upsert_block(text: &str, block: &str) -> Option<String> {
    let updated = match (text.find(BLOCK_START), text.find(BLOCK_END)) {
        (Some(start), Some(end)) if end > start => {
            let after = &text[end + BLOCK_END.len()..];
            format!("{}{}{}", &text[..start], block.trim_end(), after)
        }
        _ if text.trim().is_empty() => block.to_owned(),
        _ => format!("{}\n\n{block}", text.trim_end()),
    };
    (updated != text).then_some(updated)
}

fn merge_list(target: &mut Value, key: &str, entries: &[&str]) -> bool {
    let list = target
        .as_object_mut()
        .map(|o| o.entry(key).or_insert_with(|| json!([])))
        .and_then(Value::as_array_mut);
    let Some(list) = list else { return false };
    let mut changed = false;
    for entry in entries {
        if !list.iter().any(|v| v.as_str() == Some(entry)) {
            list.push(json!(entry));
            changed = true;
        }
    }
    changed
}

/// Writes `text` to `root/rel` unless it already holds it. Returns whether it wrote.
fn write_if_changed(root: &std::path::Path, rel: &str, text: &str) -> Result<bool> {
    let path = root.join(rel);
    if std::fs::read_to_string(&path).ok().as_deref() == Some(text) {
        return Ok(false);
    }
    fsutil::write_atomic(&path, text.as_bytes())?;
    Ok(true)
}

/// Installs or refreshes Daichi's agent files, and the game's own with
/// [`InstallOptions::game_files`]. Idempotent: running it twice changes nothing.
pub fn install(
    project: &Project,
    registry: &Registry,
    options: InstallOptions,
) -> Result<InstallReport> {
    let mut report = InstallReport::default();
    let root = project.root();

    let mut dirs = vec![SKILLS_DIR];
    if options.game_files {
        dirs.extend(GAME_SKILL_DIRS);
    }
    let skills = crate::skills::all(project, registry);
    for skill in &skills {
        for dir in &dirs {
            let rel = format!("{dir}/{}/SKILL.md", skill.name);
            if write_if_changed(root, &rel, &skill.text)? {
                report.skills.push(rel);
            }
            // Guides the skill points at (`craft.md`) sit beside it.
            for (file, text) in &skill.extras {
                write_if_changed(root, &format!("{dir}/{}/{file}", skill.name), text)?;
            }
        }
        if !options.game_files {
            report.removed.extend(remove_legacy_skill(
                root,
                &skill.name,
                &skill.text,
                &skill.extras,
            )?);
        }
    }
    report
        .removed
        .extend(remove_gone_directions(root, &skills)?);
    write_block(root, &mut report)?;
    if options.game_files {
        install_game_files(root, &mut report)?;
    }
    Ok(report)
}

/// A direction the game no longer has loses its skill in Daichi's folder (the game's own folders
/// are the user's).
fn remove_gone_directions(
    root: &std::path::Path,
    skills: &[crate::skills::Skill],
) -> Result<Vec<String>> {
    let mut removed = Vec::new();
    let Ok(entries) = std::fs::read_dir(root.join(SKILLS_DIR)) else {
        return Ok(removed);
    };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with(crate::skills::DIRECTION_PREFIX)
            && entry.path().is_dir()
            && !skills.iter().any(|s| s.name == name)
        {
            std::fs::remove_dir_all(entry.path())
                .map_err(|e| daichi_project::Error::io(entry.path(), e))?;
            removed.push(format!("{SKILLS_DIR}/{name}"));
        }
    }
    Ok(removed)
}

/// Older installs copied each skill into the game's `.claude/skills/` and `.agents/skills/`.
/// Removes a copy only while it is exactly what Daichi wrote (the current text), so a skill the
/// user installed there on purpose, or edited, stays.
fn remove_legacy_skill(
    root: &std::path::Path,
    name: &str,
    skill: &str,
    extras: &[(String, String)],
) -> Result<Vec<String>> {
    let mut removed = Vec::new();
    for dir in GAME_SKILL_DIRS {
        let rel = format!("{dir}/{name}");
        let folder = root.join(&rel);
        let ours = |file: &str, text: &str| {
            std::fs::read_to_string(folder.join(file)).ok().as_deref() == Some(text)
        };
        if !ours("SKILL.md", skill) {
            continue;
        }
        let known: Vec<&str> = std::iter::once("SKILL.md")
            .chain(extras.iter().map(|(f, _)| f.as_str()))
            .collect();
        let io = |e| daichi_project::Error::io(&folder, e);
        let only_ours = std::fs::read_dir(&folder).map_err(io)?.flatten().all(|e| {
            let file = e.file_name().to_string_lossy().into_owned();
            let text = extras
                .iter()
                .find(|(f, _)| *f == file)
                .map_or(skill, |(_, t)| t.as_str());
            known.contains(&file.as_str()) && ours(&file, text)
        });
        if only_ours {
            std::fs::remove_dir_all(&folder).map_err(io)?;
            removed.push(rel);
            // Leave no empty `.claude/skills/` (or `.claude/`) behind.
            for parent in [
                root.join(dir),
                root.join(dir.split('/').next().unwrap_or(dir)),
            ] {
                let _ = std::fs::remove_dir(parent);
            }
        }
    }
    Ok(removed)
}

/// The Daichi block in `CLAUDE.md`/`AGENTS.md` (`CLAUDE.md` when neither exists), so any agent
/// opened in the game finds the `daichi` guide.
fn write_block(root: &std::path::Path, report: &mut InstallReport) -> Result<()> {
    let block = daichi_block();
    let mut targets: Vec<&str> = ["CLAUDE.md", "AGENTS.md"]
        .into_iter()
        .filter(|f| root.join(f).is_file())
        .collect();
    if targets.is_empty() {
        targets.push("CLAUDE.md");
    }
    for file in targets {
        let path = root.join(file);
        let text = std::fs::read_to_string(&path).unwrap_or_default();
        if let Some(updated) = upsert_block(&text, &block) {
            fsutil::write_atomic(&path, updated.as_bytes())?;
            report.instructions.push(file.to_owned());
        }
    }
    Ok(())
}

/// The permission rules in `.claude/settings.json`, for agents run outside Daichi.
fn install_game_files(root: &std::path::Path, report: &mut InstallReport) -> Result<()> {
    let settings_path = root.join(".claude/settings.json");
    let mut settings: Value = if settings_path.is_file() {
        fsutil::read_json(&settings_path)?
    } else {
        json!({})
    };
    if !settings.is_object() {
        settings = json!({});
    }
    let permissions = settings
        .as_object_mut()
        .expect("checked object")
        .entry("permissions")
        .or_insert_with(|| json!({}));
    let mut changed = merge_list(permissions, "deny", &DENY_READ);
    changed |= merge_list(permissions, "allow", &["Bash(daichi:*)"]);
    if changed {
        fsutil::write_json(&settings_path, &settings)?;
        report.permissions = true;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn install_writes_only_the_block_outside_daichi_by_default() {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        let registry = Registry::builtin();
        let first = install(&project, &registry, InstallOptions::default()).unwrap();
        // Every section's skill, and the guide, content, board, mockups and testing skills, once.
        assert_eq!(first.skills.len(), 24);
        // The Daichi block, so an agent the user opens finds the guide.
        assert_eq!(first.instructions, ["CLAUDE.md"]);
        assert!(!first.permissions);
        assert!(
            !install(&project, &registry, InstallOptions::default())
                .unwrap()
                .changed()
        );
        let skills = dir.path().join(SKILLS_DIR);
        assert!(skills.join("daichi-ui/SKILL.md").is_file());
        assert!(skills.join("daichi-animation/craft.md").is_file());
        assert!(skills.join("daichi-test/SKILL.md").is_file());
        assert!(skills.join("daichi/SKILL.md").is_file());
        let claude_md = std::fs::read_to_string(dir.path().join("CLAUDE.md")).unwrap();
        assert!(claude_md.contains("## Daichi") && claude_md.contains("daichi/SKILL.md"));
        for outside in ["AGENTS.md", ".claude", ".agents"] {
            assert!(!dir.path().join(outside).exists(), "{outside} was written");
        }
    }

    #[test]
    fn game_files_are_idempotent_and_keep_existing_rules() {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        std::fs::create_dir_all(dir.path().join(".claude")).unwrap();
        std::fs::write(
            dir.path().join(".claude/settings.json"),
            r#"{ "permissions": { "deny": ["Read(./secret)"] }, "x": 1 }"#,
        )
        .unwrap();
        let registry = Registry::builtin();
        let game = InstallOptions { game_files: true };
        let first = install(&project, &registry, game).unwrap();
        // Every skill in `.daichi/`, then for Claude Code and for Codex.
        assert_eq!(first.skills.len(), 72);
        assert_eq!(first.instructions, ["CLAUDE.md"]);
        assert!(first.permissions);
        assert!(!install(&project, &registry, game).unwrap().changed());
        let settings: Value = fsutil::read_json(&dir.path().join(".claude/settings.json")).unwrap();
        assert_eq!(settings["x"], 1);
        assert_eq!(settings["permissions"]["deny"][0], "Read(./secret)");
        let deny = settings["permissions"]["deny"].as_array().unwrap();
        assert!(deny.iter().any(|r| r == "Read(./node_modules/**)"));
        assert!(
            dir.path()
                .join(".claude/skills/daichi-ui/SKILL.md")
                .is_file()
        );
        assert!(
            dir.path()
                .join(".agents/skills/daichi-animation/craft.md")
                .is_file()
        );
        let claude_md = std::fs::read_to_string(dir.path().join("CLAUDE.md")).unwrap();
        assert!(claude_md.contains("## Daichi") && claude_md.contains("daichi/SKILL.md"));
    }
}
