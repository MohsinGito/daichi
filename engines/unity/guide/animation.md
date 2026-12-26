A figure can be animated in Unity itself (an `Animator`, 2D Animation with bones). One made in Daichi (the rest of this skill) goes into a Unity game as
pictures: every move, drawn ahead.

```sh
daichi anim export hero --moves idle,run,hurt --scale 0.5 --to Assets/Art/Characters     # hero.png and hero.sheet.json
```

"Use in game" does the same, into `Assets/characters/` the first time. Both files are made again by themselves when the user changes a move, so don't edit
them, and don't cut the sheet up in Unity's Sprite Editor: the places on it change each time.

Unity has to take the page in at its full size, or every picture is cut in the wrong place: in the Inspector of `hero.png` set Texture Type **Sprite (2D and UI)** and Max
Size **4096**, or whatever isn't smaller than the page. The user does that once; it stays when the picture is made again.

This script plays it, on an object with a `SpriteRenderer`, with the feet at the object's own place. It needs Unity's package
`com.unity.nuget.newtonsoft-json` (Window › Package Manager, add by name). It was compiled and run on a real sheet with stand-ins for Unity's classes, **not in Unity**.

```csharp
using System;
using Newtonsoft.Json.Linq;
using UnityEngine;

/// <summary>Plays the moves of a character made in Daichi, from its pictures.</summary>
[RequireComponent(typeof(SpriteRenderer))]
public class SheetPlayer : MonoBehaviour
{
    [SerializeField] TextAsset sheet;      // hero.sheet.json
    [SerializeField] Texture2D[] pages;    // hero.png, then hero-2.png… when there are more
    [SerializeField] float pixelsPerUnit = 100f;
    [SerializeField] string move = "idle";

    /// <summary>A beat of the move: its kind and value (a foot on the ground, a hit).</summary>
    public event Action<string, string> Beat;

    SpriteRenderer shown;
    Sprite[] sprites;
    JToken moves, playing;
    int[] frames;
    float time;
    int step;

    void Awake()
    {
        shown = GetComponent<SpriteRenderer>();
        var file = JObject.Parse(sheet.text);
        moves = file["moves"];
        sprites = Array.ConvertAll(file["frames"].ToObject<int[][]>(), Cut);
        Play(move);
    }

    // [page, x, y, width, height, left, top]: from the top there, from the bottom in Unity. The pivot is the feet.
    Sprite Cut(int[] f)
    {
        var rect = new Rect(f[1], pages[f[0]].height - f[2] - f[4], f[3], f[4]);
        var feet = new Vector2(-f[5] / (float)f[3], (f[4] + f[6]) / (float)f[4]);
        return Sprite.Create(pages[f[0]], rect, feet, pixelsPerUnit, 0, SpriteMeshType.FullRect);
    }

    public void Play(string name)
    {
        playing = moves[name];
        frames = playing["frames"].ToObject<int[]>();
        time = 0f;
        Show(0);
    }

    void Update()
    {
        time += Time.deltaTime;
        while (step < (int)(time * (float)playing["fps"]) && ((bool)playing["loop"] || step < frames.Length - 1))
            Show(step + 1);
    }

    void Show(int next)
    {
        step = next;
        var frame = step % frames.Length;
        shown.sprite = sprites[frames[frame]];
        foreach (var beat in playing["beats"])
            if ((int)beat["frame"] == frame)
                Beat?.Invoke((string)beat["kind"], (string)beat["value"]);
    }
}
```

The user drags the script onto the object, and `hero.sheet.json` and `hero.png` into its boxes. `Play("run")` changes the move; moves don't blend into each other. An outfit has
pictures of its own: `outfits.<outfit>.<move>` in the file is a list like `frames`, as long as the move's.

Only the moves and outfits the game uses, and no larger than it is seen: all of them together are big. A sheet takes its width × height × 4 bytes of the phone's memory.
