### In Unity

A sound is a `.wav` or `.ogg` in `Assets/Audio/` (`daichi gen sfx … --out Assets/Audio/ui/coin`), and Unity takes it in when its window comes to the front. An `AudioSource`
plays it: `source.pitch = Random.Range(0.95f, 1.05f); source.PlayOneShot(coin, 0.6f);`, with `[SerializeField] AudioClip coin;` filled by the user in the Inspector.
Loudness for a whole kind is a group of an Audio Mixer, which stands in for `audio/events.json` and `audio/buses.json`: don't write those here.
