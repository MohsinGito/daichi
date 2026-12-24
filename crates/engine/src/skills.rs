//! Every skill Daichi gives a game's agents, built in one place. [`crate::install`] writes them at
//! the start of each session, so what an agent loads is never older than the files behind it.
//!
//! Four kinds:
//!
//! - **Daichi's guides** (`daichi`, `daichi-content`…): how Daichi works.
//! - **The engine's** (`daichi-engine`): how to build with the engine this game uses.
//! - **Tab skills** (`daichi-<section>`): each tab's formats and tools. A tab with a direction of
//!   its own id (Animation, UI, Feel, Sound) carries that direction inside, so an agent loads one
//!   skill for the area and gets both how it works and what this game decided.
//! - **Direction skills** (`direction-<card>`): the other directions (Look, VFX, Writing, and any
//!   the game adds), one each.
//!
//! The guides and the tab skills say what holds in every engine; what the game's engine does its own
//! way comes from its folder ([`for_engine`]).
//!
//! A direction's part is built from the card, its recipes and their dated decisions. Agents keep
//! it current by changing those files (the card's `skill:` line, its body, a recipe and its
//! `log`), never the skill itself, so every later session, a release task or a chat, starts with
//! the user's latest decisions.

use std::fmt::Write as _;

use daichi_project::{EnginePack, Project};

use crate::direction::{self, DirectionCard};
use crate::loader;
use crate::recipes::{self, RecipeInfo};
use crate::sections::{Registry, Section};

/// One skill: `<name>/SKILL.md` and the guides beside it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Skill {
    pub name: String,
    pub text: String,
    /// More files beside `SKILL.md` (`craft.md`), as `(file, text)`.
    pub extras: Vec<(String, String)>,
}

/// A direction skill's name prefix (`direction-look`).
pub const DIRECTION_PREFIX: &str = "direction-";

/// How many of the latest decisions a direction skill lists; the recipes have the rest.
const LATEST: usize = 6;

/// How to build with this game's engine: its folder's `guide.md`, and `.daichi/game/guide.md`.
const ENGINE: &str = "daichi-engine";

macro_rules! text {
    ($path:literal) => {
        include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../", $path))
    };
}

/// A guide's name, its `SKILL.md`, and the files beside it.
type Guide = (
    &'static str,
    &'static str,
    &'static [(&'static str, &'static str)],
);

/// Skills for any work, not one tab's.
const GUIDES: &[Guide] = &[
    ("daichi", text!("sections/daichi-skill.md"), &[]),
    ("daichi-content", text!("sections/content-skill.md"), &[]),
    ("daichi-board", text!("sections/board-skill.md"), &[]),
    ("daichi-mockups", text!("sections/mockup-skill.md"), &[]),
    ("daichi-test", text!("sections/test-skill.md"), &[]),
    (
        "daichi-bring-engine",
        text!("sections/bring-engine-skill.md"),
        &[
            ("hooks.ts", text!("kit/src/hooks.ts")),
            ("other-engines.md", text!("sections/bring-engine-other.md")),
            ("code-json.md", text!("sections/bring-engine-code-json.md")),
        ],
    ),
];

/// A text of `sections/` as a game of this engine needs it. `name` is the skill's without
/// `daichi-` (`test`), or `brief`. Marks on lines of their own say what isn't the same for all, each
/// up to its `<!-- end -->`:
///
/// - `<!-- engine -->`: what the engine says itself, in `guide/<name>.md` of its folder. The words
///   here are for an engine that doesn't. In a text without this mark the engine's words come last.
/// - `<!-- loader -->`: only with a content loader. A game without an engine reads it too: it may get
///   one that has a loader.
/// - `<!-- no loader -->`: only without one.
/// - `<!-- parts -->`, `<!-- no parts -->`: the same for what `daichi content add <part>` copies,
///   which an engine without a content loader may have too.
#[must_use]
pub fn for_engine(text: &str, name: &str, engine: &EnginePack) -> String {
    let own = engine.file(&format!("guide/{name}.md"));
    let mut own = own.as_deref().map(str::trim);
    let loader = engine.id.is_empty() || loader::is_for(engine);
    let parts = loader || loader::has_parts(engine);
    let mut out = String::with_capacity(text.len());
    // Whether each mark that is open shows its words.
    let mut open: Vec<bool> = Vec::new();
    for line in text.lines() {
        match line {
            "<!-- engine -->" => {
                let own = own.take();
                open.push(own.is_none());
                if let Some(own) = own {
                    let _ = writeln!(out, "{own}");
                }
            }
            "<!-- loader -->" => open.push(loader),
            "<!-- no loader -->" => open.push(!loader),
            "<!-- parts -->" => open.push(parts),
            "<!-- no parts -->" => open.push(!parts),
            "<!-- end -->" => {
                open.pop();
            }
            // What is left out leaves no gap.
            "" if out.ends_with("\n\n") => {}
            _ if open.iter().all(|shown| *shown) => {
                let _ = writeln!(out, "{line}");
            }
            _ => {}
        }
    }
    if let Some(own) = own {
        let _ = writeln!(out, "\n{own}");
    }
    out
}

/// Every skill for this game: the tabs', Daichi's guides, its engine's, then one per direction no
/// tab carries.
#[must_use]
pub fn all(project: &Project, registry: &Registry) -> Vec<Skill> {
    let engine = project.engine();
    let cards = cards(project);
    let book = recipes::load_all(project, None);
    let mut out: Vec<Skill> = registry
        .all()
        .iter()
        .filter(|s| !s.skill.trim().is_empty())
        .map(|s| {
            let card = cards.iter().find(|c| c.id == s.manifest.id);
            let skill = for_engine(&s.skill, &s.manifest.id, engine);
            Skill {
                name: s.skill_name(),
                text: match card {
                    Some(card) => carry(&skill, card, &own(&book, card)),
                    None => skill,
                },
                extras: s.extras.clone(),
            }
        })
        .collect();
    out.extend(GUIDES.iter().map(|(name, text, extras)| {
        Skill {
            name: (*name).to_owned(),
            text: for_engine(text, name.trim_start_matches("daichi-"), engine),
            extras: extras
                .iter()
                .map(|(file, text)| ((*file).to_owned(), (*text).to_owned()))
                .collect(),
        }
    }));
    out.extend(engine_skill(project));
    out.extend(
        cards
            .iter()
            .filter(|c| home(registry, &c.id).is_none())
            .map(|card| Skill {
                name: skill_name(registry, &card.id),
                text: direction_skill(card, &own(&book, card)),
                extras: Vec::new(),
            }),
    );
    out
}

/// How to build with the game's engine, when its pack or the game says.
fn engine_skill(project: &Project) -> Option<Skill> {
    let engine = project.engine();
    let of_game = std::fs::read_to_string(project.meta_dir().join("game/guide.md")).ok();
    let guides: Vec<_> = engine
        .file("guide.md")
        .into_iter()
        .chain(of_game.map(Into::into))
        .collect();
    if guides.is_empty() {
        return None;
    }
    let label = &engine.label;
    let about = format!(
        "How to build this game with {label}: its files, numbers, Scenarios, sounds and pictures, and what goes wrong. Load before changing the game's code or files."
    );
    let about = serde_json::to_string(&about).unwrap_or_default();
    Some(Skill {
        name: ENGINE.to_owned(),
        text: format!(
            "---\nname: {ENGINE}\ndescription: {about}\n---\n\nWhere another of Daichi's skills says it another way, this page counts.\n\n{}",
            guides.join("\n\n")
        ),
        extras: Vec::new(),
    })
}

/// Whether a skill in Daichi's folder is one that a game has only sometimes.
#[must_use]
pub fn comes_and_goes(name: &str) -> bool {
    name == ENGINE || name.starts_with(DIRECTION_PREFIX)
}

/// The direction cards that get a skill or a part of one (rules get none).
fn cards(project: &Project) -> Vec<DirectionCard> {
    match direction::load_cards(project) {
        Ok(cards) => cards.into_iter().filter(|c| !c.rule).collect(),
        Err(err) => {
            tracing::warn!(%err, "could not read the Direction cards");
            Vec::new()
        }
    }
}

fn own<'a>(book: &'a recipes::RecipeBook, card: &DirectionCard) -> Vec<&'a RecipeInfo> {
    book.recipes
        .iter()
        .filter(|r| r.recipe.direction == card.id)
        .collect()
}

/// The tab whose skill carries a direction: the one with the card's id.
#[must_use]
pub fn home<'a>(registry: &'a Registry, card: &str) -> Option<&'a Section> {
    registry.get(card).filter(|s| !s.skill.trim().is_empty())
}

/// The skill an agent loads for a direction: its tab's (`feel` → `daichi-feel`), or its own
/// (`look` → `direction-look`).
#[must_use]
pub fn skill_name(registry: &Registry, card: &str) -> String {
    home(registry, card).map_or_else(|| format!("{DIRECTION_PREFIX}{card}"), Section::skill_name)
}

/// The line that makes an agent load it: the card's own `skill:` line, or a plain one until the
/// direction's agent writes it.
#[must_use]
pub fn description(card: &DirectionCard) -> String {
    card.skill.clone().unwrap_or_else(|| {
        format!(
            "{} direction for this game. Load before making or changing its {}.",
            card.title,
            card.title.to_lowercase()
        )
    })
}

/// A direction's own skill: its description, then [`notes`].
#[must_use]
pub fn direction_skill(card: &DirectionCard, recipes: &[&RecipeInfo]) -> String {
    // A JSON string is a valid YAML scalar, whatever the line holds (colons, quotes).
    let description = serde_json::to_string(&description(card)).unwrap_or_default();
    format!(
        "---\nname: {DIRECTION_PREFIX}{}\ndescription: {description}\n---\n\n# {}: this game's direction\n\n{}",
        card.id,
        card.title,
        notes(card, recipes, false),
    )
}

/// A tab's skill with its direction inside: the card's `skill:` line joins the description, and
/// the direction's part comes last.
#[must_use]
pub fn carry(skill: &str, card: &DirectionCard, recipes: &[&RecipeInfo]) -> String {
    let mut text = match card.skill.as_deref().map(str::trim) {
        Some(more) if !more.is_empty() => add_to_description(skill, more),
        _ => skill.to_owned(),
    };
    if !text.ends_with('\n') {
        text.push('\n');
    }
    text.push('\n');
    text.push_str(&tab_part(card, recipes));
    text
}

/// The direction's part of its tab's skill, as the Direction page shows it.
#[must_use]
pub fn tab_part(card: &DirectionCard, recipes: &[&RecipeInfo]) -> String {
    format!(
        "## This game's {} direction\n\n{}",
        card.title.to_lowercase(),
        notes(card, recipes, true)
    )
}

/// `description:` in a skill's frontmatter with `more` after it.
fn add_to_description(skill: &str, more: &str) -> String {
    let mut done = false;
    let mut out: Vec<String> = skill
        .lines()
        .map(|line| match line.strip_prefix("description:") {
            Some(value) if !done => {
                done = true;
                let value = value.trim();
                let value =
                    serde_json::from_str::<String>(value).unwrap_or_else(|_| value.to_owned());
                let joined = serde_json::to_string(&format!("{value} {more}")).unwrap_or_default();
                format!("description: {joined}")
            }
            _ => line.to_owned(),
        })
        .collect();
    if skill.ends_with('\n') {
        out.push(String::new());
    }
    out.join("\n")
}

/// What the user decided: the direction in a few lines, its recipes one line each, the latest
/// decisions, and where the rest is. It points and never pastes a recipe. `inside` a tab's skill
/// its headings sit one level lower.
fn notes(card: &DirectionCard, recipes: &[&RecipeInfo], inside: bool) -> String {
    let id = &card.id;
    let h = if inside { "###" } else { "##" };
    let lower = card.title.to_lowercase();
    let mut out = format!(
        "What the user decided about this game's {lower}. Daichi writes this {} at the start of every session from \
         `{}` and the recipes in `.daichi/direction/recipes/{id}/`; change those, never this file.\n",
        if inside { "part" } else { "file" },
        card.path,
    );
    let body = card
        .body
        .lines()
        .skip_while(|l| l.trim().is_empty() || l.starts_with("# "))
        .collect::<Vec<_>>()
        .join("\n");
    let body = body.trim();
    let _ = write!(out, "\n{h} The direction\n\n");
    out.push_str(if body.is_empty() {
        "Not written yet."
    } else {
        body
    });
    out.push('\n');

    let _ = write!(out, "\n{h} Recipes\n\n");
    if recipes.is_empty() {
        out.push_str("None yet.\n");
    }
    for info in recipes {
        out.push_str(&recipe_line(info));
        out.push('\n');
    }

    let latest = latest_decisions(card, recipes);
    if !latest.is_empty() {
        let _ = write!(out, "\n{h} Latest decisions\n\n");
        for line in latest {
            let _ = writeln!(out, "- {line}");
        }
    }

    let _ = write!(
        out,
        "\n{h} Using it\n\n\
         - `daichi recipe list {id}` shows each recipe with where the game uses it and what is older or not built yet; \
         `daichi recipe show {id}/<recipe>` prints one step by step.\n\
         - A recipe's board, `daichi board status recipe:{id}/<recipe>`, holds what the user brought and said for it: \
         the place to start.\n\
         - `daichi show clip:<file>` has a reference clip's frames to compare with the game.\n\
         - A file built from a recipe names it (`\"recipe\": \"{id}/<recipe>\"`, a layer made for a step \
         `\"step\": \"<step id>\"`, steps done in plain code in `\"steps\"`), so Daichi can tell what was made from what.\n\
         - When the user decides something new about the {lower}, write it where it lives (the recipe and a line in \
         its `log`, or this card), so the next agent starts from it. `recipes.md` in the `daichi-game` skill says how.\n",
    );
    if card.full.is_some() {
        let _ = writeln!(out, "- The long background: `{}`.", card.full_path);
    }
    out
}

/// One recipe as a line: its name, effort, steps, the recipes it uses, its first sentence and its
/// ref.
fn recipe_line(info: &RecipeInfo) -> String {
    let r = &info.recipe;
    let mut facts = Vec::new();
    if !r.effort.trim().is_empty() {
        facts.push(r.effort.trim().to_owned());
    }
    match r.steps.len() {
        0 => {}
        1 => facts.push("1 step".to_owned()),
        n => facts.push(format!("{n} steps")),
    }
    let mut about = facts.join(", ");
    if !r.uses.is_empty() {
        if !about.is_empty() {
            about.push_str("; ");
        }
        let _ = write!(about, "uses {}", r.uses.join(", "));
    }
    let about = if about.is_empty() {
        String::new()
    } else {
        format!(" ({about})")
    };
    let words = first_sentence(&r.words);
    let words = if words.is_empty() {
        String::new()
    } else {
        format!(": {words}")
    };
    format!(
        "- **{}**{about}{words} `recipe:{}`",
        r.name.trim(),
        info.key
    )
}

fn first_sentence(text: &str) -> String {
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    match text.find(". ") {
        Some(i) => text[..=i].to_owned(),
        None => text,
    }
}

/// The user's newest decisions, dated, newest first: their lines in the recipes' logs and the
/// learned lines they accepted on the card.
fn latest_decisions(card: &DirectionCard, recipes: &[&RecipeInfo]) -> Vec<String> {
    let mut dated: Vec<(String, String)> = Vec::new();
    for info in recipes {
        for entry in &info.recipe.log {
            if entry.by.trim() == "user" && !entry.text.trim().is_empty() {
                dated.push((
                    entry.at.clone(),
                    format!(
                        "{} · {}: {}",
                        entry.at,
                        info.recipe.name.trim(),
                        entry.text.trim()
                    ),
                ));
            }
        }
    }
    for line in &card.learned {
        // Learned lines end `(from <source>, <date>)`.
        let date = line
            .trim_end_matches(')')
            .rsplit(", ")
            .next()
            .filter(|d| d.len() == 10 && d.as_bytes()[4] == b'-')
            .unwrap_or("")
            .to_owned();
        dated.push((date, line.clone()));
    }
    // Newest first; a line with no date keeps its place after the dated ones.
    dated.sort_by(|a, b| b.0.cmp(&a.0));
    dated.into_iter().take(LATEST).map(|(_, l)| l).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn project() -> (tempfile::TempDir, Project) {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        (dir, project)
    }

    #[test]
    fn the_engines_guide_is_a_skill_with_the_games_own_after_it() {
        let (dir, project) = project();
        assert!(engine_skill(&project).is_none());
        let write = |file: &str, text: &str| {
            let path = dir.path().join(".daichi").join(file);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        };
        write(
            "engine/engine.json",
            r#"{ "id": "paper", "label": "Paper" }"#,
        );
        write("engine/guide.md", "# Paper\n");
        write("game/guide.md", "# Yard\n");
        let project = Project::open(dir.path()).unwrap();
        let skill = engine_skill(&project).unwrap();
        assert_eq!(skill.name, "daichi-engine");
        assert!(skill.text.contains("How to build this game with Paper:"));
        assert!(skill.text.ends_with("# Paper\n\n\n# Yard\n"));
    }

    /// An engine a game brought itself, with these files in its folder.
    fn own_engine(files: &[(&str, &str)]) -> (tempfile::TempDir, EnginePack) {
        let dir = tempfile::tempdir().unwrap();
        let folder = dir.path().join(".daichi/engine");
        let facts = ("engine.json", r#"{ "id": "paper", "label": "Paper" }"#);
        for (file, text) in files.iter().chain([&facts]) {
            let path = folder.join(file);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }
        let pack = EnginePack::load(dir.path(), None);
        (dir, pack)
    }

    #[test]
    fn a_shared_text_takes_in_what_the_engine_says_itself() {
        const TEXT: &str = "# Test\n\n<!-- engine -->\nAny engine.\n<!-- loader -->\nWith files.\n<!-- end -->\n<!-- no loader -->\nWithout.\n<!-- end -->\n<!-- end -->\n\nThe end.\n";
        let part = ("guide/test.md", "Paper's way.\n");

        let (_dir, paper) = own_engine(&[]);
        assert_eq!(
            for_engine(TEXT, "test", &paper),
            "# Test\n\nAny engine.\nWithout.\n\nThe end.\n"
        );
        let (_dir, paper) = own_engine(&[("loader/index.ts", "")]);
        assert_eq!(
            for_engine(TEXT, "test", &paper),
            "# Test\n\nAny engine.\nWith files.\n\nThe end.\n"
        );
        let (_dir, paper) = own_engine(&[part]);
        assert_eq!(
            for_engine(TEXT, "test", &paper),
            "# Test\n\nPaper's way.\n\nThe end.\n"
        );
        // Another text's part isn't taken, and one with no place for it gets it at the end.
        assert!(!for_engine(TEXT, "feel", &paper).contains("Paper's way."));
        assert_eq!(
            for_engine("# Test\n", "test", &paper),
            "# Test\n\nPaper's way.\n"
        );
        // A game that has no engine yet reads what one with a loader would.
        let (_dir, project) = project();
        assert!(for_engine(TEXT, "test", project.engine()).contains("With files."));

        // An engine may have parts to copy in without a content loader.
        let parts =
            "<!-- parts -->\nCopied.\n<!-- end -->\n<!-- no parts -->\nBy hand.\n<!-- end -->\n";
        let (_dir, paper) = own_engine(&[("loader/characters.ts", "")]);
        assert_eq!(for_engine(parts, "audio", &paper), "Copied.\n");
        let (_dir, paper) = own_engine(&[]);
        assert_eq!(for_engine(parts, "audio", &paper), "By hand.\n");
    }

    #[test]
    fn every_part_of_an_engines_guide_has_a_skill_to_go_in() {
        let (_dir, project) = project();
        let names: Vec<String> = all(&project, &Registry::builtin())
            .into_iter()
            .map(|s| s.name)
            .collect();
        let engines = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../engines");
        for engine in EnginePack::all() {
            let Ok(parts) = std::fs::read_dir(engines.join(&engine.id).join("guide")) else {
                continue;
            };
            for part in parts {
                let part = part.unwrap().path();
                let name = part.file_stem().unwrap().to_string_lossy();
                assert!(
                    name == "brief" || names.contains(&format!("daichi-{name}")),
                    "{}: no skill daichi-{name}",
                    engine.id
                );
            }
        }
    }

    #[test]
    fn no_text_leaves_a_mark_behind() {
        let (_dir, mut paper) = own_engine(&[]);
        let registry = Registry::builtin();
        let texts = GUIDES
            .iter()
            .map(|(name, text, _)| (*name, *text))
            .chain(
                registry
                    .all()
                    .iter()
                    .map(|s| (s.manifest.id.as_str(), s.skill.as_str())),
            )
            .chain([("brief", crate::sections::MAKE_BRIEF)]);
        for (name, text) in texts {
            let marks = text.lines().filter(|l| l.starts_with("<!-- ")).count();
            let ends = text.lines().filter(|l| *l == "<!-- end -->").count();
            assert_eq!(marks, 2 * ends, "{name}");
            for id in ["paper", ""] {
                id.clone_into(&mut paper.id);
                assert!(!for_engine(text, name, &paper).contains("<!--"), "{name}");
            }
        }
    }

    #[test]
    fn one_skill_per_direction_with_its_recipes_and_decisions() {
        let (_dir, project) = project();
        direction::ensure_default_cards(&project).unwrap();
        let card = project.direction_dir().join("feel.md");
        let text = std::fs::read_to_string(&card).unwrap();
        std::fs::write(
            &card,
            text.replace(
                "card: feel\n",
                "card: feel\nskill: \"Prairie Panic's feel: hits, crits. Load before making any of them.\"\n",
            ),
        )
        .unwrap();
        let dir = project.direction_dir().join("recipes/feel");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(
            dir.join("run-attack.recipe.json"),
            r#"{ "name": "Run attack", "words": "The hero dashes in and hits. Then more.", "effort": "showpiece",
                 "steps": [{ "id": "punch" }], "uses": ["vfx/burst"],
                 "log": [{ "at": "2026-12-06", "by": "user", "text": "No shake." },
                         { "at": "2026-12-07", "by": "agent", "text": "Measured the ring." }] }"#,
        )
        .unwrap();
        direction::learn(&project, "feel", "Hits always freeze", "user", true).unwrap();

        let registry = Registry::builtin();
        let skills = all(&project, &registry);
        let names: Vec<&str> = skills.iter().map(|s| s.name.as_str()).collect();
        // Directions a tab carries get no skill of their own; rules (pitch, code, responsive,
        // done) get none at all.
        let own: Vec<&str> = names
            .iter()
            .copied()
            .filter(|n| n.starts_with(DIRECTION_PREFIX))
            .collect();
        assert_eq!(
            own,
            ["direction-look", "direction-vfx", "direction-writing"]
        );
        assert!(!names.contains(&"daichi-characters"));
        assert_eq!(skill_name(&registry, "feel"), "daichi-feel");
        assert_eq!(skill_name(&registry, "look"), "direction-look");

        let feel = &skills
            .iter()
            .find(|s| s.name == "daichi-feel")
            .unwrap()
            .text;
        let head = feel
            .lines()
            .find(|l| l.starts_with("description:"))
            .unwrap();
        assert!(
            head.contains("Prairie Panic's feel: hits, crits. Load before making any of them.")
        );
        assert!(feel.contains("## This game's feel direction"));
        assert!(feel.contains(
            "- **Run attack** (showpiece, 1 step; uses vfx/burst): The hero dashes in and hits. `recipe:feel/run-attack`"
        ));
        assert!(feel.contains("2026-12-06 · Run attack: No shake."));
        assert!(feel.contains("Hits always freeze"));
        assert!(!feel.contains("Measured the ring"));
        let animation = &skills
            .iter()
            .find(|s| s.name == "daichi-animation")
            .unwrap()
            .text;
        assert!(animation.contains("## This game's animation direction"));
        let look = &skills
            .iter()
            .find(|s| s.name == "direction-look")
            .unwrap()
            .text;
        assert!(look.contains(
            "description: \"Look direction for this game. Load before making or changing its look.\""
        ));
        assert!(look.contains("None yet."));
    }
}
