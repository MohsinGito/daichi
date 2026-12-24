//! Reads a game's code by the lines of its engine's `code.json` ([`CodeRules`]): which line a call
//! fits, and where in it each value stands.

use daichi_project::code_rules::{Arg, CodeRules, Gives, Line, What};
use tree_sitter::Node;

pub(crate) fn text_of<'a>(node: Node<'_>, src: &'a str) -> &'a str {
    &src[node.byte_range()]
}

/// Every node of a file, depth first.
pub(crate) fn each<'t>(root: Node<'t>, f: &mut impl FnMut(Node<'t>)) {
    f(root);
    let mut cursor = root.walk();
    for child in root.children(&mut cursor) {
        each(child, f);
    }
}

/// `this.sound.play` → `["this", "sound", "play"]`; what is called on the way is looked through.
pub(crate) fn name_of<'a>(node: Node<'_>, src: &'a str) -> Vec<&'a str> {
    let mut name = Vec::new();
    let mut current = Some(node);
    while let Some(n) = current {
        match n.kind() {
            "member_expression" => {
                if let Some(property) = n.child_by_field_name("property") {
                    name.push(text_of(property, src));
                }
                current = n.child_by_field_name("object");
            }
            "identifier" | "this" | "property_identifier" => {
                name.push(text_of(n, src));
                current = None;
            }
            "call_expression" => current = n.child_by_field_name("function"),
            "new_expression" => current = n.child_by_field_name("constructor"),
            "non_null_expression" | "parenthesized_expression" => current = n.named_child(0),
            _ => current = None,
        }
    }
    name.reverse();
    name
}

pub(crate) fn args_of(node: Node<'_>) -> Vec<Node<'_>> {
    let Some(args) = node.child_by_field_name("arguments") else {
        return Vec::new();
    };
    let mut cursor = args.walk();
    args.named_children(&mut cursor)
        .filter(|n| n.kind() != "comment")
        .collect()
}

/// The value under a key of an object written out in code.
pub(crate) fn field<'t>(object: Node<'t>, key: &str, src: &str) -> Option<Node<'t>> {
    if object.kind() != "object" {
        return None;
    }
    let mut cursor = object.walk();
    object
        .named_children(&mut cursor)
        .filter(|pair| pair.kind() == "pair")
        .find(|pair| {
            pair.child_by_field_name("key")
                .is_some_and(|k| text_of(k, src).trim_matches(['"', '\'']) == key)
        })
        .and_then(|pair| pair.child_by_field_name("value"))
}

/// A call or a `new`, as a line sees it.
pub(crate) struct Call<'t, 's> {
    pub new: bool,
    pub name: Vec<&'s str>,
    pub args: Vec<Node<'t>>,
}

impl<'t, 's> Call<'t, 's> {
    pub fn at(node: Node<'t>, src: &'s str) -> Option<Self> {
        let (new, name) = match node.kind() {
            "call_expression" => (false, "function"),
            "new_expression" => (true, "constructor"),
            _ => return None,
        };
        Some(Self {
            new,
            name: name_of(node.child_by_field_name(name)?, src),
            args: args_of(node),
        })
    }

    /// The first line that fits: its name does, and `{ … }` stands where the line has it.
    pub fn line<'r>(&self, lines: &'r [Line]) -> Option<&'r Line> {
        lines
            .iter()
            .find(|line| line.fits(self.new, &self.name) && self.looks_like(line))
    }

    fn looks_like(&self, line: &Line) -> bool {
        let Gives::Args(given) = &line.gives else {
            return false;
        };
        given
            .iter()
            .zip(&self.args)
            .all(|(arg, node)| match arg.what {
                What::Value(_) => node.kind() != "object",
                What::Keys(_) => !matches!(node.kind(), "string" | "template_string" | "number"),
                What::Other | What::Made => true,
            })
    }

    /// Every value a line names that is written in this call.
    pub fn values<'r>(&self, line: &'r Line, src: &str) -> Vec<(&'r str, Node<'t>)> {
        let Gives::Args(given) = &line.gives else {
            return Vec::new();
        };
        line.names()
            .into_iter()
            .filter_map(|name| {
                let place = place(given, &self.args, name, src)?;
                (!place.shared).then_some((name, place.node))
            })
            .collect()
    }
}

/// Where a value stands in a call.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Place<'t> {
    pub node: Node<'t>,
    /// It is left out there and counts for another value (`setScale(2)` for `scaleY`).
    pub shared: bool,
}

/// The value of a name in a call's arguments.
pub(crate) fn place<'t>(
    given: &[Arg],
    args: &[Node<'t>],
    name: &str,
    src: &str,
) -> Option<Place<'t>> {
    let own = |node| Place {
        node,
        shared: false,
    };
    given.iter().enumerate().find_map(|(i, arg)| {
        // Behind `...rest` nobody can count.
        let node = args
            .iter()
            .take(i)
            .find(|n| n.kind() == "spread_element")
            .or_else(|| args.get(i));
        match (&arg.what, node) {
            (What::Value(n), Some(node)) if n == name => Some(own(*node)),
            (What::Value(n), None) if n == name => {
                let shared = place(&given[..i], args, arg.or.as_deref()?, src)?;
                Some(Place {
                    shared: true,
                    ..shared
                })
            }
            (What::Keys(keys), Some(node)) => under(keys, *node, name, src).map(own),
            _ => None,
        }
    })
}

fn under<'t>(keys: &[(String, What)], object: Node<'t>, name: &str, src: &str) -> Option<Node<'t>> {
    keys.iter().find_map(|(key, what)| match what {
        What::Value(n) if n == name => field(object, key, src),
        What::Keys(inner) => under(inner, field(object, key, src)?, name, src),
        _ => None,
    })
}

/// Everything `make` and `set` name at a node: a call, a `new` or an assignment.
pub(crate) fn named<'r, 't>(
    rules: &'r CodeRules,
    node: Node<'t>,
    src: &str,
) -> Vec<(&'r str, Node<'t>)> {
    if node.kind() == "assignment_expression" {
        let (Some(left), Some(right)) = (
            node.child_by_field_name("left")
                .filter(|l| l.kind() == "member_expression"),
            node.child_by_field_name("right"),
        ) else {
            return Vec::new();
        };
        let name = name_of(left, src);
        return rules
            .set
            .iter()
            .filter(|line| line.fits(false, &name))
            .find_map(|line| match &line.gives {
                Gives::Assigned(value) => Some(vec![(value.as_str(), right)]),
                Gives::Args(_) => None,
            })
            .unwrap_or_default();
    }
    let Some(call) = Call::at(node, src) else {
        return Vec::new();
    };
    let Some(line) = call.line(&rules.make).or_else(|| call.line(&rules.set)) else {
        return Vec::new();
    };
    call.values(line, src)
}
