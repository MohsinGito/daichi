//! The web builder: a game that becomes a folder with a page. Runs the build command of its target,
//! else its engine's (`engine.json` `build`), else the `build` script beside its page, with the
//! package manager its lockfile names; installs dependencies first when `node_modules` is missing.

use std::path::{Path, PathBuf};

use daichi_engine::{program, settings::Settings};
use daichi_project::{Project, fsutil};
use serde_json::Value;

use super::{Builder, Step};
use crate::doctor::{FixAction, ReadyRow, ReadyStatus};
use crate::target::{PlatformId, Profile, Target};
use crate::{Error, Result, toolchain};

pub struct WebBuilder;

/// The package manager a lockfile names.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PackageManager {
    Bun,
    Pnpm,
    Yarn,
    Npm,
}

impl PackageManager {
    /// By the nearest lockfile, from the folder of the game's `package.json` up to its root.
    #[must_use]
    pub fn detect(project: &Project) -> Self {
        project
            .package_dir()
            .ancestors()
            .take_while(|dir| dir.starts_with(project.root()))
            .find_map(|dir| {
                let has = |file: &str| dir.join(file).is_file();
                if has("bun.lock") || has("bun.lockb") {
                    Some(Self::Bun)
                } else if has("pnpm-lock.yaml") {
                    Some(Self::Pnpm)
                } else if has("yarn.lock") {
                    Some(Self::Yarn)
                } else {
                    has("package-lock.json").then_some(Self::Npm)
                }
            })
            .unwrap_or(Self::Npm)
    }

    #[must_use]
    pub fn bin(self) -> &'static str {
        match self {
            Self::Bun => "bun",
            Self::Pnpm => "pnpm",
            Self::Yarn => "yarn",
            Self::Npm => "npm",
        }
    }

    /// Where to get it when it's missing.
    fn url(self) -> &'static str {
        match self {
            Self::Bun => "https://bun.sh",
            Self::Pnpm => "https://pnpm.io/installation",
            Self::Yarn => "https://yarnpkg.com/getting-started/install",
            Self::Npm => "https://nodejs.org",
        }
    }
}

/// What builds the game, and who said so.
struct Build {
    cmd: String,
    /// From the project's root, or from the folder of its `package.json`.
    folder: PathBuf,
    /// For the Ready row: empty when the target itself says it.
    from: String,
}

fn build(project: &Project, target: &Target, profile: Profile) -> Option<Build> {
    let engine = project.engine();
    let set = |cmd: &str, from: &str| Build {
        cmd: cmd.to_owned(),
        folder: project.root().to_owned(),
        from: from.to_owned(),
    };
    if let Some(cmd) = target.setting_str(profile, "buildCmd") {
        return Some(set(cmd, ""));
    }
    if let Some(own) = &engine.build {
        return Some(set(&own.cmd, &engine.label));
    }
    let folder = project.package_dir();
    let package: Value = fsutil::read_json(&folder.join("package.json")).ok()?;
    package["scripts"]["build"].is_string().then(|| Build {
        cmd: format!("{} run build", PackageManager::detect(project).bin()),
        folder,
        from: "package.json".to_owned(),
    })
}

/// Whether the game has packages that aren't installed, here or above (a workspace).
fn needs_install(project: &Project) -> bool {
    let folder = project.package_dir();
    folder.join("package.json").is_file()
        && !folder
            .ancestors()
            .take_while(|dir| dir.starts_with(project.root()))
            .any(|dir| dir.join("node_modules").is_dir())
}

/// `outDir` from a Vite config, when it sets a literal one.
fn vite_out_dir(root: &Path) -> Option<String> {
    let re = regex::Regex::new(r#"outDir\s*:\s*["'`]([^"'`]+)["'`]"#).expect("valid regex");
    [
        "vite.config.ts",
        "vite.config.js",
        "vite.config.mjs",
        "vite.config.mts",
    ]
    .iter()
    .filter_map(|f| std::fs::read_to_string(root.join(f)).ok())
    .find_map(|text| re.captures(&text).map(|c| c[1].to_owned()))
}

/// Whether Node and the package manager are installed.
fn toolchain_row(pm: PackageManager) -> ReadyRow {
    let mut tools = vec![pm.bin()];
    if pm != PackageManager::Bun {
        tools.insert(0, "node");
    }
    let found: Vec<_> = tools.iter().map(|t| toolchain::detect(t)).collect();
    match found.iter().find(|t| !t.found) {
        None => ReadyRow::new(
            "toolchain",
            "Toolchain",
            ReadyStatus::Ok,
            found
                .iter()
                .map(|t| {
                    format!(
                        "{} {} · {}",
                        t.id,
                        t.version.as_deref().unwrap_or("?"),
                        t.path.as_deref().unwrap_or("")
                    )
                })
                .collect::<Vec<_>>()
                .join("  "),
        ),
        Some(missing) => {
            let url = if missing.id == "node" {
                "https://nodejs.org"
            } else {
                pm.url()
            };
            ReadyRow::new(
                "toolchain",
                "Toolchain",
                ReadyStatus::Error,
                format!("{} isn't installed (or isn't on PATH)", missing.id),
            )
            .fix(&format!("Get {}", missing.id), FixAction::Open, url)
        }
    }
}

fn settings() -> Settings {
    Settings::load(&toolchain::home().join("settings.json"))
}

/// Whether the engine's own program is here, for an engine that has one.
fn program_row(project: &Project) -> Option<ReadyRow> {
    let engine = project.engine();
    let page = &engine.program.as_ref()?.page;
    Some(match program::find(engine, &settings()) {
        Some(path) => ReadyRow::new(
            "engine",
            &engine.label,
            ReadyStatus::Ok,
            path.display().to_string(),
        ),
        None => ReadyRow::new(
            "engine",
            &engine.label,
            ReadyStatus::Error,
            format!("{} isn't on this PC", engine.label),
        )
        .fix(&format!("Get {}", engine.label), FixAction::Open, page),
    })
}

impl Builder for WebBuilder {
    fn id(&self) -> &'static str {
        "web"
    }

    fn label(&self) -> &'static str {
        "Web"
    }

    /// The web build runs everywhere: platforms wrap it (Capacitor, Electron, Tauri).
    fn platforms(&self) -> &'static [PlatformId] {
        &PlatformId::ALL
    }

    fn detect(&self, project: &Project) -> bool {
        project.engine().build.is_some() || project.package_dir().join("package.json").is_file()
    }

    fn doctor(&self, project: &Project, target: &Target) -> Vec<ReadyRow> {
        let mut rows = Vec::new();
        if project.package_dir().join("package.json").is_file() {
            rows.push(toolchain_row(PackageManager::detect(project)));
        }

        rows.extend(program_row(project));

        rows.push(match build(project, target, Profile::Release) {
            Some(Build { cmd, from, .. }) => ReadyRow::new(
                "build-command",
                "Build command",
                ReadyStatus::Ok,
                if from.is_empty() {
                    cmd
                } else {
                    format!("{cmd} ({from})")
                },
            ),
            None => ReadyRow::new(
                "build-command",
                "Build command",
                ReadyStatus::Error,
                "No build script in package.json and no build command set",
            )
            .fix("Set command", FixAction::Settings, "settings.buildCmd"),
        });

        if needs_install(project) {
            rows.push(ReadyRow::new(
                "dependencies",
                "Dependencies",
                ReadyStatus::Ok,
                format!(
                    "Not installed yet: the first build runs `{} install`",
                    PackageManager::detect(project).bin()
                ),
            ));
        }
        rows
    }

    fn steps(&self, project: &Project, target: &Target, profile: Profile) -> Result<Vec<Step>> {
        let Build { cmd, folder, .. } = build(project, target, profile).ok_or_else(|| {
            Error::Invalid(
                "no build script in package.json; set a build command in Settings".into(),
            )
        })?;
        // The engine's own build is one of Daichi's files in the game, and the game may never have been open.
        if project.engine().build.is_some() {
            daichi_engine::kit_copy::ensure(project).map_err(|e| Error::Invalid(e.to_string()))?;
        }
        let mut steps = Vec::new();
        if needs_install(project) {
            steps.push(Step::shell(
                "Install dependencies",
                format!("{} install", PackageManager::detect(project).bin()),
                project.package_dir(),
            ));
        }
        // Sheets out of date with their PNGs are packed first, so the build draws the art as it is.
        if !daichi_engine::sheets::stale(project).is_empty() {
            let root = project.root().to_owned();
            steps.push(Step::func(
                "Pack sprite sheets",
                "daichi art pack",
                move |line| {
                    let project = Project::open(&root)?;
                    let (_, sheets) = daichi_engine::sheets::pack(&project, None, false)
                        .map_err(|e| Error::Invalid(e.to_string()))?;
                    for s in sheets.iter().filter(|s| s.packed) {
                        line(&format!("{}: {} frames", s.name, s.frames));
                    }
                    Ok(())
                },
            ));
        }
        let node_env = if profile.optimized() {
            "production"
        } else {
            "development"
        };
        let mut build = Step::shell("Build", cmd, folder).env("NODE_ENV", node_env);
        if let Some(path) = program::find(project.engine(), &settings()) {
            build = build.env(program::ENV, path.display().to_string());
        }
        // A playtest build: the game's `content-loader/retention` records its players and sends what
        // they did there.
        if let Some(url) = target.setting_str(profile, "collect") {
            build = build.env("VITE_PLAYTEST_URL", url);
        }
        steps.push(build);
        Ok(steps)
    }

    fn output(&self, project: &Project, target: &Target, profile: Profile) -> PathBuf {
        let own = project.engine().build.as_ref().map(|b| b.out.as_str());
        if let Some(dir) = target.setting_str(profile, "outDir").or(own) {
            return project.root().join(dir);
        }
        let page = project.page_dir();
        let dir = vite_out_dir(&page).unwrap_or_else(|| "dist".to_owned());
        page.join(dir)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A project with these files, and a web target.
    fn game(files: &[(&str, &str)]) -> (tempfile::TempDir, Project, Target) {
        let dir = tempfile::tempdir().unwrap();
        for (path, text) in files {
            let path = dir.path().join(path);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }
        let project = Project::open(dir.path()).unwrap();
        let target = serde_json::from_value(
            serde_json::json!({ "id": "web", "platform": "web", "builder": "web", "identity": { "name": "A", "version": "1.0.0" } }),
        )
        .unwrap();
        (dir, project, target)
    }

    const PACKAGE: &str = r#"{ "scripts": { "build": "vite build" } }"#;

    fn commands(project: &Project, target: &Target) -> Vec<(String, String)> {
        WebBuilder
            .steps(project, target, Profile::Release)
            .unwrap()
            .into_iter()
            .map(|s| (s.cmd, project.relative(&s.cwd).unwrap()))
            .collect()
    }

    #[test]
    fn builds_the_page_where_it_is() {
        let (dir, project, target) = game(&[
            (
                ".daichi/project.json",
                r#"{ "name": "A", "run": { "client": { "vite": "client" } } }"#,
            ),
            ("pnpm-lock.yaml", ""),
            ("client/package.json", PACKAGE),
            ("client/vite.config.ts", "build: { outDir: 'out' }"),
        ]);
        assert!(WebBuilder.detect(&project));
        let at = |cmd: &str| (cmd.to_owned(), "client".to_owned());
        assert_eq!(
            commands(&project, &target),
            [at("pnpm install"), at("pnpm run build")]
        );
        let out = WebBuilder.output(&project, &target, Profile::Release);
        assert_eq!(out, project.root().join("client/out"));
        // Installed at the top of a workspace.
        std::fs::create_dir_all(dir.path().join("node_modules")).unwrap();
        assert_eq!(commands(&project, &target), [at("pnpm run build")]);
    }

    #[test]
    fn a_target_says_its_own_command_and_folder() {
        let (_dir, project, mut target) = game(&[(
            ".daichi/project.json",
            r#"{ "name": "A", "engine": "odd" }"#,
        )]);
        assert!(!WebBuilder.detect(&project), "nothing says how to build it");
        assert!(
            WebBuilder
                .steps(&project, &target, Profile::Release)
                .is_err()
        );
        target.settings.insert("buildCmd".into(), "make web".into());
        target.settings.insert("outDir".into(), "export".into());
        assert_eq!(
            commands(&project, &target),
            [("make web".to_owned(), String::new())]
        );
        let out = WebBuilder.output(&project, &target, Profile::Release);
        assert_eq!(out, project.root().join("export"));
    }

    #[test]
    fn an_engines_own_build_finds_its_files_in_a_game_never_opened() {
        let (_dir, project, target) = game(&[
            (
                ".daichi/project.json",
                r#"{ "name": "A", "engine": "odd" }"#,
            ),
            (
                ".daichi/engine/engine.json",
                r#"{ "id": "odd", "label": "Odd", "build": { "cmd": "odd out", "out": "out" } }"#,
            ),
        ]);
        assert_eq!(
            commands(&project, &target),
            [("odd out".to_owned(), String::new())]
        );
        assert!(project.local_dir().join("kit").is_dir());
    }
}
