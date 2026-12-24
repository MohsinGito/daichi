### In Unreal

Make the sound as a `.wav` beside `Content/` (in `Audio/`), then bring it in: the user drags it into the Content Browser, or the editor does it for you (the `daichi-engine` skill). It
becomes a Sound Wave, played with `UGameplayStatics::PlaySound2D` or `PlaySoundAtLocation`. Several clips for one event, a little pitch up and down, and music that fades are made in Unreal, in a Sound Cue
or a MetaSound; loudness for a whole kind is a Sound Class. They stand in for `audio/events.json` and `audio/buses.json`: don't write those here.
