// Starfall sound: one mixer (compressor at the end, music ducked under big moments),
// ZzFX recipes layered with Kenney recordings, a station AI voice, and a synthwave
// score generated live whose layers rise with the number of invaders on the field.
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
  laser:  [0.35, 0.05, 900, 0, 0.02, 0.08, 1, 1.8, -28, 0, 0, 0, 0, 0, 0, 0, 0, 0.6],
  mortar: [0.9, 0.05, 110, 0, 0.04, 0.22, 0, 2, -4, 0, 0, 0, 0, 1.4],
  boom:   [1.1, 0.1, 65, 0, 0.1, 0.5, 4, 1, -1, 0, 0, 0, 0, 4, 0, 0, 0, 0.6, 0.1],
  zap:    [0.6, 0.1, 1100, 0, 0.06, 0.2, 2, 1, 0, 0, 0, 0, 0.02, 3, 60, 0.3, 0, 0.6],
  frost:  [0.5, 0.05, 2600, 0.03, 0.12, 0.3, 4, 1, 0, 0, 0, 0, 0.04, 0, 0, 0.1, 0.04, 0.5, 0, 0, 6000],
  charge: [0.35, 0, 200, 0.3, 0.05, 0.05, 2, 1, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0.8],
  rail:   [1, 0.05, 1400, 0, 0.08, 0.35, 3, 1.5, -12, 0, 0, 0, 0, 2, 0, 0.1, 0, 0.6],
  pop:    [0.7, 0.2, 340, 0, 0.03, 0.18, 0, 1.5, 12, 0, 0, 0, 0, 1.5, 0, 0, 0, 0.6],
  hitsoft:[0.35, 0.2, 500, 0, 0.01, 0.05, 4, 1, -6, 0, 0, 0, 0, 1],
  alarm:  [0.6, 0, 660, 0.01, 0.15, 0.05, 1, 1, 0, 0, -220, 0.08, 0.16, 0, 0, 0, 0, 0.8],
  build:  [0.6, 0.05, 140, 0.02, 0.1, 0.25, 3, 1, 6, 0, 0, 0, 0.04, 1, 0, 0, 0, 0.7],
  tick:   [0.3, 0, 1400, 0, 0.01, 0.03, 0, 2],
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
const SAMPLE_NAMES = ['laser', 'laser2', 'build', 'upgrade', 'sell', 'deny', 'tesla', 'rail', 'pop', 'coin', 'click', 'hover', 'clear', 'lose', 'wave'];
const VOICE_NAMES = ['incoming', 'clear', 'boss', 'critical', 'lost', 'built', 'upgrade', 'credits', 'welcome', 'max', 'sold'];
export async function loadSounds() {
  const get = async (dir, n, key = n) => { try { const r = await fetch(`assets/${dir}/${n}.mp3`); buffers[key] = await ctx.decodeAudioData(await r.arrayBuffer()); } catch { /* missing file: stay silent */ } };
  await Promise.all([...SAMPLE_NAMES.map(n => get('sfx', n, 's_' + n)), ...VOICE_NAMES.map(n => get('voice', n, 'v_' + n))]);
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

// Rapid fire would stack into noise, so each sound has a voice limit per 50 ms.
const last = {};
const gate = (name, ms = 45) => { const t = performance.now(); if (t - (last[name] ?? 0) < ms) return false; last[name] = t; return true; };

export const sfx = {
  laser(pan = 0) { if (!gate('laser', 40)) return; play(buffers[Math.random() < 0.5 ? 's_laser' : 's_laser2'], { vol: 0.22, rate: vary(0.12), pan }); play(recipe('laser'), { vol: 0.5, rate: vary(0.1), pan }); },
  mortar(pan = 0) { play(recipe('mortar'), { vol: 0.8, rate: vary(0.1), pan }); },
  boom(pan = 0, big = 1) { if (!gate('boom', 60)) return; play(recipe('boom'), { vol: 0.7 * big, rate: vary(0.12) / Math.sqrt(big), pan }); },
  zap(pan = 0, n = 1) { play(recipe('zap'), { vol: 0.55, rate: vary(0.1), pan }); play(buffers.s_tesla, { vol: 0.25 + 0.06 * n, rate: vary(0.1), pan }); },
  frost(pan = 0) { if (!gate('frost', 80)) return; play(recipe('frost'), { vol: 0.45, rate: vary(0.1), pan }); },
  charge(pan = 0) { play(recipe('charge'), { vol: 0.4, pan }); },
  rail(pan = 0) { play(recipe('rail'), { vol: 0.9, rate: vary(0.05), pan }); play(buffers.s_rail, { vol: 0.5, pan }); duck(0.55, 0.2); },
  hit(pan = 0) { if (!gate('hit', 35)) return; play(recipe('hitsoft'), { vol: 0.5, rate: vary(0.2), pan }); },
  pop(pan = 0, size = 1) { play(recipe('pop'), { vol: 0.6, rate: vary(0.15) / Math.sqrt(size), pan }); play(buffers.s_pop, { vol: 0.3, rate: vary(0.1) / size, pan }); },
  coin() { if (!gate('coin', 60)) return; play(buffers.s_coin, { vol: 0.35, rate: vary(0.1) }); },
  build() { play(buffers.s_build, { vol: 0.6 }); play(recipe('build'), { vol: 0.6 }); },
  upgrade() { play(buffers.s_upgrade, { vol: 0.6 }); play(recipe('build'), { vol: 0.5, rate: 1.4 }); },
  sell() { play(buffers.s_sell, { vol: 0.6 }); },
  deny() { play(buffers.s_deny, { vol: 0.6 }); },
  alarm() { play(recipe('alarm'), { vol: 0.6, bus: master }); duck(0.4, 0.5); },
  wave() { play(buffers.s_wave, { vol: 0.6 }); },
  click() { play(buffers.s_click, { vol: 0.6, rate: vary(0.05) }); },
  hover() { if (!gate('hover', 60)) return; play(buffers.s_hover, { vol: 0.3, rate: vary(0.05) }); },
  tick() { play(recipe('tick'), { vol: 0.4, rate: vary(0.1) }); },
  jingle(name) { play(buffers['s_' + name], { vol: 0.7, bus: master }); duck(0.25, 1.6); },
};

let voiceSrc = null;
export function say(name) {
  const b = buffers['v_' + name]; if (!b || muted || ctx.state !== 'running') return;
  try { voiceSrc?.stop(); } catch { /* ended */ }
  voiceSrc = play(b, { bus: voiceBus });
  duck(0.3, b.duration);
}

// ---------------------------------------------------------------- music
// 96 BPM, A minor, chords Am F C G. Layers: pad (always), bass, drums, lead.
// intensity 0..1 sets which layers are up; each fades over about a second.
const BPM = 112, STEP = 60 / BPM / 4;
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G, synthwave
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
  note(bass.g, 'sawtooth', ch[0] - 24 + (i % 4 === 2 ? 12 : 0), t, STEP * 0.9, 0.09, 420 + 300 * Math.sin(s / 16)); // pulsing 16th bass
  if (i % 4 === 0) kick(drums.g, t);
  if (i === 4 || i === 12) hitNoise(drums.g, t, 0.18, 0.5, 1800, 0.7);
  if (i % 2 === 1) hitNoise(drums.g, t, 0.04, 0.18, 8000, 1.5);
  if (boss && i % 2 === 0) hitNoise(drums.g, t, 0.06, 0.25, 300, 2);
  const arp = [ch[0], ch[1], ch[2], ch[1] + 12, ch[2] + 12, ch[1] + 12, ch[2], ch[1]];
  if (i % 2 === 0 || boss) note(lead.g, 'square', arp[i % 8] + 12, t, STEP * 0.8, 0.035, 2400);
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
