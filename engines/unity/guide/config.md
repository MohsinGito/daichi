### In a Unity game

Daichi's Configs can't show a Unity game's numbers yet, so don't make tuning files. The rule stays: few, and in words people understand. They go where
Unity shows them:

```csharp
[Header("Jump")]
[Tooltip("How high the hero jumps, in metres.")]
[SerializeField, Range(1f, 6f)] float jumpHeight = 2.5f;
```

Numbers that several things share, or that make a set to switch between ("Easy", "Arcade"), are a ScriptableObject:

```csharp
[CreateAssetMenu(menuName = "Game/Hero numbers")]
public class HeroNumbers : ScriptableObject
{
    [Range(1f, 12f)] public float runSpeed = 6f;
}
```

The user makes one with Assets › Create › Game, and changes it while the game plays: a ScriptableObject keeps that, a field on an object in the scene goes
back when the game stops. The value in the code only counts for a new object: one that stands in a scene or prefab keeps its own.

**The rest of this page is about tuning files, for games Daichi runs. Skip it here.**
