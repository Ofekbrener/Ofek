// Sound: everything runs through one mixer so the loud moments never clip.
//   master -> compressor -> speakers
//   sfx bus | music bus (ducked under big hits and the announcer) | voice bus
// Sound effects are ZzFX recipes layered with Kenney recordings (CC0); every
// play gets a small random pitch so repeats do not sound robotic. The music is
// generated live in four layers that fade in as the fight heats up.
import { ZZFX } from 'zzfx';

const ctx = ZZFX.audioContext;
let master, sfxBus, musicBus, duckGain, voiceBus, started = false, muted = false;

function graph() {
  master = ctx.createGain(); master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
  master.connect(comp); comp.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.85; sfxBus.connect(master);
  duckGain = ctx.createGain(); duckGain.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.42; musicBus.connect(duckGain);
  voiceBus = ctx.createGain(); voiceBus.gain.value = 1.1; voiceBus.connect(master);
}
graph();

// ---------------------------------------------------------------- recipes
// ZzFX parameters: volume, randomness, frequency, attack, sustain, release, shape,
// shapeCurve, slide, deltaSlide, pitchJump, pitchJumpTime, repeatTime, noise,
// modulation, bitCrush, delay, sustainVolume, decay, tremolo, filter
const RECIPES = {
  swing:  [0.55, 0.05, 420, 0.01, 0.03, 0.11, 4, 0.5, -5, 0, 0, 0, 0, 2.5, 0, 0, 0, 0.7, 0.04, 0, 1800],
  swingBig: [0.8, 0.05, 260, 0.02, 0.05, 0.16, 4, 0.5, -3, 0, 0, 0, 0, 3, 0, 0, 0, 0.8, 0.06, 0, 1200],
  thud:   [1.3, 0.05, 95, 0, 0.02, 0.17, 0, 2.2, -5, 0, 0, 0, 0, 0.6, 0, 0, 0, 0.6, 0.06],
  crit:   [1.6, 0.05, 150, 0, 0.03, 0.32, 2, 2, -7, 0, 0, 0, 0, 1.4, 0, 0.15, 0, 0.5, 0.09],
  dash:   [0.6, 0.05, 160, 0.02, 0.06, 0.16, 4, 1, 9, 0, 0, 0, 0, 2.2, 0, 0, 0, 0.6, 0, 0, 2400],
  spin:   [0.9, 0.05, 150, 0.04, 0.4, 0.25, 4, 1, 1, 0, 0, 0, 0.09, 4, 0, 0, 0, 0.8],
  warn:   [0.35, 0.02, 600, 0.02, 0.1, 0.08, 1, 1.5, 0, 0, 0, 0, 0, 0, 30, 0, 0, 0.7],
  orb:    [0.5, 0.05, 760, 0.01, 0.14, 0.2, 0, 1, -3, 0, 0, 0, 0, 0, 6, 0, 0, 0.6],
  boom:   [1.1, 0.1, 70, 0, 0.08, 0.45, 4, 1, -1, 0, 0, 0, 0, 4, 0, 0, 0, 0.6, 0.1],
  pickup: [0.45, 0.02, 880, 0, 0.04, 0.12, 0, 1.8, 0, 0, 440, 0.04, 0, 0, 0, 0, 0, 0.7],
  hurt:   [1.1, 0.05, 230, 0, 0.05, 0.25, 3, 1.6, -9, 0, 0, 0, 0, 1.2],
  rise:   [0.7, 0.1, 55, 0.12, 0.3, 0.4, 4, 1, 5, 0, 0, 0, 0, 3, 0, 0, 0, 0.6],
  bones:  [0.8, 0.3, 1300, 0, 0.01, 0.07, 4, 1, 0, 0, 0, 0, 0.035, 0, 0, 0, 0.04, 0.6, 0, 0, 3000],
  ready:  [0.6, 0, 523, 0.02, 0.12, 0.3, 0, 1, 0, 0, 262, 0.07, 0.07, 0, 0, 0, 0, 0.8],
  tick:   [0.3, 0, 1400, 0, 0.01, 0.03, 0, 2],
  fire:   [0.5, 0.1, 120, 0.02, 0.12, 0.3, 4, 1, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0.6, 0, 0, 900],
  frost:  [0.45, 0.1, 2400, 0, 0.02, 0.15, 4, 1, 0, 0, 0, 0, 0.03, 0, 0, 0.1, 0, 0.5, 0, 0, 5000],
  freeze: [0.7, 0.05, 1800, 0.01, 0.1, 0.35, 1, 1, -2, 0, 0, 0, 0.05, 0, 40, 0, 0.05, 0.6],
  shatter:[1, 0.2, 2600, 0, 0.03, 0.4, 4, 1, 0, 0, 0, 0, 0.02, 0, 0, 0.2, 0.03, 0.6, 0, 0, 6000],
  zap:    [0.7, 0.1, 900, 0, 0.06, 0.2, 2, 1, 0, 0, 0, 0, 0.02, 3, 60, 0.3, 0, 0.6],
  squish: [0.6, 0.2, 200, 0, 0.03, 0.15, 4, 1, -3, 0, 0, 0, 0, 2, 0, 0, 0, 0.6],
  bite:   [0.55, 0.1, 300, 0, 0.02, 0.08, 3, 2, -6, 0, 0, 0, 0, 1],
  lunge:  [0.5, 0.05, 220, 0.03, 0.08, 0.15, 4, 1, 6, 0, 0, 0, 0, 2, 0, 0, 0, 0.6, 0, 0, 1800],
  thump:  [0.8, 0.1, 80, 0, 0.04, 0.25, 0, 2, -3, 0, 0, 0, 0, 1.5],
  whir:   [0.5, 0.05, 260, 0.05, 0.5, 0.2, 4, 1, 0, 0, 0, 0, 0.06, 3, 0, 0, 0, 0.7, 0, 0, 2000],
  nova:   [1, 0.05, 90, 0.05, 0.3, 0.6, 4, 1, 3, 0, 0, 0, 0, 3, 0, 0, 0.08, 0.7],
};
const buffers = {};
function recipe(name) {
  if (buffers[name]) return buffers[name];
  const s = ZZFX.buildSamples(...RECIPES[name]);
  const b = ctx.createBuffer(1, s.length, ZZFX.sampleRate);
  b.getChannelData(0).set(s);
  return (buffers[name] = b);
}

// ---------------------------------------------------------------- samples
const SAMPLE_NAMES = ['slice1', 'slice2', 'chop', 'draw', 'clang', 'cloth', 'step1', 'step2', 'coins', 'power', 'dash', 'click', 'clear', 'lose', 'anvil', 'equip', 'zap', 'boon', 'card'];
const VOICE_NAMES = ['start', 'clear', 'choose', 'fallen', 'combo', 'boss', 'fire', 'frost', 'storm', 'weapon', 'armor', 'skill', ...Array.from({ length: 12 }, (_, i) => `wave${i + 1}`)];
export async function loadSounds() {
  const get = async (dir, n) => { try { const r = await fetch(`assets/${dir}/${n}.mp3`); buffers[n] = await ctx.decodeAudioData(await r.arrayBuffer()); } catch { /* missing file: stay silent */ } };
  await Promise.all([...SAMPLE_NAMES.map(n => get('sfx', n)), ...VOICE_NAMES.map(n => get('voice', n))]);
}

function play(buf, { vol = 1, rate = 1, bus = sfxBus, pan = 0, when = 0 } = {}) {
  if (!buf || muted || ctx.state !== 'running') return null;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buf; src.playbackRate.value = rate; g.gain.value = vol;
  let node = src;
  if (pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); src.connect(p); node = p; }
  node.connect(g); g.connect(bus); src.start(ctx.currentTime + when);
  return src;
}
const vary = (amt = 0.08) => 1 + (Math.random() - 0.5) * 2 * amt;

/** Short dip of the music under big moments, so impacts read. */
export function duck(depth = 0.35, hold = 0.25) {
  const t = ctx.currentTime;
  duckGain.gain.cancelScheduledValues(t);
  duckGain.gain.setTargetAtTime(depth, t, 0.02);
  duckGain.gain.setTargetAtTime(1, t + hold, 0.25);
}

// Each game event is a layered sound: a recipe for weight plus a recording for texture.
export const sfx = {
  swing(power = 1) { play(recipe(power > 1.3 ? 'swingBig' : 'swing'), { vol: 0.8, rate: vary(0.1) }); play(buffers[Math.random() < 0.5 ? 'slice1' : 'slice2'], { vol: 0.35 * power, rate: vary(0.12) * (power > 1.3 ? 0.85 : 1) }); },
  hit(power = 1, pan = 0) { play(recipe('thud'), { vol: 0.9, rate: vary(0.1) / Math.sqrt(power), pan }); play(buffers.chop, { vol: 0.5, rate: vary(0.15), pan }); if (power > 1.3) { play(recipe('crit'), { vol: 0.8, rate: vary(0.05), pan }); play(buffers.clang, { vol: 0.35, rate: 0.8 * vary(0.1), pan }); duck(0.45, 0.18); } },
  bones(pan = 0) { play(recipe('bones'), { vol: 0.8, rate: vary(0.15), pan }); },
  dash() { play(recipe('dash'), { vol: 0.8, rate: vary(0.08) }); play(buffers.dash, { vol: 0.35, rate: vary(0.05) }); play(buffers.cloth, { vol: 0.4, rate: vary(0.1) }); },
  spin() { play(recipe('spin'), { vol: 0.9 }); play(buffers.draw, { vol: 0.5 }); duck(0.5, 0.5); },
  warn(pan = 0) { play(recipe('warn'), { vol: 0.5, rate: vary(0.04), pan }); },
  orb(pan = 0) { play(recipe('orb'), { vol: 0.6, rate: vary(0.1), pan }); },
  boom(pan = 0) { play(recipe('boom'), { vol: 0.8, rate: vary(0.1), pan }); },
  hurt() { play(recipe('hurt'), { vol: 0.9, rate: vary(0.06) }); duck(0.4, 0.2); },
  pickup(n = 0) { play(recipe('pickup'), { vol: 0.5, rate: Math.min(2, 1 + n * 0.06) }); },
  coins() { play(buffers.coins, { vol: 0.5, rate: vary(0.1) }); },
  rise(pan = 0) { play(recipe('rise'), { vol: 0.5, rate: vary(0.1), pan }); },
  step() { play(buffers[Math.random() < 0.5 ? 'step1' : 'step2'], { vol: 0.22, rate: vary(0.12) }); },
  ready() { play(recipe('ready'), { vol: 0.6 }); play(buffers.power, { vol: 0.4 }); },
  click() { play(buffers.click, { vol: 0.6, rate: vary(0.05) }); },
  tick() { play(recipe('tick'), { vol: 0.4, rate: vary(0.1) }); },
  fire(pan = 0) { play(recipe('fire'), { vol: 0.6, rate: vary(0.1), pan }); },
  frost(pan = 0) { play(recipe('frost'), { vol: 0.6, rate: vary(0.1), pan }); },
  freeze(pan = 0) { play(recipe('freeze'), { vol: 0.7, rate: vary(0.05), pan }); },
  shatter(pan = 0) { play(recipe('shatter'), { vol: 0.9, rate: vary(0.1), pan }); play(buffers.clang, { vol: 0.3, rate: 1.6, pan }); duck(0.5, 0.2); },
  zap(pan = 0, n = 1) { play(recipe('zap'), { vol: 0.7, rate: vary(0.1), pan }); play(buffers.zap, { vol: 0.25 + 0.08 * n, rate: vary(0.1), pan }); },
  squish(pan = 0) { play(recipe('squish'), { vol: 0.7, rate: vary(0.2), pan }); },
  bite(pan = 0) { play(recipe('bite'), { vol: 0.6, rate: vary(0.15), pan }); },
  dashFoe(pan = 0) { play(recipe('lunge'), { vol: 0.6, rate: vary(0.1), pan }); },
  thump(pan = 0) { play(recipe('thump'), { vol: 0.8, rate: vary(0.1), pan }); },
  whir() { return play(recipe('whir'), { vol: 0.6, rate: vary(0.05) }); },
  nova() { play(recipe('nova'), { vol: 1 }); play(recipe('boom'), { vol: 0.6 }); duck(0.3, 0.6); },
  forge() { play(buffers.anvil, { vol: 0.7 }); play(buffers.clang, { vol: 0.4, rate: 0.7 }); },
  equip() { play(buffers.equip, { vol: 0.7 }); play(buffers.cloth, { vol: 0.5 }); },
  boon() { play(buffers.boon, { vol: 0.6 }); },
  card() { play(buffers.card, { vol: 0.5, rate: vary(0.1) }); },
  jingle(name) { play(buffers[name], { vol: 0.7, bus: master }); duck(0.25, 1.6); },
};

let voiceSrc = null;
export function say(name) {
  const b = buffers[name]; if (!b || muted || ctx.state !== 'running') return;
  try { voiceSrc?.stop(); } catch { /* ended */ }
  voiceSrc = play(b, { bus: voiceBus });
  duck(0.3, b.duration);
}

// ---------------------------------------------------------------- music
// 96 BPM, A minor, chords Am F C G. Layers: pad (always), bass, drums, lead.
// intensity 0..1 sets which layers are up; each fades over about a second.
const BPM = 104, STEP = 60 / BPM / 4;
const CHORDS = [[62, 65, 69], [60, 64, 67], [58, 62, 65], [60, 64, 67]]; // Dm C Bb C
const LAYERS = {};
let step = 0, nextT = 0, timer = null, intensity = 0, boss = false;
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

function layer(name, vol) { const g = ctx.createGain(); g.gain.value = 0; g.connect(musicBus); LAYERS[name] = { g, vol }; return g; }
function note(dest, type, m, t, dur, vol, cutoff = 0) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = hz(m);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; o.connect(f); f.connect(g); } else o.connect(g);
  g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
let noiseBuf = null;
function hitNoise(dest, t, dur, vol, freq, q = 1) {
  noiseBuf ??= (() => { const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur);
}
function kick(dest, t) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.3);
}

function schedule(t, s) {
  const bar = Math.floor(s / 16) % 4, i = s % 16, ch = CHORDS[bar];
  const { pad, bass, drums, lead } = LAYERS;
  if (i === 0) for (const m of ch) { note(pad.g, 'sawtooth', m, t, STEP * 16, 0.05, 900); note(pad.g, 'triangle', m + 12, t, STEP * 16, 0.03); }
  if (i % 2 === 0) note(bass.g, 'square', ch[0] - 24 + (i % 8 === 6 ? 12 : 0), t, STEP * 1.6, 0.12, 600);
  if (i % 4 === 0) kick(drums.g, t);
  if (i === 4 || i === 12) hitNoise(drums.g, t, 0.18, 0.5, 1800, 0.7);
  if (i % 2 === 1) hitNoise(drums.g, t, 0.04, 0.18, 8000, 1.5);
  if (boss && i % 2 === 0) hitNoise(drums.g, t, 0.06, 0.25, 300, 2);
  const arp = [ch[0], ch[1], ch[2], ch[1] + 12, ch[2] + 12, ch[1] + 12, ch[2], ch[1]];
  note(lead.g, 'triangle', arp[i % 8] + 12, t, STEP * 0.9, 0.06);
}

function tick() {
  while (nextT < ctx.currentTime + 0.15) { schedule(nextT, step++); nextT += STEP; }
  const want = { pad: 1, bass: intensity > 0.15 ? 1 : 0, drums: intensity > 0.4 ? 1 : 0, lead: intensity > 0.72 || boss ? 1 : 0 };
  for (const [k, l] of Object.entries(LAYERS)) l.g.gain.setTargetAtTime(want[k] * l.vol, ctx.currentTime, 0.6);
}

export function startMusic() {
  if (timer) return;
  layer('pad', 0.9); layer('bass', 0.8); layer('drums', 0.75); layer('lead', 0.7);
  nextT = ctx.currentTime + 0.1; timer = setInterval(tick, 30);
}
export function setIntensity(v, isBoss = false) { intensity = v; boss = isBoss; }

/** Mobile browsers start audio only after a tap. */
export function unlock() { if (ctx.state !== 'running') ctx.resume(); started = true; }
export function setMuted(m) { muted = m; master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05); }
export const audioReady = () => started && ctx.state === 'running';
