//! Who may open the live link of a game: its page has the project's own key in its address, where
//! the game's code and its engine's pack can read it, so that key opens the link and nothing else.

use std::sync::Arc;

use daichi_core::Config;
use daichi_core::daemon::Daemon;
use daichi_core::rpc::Request;
use daichi_core::server::{ServerOptions, router};
use futures_util::SinkExt as _;
use serde_json::{Value, json};
use tokio_tungstenite::connect_async;
use tokio_tungstenite::tungstenite::Message;

async fn call(daemon: &Arc<Daemon>, method: &str, params: Value) -> Value {
    let request: Request =
        serde_json::from_value(json!({ "method": method, "params": params })).unwrap();
    daemon.dispatch(request).await.unwrap()
}

#[tokio::test(flavor = "multi_thread")]
async fn a_games_page_has_a_key_for_its_link_alone() {
    let dir = tempfile::tempdir().unwrap();
    let data = dir.path().join("data");
    let config = Config::from_lookup(|k| match k {
        "DAICHI_DATA_DIR" => Some(data.display().to_string()),
        "DAICHI_TOKEN" => Some("main-key".into()),
        _ => None,
    })
    .unwrap();
    let daemon = Daemon::new(config);
    let app = router(Arc::clone(&daemon), &ServerOptions::default());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });

    let mut games = Vec::new();
    for name in ["one", "two"] {
        let root = dir.path().join(name);
        std::fs::create_dir_all(&root).unwrap();
        let path = root.display().to_string();
        let summary = call(
            &daemon,
            "project.init",
            json!({ "path": path, "name": name }),
        )
        .await;
        let text = |key: &str| summary[key].as_str().unwrap().to_owned();
        games.push((text("id"), text("link_token")));
    }
    let (project, key) = &games[0];
    let link = |key: &str| {
        connect_async(format!(
            "ws://{addr}/link?project={project}&session=game&token={key}"
        ))
    };
    for other in ["main-key", games[1].1.as_str(), ""] {
        assert!(link(other).await.is_err(), "{other:?} opened the link");
    }
    let (mut page, _) = link(key).await.unwrap();
    let hello = json!({ "type": "hello", "engine": "paper", "version": "1", "mode": "game" });
    page.send(Message::text(hello.to_string())).await.unwrap();

    // Nothing else opens with it.
    let ws = format!("ws://{addr}/ws?token={key}");
    assert!(connect_async(ws).await.is_err());

    let mut engine = Value::Null;
    for _ in 0..100 {
        let state = call(&daemon, "link.state", json!({ "project": project })).await;
        engine = state["sessions"][0]["engine"].clone();
        if engine != Value::Null {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(20)).await;
    }
    assert_eq!(engine, "paper");
}
