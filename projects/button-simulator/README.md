# Button Simulator

Walk onto pads to buy Multi, reset for Rebirth and higher tiers, and unlock 24 rooms. Prices, gains and boosts follow Button Simulator Nightmare: Remastered.

## Where things are
| File | Goes in Studio as | What it does |
| --- | --- | --- |
| `src/shared/Config.luau` | ReplicatedStorage > Shared > Config | Prices, gains, areas, events, achievements, reality resets, text |
| `src/shared/Economy.luau` | ReplicatedStorage > Shared > Economy | The game rules |
| `src/shared/Format.luau` | ReplicatedStorage > Shared > Format | Number and time formatting |
| `src/server/GameServer.server.luau` | ServerScriptService > GameServer | Buying, doors, saving, leaderboards, donations |
| `src/client/GameClient.client.luau` | StarterPlayerScripts > GameClient | Menus and labels |
| `tools/build.luau` | (run in the command bar) | Rebuilds Workspace > Map from Config |
| `tools/bot.js` | (run with Node: `node tools/bot.js 100`) | Simulates 100 hours of play and prints when each area opens |

## Before release
1. Publish the place (File > Publish to Roblox).
2. Turn on Game Settings > Security > Enable Studio Access to API Services, so saving works in Studio too.

## Changing things
- Speed: `BaseIncome`, `PayoutsPerSecond`, `BuysPerSecond`, `ResetPadDelay` and `GainBoost` at the top of Config. `GainBoost = 1` keeps the original
  numbers; `10` makes the late game many times quicker.
- Values marked `est` in Config could not be read from the showcase video and are estimates.
- Stats are stored as log10, because they grow past the largest number Luau can hold. `Format.parse("1.7Qd")` and
  `Format.num(value)` convert both ways.
- `CatchUp` in Config: the glowing "best old button" pads that save walking back. Set it to `false` and rebuild the map to remove them.
- Room, pad and door sizes are at the top of `tools/build.luau`.
- Pads can be moved by hand; the server reads their real position.
- After editing `Tiers`, `Areas` or board text in Config, run `tools/build.luau` again. It replaces the whole
  `Map` folder, including anything you added inside it, so keep your own builds outside `Map`.
- To test late areas, press Play, switch to the Server view and run in the command bar:
  `game.ServerStorage.DevSet:Invoke(game.Players:GetPlayers()[1], "Rebirth", "1M")` (Studio only).
