## In Unity

Stay with what the project has: uGUI (a `Canvas` in a prefab) or UI Toolkit (`.uxml` and `.uss`, which are text you can write). There are no Scenarios here to show
a screen's states: give the screen's script one method that fills it (`Show(data)`), so each state can be tried from anywhere.

- uGUI: the `Canvas Scaler` is on Scale With Screen Size, with the design's size as its reference. Texts are TextMeshPro. A box that stretches is a sprite with a
  border and an `Image` of type Sliced. Anchors hold a thing to its side of the screen.
- Keep to `Screen.safeArea`: a phone's notch covers what is outside it.
- UI Toolkit: colours and sizes are variables in one `.uss` (`--gold: #ffc94d;`), and every screen uses them.
