//! Small shared helpers: token estimates, dates, frontmatter.

use std::time::{SystemTime, UNIX_EPOCH};

/// Rough token count for budgeting (about four characters per token for English and code).
#[must_use]
pub fn estimate_tokens(text: &str) -> u32 {
    u32::try_from(text.chars().count().div_ceil(4)).unwrap_or(u32::MAX)
}

/// Milliseconds since the Unix epoch.
#[must_use]
pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
}

/// Today's date (UTC) as `YYYY-MM-DD`.
#[must_use]
pub fn today() -> String {
    let days = i64::try_from(now_ms() / 86_400_000).unwrap_or(0);
    let (y, m, d) = civil_from_days(days);
    format!("{y:04}-{m:02}-{d:02}")
}

/// Days since 1970-01-01 to a civil date (Howard Hinnant's algorithm).
#[must_use]
pub fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = u32::try_from(doy - (153 * mp + 2) / 5 + 1).unwrap_or(1);
    let m = u32::try_from(if mp < 10 { mp + 3 } else { mp - 9 }).unwrap_or(1);
    let y = yoe + era * 400 + i64::from(m <= 2);
    (y, m, d)
}

/// Splits `---\nyaml\n---\nbody` into the YAML and the body. No frontmatter → `(None, text)`.
#[must_use]
pub fn split_frontmatter(text: &str) -> (Option<&str>, &str) {
    let Some(rest) = text
        .strip_prefix("---\n")
        .or_else(|| text.strip_prefix("---\r\n"))
    else {
        return (None, text);
    };
    let mut offset = 0;
    for line in rest.split_inclusive('\n') {
        if line.trim_end() == "---" {
            let yaml = &rest[..offset];
            let body = &rest[offset + line.len()..];
            return (Some(yaml), body.trim_start_matches(['\r', '\n']));
        }
        offset += line.len();
    }
    (None, text)
}

/// Parses frontmatter into `T`; a file without frontmatter parses as an empty mapping.
pub fn parse_frontmatter<T: serde::de::DeserializeOwned + Default>(
    text: &str,
) -> Result<(T, &str), String> {
    match split_frontmatter(text) {
        (Some(yaml), body) if !yaml.trim().is_empty() => serde_norway::from_str(yaml)
            .map(|fm| (fm, body))
            .map_err(|e| format!("frontmatter: {e}")),
        (_, body) => Ok((T::default(), body)),
    }
}

/// Lowercase, dash-separated form of a heading (`Kit tokens` → `kit-tokens`).
#[must_use]
pub fn slug(s: &str) -> String {
    let mut out = String::new();
    for c in s.chars() {
        if c.is_alphanumeric() {
            out.extend(c.to_lowercase());
        } else if !out.ends_with('-') && !out.is_empty() {
            out.push('-');
        }
    }
    out.trim_end_matches('-').to_owned()
}

/// Puts a child in its own process group, so [`kill_tree`] reaches whatever it starts (a node
/// script's headless Chrome).
pub fn own_group(c: &mut std::process::Command) {
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        c.process_group(0);
    }
    #[cfg(not(unix))]
    let _ = c;
}

/// How Daichi starts the game's own programs (its page, checks, actions, builds): without Daichi's
/// key, and without opening a browser window by themselves.
pub fn game_env(c: &mut std::process::Command) {
    c.env_remove("DAICHI_TOKEN").env("BROWSER", "none");
}

/// What a command of an engine's prints in `dir` when it gets `text`, or the last line of why not.
pub fn pipe(dir: &std::path::Path, cmd: &str, text: String) -> Result<String, String> {
    use std::io::Write as _;
    use std::process::Stdio;
    let mut command = crate::checks::gate::shell(cmd);
    game_env(&mut command);
    let mut child = command
        .current_dir(dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    let mut to = child.stdin.take().ok_or("it takes no input")?;
    // On its own, so neither waits for the other to read.
    let write = std::thread::spawn(move || to.write_all(text.as_bytes()));
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    let _ = write.join();
    if out.status.success() {
        return String::from_utf8(out.stdout).map_err(|e| e.to_string());
    }
    let said = String::from_utf8_lossy(&out.stderr);
    let last = said.lines().rev().find(|l| !l.trim().is_empty());
    Err(last.unwrap_or("it can't be written").to_owned())
}

/// Kills a process and everything it started (the child must lead its own group, [`own_group`]).
pub fn kill_tree(pid: u32) {
    use std::process::Stdio;
    #[cfg(unix)]
    {
        let group = format!("-{pid}");
        let _ = std::process::Command::new("kill")
            .args(["-TERM", "--", &group])
            .stderr(Stdio::null())
            .status();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(3));
            let _ = std::process::Command::new("kill")
                .args(["-KILL", "--", &group])
                .stderr(Stdio::null())
                .status();
        });
    }
    #[cfg(windows)]
    {
        let _ = std::process::Command::new("taskkill")
            .args(["/T", "/F", "/PID", &pid.to_string()])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
}

/// `Kit tokens & 3D` → `kit-tokens-3d`: ASCII letters and digits only, runs of anything else one
/// dash; empty when nothing is left.
#[must_use]
pub fn ascii_slug(s: &str) -> String {
    s.chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect::<String>()
        .split('-')
        .filter(|p| !p.is_empty())
        .collect::<Vec<_>>()
        .join("-")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frontmatter_split() {
        let (fm, body) = split_frontmatter("---\na: 1\n---\n# T\n");
        assert_eq!(fm, Some("a: 1\n"));
        assert_eq!(body, "# T\n");
        assert_eq!(split_frontmatter("# T"), (None, "# T"));
        assert_eq!(slug("Kit tokens & 3D"), "kit-tokens-3d");
    }
}
