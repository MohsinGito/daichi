//! Drawings a page is made of (a loop, a curve, a ladder, bars, a strip of screens…), as an agent
//! writes them in a small JSON file: a studied game's page (`mosim_intake::study`) and the game's
//! own page in Design ([`crate::design::journey`]). Any page can use any kind.

use std::path::Path;

use serde::{Deserialize, Deserializer, Serialize};
use serde_json::{Map, Value};
use ts_rs::TS;

/// A number or a word, as text (`"50M+"`, `4.6`).
pub fn any_text<'de, D: Deserializer<'de>>(d: D) -> Result<String, D::Error> {
    Ok(text_of(&Value::deserialize(d)?))
}

/// A JSON value as text.
#[must_use]
pub fn text_of(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        other => other.to_string(),
    }
}

/// A number with its label (`Downloads: 10M+`), and where it comes from.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Stat {
    pub label: String,
    #[serde(deserialize_with = "any_text")]
    pub value: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[serde(default)]
    pub cite: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct GraphNode {
    pub id: String,
    pub label: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shot: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct GraphEdge {
    pub from: String,
    pub to: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct TimelineItem {
    pub at: f64,
    pub label: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shot: Option<String>,
    /// `teach`, `new`, `reward`, `offer`…
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tag: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct FlowNode {
    pub label: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    /// Its share, in percent, when measured.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub share: Option<f64>,
    #[serde(default)]
    pub cite: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Point {
    pub x: f64,
    pub y: f64,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
    #[serde(default)]
    pub cite: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Step {
    pub label: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shot: Option<String>,
    /// The game's own colour for it (`#4fa3ff`), shown as a swatch.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Row {
    pub key: String,
    #[serde(deserialize_with = "any_text")]
    pub text: String,
    #[serde(default)]
    pub cite: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Mark {
    /// Where, in percent of the picture's width and height.
    pub x: f64,
    pub y: f64,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Swatch {
    pub hex: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Span {
    pub label: String,
    /// Seconds.
    pub from: f64,
    pub to: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Person {
    pub name: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub role: Option<String>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quote: Option<String>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shot: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Bar {
    pub label: String,
    pub value: f64,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unit: Option<String>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct StripItem {
    pub file: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub caption: Option<String>,
}

/// One drawing. Any page can use any kind.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "type", rename_all = "lowercase")]
#[ts(export)]
pub enum Block {
    /// A loop, or screens joined by arrows (`layout`: `loop` or `map`).
    Graph {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        layout: Option<String>,
        nodes: Vec<GraphNode>,
        #[serde(default)]
        edges: Vec<GraphEdge>,
    },
    /// Things in time: the first session, events (`unit`: `s`, `min`, `day`).
    Timeline {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        unit: Option<String>,
        items: Vec<TimelineItem>,
    },
    /// Where something comes from and where it goes.
    Flow {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        #[serde(default)]
        sources: Vec<FlowNode>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pool: Option<FlowNode>,
        #[serde(default)]
        sinks: Vec<FlowNode>,
    },
    /// A measured curve; `until`: where measuring stopped.
    Curve {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        x: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        y: Option<String>,
        points: Vec<Point>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        until: Option<f64>,
    },
    /// A ladder: evolution steps, tiers.
    Steps {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        steps: Vec<Step>,
    },
    /// Key numbers, unlocks, prices.
    Rows {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        rows: Vec<Row>,
    },
    /// Who beats who, in a circle.
    Cycle {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        items: Vec<Step>,
    },
    /// One screen explained with numbered marks.
    Annotated {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        shot: String,
        marks: Vec<Mark>,
    },
    /// Its colours, by job.
    Palette {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        colors: Vec<Swatch>,
    },
    /// A moment frame by frame (`length` in seconds), with its clip.
    Timing {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        length: f64,
        rows: Vec<Span>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        clip: Option<String>,
    },
    /// Who's who, with what they say.
    Cast {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        people: Vec<Person>,
    },
    /// Shares and sizes.
    Bars {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        bars: Vec<Bar>,
    },
    /// What players love and hate.
    Voices {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        #[serde(default)]
        good: Vec<String>,
        #[serde(default)]
        bad: Vec<String>,
    },
    /// A strip of pictures.
    Shots {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        items: Vec<StripItem>,
    },
    /// A strip of clips.
    Clips {
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        title: Option<String>,
        #[ts(optional)]
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        items: Vec<StripItem>,
    },
}

impl Block {
    /// Its kind, as written.
    #[must_use]
    pub fn kind(&self) -> &'static str {
        match self {
            Self::Graph { .. } => "graph",
            Self::Timeline { .. } => "timeline",
            Self::Flow { .. } => "flow",
            Self::Curve { .. } => "curve",
            Self::Steps { .. } => "steps",
            Self::Rows { .. } => "rows",
            Self::Cycle { .. } => "cycle",
            Self::Annotated { .. } => "annotated",
            Self::Palette { .. } => "palette",
            Self::Timing { .. } => "timing",
            Self::Cast { .. } => "cast",
            Self::Bars { .. } => "bars",
            Self::Voices { .. } => "voices",
            Self::Shots { .. } => "shots",
            Self::Clips { .. } => "clips",
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Reading: each part on its own, so one that doesn't parse is named and left out

/// Reads a page's file: `None` when it isn't there, a problem when it isn't JSON.
pub fn read_value(path: &Path, problems: &mut Vec<String>, label: &str) -> Option<Value> {
    let text = std::fs::read_to_string(path).ok()?;
    match serde_json::from_str(&text) {
        Ok(v) => Some(v),
        Err(e) => {
            problems.push(format!("{label}: not JSON ({e})"));
            None
        }
    }
}

#[must_use]
pub fn str_of(o: &Map<String, Value>, key: &str) -> Option<String> {
    o.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
}

/// The blocks of a section, each on its own: one that doesn't parse is named and left out.
pub fn blocks_of(o: &Map<String, Value>, label: &str, problems: &mut Vec<String>) -> Vec<Block> {
    let Some(list) = o.get("blocks") else {
        return Vec::new();
    };
    let Some(list) = list.as_array() else {
        problems.push(format!("{label}: `blocks` is not a list"));
        return Vec::new();
    };
    list.iter()
        .enumerate()
        .filter_map(|(i, b)| match serde_json::from_value::<Block>(b.clone()) {
            Ok(b) => Some(b),
            Err(e) => {
                let kind = b.get("type").and_then(Value::as_str).unwrap_or("?");
                problems.push(format!("{label}: block {} ({kind}): {e}", i + 1));
                None
            }
        })
        .collect()
}

pub fn list_of<T: serde::de::DeserializeOwned>(
    o: &Map<String, Value>,
    key: &str,
    label: &str,
    problems: &mut Vec<String>,
) -> Vec<T> {
    let Some(v) = o.get(key) else {
        return Vec::new();
    };
    let Some(list) = v.as_array() else {
        problems.push(format!("{label}: `{key}` is not a list"));
        return Vec::new();
    };
    list.iter()
        .enumerate()
        .filter_map(|(i, x)| match serde_json::from_value::<T>(x.clone()) {
            Ok(x) => Some(x),
            Err(e) => {
                problems.push(format!("{label}: {key} {}: {e}", i + 1));
                None
            }
        })
        .collect()
}
