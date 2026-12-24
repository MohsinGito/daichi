//! Definitions and references in the game's content files.

use daichi_project::content::{ContentFile, ContentKind};
use serde_json::Value;

use crate::facts::{FileFacts, ItemFact, RefFact, line_of_json_string};
use crate::model::RefSource;

/// Node keys whose string value names a colour token (unless it is a literal like `#fff`).
const COLOR_KEYS: [&str; 5] = ["color", "fill", "stroke", "strokeColor", "tint"];

/// Analyzes one content file. Invalid JSON yields no facts (the schema check reports it).
#[must_use]
pub fn analyze(file: &ContentFile, text: &str) -> FileFacts {
    let mut facts = FileFacts::default();
    if file.kind == ContentKind::Curve {
        // A CSV: the file is the definition.
        if let Some(id) = &file.id {
            let title = text.lines().next().map(str::trim).filter(|h| !h.is_empty());
            facts.items.push(ItemFact {
                kind: "curve",
                id: id.clone(),
                line: Some(1),
                category: None,
                title: title.map(str::to_owned),
            });
        }
        return facts;
    }
    let Ok(json) = serde_json::from_str::<Value>(text) else {
        return facts;
    };
    let mut cx = Cx {
        text,
        facts: &mut facts,
    };
    let id = file.id.clone().unwrap_or_default();
    match file.kind {
        ContentKind::Layout => {
            cx.node_file("ui", &id, &json);
            if let Some(states) = json.get("states").and_then(Value::as_object) {
                cx.facts.states = Some((id.clone(), states.keys().cloned().collect()));
            }
        }
        ContentKind::Actor => cx.node_file("actor", &id, &json),
        ContentKind::Scene => cx.node_file("scene", &id, &json),
        ContentKind::Feel => cx.feel(&id, &json),
        ContentKind::Tokens => {
            cx.tokens(&json);
            if let Some(slices) = json.get("slices") {
                cx.keyed("slice", slices, |cx, from, value| {
                    cx.asset_ref(from, value.get("image"));
                });
            }
        }
        ContentKind::AudioEvents => cx.keyed("sound", &json, |cx, from, value| {
            if let Some(bus) = value.get("bus").and_then(Value::as_str) {
                cx.reference("bus", bus, Some(from));
            }
            for clip in value
                .get("clips")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
            {
                cx.asset_ref(from, Some(clip));
            }
        }),
        ContentKind::AudioBuses => cx.keyed("bus", &json, |_, _, _| {}),
        ContentKind::KitColors => cx.tokens(&serde_json::json!({ "color": json })),
        ContentKind::KitTexts => cx.tokens(&serde_json::json!({ "text": json })),
        ContentKind::KitFonts => cx.tokens(&serde_json::json!({ "font": json })),
        ContentKind::Slice => {
            cx.define("slice", &id, None, None);
            cx.asset_ref(&format!("slice:{id}"), json.get("image"));
        }
        ContentKind::Catalog => cx.catalog(&json),
        ContentKind::Economy => cx.economy(&id, &json),
        ContentKind::Config => cx.config(&id, &json),
        ContentKind::Retention => cx.retention(&id, &json),
        ContentKind::RetentionPlayer => {
            let title = json.get("name").and_then(Value::as_str);
            cx.define("player", &id, None, title);
        }
        ContentKind::FeelProfile
        | ContentKind::Curve
        | ContentKind::SplitTests
        | ContentKind::KitSizes
        | ContentKind::Rig
        | ContentKind::Sheet => {}
    }
    // A screen, actor, scene or moment may name the recipe it was made from
    // (`"recipe": "feel/run-attack"`).
    let from = match file.kind {
        ContentKind::Layout => format!("ui:{id}"),
        ContentKind::Actor => format!("actor:{id}"),
        ContentKind::Scene => format!("scene:{id}"),
        ContentKind::Feel => format!("moment:{id}"),
        _ => String::new(),
    };
    // …and the Scenario that shows it in the game (`"see": "fight.boss"`).
    for (key, kind) in [("recipe", "recipe"), ("see", "scenario")] {
        if let Some(to) = json
            .get(key)
            .and_then(Value::as_str)
            .filter(|_| !from.is_empty())
        {
            cx.reference(kind, to.trim_start_matches("recipe:"), Some(&from));
        }
    }
    facts
}

struct Cx<'a> {
    text: &'a str,
    facts: &'a mut FileFacts,
}

impl Cx<'_> {
    fn define(
        &mut self,
        kind: &'static str,
        id: &str,
        category: Option<&str>,
        title: Option<&str>,
    ) {
        let line = line_of_json_string(self.text, id).or(Some(1));
        self.facts.items.push(ItemFact {
            kind,
            id: id.to_owned(),
            line,
            category: category.map(str::to_owned),
            title: title.map(str::to_owned),
        });
    }

    fn reference(&mut self, kind: &'static str, id: &str, from: Option<&str>) {
        if id.is_empty() || id.starts_with('@') {
            return;
        }
        self.facts.refs.push(RefFact {
            kind,
            id: id.to_owned(),
            from_ref: from.map(str::to_owned),
            line: line_of_json_string(self.text, id),
            col: None,
            source: RefSource::Content,
            snippet: None,
        });
    }

    fn asset_ref(&mut self, from: &str, value: Option<&Value>) {
        if let Some(path) = value.and_then(Value::as_str) {
            self.reference("asset", path, Some(from));
        }
    }

    /// Screens, actors and scenes: one item plus the refs in its node tree.
    fn node_file(&mut self, kind: &'static str, id: &str, json: &Value) {
        let category = json.get("category").and_then(Value::as_str);
        let title = json
            .get("root")
            .and_then(|r| r.get("name"))
            .and_then(Value::as_str);
        self.define(kind, id, category, title);
        let from = format!("{kind}:{id}");
        if let Some(root) = json.get("root") {
            self.node(&from, root);
        }
    }

    fn node(&mut self, from: &str, node: &Value) {
        let str_of = |key| node.get(key).and_then(Value::as_str);
        if let Some(style) = str_of("style") {
            self.reference("style", style, Some(from));
        }
        if let Some(slice) = str_of("slice") {
            self.reference("slice", slice, Some(from));
        }
        if let Some(actor) = str_of("actor") {
            self.reference("actor", actor, Some(from));
        }
        if let Some(actor) = node
            .get("repeat")
            .and_then(|r| r.get("actor"))
            .and_then(Value::as_str)
        {
            self.reference("actor", actor, Some(from));
        }
        self.asset_ref(from, node.get("image"));
        self.asset_ref(from, node.get("model"));
        if let Some(character) = str_of("character") {
            self.reference("character", character, Some(from));
        }
        for key in COLOR_KEYS {
            if let Some(color) = str_of(key).filter(|c| !c.starts_with('#')) {
                self.reference("color", color, Some(from));
            }
        }
        for child in node
            .get("children")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
        {
            self.node(from, child);
        }
    }

    fn feel(&mut self, id: &str, json: &Value) {
        self.define(
            "moment",
            id,
            Some("feel"),
            json.get("label").and_then(Value::as_str),
        );
        let from = format!("moment:{id}");
        for layer in json
            .get("layers")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
        {
            if layer.get("type").and_then(Value::as_str) != Some("sound") {
                self.asset_ref(&from, layer.get("image"));
                for frame in ["image", "frames"]
                    .iter()
                    .filter_map(|k| layer.get(*k).and_then(Value::as_array))
                    .flatten()
                {
                    self.asset_ref(&from, Some(frame));
                }
                continue;
            }
            let sound = ["sound", "event", "id"]
                .iter()
                .find_map(|k| layer.get(*k).and_then(Value::as_str));
            if let Some(sound) = sound {
                self.reference("sound", sound, Some(&from));
            }
        }
    }

    fn tokens(&mut self, json: &Value) {
        for (name, _) in json
            .get("color")
            .and_then(Value::as_object)
            .into_iter()
            .flatten()
        {
            self.define("color", name, Some("color"), None);
        }
        for (name, _) in json
            .get("font")
            .and_then(Value::as_object)
            .into_iter()
            .flatten()
        {
            self.define("font", name, Some("font"), None);
        }
        for (name, style) in json
            .get("text")
            .and_then(Value::as_object)
            .into_iter()
            .flatten()
        {
            self.define("style", name, Some("text"), None);
            let from = format!("style:{name}");
            if let Some(font) = style.get("font").and_then(Value::as_str) {
                self.reference("font", font, Some(&from));
            }
            for key in ["color", "strokeColor"] {
                if let Some(color) = style
                    .get(key)
                    .and_then(Value::as_str)
                    .filter(|c| !c.starts_with('#'))
                {
                    self.reference("color", color, Some(&from));
                }
            }
        }
    }

    /// Files that are a map of `id → definition` (slices, audio events, buses).
    fn keyed(
        &mut self,
        kind: &'static str,
        json: &Value,
        mut each: impl FnMut(&mut Self, &str, &Value),
    ) {
        for (id, value) in json.as_object().into_iter().flatten() {
            if id.starts_with('$') {
                continue;
            }
            let category = value.get("bus").and_then(Value::as_str);
            self.define(kind, id, category, None);
            each(self, &format!("{kind}:{id}"), value);
        }
    }

    /// `economy/<list>.json` (doc 17): currencies, sources, sinks, unlocks and tuning define ids;
    /// sources and sinks name currencies (`gives`/`costs` keys, `currency`) and curves.
    fn economy(&mut self, file: &str, json: &Value) {
        let kind = match file {
            "currencies" => "currency",
            "sources" => "source",
            "sinks" => "sink",
            "unlocks" => "unlock",
            "tuning" => "tune",
            _ => return,
        };
        let rows = json
            .get(file)
            .and_then(Value::as_array)
            .into_iter()
            .flatten();
        let mut seen = std::collections::HashSet::new();
        for row in rows {
            let Some(id) = row.get("id").and_then(Value::as_str) else {
                continue;
            };
            // Rows with the same id add up to one source or sink.
            if seen.insert(id.to_owned()) {
                let category = ["kind", "group", "track"]
                    .iter()
                    .find_map(|k| row.get(*k).and_then(Value::as_str));
                self.define(kind, id, category, row.get("name").and_then(Value::as_str));
            }
            if !matches!(kind, "source" | "sink") {
                continue;
            }
            let from = format!("{kind}:{id}");
            if let Some(currency) = row.get("currency").and_then(Value::as_str) {
                self.reference("currency", currency, Some(&from));
            }
            for map in ["gives", "costs"] {
                for currency in row
                    .get(map)
                    .and_then(Value::as_object)
                    .into_iter()
                    .flatten()
                {
                    self.reference("currency", currency.0, Some(&from));
                }
            }
            if let Some(curve) = row.get("curve").and_then(Value::as_str) {
                self.reference("curve", curve, Some(&from));
            }
        }
    }

    /// `<id>.tuning.json` (doc 18): the file is `config:<id>`, and every path in its values is
    /// `config:<id>.<path>` (list rows by index). Knob and file `see`s reference scenarios.
    fn config(&mut self, id: &str, json: &Value) {
        self.define(
            "config",
            id,
            Some("file"),
            json.get("name").and_then(Value::as_str),
        );
        let mut paths = Vec::new();
        if let Some(values) = json.get("values") {
            config_paths(values, id, &mut paths);
        }
        for path in paths {
            self.facts.items.push(ItemFact {
                kind: "config",
                id: path,
                line: None,
                category: Some("path".to_owned()),
                title: None,
            });
        }
        let from = format!("config:{id}");
        if let Some(see) = json.get("see").and_then(Value::as_str) {
            self.reference("scenario", see, Some(&from));
        }
        for (path, knob) in json
            .get("knobs")
            .and_then(Value::as_object)
            .into_iter()
            .flatten()
        {
            if let Some(see) = knob.get("see").and_then(Value::as_str) {
                let from = format!("config:{id}.{}", path.replace("[*]", ""));
                self.reference("scenario", see, Some(&from));
            }
        }
    }

    /// `.daichi/retention/<list>.json`: steps and levels define ids (a step names its level);
    /// sets name player types.
    fn retention(&mut self, file: &str, json: &Value) {
        let rows = json
            .get(file)
            .and_then(Value::as_array)
            .into_iter()
            .flatten();
        for row in rows {
            let Some(id) = row.get("id").and_then(Value::as_str) else {
                continue;
            };
            match file {
                "steps" => {
                    self.define("step", id, None, row.get("says").and_then(Value::as_str));
                    if let Some(level) = row.get("level").and_then(Value::as_str) {
                        self.reference("level", level, Some(&format!("step:{id}")));
                    }
                }
                "levels" => self.define("level", id, None, row.get("name").and_then(Value::as_str)),
                "sets" => {
                    for player in row
                        .get("mix")
                        .and_then(Value::as_object)
                        .into_iter()
                        .flatten()
                    {
                        self.reference("player", player.0, None);
                    }
                }
                _ => return,
            }
        }
    }

    fn catalog(&mut self, json: &Value) {
        for (key, kind) in [("products", "product"), ("placements", "placement")] {
            match json.get(key) {
                Some(Value::Array(list)) => {
                    for entry in list {
                        if let Some(id) = entry.get("id").and_then(Value::as_str) {
                            let title = entry.get("name").and_then(Value::as_str);
                            let category = entry.get("type").and_then(Value::as_str);
                            self.define(kind, id, category, title);
                        }
                    }
                }
                Some(Value::Object(map)) => {
                    for id in map.keys() {
                        self.define(kind, id, None, None);
                    }
                }
                _ => {}
            }
        }
    }
}

/// Most paths one config file defines; a huge table stops at its first rows.
const MAX_CONFIG_PATHS: usize = 2_000;

/// Every path under a config's values, dotted (`player.jump.height`, `waves.0.count`).
fn config_paths(value: &Value, prefix: &str, out: &mut Vec<String>) {
    let child = |key: String, v: &Value, out: &mut Vec<String>| {
        if out.len() >= MAX_CONFIG_PATHS {
            return;
        }
        let path = format!("{prefix}.{key}");
        out.push(path.clone());
        config_paths(v, &path, out);
    };
    match value {
        Value::Object(map) => {
            for (k, v) in map {
                child(k.clone(), v, out);
            }
        }
        // `[x, y]` vectors and number lists are one value; lists of records go row by row.
        Value::Array(list) if list.iter().any(|v| v.is_object() || v.is_array()) => {
            for (i, v) in list.iter().enumerate() {
                child(i.to_string(), v, out);
            }
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(path: &str, text: &str) -> FileFacts {
        analyze(&daichi_project::content::classify(path).unwrap(), text)
    }

    #[test]
    fn screens_feel_and_the_theme() {
        let shop = run(
            "src/ui/shop.screen.json",
            r#"{ "see": "shop-open", "states": { "default": {}, "broke": {} },
                 "root": { "name": "Shop", "type": "group", "children": [
                   { "name": "Buy", "actor": "button", "style": "title" } ] } }"#,
        );
        assert_eq!(
            (shop.items[0].kind, shop.items[0].id.as_str()),
            ("ui", "shop")
        );
        assert_eq!(
            shop.states,
            Some((
                "shop".to_owned(),
                vec!["default".to_owned(), "broke".to_owned()]
            ))
        );
        let refs: Vec<_> = shop.refs.iter().map(|r| (r.kind, r.id.as_str())).collect();
        assert!(refs.contains(&("actor", "button")), "{refs:?}");
        assert!(refs.contains(&("scenario", "shop-open")), "{refs:?}");

        let feel = run("src/crit.feel.json", r#"{ "layers": [] }"#);
        assert_eq!(
            (feel.items[0].kind, feel.items[0].id.as_str()),
            ("moment", "crit")
        );

        let theme = run(
            "src/theme.json",
            r##"{ "color": { "ink": "#111" }, "slices": { "panel": { "image": "ui/panel.png" } } }"##,
        );
        let kinds: Vec<_> = theme.items.iter().map(|i| i.kind).collect();
        assert_eq!(kinds, ["color", "slice"]);
    }

    #[test]
    fn economy_lists_and_curves() {
        let sources = run(
            "economy/sources.json",
            r#"{ "sources": [
                { "id": "level.complete", "name": "Finish a level", "gives": { "gold": 50, "xp": 120 } },
                { "id": "daily.login", "currency": "gems", "amount": 5 },
                { "id": "daily.login", "currency": "gold", "amount": 10 },
                { "id": "chapter.chest", "curve": "chapter-reward", "currency": "gold" } ] }"#,
        );
        let items: Vec<_> = sources
            .items
            .iter()
            .map(|i| format!("{}:{}", i.kind, i.id))
            .collect();
        assert_eq!(
            items,
            [
                "source:level.complete",
                "source:daily.login",
                "source:chapter.chest"
            ]
        );
        assert_eq!(sources.items[0].title.as_deref(), Some("Finish a level"));
        let refs: Vec<_> = sources
            .refs
            .iter()
            .map(|r| {
                format!(
                    "{} {}:{}",
                    r.from_ref.as_deref().unwrap_or(""),
                    r.kind,
                    r.id
                )
            })
            .collect();
        assert_eq!(
            refs,
            [
                "source:level.complete currency:gold",
                "source:level.complete currency:xp",
                "source:daily.login currency:gems",
                "source:daily.login currency:gold",
                "source:chapter.chest currency:gold",
                "source:chapter.chest curve:chapter-reward"
            ]
        );

        let currencies = run(
            "economy/currencies.json",
            r#"{ "$schema": "x", "currencies": [ { "id": "gold", "name": "Gold", "kind": "soft" } ] }"#,
        );
        assert_eq!(currencies.items[0].kind, "currency");
        assert_eq!(currencies.items[0].category.as_deref(), Some("soft"));
        let tuning = run(
            "economy/tuning.json",
            r#"{ "tuning": [ { "id": "enemy.hp", "value": 100, "group": "Combat" } ] }"#,
        );
        assert_eq!(tuning.items[0].kind, "tune");
        let skus = run("economy/skus.csv", "id,gold\na,100\n");
        assert_eq!(skus.items, [] as [ItemFact; 0]);

        let curve = run("economy/curves/player-xp.csv", "level,xp\n1,100\n2,180\n");
        assert_eq!(
            (curve.items[0].kind, curve.items[0].id.as_str()),
            ("curve", "player-xp")
        );
        assert_eq!(curve.items[0].title.as_deref(), Some("level,xp"));
    }
}
