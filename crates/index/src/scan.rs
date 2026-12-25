//! Walking a project and turning each file into [`FileFacts`].

use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use daichi_project::{EnginePack, Project, content};

use crate::code::{self, Lang};
use crate::facts::{FileEntry, FileFacts, ItemFact};
use crate::markdown;
use crate::model::{Asset, AssetKind, FileClass};

/// What an asset file is, by its ending.
#[must_use]
pub fn asset_kind(rel: &str) -> Option<AssetKind> {
    let ext = rel.rsplit_once('.')?.1.to_ascii_lowercase();
    Some(match ext.as_str() {
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "svg" | "avif" => AssetKind::Image,
        "mp3" | "ogg" | "wav" | "m4a" | "aac" | "flac" | "opus" => AssetKind::Audio,
        "glb" | "gltf" | "fbx" | "obj" => AssetKind::Model,
        "ttf" | "otf" | "woff" | "woff2" => AssetKind::Font,
        "mp4" | "webm" | "mov" | "m4v" => AssetKind::Video,
        _ => return None,
    })
}

fn has_ext(path: &str, ext: &str) -> bool {
    path.rsplit_once('.')
        .is_some_and(|(_, e)| e.eq_ignore_ascii_case(ext))
}

/// Decides whether and how a project-relative path is indexed.
#[must_use]
pub fn classify(engine: &EnginePack, rel: &str) -> Option<FileClass> {
    // Intake sources are another game's files and the user's raw docs, not this game's.
    if rel.starts_with(".daichi/local/") || rel.starts_with(".daichi/reference/") {
        return None;
    }
    // Scenarios and the shortcuts they share are the one code Daichi's folder holds (doc 29);
    // their approved shots aren't the game's assets.
    if rel.starts_with(crate::code::SCENARIOS_DIR) {
        let code = Lang::from_path(rel).is_some() && !rel.to_ascii_lowercase().ends_with(".d.ts");
        return code.then_some(FileClass::Code);
    }
    if content::classify(rel).is_some() {
        return Some(FileClass::Content);
    }
    if crate::studio::classify(rel).is_some() {
        return Some(FileClass::Studio);
    }
    if has_ext(rel, "md") {
        return markdown::classify(rel).map(|_| FileClass::Doc);
    }
    if asset_kind(rel).is_some() {
        return Some(FileClass::Asset);
    }
    if (Lang::from_path(rel).is_some() || engine.is_code(rel) || engine.is_scene(rel))
        && !rel.starts_with(".daichi/")
        && !rel.to_ascii_lowercase().ends_with(".d.ts")
    {
        return Some(FileClass::Code);
    }
    None
}

/// The game's content files (doc 30), by path from the root.
#[must_use]
pub fn content_files(project: &Project) -> Vec<String> {
    walk_game(project.root(), project.engine())
        .into_iter()
        .filter(|e| e.class == FileClass::Content)
        .map(|e| e.path)
        .collect()
}

/// The id of a scene the game's page shows alone: one written as code (`<id>.scene.ts`, doc 29), or a
/// file of the engine's own.
#[must_use]
pub fn scene_id(engine: &EnginePack, rel: &str) -> Option<String> {
    code::scene_file_id(rel).or_else(|| engine.scene_id(rel))
}

/// The game's scene files as [`scene_id`] knows them: each id with its path from the root.
#[must_use]
pub fn scene_files(project: &Project) -> Vec<(String, String)> {
    let engine = project.engine();
    walk_game(project.root(), engine)
        .into_iter()
        .filter(|e| e.class == FileClass::Code)
        .filter_map(|e| Some((scene_id(engine, &e.path)?, e.path)))
        .collect()
}

/// Lists every indexable file under `root` with its size and mtime. Honors `.gitignore`, except
/// in `.daichi/`: what it keeps out of git (art requests, demo characters, rig work) is still
/// Daichi's to show.
#[must_use]
pub fn walk(root: &Path, engine: &EnginePack) -> Vec<FileEntry> {
    walk_with(root, engine, true)
}

/// [`walk`] without `.daichi/`: the game's own files, which is all the content and scene lookups
/// read (Daichi's folder holds none of the game's content or scenes).
#[must_use]
fn walk_game(root: &Path, engine: &EnginePack) -> Vec<FileEntry> {
    walk_with(root, engine, false)
}

fn walk_with(root: &Path, engine: &EnginePack, with_daichi: bool) -> Vec<FileEntry> {
    let meta_dir = root.join(".daichi");
    // The walker keeps its filter for itself.
    let (outside, inside) = (engine.clone(), engine.clone());
    let game = walker(root, true)
        .filter_entry(move |entry| entry.path() != meta_dir && keep(&outside, entry))
        .build();
    // Intake sources (another game's dump, the user's raw docs) are never indexed (see
    // `classify`); don't walk them either: one can hold hundreds of thousands of files.
    let sources = [root.join(".daichi/local"), root.join(".daichi/reference")];
    let daichi = with_daichi.then(|| {
        walker(&root.join(".daichi"), false)
            .filter_entry(move |entry| {
                keep(&inside, entry) && !sources.iter().any(|s| entry.path() == s)
            })
            .build()
    });
    let mut entries = Vec::new();
    for entry in game.chain(daichi.into_iter().flatten()).flatten() {
        if !entry.file_type().is_some_and(|t| t.is_file()) {
            continue;
        }
        let Some(rel) = daichi_project::fsutil::relative_slash(root, entry.path()) else {
            continue;
        };
        let Some(class) = classify(engine, &rel) else {
            continue;
        };
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        entries.push(FileEntry {
            path: rel,
            class,
            size: meta.len(),
            mtime: mtime_nanos(&meta),
        });
    }
    entries
}

/// What the walk would list for each of `rels`, without walking: `None` per path it would not
/// list. `None` overall when a path is a folder or an ignore file, whose change can alter what
/// the walk finds elsewhere; the caller walks then.
#[must_use]
pub fn stat_paths(
    root: &Path,
    engine: &EnginePack,
    rels: &[String],
) -> Option<Vec<(String, Option<FileEntry>)>> {
    let mut ignores = Ignores::default();
    let mut out = Vec::with_capacity(rels.len());
    for rel in rels {
        let name = rel.rsplit('/').next().unwrap_or(rel);
        if name == ".gitignore" || name == ".ignore" || rel.starts_with(".git/") {
            return None;
        }
        let path = root.join(rel);
        let meta = std::fs::symlink_metadata(&path).ok();
        if meta.as_ref().is_some_and(std::fs::Metadata::is_dir) {
            return None;
        }
        let entry = meta
            .filter(std::fs::Metadata::is_file)
            .filter(|_| walkable(root, engine, rel, &path, &mut ignores))
            .and_then(|meta| {
                Some(FileEntry {
                    path: rel.clone(),
                    class: classify(engine, rel)?,
                    size: meta.len(),
                    mtime: mtime_nanos(&meta),
                })
            });
        out.push((rel.clone(), entry));
    }
    Some(out)
}

/// Whether the walk descends to this file: no skipped folder or symlink above it, and (outside
/// `.daichi/`) no ignore rule against it or a folder above it.
fn walkable(
    root: &Path,
    engine: &EnginePack,
    rel: &str,
    path: &Path,
    ignores: &mut Ignores,
) -> bool {
    let parts: Vec<&str> = rel.split('/').collect();
    let mut dir = root.to_path_buf();
    let in_daichi = parts.first() == Some(&".daichi");
    for part in &parts[..parts.len() - 1] {
        dir.push(part);
        if engine.skips(part)
            || std::fs::symlink_metadata(&dir).is_ok_and(|m| m.file_type().is_symlink())
            || (!in_daichi && ignores.ignored(root, &dir, true))
        {
            return false;
        }
    }
    in_daichi || !ignores.ignored(root, path, false)
}

/// The `.gitignore`/`.ignore` rules of each folder, read once per batch and applied like the
/// walker does: the deepest folder's rules first, `.ignore` before `.gitignore`.
#[derive(Default)]
struct Ignores {
    by_dir: std::collections::HashMap<PathBuf, Vec<ignore::gitignore::Gitignore>>,
}

impl Ignores {
    fn rules(&mut self, root: &Path, dir: &Path) -> &[ignore::gitignore::Gitignore] {
        self.by_dir.entry(dir.to_path_buf()).or_insert_with(|| {
            let mut files = vec![dir.join(".ignore"), dir.join(".gitignore")];
            if dir == root {
                files.push(dir.join(".git/info/exclude"));
            }
            files
                .into_iter()
                .filter(|f| f.is_file())
                .filter_map(|f| {
                    let mut b = ignore::gitignore::GitignoreBuilder::new(dir);
                    b.add(&f);
                    b.build().ok()
                })
                .collect()
        })
    }

    /// Whether `path` (under `root`) is ignored by the rules of the folders above it.
    fn ignored(&mut self, root: &Path, path: &Path, is_dir: bool) -> bool {
        let mut cur = path.parent();
        while let Some(dir) = cur {
            for g in self.rules(root, dir) {
                match g.matched(path, is_dir) {
                    ignore::Match::Ignore(_) => return true,
                    ignore::Match::Whitelist(_) => return false,
                    ignore::Match::None => {}
                }
            }
            if dir == root {
                break;
            }
            cur = dir.parent();
        }
        false
    }
}

fn walker(dir: &Path, git_ignore: bool) -> ignore::WalkBuilder {
    let mut builder = ignore::WalkBuilder::new(dir);
    builder
        .hidden(false)
        .ignore(git_ignore)
        .git_ignore(git_ignore)
        .git_global(false)
        .git_exclude(git_ignore)
        .require_git(false)
        .parents(false);
    builder
}

fn keep(engine: &EnginePack, entry: &ignore::DirEntry) -> bool {
    let name = entry.file_name().to_str().unwrap_or_default();
    !(entry.file_type().is_some_and(|t| t.is_dir()) && engine.skips(name))
}

fn mtime_nanos(meta: &std::fs::Metadata) -> i64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |d| i64::try_from(d.as_nanos()).unwrap_or(i64::MAX))
}

/// Largest text file the analyzers read; bigger files (bundles, generated code) are listed only.
const MAX_TEXT_BYTES: u64 = 2 * 1024 * 1024;

/// Reads and analyzes one file.
#[must_use]
pub fn analyze(root: &Path, engine: &EnginePack, entry: &FileEntry) -> FileFacts {
    let path = root.join(&entry.path);
    if entry.class == FileClass::Asset {
        let kind = asset_kind(&entry.path).unwrap_or(AssetKind::Image);
        let (width, height) = if kind == AssetKind::Image {
            imagesize::size(&path).ok().map_or((None, None), |s| {
                (u32::try_from(s.width).ok(), u32::try_from(s.height).ok())
            })
        } else {
            (None, None)
        };
        return FileFacts {
            asset: Some(Asset {
                path: entry.path.clone(),
                kind,
                bytes: entry.size,
                width,
                height,
            }),
            ..FileFacts::default()
        };
    }
    if entry.size > MAX_TEXT_BYTES {
        return FileFacts::default();
    }
    let Ok(text) = std::fs::read_to_string(&path) else {
        return FileFacts::default();
    };
    match entry.class {
        FileClass::Content => content::classify(&entry.path)
            .map_or_else(FileFacts::default, |file| {
                crate::content::analyze(&file, &text)
            }),
        FileClass::Studio => crate::studio::classify(&entry.path)
            .map_or_else(FileFacts::default, |file| {
                crate::studio::analyze(&file, &text)
            }),
        FileClass::Code => match Lang::from_path(&entry.path) {
            Some(lang) => code::analyze_file(&engine.rules, &entry.path, lang, &text),
            None => FileFacts {
                items: engine_scene(engine, &entry.path).into_iter().collect(),
                ..FileFacts::default()
            },
        },
        FileClass::Doc => markdown::classify(&entry.path)
            .map_or_else(FileFacts::default, |kind| markdown::analyze(&kind, &text)),
        FileClass::Asset => unreachable!("handled above"),
    }
}

/// A scene in a file of the engine's own: all Daichi knows of it is that it is there.
fn engine_scene(engine: &EnginePack, rel: &str) -> Option<ItemFact> {
    let id = engine.scene_id(rel)?;
    let title = id.rsplit('.').next().map(str::to_owned);
    Some(ItemFact {
        kind: "scene",
        id,
        line: None,
        category: None,
        title,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sees_what_daichi_keeps_out_of_git() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        for (path, text) in [
            (".gitignore", "secret.png\n"),
            ("secret.png", "x"),
            ("public/a.png", "x"),
            (".daichi/.gitignore", "art/\n"),
            (".daichi/art/gem/results/1.png", "x"),
        ] {
            std::fs::create_dir_all(root.join(path).parent().unwrap()).unwrap();
            std::fs::write(root.join(path), text).unwrap();
        }
        let mut paths: Vec<_> = walk(root, &EnginePack::default())
            .into_iter()
            .map(|e| e.path)
            .collect();
        paths.sort();
        assert_eq!(paths, [".daichi/art/gem/results/1.png", "public/a.png"]);
    }

    #[test]
    fn reads_the_code_of_the_engine_and_not_what_it_fills_itself() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        for path in [
            "hero.gd",
            "Library/cache.png",
            "node_modules/a.ts",
            "main.ts",
        ] {
            std::fs::create_dir_all(root.join(path).parent().unwrap()).unwrap();
            std::fs::write(root.join(path), "x").unwrap();
        }
        let seen = |engine: &EnginePack| {
            let mut paths: Vec<_> = walk(root, engine).into_iter().map(|e| e.path).collect();
            paths.sort();
            paths
        };
        assert_eq!(
            seen(&EnginePack::default()),
            ["Library/cache.png", "main.ts"]
        );
        let engine = EnginePack {
            code: vec!["gd".into()],
            skip: vec!["Library".into()],
            ..EnginePack::default()
        };
        assert_eq!(seen(&engine), ["hero.gd", "main.ts"]);
        let rels = ["hero.gd".to_owned(), "Library/cache.png".to_owned()];
        let known = stat_paths(root, &engine, &rels).unwrap();
        assert!(known[0].1.is_some() && known[1].1.is_none());
    }

    #[test]
    fn lists_the_scenes_the_engine_keeps_in_its_own_files() {
        let engine = EnginePack {
            scenes: vec!["level".into()],
            ..EnginePack::default()
        };
        let id = |rel| scene_id(&engine, rel);
        assert_eq!(id("levels/first.level").unwrap(), "levels.first");
        assert_eq!(id("main.level").unwrap(), "main");
        assert_eq!(
            id("src/Shop.scene.ts"),
            code::scene_file_id("src/Shop.scene.ts")
        );
        assert_eq!(id("hero.gd"), None);
        assert_eq!(id(".daichi/scenarios/room.level"), None);
        let scene = engine_scene(&engine, "levels/first.level").unwrap();
        assert_eq!(
            (scene.kind, scene.title.as_deref()),
            ("scene", Some("first"))
        );
        assert_eq!(scene_id(&EnginePack::default(), "main.level"), None);
    }
}
