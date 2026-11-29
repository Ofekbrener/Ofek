"""Voices every NPC line with Kokoro-82M (Apache-2.0, free, runs on CPU).

Model weights come from the npm packages kokoro-q8-shards (the ONNX model)
and kokoro-js (54 voice files), so no account or API key is needed:

    pip install kokoro-onnx soundfile
    cd /tmp && npm pack kokoro-q8-shards@1.0.0 kokoro-js@1.2.1
    python3 henesys-3d/tools/make-voice.py /tmp

Writes assets/voice/<npc>_<n>.mp3 and assets/voice/index.json, which maps
npc id -> { line text or line start: file }. The game plays the entry whose
key equals the shown line or starts it, so lines with a player name or level
in them still get a voice.
"""
import glob, json, os, re, subprocess, sys, tarfile, tempfile
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
OUT = os.path.join(GAME, 'assets', 'voice')
MODEL_SHA = 'fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478'

# npc id -> (Kokoro voice, speed)
CAST = {
    'stan': ('am_michael', 0.95), 'mia': ('af_sky', 1.05), 'athena': ('bf_emma', 1.0),
    'grendel': ('bm_george', 0.88), 'darklord': ('am_onyx', 0.9), 'rina': ('af_bella', 1.05),
    'balrog': ('am_fenrir', 0.95),
}

# (npc, key the game matches, text spoken). Spoken text defaults to the key.
LINES = [
    ('stan', 'Welcome to Henesys', 'Welcome to Henesys! I am Chief Stan.'),
    ('stan', 'East through the gate lies the Hunting Ground. Snails near the gate, Orange Mushrooms deep inside.'),
    ('stan', 'Tap Attack near a monster to fight. Drink potions when your HP runs low.'),
    ('stan', 'Monsters drop mesos. Rina, by the red house, sells potions and weapon and armor upgrades for them.'),
    ('stan', 'At level 10, pick a job:', 'At level 10, pick a job: Athena Pierce, the Bowman. Dances with Balrog, the Warrior. Grendel, the Magician. Or Dark Lord, the Thief.'),
    ('mia', 'Have you seen the Orange Mushrooms? They look cute until they bump into you!'),
    ('athena', 'I am Athena Pierce, the Bowman Instructor.'),
    ('athena', 'Bowmen strike from afar with Double Shot and Arrow Blow.'),
    ('grendel', 'I am Grendel the Really Old. I came from Ellinia to teach magic.'),
    ('grendel', 'Magicians cast Energy Bolt, Magic Claw, Heal and Thunderbolt.'),
    ('darklord', 'Dark Lord. Kerning City sent me.'),
    ('darklord', 'Thieves throw Lucky Seven, strike with Double Stab, and vanish with Dark Sight.'),
    ('balrog', 'I am Dances with Balrog. I came from Perion to train warriors.'),
    ('balrog', 'Warriors fight up close with Power Strike and Slash Blast.'),
    ('rina', 'Welcome!', 'Welcome! Take a look at my wares.'),
]
for npc, title in [('athena', 'Bowman'), ('balrog', 'Warrior'), ('grendel', 'Magician'), ('darklord', 'Thief')]:
    LINES += [
        (npc, f'Do you want to become a {title}?'),
        (npc, 'Keep training. The Hunting Ground still has much to teach you.'),
        (npc, 'You have already chosen your path.'),
        (npc, 'Come back when you reach level 10.'),
    ]

# Quest text and thanks, read from the quest table so they never drift.
quests = open(os.path.join(GAME, 'src', 'rules', 'quests.js'), encoding='utf8').read()
for npc, text, done in re.findall(r"npc: '(\w+)'.*?text: '((?:[^'\\]|\\.)*)', done: '((?:[^'\\]|\\.)*)'", quests, re.S):
    LINES += [(npc, text), (npc, done), (npc, 'Come back when you are done.')]


def load_kokoro(pack_dir):
    work = tempfile.mkdtemp()
    for name in ('kokoro-q8-shards-1.0.0.tgz', 'kokoro-js-1.2.1.tgz'):
        with tarfile.open(os.path.join(pack_dir, name)) as t:
            t.extractall(os.path.join(work, name[:-4]), filter='data')
    shards = sorted(glob.glob(os.path.join(work, 'kokoro-q8-shards-1.0.0', 'package', 'kokoro-q8.part*.bin')))
    model = os.path.join(work, 'kokoro-q8.onnx')
    with open(model, 'wb') as f:
        for s in shards: f.write(open(s, 'rb').read())
    sha = subprocess.run(['sha256sum', model], capture_output=True, text=True).stdout.split()[0]
    if sha != MODEL_SHA: sys.exit(f'model checksum mismatch: {sha}')
    voices = {os.path.basename(p)[:-4]: np.fromfile(p, dtype=np.float32).reshape(-1, 1, 256)
              for p in glob.glob(os.path.join(work, 'kokoro-js-1.2.1', 'package', 'voices', '*.bin'))}
    np.savez(os.path.join(work, 'voices.npz'), **voices)
    return Kokoro(model, os.path.join(work, 'voices.npz'))


def main():
    k = load_kokoro(sys.argv[1] if len(sys.argv) > 1 else '.')
    os.makedirs(OUT, exist_ok=True)
    for old in glob.glob(os.path.join(OUT, '*.mp3')): os.remove(old)
    index, count = {}, {}
    for entry in LINES:
        npc, key, spoken = (entry + (entry[1],))[:3]
        if key in index.get(npc, {}): continue
        voice, speed = CAST[npc]
        audio, sr = k.create(spoken, voice=voice, speed=speed, lang='en-us')
        count[npc] = count.get(npc, 0) + 1
        name = f'{npc}_{count[npc]}'
        wav = os.path.join(tempfile.gettempdir(), name + '.wav')
        sf.write(wav, audio, sr)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-18:TP=-1.5',
                        '-ac', '1', '-b:a', '64k', os.path.join(OUT, name + '.mp3')], check=True)
        index.setdefault(npc, {})[key] = name
        print(f'{name}: {len(audio) / sr:.1f} s  {spoken[:60]}')
    json.dump(index, open(os.path.join(OUT, 'index.json'), 'w'), indent=1)
    print(sum(count.values()), 'lines')


if __name__ == '__main__':
    main()
