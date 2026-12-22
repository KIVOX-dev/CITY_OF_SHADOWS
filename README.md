# City of Shadows

**Live. Fight. Rule.** An open-world crime drama that runs in your browser, built with Three.js and Vite.

Fourteen years ago, Alex Carter's father put on a dark coat, told him to count to a hundred, and never came home. Now Alex is back in Vesper City, where his younger brother is in trouble and a stopped pocket watch still reads 11:47.

## Run it

You need [Node.js](https://nodejs.org) 20.19+ or 22.12+.

```bash
npm install
npm run dev       # open the address Vite prints, usually http://localhost:5173
npm run build     # production build in dist/
npm run preview   # serve that build
```

Click the game to capture the mouse. Press **Esc** to pause.

## What's in the game

- **Story:** a playable prologue and Act I (Missions 1–5), with dialogue and choices. The later acts are not built yet.
- **City:** Central Vesper, Eastside, Neon Coast, West Hills, Iron Port and a beach, with landmarks from Paris, London, New York, Sydney and Tokyo.
- **Buildings:** doors open as you walk up; go into ground floors, buy from shops and buy houses.
- **Driving:** traffic with visible drivers, working traffic lights, carjacking and a car radio.
- **Police:** a five-star wanted level with police cars and officers.
- **Combat:** fists, baseball bat, pistol, SMG and shotgun.
- **Jobs:** after Act I, the Dispatcher at Vesper Plaza hands out more work.
- **Atmosphere:** day and night, rain, and music and sound effects generated live in the browser.
- **Saving:** automatic, stored in your browser.

## Controls

| Key | Action |
|---|---|
| W A S D | Move or drive |
| Mouse | Look; left button punches or shoots, right button aims |
| Shift | Sprint or car boost |
| Space | Jump or handbrake |
| Ctrl | Crouch |
| F | Get in a car, pull the driver out, or get out |
| E | Talk, shop or buy; horn while driving |
| Tab (hold) | Weapon wheel (also 1–5 or the mouse wheel) |
| M or P | City map; click to set a waypoint |
| Z | Radar zoom |
| V | Change camera |
| C | Look behind while driving |
| Q or R | Change radio station |
| H | Horn |
| T | Fast travel (after the prologue, when not wanted) |
| N | Mute |
| F3 | FPS counter |
| ~ or F1 | Cheat codes |

## Cheat codes

Type a code while playing, or press ~ or F1 (or use the pause menu) to pick from the list.

Press **~** or **F1**, type a code and press Enter.

| Code | Effect |
|---|---|
| `HEALTH` | Full health and armour |
| `MONEY` | $100,000 |
| `GUNS` | All weapons and ammo |
| `CAR` | A car appears next to you |
| `NOCOPS` | Police ignore you (on/off) |
| `WANTED` | Five stars |
| `CLEAR` | Remove your stars |
| `GOD` | You can't be hurt (on/off) |
| `FAST` | Super speed (on/off) |
| `JUMP` | Super jump (on/off) |
| `DAY`, `NIGHT` | Set the time |
| `RAIN`, `SUN` | Set the weather |

## Project layout

| Path | Contents |
|---|---|
| `src/main.js` | Start-up, main loop, input, saving |
| `src/story.js` | Prologue and Act I script |
| `src/gen.js`, `src/world.js`, `src/buildings.js` | City layout, ground and collision, buildings |
| `src/city.js`, `src/signals.js`, `src/police.js` | Traffic, pedestrians, jobs, traffic lights, police |
| `src/player.js`, `src/entities.js`, `src/people.js` | Player, characters and their models |
| `src/scenery.js`, `src/fx.js`, `src/audio.js` | 3D scenery, sky and weather, sound |
| `src/ui.js`, `src/map.js`, `src/cheats.js` | HUD and menus, radar and map, cheat codes |
| `public/models/` | 3D models and animations |

## Credits

- Roads, cars and street furniture: [KayKit City Builder Bits](https://kaylousberg.com) by Kay Lousberg (CC0).
- Food and furniture: [KayKit Restaurant Bits](https://github.com/KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0) by Kay Lousberg (CC0).
- Character animations: KayKit Character Animations by Kay Lousberg (CC0).
- Character bodies and clothing: [NoLimitNexus/game-models](https://github.com/NoLimitNexus/game-models). The repository description says CC0, but these parts have no licence file of their own, so confirm the terms before publishing or selling the game.
- Landmarks: [OpenCityMaker](https://github.com/derek-wangpch/OpenCityMaker) by Derek Wang (MIT, see `src/landmarks/LICENSE`).
