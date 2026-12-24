## In Unity

There are no tuning files, no Scenarios and no Moments here: an effect's numbers are fields in the Inspector (the `daichi-config` skill). Each effect is a prefab
that plays by itself when it appears and goes when it is done, so the user drags it into an empty scene and presses Play to see it alone.

- Particles: a `ParticleSystem` with Play On Awake, and Stop Action set to Destroy.
- A held moment: `Time.timeScale = 0.05f`, and wait with `WaitForSecondsRealtime`, since `WaitForSeconds` is slowed too. Put it back to 1.
- A shake moves a parent of the camera, or its offset, not the place that other code sets every frame.
