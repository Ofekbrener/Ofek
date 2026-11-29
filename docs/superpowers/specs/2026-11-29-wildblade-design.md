# Wildblade design

## Why
Ember Arena reused the Henesys models and its upgrades only changed numbers. The user asked for a game that shows visible weapon upgrades, elemental powers and special abilities, with a new look.

## What
A mobile 3D action game. A knight fights waves of forest creatures in a clearing at golden hour. After each wave the player picks one of three cards, and every card changes something you can see.

- Weapons (visible tiers): Short Sword, Knight Sword, Katana, Greatsword, Crimson Claymore, Golden Blade. Each tier swaps the model in the hand and raises damage and reach.
- Armor (visible tiers): three helmets, then shoulder pads. Each tier raises health.
- Elements: Fire (burn over time, level 2 kills explode), Frost (slow, three stacks freeze, frozen foes shatter for bonus damage), Storm (lightning chains to nearby foes and stuns). The blade glows in the element colour, sheds particles, and colours the trail, slash arcs and hits.
- Abilities, each with its own animation and effect: Leap Slam (start), Whirlwind, Blade Throw (the current weapon spins out and back), Elemental Nova.
- Enemies: rat, spider, snake, frog, wasp, wolf, raptor, and a T-Rex boss every fifth wave. Each moves and attacks its own way, and every attack is telegraphed.

## Assets (free)
Quaternius packs, CC0, from the mirror github.com/trebeljahr/quaternius-showcase: Single Knight, Medieval Weapons, Easy Enemies, Dinosaurs, Animals (wolf), Nature. Sounds: Kenney (CC0) plus ZzFX. Voice: Kokoro-82M.

## Approach
Rebuild on the Ember Arena systems (blend and wind-up animation, trail, hit stop, mixer, adaptive music, GSAP UI) in a new folder, `wildblade/`. Ember Arena stays as it is.

## Left to the builder
Exact numbers for damage, cooldowns and wave sizes; enemy model scales.
