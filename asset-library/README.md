# Asset library

Free assets kept for both games. Nothing here is loaded by a game yet.

| Folder | What | Count | License | Source |
|---|---|---|---|---|
| `audio/kenney/ui` | Clicks, switches, rollovers | 50 | CC0 | Kenney UI Audio |
| `audio/kenney/rpg` | Doors, footsteps, coins, metal, cloth | 50 | CC0 | Kenney RPG Audio |
| `audio/kenney/digital` | Lasers, power ups, zaps, phasers | 60 | CC0 | Kenney Digital Audio |
| `audio/kenney/casino` | Cards, chips, dice | 50 | CC0 | Kenney Casino Audio |
| `audio/kenney/jingles` | Short win and lose jingles in 5 styles (HIT, NES, PIZZA, SAX, STEEL) | 85 | CC0 | Kenney Music Jingles |
| `animations/quaternius-ual` | Humanoid glTF rig with 46 clips: idle, walk, jog, sprint, jump, roll, punch, sword, spell, hit, death, sit, swim | 46 | CC0 | Quaternius Universal Animation Library (Standard) |

The Kenney files came from the CC0 mirror github.com/ismetcabbar9-oss/kenney-audio-assets.
The Quaternius files came from the CC0 mirror github.com/J-Ponzo/gltf-universal-animation-library.
The Quaternius rig uses Rigify bone names (`DEF-*`), so its clips need retargeting before they play on KayKit characters.

## Libraries in each game's `vendor/`

Both `henesys-3d/index.html` and `spaceship-game/index.html` map these names in their import map.

| Import | File | Version | License |
|---|---|---|---|
| `gsap` | `gsap.module.min.js` (all plugins) | 3.15.1 | GSAP standard no-charge license |
| `zzfx` | `zzfx.module.js` | 1.4.0 | MIT |
| `three.quarks` | `three.quarks.module.min.js` (with quarks.core) | 0.18.0 | MIT |
| `postprocessing` | `postprocessing.module.min.js` (bloom and more) | 6.39.6 | Zlib |

Each file is the npm release bundled to one ES module with esbuild 0.25.0, `three` left external.

## Voices

`henesys-3d/tools/make-voice.py` runs Kokoro-82M (Apache-2.0) on CPU, with 54 voices. Weights come from the npm packages `kokoro-q8-shards@1.0.0` and `kokoro-js@1.2.1`.
