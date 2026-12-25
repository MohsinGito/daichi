//! What Daichi keeps about the game in its own folder: characters being made in the Animation tab
//! (`.daichi/characters/<id>/character.json`), their moves (`moves/<name>.move.json`), and the
//! directions' recipes (`.daichi/direction/recipes/<card>/<id>.recipe.json`).

use serde_json::Value;

use crate::facts::{FileFacts, ItemFact, RefFact, line_of_json_string};
use crate::model::RefSource;

/// What a studio file is, by its project-relative path.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum StudioFile {
    Character(String),
    /// `(character, move)`.
    Move(String, String),
    /// `(card, recipe)`.
    Recipe(String, String),
}

#[must_use]
pub fn classify(rel: &str) -> Option<StudioFile> {
    if let Some(rest) = rel.strip_prefix(".daichi/direction/recipes/") {
        let (card, file) = rest.split_once('/')?;
        let id = file.strip_suffix(".recipe.json")?;
        return (!id.contains('/')).then(|| StudioFile::Recipe(card.to_owned(), id.to_owned()));
    }
    let rest = rel.strip_prefix(".daichi/characters/")?;
    let mut parts = rest.split('/');
    match (parts.next(), parts.next(), parts.next(), parts.next()) {
        (Some(id), Some("character.json"), None, None) => {
            Some(StudioFile::Character(id.to_owned()))
        }
        (Some(id), Some("moves"), Some(file), None) => file
            .strip_suffix(".move.json")
            .map(|name| StudioFile::Move(id.to_owned(), name.to_owned())),
        _ => None,
    }
}

/// What a studio file defines (a character, a move, a recipe) and what it points at.
#[must_use]
pub fn analyze(file: &StudioFile, text: &str) -> FileFacts {
    let mut facts = FileFacts::default();
    let json: Value = serde_json::from_str(text).unwrap_or_default();
    let field = |key: &str| json.get(key).and_then(Value::as_str).map(str::to_owned);
    match file {
        StudioFile::Character(id) => facts.items.push(ItemFact {
            kind: "character",
            id: id.clone(),
            line: Some(1),
            category: field("dim"),
            title: field("name"),
        }),
        StudioFile::Move(character, name) => {
            let me = format!("{character}/{name}");
            facts.items.push(ItemFact {
                kind: "move",
                id: me.clone(),
                line: Some(1),
                category: None,
                title: None,
            });
            // The moments and sounds its beats play.
            for beat in json
                .get("beats")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
            {
                for kind in ["moment", "sound"] {
                    if let Some(id) = beat.get(kind).and_then(Value::as_str) {
                        facts.refs.push(RefFact {
                            kind,
                            id: id.to_owned(),
                            from_ref: Some(format!("move:{me}")),
                            line: line_of_json_string(text, id),
                            col: None,
                            source: RefSource::Content,
                            snippet: None,
                        });
                    }
                }
            }
        }
        StudioFile::Recipe(card, id) => {
            let me = format!("{card}/{id}");
            facts.items.push(ItemFact {
                kind: "recipe",
                id: me.clone(),
                line: Some(1),
                category: field("effort"),
                title: field("name"),
            });
            // The recipes in other directions it is made of.
            for used in json
                .get("uses")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
            {
                if let Some(other) = used.as_str() {
                    facts.refs.push(RefFact {
                        kind: "recipe",
                        id: other.trim_start_matches("recipe:").to_owned(),
                        from_ref: Some(format!("recipe:{me}")),
                        line: None,
                        col: None,
                        source: RefSource::Content,
                        snippet: None,
                    });
                }
            }
        }
    }
    facts
}
