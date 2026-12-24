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
    /// Every call in `set` gives the object back, so another can be written behind it.
    pub chains: bool,
    /// Where a picture, a sound or a scene gets its name.
    pub loads: Vec<Line>,
    /// Calls that use one by its name, besides those in `make` and `set`.
    pub uses: Vec<Line>,
}

impl CodeRules {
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
    /// The end of the name in the code, part by part: `add.image` fits `this.physics.add.image`.
    /// Each part is the names it may be (`image|sprite`); `*` is any.
    pub name: Vec<Vec<String>>,
    pub gives: Gives,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Gives {
    /// What stands between the brackets of a call.
    Args(Vec<Arg>),
    /// The value behind `=`.
    Assigned(String),
}

/// What stands at one place in a call.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Arg {
    pub what: What,
    /// `scaleY = scaleX`: when it is left out, the value of that name counts.
    pub or: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum What {
    /// `_`: nothing Daichi knows.
    Other,
    /// `made`: an object made before, by the `new` this names.
    Made,
    /// The value of this name.
    Value(String),
    /// `{ x, key: texture }`: what stands under each key.
    Keys(Vec<(String, Self)>),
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

    /// Every value the line names.
    #[must_use]
    pub fn names(&self) -> Vec<&str> {
        fn add<'a>(what: &'a What, out: &mut Vec<&'a str>) {
            match what {
                What::Value(name) => out.push(name),
                What::Keys(keys) => keys.iter().for_each(|(_, what)| add(what, out)),
                What::Other | What::Made => {}
            }
        }
        let mut out = Vec::new();
        match &self.gives {
            Gives::Assigned(name) => out.push(name.as_str()),
            Gives::Args(args) => args.iter().for_each(|a| add(&a.what, &mut out)),
        }
        out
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
        let on = self.eat(".");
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
            Gives::Assigned(self.word()?.to_owned())
        } else {
            self.eat("(").then_some(())?;
            Gives::Args(self.list(")", |r| {
                let what = r.what()?;
                let or = if r.eat("=") {
                    Some(r.word()?.to_owned())
                } else {
                    None
                };
                Some(Arg { what, or })
            })?)
        };
        Some(Line {
            new,
            on,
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

    fn what(&mut self) -> Option<What> {
        if self.eat("{") {
            return Some(What::Keys(self.list("}", |r| {
                let key = r.word()?;
                let what = if r.eat(":") {
                    r.what()?
                } else {
                    What::Value(key.to_owned())
                };
                Some((key.to_owned(), what))
            })?));
        }
        Some(match self.word()? {
            "_" => What::Other,
            "made" => What::Made,
            name => What::Value(name.to_owned()),
        })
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
        assert_eq!(line(".position.x = x").gives, Gives::Assigned("x".into()));
        assert_eq!(line("addChild(made)").names(), Vec::<&str>::new());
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
