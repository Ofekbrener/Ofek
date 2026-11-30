"""Station AI lines for Starfall Outpost, spoken by Kokoro-82M (Apache-2.0, free, CPU).

    pip install kokoro-onnx soundfile
    cd /tmp && npm pack kokoro-q8-shards@1.0.0 kokoro-js@1.2.1
    python3 starfall/tools/make-voice.py /tmp
"""
import os, subprocess, sys, tempfile
import soundfile as sf
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'henesys-3d', 'tools'))
from importlib import import_module
mv = import_module('make-voice')

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'voice')
LINES = {
    'incoming': 'Hostiles inbound.', 'clear': 'Wave repelled.', 'boss': 'Warning. Heavy walker detected.',
    'critical': 'Shield critical.', 'lost': 'The outpost has fallen.', 'built': 'Turret online.',
    'upgrade': 'Upgrade complete.', 'credits': 'Insufficient credits.', 'welcome': 'Commander, defend the dome.',
    'max': 'Turret at full power.', 'sold': 'Turret recycled.',
}
k = mv.load_kokoro(sys.argv[1] if len(sys.argv) > 1 else '.')
os.makedirs(OUT, exist_ok=True)
for name, text in LINES.items():
    audio, sr = k.create(text, voice='af_nova', speed=1.0, lang='en-us')
    wav = os.path.join(tempfile.gettempdir(), name + '.wav'); sf.write(wav, audio, sr)
    # a light radio band-pass and echo make it sound like the station speaker
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-af', 'highpass=f=300,lowpass=f=4200,aecho=0.8:0.5:40:0.25,loudnorm=I=-16:TP=-1.5',
                    '-ac', '1', '-b:a', '64k', os.path.join(OUT, name + '.mp3')], check=True)
    print(name, f'{len(audio) / sr:.1f}s')
