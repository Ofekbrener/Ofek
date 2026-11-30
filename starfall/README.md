# Starfall Outpost

A tower defense game for phones. Invaders pour through a portal on an alien world and follow a canyon to your colony dome. Build turrets on the platforms beside the path, upgrade them, and keep the dome's shield up.

## Play

Serve the folder and open it: `cd starfall && python3 -m http.server 8160`, then `http://localhost:8160`.

- Tap a glowing platform to build a turret. Tap a turret to upgrade it, sell it, or change what it aims at (first, strongest, closest).
- Launch each wave when you are ready. 2× speeds the game up.
- Kills pay credits; every cleared wave pays a bonus.

## Turrets

Each turret is built from shapes in code, so each of its 3 levels looks different.

| Turret | Level 1 → 3 look | What it does |
|---|---|---|
| Blaster | 1, 2, then 3 barrels and an antenna | Rapid bolts; hits flyers |
| Mortar | 1, 2, then 3 tubes | Shells that burst in an area; ground only |
| Tesla | 2, 3, then 4 coils, a bigger orb | Lightning that chains between invaders |
| Cryo | Fins and a growing crystal | Frost pulses that slow everything near it |
| Railgun | 2, 3, then 5 coils on the rails | Charges, then a beam that pierces the whole line |

## Invaders

Blips (fast swarms), globs, wisps (fly high; mortars cannot hit them), brutes (slow and tough), and a walker mech every fifth wave.

## Credits

- Models: Quaternius Ultimate Space pack (CC0), via github.com/trebeljahr/quaternius-showcase, decompressed with glTF Transform.
- Sounds: Kenney Digital, UI and Jingle packs (CC0) and ZzFX recipes. Music: generated live, synthwave.
- Voice: Kokoro-82M (Apache-2.0), with a radio filter.
- Fonts: Orbitron and Exo 2 (SIL Open Font License), via Fontsource.
- Libraries: three.js r186, GSAP 3.15.1, ZzFX 1.4.0, postprocessing 6.39.6.

## Tests

```
cd starfall && python3 -m http.server 8160 &
node starfall/tests/flow.mjs   # builds all five turrets, upgrades, five waves with the walker, game over
```
`window.__star.step(n, dt)` runs exact frames and draws only the last, so the test is fast in a headless browser.
