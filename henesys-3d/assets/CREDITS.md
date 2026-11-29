# Asset credits

All models, textures and animations in this folder come from **KayKit** by Kay Lousberg (https://kaylousberg.com).
They are licensed CC0 1.0 Universal (public domain). Attribution is not required but given gladly.

- KayKit Character Pack: Adventures 1.0 (chars/, anims.glb)
- KayKit Medieval Hexagon Pack 1.0 (props/)
- KayKit Character Pack: Skeletons 1.0 (chars/Skeleton_*.glb)

Sounds in sfx/:
- jump, land, step, coin, ambience: Kenney Starter Kits (https://github.com/KenneyNL), MIT License, Copyright (c) 2023 Kenney.
- swing: generated for this game with ElevenLabs sound effects.
- All other sfx/*.mp3: designed for this game from scratch by tools/make-sfx.py (synthesis, no samples).
- bgm_*.mp3: original music composed for this game by tools/make-music.py (no MapleStory audio).

Rebuild with `cd henesys-3d/tools && npm install && npm run assets`.

Voices in voice/:
- Every NPC line is spoken by Kokoro-82M (Apache-2.0, https://github.com/hexgrad/kokoro), made by tools/make-voice.py. Free, no account, runs on CPU.
