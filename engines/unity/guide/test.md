## In a Unity game

Nothing above works here: Daichi can't run a Unity game, so there is no page, no Scenario, no Action and no `daichi link`. What you have instead:

- **Unity's own tests** (package `com.unity.test-framework`). Rules, counting and saving go in plain classes without `MonoBehaviour`, and a test asks them directly. It
  stands in a folder with an `.asmdef` for tests, which names the one of the code it tests. The user makes that folder: Window › General › Test Runner.

```csharp
using NUnit.Framework;

public class WalletTests
{
    [Test]
    public void SpendingMoreThanThereIsDoesNothing()
    {
        var wallet = new Wallet(coins: 50);
        Assert.That(wallet.TrySpend(80), Is.False);
        Assert.That(wallet.Coins, Is.EqualTo(50));
    }
}
```

- **With `unity` on this PC** (the `daichi-engine` skill): `unity command test run --mode editor` runs them and says which failed; `editor.playmode start` and `capture
  game_view` show the game. Look at the picture, and read the Console after it.
- **A web build that Play shows** (the `daichi-engine` skill) is a page like any other: open it with a browser of your own, at the port `daichi run list` says, and look.
- **Without any of it** the user runs them in the Test Runner, plays, and tells you what they see. Say exactly what to do: the scene, what to press, what should happen.
