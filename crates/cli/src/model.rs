//! `daichi model`: 3D models made from a source file in `.daichi/models/<id>/` (Sculta or
//! Blender), saved as the `.glb` the game loads, with a picture to look at.

use anyhow::Result;
use clap::Subcommand;
use daichi_engine::models;
use serde_json::json;

use crate::agent::{ProjectArgs, open_project, print_json};

#[derive(Debug, Subcommand)]
pub enum ModelCommand {
    /// Make `<id>` from `.daichi/models/<id>/model.sculta` (Sculta) or `model.py` (Blender) into
    /// `<models folder>/<id>.glb`, with its picture in `.daichi/models/<id>/preview.png`.
    Make {
        /// The model, with folders that say what it is (`props/crate`).
        id: String,
        /// The game folder to save into (default `project.json` `assets.models`).
        #[arg(long)]
        to: Option<String>,
        /// The picture's view: quad (four views), iso, front, back, left, right, top.
        #[arg(long, default_value = "quad")]
        view: String,
    },
    /// Run any Sculta command at the version Daichi uses: `spec`, `spec --topic deform`, `lint`…
    Sculta {
        #[arg(trailing_var_arg = true, allow_hyphen_values = true)]
        args: Vec<String>,
    },
}

pub fn cmd_model(args: &ProjectArgs, command: ModelCommand) -> Result<bool> {
    match command {
        ModelCommand::Make { id, to, view } => {
            let project = open_project(args)?;
            let made = models::make(&project, &id, to.as_deref(), &view)?;
            if args.json {
                print_json(&json!({
                    "maker": made.maker,
                    "glb": made.glb,
                    "preview": made.preview,
                    "said": made.said,
                }))?;
                return Ok(true);
            }
            if !made.said.is_empty() {
                println!("{}", made.said);
            }
            println!("wrote {} ({})", made.glb, made.maker);
            match made.preview {
                Some(p) => println!("picture {p}"),
                None => println!("no picture: model.py renders it to DAICHI_MODEL_PREVIEW"),
            }
            Ok(true)
        }
        ModelCommand::Sculta { args } => Ok(models::sculta(&args)?),
    }
}
