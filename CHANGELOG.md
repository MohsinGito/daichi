# What's new

What changed in each version of Daichi, newest first. Downloads are on the
[Releases page](https://github.com/MohsinGito/daichi/releases).

## 0.6.0

- Daichi now works with more engines. Beside Phaser and Three.js, open a game made with PixiJS, Babylon.js,
  PlayCanvas or Godot 4 and you can play it, pause it, go step by step or in slow motion, jump to Scenarios,
  drag Configs, take pictures and clips, and click a thing to see its values and move it by hand.
- Open a folder and Daichi sees what the game is made with. When it can't tell, it asks.
- Your engine isn't there? Press Teach it: your agent connects it in about 15 to 25 minutes, and your other
  games can use it too. Settings › Project shows what works with your game's engine, with Change and Go back.
- Godot games play right inside Daichi, with no export. What you move or type there goes into Godot's own files.
  You need Godot 4.3 or newer on your computer.
- Unity games open too: your agent works on the code, and the pictures, characters, design and releases are here.
  Daichi can't run them yet, but a finished web build of one plays.
- Every engine Daichi runs has its own demo game to open and try.
- Your game is all yours: its screens, characters and numbers are files in its own folders, and it needs
  nothing from Daichi to build or run.
- **Games made with an older Daichi need their files moved** before everything shows in Play again. Your agent
  can do it with [this list](docs/plans/engines/moving-a-game.md).
- Clearer to look at: the list of things in your game shows names first, a waiting screen has a Play button, a
  Scenario says what "Not checked yet" means, and Settings fits beside the agent panel.
- Open a task an agent has started on and press **Open agent** to go straight to its terminal.
- A release's big board no longer freezes while agents work: the running mascot is now very light.

## 0.5.0

- Mosim is now Daichi, with a new name, a new logo and a little mascot who greets you, naps when no agent is
  around and runs while one works.
- **If you have Mosim installed, download Daichi fresh**: Mosim can't update itself to it. Once Daichi is
  open you can delete Mosim.
- Games made in Mosim need their files renamed before Daichi opens them: the game's `.mosim` folder becomes
  `.daichi`, and "mosim" becomes "daichi" inside its files. Your coding agent can do it for you.
- A calmer look: neutral greys, soft orange for your main buttons and soft green for everything the agent
  does. Dark and light.
- The character screen is now Build and Animate. Build is how the character stands, with all its layers and
  joints; Animate is where it moves.
- Much more to animate with: move, add, rename and delete joints, edit curves, bend a picture, key layers,
  add hit boxes, points and masks, and wear several outfits at once.
- Design shows every doc as a card, your main design and rules first. Each doc opens as a page or on the
  board.
- Study has Play: an agent plays a game you're studying on a real phone and films it into clips.

## 0.4.5

- A new Testing tab: say what to test (or pick a starter like "Full game check") and agents play your game,
  even overnight. You see a map of what they tested, the problems they found and a plan to fix them, then
  press Start fixing.
- Design opens on your game's page: the whole game in the order a player lives it, what is built and what is
  only planned, and short checks to play with "Looks right" or "Something's off".
- Docs now open as a page you type on like a Google Doc, with their pictures in place.
- Each game in Study is now one page: what it does well and badly, its areas, characters, and See all for
  everything it has, with search and filters.
- Characters now have two tabs, Pose and Moves. Joints, turn and shift are tools right on the picture, and
  one Save keeps both.
- You can drag almost anything on screen into the agent chat.
- On Linux, the dock now shows the Daichi icon.

## 0.4.4

- A task's Plan now opens as a page you scroll: what you'll get, each screen in the order you play it next
  to how the game looks today, and the agent's questions with answers to tap. The board is one click away.
- On each picture you can press "This is it" or "Not like this", say what to change, or point at one part
  of a mockup and comment on just that.
- Mockups on that page can be tapped, so you can try an idea before it's built.

## 0.4.3

- A new Assets tab shows every picture, video, 3D model, sound and font the game uses in one grid, with a big
  preview and where each one is used. It replaces the old Art and Audio panels.
- Agents can now make 3D models for the game (free, with Sculta or Blender) and check a picture of each one.
- Effects get their own VFX group in Play's Scenarios, where each one plays alone so you can look at it and
  tune it.
- In Animate, the Default pose switch sets how a character stands before any move.
- Daichi no longer stops agents from pushing, publishing or deploying: you and your agents decide.

## 0.4.2

- More fixes for agents on Windows: they now start when your user folder has a space in its name, and
  terminals open in your game's folder instead of the Windows folder.

## 0.4.1

- Agents now start on Windows. Before, the agent panel stayed blank and the agent never began.

## 0.4.0

- Antigravity, Google's coding agent, now works in Daichi like Claude Code, Codex and the others.
- Settings has a new Tabs page: turn the tabs on the left on or off, or add a new tab by saying what
  it should show, and an agent builds it.
- When a new version is out, an Update button shows at the top right instead of a system popup.
- A new readme and website that show what Daichi does in the first few seconds.

## 0.3.0

- Key a character's parts by hand in Animate: click the art and drag, then slide, copy and ease keys on
  the timeline.
- Agents now set up a character's Scene (its parts as layers) before rigging it, so you can always see
  and fix the art first.
- Reference rigs and demos open in place with a Back button instead of filling your tabs.
- A demo game, Prairie Panic, is on GitHub: open it in Daichi to try scenarios, live tuning, game feel,
  rigged characters, a release board and Feel recipes.

## 0.2.1

- The Mac app now opens normally. Before, macOS could say it can't check the app and refuse
  to open it.

## 0.2.0

- Nothing new inside the app this time.
- This version checks that Daichi updates itself: if you have 0.1.0, it should offer you 0.2.0.

## 0.1.0

The first release.

- Build a web game with AI agents: one writes the code, one makes the art. Works with Claude Code,
  Codex, OMP, Pi and OpenCode.
- Jump straight to any moment of your game and play from there.
- Tune speeds, shakes, sounds and screens by hand, without asking the agent.
- Downloads for Windows, macOS (Apple Silicon) and Linux.
- The app finds new versions by itself.
