//! `daichi link`: what the running game tells Daichi, and an agent's own hidden copy of it to open,
//! play and look at. The user's pages are only read.

use std::collections::BTreeMap;
use std::time::{Duration, Instant};

use anyhow::{Context as _, Result, bail};
use clap::Subcommand;
use daichi_core::daemon::link::{LinkLog, LinkSession, LinkState};
use daichi_core::daemon::peek::{PeekAct, PeekDone};
use daichi_engine::util::now_ms;
use daichi_project::Project;
use serde_json::{Value, json};

use crate::agent::{ProjectArgs, open_project, print_json};
use crate::daemon_client;

/// How long a page that has loaded may take to join: a link does that at once.
const JOIN_WAIT: Duration = Duration::from_secs(5);
/// How long the game may take to be up, and a Scenario or an Action to be there.
const THERE_WAIT: Duration = Duration::from_secs(45);
/// A page looks at the game four times a second: what something changed has arrived by then.
const LOOK_WAIT: Duration = Duration::from_millis(700);
/// While nothing has changed: a game may fade out first, or take a moment to build a level.
const SLOW_WAIT: Duration = Duration::from_millis(1500);
/// A page with an error that isn't up by then won't be.
const BROKEN_WAIT: Duration = Duration::from_secs(15);
/// More new things than this are counted, not named.
const MOST_NAMES: usize = 6;
/// Errors shown from each end of the page's console.
const MOST_ERRORS: usize = 5;

#[derive(Debug, Subcommand)]
pub enum LinkCommand {
    /// Open your own hidden copy of the game, at its start or on a Scenario (starts the game's page
    /// when it isn't running). It stays open for the commands below; again opens it afresh.
    Open {
        /// The Scenario to open on (`boss`, or a chapter: `boss.rage`).
        #[arg(long)]
        scenario: Option<String>,
        /// What the Scenario starts with, as JSON.
        #[arg(long, requires = "scenario")]
        inputs: Option<String>,
        /// Standing still with the editor on, as Scene view shows it.
        #[arg(long)]
        edit: bool,
        /// The page's size, `1280x720` (default: the project's first device).
        #[arg(long)]
        size: Option<String>,
        /// As on a phone: `click` and `drag` are a finger's, and the game sees a touch screen.
        #[arg(long)]
        touch: bool,
    },
    /// A picture of your copy; prints its path.
    Shot {
        /// What to call it, to keep more than one (`before`).
        #[arg(default_value = "shot")]
        name: String,
    },
    /// Click a point of your copy (pixels of the page, as outlines are).
    Click { x: f64, y: f64 },
    /// Move the pointer to a point, with nothing pressed.
    Move { x: f64, y: f64 },
    /// Press at a point, move to another and let go: `drag 100 400 300 400`. The same point twice
    /// holds it.
    Drag {
        x: f64,
        y: f64,
        to_x: f64,
        to_y: f64,
        /// How long (ms).
        #[arg(default_value_t = 300)]
        ms: u32,
    },
    /// Hold a key in your copy: `ArrowRight 500`, `Space`, `KeyA+Space 300`.
    Key {
        keys: String,
        /// How long (ms).
        #[arg(default_value_t = 100)]
        ms: u32,
    },
    /// Run JavaScript in your copy's page and print what it gives (promises are waited for).
    /// `__daichiHead.game` is the running game, as the engine's link hands it over.
    Eval { code: String },
    /// Change a value of a thing in your copy (`<id> x 120`), and see whether the user can change it
    /// in the app: what the game's code says there. The code stays as it is.
    Set {
        /// The thing's id (`daichi link things`).
        id: String,
        /// The value's name (`daichi link` shows those of the selected thing).
        key: String,
        /// As JSON, or words.
        #[arg(allow_hyphen_values = true)]
        value: String,
    },
    /// Send your copy what Daichi's own buttons send, and print what changed:
    /// `{"type":"pause"}`, `play`, `step`, `{"type":"timescale","scale":0.5}`,
    /// `{"type":"select","id":"…"}`, `{"type":"pick","x":…,"y":…}`,
    /// `{"type":"scenario","id":"…"}`, `{"type":"action","id":"…","inputs":{}}`.
    Send { message: String },
    /// Everything in your copy: id, name, type, outline, and what made it.
    Things,
    /// Close your copy.
    Close,
}

/// The session of this agent's own copy.
fn session() -> String {
    std::env::var("DAICHI_SESSION").map_or_else(|_| "agent".to_owned(), |id| format!("agent-{id}"))
}

struct Game {
    id: String,
    project: Project,
    session: String,
}

impl Game {
    fn sessions(&self) -> Result<Vec<LinkSession>> {
        let state = daemon_client::call("link.state", &json!({ "project": self.id }))?;
        let state: LinkState = serde_json::from_value(state)?;
        Ok(state.sessions)
    }

    /// This agent's own copy, as far as it has joined.
    fn mine(&self) -> Result<Option<LinkSession>> {
        Ok(self.sessions()?.into_iter().find(|s| s.id == self.session))
    }

    fn act(&self, act: &PeekAct) -> Result<PeekDone> {
        let params = json!({ "project": self.id, "session": self.session, "act": act });
        Ok(serde_json::from_value(daemon_client::call(
            "link.page",
            &params,
        )?)?)
    }

    /// Sends this agent's copy a message, and waits for a Scenario or an Action to be there.
    fn send(&self, message: &Value) -> Result<()> {
        let done = |s: Option<LinkSession>| {
            let s = s.unwrap_or_default();
            match message["type"].as_str() {
                Some("scenario") => s.opened,
                Some("action") => s.ran,
                _ => None,
            }
        };
        let waits = matches!(message["type"].as_str(), Some("scenario" | "action"));
        let before = done(self.mine()?);
        let params = json!({ "project": self.id, "session": self.session, "message": message });
        let sent = daemon_client::call("link.send", &params)?;
        if sent["delivered"] == 0 {
            bail!("your copy of the game isn't joined: `daichi link open`");
        }
        if !waits {
            return Ok(());
        }
        let started = Instant::now();
        loop {
            let now = done(self.mine()?);
            if now.is_some() && now != before {
                return Ok(());
            }
            if started.elapsed() > THERE_WAIT {
                bail!("it still isn't there after {} s", THERE_WAIT.as_secs());
            }
            std::thread::sleep(Duration::from_millis(100));
        }
    }

    /// Does something in this agent's copy, and prints what its console said and what changed.
    fn change(&self, act: impl FnOnce() -> Result<PeekDone>) -> Result<bool> {
        let before = self.mine()?.unwrap_or_default();
        let done = act()?;
        let started = Instant::now();
        let (after, changed) = loop {
            std::thread::sleep(LOOK_WAIT);
            let after = self.mine()?.unwrap_or_default();
            let changed = changes(&before, &after);
            if !changed.is_empty() || started.elapsed() > SLOW_WAIT {
                break (after, changed);
            }
        };
        let said = print_done(&done);
        for line in &changed {
            println!("{line}");
        }
        if !said && changed.is_empty() {
            println!(
                "done; its list and numbers are the same. {}",
                if is_still(&after) {
                    "It stands still: no click or key reaches the game until you send it a play"
                } else {
                    "What only moves isn't told while it runs: pause it, or take a shot"
                }
            );
        }
        Ok(done.error.is_none())
    }
}

pub fn cmd_link(args: &ProjectArgs, command: Option<LinkCommand>) -> Result<bool> {
    let project = open_project(args)?;
    let game = Game {
        id: daemon_client::open_project(project.root())?,
        project,
        session: session(),
    };
    let Some(command) = command else {
        return show(&game, args.json);
    };
    match command {
        LinkCommand::Open {
            scenario,
            inputs,
            edit,
            size,
            touch,
        } => {
            let size = size.as_deref().map(size_of).transpose()?;
            let inputs = inputs
                .map(|text| serde_json::from_str(&text))
                .transpose()
                .context("--inputs isn't JSON")?;
            open(
                &game,
                &PeekAct::Open {
                    scenario,
                    inputs,
                    edit,
                    size,
                    touch,
                },
            )
        }
        LinkCommand::Shot { name } => {
            let done = game.act(&PeekAct::Shot { name })?;
            if done.error.is_none() {
                println!("{}", done.value.as_str().unwrap_or_default());
            }
            print_done(&PeekDone {
                value: Value::Null,
                ..done.clone()
            });
            Ok(done.error.is_none())
        }
        LinkCommand::Click { x, y } => game.change(|| game.act(&PeekAct::Click { x, y })),
        LinkCommand::Move { x, y } => game.change(|| game.act(&PeekAct::Move { x, y })),
        LinkCommand::Drag {
            x,
            y,
            to_x,
            to_y,
            ms,
        } => {
            let to = (to_x, to_y);
            game.change(|| game.act(&PeekAct::Drag { x, y, to, ms }))
        }
        LinkCommand::Key { keys, ms } => game.change(|| game.act(&PeekAct::Key { keys, ms })),
        LinkCommand::Eval { code } => {
            let done = game.act(&PeekAct::Eval { code })?;
            print_done(&done);
            Ok(done.error.is_none())
        }
        LinkCommand::Send { message } => {
            let message: Value = serde_json::from_str(&message).context("that isn't JSON")?;
            game.change(|| {
                game.send(&message)?;
                // What it said while it did it.
                game.act(&PeekAct::Eval {
                    code: "undefined".to_owned(),
                })
            })
        }
        LinkCommand::Set { id, key, value } => game.change(|| set(&game, &id, &key, &value)),
        LinkCommand::Things => {
            let mine = game
                .mine()?
                .context("your copy of the game isn't joined: `daichi link open`")?;
            if args.json {
                print_json(&json!({ "things": mine.tree, "outlines": mine.rects }))?;
                return Ok(true);
            }
            for thing in &mine.tree {
                println!("{}", thing_line(thing, &mine));
            }
            if mine.tree.is_empty() {
                println!("nothing: the engine's link lists it (`tree`)");
            } else if !is_still(&mine) {
                println!("(with outlines once it stands still: send it a pause)");
            }
            Ok(true)
        }
        LinkCommand::Close => {
            let done = game.act(&PeekAct::Close)?;
            let open = done.value == true;
            println!("{}", if open { "closed" } else { "it wasn't open" });
            Ok(true)
        }
    }
}

fn size_of(text: &str) -> Result<(f64, f64)> {
    text.split_once('x')
        .and_then(|(w, h)| Some((w.parse().ok()?, h.parse().ok()?)))
        .context("a size is like 1280x720")
}

/// Opens this agent's copy, waits until it is there, and says how it is.
fn open(game: &Game, act: &PeekAct) -> Result<bool> {
    let since = now_ms();
    let on_scenario = matches!(
        act,
        PeekAct::Open {
            scenario: Some(_),
            ..
        } | PeekAct::Open { edit: true, .. }
    );
    let mut done = game.act(act)?;
    // Its address without what Daichi asks of it: that has this project's key.
    if let Some((page, _)) = done.value.as_str().and_then(|url| url.split_once('?')) {
        done.value = page.into();
    }
    print_done(&done);
    if done.error.is_some() {
        return Ok(false);
    }
    let started = Instant::now();
    let joined =
        || Ok::<_, anyhow::Error>(game.mine()?.filter(|s| s.connected && s.joined >= since));
    while started.elapsed() < THERE_WAIT {
        let there = |s: LinkSession| {
            if on_scenario {
                s.opened.is_some()
            } else {
                is_up(&s)
            }
        };
        let mine = joined()?;
        if mine.is_none() && started.elapsed() > JOIN_WAIT {
            break;
        }
        let broken = |s: &LinkSession| !is_up(s) && errors(s).next().is_some();
        if mine.as_ref().is_some_and(broken) && started.elapsed() > BROKEN_WAIT {
            break;
        }
        if mine.is_some_and(there) {
            break;
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    std::thread::sleep(LOOK_WAIT);
    let mine = joined()?;
    // What the page said after it had loaded.
    let later = game.act(&PeekAct::Eval {
        code: "document.body?.innerText.slice(0, 400)".to_owned(),
    })?;
    print_done(&PeekDone {
        value: Value::Null,
        ..later.clone()
    });
    let Some(mine) = mine else {
        println!("the page is open, but it didn't join Daichi: the engine's link never ran `join`");
        if let Some(text) = later.value.as_str().filter(|t| !t.trim().is_empty()) {
            println!("the page shows: {text}");
        }
        return Ok(false);
    };
    print_session(&mine);
    Ok(is_up(&mine) && mine.opened.is_none_or(|o| o["ok"] == true))
}

fn is_up(s: &LinkSession) -> bool {
    s.status.as_ref().is_some_and(|status| status["up"] == true)
}

fn is_still(s: &LinkSession) -> bool {
    s.status
        .as_ref()
        .is_some_and(|status| status["paused"] == true)
}

/// The errors and warnings of the page that is open now.
fn errors(s: &LinkSession) -> impl Iterator<Item = &LinkLog> {
    let loud = |l: &&LinkLog| l.level == "error" || l.level == "warn";
    s.logs.iter().filter(|l| l.at >= s.joined).filter(loud)
}

/// Prints what the page gave and said; whether there was anything.
fn print_done(done: &PeekDone) -> bool {
    for line in &done.console {
        println!("console {line}");
    }
    match &done.value {
        Value::Null => {}
        Value::String(text) => println!("{text}"),
        value => println!("{value}"),
    }
    if let Some(error) = &done.error {
        println!("failed: {error}");
    }
    !done.console.is_empty() || !done.value.is_null() || done.error.is_some()
}

fn show(game: &Game, as_json: bool) -> Result<bool> {
    let sessions = game.sessions()?;
    let engine: &daichi_project::EnginePack = game.project.engine();
    if as_json {
        print_json(&json!({ "engine": engine, "own": engine.is_own(), "sessions": sessions }))?;
        return Ok(true);
    }
    print!("{}", crate::engine::about(engine, None));
    let (open, closed): (Vec<_>, Vec<_>) = sessions.iter().partition(|s| s.connected);
    for s in &open {
        println!();
        print_session(s);
    }
    if open.is_empty() && game.project.config.client().is_some() {
        println!("no page of the game is joined: `daichi link open` opens one for you");
    }
    for s in closed {
        println!("\n{}: closed", s.id);
    }
    Ok(true)
}

/// Text cut to what fits in a line or two.
fn brief(value: &Value) -> String {
    let text = value
        .as_str()
        .map_or_else(|| value.to_string(), str::to_owned);
    match text.char_indices().nth(300) {
        Some((end, _)) => format!("{}…", &text[..end]),
        None => text,
    }
}

fn numbers<'a>(watches: impl IntoIterator<Item = (&'a String, &'a Value)>) -> String {
    let list: Vec<String> = watches
        .into_iter()
        .map(|(name, watch)| format!("{name} {}", brief(&watch["value"])))
        .collect();
    list.join(" · ")
}

/// How a page is, a line for each part of the link it uses.
fn print_session(s: &LinkSession) {
    let word = |value: &Option<String>| value.clone().unwrap_or_default();
    println!(
        "{}: {} {} joined {} s ago, {}",
        s.id,
        word(&s.engine),
        word(&s.version),
        now_ms().saturating_sub(s.joined) / 1000,
        if is_up(s) {
            "the game is up"
        } else {
            "but the game isn't up: nothing of it is there yet, or its link hasn't called `ready`"
        }
    );
    let line = |name: &str, text: String| {
        if !text.is_empty() {
            println!("  {name:<9} {text}");
        }
    };
    if let Some(opened) = &s.opened {
        let id = opened["id"].as_str().filter(|id| !id.is_empty());
        let how = if opened["ok"] == true {
            "is there".to_owned()
        } else {
            format!("failed: {}", brief(&opened["reason"]))
        };
        line("scenario", format!("{} {how}", id.unwrap_or("the start")));
    }
    if let Some(status) = &s.status {
        line("scene", brief(&status["scene"]).replace("null", ""));
        line(
            "time",
            if is_still(s) { "stands still" } else { "runs" }.to_owned(),
        );
    }
    line(
        "things",
        match s.tree.len() {
            0 => "none".to_owned(),
            n if is_still(s) => format!(
                "{n} ({}), {} with an outline",
                types_of(&s.tree),
                s.rects.len()
            ),
            // While it runs Daichi asks only for the outlines it draws.
            n => format!("{n} ({})", types_of(&s.tree)),
        },
    );
    line("numbers", numbers(&s.watches));
    if let Some(perf) = &s.perf {
        line("speed", format!("{} fps", brief(&perf["fps"])));
    }
    line("selected", s.selected.clone().unwrap_or_default());
    if let Some(props) = &s.props {
        line("values", values(props));
    }
    let ids: Vec<&str> = s
        .scenarios
        .iter()
        .filter_map(|x| x["id"].as_str())
        .collect();
    line("scenarios", ids.join(", "));
    // The first says what went wrong, the last what still does.
    let loud: Vec<_> = errors(s).collect();
    let between = MOST_ERRORS..loud.len().saturating_sub(MOST_ERRORS);
    for (i, log) in loud.iter().enumerate() {
        if i == between.start && !between.is_empty() {
            line("", format!("… {} more", between.len()));
        }
        if !between.contains(&i) {
            line(&log.level, brief(&log.message.clone().into()));
        }
    }
}

/// `x 120 · y 40 · text "Play"`: the values of the selected thing.
fn values(props: &Value) -> String {
    let fields = props["fields"].as_array().into_iter().flatten();
    let list: Vec<String> = fields
        .map(|f| format!("{} {}", f["key"].as_str().unwrap_or("?"), f["value"]))
        .collect();
    list.join(" · ")
}

/// `20 RigidBody2D, 4 Timer`
fn types_of<'a>(things: impl IntoIterator<Item = &'a Value>) -> String {
    let mut types: BTreeMap<&str, usize> = BTreeMap::new();
    for thing in things {
        *types
            .entry(thing["type"].as_str().unwrap_or("?"))
            .or_default() += 1;
    }
    let types: Vec<String> = types.iter().map(|(t, n)| format!("{n} {t}")).collect();
    types.join(", ")
}

/// `17 Hero node2d 120,80 32×32 src/main.ts:9:4 (in 3)`
fn thing_line(thing: &Value, s: &LinkSession) -> String {
    let text = |key: &str| thing[key].as_str().unwrap_or_default().to_owned();
    let id = text("id");
    let mut words = vec![id.clone(), text("name"), text("type")];
    if let Some(r) = s.rects.get(&id) {
        let n = |key: &str| r[key].as_f64().unwrap_or_default().round();
        words.push(format!("{},{} {}×{}", n("x"), n("y"), n("w"), n("h")));
    }
    let source = &thing["source"];
    for key in ["file", "code"] {
        words.extend(source[key].as_str().map(str::to_owned));
    }
    words.extend(thing["parent"].as_str().map(|p| format!("(in {p})")));
    words.extend((thing["visible"] == false).then(|| "hidden".to_owned()));
    words.retain(|w| !w.is_empty());
    words.join("  ")
}

/// What is different in a page, a line for each.
fn changes(before: &LinkSession, after: &LinkSession) -> Vec<String> {
    let mut out = Vec::new();
    if after.joined != before.joined {
        out.push("the page loaded again".to_owned());
    }
    let mut part = |name: &str, was: &Option<Value>, is: &Option<Value>| {
        if was != is {
            let mut now = is.clone().unwrap_or(Value::Null);
            if let Some(fields) = now.as_object_mut() {
                fields.remove("type");
                fields.remove("at");
            }
            out.push(format!("{name}: {}", brief(&now)));
        }
    };
    part("status", &before.status, &after.status);
    part("scenario", &before.opened, &after.opened);
    part("action", &before.ran, &after.ran);
    part("saved", &before.capture, &after.capture);
    if before.selected != after.selected {
        out.push(format!(
            "selected: {}",
            after.selected.as_deref().unwrap_or("nothing")
        ));
    }
    if let Some(props) = after.props.as_ref().filter(|_| before.props != after.props) {
        out.push(format!("values: {}", values(props)));
    }
    let moved = after
        .watches
        .iter()
        .filter(|(name, watch)| before.watches.get(*name) != Some(watch));
    let moved = numbers(moved);
    if !moved.is_empty() {
        out.push(format!("numbers: {moved}"));
    }
    let named = |list: Vec<&Value>| {
        if list.len() > MOST_NAMES {
            return types_of(list);
        }
        let names: Vec<String> = list.iter().map(|t| brief(&t["name"])).collect();
        names.join(", ")
    };
    let only_in = |s: &LinkSession, other: &LinkSession| {
        let there = |t: &&Value| other.tree.iter().any(|o| o["id"] == t["id"]);
        named(s.tree.iter().filter(|t| !there(t)).collect())
    };
    // There in both, but drawn in only one of them.
    let drawn_in = |s: &LinkSession, other: &LinkSession| {
        let hidden = |t: &&Value| {
            let id = &t["id"];
            t["visible"] == false
                && s.tree
                    .iter()
                    .any(|o| &o["id"] == id && o["visible"] != false)
        };
        named(other.tree.iter().filter(hidden).collect())
    };
    for (word, things) in [
        ("new", only_in(after, before)),
        ("gone", only_in(before, after)),
        ("shown", drawn_in(after, before)),
        ("hidden", drawn_in(before, after)),
    ] {
        if !things.is_empty() {
            out.push(format!("{word}: {things}"));
        }
    }
    if before.rects.len() == after.rects.len() {
        let moved = |id: &&String| before.rects.get(*id) != after.rects.get(*id);
        let moved = after.rects.keys().filter(moved).count();
        if moved > 0 {
            out.push(format!("moved: {moved} of {} outlines", after.rects.len()));
        }
    } else {
        out.push(format!("outlines: {}", after.rects.len()));
    }
    out
}

/// The values of a thing in the agent's copy, once the game has said them.
fn props_of(game: &Game, id: &str, wait: Duration) -> Result<Option<Value>> {
    let started = Instant::now();
    loop {
        let props = game.mine()?.and_then(|s| s.props);
        if props.as_ref().is_some_and(|p| p["id"] == id) {
            return Ok(props);
        }
        if started.elapsed() > wait {
            return Ok(None);
        }
        std::thread::sleep(Duration::from_millis(100));
    }
}

/// One of those values (`x`).
fn field<'a>(props: &'a Value, key: &str) -> Option<&'a Value> {
    (props["fields"].as_array()?.iter()).find(|f| f["key"] == key)
}

/// Whether the user can change this value of a thing in the app, and where it stands.
fn can_change(game: &Game, field: Option<&Value>, key: &str, site: &str) -> Result<(bool, String)> {
    // In one of the engine's own files, the engine itself knows.
    if site.contains('#') {
        return Ok(match field.and_then(|f| f["fixed"].as_str()) {
            Some(why) => (false, format!("only shown to the user: {why}")),
            None => (
                true,
                format!("the user can change it: Daichi writes it into {site}"),
            ),
        });
    }
    let place = daemon_client::call("code.site", &json!({ "project": game.id, "site": site }))?;
    let props = &place["info"]["props"];
    // `light.*` stands for all of `light` that isn't named.
    let rest = key.rsplit_once('.').map(|(of, _)| format!("{of}.*"));
    let there = (props.get(key))
        .or_else(|| props.get(rest.as_deref()?))
        .unwrap_or(&Value::Null);
    Ok(match there["kind"].as_str() {
        Some("literal" | "constant") => (
            true,
            format!(
                "the user can change it: {} says {}",
                brief(&place["file"]),
                brief(&there["text"])
            ),
        ),
        Some("absent") => (
            true,
            format!("the user can change it: Daichi adds it where {site} made it"),
        ),
        Some(_) => (
            false,
            format!(
                "only shown to the user: the code works it out, {}",
                brief(&there["text"])
            ),
        ),
        None => (
            false,
            match &place["error"] {
                Value::String(error) => format!("only shown to the user: {error}"),
                _ => format!("only shown to the user: code.json finds no {key} at {site}"),
            },
        ),
    })
}

/// The game wrote over a value it was given: what it has `now` is the one `before`, or a third.
fn wrote_over(before: &Value, given: &Value, now: &Value) -> bool {
    let same = |a: &Value, b: &Value| match (a.as_f64(), b.as_f64()) {
        (Some(a), Some(b)) => (a - b).abs() <= 1e-3 * b.abs().max(1.0),
        _ => match (a.as_str(), b.as_str()) {
            (Some(a), Some(b)) => a.eq_ignore_ascii_case(b),
            _ => a == b,
        },
    };
    // A colour may come back as a number.
    let alike = given.is_number() == now.is_number();
    !same(given, now) && (alike || same(before, now))
}

/// Changes one value of a thing in the agent's copy as the app would, and says what the user could do with it.
fn set(game: &Game, id: &str, key: &str, value: &str) -> Result<PeekDone> {
    let mine = game.mine()?.unwrap_or_default();
    let thing = mine.tree.iter().find(|t| t["id"] == id);
    let thing = thing.with_context(|| format!("nothing in the game has the id {id}"))?;
    let site = thing["source"]["code"].as_str().filter(|s| !s.is_empty());
    let site = site.context(
        "nobody knows which line made it (`source` in the engine's `tree`), so it can't be changed",
    )?;
    game.send(&json!({ "type": "select", "id": id }))?;
    let of_engine = site.contains('#');
    let props = props_of(game, id, if of_engine { THERE_WAIT } else { JOIN_WAIT })?;
    if of_engine && props.is_none() {
        bail!("the game doesn't say what values {id} has");
    }
    let before = props.as_ref().and_then(|p| field(p, key));
    if let (Some(props), None) = (&props, before) {
        bail!("{id} has no value {key}. It has: {}", values(props));
    }
    let (writable, says) = can_change(game, before, key, site)?;
    println!("{says}");
    let made = |t: &&Value| t["type"] != "site" && t["source"]["code"] == site;
    let made = mine.tree.iter().filter(made).count();
    if made > 1 {
        println!("{made} things are made there: a change is for all of them");
    }
    let given = serde_json::from_str(value).unwrap_or_else(|_| Value::String(value.to_owned()));
    game.send(&json!({ "type": "code-set", "site": site, "values": { key: &given } }))?;
    std::thread::sleep(LOOK_WAIT);
    let props = props_of(game, id, Duration::ZERO)?;
    let now = props.as_ref().and_then(|p| field(p, key));
    if let (true, Some(before), Some(now)) = (writable, before, now) {
        if is_still(&mine) {
            println!(
                "(send it a play and look again: the game's code may set {key} while it runs)"
            );
        } else if wrote_over(&before["value"], &given, &now["value"]) {
            println!(
                "but the game has {} there now: its code sets {key} while it runs, so a change doesn't last",
                brief(&now["value"])
            );
        }
    }
    game.act(&PeekAct::Eval {
        code: "undefined".to_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_thing_that_only_hides_or_shows_is_a_change() {
        let with = |title: bool| LinkSession {
            tree: vec![
                json!({ "id": "1", "name": "title", "visible": title }),
                json!({ "id": "2", "name": "hud", "visible": !title }),
                json!({ "id": "3", "name": "hero", "visible": true }),
            ],
            ..LinkSession::default()
        };
        assert_eq!(changes(&with(true), &with(true)), Vec::<String>::new());
        let started = changes(&with(true), &with(false));
        assert_eq!(started, ["shown: hud", "hidden: title"]);
    }

    #[test]
    fn a_value_the_game_sets_again_is_told_from_one_it_keeps() {
        let over = |before, given, now| wrote_over(&before, &given, &now);
        assert!(over(json!(1), json!(5), json!(1)));
        assert!(over(json!(1), json!(5), json!(2.5)));
        assert!(!over(json!(1), json!(5), json!(5.0001)));
        assert!(!over(json!("#fff"), json!("#FF0000"), json!("#ff0000")));
        assert!(!over(json!(0), json!("#ff0000"), json!(16_711_680)));
    }
}
