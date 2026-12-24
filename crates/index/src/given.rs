//! What a name in the code stands for: the `new …` or the call it was given, seen from where the
//! name is written. Only what is sure counts: a name that may be something else by then, a
//! parameter, or one taken from another object stands for nothing.

use tree_sitter::Node;

use crate::rules::{bare, each, text_of};

/// The `new …` or the call that made what stands at `handed`: itself, or what the variable
/// (`hero`) or field (`this.hero`) there holds.
pub(crate) fn given<'t>(handed: Node<'t>, src: &str) -> Option<Node<'t>> {
    let handed = bare(handed);
    let value = match handed.kind() {
        "identifier" => variable(handed, src)?,
        "member_expression" => field(handed, src)?,
        _ => handed,
    };
    Some(bare(value)).filter(|v| matches!(v.kind(), "new_expression" | "call_expression"))
}

pub(crate) fn is_function(node: Node<'_>) -> bool {
    matches!(
        node.kind(),
        "arrow_function"
            | "function_expression"
            | "function_declaration"
            | "generator_function"
            | "generator_function_declaration"
            | "method_definition"
    )
}

/// A run of statements, one after the other.
pub(crate) fn is_block(node: Node<'_>) -> bool {
    matches!(
        node.kind(),
        "program" | "statement_block" | "switch_case" | "switch_default"
    )
}

/// `hero = …` standing by itself: what `hero` gets.
pub(crate) fn assigned_in<'t>(statement: Node<'t>, name: &str, src: &str) -> Option<Node<'t>> {
    let set = (statement.kind() == "expression_statement").then(|| statement.named_child(0))??;
    (set.kind() == "assignment_expression" && is_left(set, name, src))
        .then(|| set.child_by_field_name("right"))?
}

fn is_left(assignment: Node<'_>, name: &str, src: &str) -> bool {
    (assignment.child_by_field_name("left")).is_some_and(|left| text_of(left, src) == name)
}

/// Whether `name` is given something anywhere in there; `now`: leaving out what functions do later.
pub(crate) fn assigns(node: Node<'_>, name: &str, now: bool, src: &str) -> bool {
    if node.kind() == "assignment_expression" && is_left(node, name, src) {
        return true;
    }
    if now && is_function(node) {
        return false;
    }
    let mut cursor = node.walk();
    node.named_children(&mut cursor)
        .any(|child| assigns(child, name, now, src))
}

/// Whether the name is one of those in `x`, `{ x }`, `[x]` or a list of parameters.
fn binds(pattern: Node<'_>, name: &str, src: &str) -> bool {
    let mut found = false;
    each(pattern, &mut |n| {
        found |= matches!(
            n.kind(),
            "identifier" | "shorthand_property_identifier_pattern"
        ) && text_of(n, src) == name;
    });
    found
}

/// What a block says about a name.
enum Seen<'t> {
    Nothing,
    /// It is there, and what it holds isn't sure.
    Unsure,
    Holds(Node<'t>),
}

/// `later`: the name stands in a function, which may run when the whole block has.
fn in_block<'t>(block: Node<'t>, name: &str, before: usize, later: bool, src: &str) -> Seen<'t> {
    let mut seen = Seen::Nothing;
    let mut cursor = block.walk();
    for statement in block.named_children(&mut cursor) {
        let is_before = statement.start_byte() < before;
        let declared = statement
            .child_by_field_name("declaration")
            .unwrap_or(statement);
        match declared.kind() {
            "lexical_declaration" | "variable_declaration" => {
                let mut cursor = declared.walk();
                for one in declared.named_children(&mut cursor) {
                    let Some(bound) = one.child_by_field_name("name") else {
                        continue;
                    };
                    if !binds(bound, name, src) {
                        continue;
                    }
                    seen = match one.child_by_field_name("value") {
                        Some(value) if bound.kind() == "identifier" && (is_before || later) => {
                            Seen::Holds(value)
                        }
                        _ => Seen::Unsure,
                    };
                }
            }
            "function_declaration" | "generator_function_declaration" | "class_declaration"
                if (declared.child_by_field_name("name"))
                    .is_some_and(|n| text_of(n, src) == name) =>
            {
                return Seen::Unsure;
            }
            _ => {}
        }
        if later {
            if assigns(statement, name, false, src) {
                return Seen::Unsure;
            }
        } else if is_before {
            if let Some(value) = assigned_in(statement, name, src) {
                // `hero = dress(hero)`: the one handed over is still the one before.
                if statement.end_byte() <= before {
                    seen = Seen::Holds(value);
                }
            } else if assigns(statement, name, false, src) {
                seen = Seen::Unsure;
            }
        }
    }
    seen
}

fn variable<'t>(at: Node<'t>, src: &str) -> Option<Node<'t>> {
    let name = text_of(at, src);
    let mut later = false;
    let mut around = at.parent();
    while let Some(node) = around {
        if is_block(node) {
            match in_block(node, name, at.start_byte(), later, src) {
                Seen::Nothing => {}
                Seen::Unsure => return None,
                Seen::Holds(value) => return Some(value),
            }
        } else {
            // `(mat) => …`, `catch (mat)`, `for (const mat of …)`.
            let own = ["parameters", "parameter", "left", "initializer"];
            let is_own = matches!(
                node.kind(),
                "for_statement" | "for_in_statement" | "catch_clause"
            ) || is_function(node);
            if is_own
                && (own
                    .iter()
                    .filter_map(|field| node.child_by_field_name(field)))
                .any(|pattern| binds(pattern, name, src))
            {
                return None;
            }
            later |= is_function(node);
        }
        around = node.parent();
    }
    None
}

/// What `this.hero` holds: given in the same function before, or only once in the whole class.
fn field<'t>(at: Node<'t>, src: &str) -> Option<Node<'t>> {
    let name = text_of(at, src);
    let own = name.strip_prefix("this.")?;
    let mut around = at.parent();
    while let Some(node) = around.filter(|n| !is_function(*n) && n.kind() != "class_body") {
        if is_block(node) {
            match in_block(node, name, at.start_byte(), false, src) {
                Seen::Nothing => {}
                Seen::Unsure => return None,
                Seen::Holds(value) => return Some(value),
            }
        }
        around = node.parent();
    }
    let class =
        std::iter::successors(at.parent(), Node::parent).find(|n| n.kind() == "class_body")?;
    let mut all = Vec::new();
    each(class, &mut |n| {
        if n.kind() == "assignment_expression" && is_left(n, name, src) {
            all.extend(n.child_by_field_name("right"));
        } else if field_name(n).is_some_and(|f| text_of(f, src) == own) {
            all.extend(n.child_by_field_name("value"));
        }
    });
    match all[..] {
        [value] => Some(value),
        _ => None,
    }
}

/// The name of a field of a class: `hero` for `private hero = new Sprite(t);`.
pub(crate) fn field_name(node: Node<'_>) -> Option<Node<'_>> {
    match node.kind() {
        "public_field_definition" => node.child_by_field_name("name"),
        "field_definition" => node.child_by_field_name("property"),
        _ => None,
    }
}
