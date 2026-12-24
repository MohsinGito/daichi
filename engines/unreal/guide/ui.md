## In Unreal

A screen is a Widget Blueprint (UMG) on top of a C++ class from `UUserWidget`: the user lays it out, and C++ finds its parts by name and fills them. There are no Scenarios here to
show a screen's states: give the class one function that fills it (`Show(Data)`), so each state can be tried from anywhere.

```cpp
UPROPERTY(meta = (BindWidget)) TObjectPtr<UTextBlock> Score;   // the text in the Blueprint has this name
```

- Everything a phone's notch could cover stands in a `Safe Zone`. Anchors hold a thing to its side of the screen; sizes follow the DPI curve in Project Settings › User Interface.
- A box that stretches is an image drawn as **Box**, with its margins. Colours and text styles that every screen uses are in one place, a Data Asset for example.
