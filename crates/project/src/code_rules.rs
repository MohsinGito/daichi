//! How the code of an engine's games is written (`code.json` in its folder): which calls make an
//! object, set a value, load or use a picture, a sound or a scene. Each is a line of that code with
//! a name where the value stands: `add.image(x, y, texture)`. `engines/README.md` explains it to
//! people who write one; [`Line`] is what one says.

use serde::Deserialize;

/// `code.json`. Empty for an engine whose objects aren't made by JavaScript calls.
#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct CodeRules {
    /// Calls that make an object. The first line that fits a call counts.
    pub make: Vec<Line>,
    /// Calls on an object, and what is assigned on it: `.setScale(scaleX, scaleY = scaleX)`, `.x = x`.
    pub set: Vec<Line>,
    /// Which calls give the object back, so the code goes on with it behind them.
    pub chains: Chains,
    /// Which calls give back the object they are handed first: `const box = world.addChild(new Box())`.
    pub passes: Vec<String>,
    /// Where a picture, a sound or a scene gets its name.
    pub loads: Vec<Line>,
    /// Calls that use one by its name, besides those in `make` and `set`.
    pub uses: Vec<Line>,
}

/// `"chains": true`: every call in `set` gives the object back, and Daichi may write another behind
/// it. A list: only the calls of these names, and Daichi writes none.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(untagged)]
pub enum Chains {
    Every(bool),
    These(Vec<String>),
}

impl Default for Chains {
    fn default() -> Self {
        Self::Every(false)
    }
}

impl CodeRules {
    /// Whether the call of this name (`["position", "set"]`) gives the object back.
    #[must_use]
    pub fn gives_back(&self, name: &[String]) -> bool {
        match &self.chains {
            Chains::Every(every) => *every,
            Chains::These(names) => matches!(name, [name] if names.contains(name)),
        }
    }

    /// Whether Daichi may write a call of `set` behind the one that makes an object.
    #[must_use]
    pub fn adds_calls(&self) -> bool {
        self.chains == Chains::Every(true)
    }

    /// Whether `loads` says where things of this kind (`texture`, `sound`, `scene`) come from.
    #[must_use]
    pub fn loads_any(&self, kind: &str) -> bool {
        self.loads.iter().any(|line| line.names().contains(&kind))
    }
}

/// One line of `code.json`.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(try_from = "String")]
pub struct Line {
    /// `new Sprite(…)`.
    pub new: bool,
    /// `.setX(…)`: on an object.
    pub on: bool,
    /// `made.setX(…)`: on an object made before, and this line is about that one.
    pub on_made: bool,
    /// The end of the name in the code, part by part: `add.image` fits `this.physics.add.image`.
    /// Each part is the names it may be (`image|sprite`); `*` is any.
    pub name: Vec<Vec<String>>,
    pub gives: Gives,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Gives {
    /// What stands between the brackets of a call.
    Args(Vec<Arg>),
    /// What stands behind `=`.
    Assigned(What),
}

/// What stands at one place in a call.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Arg {
    pub what: What,
    /// `scaleY = scaleX`: when it is left out, the value of that name counts. `y = 0`: a number is
    /// what the engine starts with, for Daichi to write there when only the others are changed.
    pub or: Option<String>,
}

impl Arg {
    /// The number the engine starts with there.
    #[must_use]
    pub fn starts_as(&self) -> Option<&str> {
        self.or.as_deref().filter(|or| or.parse::<f64>().is_ok())
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum What {
    /// `_`: nothing Daichi knows.
    Other,
    /// `made`: an object made before. As an argument, the line is about it. Under a key or behind
    /// `=` it belongs to the thing, and what the code sets on it is the thing's: `material.color`.
    Made,
    /// `"light"`: the line only fits where this word stands.
    Word(String),
    /// `*`: any word, which a `*` in the names behind it stands for.
    Any,
    /// The value of this name: `x`, `light.range`, `*.*`. With `.r`, `.g` or `.b` at its end it is
    /// that part of a colour, from 0 to 1.
    Value(String),
    /// `scaleX|scaleY`: one value that counts for each of these.
    Each(Vec<String>),
    /// `{ x, key: texture }`: what stands under each key, `*` being all of them.
    Keys(Vec<(String, Self)>),
    /// `[x, y, z]`.
    List(Vec<Arg>),
    /// `new Vector3(x, y, z)`, `Color3.FromHexString(color)`.
    Call(Box<Line>),
}

impl What {
    /// Every value named in it.
    #[must_use]
    pub fn names(&self) -> Vec<&str> {
        match self {
            Self::Value(name) => vec![name],
            Self::Each(names) => names.iter().map(String::as_str).collect(),
            Self::Keys(keys) => keys.iter().flat_map(|(_, what)| what.names()).collect(),
            Self::List(items) => items.iter().flat_map(|arg| arg.what.names()).collect(),
            Self::Call(line) => line.names(),
            Self::Other | Self::Made | Self::Word(_) | Self::Any => Vec::new(),
        }
    }
}

/// What the `*` of a value's name stand for in `name`: `range` for `light.*` in `light.range`.
#[must_use]
pub fn starred(pattern: &str, name: &str) -> Option<Vec<String>> {
    let (pattern, name): (Vec<_>, Vec<_>) =
        (pattern.split('.').collect(), name.split('.').collect());
    let fits = pattern.len() == name.len()
        && pattern
            .iter()
            .zip(&name)
            .all(|(may, is)| *may == "*" || may == is);
    fits.then(|| {
        let stars = pattern.iter().zip(&name).filter(|(may, _)| **may == "*");
        stars.map(|(_, is)| (*is).to_owned()).collect()
    })
}

/// `light.color` for `*.*` and the words `light` and `color`. A `*` without a word stays.
#[must_use]
pub fn filled(name: &str, words: &[String]) -> String {
    let mut words = words.iter();
    let part = |part| match part {
        "*" => words.next().map_or("*", String::as_str),
        part => part,
    };
    name.split('.').map(part).collect::<Vec<_>>().join(".")
}

impl Line {
    /// Whether a name in code (`["this", "add", "image"]`) ends the way this line says.
    #[must_use]
    pub fn fits(&self, new: bool, name: &[&str]) -> bool {
        self.new == new
            && name
                .len()
                .checked_sub(self.name.len())
                .is_some_and(|before| (before > 0 || !self.on) && self.is(&name[before..]))
    }

    /// Whether this is the line's whole name, seen from the object it is on (`["setX"]`).
    #[must_use]
    pub fn is(&self, name: &[&str]) -> bool {
        self.name.len() == name.len()
            && (self.name.iter().zip(name)).all(|(may, is)| may.iter().any(|m| m == "*" || m == is))
    }

    /// The name as code writes it.
    #[must_use]
    pub fn written(&self) -> String {
        let parts: Vec<&str> = self.name.iter().map(|may| may[0].as_str()).collect();
        parts.join(".")
    }

    /// Every value the line names.
    #[must_use]
    pub fn names(&self) -> Vec<&str> {
        match &self.gives {
            Gives::Assigned(what) => what.names(),
            Gives::Args(args) => args.iter().flat_map(|arg| arg.what.names()).collect(),
        }
    }

    /// What its `*` stand for in a name it fits, seen from the object on (`["light", "range"]`).
    #[must_use]
    pub fn words(&self, name: &[&str]) -> Vec<String> {
        (self.name.iter().zip(name))
            .filter(|(may, _)| may.iter().any(|m| m == "*"))
            .map(|(_, is)| (*is).to_owned())
            .collect()
    }
}

impl TryFrom<String> for Line {
    type Error = String;

    fn try_from(text: String) -> Result<Self, Self::Error> {
        let mut reader = Reader(&text);
        reader
            .line()
            .filter(|_| reader.0.is_empty())
            .ok_or_else(|| match reader.0 {
                "" => format!("`{text}` ends too early"),
                rest => format!("`{text}` can't be read from `{rest}` on"),
            })
    }
}

/// Reads a line from the front; what is left stays in it.
struct Reader<'a>(&'a str);

impl<'a> Reader<'a> {
    fn eat(&mut self, sign: &str) -> bool {
        let rest = self.0.trim_start().strip_prefix(sign);
        self.0 = rest.unwrap_or(self.0).trim_start();
        rest.is_some()
    }

    fn word(&mut self) -> Option<&'a str> {
        let end = self
            .0
            .find(|c: char| !(c.is_alphanumeric() || c == '_' || c == '$'))
            .unwrap_or(self.0.len());
        let (word, rest) = self.0.split_at(end);
        self.0 = rest.trim_start();
        (!word.is_empty()).then_some(word)
    }

    fn line(&mut self) -> Option<Line> {
        let new = self.0.starts_with("new ") && self.eat("new ");
        let on_made = self.eat("made.");
        let on = self.eat(".") || on_made;
        let mut name = Vec::new();
        loop {
            let mut may = Vec::new();
            loop {
                may.push(if self.eat("*") { "*" } else { self.word()? }.to_owned());
                if !self.eat("|") {
                    break;
                }
            }
            name.push(may);
            if !self.eat(".") {
                break;
            }
        }
        let gives = if self.eat("=") {
            Gives::Assigned(self.what()?)
        } else {
            self.eat("(").then_some(())?;
            Gives::Args(self.list(")", Self::arg)?)
        };
        Some(Line {
            new,
            on,
            on_made,
            name,
            gives,
        })
    }

    /// `a, b, c` up to `end`.
    fn list<T>(&mut self, end: &str, one: impl Fn(&mut Self) -> Option<T>) -> Option<Vec<T>> {
        let mut out = Vec::new();
        if self.eat(end) {
            return Some(out);
        }
        loop {
            out.push(one(self)?);
            if self.eat(end) {
                return Some(out);
            }
            self.eat(",").then_some(())?;
        }
    }

    fn arg(&mut self) -> Option<Arg> {
        let what = self.what()?;
        let or = if self.eat("=") {
            Some(self.value()?)
        } else {
            None
        };
        Some(Arg { what, or })
    }

    fn what(&mut self) -> Option<What> {
        if self.eat("{") {
            return Some(What::Keys(self.list("}", |r| {
                let key = if r.eat("*") { "*" } else { r.word()? };
                let what = if r.eat(":") {
                    r.what()?
                } else {
                    What::Value(key.to_owned())
                };
                Some((key.to_owned(), what))
            })?));
        }
        if self.eat("[") {
            return Some(What::List(self.list("]", Self::arg)?));
        }
        if self.eat("\"") {
            let (word, rest) = self.0.split_once('"')?;
            self.0 = rest.trim_start();
            return Some(What::Word(word.to_owned()));
        }
        let in_name = |c: char| c.is_alphanumeric() || "_$.*|".contains(c);
        if self.0.starts_with("new ") || self.0.trim_start_matches(in_name).starts_with('(') {
            return Some(What::Call(Box::new(self.line()?)));
        }
        let name = self.value()?;
        if self.eat("|") {
            let mut names = vec![name, self.value()?];
            while self.eat("|") {
                names.push(self.value()?);
            }
            return Some(What::Each(names));
        }
        Some(match name.as_str() {
            "_" => What::Other,
            "made" => What::Made,
            "*" => What::Any,
            _ => What::Value(name),
        })
    }

    /// `light.color.r`, `*.*`.
    fn value(&mut self) -> Option<String> {
        let mut name = Vec::new();
        loop {
            name.push(if self.eat("*") { "*" } else { self.word()? });
            if !self.eat(".") {
                return Some(name.join("."));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(text: &str) -> Line {
        Line::try_from(text.to_owned()).unwrap()
    }

    #[test]
    fn reads_the_lines_of_any_engine() {
        let image = line("add.image|sprite(x, y, texture, frame)");
        assert!(image.fits(false, &["this", "physics", "add", "sprite"]));
        assert!(!image.fits(false, &["this", "add", "text"]) && !image.fits(false, &["image"]));
        assert_eq!(image.names(), ["x", "y", "texture", "frame"]);

        let any = line("new GameObjects.*(_, x, y)");
        assert!(any.fits(true, &["Phaser", "GameObjects", "Star"]));
        assert!(!any.fits(false, &["Phaser", "GameObjects", "Star"]));

        let text = line("new Text({ text, style: { fontSize, fill: color } })");
        assert_eq!(text.names(), ["text", "fontSize", "color"]);

        let place = line(".position.set(x, y = x)");
        assert!(place.is(&["position", "set"]) && !place.fits(false, &["position", "set"]));
        assert!(place.fits(false, &["mesh", "position", "set"]));
        let Gives::Args(args) = &place.gives else {
            panic!("a call");
        };
        assert_eq!(args[1].or.as_deref(), Some("x"));
        let Gives::Args(args) = line(".setLocalScale(scaleX = 1, scaleY = 1)").gives else {
            panic!("a call");
        };
        assert_eq!(args[1].or.as_deref(), Some("1"));
        let x = What::Value("x".into());
        assert_eq!(line(".position.x = x").gives, Gives::Assigned(x));
        assert_eq!(line("addChild(made)").names(), Vec::<&str>::new());
    }

    #[test]
    fn reads_what_is_made_in_the_line_itself() {
        let place = line(".position = new Vector3(x, y, z)");
        assert_eq!(place.names(), ["x", "y", "z"]);
        let Gives::Assigned(What::Call(vector)) = &place.gives else {
            panic!("a call");
        };
        assert!(vector.new && vector.is(&["Vector3"]));
        assert_eq!(
            line("set(_, Color3.FromHexString(color), [x, y])").names(),
            ["color", "x", "y"]
        );
        assert!(line("made.addChild(_)").on_made && !line(".addChild(_)").on_made);

        let part = line(".addComponent(*, { *: new Color(*.*.r, *.*.g, *.*.b) })");
        assert_eq!(part.names(), ["*.*.r", "*.*.g", "*.*.b"]);
        let words = ["light".to_owned(), "color".to_owned()];
        assert_eq!(filled("*.*.r", &words), "light.color.r");
        assert_eq!(filled("*.*", &words[..1]), "light.*");
        assert_eq!(
            starred("light.*", "light.range"),
            Some(vec!["range".to_owned()])
        );
        assert_eq!(starred("light.*", "camera.fov"), None);
        assert_eq!(line(".*.* = *.*").words(&["light", "color"]), words);
        let Gives::Args(args) = line(r#".addComponent("element", { text })"#).gives else {
            panic!("a call");
        };
        assert_eq!(args[0].what, What::Word("element".into()));
        assert_eq!(line(".scale = scaleX|scaleY").names(), ["scaleX", "scaleY"]);
    }

    #[test]
    fn says_where_a_line_goes_wrong() {
        let wrong = |text: &str| Line::try_from(text.to_owned()).unwrap_err();
        assert_eq!(wrong("add.image(x, y"), "`add.image(x, y` ends too early");
        assert_eq!(
            wrong("add.image(x; y)"),
            "`add.image(x; y)` can't be read from `; y)` on"
        );
        assert!(!wrong("add.image").is_empty() && !wrong("").is_empty());
        assert!(serde_json::from_str::<CodeRules>(r#"{ "makes": [] }"#).is_err());
    }
}
