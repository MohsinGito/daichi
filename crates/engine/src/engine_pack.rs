//! Which engine a game has, and giving it another: one of Daichi's, only a name, or the engine
//! folder of another game, copied. The app's Settings and `daichi engine` both ask here. What was
//! there before is kept for one step back; the game's own side of it, `.daichi/game/`, is never
//! touched.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use daichi_project::engine::{FACTS, OWN};
use daichi_project::project::META_DIR;
use daichi_project::{EnginePack, Project, RunCommand, fsutil, recognise};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::error::{Error, Result};
use crate::install;
use crate::sections::Registry;

/// In `.daichi/local/`: the engine a game had before, [`Before`] and its folder.
const BEFORE: &str = "engine-before";
/// In `.daichi/local/`: a folder on its way in.
const NEXT: &str = "engine-next";

/// An engine a game can be given.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EngineChoice {
    /// What [`change`] takes.
    pub pick: String,
    pub label: String,
    pub dimensions: Vec<String>,
    /// Whether Daichi can do something with its running games.
    pub joins: bool,
    /// The user's game that has it. None: Daichi comes with it.
    #[ts(optional)]
    pub from: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EngineList {
    /// The engine it has; for a folder that is no project yet, the one its files show.
    pub engine: EnginePack,
    /// The version the game is made with, when the engine's own file in it says one.
    #[ts(optional)]
    pub version: Option<String>,
    /// The others it can have.
    pub choices: Vec<EngineChoice>,
    /// The one it had before.
    #[ts(optional)]
    pub before: Option<EnginePack>,
}

/// What a game had before, beside the engine's own folder when it had one.
#[derive(Serialize, Deserialize)]
struct Before {
    engine: Option<String>,
    client: Option<RunCommand>,
}

/// The engine of the folder `root`, and what else there is to pick, `games` being the user's games.
#[must_use]
pub fn list(root: &Path, games: &[PathBuf]) -> EngineList {
    let project = Project::open(root).ok();
    let engine = project
        .as_ref()
        .map(|p| EnginePack::clone(p.engine()))
        .or_else(|| recognise::look(root).engine)
        .unwrap_or_else(|| EnginePack::load(root, None));
    let mut choices: Vec<EngineChoice> = EnginePack::all()
        .iter()
        .filter(|pack| engine.is_own() || pack.id != engine.id)
        .map(|pack| EngineChoice {
            pick: pack.id.clone(),
            label: pack.label.clone(),
            dimensions: pack.dimensions.clone(),
            joins: !pack.can.is_empty(),
            from: None,
        })
        .collect();
    // The same folder in several games is one choice: the game it was made in, else the latest.
    let own = engine.folder.as_deref().map(contents);
    let mut packs: Vec<(BTreeMap<String, Vec<u8>>, EngineChoice)> = Vec::new();
    for game in games.iter().filter(|game| *game != root) {
        let folder = game.join(META_DIR).join(OWN);
        let (Some(Ok(pack)), Ok(name)) = (EnginePack::at(&folder), name_of(game)) else {
            continue;
        };
        let files = contents(&folder);
        let made_here = pack.from.is_none();
        let choice = EngineChoice {
            pick: game.display().to_string(),
            label: pack.label,
            dimensions: pack.dimensions,
            joins: !pack.can.is_empty(),
            from: Some(name),
        };
        match packs.iter_mut().find(|(there, _)| *there == files) {
            Some((_, there)) if made_here => *there = choice,
            Some(_) => {}
            None if own.as_ref() == Some(&files) => {}
            None => packs.push((files, choice)),
        }
    }
    choices.extend(packs.into_iter().map(|(_, choice)| choice));
    EngineList {
        version: recognise::version(root, &engine),
        engine,
        choices,
        before: project.as_ref().and_then(before),
    }
}

/// Gives a game the engine `pick`: one of Daichi's by its name, any other name (the game plays, and
/// Daichi knows no more of it), or a folder: an engine's, or a game's that has one.
pub fn change(project: &mut Project, pick: &str) -> Result<()> {
    let pick = pick.trim();
    if pick.is_empty() {
        return Err(Error::Invalid("Which engine?".to_owned()));
    }
    let next = project.local_dir().join(NEXT);
    let engine = if let Some(folder) = folder_of(pick) {
        let given = EnginePack::at(&folder)
            .expect("it has the facts")
            .map_err(Error::Invalid)?;
        copy(&folder, &next)?;
        let game = folder
            .ancestors()
            .nth(2)
            .filter(|game| game.join(META_DIR).join(OWN) == folder)
            .and_then(|game| name_of(game).ok());
        let facts = next.join(FACTS);
        let mut value: Value = fsutil::read_json(&facts)?;
        value["from"] = game.unwrap_or_else(|| folder.display().to_string()).into();
        fsutil::write_atomic(&facts, fsutil::format_json(&value).as_bytes())?;
        given.id
    } else if pick.contains(['/', '\\']) {
        return Err(Error::Invalid(format!("There is no engine in {pick}.")));
    } else {
        EnginePack::all()
            .iter()
            .find(|p| p.id.eq_ignore_ascii_case(pick) || p.label.eq_ignore_ascii_case(pick))
            .map_or_else(|| pick.to_owned(), |p| p.id.clone())
    };
    let served = project.engine().run.is_some();
    swap(project, engine.into(), |root, engine, client| {
        // A page the engine starts by itself goes with it; any other is the game's own.
        client
            .filter(|_| !served && engine.run.is_none())
            .or_else(|| recognise::client(root, engine))
    })
}

/// Gives a game the engine it had before, and keeps this one in its place.
pub fn back(project: &mut Project) -> Result<()> {
    let kept = project.local_dir().join(BEFORE);
    let before: Before = fsutil::read_json(&kept.join("before.json"))
        .map_err(|_| Error::Invalid("There is no engine to go back to.".to_owned()))?;
    copy(&kept.join(OWN), &project.local_dir().join(NEXT))?;
    swap(project, before.engine, |_, _, _| before.client)
}

/// The engine a game had before.
fn before(project: &Project) -> Option<EnginePack> {
    let kept = project.local_dir().join(BEFORE);
    let before: Before = fsutil::read_json(&kept.join("before.json")).ok()?;
    EnginePack::at(&kept.join(OWN))
        .and_then(std::result::Result::ok)
        .or_else(|| Some(EnginePack::load(&kept, before.engine.as_deref())))
}

/// Puts the folder that waits in [`NEXT`] (none: the engine isn't the game's own) in its place and
/// what was there in [`BEFORE`], then writes the engine and how the page starts in `project.json`.
fn swap(
    project: &mut Project,
    engine: Option<String>,
    client: impl FnOnce(&Path, &EnginePack, Option<RunCommand>) -> Option<RunCommand>,
) -> Result<()> {
    project.reload()?;
    let mut config = project.config.clone();
    let own = project.meta_dir().join(OWN);
    let next = project.local_dir().join(NEXT);
    let kept = project.local_dir().join(BEFORE);
    let had = config.run.remove("client");
    if config.engine.is_some() || own.exists() {
        copy(&own, &kept.join(OWN))?;
        let before = Before {
            engine: config.engine.take(),
            client: had.clone(),
        };
        fsutil::write_json(&kept.join("before.json"), &before)?;
    }
    copy(&next, &own)?;
    remove(&next)?;
    let pack = EnginePack::load(project.root(), engine.as_deref());
    config.engine = engine;
    config
        .run
        .extend(client(project.root(), &pack, had).map(|run| ("client".to_owned(), run)));
    project.save_config(config)?;
    // Agents read the engine's guide as a skill.
    install::install(
        project,
        &Registry::load(project),
        install::InstallOptions::default(),
    )?;
    Ok(())
}

/// The engine folder `pick` means: that one, or the one in a game.
fn folder_of(pick: &str) -> Option<PathBuf> {
    let folder = Path::new(pick);
    [folder.to_owned(), folder.join(META_DIR).join(OWN)]
        .into_iter()
        .find(|dir| dir.join(FACTS).is_file())
        .map(|dir| dir.canonicalize().unwrap_or(dir))
}

fn name_of(game: &Path) -> daichi_project::Result<String> {
    Ok(Project::open(game)?.config.name)
}

/// Every file of an engine's folder. Where it came from isn't part of it.
fn contents(folder: &Path) -> BTreeMap<String, Vec<u8>> {
    fsutil::files_under(folder, |_| false)
        .into_iter()
        .filter_map(|file| {
            let name = fsutil::relative_slash(folder, &file)?;
            let mut bytes = std::fs::read(&file).ok()?;
            if name == FACTS
                && let Ok(Value::Object(mut facts)) = serde_json::from_slice(&bytes)
            {
                facts.remove("from");
                bytes = Value::Object(facts).to_string().into_bytes();
            }
            Some((name, bytes))
        })
        .collect()
}

/// Makes `to` the same as `from`; when there is no `from`, `to` goes too.
fn copy(from: &Path, to: &Path) -> Result<()> {
    remove(to)?;
    let io = |path: &Path, e| daichi_project::Error::io(path, e);
    for file in fsutil::files_under(from, |_| false) {
        let target = to.join(file.strip_prefix(from).expect("it is in the folder"));
        if let Some(dir) = target.parent() {
            std::fs::create_dir_all(dir).map_err(|e| io(dir, e))?;
        }
        std::fs::copy(&file, &target).map_err(|e| io(&file, e))?;
    }
    Ok(())
}

fn remove(folder: &Path) -> Result<()> {
    if folder.exists() {
        std::fs::remove_dir_all(folder).map_err(|e| daichi_project::Error::io(folder, e))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use daichi_project::init::{InitOptions, init};

    use super::*;

    /// A game called `name`, with a pack of its own when `pack` has its facts.
    fn game(dir: &Path, name: &str, pack: Option<&str>) -> PathBuf {
        let root = dir.join(name);
        write(&root, "src/main.js", "");
        let options = InitOptions {
            name: Some(name.to_owned()),
        };
        init(&root, options).unwrap();
        if let Some(facts) = pack {
            write(&root, ".daichi/engine/engine.json", facts);
            write(&root, ".daichi/engine/link/index.ts", "// joins");
            write(&root, ".daichi/engine/guide.md", "Build it this way.");
            recognise::recognise(&mut Project::open(&root).unwrap()).unwrap();
        }
        root
    }

    fn write(root: &Path, rel: &str, text: &str) {
        fsutil::write_atomic(&root.join(rel), text.as_bytes()).unwrap();
    }

    const PAPER: &str =
        r#"{ "id": "paper", "label": "Paper", "dimensions": ["2d"], "can": ["pause"] }"#;
    const SERVED: &str = r#"{ "id": "stage", "label": "Stage",
        "run": { "cmd": "node .daichi/engine/serve.mjs $PORT", "port": 8060 } }"#;

    /// An engine Daichi knows by its package, in games that have their own way to start.
    fn from_npm() -> &'static EnginePack {
        let mut all = EnginePack::all().iter();
        all.find(|p| !p.packages.is_empty() && p.run.is_none())
            .unwrap()
    }

    fn labels(list: &EngineList) -> Vec<(&str, Option<&str>)> {
        let choices = list.choices.iter();
        choices
            .map(|c| (c.label.as_str(), c.from.as_deref()))
            .collect()
    }

    #[test]
    fn the_same_engine_in_many_games_is_one_choice() {
        let dir = tempfile::tempdir().unwrap();
        let maker = game(dir.path(), "Maker", Some(PAPER));
        let second = game(dir.path(), "Second", None);
        let empty = game(dir.path(), "Empty", None);
        let pick = maker.display().to_string();
        change(&mut Project::open(&second).unwrap(), &pick).unwrap();

        // Newest first, as Daichi remembers them.
        let games = [second.clone(), empty.clone(), maker.clone()];
        let known = EnginePack::all().len();
        let found = list(&empty, &games);
        assert_eq!(found.engine.id, "");
        assert_eq!(labels(&found)[known..], [("Paper", Some("Maker"))]);
        assert_eq!(found.choices[known].pick, pick);
        // A game isn't offered what it has.
        assert_eq!(list(&second, &games).choices.len(), known);
        // One that was changed since is another.
        write(&second, ".daichi/engine/link/index.ts", "// joins better");
        assert_eq!(
            labels(&list(&empty, &games))[known..],
            [("Paper", Some("Second")), ("Paper", Some("Maker"))]
        );
    }

    #[test]
    fn a_folder_that_is_no_project_says_what_its_files_show() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(list(dir.path(), &[]).engine.id, "");
        let known = from_npm();
        let package = format!(
            r#"{{ "dependencies": {{ "{}": "1" }} }}"#,
            known.packages[0]
        );
        write(dir.path(), "package.json", &package);
        let found = list(dir.path(), &[]);
        assert_eq!(found.engine.id, known.id);
        assert!(found.choices.iter().all(|c| c.pick != known.id));
        assert!(!dir.path().join(".daichi").exists());
    }

    #[test]
    fn changes_and_goes_one_step_back() {
        let dir = tempfile::tempdir().unwrap();
        let paper = game(dir.path(), "Maker", Some(PAPER));
        let stage = game(dir.path(), "Theatre", Some(SERVED));
        let root = game(dir.path(), "Mine", None);
        write(&root, ".daichi/game/link.ts", "// this game");
        let mut project = Project::open(&root).unwrap();
        let guide = root
            .join(install::SKILLS_DIR)
            .join("daichi-engine/SKILL.md");

        // The first one keeps nothing: there was none.
        change(&mut project, &paper.display().to_string()).unwrap();
        assert!(project.engine().is_own() && guide.is_file());
        assert_eq!(project.engine().from.as_deref(), Some("Maker"));
        assert_eq!(project.config.engine.as_deref(), Some("paper"));
        assert_eq!(list(&root, &[]).before, None);
        assert!(back(&mut project).is_err());

        // An engine that starts the page brings how, and takes it along.
        change(&mut project, &stage.display().to_string()).unwrap();
        assert_eq!(project.config.run["client"].port(), Some(8060));
        assert_eq!(list(&root, &[]).before.unwrap().label, "Paper");
        let known = from_npm();
        change(&mut project, &known.label.to_uppercase()).unwrap();
        assert_eq!(project.engine().id, known.id);
        assert!(!root.join(".daichi/engine").exists());
        assert!(!project.config.run.contains_key("client"));

        back(&mut project).unwrap();
        assert_eq!(project.engine().from.as_deref(), Some("Theatre"));
        assert_eq!(project.config.run["client"].port(), Some(8060));
        back(&mut project).unwrap();
        assert_eq!(project.engine().id, known.id);
        assert!(!project.config.run.contains_key("client"));
        assert!(root.join(".daichi/game/link.ts").is_file());
        assert!(!project.local_dir().join(NEXT).exists());
    }

    #[test]
    fn a_name_nobody_knows_is_a_name() {
        let dir = tempfile::tempdir().unwrap();
        let mut project = Project::open(game(dir.path(), "Mine", None)).unwrap();
        change(&mut project, " Rubber Duck ").unwrap();
        assert_eq!(project.engine().label, "Rubber Duck");
        assert_eq!(project.engine().can, Vec::<String>::new());
        // The game's own way to start stays with a change of name.
        write(project.root(), "index.html", "");
        let mut config = project.config.clone();
        let run: RunCommand = serde_json::from_str(r#"{ "cmd": "own $PORT" }"#).unwrap();
        config.run.insert("client".to_owned(), run.clone());
        project.save_config(config).unwrap();
        change(&mut project, "Tin Soldier").unwrap();
        assert_eq!(project.config.run["client"], run);

        let wrong = change(&mut project, "/nowhere/at/all").unwrap_err();
        assert_eq!(wrong.to_string(), "There is no engine in /nowhere/at/all.");
        assert_eq!(project.engine().label, "Tin Soldier");
    }
}
