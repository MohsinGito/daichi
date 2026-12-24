//! What Daichi copies into games, as it is in the repo: `kit/src/`, `runtime/src/` and `engines/`
//! (`build.rs` puts them in the program).

include!(concat!(env!("OUT_DIR"), "/sources.rs"));

/// A file by its path in the repo (`runtime/src/content/layout.ts`): that path, and its text.
#[must_use]
pub fn source(path: &str) -> Option<(&'static str, &'static str)> {
    SOURCES.iter().find(|(p, _)| *p == path).copied()
}

/// The files of a folder (`engines/phaser/`), by their path in it.
pub fn sources_in(folder: &str) -> impl Iterator<Item = (&'static str, &'static str)> {
    SOURCES
        .iter()
        .filter_map(move |(path, text)| Some((path.strip_prefix(folder)?, *text)))
}
