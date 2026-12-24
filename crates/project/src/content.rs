//! Content files (under `.daichi/content/`, or the game's own in its source, doc 30) and the
//! `kind:id` references that point at them.

use std::fmt;
use std::path::{Path, PathBuf};
use std::str::FromStr;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::{Error, Result, fsutil};

/// What a file under the content folder is, decided by its path alone.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "kebab-case")]
#[ts(export)]
pub enum ContentKind {
    Tokens,
    Slices,
    Component,
    Layout,
    States,
    Actor,
    Scene,
    Feel,
    /// `feel/profile.json`: global feel knobs (juice, shake, hit-stop, number style).
    FeelProfile,
    /// `ui/flows.json`: ordered screens and states the player goes through.
    Flows,
    /// `characters/<id>.character.json`: a character registered for actors ("Use in game").
    Character,
    AudioEvents,
    AudioBuses,
    Catalog,
    /// `ops/<id>.json`: live-ops config the game reads (event calendar, flags, offers).
    Ops,
    /// `ops/<id>.schema.json`: the game's JSON Schema for that config, so Daichi can edit it as a form.
    OpsSchema,
    AssetAliases,
    /// `sheets.json`: which image is in which sprite sheet (written by `daichi art pack`).
    SpriteSheets,
    /// `economy/*.json` and `economy/*.csv` (currencies, sources, SKUs): rows the game loads.
    Economy,
    /// `economy/curves/<id>.csv`: a progression curve (level → value columns).
    Curve,
    /// `config/<id>.json`: one system's tunable values, knob words and presets (doc 18).
    Config,
    /// `characters/<id>.rig.json`: a rigged character baked for the game (doc 19, Use in game).
    Rig,
    /// `.daichi/retention/steps.json`, `levels.json`, `sets.json`: the funnel, levels and player sets.
    Retention,
    /// `.daichi/retention/players/<id>.json`: one player type as numbers.
    RetentionPlayer,
    /// `split-tests.json`: which players get which preset of a tuning file.
    SplitTests,
    /// `kit/colors.json`: the kit's colours by name.
    KitColors,
    /// `kit/texts.json`: text styles by name.
    KitTexts,
    /// `kit/fonts.json`: fonts by name (a family, or `{ family, file }`).
    KitFonts,
    /// `kit/sizes.json`: design size, spacing, radii, touch size.
    KitSizes,
    /// `kit/slices/<folder>/<id>.slice.json`: one 9-slice picture (the folder only arranges).
    Slice,
}

impl ContentKind {
    /// The schema file (in `schemas/`) that validates this kind, if any.
    #[must_use]
    pub fn schema(self) -> Option<&'static str> {
        Some(match self {
            Self::Tokens => "tokens",
            Self::Slices => "slices",
            Self::Component | Self::Layout | Self::Actor => "actor",
            Self::States => "states",
            Self::Scene => "scene",
            Self::Feel => "feel",
            Self::FeelProfile => "feel-profile",
            Self::Flows => "flows",
            Self::Character => "character",
            Self::AudioEvents => "audio-events",
            Self::AudioBuses => "audio-buses",
            Self::Catalog => "monetization",
            Self::AssetAliases => "assets",
            Self::SpriteSheets => "sheets",
            Self::Economy => "economy",
            Self::Config => "config",
            Self::Rig => "rig",
            Self::Retention => "retention",
            Self::RetentionPlayer => "retention-player",
            // Each ops config has its own schema beside it (`ops/<id>.schema.json`); curves are
            // CSV, checked for shape, not by a JSON Schema.
            Self::Ops
            | Self::OpsSchema
            | Self::Curve
            | Self::SplitTests
            | Self::KitColors
            | Self::KitTexts
            | Self::KitFonts
            | Self::KitSizes
            | Self::Slice => return None,
        })
    }

    /// Whether files of this kind make the game's kit: its colours, fonts, texts, sizes, slices.
    #[must_use]
    pub fn is_kit(self) -> bool {
        matches!(
            self,
            Self::Tokens
                | Self::Slices
                | Self::KitColors
                | Self::KitTexts
                | Self::KitFonts
                | Self::KitSizes
                | Self::Slice
        )
    }
}

/// A classified content file: its kind and, for per-item kinds, the id from its file name.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ContentFile {
    pub kind: ContentKind,
    pub id: Option<String>,
}

/// Folders a game's own content files are never read from: installed code, builds, files served
/// as they are, the game's documents (their tables are the plan) and Daichi's own folder.
const NOT_OWNED: [&str; 5] = ["node_modules", "dist", "public", "docs", ".daichi"];

/// Where Daichi keeps what it knows about a game's players: steps, levels, player types, sets.
/// They aren't the game's: no build reads them.
pub const RETENTION_DIR: &str = ".daichi/retention";

/// Classifies one of the game's own content files by its path from the game's root:
/// `<id>.screen.json`, `<id>.actor.json`, `<id>.feel.json`, `<id>.tuning.json` (the numbers the
/// game is tuned by), `<id>.rig.json` (a rigged character Daichi made for the game),
/// `theme.json`, and the files with a folder of their own (`kit/colors.json`,
/// `economy/sources.json`, `audio/events.json`…), in any folder of the game's source. The file name
/// is the id. The [`RETENTION_DIR`] files count too: they are edited the same way.
#[must_use]
pub fn classify_owned(rel: &str) -> Option<ContentFile> {
    if let Some(inner) = rel
        .strip_prefix(RETENTION_DIR)
        .and_then(|r| r.strip_prefix('/'))
    {
        return classify_retention(inner);
    }
    let (folders, name) = rel.rsplit_once('/').unwrap_or(("", rel));
    if folders.split('/').any(|f| NOT_OWNED.contains(&f)) {
        return None;
    }
    if name == "theme.json" {
        return Some(ContentFile {
            kind: ContentKind::Tokens,
            id: None,
        });
    }
    // A kit folder anywhere in the game's source.
    if let Some(at) = rel
        .rfind("kit/")
        .filter(|&i| i == 0 || rel[..i].ends_with('/'))
        && let Some(file) = classify_kit(&rel[at..])
    {
        return Some(file);
    }
    if let Some(file) = classify_foldered(folders, name) {
        return Some(file);
    }
    [
        (ContentKind::Layout, ".screen.json"),
        (ContentKind::Actor, ".actor.json"),
        (ContentKind::Feel, ".feel.json"),
        (ContentKind::Config, ".tuning.json"),
        (ContentKind::Rig, ".rig.json"),
        (ContentKind::Scene, ".scene.json"),
    ]
    .into_iter()
    .find_map(|(kind, suffix)| {
        let id = name.strip_suffix(suffix).filter(|id| !id.is_empty())?;
        Some(ContentFile {
            kind,
            id: Some(id.to_owned()),
        })
    })
}

/// The files known by their name and the folder they are in, wherever the game keeps that folder.
fn classify_foldered(folders: &str, name: &str) -> Option<ContentFile> {
    let whole = |kind| Some(ContentFile { kind, id: None });
    let item = |kind, id: &str| {
        Some(ContentFile {
            kind,
            id: Some(id.to_owned()),
        })
    };
    let (above, folder) = folders.rsplit_once('/').unwrap_or(("", folders));
    match (folder, name) {
        (_, "split-tests.json") => whole(ContentKind::SplitTests),
        ("audio", "events.json") => whole(ContentKind::AudioEvents),
        ("audio", "buses.json") => whole(ContentKind::AudioBuses),
        ("catalog", "monetization.json") => whole(ContentKind::Catalog),
        ("feel", "profile.json") => whole(ContentKind::FeelProfile),
        ("economy", _) => match name.strip_suffix(".json") {
            Some(list) => ECONOMY_LISTS
                .contains(&list)
                .then(|| item(ContentKind::Economy, list))?,
            None => item(ContentKind::Economy, name.strip_suffix(".csv")?),
        },
        ("curves", _) if above == "economy" || above.ends_with("/economy") => {
            item(ContentKind::Curve, name.strip_suffix(".csv")?)
        }
        _ => None,
    }
}

/// The economy's JSON files; any other table of it is a CSV.
pub const ECONOMY_LISTS: [&str; 5] = ["currencies", "sources", "sinks", "unlocks", "tuning"];

/// What Daichi knows about the players, from [`RETENTION_DIR`].
fn classify_retention(inner: &str) -> Option<ContentFile> {
    let (kind, id) = match inner.strip_prefix("players/") {
        Some(player) => (ContentKind::RetentionPlayer, player.strip_suffix(".json")?),
        None => (ContentKind::Retention, inner.strip_suffix(".json")?),
    };
    let known = kind == ContentKind::RetentionPlayer || matches!(id, "steps" | "levels" | "sets");
    (known && !id.contains('/')).then(|| ContentFile {
        kind,
        id: Some(id.to_owned()),
    })
}

/// A kit folder's files, from the folder (`kit/colors.json`, `kit/slices/buttons/ok.slice.json`).
fn classify_kit(rel: &str) -> Option<ContentFile> {
    let whole = |kind| Some(ContentFile { kind, id: None });
    match rel {
        "kit/colors.json" => return whole(ContentKind::KitColors),
        "kit/texts.json" => return whole(ContentKind::KitTexts),
        "kit/fonts.json" => return whole(ContentKind::KitFonts),
        "kit/sizes.json" => return whole(ContentKind::KitSizes),
        _ => {}
    }
    let name = rel.strip_prefix("kit/slices/")?.rsplit('/').next()?;
    let id = name
        .strip_suffix(".slice.json")
        .filter(|id| !id.is_empty())?;
    Some(ContentFile {
        kind: ContentKind::Slice,
        id: Some(id.to_owned()),
    })
}

/// Classifies a content file by the name edits and the live link use for it: a path in the
/// content folder (`ui/shop.layout.json`), or, led by `/`, one of the game's own files by its
/// path from the game's root (`/src/ui/shop.screen.json`).
#[must_use]
pub fn classify_file(file: &str) -> Option<ContentFile> {
    file.strip_prefix('/')
        .map_or_else(|| classify_content(file), classify_owned)
}

/// Where a project's content files are on disk, by the name edits and the live link use.
#[derive(Debug, Clone)]
pub struct ContentPaths {
    /// The game's root.
    pub root: PathBuf,
    /// The content folder (`.daichi/content`).
    pub content: PathBuf,
}

impl ContentPaths {
    /// The file on disk. One of the game's own files must be a content file by name; nothing
    /// else in the game's source is reachable this way.
    pub fn file(&self, file: &str) -> Result<PathBuf> {
        match file.strip_prefix('/') {
            Some(rel) if classify_owned(rel).is_some() => fsutil::join_inside(&self.root, rel),
            Some(_) => Err(Error::OutsideProject(file.to_owned())),
            None => fsutil::join_inside(&self.content, file),
        }
    }

    /// The name of the content file at `path`, if it is one.
    #[must_use]
    pub fn name(&self, path: &Path) -> Option<String> {
        if let Some(inner) = fsutil::relative_slash(&self.content, path) {
            return Some(inner);
        }
        let rel = fsutil::relative_slash(&self.root, path)?;
        classify_owned(&rel).map(|_| format!("/{rel}"))
    }
}

/// Classifies a path relative to the content folder (`ui/shop.layout.json`).
#[must_use]
pub fn classify_content(rel: &str) -> Option<ContentFile> {
    let whole = |kind| Some(ContentFile { kind, id: None });
    match rel {
        "kit/tokens.json" => return whole(ContentKind::Tokens),
        "kit/slices.json" => return whole(ContentKind::Slices),
        "ui/flows.json" => return whole(ContentKind::Flows),
        "assets.json" => return whole(ContentKind::AssetAliases),
        "sheets.json" => return whole(ContentKind::SpriteSheets),
        _ => {}
    }
    if let Some(file) = classify_kit(rel) {
        return Some(file);
    }
    let (dir, file) = rel.split_once('/')?;
    let file_name = file.rsplit('/').next()?;
    let item = |kind, suffix: &str| {
        file_name.strip_suffix(suffix).map(|id| ContentFile {
            kind,
            id: Some(id.to_owned()),
        })
    };
    match dir {
        "kit" if file.starts_with("components/") => item(ContentKind::Component, ".actor.json"),
        "ui" => item(ContentKind::Layout, ".layout.json")
            .or_else(|| item(ContentKind::States, ".states.json")),
        "actors" => item(ContentKind::Actor, ".actor.json"),
        "scenes" => item(ContentKind::Scene, ".scene.json"),
        "feel" => item(ContentKind::Feel, ".feel.json"),
        "characters" => item(ContentKind::Character, ".character.json")
            .or_else(|| item(ContentKind::Rig, ".rig.json")),
        "ops" => {
            item(ContentKind::OpsSchema, ".schema.json").or_else(|| item(ContentKind::Ops, ".json"))
        }
        "config" if !file.contains('/') => item(ContentKind::Config, ".json"),
        _ => None,
    }
}

/// Ids are lowercase, made of letters, digits, `.`, `-` and `_`, and start with a letter or digit.
#[must_use]
pub fn is_valid_id(id: &str) -> bool {
    let mut chars = id.chars();
    chars
        .next()
        .is_some_and(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        && chars
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '.' | '-' | '_'))
}

/// The namespaces of `kind:id` references used by the index, goldens, briefs and the CLI.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum RefKind {
    /// A UI layout (`ui:shop`).
    Ui,
    /// A world actor.
    Actor,
    /// A kit component (`actor: "kit/button-primary"` in a layout).
    Component,
    Scene,
    /// Something that happens in the game; defined by a feel file or an audio event.
    Moment,
    /// A sound event in `audio/events.json`, or a sound the game's code loads by key
    /// (`this.load.audio("jump", …)`, doc 29).
    Sound,
    Product,
    Placement,
    Slice,
    /// A text style in `tokens.text`.
    Style,
    Color,
    Font,
    Bus,
    /// A release task (`.daichi/releases/<id>/tasks/<task>.md`).
    Task,
    /// A doc under `docs`.
    Doc,
    /// A Direction card.
    Direction,
    /// An asset file (image, audio, model) by path.
    Asset,
    /// A character (`.daichi/characters/<id>`), usable from actors once registered.
    Character,
    /// A UI flow in `ui/flows.json`.
    Flow,
    /// An art request under `.daichi/art/<id>`.
    Art,
    /// A reference game's contact sheet (`reference:<source>/<sheet>`), a golden for art and feel jobs.
    Reference,
    /// A currency in `economy/currencies.json` (`economy.currency('gold')`).
    Currency,
    /// Where a currency comes from, in `economy/sources.json` (`economy.reward('level.complete')`).
    Source,
    /// Where it goes, in `economy/sinks.json` (`economy.cost('sword.upgrade')`).
    Sink,
    /// A progression curve, `economy/curves/<id>.csv` (`economy.curve('player-xp')`).
    Curve,
    /// Something that opens on a progress track, in `economy/unlocks.json`.
    Unlock,
    /// A named knob in `economy/tuning.json` (`economy.tune('enemy.hp', 100)`).
    Tune,
    /// A config file or a path in it (`config:player`, `config:player.jump.height`, doc 18).
    Config,
    /// A situation the game can jump to: a `.daichi/scenarios/**/<id>.scenario.ts` file (doc 29), or one
    /// registered in code with `daichi.scenario('jump-pit', …)`.
    Scenario,
    /// A rigged character's move (`move:wren/slash`, doc 19), listed in its shipped
    /// `characters/<id>.character.json`.
    Move,
    /// A first-session step in `.daichi/retention/steps.json` (`retention.step('first-kill')`).
    Step,
    /// A level in `.daichi/retention/levels.json` (`retention.level('forest-1')`).
    Level,
    /// A player type, `.daichi/retention/players/<id>.json`.
    Player,
    /// A release, `.daichi/releases/<id>/release.md` (doc 23).
    Release,
    /// A feature: a `### <id> · <title>` block in a release's `release.md`.
    Feature,
    /// A live-ops config, `ops/<id>.json`.
    Ops,
    /// A task's request for another tab (`request:prologue/2`): its checklist line tagged
    /// `[art]`, `[animation]`…, numbered from 1 among the task's checklist lines.
    Request,
    /// An image key the game's code loads (`this.load.image("dino", …)`) and draws
    /// (`this.add.image(x, y, "dino")`), doc 29.
    Texture,
    /// A direction's recipe, `.daichi/direction/recipes/<card>/<id>.recipe.json`
    /// (`recipe:feel/run-attack`).
    Recipe,
}

impl RefKind {
    pub const ALL: [Self; 39] = [
        Self::Ui,
        Self::Actor,
        Self::Component,
        Self::Scene,
        Self::Moment,
        Self::Sound,
        Self::Product,
        Self::Placement,
        Self::Slice,
        Self::Style,
        Self::Color,
        Self::Font,
        Self::Bus,
        Self::Task,
        Self::Doc,
        Self::Direction,
        Self::Asset,
        Self::Character,
        Self::Flow,
        Self::Art,
        Self::Reference,
        Self::Currency,
        Self::Source,
        Self::Sink,
        Self::Curve,
        Self::Unlock,
        Self::Tune,
        Self::Config,
        Self::Scenario,
        Self::Move,
        Self::Step,
        Self::Level,
        Self::Player,
        Self::Release,
        Self::Feature,
        Self::Ops,
        Self::Request,
        Self::Texture,
        Self::Recipe,
    ];

    #[must_use]
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Ui => "ui",
            Self::Actor => "actor",
            Self::Component => "component",
            Self::Scene => "scene",
            Self::Moment => "moment",
            Self::Sound => "sound",
            Self::Product => "product",
            Self::Placement => "placement",
            Self::Slice => "slice",
            Self::Style => "style",
            Self::Color => "color",
            Self::Font => "font",
            Self::Bus => "bus",
            Self::Task => "task",
            Self::Doc => "doc",
            Self::Direction => "direction",
            Self::Asset => "asset",
            Self::Character => "character",
            Self::Flow => "flow",
            Self::Art => "art",
            Self::Reference => "reference",
            Self::Currency => "currency",
            Self::Source => "source",
            Self::Sink => "sink",
            Self::Curve => "curve",
            Self::Unlock => "unlock",
            Self::Tune => "tune",
            Self::Config => "config",
            Self::Scenario => "scenario",
            Self::Move => "move",
            Self::Step => "step",
            Self::Level => "level",
            Self::Player => "player",
            Self::Release => "release",
            Self::Feature => "feature",
            Self::Ops => "ops",
            Self::Request => "request",
            Self::Texture => "texture",
            Self::Recipe => "recipe",
        }
    }
}

impl fmt::Display for RefKind {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for RefKind {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        // Board cards became release tasks (doc 23).
        let s = if s == "card" { "task" } else { s };
        Self::ALL
            .into_iter()
            .find(|k| k.as_str() == s)
            .ok_or_else(|| format!("unknown reference kind {s:?}"))
    }
}

/// A parsed `kind:id[@state]` reference, e.g. `ui:shop@long` or `moment:chest.open`.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct ContentRef {
    pub kind: RefKind,
    pub id: String,
    pub state: Option<String>,
}

impl ContentRef {
    #[must_use]
    pub fn new(kind: RefKind, id: impl Into<String>) -> Self {
        Self {
            kind,
            id: id.into(),
            state: None,
        }
    }

    /// The reference without its state: `ui:shop`.
    #[must_use]
    pub fn key(&self) -> String {
        format!("{}:{}", self.kind, self.id)
    }
}

impl fmt::Display for ContentRef {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}:{}", self.kind, self.id)?;
        if let Some(state) = &self.state {
            write!(f, "@{state}")?;
        }
        Ok(())
    }
}

impl FromStr for ContentRef {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let (kind, rest) = s
            .split_once(':')
            .ok_or_else(|| format!("expected kind:id, got {s:?}"))?;
        let kind = kind.parse()?;
        let (id, state) = match rest.split_once('@') {
            Some((id, state)) => (id, Some(state.to_owned())),
            None => (rest, None),
        };
        if id.is_empty() {
            return Err(format!("empty id in {s:?}"));
        }
        Ok(Self {
            kind,
            id: id.to_owned(),
            state,
        })
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn classifies_the_games_own_content_files() {
        let kind = |rel| classify_owned(rel).map(|f| (f.kind, f.id));
        assert_eq!(
            kind("src/ui/shop.screen.json"),
            Some((ContentKind::Layout, Some("shop".into())))
        );
        assert_eq!(
            kind("hero.actor.json"),
            Some((ContentKind::Actor, Some("hero".into())))
        );
        assert_eq!(
            kind("src/fx/crit.feel.json"),
            Some((ContentKind::Feel, Some("crit".into())))
        );
        assert_eq!(kind("src/theme.json"), Some((ContentKind::Tokens, None)));
        assert_eq!(
            kind("src/economy/sources.json"),
            Some((ContentKind::Economy, Some("sources".into())))
        );
        assert_eq!(
            kind("economy/curves/player-xp.csv"),
            Some((ContentKind::Curve, Some("player-xp".into())))
        );
        assert_eq!(
            kind("src/data/audio/events.json"),
            Some((ContentKind::AudioEvents, None))
        );
        assert_eq!(
            kind(".daichi/retention/steps.json"),
            Some((ContentKind::Retention, Some("steps".into())))
        );
        assert_eq!(
            kind(".daichi/retention/players/whale.json"),
            Some((ContentKind::RetentionPlayer, Some("whale".into())))
        );
        for not in [
            "src/data.json",
            "src/economy/notes.json",
            "src/events.json",
            ".daichi/retention/notes.json",
            "package.json",
            "node_modules/x/a.actor.json",
            "public/a.screen.json",
            ".daichi/content/actors/hero.actor.json",
            "dist/theme.json",
            "src/.screen.json",
        ] {
            assert_eq!(kind(not), None, "{not}");
        }
        assert!(classify_file("/src/ui/shop.screen.json").is_some());
        assert!(classify_file("ui/shop.layout.json").is_some());
        assert!(classify_file("src/ui/shop.screen.json").is_none());

        let paths = ContentPaths {
            root: PathBuf::from("/game"),
            content: PathBuf::from("/game/.daichi/content"),
        };
        assert_eq!(
            paths.file("/src/ui/shop.screen.json").unwrap(),
            PathBuf::from("/game/src/ui/shop.screen.json")
        );
        assert_eq!(
            paths.file("ui/shop.layout.json").unwrap(),
            PathBuf::from("/game/.daichi/content/ui/shop.layout.json")
        );
        assert!(paths.file("/src/main.ts").is_err());
        assert!(paths.file("/../x.screen.json").is_err());
        assert_eq!(
            paths
                .name(Path::new("/game/src/ui/shop.screen.json"))
                .as_deref(),
            Some("/src/ui/shop.screen.json")
        );
        assert_eq!(
            paths
                .name(Path::new("/game/.daichi/content/ui/shop.layout.json"))
                .as_deref(),
            Some("ui/shop.layout.json")
        );
        assert_eq!(paths.name(Path::new("/game/src/main.ts")), None);
    }

    use super::*;
}
