//! What a reskin can't reach (doc 28): colours and player-facing words written straight in game
//! code instead of the kit or a layout. Read with tree-sitter, so comments and look-alike text
//! never count.
//!
//! - A colour is a string literal like `"#ffd27a"` or a number literal like `0xffd27a`.
//! - A word is a string that stands where the engine's `code.json` says `text`:
//!   `this.add.text(x, y, "Play")`, `.setText("Play")`, `title.text = "Play"`.

use serde::{Deserialize, Serialize};
use tree_sitter::Node;
use ts_rs::TS;

use daichi_project::code_rules::CodeRules;

use crate::code::{Lang, parse};
use crate::rules::{named, text_of};

/// What kind of thing is written in code.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum HardcodedKind {
    Colour,
    Word,
}

/// One colour or word written in code.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Hardcoded {
    pub kind: HardcodedKind,
    /// Project-relative file.
    pub path: String,
    /// 1-based line.
    pub line: u32,
    /// The colour (`#ffd27a`, `0xffd27a`) or the words.
    pub text: String,
    /// The line of code, trimmed.
    pub snippet: String,
}

/// The value of a string literal or a template string with no substitutions.
fn string_value(node: Node<'_>, src: &str) -> Option<String> {
    match node.kind() {
        "string" => {
            let raw = text_of(node, src);
            Some(raw.get(1..raw.len().saturating_sub(1))?.to_owned())
        }
        "template_string" => {
            let mut cursor = node.walk();
            if node
                .named_children(&mut cursor)
                .any(|c| c.kind() == "template_substitution")
            {
                return None;
            }
            let raw = text_of(node, src);
            Some(raw.get(1..raw.len().saturating_sub(1))?.to_owned())
        }
        _ => None,
    }
}

/// `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa`.
#[must_use]
pub fn is_hex_colour(s: &str) -> bool {
    s.strip_prefix('#').is_some_and(|h| {
        matches!(h.len(), 3 | 4 | 6 | 8) && h.chars().all(|c| c.is_ascii_hexdigit())
    })
}

/// `0xrrggbb`: how drawing code takes a colour.
fn is_hex_number(s: &str) -> bool {
    s.strip_prefix("0x")
        .or_else(|| s.strip_prefix("0X"))
        .is_some_and(|h| h.len() == 6 && h.chars().all(|c| c.is_ascii_hexdigit()))
}

/// Words a player could read: at least one letter.
fn is_words(s: &str) -> bool {
    s.chars().any(char::is_alphabetic)
}

/// Colours and words written in one source file, in file order: `(kind, line, text)`.
#[must_use]
pub fn scan(rules: &CodeRules, lang: Lang, src: &str) -> Vec<(HardcodedKind, u32, String)> {
    let Some(tree) = parse(lang, src) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    let mut cursor = tree.walk();
    let mut stack = vec![tree.root_node()];
    while let Some(node) = stack.pop() {
        let line = u32::try_from(node.start_position().row + 1).unwrap_or(u32::MAX);
        match node.kind() {
            "string" => {
                if let Some(v) = string_value(node, src).filter(|v| is_hex_colour(v)) {
                    out.push((HardcodedKind::Colour, line, v));
                }
            }
            "number" => {
                let raw = text_of(node, src);
                if is_hex_number(raw) {
                    out.push((HardcodedKind::Colour, line, raw.to_owned()));
                }
            }
            "call_expression" | "new_expression" | "assignment_expression" => {
                for (_, word) in named(rules, node, src)
                    .into_iter()
                    .filter(|(n, _)| *n == "text")
                {
                    if let Some(v) = string_value(word, src).filter(|v| is_words(v)) {
                        let at = u32::try_from(word.start_position().row + 1).unwrap_or(line);
                        out.push((HardcodedKind::Word, at, v));
                    }
                }
            }
            _ => {}
        }
        cursor.reset(node);
        if cursor.goto_first_child() {
            loop {
                stack.push(cursor.node());
                if !cursor.goto_next_sibling() {
                    break;
                }
            }
        }
    }
    out.sort_by(|a, b| a.1.cmp(&b.1).then(a.2.cmp(&b.2)));
    out.dedup();
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_colours_and_text_words() {
        let src = r##"
// "#ffffff" in a comment never counts
import gem from "./gem.png";
const BG = "#1a2b3c";
export class Shop {
  create() {
    this.add.rectangle(0, 0, 10, 10, 0xffd27a);
    const title = this.add.text(10, 20, "Gem shop", { color: "#fff" });
    title.setText("Buy gems");
    this.make.text({ x: 1, y: 2, text: "Close" });
    new Phaser.GameObjects.Text(this, 0, 0, "Sale!");
    this.add.text(0, 0, `${count} gems`);
    this.add.text(0, 0, "42");
    this.add.image(0, 0, "gem");
    const mask = 0x1;
  }
}
"##;
        let found = scan(
            &daichi_project::EnginePack::known("phaser").unwrap().rules,
            Lang::TypeScript,
            src,
        );
        let got: Vec<String> = found
            .iter()
            .map(|(k, l, t)| format!("{k:?} {l} {t}"))
            .collect();
        assert_eq!(
            got,
            vec![
                "Colour 4 #1a2b3c",
                "Colour 7 0xffd27a",
                "Colour 8 #fff",
                "Word 8 Gem shop",
                "Word 9 Buy gems",
                "Word 10 Close",
                "Word 11 Sale!",
            ]
        );
    }
}
