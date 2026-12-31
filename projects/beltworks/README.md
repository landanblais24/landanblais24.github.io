# Beltworks (working title)

Double-click `Play Beltworks.bat` to play. Press H in the game for the controls (E: shop, Tab: inventory, right click: upgrade, Shift + right click: open, X: pick up, G: select mode to copy, paste, move or delete things). Your factory keeps earning while the game is closed, at the pace it had when you left.

- `game/scripts/data.gd`: every item, recipe, price and upgrade. Change balance here.
- `game/scripts/sim.gd`: factory logic (belts, machines, money). Must stay deterministic for multiplayer.
- `art/`: the 3D models. `machines.py` and `items.py` describe them, `kit.py` is the toolbox, `beltworks_models.blend` opens in Blender to look at them.
  Rebuild from this folder with `blender -b --factory-startup -P art/build.py -- game/models/models.glb art/beltworks_models.blend`, then run Godot once with `--path game --headless --import`.
- `game/scripts/models.gd`: puts the Blender parts together and paints them for each Mk level and item.
- `game/scripts/world_view.gd`: drawing. `player.gd`: walking and flying. `ui.gd`: menus. `game.gd`: clock, saving, multiplayer. `select.gd`: the select tool. `watch.gd`: finds what the factory is short of.
- Saves are in `%APPDATA%\Godot\app_userdata\Beltworks`.

Tests (from the `game` folder, using the Godot console exe):

    godot --headless --path . -s tests/test_sim.gd
    godot --headless --path . -s tests/run.gd -- play
    godot --headless --path . -s tests/run.gd -- select
    godot --headless --path . -s tests/run.gd -- net host      (and "net join" in a second window)

To give the game to a friend, run `Make friend version.bat`. It packs the current game into `Beltworks for friends.zip`.
It ships the normal Godot program next to the packed game; a Steam release should use the official export templates instead.
