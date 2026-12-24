//! Reads a game's code by the lines of its engine's `code.json` ([`CodeRules`]): which line a call
//! fits, and where in it each value stands.

use daichi_project::code_rules::{Arg, CodeRules, Gives, Line, What, filled};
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

/// What only says something about a type, or groups: `(…)`, `… as Mesh`, `…!`.
pub(crate) fn wraps(node: Node<'_>) -> bool {
    matches!(
        node.kind(),
        "parenthesized_expression"
            | "as_expression"
            | "satisfies_expression"
            | "non_null_expression"
    )
}

/// What stands inside `(…)`, `… as Mesh` and `…!`.
pub(crate) fn bare(mut node: Node<'_>) -> Node<'_> {
    while wraps(node)
        && let Some(inner) = node.named_child(0)
    {
        node = inner;
    }
    node
}

/// `this.sound.play` → `["this", "sound", "play"]`; what is called on the way is looked through.
pub(crate) fn name_of<'a>(node: Node<'_>, src: &'a str) -> Vec<&'a str> {
    let mut name = Vec::new();
    let mut current = Some(node);
    while let Some(n) = current.map(bare) {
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

/// The keys of an object written out in code, and the value of each. `{ x }` has the value `x`.
pub(crate) fn pairs<'t, 's>(object: Node<'t>, src: &'s str) -> Vec<(&'s str, Node<'t>)> {
    let mut cursor = object.walk();
    object
        .named_children(&mut cursor)
        .filter_map(|pair| match pair.kind() {
            "pair" => {
                let key = text_of(pair.child_by_field_name("key")?, src);
                Some((
                    key.trim_matches(['"', '\'']),
                    pair.child_by_field_name("value")?,
                ))
            }
            "shorthand_property_identifier" => Some((text_of(pair, src), pair)),
            _ => None,
        })
        .collect()
}

/// `light` for `"light"`, `Spinner` for `Spinner` and `scripts.Spinner`: what `*` stands for.
fn word<'s>(node: Node<'_>, src: &'s str) -> Option<&'s str> {
    let node = bare(node);
    let text = text_of(node, src);
    match node.kind() {
        "string" => text.get(1..text.len().checked_sub(1)?),
        "identifier" => Some(text),
        "member_expression" => name_of(node, src).pop(),
        _ => None,
    }
}

/// How well a line fits a call.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Fit {
    No,
    /// Where the line has a `new …(…)` or a `[…]`, something else stands.
    Nearly,
    Yes,
}

fn fit(what: &What, node: Node<'_>, src: &str) -> Fit {
    let inner = bare(node);
    let fits = |yes: bool| if yes { Fit::Yes } else { Fit::No };
    match what {
        What::Other | What::Made => Fit::Yes,
        What::Value(_) | What::Each(_) => fits(inner.kind() != "object"),
        What::Keys(_) => fits(!matches!(
            inner.kind(),
            "string" | "template_string" | "number"
        )),
        What::Word(is) => fits(inner.kind() == "string" && word(inner, src) == Some(is)),
        What::Any => fits(word(inner, src).is_some()),
        What::Call(_) | What::List(_) => {
            if stands(what, inner, src) {
                Fit::Yes
            } else {
                Fit::Nearly
            }
        }
    }
}

/// Whether the very `new …(…)` or `[…]` of a line stands there.
fn stands(what: &What, node: Node<'_>, src: &str) -> bool {
    match what {
        What::List(_) => node.kind() == "array",
        What::Call(line) => Call::at(node, src).is_some_and(|call| line.fits(call.new, &call.name)),
        _ => true,
    }
}

/// A call or a `new`, as a line sees it.
pub(crate) struct Call<'t, 's> {
    pub node: Node<'t>,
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
            node,
            new,
            name: name_of(node.child_by_field_name(name)?, src),
            args: args_of(node),
        })
    }

    /// The first line that fits: its name does, and what stands in the brackets.
    pub fn line<'r>(&self, lines: &'r [Line], src: &str) -> Option<&'r Line> {
        let fits = |line: &&Line| line.fits(self.new, &self.name);
        let how = |line: &Line| fit_args(line, &self.args, src);
        let named = || lines.iter().filter(fits);
        named()
            .find(|line| how(line) == Fit::Yes)
            .or_else(|| named().find(|line| how(line) == Fit::Nearly))
    }
}

/// How well a line fits what stands between the brackets of a call.
fn fit_args(line: &Line, args: &[Node<'_>], src: &str) -> Fit {
    let Gives::Args(given) = &line.gives else {
        return Fit::No;
    };
    // `addChild(a, b)`: nobody can tell which of them the line is about.
    if args.len() > given.len() && given.iter().any(|arg| arg.what == What::Made) {
        return Fit::No;
    }
    (given.iter().zip(args))
        .map(|(arg, node)| fit(&arg.what, *node, src))
        .min()
        .unwrap_or(Fit::Yes)
}

/// Where a value stands in code.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Place<'t> {
    pub node: Node<'t>,
    /// It counts for another value too (`setScale(2)` for `scaleY`).
    pub shared: bool,
    /// Something else stands there, which works out this value and others: `position = spawn`.
    pub whole: bool,
}

/// What code says about a value.
#[derive(Debug, Clone, Copy)]
pub(crate) enum Says<T> {
    At(T),
    /// It is what the engine starts with: `position = new Vector3()`.
    Nothing,
}

/// A key that isn't written yet in the options of a call, and could be.
pub(crate) struct Room<'t, 'r> {
    /// The key, `*` for any, and what a line has under it.
    pub key: &'r str,
    pub what: &'r What,
    /// What the `*` before it stand for.
    pub words: Vec<String>,
    pub at: Options<'t>,
}

/// Where the options of a call are, or would be.
#[derive(Clone, Copy, PartialEq, Eq, Hash)]
pub(crate) enum Options<'t> {
    Object(Node<'t>),
    /// The call has none yet, and they go behind its last argument.
    Behind(Node<'t>),
    /// The call has no arguments: its brackets.
    Brackets(Node<'t>),
}

/// What lines say about a call or an assignment.
#[derive(Default)]
pub(crate) struct Read<'t, 'r> {
    said: Vec<(String, Says<Place<'t>>)>,
    /// What stands there and has no value written in it: `Vector3.Zero()`.
    empty: Vec<usize>,
    pub rooms: Vec<Room<'t, 'r>>,
}

impl<'t, 'r> Read<'t, 'r> {
    /// Reads a call the way `line` has it.
    pub fn call(&mut self, line: &'r Line, words: Vec<String>, call: &Call<'t, '_>, src: &str) {
        let how = fit_args(line, &call.args, src);
        let Gives::Args(given) = &line.gives else {
            return;
        };
        if how == Fit::No {
            return;
        }
        let mut words = words;
        self.list(given, &mut words, &call.args, src);
        if let Some(What::Keys(keys)) = given.get(call.args.len()).map(|arg| &arg.what)
            && let Some(brackets) = call.node.child_by_field_name("arguments")
        {
            let last = call.args.last();
            let at = last.map_or(Options::Brackets(brackets), |n| Options::Behind(*n));
            self.room(keys, &[], &words, at);
        }
    }

    fn room(
        &mut self,
        keys: &'r [(String, What)],
        taken: &[&str],
        words: &[String],
        at: Options<'t>,
    ) {
        let free = keys
            .iter()
            .filter(|(key, _)| !taken.contains(&key.as_str()));
        self.rooms.extend(free.map(|(key, what)| Room {
            key,
            what,
            words: words.to_vec(),
            at,
        }));
    }

    /// Reads what stands behind `=`.
    pub fn assigned(&mut self, what: &'r What, words: Vec<String>, node: Node<'t>, src: &str) {
        self.what(what, &mut { words }, node, src);
    }

    fn list(&mut self, given: &'r [Arg], words: &mut Vec<String>, args: &[Node<'t>], src: &str) {
        for (i, arg) in given.iter().enumerate() {
            // Behind `...rest` nobody can count.
            if let Some(rest) = (args.iter().take(i + 1)).find(|n| n.kind() == "spread_element") {
                self.whole(&arg.what, words, *rest);
                continue;
            }
            match (&arg.what, args.get(i)) {
                (What::Any, Some(node)) => words.extend(word(*node, src).map(str::to_owned)),
                // Options that come from elsewhere say nothing; what is set later counts.
                (What::Keys(_), Some(node)) if bare(*node).kind() != "object" => {}
                (what, Some(node)) => self.what(what, words, *node, src),
                (What::Value(name), None) => {
                    let or = arg.or.as_deref().map(|or| filled(or, words));
                    let same = self.said.iter().rev().find(|(n, _)| Some(n) == or.as_ref());
                    if let Some((_, Says::At(place))) = same {
                        let shared = Says::At(Place {
                            shared: true,
                            ..*place
                        });
                        self.said.push((filled(name, words), shared));
                    }
                }
                (_, None) => {}
            }
        }
    }

    fn what(&mut self, what: &'r What, words: &mut Vec<String>, node: Node<'t>, src: &str) {
        let inner = bare(node);
        match what {
            What::Other | What::Made | What::Word(_) | What::Any => {}
            What::Value(_) | What::Each(_) if inner.kind() != "object" => {
                for (i, name) in what.names().into_iter().enumerate() {
                    let place = Place {
                        node,
                        shared: i > 0,
                        whole: false,
                    };
                    self.said.push((filled(name, words), Says::At(place)));
                }
            }
            What::Keys(keys) if inner.kind() == "object" => {
                let written = pairs(inner, src);
                let taken: Vec<_> = written.iter().map(|(key, _)| *key).collect();
                self.room(keys, &taken, words, Options::Object(inner));
                for (key, value) in written {
                    for (is, what) in keys {
                        if is == "*" {
                            words.push(key.to_owned());
                            self.what(what, words, value, src);
                            words.pop();
                        } else if is == key {
                            self.what(what, words, value, src);
                        }
                    }
                }
            }
            What::List(items) if stands(what, inner, src) => {
                let mut cursor = inner.walk();
                let nodes: Vec<_> = (inner.named_children(&mut cursor))
                    .filter(|n| n.kind() != "comment")
                    .collect();
                self.list(items, words, &nodes, src);
                self.left_out(items, words, nodes.len());
            }
            What::Call(line) if stands(what, inner, src) => {
                if line.names().is_empty() {
                    self.empty.push(inner.id());
                }
                if let Gives::Args(given) = &line.gives {
                    let args = args_of(inner);
                    self.list(given, words, &args, src);
                    self.left_out(given, words, args.len());
                }
            }
            _ => self.whole(what, words, node),
        }
    }

    /// Something that isn't written out as `what` has it works out every value in it.
    fn whole(&mut self, what: &What, words: &[String], node: Node<'t>) {
        let place = Place {
            node,
            shared: true,
            whole: true,
        };
        let names = what.names().into_iter();
        self.said
            .extend(names.map(|name| (filled(name, words), Says::At(place))));
    }

    /// `new Vector3()` sets all three, though none is written.
    fn left_out(&mut self, given: &[Arg], words: &[String], written: usize) {
        let names = given.iter().skip(written).flat_map(|arg| arg.what.names());
        let names: Vec<_> = names.map(|name| filled(name, words)).collect();
        for name in names {
            if !self.said.iter().any(|(n, _)| *n == name) {
                self.said.push((name, Says::Nothing));
            }
        }
    }

    /// What is said about the value of this name.
    pub fn find(&self, name: &str) -> Option<Says<Place<'t>>> {
        let whole = |says: &Says<Place<'_>>| matches!(says, Says::At(place) if place.whole);
        let own = self.said.iter().find(|(n, s)| n == name && !whole(s));
        if let Some((_, says)) = own {
            return Some(*says);
        }
        // `size` for `size.x`: what is said there says all of it.
        let within = |n: &str| {
            name.strip_prefix(n)
                .is_some_and(|rest| rest.starts_with('.'))
        };
        let (_, says) = self.said.iter().find(|(n, _)| n == name || within(n))?;
        Some(match says {
            Says::At(place) if !self.empty.contains(&bare(place.node).id()) => Says::At(Place {
                shared: true,
                whole: true,
                ..*place
            }),
            _ => Says::Nothing,
        })
    }

    /// The names of every value it says something about.
    pub fn names(&self) -> impl Iterator<Item = &str> {
        self.said.iter().map(|(name, _)| name.as_str())
    }

    /// The values that stand there by themselves.
    fn values(self) -> Vec<(String, Node<'t>)> {
        let mut out: Vec<(String, Node<'t>)> = Vec::new();
        for (name, says) in self.said {
            if let Says::At(place) = says
                && !place.shared
                && out.iter().all(|(n, _)| *n != name)
            {
                out.push((name, place.node));
            }
        }
        out
    }
}

/// Everything `make` and `set` name at a node: a call, a `new` or an assignment.
pub(crate) fn named<'t>(rules: &CodeRules, node: Node<'t>, src: &str) -> Vec<(String, Node<'t>)> {
    let mut read = Read::default();
    if node.kind() == "assignment_expression" {
        let (Some(left), Some(right)) = (
            node.child_by_field_name("left")
                .filter(|l| l.kind() == "member_expression"),
            node.child_by_field_name("right"),
        ) else {
            return Vec::new();
        };
        let name = name_of(left, src);
        for line in rules.set.iter().filter(|line| line.fits(false, &name)) {
            if let Gives::Assigned(what) = &line.gives {
                read.assigned(what, words(line, &name), right, src);
            }
        }
    } else if let Some(call) = Call::at(node, src) {
        let make = call.line(&rules.make, src).filter(|line| !line.on_made);
        let set = rules
            .set
            .iter()
            .filter(|line| line.fits(call.new, &call.name));
        for line in make.into_iter().chain(set) {
            read.call(line, words(line, &call.name), &call, src);
        }
    }
    read.values()
}

/// The values a line names in a call.
pub(crate) fn values_in<'t>(
    call: &Call<'t, '_>,
    line: &Line,
    src: &str,
) -> Vec<(String, Node<'t>)> {
    let mut read = Read::default();
    read.call(line, words(line, &call.name), call, src);
    read.values()
}

/// What a line's `*` stand for in the end of a name it fits.
pub(crate) fn words(line: &Line, name: &[&str]) -> Vec<String> {
    line.words(&name[name.len().saturating_sub(line.name.len())..])
}
