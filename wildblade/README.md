# Wildblade

A mobile 3D action game. A knight holds a forest clearing at golden hour against waves of creatures. After every wave you pick one of three boons, and every boon changes something you can see.

## Play

Serve the folder and open it: `cd wildblade && python3 -m http.server 8150`, then `http://localhost:8150`.

- Left thumb: move. Slash: a three-hit combo, the third is a leaping overhead strike. Roll: a dodge roll with invulnerability.
- Two power buttons: Leap Slam from the start, a second power from a boon.
- Keyboard: WASD, J slash, K roll, U and I powers.

## Boons

| Kind | What you see | What it does |
|---|---|---|
| Forge | The blade in the hand changes: Short Sword, Knight Sword, Katana, Greatsword, Crimson Claymore, Golden Blade | More damage and reach per tier |
| Armor | Iron Helm, Visored Helm, Horned Helm, then pauldrons | More health, less damage taken |
| Fire Blade | Orange glow, rising embers, orange trail and slashes, foes burning | Burn over time; level II burning foes explode when they fall |
| Frost Blade | Ice-blue glow, drifting frost, foes tinted blue, then frozen in ice | Slow, freeze at three stacks, frozen foes shatter for bonus damage |
| Storm Blade | Violet glow, sparks, lightning bolts between foes | Lightning chains to nearby foes and stuns them |
| Powers | Leap Slam, Whirlwind, Blade Throw (the current weapon spins out and back), Elemental Nova | Each has its own animation, effect and cooldown |

## Creatures

Rat (swarms), spider (bites), snake (lunges along a line), frog (pounces onto a marked spot), wasp (dives), wolf (circles, then lunges), raptor (long pounce), and the T-Rex every fifth wave (bite, stomp ring, charge). Every attack is marked on the ground before it lands.

## Credits

- Models and animations: Quaternius (CC0): Single Knight, Medieval Weapons, Easy Enemies, Dinosaurs, Animals, Nature packs, via the mirror github.com/trebeljahr/quaternius-showcase.
- Sounds: Kenney (CC0) and ZzFX recipes. Music: generated live. Voice: Kokoro-82M (Apache-2.0).
- Libraries: three.js r186, GSAP 3.15.1, ZzFX 1.4.0, postprocessing 6.39.6.

## Tests

```
cd wildblade && python3 -m http.server 8150 &
node wildblade/tests/looks.mjs   # screenshots of each weapon, element and power
node wildblade/tests/flow.mjs    # five waves with boons, the T-Rex, death
```
`window.__wild.step(n)` runs exact 60 fps frames, so tests play correctly in a slow headless browser.
