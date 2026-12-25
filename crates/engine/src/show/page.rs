//! One hidden page of the game that stays open: what an agent plays and looks at with
//! `daichi link open`, while [`super::capture`] opens pages only for a picture. Blocking.

use std::io::{BufRead as _, BufReader, Write as _};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, ChildStdout, Stdio};
use std::sync::{Mutex, PoisonError};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::capture::find_chrome;
use crate::error::{Error, Result};

const SCRIPT: &str = concat!(include_str!("../chrome.js"), include_str!("page.js"));

/// One thing to do in the page.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "do", rename_all = "lowercase")]
pub enum Act {
    /// Opens the address, as a new player.
    Open {
        url: String,
        width: f64,
        height: f64,
        dpr: f64,
        /// The page is a touch screen: a finger clicks and drags, not the mouse.
        touch: bool,
    },
    /// A picture of it, into `file`.
    Shot { file: PathBuf },
    /// A click at a point (CSS px).
    Click { x: f64, y: f64 },
    /// The pointer goes there, with nothing pressed.
    Move { x: f64, y: f64 },
    /// Pressed at a point, moved to another in `ms`, and let go.
    Drag {
        x: f64,
        y: f64,
        to: (f64, f64),
        ms: u32,
    },
    /// Holds keys down (`ArrowRight`, `ArrowRight+Space`).
    Key { keys: String, ms: u32 },
    /// Runs JavaScript in it.
    Eval { code: String },
}

/// What came of it.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Done {
    #[serde(default)]
    pub value: Value,
    #[serde(default)]
    pub error: Option<String>,
    /// What the page said since the last one (`error: …`).
    #[serde(default)]
    pub console: Vec<String>,
}

/// The page, in a browser of its own. [`Self::close`] and dropping it end both; so does a while
/// without use.
pub struct HiddenPage {
    child: Mutex<Option<Child>>,
    /// Its end tells the script to stop.
    stdin: Mutex<Option<ChildStdin>>,
    /// Locked while the page does something: one thing at a time.
    stdout: Mutex<BufReader<ChildStdout>>,
}

impl HiddenPage {
    /// Starts the browser.
    pub fn start() -> Result<Self> {
        let chrome = find_chrome().ok_or_else(|| {
            Error::Invalid(
                "Chrome or Chromium is needed to open the game; set DAICHI_CHROME to its path"
                    .to_owned(),
            )
        })?;
        let failed = |e: String| Error::Invalid(format!("can't open a page: {e}"));
        let mut cmd = crate::checks::runtime_lint::node_command("page", SCRIPT).map_err(failed)?;
        cmd.arg(chrome)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        crate::util::own_group(&mut cmd);
        let mut child = cmd.spawn().map_err(|e| failed(e.to_string()))?;
        let stdin = child.stdin.take();
        let stdout = child
            .stdout
            .take()
            .ok_or_else(|| failed("no output".to_owned()))?;
        Ok(Self {
            child: Mutex::new(Some(child)),
            stdin: Mutex::new(stdin),
            stdout: Mutex::new(BufReader::new(stdout)),
        })
    }

    /// Whether it is still there.
    pub fn alive(&self) -> bool {
        lock(&self.child)
            .as_mut()
            .is_some_and(|child| matches!(child.try_wait(), Ok(None)))
    }

    /// Does one thing and waits for it. The script answers each in a time of its own.
    pub fn act(&self, act: &Act) -> Result<Done> {
        let gone = || Error::Invalid("the page is closed: open it again".to_owned());
        let mut line = serde_json::to_string(act).map_err(|e| Error::Invalid(e.to_string()))?;
        line.push('\n');
        let mut stdout = lock(&self.stdout);
        lock(&self.stdin)
            .as_mut()
            .ok_or_else(gone)?
            .write_all(line.as_bytes())
            .map_err(|_| gone())?;
        let mut answer = String::new();
        let read = stdout.read_line(&mut answer);
        if !read.is_ok_and(|n| n > 0) {
            return Err(gone());
        }
        serde_json::from_str(&answer).map_err(|e| Error::Invalid(format!("bad answer: {e}")))
    }
}

impl HiddenPage {
    /// Ends it, also while it is busy: whoever waits for it hears that it is closed.
    pub fn close(&self) {
        // The script closes Chrome and removes its profile; the process is only collected here.
        drop(lock(&self.stdin).take());
        if let Some(mut child) = lock(&self.child).take() {
            std::thread::spawn(move || child.wait());
        }
    }
}

impl Drop for HiddenPage {
    fn drop(&mut self) {
        self.close();
    }
}

fn lock<T>(what: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    what.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Where an agent's pictures of its page go: `name` is a word (`before`).
#[must_use]
pub fn shot_file(local: &Path, name: &str) -> PathBuf {
    let word: String = name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    local.join("show/link").join(format!("{word}.png"))
}
