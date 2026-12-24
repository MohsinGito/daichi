## In Unreal

There are no tuning files, no Scenarios and no Moments here: an effect's numbers are properties in Details (the `daichi-config` skill). Each effect is a Blueprint or a Niagara system that plays
by itself when it appears and goes when it is done, so the user drags it into an empty level and presses Play to see it alone.

- Particles are Niagara. What a person will want to turn (how many, how large, the colour) is a User Parameter.
- A shake is a class from `UCameraShakeBase`, started on the player's camera with a scale. A held moment: `UGameplayStatics::SetGlobalTimeDilation`, and set it back to 1. A timer
  of the world is slowed with it.
