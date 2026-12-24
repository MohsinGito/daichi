### In an Unreal game

Daichi's Configs can't show an Unreal game's numbers yet, so don't make tuning files. The rule stays: few, and in words people understand. They go where Unreal
shows them:

```cpp
/** How high the hero jumps. */
UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Jump", meta = (ClampMin = "100", ClampMax = "900", Units = "cm"))
float JumpHeight = 250.f;
```

The comment above it is what the user reads when the mouse rests on it. Numbers that several things share, or that make a set to switch between ("Easy", "Arcade"), are a Data
Asset: a class from `UPrimaryDataAsset` with such properties, of which the user makes one or more in the Content Browser (Miscellaneous › Data Asset). A long list of rows (enemies,
prices) is a Data Table, which can come from a `.csv` you write.

**The rest of this page is about tuning files, for games Daichi runs. Skip it here.**
