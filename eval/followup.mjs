// EXPLORATORY follow-up to H4, added after seeing the preregistered result: Moonshine tiny
// transcribed almost nothing in the station noise (floor effect), so it could not tell
// flagged words from clear ones. Same words, same noise seeds, a larger recogniser.
import { readFileSync, writeFileSync } from 'node:fs';
import { pipeline } from '@huggingface/transformers';
import { nodeDeps } from '../scripts/node-deps.mjs';
import { toSpoken, render } from '../src/engine/text.js';
import { SCENES, SR, resample, transmit } from '../src/engine/channel.js';
import { VOICES } from '../src/engine/analyze.js';

const SNR = Number(process.argv[2] ?? 3);
const deps = await nodeDeps();
const { cross } = JSON.parse(readFileSync('eval/h34-rows.json', 'utf8'));
const other = await pipeline('automatic-speech-recognition', 'onnx-community/moonshine-base-ONNX', { dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' } });
const norm = (s) => ` ${s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ')} `;
const DIGITS = { five: '5', nine: '9', fifteen: '15', fifty: '50', fourteen: '14', forty: '40', thirteen: '13', thirty: '30', sixteen: '16', eighteen: '18', seven: '7', three: '3' };
const rows = [];
for (const message of [...new Set(cross.map((c) => c.message))]) {
  const heard = [];
  for (const voice of VOICES.slice(0, 2)) {
    const r = await deps.speak(render(toSpoken(message)), voice);
    const speech = resample(r.audio, r.sampling_rate, SR);
    for (const seed of [401, 502, 603]) heard.push(norm((await other(transmit(speech, SCENES.station, { seed, babble: deps.babble, snr: SNR }))).text));
  }
  for (const c of cross.filter((x) => x.message === message)) {
    const forms = [c.word.toLowerCase(), DIGITS[c.word.toLowerCase()]].filter(Boolean);
    const miss = heard.filter((h) => !forms.some((f) => h.includes(` ${f} `) || (f.length === 1 && h.includes(f)))).length / heard.length;
    rows.push({ ...c, otherEarMiss: miss, empty: heard.filter((h) => !h.trim()).length / heard.length });
  }
  console.log('done', message);
}
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);
let s = 7;
const rand = () => (s = (s * 48271) % 2147483647) / 2147483647;
const ci = (xs) => {
  const m = Array.from({ length: 2000 }, () => mean(xs.map(() => xs[Math.floor(rand() * xs.length)]))).sort((a, b) => a - b);
  return [m[50], m[1949]];
};
const group = (levels) => {
  const xs = rows.filter((r) => levels.includes(r.level)).map((r) => r.otherEarMiss);
  return { n: xs.length, missRate: mean(xs), ci: ci(xs) };
};
const out = { flagged: group(['high', 'some']), clear: group(['clear']), emptyShare: mean(rows.map((r) => r.empty)) };
writeFileSync(`eval/results-h4-followup-snr${SNR}.json`, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out));
