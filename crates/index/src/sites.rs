//! Edit sites (plan doc 25 Part B): places in game code where a hand edit can safely change a
//! value. A site is the call that made an object (`this.add.image(640, 288, "dino")`), plus the
//! setters chained on it or called later on its variable (`.setScale(2)`, `dino.setDepth(3)`) and
//! assignments (`dino.x = 640`).
//!
//! Each value is a **literal** (editable), a **constant** (`const JUMP = 300` in the same file,
//! edited at the constant) or **computed** (read-only). Which calls make objects and where they
//! hold a value is the engine's to say ([`CodeRules`]).
//!
//! Sites are found again from the current text on every edit (by position, then by kind), and an
//! edit only ever replaces a literal's bytes. A result that doesn't parse is refused.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write as _;

use daichi_project::code_rules::{Arg, CodeRules, Gives, Line, What};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tree_sitter::{Node, Point, Tree};
use ts_rs::TS;

use crate::code::{Lang, parse};
use crate::rules::{Call, Place, args_of, each, place, text_of};

/// How a property's value is written in code.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum ValueKind {
    /// A number, string, boolean or `0x…` colour: editable.
    Literal,
    /// A `const` bound to a literal in the same file: editable at the constant.
    Constant,
    /// Anything else: read-only.
    Computed,
    /// Not set at this site (the object keeps its default); an edit adds the call that sets it.
    Absent,
}

/// One property's value at a site, for the inspector.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct SiteValue {
    pub kind: ValueKind,
    /// The expression as written (`640`, `width / 2`, `JUMP`).
    pub text: String,
    /// The literal's value (for literals and constants).
    #[ts(optional, type = "unknown")]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<Value>,
    /// The same argument also sets another property (`setScale(2)` sets x and y).
    pub shared: bool,
}

/// A call that made an object.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EditSite {
    /// 1-based line and column of the call.
    pub line: u32,
    pub col: u32,
    /// Its name: `add.image`, `new Image`.
    pub name: String,
    /// The variable it is stored in (`dino`, `this.dino`), if any.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub var: Option<String>,
    /// The call as written, shortened.
    pub text: String,
}

/// One property change to write.
#[derive(Debug, Clone, PartialEq)]
pub struct Change {
    pub prop: String,
    pub value: Value,
}

/// What an edit did.
#[derive(Debug, Clone, PartialEq)]
pub struct EditOutcome {
    /// The new file text (unchanged when nothing was written).
    pub text: String,
    /// Properties written.
    pub written: Vec<String>,
    /// Properties not written, with why.
    pub refused: Vec<(String, String)>,
}

// --- finding sites -----------------------------------------------------------------------------

fn line_of(node: Node<'_>) -> u32 {
    u32::try_from(node.start_position().row + 1).unwrap_or(u32::MAX)
}

fn col_of(node: Node<'_>) -> u32 {
    u32::try_from(node.start_position().column + 1).unwrap_or(u32::MAX)
}

/// A call that made an object, as found in the tree.
struct Site<'t, 'r> {
    node: Node<'t>,
    /// `add.image`, `new Image`.
    name: String,
    /// What its line says stands between the brackets, and what does.
    given: &'r [Arg],
    args: Vec<Node<'t>>,
    var: Option<String>,
    /// What is called and assigned on the object after that, in source order.
    later: Vec<Later<'t>>,
    /// Where the call and its chained setters end: a missing setter is added here.
    chain_end: usize,
}

/// `position.set(1, 2)`, `x = 5`: the name from the object on, and what it gets.
enum Later<'t> {
    Call(Vec<String>, Vec<Node<'t>>),
    Assign(Vec<String>, Node<'t>),
}

fn site_at<'t, 'r>(node: Node<'t>, rules: &'r CodeRules, src: &str) -> Option<Site<'t, 'r>> {
    let call = Call::at(node, src)?;
    let line = call.line(&rules.make)?;
    let Gives::Args(given) = &line.gives else {
        return None;
    };
    if let Some(i) = given.iter().position(|a| a.what == What::Made) {
        return site_at(made(*call.args.get(i)?, src)?, rules, src);
    }
    let mut later = Vec::new();
    // Setters chained on the call: `.setScale(2).setOrigin(0.5, 1)`.
    let behind = |top: Node<'t>| {
        let member = top.parent().filter(|p| {
            p.kind() == "member_expression" && p.child_by_field_name("object") == Some(top)
        })?;
        let call = member.parent().filter(|p| {
            p.kind() == "call_expression" && p.child_by_field_name("function") == Some(member)
        })?;
        Some((member.child_by_field_name("property")?, call))
    };
    let mut top = node;
    while let Some((name, call)) = behind(top).filter(|_| rules.chains) {
        let name = vec![text_of(name, src).to_owned()];
        later.push(Later::Call(name, args_of(call)));
        top = call;
    }
    // The variable it lands in: `const dino = …` or `this.dino = …`.
    let mut var = None;
    if let Some(parent) = top.parent() {
        let (name, value) = match parent.kind() {
            "variable_declarator" => ("name", "value"),
            "assignment_expression" => ("left", "right"),
            _ => ("", ""),
        };
        if parent.child_by_field_name(value) == Some(top) {
            var = parent
                .child_by_field_name(name)
                .filter(|n| !matches!(n.kind(), "object_pattern" | "array_pattern"))
                .map(|n| text_of(n, src).to_owned());
        }
        let mut next = parent
            .parent()
            .and_then(|statement| statement.next_named_sibling());
        while let (Some(var), Some(statement)) = (var.as_deref(), next) {
            if statement.kind() == "expression_statement"
                && let Some(expr) = statement.named_child(0)
            {
                later_uses(expr, var, src, &mut later);
            }
            next = statement.next_named_sibling();
        }
    }
    let name = &call.name[call.name.len() - line.name.len()..];
    Some(Site {
        node,
        name: format!("{}{}", if line.new { "new " } else { "" }, name.join(".")),
        given,
        args: call.args,
        var,
        later,
        chain_end: top.end_byte(),
    })
}

/// The `new …` that made what is handed over: itself, or what the variable was declared with.
fn made<'t>(handed: Node<'t>, src: &str) -> Option<Node<'t>> {
    if handed.kind() != "identifier" {
        return (handed.kind() == "new_expression").then_some(handed);
    }
    let mut root = handed;
    while let Some(p) = root.parent() {
        root = p;
    }
    let mut found = None;
    each(root, &mut |n| {
        if n.kind() == "variable_declarator"
            && n.start_byte() < handed.start_byte()
            && n.child_by_field_name("name")
                .is_some_and(|i| text_of(i, src) == text_of(handed, src))
        {
            found = n
                .child_by_field_name("value")
                .filter(|v| v.kind() == "new_expression")
                .or(found);
        }
    });
    found
}

/// The name from an object on (`position.x` in `mesh.position.x`), and the object.
fn from_object<'t>(member: Node<'t>, var: &str, src: &str) -> Option<(Vec<String>, Node<'t>)> {
    let mut name = Vec::new();
    let mut node = member;
    while node.kind() == "member_expression" {
        let property = node.child_by_field_name("property")?;
        name.insert(0, text_of(property, src).to_owned());
        node = node.child_by_field_name("object")?;
        if text_of(node, src) == var {
            break;
        }
    }
    (!name.is_empty()).then_some((name, node))
}

/// `dino.setScale(2).setDepth(1)` and `dino.x = 640` on the site's variable.
fn later_uses<'t>(expr: Node<'t>, var: &str, src: &str, out: &mut Vec<Later<'t>>) {
    let read = || match expr.kind() {
        "assignment_expression" => {
            let (name, on) = from_object(expr.child_by_field_name("left")?, var, src)?;
            let value = expr.child_by_field_name("right")?;
            (text_of(on, src) == var).then(|| vec![Later::Assign(name, value)])
        }
        "call_expression" => {
            // Unwind the chain from the outside in, then keep it in source order.
            let mut calls = Vec::new();
            let mut node = expr;
            while node.kind() == "call_expression" {
                let (name, on) = from_object(node.child_by_field_name("function")?, var, src)?;
                calls.insert(0, Later::Call(name, args_of(node)));
                node = on;
            }
            (text_of(node, src) == var).then_some(calls)
        }
        _ => None,
    };
    out.extend(read().into_iter().flatten());
}

/// The byte offset of a 1-based line and column (columns count UTF-16 units, as in stacks).
fn point_at(src: &str, line: u32, col: u32) -> Option<Point> {
    let row = usize::try_from(line.checked_sub(1)?).ok()?;
    let text = src.lines().nth(row)?;
    let want = usize::try_from(col.saturating_sub(1)).ok()?;
    let mut units = 0;
    let mut bytes = text.len();
    for (i, c) in text.char_indices() {
        if units >= want {
            bytes = i;
            break;
        }
        units += c.len_utf16();
    }
    Some(Point::new(row, bytes))
}

fn contains(node: Node<'_>, p: Point) -> bool {
    node.start_position() <= p && p <= node.end_position()
}

/// The site whose call holds `line:col` (the position a stack frame reports).
fn find<'t, 'r>(
    tree: &'t Tree,
    rules: &'r CodeRules,
    src: &str,
    line: u32,
    col: u32,
) -> Option<Site<'t, 'r>> {
    let point = point_at(src, line, col)?;
    let mut hits: Vec<Node<'t>> = Vec::new();
    each(tree.root_node(), &mut |n| {
        if matches!(n.kind(), "call_expression" | "new_expression") && contains(n, point) {
            hits.push(n);
        }
    });
    // Innermost first.
    hits.sort_by_key(|n| n.byte_range().len());
    hits.into_iter().find_map(|n| site_at(n, rules, src))
}

fn short(text: &str) -> String {
    let flat: String = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if flat.chars().count() <= 80 {
        return flat;
    }
    let mut out: String = flat.chars().take(79).collect();
    out.push('…');
    out
}

impl Site<'_, '_> {
    fn describe(&self, src: &str) -> EditSite {
        EditSite {
            line: line_of(self.node),
            col: col_of(self.node),
            name: self.name.clone(),
            var: self.var.clone(),
            text: short(text_of(self.node, src)),
        }
    }
}

/// Every object-making call in a file.
#[must_use]
pub fn scan(rules: &CodeRules, lang: Lang, src: &str) -> Vec<EditSite> {
    let Some(tree) = parse(lang, src) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    each(tree.root_node(), &mut |n| {
        out.extend(site_at(n, rules, src).map(|site| site.describe(src)));
    });
    out
}

// --- values ------------------------------------------------------------------------------------

/// Where a property's value stands: what is said last counts, the call that made it first.
fn value_at<'t>(
    site: &Site<'t, '_>,
    rules: &CodeRules,
    prop: &str,
    src: &str,
) -> Option<Place<'t>> {
    let later = site.later.iter().rev().find_map(|later| {
        let (Later::Call(name, _) | Later::Assign(name, _)) = later;
        let name: Vec<&str> = name.iter().map(String::as_str).collect();
        let mut said = rules.set.iter().filter(|line| line.is(&name));
        said.find_map(|line| match (&line.gives, later) {
            (Gives::Args(given), Later::Call(_, args)) => place(given, args, prop, src),
            (Gives::Assigned(value), Later::Assign(_, node)) => {
                let node = *node;
                (value == prop).then_some(Place {
                    node,
                    shared: false,
                })
            }
            _ => None,
        })
    });
    later.or_else(|| place(site.given, &site.args, prop, src))
}

/// The call that sets a property the code doesn't set yet, and which argument of it.
fn setter<'r>(rules: &'r CodeRules, prop: &str) -> Option<(&'r Line, &'r [Arg], usize)> {
    rules.set.iter().filter(|_| rules.chains).find_map(|line| {
        let Gives::Args(given) = &line.gives else {
            return None;
        };
        let i = given
            .iter()
            .position(|a| matches!(&a.what, What::Value(n) if n == prop))?;
        Some((line, given.as_slice(), i))
    })
}

fn number_value(raw: &str) -> Option<f64> {
    let clean = raw.replace('_', "");
    let lower = clean.to_ascii_lowercase();
    let radix = |p: &str, r: u32| {
        u64::from_str_radix(&lower[p.len()..], r).ok().map(|v| {
            #[allow(clippy::cast_precision_loss)]
            let f = v as f64;
            f
        })
    };
    if lower.starts_with("0x") {
        radix("0x", 16)
    } else if lower.starts_with("0o") {
        radix("0o", 8)
    } else if lower.starts_with("0b") {
        radix("0b", 2)
    } else {
        clean.trim_end_matches('n').parse::<f64>().ok()
    }
}

fn unquote(raw: &str) -> Option<String> {
    let inner = raw.get(1..raw.len().checked_sub(1)?)?;
    let mut out = String::new();
    let mut chars = inner.chars();
    while let Some(c) = chars.next() {
        if c != '\\' {
            out.push(c);
            continue;
        }
        match chars.next()? {
            'n' => out.push('\n'),
            't' => out.push('\t'),
            'r' => out.push('\r'),
            '0' => out.push('\0'),
            other => out.push(other),
        }
    }
    Some(out)
}

/// The value of a literal node, if it is one.
fn literal(node: Node<'_>, src: &str) -> Option<Value> {
    let raw = text_of(node, src);
    match node.kind() {
        "number" => number_value(raw).and_then(|v| serde_json::Number::from_f64(v).map(json_num)),
        "unary_expression" => {
            let op = node.child_by_field_name("operator")?;
            let arg = node.child_by_field_name("argument")?;
            if arg.kind() != "number" {
                return None;
            }
            let v = number_value(text_of(arg, src))?;
            let v = match text_of(op, src) {
                "-" => -v,
                "+" => v,
                _ => return None,
            };
            serde_json::Number::from_f64(v).map(json_num)
        }
        "string" => unquote(raw).map(Value::String),
        "template_string" => {
            let mut cursor = node.walk();
            if node
                .named_children(&mut cursor)
                .any(|c| c.kind() == "template_substitution")
            {
                return None;
            }
            unquote(raw).map(Value::String)
        }
        "true" => Some(Value::Bool(true)),
        "false" => Some(Value::Bool(false)),
        _ => None,
    }
}

/// A literal written out as JSON: numbers, strings, booleans, and objects and arrays of them.
/// Anything else (a call, a variable) is left out.
pub(crate) fn json_literal(node: Node<'_>, src: &str) -> Option<Value> {
    let mut node = node;
    // `{ … } as const`, `{ … } satisfies …`, `( … )`.
    while matches!(
        node.kind(),
        "as_expression" | "satisfies_expression" | "parenthesized_expression"
    ) {
        node = node.named_child(0)?;
    }
    let mut cursor = node.walk();
    match node.kind() {
        "object" => {
            let mut out = serde_json::Map::new();
            for pair in node.named_children(&mut cursor) {
                let key = pair.child_by_field_name("key");
                let value = pair.child_by_field_name("value");
                if let (Some(key), Some(value)) = (key, value) {
                    let key = match key.kind() {
                        "string" => unquote(text_of(key, src)),
                        _ => Some(text_of(key, src).to_owned()),
                    };
                    if let (Some(k), Some(v)) = (key, json_literal(value, src)) {
                        out.insert(k, v);
                    }
                }
            }
            Some(Value::Object(out))
        }
        "array" => Some(Value::Array(
            node.named_children(&mut cursor)
                .filter_map(|n| json_literal(n, src))
                .collect(),
        )),
        _ => literal(node, src),
    }
}

/// Whole numbers as JSON integers (`640`, not `640.0`).
fn json_num(n: serde_json::Number) -> Value {
    match n.as_f64() {
        #[allow(clippy::cast_possible_truncation)]
        Some(f) if f.fract() == 0.0 && f.abs() < 9e15 => Value::from(f as i64),
        _ => Value::Number(n),
    }
}

/// The literal of a `const` bound to one.
fn constant<'t>(ident: Node<'t>, src: &str) -> Option<Node<'t>> {
    let name = text_of(ident, src);
    let mut root = ident;
    while let Some(p) = root.parent() {
        root = p;
    }
    let mut decls = 0;
    let mut value = None;
    each(root, &mut |n| match n.kind() {
        "variable_declarator" => {
            if n.child_by_field_name("name")
                .is_some_and(|i| text_of(i, src) == name)
            {
                decls += 1;
                let is_const = n
                    .parent()
                    .and_then(|d| d.child(0))
                    .is_some_and(|k| k.kind() == "const");
                value = n
                    .child_by_field_name("value")
                    .filter(|v| is_const && literal(*v, src).is_some());
            }
        }
        "required_parameter" | "optional_parameter"
            if n.child_by_field_name("pattern")
                .is_some_and(|p| text_of(p, src) == name) =>
        {
            decls += 1;
        }
        _ => {}
    });
    value.filter(|_| decls == 1)
}

fn describe(place: &Place<'_>, src: &str) -> SiteValue {
    let node = place.node;
    let (kind, value) = if let Some(v) = literal(node, src) {
        (ValueKind::Literal, Some(v))
    } else if let Some(at) = Some(node)
        .filter(|n| n.kind() == "identifier")
        .and_then(|n| constant(n, src))
    {
        (ValueKind::Constant, literal(at, src))
    } else {
        (ValueKind::Computed, None)
    };
    SiteValue {
        kind,
        text: short(text_of(node, src)),
        value,
        shared: place.shared,
    }
}

/// A site found at `line:col`, with the value of each property.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct SiteInfo {
    pub site: EditSite,
    /// Only what a hand edit could be told about: set here, or by a call that can be added.
    pub props: BTreeMap<String, SiteValue>,
}

/// The site at `line:col` and how each property is written there.
#[must_use]
pub fn describe_site(
    rules: &CodeRules,
    lang: Lang,
    src: &str,
    line: u32,
    col: u32,
) -> Option<SiteInfo> {
    let tree = parse(lang, src)?;
    let site = find(&tree, rules, src, line, col)?;
    let names: BTreeSet<&str> = (rules.make.iter().chain(&rules.set))
        .flat_map(Line::names)
        .collect();
    let props = names
        .into_iter()
        .filter_map(|name| {
            let value = match value_at(&site, rules, name, src) {
                Some(place) => describe(&place, src),
                None => setter(rules, name).map(|_| SiteValue {
                    kind: ValueKind::Absent,
                    text: String::new(),
                    value: None,
                    shared: false,
                })?,
            };
            Some((name.to_owned(), value))
        })
        .collect();
    Some(SiteInfo {
        site: site.describe(src),
        props,
    })
}

/// Finds a site again after the file changed (lines added above it, the call reformatted): the
/// call at `line:col` when it is still the same kind of call, else the nearest call of the same
/// name and variable. `None` when no such call is left; nothing is guessed across variables.
#[must_use]
pub fn locate(
    rules: &CodeRules,
    lang: Lang,
    src: &str,
    line: u32,
    col: u32,
    was: &EditSite,
) -> Option<(u32, u32)> {
    let tree = parse(lang, src)?;
    let same = |s: &EditSite| s.name == was.name && s.var == was.var;
    if find(&tree, rules, src, line, col).is_some_and(|site| same(&site.describe(src))) {
        return Some((line, col));
    }
    scan(rules, lang, src)
        .into_iter()
        .filter(same)
        .min_by_key(|s| s.line.abs_diff(was.line))
        .map(|s| (s.line, s.col))
}

// --- writing -----------------------------------------------------------------------------------

/// A number in the style of the literal it replaces (`0x…` stays hex, `.5` stays `.5`).
fn format_number(v: f64, old: &str) -> String {
    let old = old.trim_start_matches(['-', '+']);
    let lower = old.to_ascii_lowercase();
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    if lower.starts_with("0x") && v >= 0.0 && v.fract() == 0.0 && v < 1.8e19 {
        let digits = old.len() - 2;
        let hex = format!("{:0digits$x}", v as u64);
        let upper = old[2..].chars().any(|c| c.is_ascii_uppercase());
        return format!(
            "{}{}",
            &old[..2],
            if upper { hex.to_ascii_uppercase() } else { hex }
        );
    }
    #[allow(clippy::cast_possible_truncation)]
    let mut out = if v.fract() == 0.0 && v.abs() < 9e15 {
        format!("{}", v as i64)
    } else {
        format!("{v}")
    };
    if old.starts_with('.') {
        if let Some(rest) = out.strip_prefix("0.") {
            out = format!(".{rest}");
        } else if let Some(rest) = out.strip_prefix("-0.") {
            out = format!("-.{rest}");
        }
    }
    out
}

fn format_string(v: &str, old: &str) -> String {
    let quote = old
        .chars()
        .next()
        .filter(|c| matches!(c, '"' | '\'' | '`'))
        .unwrap_or('"');
    let mut out = String::new();
    out.push(quote);
    let mut chars = v.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            '$' if quote == '`' && chars.peek() == Some(&'{') => out.push_str("\\$"),
            c if c == quote => {
                out.push('\\');
                out.push(c);
            }
            c => out.push(c),
        }
    }
    out.push(quote);
    out
}

/// The text that writes `value` over the literal `old`.
fn format_value(value: &Value, old: &str) -> Result<String, String> {
    match value {
        Value::Number(n) => n
            .as_f64()
            .filter(|f| f.is_finite())
            .map(|f| format_number(f, old))
            .ok_or_else(|| "not a finite number".to_owned()),
        Value::String(s) => Ok(format_string(s, old)),
        Value::Bool(b) => Ok(b.to_string()),
        _ => Err("only numbers, strings and booleans can be written".to_owned()),
    }
}

/// A setter to chain on the call: what each of its arguments gets, by place.
struct Added<'r> {
    line: &'r Line,
    given: &'r [Arg],
    /// Place → (text, prop).
    args: BTreeMap<usize, (String, String)>,
}

/// `.setAngle(45).setScale(1.5)` for values the call doesn't set yet; a setter missing an
/// earlier argument is refused instead.
fn chain_setters(
    added: &[Added<'_>],
    written: &mut Vec<String>,
    refused: &mut Vec<(String, String)>,
) -> String {
    let mut chained = String::new();
    for Added { line, given, args } in added {
        let props = args.values().map(|(_, prop)| prop.clone());
        // Every argument up to the last one is needed (`setScale(x, y)`, not `setScale(, y)`).
        if args.keys().copied().ne(0..args.len()) {
            refused.extend(props.map(|p| (p.clone(), not_set(&p))));
            continue;
        }
        let mut texts: Vec<&str> = args.values().map(|(text, _)| text.as_str()).collect();
        // `setScale(2, 2)` reads as `setScale(2)` when the second can share the first.
        while let Some(shares) = given[texts.len() - 1].or.as_deref()
            && let Some((text, _)) = args.values().find(|(_, prop)| prop == shares)
            && texts.last() == Some(&text.as_str())
        {
            texts.pop();
        }
        let name: Vec<&str> = line.name.iter().map(|may| may[0].as_str()).collect();
        let _ = write!(chained, ".{}({})", name.join("."), texts.join(", "));
        written.extend(props);
    }
    chained
}

fn not_set(prop: &str) -> String {
    format!("{prop} isn't set in this call")
}

/// Writes literal values at the site at `line:col`. A value the object call doesn't set yet gets
/// its setter chained on the call (`.setAngle(30)`); computed values are refused with a reason.
///
/// # Errors
/// The site isn't in the text any more, or the edited text doesn't parse.
pub fn edit(
    rules: &CodeRules,
    lang: Lang,
    src: &str,
    line: u32,
    col: u32,
    changes: &[Change],
) -> Result<EditOutcome, String> {
    let tree = parse(lang, src).ok_or("the file doesn't parse")?;
    let site = find(&tree, rules, src, line, col).ok_or_else(|| missing_call(line))?;
    let mut refused = Vec::new();
    let mut written = Vec::new();
    // (start, end, text, prop)
    let mut writes: Vec<(usize, usize, String, String)> = Vec::new();
    let mut added: Vec<Added<'_>> = Vec::new();
    for change in changes {
        let Some(place) = value_at(&site, rules, &change.prop, src) else {
            let Some((line, given, i)) = setter(rules, &change.prop) else {
                refused.push((change.prop.clone(), not_set(&change.prop)));
                continue;
            };
            match format_value(&change.value, "0") {
                Ok(text) => {
                    let at = added
                        .iter()
                        .position(|a| a.line == line)
                        .unwrap_or_else(|| {
                            added.push(Added {
                                line,
                                given,
                                args: BTreeMap::new(),
                            });
                            added.len() - 1
                        });
                    added[at].args.insert(i, (text, change.prop.clone()));
                }
                Err(e) => refused.push((change.prop.clone(), e)),
            }
            continue;
        };
        let info = describe(&place, src);
        let target = match info.kind {
            ValueKind::Literal => place.node,
            ValueKind::Constant => {
                let Some(literal) = constant(place.node, src) else {
                    continue;
                };
                literal
            }
            ValueKind::Computed | ValueKind::Absent => {
                refused.push((
                    change.prop.clone(),
                    format!("{} is computed here ({})", change.prop, info.text),
                ));
                continue;
            }
        };
        let text = match format_value(&change.value, text_of(target, src)) {
            Ok(t) => t,
            Err(e) => {
                refused.push((change.prop.clone(), e));
                continue;
            }
        };
        let range = target.byte_range();
        if let Some(other) = writes
            .iter()
            .find(|w| w.0 == range.start && w.1 == range.end)
        {
            if other.2 == text {
                written.push(change.prop.clone());
            } else {
                refused.push((
                    change.prop.clone(),
                    format!(
                        "{} shares {} with {}",
                        change.prop,
                        text_of(target, src),
                        other.3
                    ),
                ));
            }
            continue;
        }
        writes.push((range.start, range.end, text, change.prop.clone()));
        written.push(change.prop.clone());
    }
    let chained = chain_setters(&added, &mut written, &mut refused);
    if !chained.is_empty() {
        writes.push((site.chain_end, site.chain_end, chained, String::new()));
    }
    writes.sort_by_key(|w| std::cmp::Reverse(w.0));
    let mut out = src.to_owned();
    for (start, end, text, _) in &writes {
        out.replace_range(*start..*end, text);
    }
    if !writes.is_empty() {
        let had_errors = tree.root_node().has_error();
        let reparsed = parse(lang, &out).ok_or("the edited file doesn't parse")?;
        if reparsed.root_node().has_error() && !had_errors {
            return Err("the edit would break the file; nothing was written".to_owned());
        }
    }
    Ok(EditOutcome {
        text: out,
        written,
        refused,
    })
}

fn missing_call(line: u32) -> String {
    format!("no object-making call at line {line} any more")
}

// --- rewriting a value -------------------------------------------------------------------------

/// What the user turns a value into ("Make it a number", "Make it a config").
#[derive(Debug, Clone, PartialEq)]
pub enum Rewrite {
    /// A literal holding this value.
    Number(Value),
    /// A config knob: `content.config("<id>").<path>`, importing `content` from the game's own
    /// content loader (`loader`, the import path, doc 30) when the file doesn't yet.
    Config {
        id: String,
        path: Vec<String>,
        loader: String,
    },
}

/// What a rewrite did.
#[derive(Debug, Clone, PartialEq)]
pub struct Rewritten {
    pub text: String,
    /// The expression that was there before.
    pub was: String,
    /// The expression written.
    pub wrote: String,
}

fn is_ident(s: &str) -> bool {
    let mut chars = s.chars();
    chars
        .next()
        .is_some_and(|c| c.is_ascii_alphabetic() || c == '_' || c == '$')
        && chars.all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '$')
}

/// `content.config("level").dino.x` (non-identifier keys as `["…"]`).
fn config_expr(id: &str, path: &[String]) -> String {
    let mut out = format!("content.config({})", format_string(id, "\""));
    for seg in path {
        if is_ident(seg) {
            out.push('.');
            out.push_str(seg);
        } else if seg.parse::<usize>().is_ok() {
            let _ = write!(out, "[{seg}]");
        } else {
            let _ = write!(out, "[{}]", format_string(seg, "\""));
        }
    }
    out
}

/// Replaces the expression that sets one property at a site ("Make it a number" turns a
/// computed value into a literal; "Make it a config" points the value at a config knob). A
/// constant is rewritten where it is used, not at its declaration (other uses keep it).
///
/// # Errors
/// The site or the value isn't there, or the result wouldn't parse.
pub fn rewrite(
    rules: &CodeRules,
    lang: Lang,
    src: &str,
    line: u32,
    col: u32,
    prop: &str,
    to: &Rewrite,
) -> Result<Rewritten, String> {
    let tree = parse(lang, src).ok_or("the file doesn't parse")?;
    let site = find(&tree, rules, src, line, col).ok_or_else(|| missing_call(line))?;
    let place = value_at(&site, rules, prop, src).ok_or_else(|| not_set(prop))?;
    if place.shared {
        return Err(format!(
            "{} also sets another value; split it first",
            text_of(place.node, src)
        ));
    }
    let was = text_of(place.node, src).to_owned();
    let wrote = match to {
        Rewrite::Number(v) => format_value(v, "")?,
        Rewrite::Config { id, path, .. } => config_expr(id, path),
    };
    let mut text = src.to_owned();
    text.replace_range(place.node.byte_range(), &wrote);
    if let Rewrite::Config { loader, .. } = to {
        text = with_content_import(&text, loader);
    }
    let had_errors = tree.root_node().has_error();
    let reparsed = parse(lang, &text).ok_or("the edited file doesn't parse")?;
    if reparsed.root_node().has_error() && !had_errors {
        return Err("the edit would break the file; nothing was written".to_owned());
    }
    Ok(Rewritten { text, was, wrote })
}

/// `text` importing `content` from the game's loader, unless something already brings in a
/// `content`. The import goes after the file's last import.
fn with_content_import(text: &str, from: &str) -> String {
    // Whole import statements, as (start, end) byte offsets (they may span lines).
    let mut imports = Vec::new();
    let mut open: Option<usize> = None;
    let mut at = 0;
    for line in text.split_inclusive('\n') {
        let trimmed = line.trim();
        if open.is_none() && trimmed.starts_with("import ") {
            open = Some(at);
        }
        if let Some(start) = open
            && (trimmed.contains(" from ") || trimmed.contains("from\"") || trimmed.ends_with(';'))
            && !trimmed.ends_with('{')
            && !trimmed.ends_with(',')
        {
            imports.push((start, at + line.len()));
            open = None;
        }
        at += line.len();
    }
    let brings_content = imports.iter().any(|&(a, b)| {
        let stmt = &text[a..b];
        stmt.split_once('{')
            .and_then(|(_, rest)| rest.split_once('}'))
            .is_some_and(|(names, _)| {
                names
                    .split(',')
                    .any(|n| n.trim().trim_start_matches("type ").trim() == "content")
            })
    });
    if brings_content {
        return text.to_owned();
    }
    let line = format!("import {{ content }} from {};\n", format_string(from, "\""));
    let last = imports.last().map_or(0, |&(_, end)| end);
    let mut out = text.to_owned();
    out.insert_str(last, &line);
    out
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn rules() -> CodeRules {
        daichi_project::EnginePack::known("phaser")
            .unwrap()
            .rules
            .clone()
    }

    fn change(prop: &str, value: Value) -> Change {
        Change {
            prop: prop.to_owned(),
            value,
        }
    }

    #[test]
    fn locates_a_site_after_lines_move() {
        let src = "function a(s) {\n  const dino = s.add.image(640, 288, \"dino\");\n  const coin = s.add.image(1, 2, \"coin\");\n}\n";
        let tree_site = |text: &str, line: u32| {
            scan(&rules(), Lang::TypeScript, text)
                .into_iter()
                .find(|s| s.line == line)
                .unwrap()
        };
        let dino = tree_site(src, 2);
        let moved = src.replace(
            "function a(s) {\n",
            "function a(s) {\n  // a comment\n  // two\n",
        );
        assert_eq!(
            locate(&rules(), Lang::TypeScript, &moved, 2, dino.col, &dino),
            Some((4, dino.col))
        );
        // The same line still holds the call: kept as reported.
        assert_eq!(
            locate(&rules(), Lang::TypeScript, src, 2, dino.col + 6, &dino),
            Some((2, dino.col + 6))
        );
        // Gone: not guessed from another variable.
        let gone = src.replace("const dino = s.add.image(640, 288, \"dino\");", "");
        assert_eq!(
            locate(&rules(), Lang::TypeScript, &gone, 2, dino.col, &dino),
            None
        );
    }

    #[test]
    fn refuses_computed_and_shared_conflicts() {
        let src =
            "function f(s, w) {\n  s.add.rectangle(w / 2, 10, 4, 4, 0xFF00aa).setPosition(5);\n}\n";
        let out = edit(
            &rules(),
            Lang::JavaScript,
            src,
            2,
            9,
            &[
                change("x", json!(7)),
                change("y", json!(9)),
                change("fillColor", json!(0x0011_22ff)),
            ],
        )
        .unwrap();
        assert_eq!(out.written, vec!["x", "fillColor"]);
        assert_eq!(out.refused[0].0, "y");
        assert!(out.refused[0].1.contains("shares 5 with x"));
        assert!(out.text.contains("setPosition(7)"));
        assert!(out.text.contains("0x1122FF"));

        let computed = "function f(s, w) {\n  s.add.image(w / 2, 1, 'a');\n}\n";
        let out = edit(
            &rules(),
            Lang::JavaScript,
            computed,
            2,
            9,
            &[change("x", json!(3))],
        )
        .unwrap();
        assert_eq!(out.written, Vec::<String>::new());
        assert_eq!(out.text, computed);
        assert!(out.refused[0].1.contains("computed here (w / 2)"));

        assert!(edit(&rules(), Lang::JavaScript, computed, 1, 1, &[]).is_err());
    }

    #[test]
    fn utf16_columns() {
        let src = "const s = \"é😀\"; this.add.image(1, 2, 'a');\n";
        // `this` is at UTF-16 column 18 (the emoji is 2 units, 4 bytes).
        let out = edit(
            &rules(),
            Lang::JavaScript,
            src,
            1,
            18,
            &[change("x", json!(5))],
        )
        .unwrap();
        assert!(out.text.contains("image(5, 2"));
    }
}
