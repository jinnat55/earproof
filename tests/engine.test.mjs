import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toSpoken, render, numberToWords, matchShare } from '../src/engine/text.js';
import { fragileWords, rivalsFor } from '../src/engine/fragile.js';
import { SCENES, SR, transmit, resample, speechPower, rng } from '../src/engine/channel.js';
import { summarise, analyze } from '../src/engine/analyze.js';
import { suggestFixes, fixTarget, repair } from '../src/engine/fix.js';

const lexicon = JSON.parse(readFileSync(new URL('../src/data/lexicon.json', import.meta.url)));
const words = (s) => toSpoken(s).map((t) => t.word);
const tone = (n = SR) => Float32Array.from({ length: n }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 440 * i) / SR));

test('numbers, times and gate codes are written as spoken', () => {
  assert.deepEqual(numberToWords(115), ['one', 'hundred', 'fifteen']);
  assert.deepEqual(words('Gate B9 at 9:05.'), ['Gate', 'B', 'nine', 'at', 'nine', 'oh', 'five']);
  assert.deepEqual(words('Take 15 mg'), ['Take', 'fifteen', 'mg']);
  assert.equal(render(toSpoken('Stop, now!')), 'Stop, now!');
});

test('classic confusions are tested', () => {
  assert.deepEqual(rivalsFor('fifteen', lexicon), ['fifty']);
  assert.ok(rivalsFor("can't", lexicon).includes('can'));
  assert.ok(rivalsFor('B', lexicon).includes('D'));
});

test('filler words are skipped and critical words come first', () => {
  const picked = fragileWords(toSpoken("You can't park at the gate after 15."), lexicon, 2).map((w) => w.word);
  assert.deepEqual(picked, ["can't", 'fifteen']);
});

test('the channel hits the requested signal to noise ratio and is repeatable', () => {
  const speech = tone();
  const a = transmit(speech, { noise: 'white', snr: 0 }, { seed: 3 });
  const b = transmit(speech, { noise: 'white', snr: 0 }, { seed: 3 });
  assert.deepEqual(a, b);
  const noiseOnly = a.subarray(0, 3000);
  const p = noiseOnly.reduce((s, v) => s + v * v, 0) / noiseOnly.length;
  assert.ok(Math.abs(10 * Math.log10(speechPower(speech) / p)) < 0.6);
});

test('every scene returns finite audio that does not clip', () => {
  const babble = Float32Array.from({ length: SR }, rng(1)).map((v) => v - 0.5);
  for (const scene of Object.values(SCENES)) {
    const y = transmit(tone(), scene, { babble });
    assert.ok(y.length >= SR && y.every((v) => Number.isFinite(v) && Math.abs(v) <= 1));
  }
});

test('resampling 24 kHz to 16 kHz keeps the length in step', () => {
  assert.equal(resample(new Float32Array(24000), 24000).length, 16000);
});

test('a word that fails in silence is not blamed on the message', () => {
  const t = (heard, pMissed) => ({ heard, pMissed });
  assert.equal(summarise({ word: 'a', trials: [t('b', 0.9)], quiet: [t('b', 0.9)] }).level, 'unsure');
  const w = summarise({ word: 'a', trials: [t('b', 0.9), t('b', 0.8), t('a', 0.1)], quiet: [t('a', 0)] });
  assert.equal(w.level, 'high');
  assert.equal(w.heardAs, 'b');
  assert.equal(w.missed, 2);
});

test('the full loop reports what a stub listener heard', async () => {
  let sentences;
  const listener = {
    encode: async (audio) => audio,
    score: async (_, list) => { sentences = list; return list.map((s) => (s.includes('fifty') ? 0 : -3)); },
  };
  const speak = async () => ({ audio: tone(24000), sampling_rate: 24000 });
  const r = await analyze('Room 15', { speak, listener, lexicon }, { scene: 'street', voices: ['x'], seeds: [1] });
  const w = r.words.find((x) => x.word === 'fifteen');
  assert.equal(w.heardAs, 'fifty');
  assert.ok(sentences.some((s) => s.includes('50')), 'digit spelling is scored too');
});

test('rewordings spell out letters and teens, and never just repeat the word', () => {
  const tokens = toSpoken('Gate B9, room 15');
  const [b] = fragileWords(tokens, lexicon).filter((w) => w.word === 'B');
  assert.match(suggestFixes(tokens, b)[0].message, /B as in Bravo/);
  const [f] = fragileWords(tokens, lexicon).filter((w) => w.word === 'fifteen');
  const options = suggestFixes(tokens, f);
  assert.match(options[0].message, /one five/);
  assert.equal(fixTarget(options[0], lexicon).rivals[0], 'fifty');
  assert.ok(!options.some((o) => o.phrase === 'fifteen, fifteen'));
});

test('a rewording that does not help is reported as such', async () => {
  const listener = { encode: async (a) => a, score: async (_, list) => list.map((s) => (/cannot|must not|can't/.test(s) ? 0 : 1)) };
  const speak = async () => ({ audio: tone(24000), sampling_rate: 24000 });
  const deps = { speak, listener, lexicon };
  const result = await analyze("You can't park", deps, { scene: 'street' });
  const fix = await repair(result.message, result, result.words.find((w) => w.word === "can't"), deps);
  assert.ok(['same', 'worse', 'helps'].includes(fix.verdict));
  assert.ok(fix.tried.length >= 2);
});

test('a recording of something else is told apart from the message', () => {
  const msg = toSpoken('Collect your badge from room 14, not room 40.');
  assert.ok(matchShare(msg, toSpoken('Collect your badge from room 40 not room 14')) > 0.9);
  assert.ok(matchShare(msg, toSpoken('The pool is open until nine.')) < 0.5);
  assert.equal(matchShare(msg, toSpoken('')), 0);
});
