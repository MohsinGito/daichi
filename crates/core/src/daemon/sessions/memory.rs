//! Optional diagnostics only. One process listing per sample for all live sessions.
//! RSS includes shared pages in each process, so never use the sum as a kill threshold.
use std::collections::{HashMap, HashSet};
use std::process::Command;
use std::sync::{Arc, Weak};
use std::time::Duration;

use super::Daemon;

pub(super) fn start(daemon: &Arc<Daemon>) {
    if std::env::var("DAICHI_SESSION_MEMORY").as_deref() == Ok("1") {
        tokio::spawn(sample(Arc::downgrade(daemon)));
    }
}

async fn sample(daemon: Weak<Daemon>) {
    loop {
        tokio::time::sleep(Duration::from_secs(5)).await;
        let Some(d) = daemon.upgrade() else { return };
        let sessions: Vec<_> = d
            .sessions
            .live
            .lock()
            .expect("sessions lock poisoned")
            .iter()
            .map(|(id, live)| (id.clone(), Arc::clone(live)))
            .collect();
        drop(d);
        let roots: Vec<_> = sessions
            .into_iter()
            .filter_map(|(id, live)| {
                let pid = (*live.pid.lock().expect("pid lock poisoned"))?;
                Some((id, pid))
            })
            .collect();
        if roots.is_empty() {
            continue;
        }
        let Ok(Some(tree)) = tokio::task::spawn_blocking(processes).await else {
            tracing::warn!("session memory reporting unavailable");
            return;
        };
        for (session, pid) in roots {
            if let Some((count, kib)) = tree.usage(pid) {
                tracing::info!(
                    session,
                    pid,
                    processes = count,
                    rss_kib = kib,
                    "session process tree"
                );
            }
        }
    }
}

fn processes() -> Option<Tree> {
    #[cfg(unix)]
    let output = Command::new("ps")
        .args(["-axo", "pid=,ppid=,rss="])
        .output()
        .ok()?;
    #[cfg(windows)]
    let output = Command::new("powershell.exe").args(["-NoProfile","-NonInteractive","-Command",
        r#"Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $([long]($_.WorkingSetSize / 1024))" }"#]).output().ok()?;
    output
        .status
        .success()
        .then(|| Tree::parse(&String::from_utf8_lossy(&output.stdout)))
}

#[derive(Default)]
struct Tree {
    rss: HashMap<u32, u64>,
    children: HashMap<u32, Vec<u32>>,
}

impl Tree {
    fn parse(rows: &str) -> Self {
        let mut tree = Self::default();
        for line in rows.lines() {
            let mut fields = line.split_whitespace();
            let (Some(pid), Some(parent), Some(rss)) =
                (fields.next(), fields.next(), fields.next())
            else {
                continue;
            };
            let (Ok(pid), Ok(parent), Ok(rss)) = (pid.parse(), parent.parse(), rss.parse()) else {
                continue;
            };
            tree.rss.insert(pid, rss);
            tree.children.entry(parent).or_default().push(pid);
        }
        tree
    }

    fn usage(&self, root: u32) -> Option<(usize, u64)> {
        self.rss.get(&root)?;
        let mut todo = vec![root];
        let mut seen = HashSet::new();
        let mut total = 0;
        while let Some(pid) = todo.pop() {
            if seen.insert(pid) {
                total += self.rss[&pid];
                if let Some(children) = self.children.get(&pid) {
                    todo.extend(children);
                }
            }
        }
        Some((seen.len(), total))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sums_descendants_without_charging_siblings_or_looping() {
        let tree = Tree::parse("11 10 200\n12 11 300\n10 1 100\n13 1 900\n20 21 30\n21 20 40");
        assert_eq!(tree.usage(10), Some((3, 600)));
        assert_eq!(tree.usage(13), Some((1, 900)));
        assert_eq!(tree.usage(20), Some((2, 70)));
        assert_eq!(tree.usage(14), None);
    }

    #[cfg(unix)]
    #[test]
    fn observes_a_live_harness_and_its_child() {
        use std::process::Stdio;
        // The pipe closes when the test ends, even if the assertion fails.
        let mut child = Command::new("sh")
            .args(["-c", "cat; exit 0"])
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .spawn()
            .unwrap();
        let mut seen = false;
        for _ in 0..50 {
            if processes()
                .and_then(|t| t.usage(child.id()))
                .is_some_and(|(n, rss)| n >= 2 && rss > 0)
            {
                seen = true;
                break;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        drop(child.stdin.take());
        child.wait().unwrap();
        assert!(seen, "missing harness or child in process sample");
    }
}
