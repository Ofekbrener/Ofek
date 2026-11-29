import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { voiceKey } from '../src/rules/voice.js';

const index = { stan: { 'Welcome to Henesys': 'stan_1', 'Tap Attack near a monster to fight.': 'stan_2' }, rina: { 'Welcome!': 'rina_1' } };

test('exact line plays its file', () => assert.equal(voiceKey(index, 'stan', 'Tap Attack near a monster to fight.'), 'stan_2'));
test('line with the player name plays the line start', () => assert.equal(voiceKey(index, 'stan', 'Welcome to Henesys, Ofek! I am Chief Stan.'), 'stan_1'));
test('another NPC never borrows the voice', () => assert.equal(voiceKey(index, 'mia', 'Welcome!'), null));
test('unknown line is silent', () => assert.equal(voiceKey(index, 'rina', 'Thanks'), null));

test('every voiced file exists and every NPC line has a voice', async () => {
  const dir = new URL('../assets/voice/', import.meta.url);
  const idx = JSON.parse(fs.readFileSync(new URL('index.json', dir)));
  for (const files of Object.values(idx)) for (const f of Object.values(files)) assert.ok(fs.existsSync(new URL(f + '.mp3', dir)), f);
  const { QUESTS } = await import('../src/rules/quests.js');
  for (const q of Object.values(QUESTS)) { assert.ok(voiceKey(idx, q.npc, q.text), q.text); assert.ok(voiceKey(idx, q.npc, q.done), q.done); }
});
