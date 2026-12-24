//! Topics: a broadcast channel per topic. A state gets its number before it is read, so a subscriber
//! can drop one that is older than what it has, also when the older one was ready later.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use serde_json::Value;
use tokio::sync::broadcast;

/// One published state of a topic.
#[derive(Debug)]
pub struct Event {
    pub seq: u64,
    pub data: Value,
}

struct Topic {
    tx: broadcast::Sender<Arc<Event>>,
    seq: u64,
}

#[derive(Default)]
pub struct Hub {
    topics: Mutex<HashMap<String, Topic>>,
}

const CAPACITY: usize = 32;

impl Hub {
    fn with_topic<T>(&self, topic: &str, f: impl FnOnce(&mut Topic) -> T) -> T {
        let mut topics = self.topics.lock().expect("hub lock poisoned");
        let entry = topics.entry(topic.to_owned()).or_insert_with(|| Topic {
            tx: broadcast::channel(CAPACITY).0,
            seq: 0,
        });
        f(entry)
    }

    /// Subscribes and returns the current sequence number: the snapshot the caller is about to
    /// compute is at least this fresh, so events at or below it can be skipped.
    pub fn subscribe(&self, topic: &str) -> (broadcast::Receiver<Arc<Event>>, u64) {
        self.with_topic(topic, |t| (t.tx.subscribe(), t.seq))
    }

    /// Whether anyone listens to `topic`.
    pub fn is_watched(&self, topic: &str) -> bool {
        let topics = self.topics.lock().expect("hub lock poisoned");
        topics.get(topic).is_some_and(|t| t.tx.receiver_count() > 0)
    }

    /// The number for a state of `topic` that is read from here on.
    pub fn next(&self, topic: &str) -> u64 {
        self.with_topic(topic, |t| {
            t.seq += 1;
            t.seq
        })
    }

    /// Publishes a state of `topic`, with the number asked for before it was read.
    pub fn publish(&self, topic: &str, seq: u64, data: Value) {
        self.with_topic(topic, |t| {
            let _ = t.tx.send(Arc::new(Event { seq, data }));
        });
    }

    /// Topics with listeners whose name starts with `prefix`.
    pub fn watched_with_prefix(&self, prefix: &str) -> Vec<String> {
        let topics = self.topics.lock().expect("hub lock poisoned");
        topics
            .iter()
            .filter(|(name, t)| name.starts_with(prefix) && t.tx.receiver_count() > 0)
            .map(|(name, _)| name.clone())
            .collect()
    }
}
