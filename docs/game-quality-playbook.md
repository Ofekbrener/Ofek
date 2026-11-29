# Game quality playbook: sound, animation, UI

Every resource here costs nothing. It is matched to how Void Runner and Henesys 3D are built: plain Three.js, Web Audio, ES modules, no build step.

## What the games already do

- Henesys `src/engine.js` has hit stop (0.05 s, 0.09 s on crits) and slow motion.
- Henesys `src/fx.js` has camera shake, sparks and a combo counter.
- Henesys `src/audio.js` shifts pitch by up to 6% on each play.
- Assets are KayKit (CC0) models, Kenney (MIT) sounds and sounds synthesized by `tools/make-sfx.py`.

The basics exist. The gaps are below.

## Gaps and the fix for each

| Gap | Fix | Free source |
|---|---|---|
| Hits are one sound | Layer 3 parts per hit: a transient click, a body thump, a tail. Pick each from 3 to 5 variants. | Sonniss GDC bundles, Kenney audio, ZzFX |
| Mix is flat, loud moments clip | Route everything through a `DynamicsCompressorNode`. Duck music by 6 dB for 300 ms on big hits and level up. | Web Audio API (built in) |
| Music never reacts | Vertical layering: 3 stems of equal length (pads, drums, lead). Fade drums in when monsters aggro, lead in during a boss. | Berklee and Unity articles below |
| Animations snap between clips | `AnimationAction.crossFadeTo(next, 0.15)` on every clip change. Add anticipation (a 80 ms wind up) before attacks. | three.js `AnimationMixer` docs |
| Few animation clips | Quaternius Universal Animation Library (45 clips free, CC0). Retarget onto KayKit rigs. | Quaternius, OpenGameArt |
| Effects are simple sprites | three.quarks particle system (MIT): trails, sub-emitters, one batched renderer, visual editor at quarks.art. | three.quarks |
| No glow on magic and pickups | pmndrs `postprocessing` (Zlib) BloomEffect with a luminance threshold so only emissive parts glow. | pmndrs/postprocessing |
| UI pops in with no motion | GSAP (free for commercial use since April 2025, all plugins). Ease menus in over 200 to 300 ms, punch scale numbers on gain. | GSAP |
| UI layout guesses | Copy layouts from shipped games of the same genre. | Game UI Database (55,000+ screenshots, 1,700+ videos) |

## Watch first (about 1 hour total)

1. "Juice It or Lose It", Martin Jonasson and Petri Purho, GDC Europe 2012, about 15 min. A plain block breaker gets particles, shake, sound and tweens one layer at a time.
2. "The Art of Screenshake", Jan Willem Nijman (Vlambeer), about 40 min. 30 small tweaks to a dull shooter, each shown before and after.
3. Kenney's list of must see videos for indie developers.

## Sound

- ZzFX (MIT, under 1 KB): sound effects from a parameter array, with a designer web app and the ZzFXM music player. Good for UI blips and pickups.
- jsfxr and jfxr: browser sfxr tools for retro effects, export to WAV.
- Sonniss GDC bundles: free yearly packs of real recorded WAVs (2026: 7.47 GB). Royalty free with no attribution in past years. The license is Sonniss's own, so read the page for each year.
- Kenney audio packs: reported CC0. Confirm on kenney.nl.
- Freesound.org: filter by the CC0 license.
- Rules to apply: randomize pitch per play (done), raise pitch with impact strength, never loop one unchanged track for a whole area, keep 3+ variants of any sound heard more than once a second.

## Animation

- Quaternius Universal Animation Library 1 and 2: CC0, OpenGameArt and quaternius.com. Clips are in place, so the game moves the root.
- three.js `AnimationMixer`: `crossFadeTo`, `setEffectiveWeight` for blending walk and run by speed, additive clips for hit flinches on top of any pose.
- Squash and stretch: scale the mesh to (1.2, 0.8, 1.2) on landing and ease back over 120 ms.
- Easing curves: easings.net lists each curve with its formula. Henesys `src/ease.js` holds 2 lines today.

## UI

- Game UI Database (gameuidatabase.com): filter by genre, HUD element and style. Free.
- Interface In Game (interfaceingame.com): UI samples sorted by genre and element.
- GSAP for DOM HUD motion. Load from cdnjs with an exact version, no bundler needed.
- Rules: every number that changes animates (count up, scale punch to 1.3 then back). Every button has a pressed state and a sound. Damage numbers fly up and fade over 600 ms.

## Order to try them

1. Sound mix: compressor, music ducking, layered hit sounds. Smallest code change, biggest audible gain.
2. Animation crossfades and squash on land and hit.
3. GSAP tweens on HUD numbers, menus and level up.
4. Bloom and three.quarks for skills and pickups.
5. Adaptive music stems.

## Sources

- [Game feel guide, gamejuice](https://gamejuice.pages.dev/articles/juice-it-or-lose-it-lessons)
- [Kenney: must see videos](https://kenney.nl/learn/must-see-videos-for-indie-developers)
- [Vlambeer advice, Game Developer](https://gamedeveloper.com/design/vlambeer-co-founder-shares-advice-on-building-better-action-games)
- [Godot game feel checklist](https://forum.godotengine.org/t/game-feel-checklist-for-godot-4-hit-stop-trauma-shake-coyote-time-and-more/145340)
- [ZzFX on npm](https://npmjs.com/package/zzfx)
- [jsfxr](https://www.Github.com/chr15m/jsfxr)
- [jfxr](https://github.com/ttencate/jfxr)
- [Sonniss GDC 2026 bundle](https://bedroomproducersblog.com/2026/03/16/sonniss-gdc-2026-bundle/)
- [Kenney CC0 sound guide](https://gtstu.com/?p=5011)
- [The power of pitch shifting](https://gamedeveloper.com/audio/the-power-of-pitch-shifting)
- [Berklee: video game music](https://online.berklee.edu/takenote/?p=14985)
- [Universal Animation Library 2](https://opengameart.org/content/universal-animation-library-2)
- [Quaternius animations, 80.lv](https://80.lv/articles/get-your-hands-on-over-120-ready-to-use-game-animations)
- [three.quarks](https://npmjs.com/package/three.quarks)
- [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing)
- [GSAP becomes free](https://webflow.com/blog/gsap-becomes-free)
- [Game UI Database 2.0](https://www.creativebloq.com/3d/video-game-design/game-ui-database-20-is-the-ultimate-free-reference-tool-for-game-designers)
