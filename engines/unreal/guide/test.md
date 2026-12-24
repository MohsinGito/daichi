## In an Unreal game

Nothing above works here: Daichi can't run an Unreal game, so there is no page, no Scenario, no Action and no `daichi link`. What you have instead:

- **Unreal's own tests.** Rules, counting and saving go in plain C++ that needs no level, and a test asks them directly. It stands in the game's module, in `Private/Tests/`:

```cpp
#include "Misc/AutomationTest.h"
#include "Wallet.h"

#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FWalletTest, "Game.Wallet.CantSpendMoreThanThereIs",
	EAutomationTestFlags::EditorContext | EAutomationTestFlags::ProductFilter)

bool FWalletTest::RunTest(const FString& Parameters)
{
	FWallet Wallet(50);
	TestFalse(TEXT("80 can't be spent"), Wallet.TrySpend(80));
	TestEqual(TEXT("The coins are still there"), Wallet.Coins, 50);
	return true;
}
#endif
```

- **With the engine on this PC** (the `daichi-engine` skill), compiled and with the editor closed, this runs them and writes what they said into a folder:
  `UnrealEditor-Cmd <Name>.uproject -ExecCmds="Automation RunTest Game.Wallet;Quit" -unattended -nullrhi -ReportExportPath=<folder>`.
- **Without it** the user runs them (Tools › Test Automation), plays, and tells you what they see. Say exactly what to do: the level, what to press, what should happen.
