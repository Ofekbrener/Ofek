# Ember Arena

A short wave brawler for phones. A knight holds a ring of stone at dusk against risen skeletons. Built from scratch to put the [game quality playbook](../docs/game-quality-playbook.md) into practice.

## Play

Serve the folder and open it: `cd ember-arena && python3 -m http.server 8140`, then `http://localhost:8140`.

- Left thumb: move (a stick appears where you touch).
- Slash: a three-hit combo. Tap again during a swing to chain the next one. The third hit is a heavy overhead chop.
- Dash: a quick dodge, invulnerable while it lasts.
- Spin: a whirlwind, charged by landing hits and collecting souls.
- Keyboard: WASD or arrows, J or Space slash, K or Shift dash, L spin.

Red sectors on the ground fill up before a skeleton strikes. Dash out of them. Every fifth wave brings a champion. After each wave, pick one of three powers.

## What it demonstrates

| Area | Technique | Where |
|---|---|---|
| Animation | Walk and run blended by speed, phase-locked | `src/anim.js` |
| Animation | Wind-up then fast strike (first 30% of a clip over 0.1 s) | `src/anim.js`, `src/hero.js` |
| Animation | Squash and stretch on a damped spring, lean into speed and turns | `src/anim.js` |
| Weapon | Ribbon trail on the real blade plus a sweeping slash arc per swing | `src/fx.js` |
| Impact | Hit stop scaled by power and foes hit, trauma camera shake, flash, sparks, damage numbers | `src/main.js`, `src/fx.js` |
| Readability | Telegraphed enemy attacks, at most two attackers at once | `src/foes.js` |
| Sound | ZzFX recipes layered with Kenney recordings, random pitch, compressor, ducking | `src/audio.js` |
| Music | Generated live in four layers that fade in with the fight | `src/audio.js` |
| Voice | Announcer lines from Kokoro-82M | `tools/make-voice.py` |
| UI | GSAP: draining health with a ghost bar, count-up score, combo punch, card picks | `src/ui.js` |
| Glow | pmndrs postprocessing bloom, vignette, ACES tone mapping | `src/main.js` |

## Credits

- Models and animations: KayKit Adventurers and Skeletons by Kay Lousberg, CC0.
- Sound recordings: Kenney RPG, Digital, UI and Jingle packs, CC0.
- Voice: Kokoro-82M, Apache-2.0.
- Libraries: three.js r186 (MIT), GSAP 3.15.1 (standard no-charge license), ZzFX 1.4.0 (MIT), postprocessing 6.39.6 (Zlib).

## Tests

```
cd ember-arena && python3 -m http.server 8140 &
node ember-arena/tests/smoke.mjs   # loads, starts, kills skeletons
node ember-arena/tests/flow.mjs    # dash, five waves with a champion, upgrades, death
```

The game exposes `window.__ember.step(n)` so tests run exact 60 fps frames in a slow headless browser.
