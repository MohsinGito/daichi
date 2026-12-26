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

use daichi_project::code_rules::{Arg, CodeRules, Gives, Line, What, filled, starred};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tree_sitter::{Node, Point, Tree};
use ts_rs::TS;

use crate::code::{Lang, parse};
use crate::given::{assigns, field_name, given, is_block, is_function};
use crate::rules::{
    Call, Options, Place, Read, Room, Says, bare, each, pairs, text_of, words, wraps,
};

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

/// A thing's values by name.
pub type Values = serde_json::Map<String, Value>;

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
    /// The lines that say what stands between the brackets, the one that fits best first.
    lines: Vec<&'r Line>,
    call: Call<'t, 'r>,
    var: Option<String>,
    /// What is called and assigned on the object after that, in the order it runs.
    later: Vec<Later<'t, 'r>>,
    /// Where the call and its chained setters end: a missing setter is added here.
    chain_end: usize,
    /// The statement that makes it, or the first that is about it.
    made_by: Option<Node<'t>>,
}

/// `position.set(1, 2)`, `x = 5`: the name from the object on, and what it gets.
struct Later<'t, 'r> {
    name: Vec<String>,
    gets: Gets<'t, 'r>,
    /// The statement it is in; none for a call chained on the one that makes the object.
    statement: Option<Node<'t>>,
}

enum Gets<'t, 'r> {
    Call(Call<'t, 'r>),
    Value(Node<'t>),
}

impl<'t, 'r> Later<'t, 'r> {
    /// What the lines of `set` say about it.
    fn read(&self, rules: &'r CodeRules, src: &str) -> Read<'t, 'r> {
        let name: Vec<&str> = self.name.iter().map(String::as_str).collect();
        let mut read = Read::default();
        for line in rules.set.iter().filter(|line| line.is(&name)) {
            match (&self.gets, &line.gives) {
                (Gets::Call(call), Gives::Args(_)) => read.call(line, line.words(&name), call, src),
                (Gets::Value(node), Gives::Assigned(what)) => {
                    read.assigned(what, line.words(&name), *node, src);
                }
                _ => {}
            }
        }
        read
    }
}

/// `seen`: where the code speaks of the object, when that isn't the call that makes it.
fn site_at<'t, 'r>(
    node: Node<'t>,
    rules: &'r CodeRules,
    src: &'r str,
    seen: Option<Node<'t>>,
) -> Option<Site<'t, 'r>> {
    let call = Call::at(node, src)?;
    let line = call.line(&rules.make, src)?;
    let Gives::Args(args) = &line.gives else {
        return None;
    };
    let handed = if line.on_made {
        node.child_by_field_name("function")?
            .child_by_field_name("object")
    } else {
        (args.iter().position(|a| a.what == What::Made)).and_then(|i| call.args.get(i).copied())
    };
    if line.on_made || handed.is_some() {
        // An object made in the brackets stands for itself; what a line hands on doesn't.
        return match seen {
            None => site_at(maker(handed?, rules, src)?, rules, src, Some(node)),
            Some(_) => None,
        };
    }
    let mut site = Site {
        node,
        name: String::new(),
        lines: vec![line],
        var: None,
        later: Vec::new(),
        chain_end: node.end_byte(),
        made_by: None,
        call,
    };
    let alike = |other: &&Line| *other != line && other.new == line.new && other.name == line.name;
    site.lines.extend(rules.make.iter().filter(alike));
    let name = &site.call.name[site.call.name.len() - line.name.len()..];
    site.name = format!("{}{}", if line.new { "new " } else { "" }, name.join("."));

    // Setters chained on the call: `.setScale(2).setOrigin(0.5, 1)`.
    let mut top = out_of(node);
    while let Some((name, call)) = behind(top, src).filter(|(name, _)| rules.gives_back(name)) {
        site.later.push(Later {
            name,
            gets: Gets::Call(Call::at(call, src)?),
            statement: None,
        });
        site.chain_end = call.end_byte();
        top = out_of(call);
    }
    follow(&mut site, top, rules, src, seen);
    let mut owned = Vec::new();
    for later in std::mem::take(&mut site.later) {
        let more = belongings(&later, rules, src);
        owned.push(later);
        owned.extend(more);
    }
    site.later = owned;
    Some(site)
}

/// The `new …` or the call that made what the code hands over at `handed`, without the setters
/// chained on it: `new Graphics()` in `new Graphics().rect(0, 0, 5, 5)`.
fn maker<'t>(handed: Node<'t>, rules: &CodeRules, src: &str) -> Option<Node<'t>> {
    let mut made = given(handed, src)?;
    loop {
        let on = (made.child_by_field_name("function"))
            .filter(|f| f.kind() == "member_expression")
            .and_then(|f| {
                Some((
                    f.child_by_field_name("object")?,
                    f.child_by_field_name("property")?,
                ))
            });
        match on.map(|(object, name)| (bare(object), text_of(name, src))) {
            Some((object, name))
                if matches!(object.kind(), "call_expression" | "new_expression")
                    && rules.gives_back(&[name.to_owned()])
                    && rules.set.iter().any(|line| line.is(&[name])) =>
            {
                made = object;
            }
            _ => return Some(made),
        }
    }
}

/// The largest expression that is still this very thing: `(new Mesh() as Crate)`.
fn out_of(mut node: Node<'_>) -> Node<'_> {
    while let Some(around) = node.parent().filter(|p| wraps(*p)) {
        node = around;
    }
    node
}

/// The call right behind an expression: `.setScale(2)`.
fn behind<'t>(top: Node<'t>, src: &str) -> Option<(Vec<String>, Node<'t>)> {
    let member = top.parent().filter(|p| {
        p.kind() == "member_expression" && p.child_by_field_name("object") == Some(top)
    })?;
    let call = member.parent().filter(|p| {
        p.kind() == "call_expression" && p.child_by_field_name("function") == Some(member)
    })?;
    let name = text_of(member.child_by_field_name("property")?, src);
    Some((vec![name.to_owned()], call))
}

/// The call that gives back the object it is handed here: `world.addChild(…)`.
fn passed<'t>(top: Node<'t>, rules: &CodeRules, src: &str) -> Option<Node<'t>> {
    let given = top.parent().filter(|p| p.kind() == "arguments")?;
    let call = given.parent()?;
    let name = (call.child_by_field_name("function")?).child_by_field_name("property")?;
    let named = rules.passes.iter().any(|pass| pass == text_of(name, src));
    (named && given.named_child(0) == Some(top)).then_some(call)
}

/// Finds the variable or field the object lands in (`const dino = …`, `this.dino = …`), and what
/// the code does with it from there on.
fn follow<'t, 'r>(
    site: &mut Site<'t, 'r>,
    top: Node<'t>,
    rules: &'r CodeRules,
    src: &'r str,
    seen: Option<Node<'t>>,
) {
    let mut top = top;
    while let Some(call) = passed(top, rules, src) {
        top = out_of(call);
    }
    let Some(parent) = top.parent() else { return };
    let (var, statement) = match parent.kind() {
        "variable_declarator" => {
            let name = parent
                .child_by_field_name("name")
                .filter(|n| n.kind() == "identifier");
            (name.map(|n| text_of(n, src).to_owned()), parent.parent())
        }
        "assignment_expression" if parent.child_by_field_name("right") == Some(top) => {
            let left = parent.child_by_field_name("left");
            let statement = parent
                .parent()
                .filter(|s| s.kind() == "expression_statement");
            (left.map(|n| text_of(n, src).to_owned()), statement)
        }
        _ => {
            let field = field_name(parent).map(|n| format!("this.{}", text_of(n, src)));
            (field, None)
        }
    };
    let Some(var) = var else { return };
    // `export const dino = …`.
    let statement = statement.map(|s| {
        s.parent()
            .filter(|p| p.kind() == "export_statement")
            .unwrap_or(s)
    });
    let statement = statement.filter(|s| s.parent().is_some_and(is_block));
    let after = std::iter::successors(statement, Node::next_named_sibling).skip(1);
    uses(after, &var, rules, src, &mut site.later);
    // Another function, where the code spoke of it: `this.dino.setX(5)` in the constructor.
    let elsewhere = seen
        .and_then(|seen| std::iter::successors(seen.parent(), Node::parent).find(|n| is_block(*n)))
        .filter(|block| Some(*block) != statement.and_then(|s| s.parent()));
    if let Some(block) = elsewhere {
        let mut cursor = block.walk();
        let all: Vec<_> = block.named_children(&mut cursor).collect();
        uses(all.into_iter(), &var, rules, src, &mut site.later);
    }
    site.made_by = statement.or_else(|| site.later.iter().find_map(|later| later.statement));
    site.var = Some(var);
}

/// What these statements call and assign on `var`, until it holds something else.
fn uses<'t, 'r>(
    statements: impl Iterator<Item = Node<'t>>,
    var: &str,
    rules: &CodeRules,
    src: &'r str,
    out: &mut Vec<Later<'t, 'r>>,
) {
    for statement in statements {
        if assigns(statement, var, true, src) {
            return;
        }
        let mut cursor = statement.walk();
        for part in statement.named_children(&mut cursor) {
            let expr = match (statement.kind(), part.kind()) {
                ("expression_statement", _) => Some(part),
                // `const lamp = dino.addComponent("light", { … });`
                ("lexical_declaration" | "variable_declaration", "variable_declarator") => {
                    part.child_by_field_name("value")
                }
                _ => None,
            };
            if let Some(expr) = expr {
                later_uses(bare(expr), var, rules, src, statement, out);
            }
        }
    }
}

/// What the code sets on an object that belongs to this one (`material: made`, `.material = made`),
/// each under the name it has here: `material.color`.
fn belongings<'t, 'r>(
    later: &Later<'t, 'r>,
    rules: &'r CodeRules,
    src: &'r str,
) -> Vec<Later<'t, 'r>> {
    fn held<'t>(what: &What, node: Node<'t>, src: &str, out: &mut Vec<(String, Node<'t>)>) {
        let What::Keys(keys) = what else { return };
        for (key, value) in pairs(bare(node), src) {
            for (_, what) in keys.iter().filter(|(k, _)| k == key) {
                if *what == What::Made {
                    out.push((key.to_owned(), value));
                } else {
                    held(what, value, src, out);
                }
            }
        }
    }
    let name: Vec<&str> = later.name.iter().map(String::as_str).collect();
    let mut found = Vec::new();
    for line in rules.set.iter().filter(|line| line.is(&name)) {
        match (&later.gets, &line.gives) {
            (Gets::Call(call), Gives::Args(given)) => {
                for (arg, node) in given.iter().zip(&call.args) {
                    held(&arg.what, *node, src, &mut found);
                }
            }
            (Gets::Value(node), Gives::Assigned(What::Made)) => {
                found.extend(name.last().map(|key| ((*key).to_owned(), *node)));
            }
            (Gets::Value(node), Gives::Assigned(what)) => held(what, *node, src, &mut found),
            _ => {}
        }
    }
    let mut out = Vec::new();
    for (key, node) in found {
        let Some(value) = maker(node, rules, src) else {
            continue;
        };
        let mut own = Site {
            node: value,
            name: String::new(),
            lines: Vec::new(),
            call: Call {
                node: value,
                new: false,
                name: Vec::new(),
                args: Vec::new(),
            },
            var: None,
            later: Vec::new(),
            chain_end: value.end_byte(),
            made_by: None,
        };
        follow(&mut own, out_of(value), rules, src, Some(node));
        out.push(Later {
            name: vec![key.clone()],
            gets: Gets::Value(value),
            statement: later.statement,
        });
        // It is the thing's from the statement on that gives it to the thing.
        out.extend(own.later.into_iter().map(|mut own| {
            own.name.insert(0, key.clone());
            own.statement = later.statement;
            own
        }));
    }
    out
}

/// The name from an object on (`position.x` in `mesh.position.x`), and the object.
fn from_object<'t>(member: Node<'t>, var: &str, src: &str) -> Option<(Vec<String>, Node<'t>)> {
    let mut name = Vec::new();
    let mut node = bare(member);
    while node.kind() == "member_expression" {
        let property = node.child_by_field_name("property")?;
        name.insert(0, text_of(property, src).to_owned());
        node = bare(node.child_by_field_name("object")?);
        if text_of(node, src) == var {
            break;
        }
    }
    (!name.is_empty()).then_some((name, node))
}

/// `dino.setScale(2).setDepth(1)` and `dino.x = 640` on the site's variable.
fn later_uses<'t, 'r>(
    expr: Node<'t>,
    var: &str,
    rules: &CodeRules,
    src: &'r str,
    statement: Node<'t>,
    out: &mut Vec<Later<'t, 'r>>,
) {
    let statement = Some(statement);
    let read = || match expr.kind() {
        "assignment_expression" => {
            let (name, on) = from_object(expr.child_by_field_name("left")?, var, src)?;
            let gets = Gets::Value(expr.child_by_field_name("right")?);
            (text_of(on, src) == var).then(|| {
                vec![Later {
                    name,
                    gets,
                    statement,
                }]
            })
        }
        "call_expression" => {
            // Unwind the chain from the outside in, then keep it in source order.
            let mut calls = Vec::new();
            let mut node = expr;
            while node.kind() == "call_expression" {
                let (name, on) = from_object(node.child_by_field_name("function")?, var, src)?;
                let gets = Gets::Call(Call::at(node, src)?);
                calls.insert(
                    0,
                    Later {
                        name,
                        gets,
                        statement,
                    },
                );
                node = on;
            }
            // Behind a call that gives something else, the code goes on with that.
            let own = calls
                .iter()
                .take_while(|c| rules.gives_back(&c.name))
                .count();
            calls.truncate(own + 1);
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
    src: &'r str,
    line: u32,
    col: u32,
) -> Option<Site<'t, 'r>> {
    let point = point_at(src, line, col)?;
    let mut hits: Vec<Node<'t>> = Vec::new();
    each(tree.root_node(), &mut |n| {
        if !contains(n, point) {
            return;
        }
        // The function that ran there: a call around it made something else.
        if is_function(n)
            && n.child_by_field_name("body")
                .is_some_and(|b| contains(b, point))
        {
            hits.clear();
        }
        if matches!(n.kind(), "call_expression" | "new_expression") {
            hits.push(n);
        }
    });
    // Innermost first.
    hits.sort_by_key(|n| n.byte_range().len());
    let making =
        |n: &Node<'t>| Call::at(*n, src).is_some_and(|c| c.line(&rules.make, src).is_some());
    let call = hits.into_iter().find(making)?;
    if !starts_at(call, point) {
        // An edit may have moved what stands behind it on the line, and the game still says where
        // it stood before. With several calls there, only the very place is sure.
        let mut others = false;
        each(tree.root_node(), &mut |n| {
            others |=
                n != call && n.start_position().row == call.start_position().row && making(&n);
        });
        if others {
            return None;
        }
    }
    site_at(call, rules, src, None)
}

/// Whether a stack frame gives this place for the call: its start, or the last part of its name.
fn starts_at(call: Node<'_>, point: Point) -> bool {
    let name = call
        .child_by_field_name("function")
        .and_then(|f| f.child_by_field_name("property"));
    call.start_position() == point || name.is_some_and(|n| n.start_position() == point)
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

impl<'t, 'r> Site<'t, 'r> {
    /// What the call that makes it says.
    fn read(&self, src: &str) -> Read<'t, 'r> {
        let mut read = Read::default();
        for line in &self.lines {
            read.call(line, words(line, &self.call.name), &self.call, src);
        }
        read
    }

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
        let site = site_at(n, rules, src, None).map(|site| site.describe(src));
        // Several lines may be about one object.
        out.extend(site.filter(|site| !out.contains(site)));
    });
    out
}

// --- values ------------------------------------------------------------------------------------

/// A value as the code has it.
#[derive(Debug, Clone, Copy)]
enum Written<'t> {
    At(Place<'t>),
    /// A colour in its three parts, and the text they stand in.
    Colour([Node<'t>; 3], Node<'t>),
}

const PARTS: [&str; 3] = ["r", "g", "b"];

/// Where a property's value stands: what is said last counts, the call that made it first. When
/// nothing sets it: which of `later` leaves it as the engine has it (`new Vector3()`), if one does.
fn written<'t>(
    site: &Site<'t, '_>,
    rules: &CodeRules,
    prop: &str,
    src: &str,
) -> Result<Written<'t>, Option<usize>> {
    for (i, later) in site.later.iter().enumerate().rev() {
        match said(&later.read(rules, src), prop, src) {
            Some(Says::At(found)) => return Ok(found),
            Some(Says::Nothing) => return Err(Some(i)),
            None => {}
        }
    }
    match said(&site.read(src), prop, src) {
        Some(Says::At(found)) => Ok(found),
        _ => Err(None),
    }
}

/// What a call or an assignment says about a property, a colour's three parts put together.
fn said<'t>(read: &Read<'t, '_>, prop: &str, src: &str) -> Option<Says<Written<'t>>> {
    let parts = PARTS.map(|part| match read.find(&format!("{prop}.{part}")) {
        Some(Says::At(place)) if !place.whole => Some(place.node),
        _ => None,
    });
    if let [Some(r), Some(g), Some(b)] = parts {
        let mut around = r;
        while around.end_byte() < b.end_byte() || around.kind() == "arguments" {
            around = around.parent()?;
        }
        return Some(Says::At(Written::Colour([r, g, b], around)));
    }
    let part = format!("{prop}.r");
    let part = read
        .names()
        .find(|name| *name == part)
        .and_then(|name| read.find(name));
    match read.find(prop).or(part)? {
        Says::Nothing => Some(Says::Nothing),
        Says::At(mut place) => {
            // It may stand for a whole colour, which no plain value can take the place of.
            let sum = matches!(
                bare(place.node).kind(),
                "binary_expression" | "unary_expression"
            );
            if part.is_some() && !sum && plain(place.node, src).is_none() {
                place.whole = true;
            }
            Some(Says::At(Written::At(place)))
        }
    }
}

/// The literal a value is, or the one its constant has.
fn plain<'t>(node: Node<'t>, src: &str) -> Option<(ValueKind, Node<'t>)> {
    let node = bare(node);
    if literal(node, src).is_some() {
        return Some((ValueKind::Literal, node));
    }
    matches!(node.kind(), "identifier" | "shorthand_property_identifier")
        .then(|| constant(node, src))?
        .map(|at| (ValueKind::Constant, at))
}

impl Written<'_> {
    fn describe(&self, src: &str) -> SiteValue {
        match self {
            Self::At(place) => {
                let found = plain(place.node, src).filter(|_| !place.whole);
                SiteValue {
                    kind: found.map_or(ValueKind::Computed, |(kind, _)| kind),
                    text: short(text_of(place.node, src)),
                    value: found.and_then(|(_, at)| literal(at, src)),
                    shared: place.shared || place.whole,
                }
            }
            Self::Colour(parts, around) => {
                let value = parts.map(|part| {
                    let part = literal(bare(part), src).and_then(|v| v.as_f64());
                    part.filter(|v| (0.0..=1.0).contains(v))
                });
                let value = match value {
                    [Some(r), Some(g), Some(b)] => Some(Value::String(hex([r, g, b]))),
                    _ => None,
                };
                SiteValue {
                    kind: match value {
                        Some(_) => ValueKind::Literal,
                        None => ValueKind::Computed,
                    },
                    text: short(text_of(*around, src)),
                    value,
                    shared: true,
                }
            }
        }
    }
}

/// `#ff8800` for parts from 0 to 1.
fn hex(parts: [f64; 3]) -> String {
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    let [r, g, b] = parts.map(|v| (v * 255.0).round() as u8);
    format!("#{r:02x}{g:02x}{b:02x}")
}

/// The parts of `#ff8800`, as short as they still give that colour.
fn parts_of(value: &Value) -> Option<[Value; 3]> {
    let digits = value.as_str()?.strip_prefix('#').filter(|d| d.len() == 6)?;
    let all = u32::from_str_radix(digits, 16).ok()?;
    Some([16, 8, 0].map(|shift| {
        let part = f64::from((all >> shift) & 0xff) / 255.0;
        Value::from((part * 1000.0).round() / 1000.0)
    }))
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

/// What plain numbers and `Math.PI` come to: `-Math.PI / 2`.
fn sum(node: Node<'_>, src: &str) -> Option<f64> {
    let node = bare(node);
    let side = |field: &str| sum(node.child_by_field_name(field)?, src);
    let sign = || Some(text_of(node.child_by_field_name("operator")?, src));
    match node.kind() {
        "number" => number_value(text_of(node, src)),
        "member_expression" if text_of(node, src) == "Math.PI" => Some(std::f64::consts::PI),
        "unary_expression" => match sign()? {
            "-" => Some(-side("argument")?),
            "+" => side("argument"),
            _ => None,
        },
        "binary_expression" => {
            let (left, right) = (side("left")?, side("right")?);
            match sign()? {
                "+" => Some(left + right),
                "-" => Some(left - right),
                "*" => Some(left * right),
                "/" => Some(left / right),
                _ => None,
            }
        }
        _ => None,
    }
}

/// The value of a literal node, if it is one.
fn literal(node: Node<'_>, src: &str) -> Option<Value> {
    let raw = text_of(node, src);
    match node.kind() {
        "number" => number_value(raw).and_then(|v| serde_json::Number::from_f64(v).map(json_num)),
        "unary_expression" | "binary_expression" => {
            serde_json::Number::from_f64(sum(node, src)?).map(json_num)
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

/// A site found at `line:col`, with the value of each property.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct SiteInfo {
    pub site: EditSite,
    /// Only what a hand edit could be told about: set here, or not yet and can be added. `light.*`
    /// stands for all of `light` that isn't named.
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
    let absent = SiteValue {
        kind: ValueKind::Absent,
        text: String::new(),
        value: None,
        shared: false,
    };
    let props = site
        .names(rules, src)
        .into_iter()
        .filter_map(|name| {
            let value = match written(&site, rules, &name, src) {
                Ok(found) => found.describe(src),
                Err(after) => site
                    .adder(rules, &name, false, after, src)
                    .map(|_| absent.clone())?,
            };
            Some((name, value))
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

/// How a value nobody sets yet can be added.
enum Adder<'t, 'r> {
    /// `.setAngle(45)`, behind the call that makes the object or as a statement behind `after`;
    /// `arg` is which of its arguments the value is.
    Call {
        line: &'r Line,
        given: &'r [Arg],
        arg: usize,
        after: Option<Node<'t>>,
    },
    /// `dino.angle = 45` as a statement behind `after`.
    Assign { line: &'r Line, after: Node<'t> },
    /// A key in the options of a call: `{ angle: 45 }`, or `{ color: [1, 0.5, 0] }`.
    Key {
        at: Options<'t>,
        key: String,
        colour: bool,
    },
}

/// The line's arguments, and which of them is this property.
fn argument<'r>(line: &'r Line, prop: &str) -> Option<(&'r Line, &'r [Arg], usize)> {
    let Gives::Args(given) = &line.gives else {
        return None;
    };
    let is = |arg: &Arg| matches!(&arg.what, What::Value(name) if name == prop);
    Some((line, given, given.iter().position(is)?))
}

/// What the `*` of a line stand for when it says this property there, plainly: `x`, or
/// `[color.r, color.g, color.b]`.
fn sets(what: &What, words: &[String], prop: &str) -> Option<Vec<String>> {
    match what {
        What::Value(name) => starred(&filled(name, words), prop),
        What::List(items) if items.len() == PARTS.len() => {
            let part = |(item, part): (&Arg, &str)| match &item.what {
                What::Value(name) => starred(&filled(name, words), &format!("{prop}.{part}")),
                _ => None,
            };
            let found: Option<Vec<_>> = items.iter().zip(PARTS).map(part).collect();
            found?.into_iter().next()
        }
        _ => None,
    }
}

impl<'t, 'r> Site<'t, 'r> {
    /// The values the code sets here, and those a line of the rules could add.
    fn names(&self, rules: &'r CodeRules, src: &str) -> BTreeSet<String> {
        let whole = |name: &str| name.strip_suffix(".r").unwrap_or(name).to_owned();
        let mut out: BTreeSet<String> = (rules.set.iter().flat_map(Line::names))
            .filter(|name| !name.contains('*'))
            .map(whole)
            .collect();
        let later = self.later.iter().map(|later| later.read(rules, src));
        for read in later.chain([self.read(src)]) {
            out.extend(read.names().map(whole));
        }
        for room in self.rooms(rules, src) {
            let name = match room.what {
                What::Value(name) => Some(name),
                What::List(items) => items.first().and_then(|item| match &item.what {
                    What::Value(name) => Some(name),
                    _ => None,
                }),
                _ => None,
            };
            out.extend(name.map(|name| whole(&filled(name, &room.words))));
        }
        out.retain(|name| {
            name.strip_suffix(".g")
                .or(name.strip_suffix(".b"))
                .is_none()
        });
        out
    }

    /// The keys that could be written into the options the code has.
    fn rooms(&self, rules: &'r CodeRules, src: &str) -> Vec<Room<'t, 'r>> {
        // What a call gives may be kept (`const lamp = dino.addComponent("light")`), and what the
        // code does with that isn't read.
        let kept = |later: &&Later<'_, '_>| {
            (later.statement).is_some_and(|s| s.kind() != "expression_statement")
        };
        let later = self.later.iter().filter(|later| !kept(later));
        std::iter::once(self.read(src))
            .chain(later.map(|later| later.read(rules, src)))
            .flat_map(|read| read.rooms)
            .collect()
    }

    /// How a property nothing sets can be added, with a line whose value is plain. `after`: which
    /// of `later` leaves it unset. `colour`: the value is one like `#ff8800`.
    fn adder(
        &self,
        rules: &'r CodeRules,
        prop: &str,
        colour: bool,
        after: Option<usize>,
        src: &str,
    ) -> Option<Adder<'t, 'r>> {
        let mut rooms = Vec::new();
        if after.is_none() {
            if rules.adds_calls()
                && let Some((line, given, arg)) = rules.set.iter().find_map(|l| argument(l, prop))
            {
                return Some(Adder::Call {
                    line,
                    given,
                    arg,
                    after: None,
                });
            }
            rooms = self.rooms(rules, src);
            let is_colour = |what: &What| matches!(what, What::List(_));
            rooms.sort_by_key(|room| is_colour(room.what) != colour);
            let part = format!("{prop}.r");
            let made = rooms.iter().any(|room| {
                let says = |name: &str| starred(&filled(name, &room.words), &part).is_some();
                matches!(room.what, What::Call(line) if line.names().into_iter().any(says))
            });
            // Where a colour is made (`new Color(…)`), `#ff8800` isn't one.
            rooms.retain(|room| is_colour(room.what) || !(colour && made));
        }
        let key = |room: &Room<'t, 'r>| {
            let word = sets(room.what, &room.words, prop)?.pop();
            Some(Adder::Key {
                at: room.at,
                key: word
                    .filter(|_| room.key == "*")
                    .unwrap_or(room.key.to_owned()),
                colour: matches!(room.what, What::List(_)),
            })
        };
        // Options the call doesn't have yet come last: not every class of a game takes them.
        let (there, new): (Vec<_>, Vec<_>) =
            (rooms.into_iter()).partition(|room| matches!(room.at, Options::Object(_)));
        (there.iter().find_map(key))
            .or_else(|| self.statement(rules, prop, after))
            .or_else(|| new.iter().find_map(key))
    }

    /// How a property is set in a statement on the variable, behind the last one about it.
    fn statement(
        &self,
        rules: &'r CodeRules,
        prop: &str,
        after: Option<usize>,
    ) -> Option<Adder<'t, 'r>> {
        self.var.as_ref()?;
        let own = |line: &&Line| line.on && !line.written().contains('*');
        let assigned =
            rules.set.iter().filter(own).find(
                |line| matches!(&line.gives, Gives::Assigned(What::Value(name)) if name == prop),
            );
        if let Some(line) = assigned {
            let after = self.last_about(&line.name[0], after)?;
            return Some(Adder::Assign { line, after });
        }
        let (line, given, arg) = (rules
            .set
            .iter()
            .filter(own)
            .filter_map(|l| argument(l, prop)))
        .find(
            // The others need a number to start with.
            |(_, given, arg)| {
                (given.iter().enumerate()).all(|(i, a)| i == *arg || a.starts_as().is_some())
            },
        )?;
        Some(Adder::Call {
            line,
            given,
            arg,
            after: Some(self.last_about(&line.name[0], after)?),
        })
    }

    /// The last statement about `position` or whatever the name begins with, `from` the one of
    /// `later` on; else that one, else the one that makes the object.
    fn last_about(&self, first: &[String], from: Option<usize>) -> Option<Node<'t>> {
        let later = &self.later[from.unwrap_or(0)..];
        let last = later
            .iter()
            .rev()
            .find(|later| first.contains(&later.name[0]));
        last.or(from.map(|_| &later[0]))
            .and_then(|later| later.statement)
            .or(self.made_by)
    }
}

/// What an edit adds to the code.
#[derive(Default)]
struct Additions<'t, 'r> {
    calls: Vec<AddedCall<'t, 'r>>,
    /// Statements behind another: `dino.angle = 45`.
    statements: Vec<(Node<'t>, String)>,
    /// Keys for the options of a call: `angle: 45`.
    keys: Vec<(Options<'t>, String)>,
}

/// A call that sets values: what each of its arguments gets, by place.
struct AddedCall<'t, 'r> {
    line: &'r Line,
    given: &'r [Arg],
    after: Option<Node<'t>>,
    /// Place → (text, prop).
    args: BTreeMap<usize, (String, String)>,
}

impl AddedCall<'_, '_> {
    /// `setScale(1.5)`; nothing when an argument before the last one has no value.
    fn text(&self, now: &Values) -> Option<String> {
        let mut texts: Vec<Option<String>> = (self.given.iter().enumerate())
            .map(|(i, arg)| {
                if let Some((text, _)) = self.args.get(&i) {
                    return Some(text.clone());
                }
                let start = arg.starts_as()?;
                let shown = match &arg.what {
                    What::Value(name) => now.get(name).and_then(Value::as_f64),
                    _ => None,
                };
                // Where the game has it now, without the digits only a computer counts in.
                let short = |v: f64| format_number((v * 1e4).round() / 1e4, "0");
                Some(shown.map_or_else(|| start.to_owned(), short))
            })
            .collect();
        while texts.last() == Some(&None) {
            texts.pop();
        }
        let mut texts: Vec<String> = texts.into_iter().collect::<Option<_>>()?;
        // `setScale(2, 2)` reads as `setScale(2)` when the second can share the first.
        while let Some(shares) = self.given[texts.len() - 1].or.as_deref()
            && let Some((text, _)) = self.args.values().find(|(_, prop)| prop == shares)
            && texts.last() == Some(text)
        {
            texts.pop();
        }
        Some(format!("{}({})", self.line.written(), texts.join(", ")))
    }
}

impl<'t, 'r> Additions<'t, 'r> {
    fn add(
        &mut self,
        how: Adder<'t, 'r>,
        var: Option<&str>,
        change: &Change,
    ) -> Result<(), String> {
        let text = if matches!(how, Adder::Key { colour: true, .. }) {
            let parts = parts_of(&change.value).ok_or(NOT_A_COLOUR)?;
            let parts: Result<Vec<_>, _> = parts.iter().map(|v| format_value(v, "0")).collect();
            format!("[{}]", parts?.join(", "))
        } else {
            format_value(&change.value, "0")?
        };
        match how {
            Adder::Call {
                line,
                given,
                arg,
                after,
            } => {
                let same = |c: &AddedCall<'_, '_>| c.line == line && c.after == after;
                let at = self.calls.iter().position(same).unwrap_or_else(|| {
                    self.calls.push(AddedCall {
                        line,
                        given,
                        after,
                        args: BTreeMap::new(),
                    });
                    self.calls.len() - 1
                });
                self.calls[at].args.insert(arg, (text, change.prop.clone()));
            }
            Adder::Assign { line, after } => {
                let var = var.unwrap_or_default();
                let statement = format!("{var}.{} = {text}", line.written());
                self.statements.push((after, statement));
            }
            Adder::Key { at, key, .. } => {
                let key = if is_ident(&key) {
                    key
                } else {
                    format_string(&key, "\"")
                };
                self.keys.push((at, format!("{key}: {text}")));
            }
        }
        Ok(())
    }

    /// Every addition as (where, text). All go on a line that is there: the running game still
    /// names its things by the lines it was made on.
    fn texts(
        mut self,
        site: &Site<'t, '_>,
        now: &Values,
        src: &str,
        written: &mut Vec<String>,
        refused: &mut Vec<(String, String)>,
    ) -> Vec<(usize, String)> {
        let mut chained = String::new();
        for call in &self.calls {
            let props = call.args.values().map(|(_, prop)| prop.clone());
            let Some(text) = call.text(now) else {
                refused.extend(props.map(|p| (p.clone(), not_set(&p))));
                continue;
            };
            match call.after {
                None => {
                    let _ = write!(chained, ".{text}");
                }
                Some(after) => {
                    let var = site.var.as_deref().unwrap_or_default();
                    self.statements.push((after, format!("{var}.{text}")));
                }
            }
            written.extend(props);
        }
        let mut out: BTreeMap<usize, String> = BTreeMap::new();
        if !chained.is_empty() {
            out.insert(site.chain_end, chained);
        }
        for (after, statement) in self.statements {
            let text = out.entry(after.end_byte()).or_default();
            let _ = if text_of(after, src).ends_with(';') {
                write!(text, " {statement};")
            } else {
                write!(text, "; {statement}")
            };
        }
        while let Some((at, _)) = self.keys.first().cloned() {
            let (here, rest) = self
                .keys
                .into_iter()
                .partition(|(options, _)| *options == at);
            self.keys = rest;
            let keys: Vec<String> = Vec::into_iter(here).map(|(_, key)| key).collect();
            let keys = keys.join(", ");
            let (at, text) = match at {
                Options::Object(object) => {
                    let mut cursor = object.walk();
                    let last = (object.named_children(&mut cursor))
                        .filter(|n| n.kind() != "comment")
                        .last();
                    match last {
                        Some(last) => (last.end_byte(), format!(", {keys}")),
                        None => (object.start_byte() + 1, format!(" {keys} ")),
                    }
                }
                Options::Behind(last) => (last.end_byte(), format!(", {{ {keys} }}")),
                Options::Brackets(brackets) => (brackets.start_byte() + 1, format!("{{ {keys} }}")),
            };
            out.entry(at).or_default().push_str(&text);
        }
        out.into_iter().collect()
    }
}

const NOT_A_COLOUR: &str = "not a colour like #ff8800";

fn not_set(prop: &str) -> String {
    format!("{prop} isn't set in this call")
}

/// Writes literal values at the site at `line:col`. A value the code doesn't set yet is added
/// where the rules have a line for it: a call behind the one that makes the object
/// (`.setAngle(30)`), a key in its options, or a statement on the line of the last one about it.
/// Computed values are refused with a reason. `now`: what the thing shows in the game, for the
/// other values of a call that is added (`setLocalPosition(x, y, z)`).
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
    now: &Values,
) -> Result<EditOutcome, String> {
    let tree = parse(lang, src).ok_or("the file doesn't parse")?;
    let site = find(&tree, rules, src, line, col).ok_or_else(|| missing_call(line))?;
    let mut refused = Vec::new();
    let mut done = Vec::new();
    // (start, end, text, prop)
    let mut writes: Vec<(usize, usize, String, String)> = Vec::new();
    let mut added = Additions::default();
    for change in changes {
        let prop = &change.prop;
        let found = match written(&site, rules, prop, src) {
            Ok(found) => found,
            Err(after) => {
                let colour = parts_of(&change.value).is_some();
                let how = site.adder(rules, prop, colour, after, src);
                let is_call = matches!(how, Some(Adder::Call { .. }));
                let add = how
                    .ok_or_else(|| not_set(prop))
                    .and_then(|how| added.add(how, site.var.as_deref(), change));
                match add {
                    // Whether a call has all it needs is known with the last change.
                    Ok(()) if is_call => {}
                    Ok(()) => done.push(prop.clone()),
                    Err(why) => refused.push((prop.clone(), why)),
                }
                continue;
            }
        };
        let info = found.describe(src);
        if info.kind == ValueKind::Computed {
            refused.push((
                prop.clone(),
                format!("{prop} is computed here ({})", info.text),
            ));
            continue;
        }
        let targets: Vec<(Node<'_>, Value)> = match found {
            Written::At(place) => (plain(place.node, src).into_iter())
                .map(|(_, at)| (at, change.value.clone()))
                .collect(),
            Written::Colour(nodes, _) => {
                let Some(parts) = parts_of(&change.value) else {
                    refused.push((prop.clone(), NOT_A_COLOUR.to_owned()));
                    continue;
                };
                nodes.map(bare).into_iter().zip(parts).collect()
            }
        };
        let mut texts = Vec::new();
        let mut why = None;
        for (target, value) in &targets {
            // A sum has no style of its own.
            let sum = target.kind() == "binary_expression";
            let old = if sum { "" } else { text_of(*target, src) };
            let text = format_value(value, old);
            let range = target.byte_range();
            let other = (writes.iter()).find(|w| w.0 == range.start && w.1 == range.end);
            match (text, other) {
                (Err(e), _) => why = Some(e),
                (Ok(text), Some(other)) if other.2 != text => {
                    let old = text_of(*target, src);
                    why = Some(format!("{prop} shares {old} with {}", other.3));
                }
                (Ok(_), Some(_)) => {}
                (Ok(text), None) => texts.push((range.start, range.end, text, prop.clone())),
            }
        }
        if let Some(why) = why {
            refused.push((prop.clone(), why));
        } else {
            writes.extend(texts);
            done.push(prop.clone());
        }
    }
    let more = added.texts(&site, now, src, &mut done, &mut refused);
    writes.extend((more.into_iter()).map(|(at, text)| (at, at, text, String::new())));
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
        written: done,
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
    /// A config knob: the number at `path` in the tuning file `id`.
    Config {
        id: String,
        path: Vec<String>,
        from: Numbers,
    },
}

/// Where the game's code has a tuning file's numbers from; each holds the path it imports.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Numbers {
    /// The game's own content loader (doc 30): `content.config("level").hero.x`.
    Content(String),
    /// The file itself, `import { values as levelTuning } from "./level.tuning.json"`:
    /// `levelTuning.hero.x`.
    File(String),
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

/// `content.config("level").dino.x` for `values` that is `content.config("level")`
/// (non-identifier keys as `["…"]`).
fn config_expr(values: &str, path: &[String]) -> String {
    let mut out = values.to_owned();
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
    let found = written(&site, rules, prop, src).map_err(|_| not_set(prop))?;
    let place = match found {
        Written::At(place) if !found.describe(src).shared => place,
        _ => {
            let text = found.describe(src).text;
            return Err(format!("{text} also sets another value; split it first"));
        }
    };
    let was = text_of(place.node, src).to_owned();
    let (wrote, import) = match to {
        Rewrite::Number(v) => (format_value(v, "")?, None),
        Rewrite::Config { id, path, from } => {
            let (values, import) = numbers(tree.root_node(), src, id, from);
            (config_expr(&values, path), import)
        }
    };
    let mut text = src.to_owned();
    let new = match place.node.kind() {
        "shorthand_property_identifier" => format!("{was}: {wrote}"),
        _ => wrote.clone(),
    };
    text.replace_range(place.node.byte_range(), &new);
    if let Some((at, line)) = import {
        // Above the value: every import is.
        text.insert_str(at, &line);
    }
    let had_errors = tree.root_node().has_error();
    let reparsed = parse(lang, &text).ok_or("the edited file doesn't parse")?;
    if reparsed.root_node().has_error() && !had_errors {
        return Err("the edit would break the file; nothing was written".to_owned());
    }
    Ok(Rewritten { text, was, wrote })
}

/// How the code of a file names the numbers of a tuning file, and the import it needs for that,
/// with the place it goes, when the file doesn't have it yet.
fn numbers(
    root: Node<'_>,
    src: &str,
    id: &str,
    from: &Numbers,
) -> (String, Option<(usize, String)>) {
    let mut cursor = root.walk();
    let imports: Vec<_> = root
        .children(&mut cursor)
        .filter(|n| n.kind() == "import_statement")
        .collect();
    // Behind the last import, on a line of its own.
    let at = imports.last().map_or(0, |last| {
        let end = last.end_byte();
        src[end..].find('\n').map_or(src.len(), |i| end + i + 1)
    });
    let line = |names: &str, path: &str| {
        let start = if at > 0 && !src[..at].ends_with('\n') {
            "\n"
        } else {
            ""
        };
        let from = format_string(path, "\"");
        Some((at, format!("{start}import {{ {names} }} from {from};\n")))
    };
    match from {
        Numbers::Content(path) => {
            let has = |n: &Node<'_>| imported(*n, "content", src) == Some("content");
            let import = (!imports.iter().any(has))
                .then(|| line("content", path))
                .flatten();
            let id = format_string(id, "\"");
            (format!("content.config({id})"), import)
        }
        Numbers::File(path) => {
            let is_file = |n: &&Node<'_>| {
                let source = n.child_by_field_name("source");
                source.and_then(|s| unquote(text_of(s, src))).as_ref() == Some(path)
            };
            let mut there = imports.iter().filter(is_file);
            if let Some(name) = there.find_map(|n| imported(*n, "values", src)) {
                return (name.to_owned(), None);
            }
            let name = free_name(root, src, &format!("{}Tuning", camel(id)));
            let import = line(&format!("values as {name}"), path);
            (name, import)
        }
    }
}

/// What an import statement calls `name` in this file (`hero` for `{ values as hero }`), when it
/// brings that in.
fn imported<'s>(statement: Node<'_>, name: &str, src: &'s str) -> Option<&'s str> {
    let mut found = None;
    each(statement, &mut |n| {
        if n.kind() != "import_specifier" {
            return;
        }
        let field = |field| n.child_by_field_name(field).map(|n| text_of(n, src));
        if field("name") == Some(name) {
            found = found.or(field("alias").or(field("name")));
        }
    });
    found
}

/// `heroSpeed` for the config id `hero-speed`.
fn camel(id: &str) -> String {
    let mut out = String::new();
    for word in id.split(['-', '_']).filter(|w| !w.is_empty()) {
        let mut chars = word.chars();
        match chars.next() {
            Some(first) if !out.is_empty() => out.push(first.to_ascii_uppercase()),
            // A name can't start with a digit.
            Some(first) if first.is_ascii_digit() => out.extend(['_', first]),
            Some(first) => out.push(first),
            None => {}
        }
        out.push_str(chars.as_str());
    }
    out
}

/// `name`, or with a number behind it when the file has one like it.
fn free_name(root: Node<'_>, src: &str, name: &str) -> String {
    let mut taken = BTreeSet::new();
    each(root, &mut |n| {
        if n.kind().ends_with("identifier") {
            taken.insert(text_of(n, src));
        }
    });
    // One more than there are names taken: one of them is free.
    (1..=taken.len() + 1)
        .map(|i| match i {
            1 => name.to_owned(),
            i => format!("{name}{i}"),
        })
        .find(|name| !taken.contains(name.as_str()))
        .unwrap_or_default()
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
            &Values::new(),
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
            &Values::new(),
        )
        .unwrap();
        assert_eq!(out.written, Vec::<String>::new());
        assert_eq!(out.text, computed);
        assert!(out.refused[0].1.contains("computed here (w / 2)"));

        assert!(
            edit(
                &rules(),
                Lang::JavaScript,
                computed,
                1,
                1,
                &[],
                &Values::new()
            )
            .is_err()
        );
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
            &Values::new(),
        )
        .unwrap();
        assert!(out.text.contains("image(5, 2"));
    }
}
