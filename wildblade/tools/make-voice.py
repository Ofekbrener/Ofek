"""Announcer lines for Wildblade, spoken by Kokoro-82M (Apache-2.0, free, CPU).

    pip install kokoro-onnx soundfile
    cd /tmp && npm pack kokoro-q8-shards@1.0.0 kokoro-js@1.2.1
    python3 wildblade/tools/make-voice.py /tmp
"""
import os, subprocess, sys, tempfile
import soundfile as sf
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'henesys-3d', 'tools'))
from importlib import import_module
mv = import_module('make-voice')

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'voice')
NUM = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
LINES = {f'wave{i + 1}': f'Wave {n}!' for i, n in enumerate(NUM)}
LINES.update({
    'start': 'The forest stirs!', 'clear': 'Wave cleared!', 'choose': 'Choose your boon.',
    'fallen': 'You have fallen.', 'combo': 'Unstoppable!', 'boss': 'The tyrant comes!', 'fire': 'Blade of fire!', 'frost': 'Blade of frost!', 'storm': 'Blade of storms!', 'weapon': 'A new blade!', 'armor': 'Armor up!', 'skill': 'New power!',
})

k = mv.load_kokoro(sys.argv[1] if len(sys.argv) > 1 else '.')
os.makedirs(OUT, exist_ok=True)
for name, text in LINES.items():
    audio, sr = k.create(text, voice='am_fenrir', speed=0.92, lang='en-us')
    wav = os.path.join(tempfile.gettempdir(), name + '.wav'); sf.write(wav, audio, sr)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-16:TP=-1.5', '-ac', '1', '-b:a', '64k',
                    os.path.join(OUT, name + '.mp3')], check=True)
    print(name, f'{len(audio) / sr:.1f}s')
