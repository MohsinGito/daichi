//! Where the program is that an engine's games are made with (`program` in `engine.json`).

use std::path::{Path, PathBuf};
use std::process::Command;

use daichi_project::{EnginePack, fsutil};

use crate::settings::Settings;

/// What tells the engine's own programs where it is.
pub const ENV: &str = "DAICHI_ENGINE_PROGRAM";

/// Where the user says it is (`toolPaths` in their settings, by the engine's id), else on the
/// `PATH`, else where it usually is.
#[must_use]
pub fn find(engine: &EnginePack, settings: &Settings) -> Option<PathBuf> {
    let program = engine.program.as_ref()?;
    if let Some(said) = settings.tool_paths.get(&engine.id) {
        return in_app(&at_home(said));
    }
    program.find.iter().find_map(|place| {
        if place.contains(['/', '\\']) {
            newest(&at_home(place)).and_then(|path| in_app(&path))
        } else {
            which::which(place).ok()
        }
    })
}

/// Tells a program of the engine's where it is.
pub fn env(c: &mut Command, engine: &EnginePack, settings: &Settings) {
    if let Some(path) = find(engine, settings) {
        c.env(ENV, path);
    }
}

fn at_home(path: &str) -> PathBuf {
    match (path.strip_prefix("~/"), dirs::home_dir()) {
        (Some(rest), Some(home)) => home.join(rest),
        _ => PathBuf::from(path),
    }
}

/// The last by name of what is at a place with `*` in it: the newest, as versions are written.
fn newest(place: &Path) -> Option<PathBuf> {
    let mut found = vec![PathBuf::new()];
    for part in place {
        let name = part.to_string_lossy();
        found = found
            .into_iter()
            .flat_map(|at| {
                if !name.contains('*') {
                    return vec![at.join(part)];
                }
                let inside = std::fs::read_dir(at).into_iter().flatten().flatten();
                inside
                    .filter(|e| fsutil::is_like(&e.file_name().to_string_lossy(), &name))
                    .map(|e| e.path())
                    .collect()
            })
            .collect();
    }
    found.into_iter().filter(|path| path.exists()).max()
}

/// The file to run: on a Mac an app is a folder with it inside.
fn in_app(path: &Path) -> Option<PathBuf> {
    if path.is_file() {
        return Some(path.to_owned());
    }
    newest(&path.join("Contents/MacOS/*")).filter(|p| p.is_file())
}

#[cfg(test)]
mod tests {
    use super::*;
    use daichi_project::EngineProgram;

    #[test]
    fn a_program_is_where_the_user_says_or_where_it_usually_is() {
        let dir = tempfile::tempdir().unwrap();
        let file = |name: &str| {
            let path = dir.path().join(name);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(&path, "").unwrap();
            path
        };
        let place = |name: &str| dir.path().join(name).to_string_lossy().into_owned();
        let mut engine = EnginePack {
            id: "own".to_owned(),
            ..EnginePack::default()
        };
        let mut settings = Settings::default();
        assert_eq!(find(&engine, &settings), None);

        engine.program = Some(EngineProgram {
            find: vec![
                "no-such-program-anywhere".to_owned(),
                place("apps/Own_v*/own*.bin"),
            ],
            page: String::new(),
        });
        assert_eq!(find(&engine, &settings), None);
        file("apps/Own_v1.1/own_v1.1.bin");
        let newer = file("apps/Own_v1.2/own_v1.2.bin");
        file("apps/Other_v3/own_v3.bin");
        assert_eq!(find(&engine, &settings), Some(newer));

        let app = file("Own.app/Contents/MacOS/Own");
        settings
            .tool_paths
            .insert("own".to_owned(), place("Own.app"));
        assert_eq!(find(&engine, &settings), Some(app));
        // What the user says counts, also when it is wrong: another one would only confuse.
        settings.tool_paths.insert("own".to_owned(), place("gone"));
        assert_eq!(find(&engine, &settings), None);
    }
}
