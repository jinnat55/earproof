// Reproduces every number in the README. `node eval/run.mjs h12` or `h34`.
import { readFileSync, writeFileSync } from 'node:fs';
import { pipeline } from '@huggingface/transformers';
import { nodeDeps } from '../scripts/node-deps.mjs';
import { analyze, VOICES } from '../src/engine/analyze.js';
import { SCENES, SR, resample, transmit, rng } from '../src/engine/channel.js';
import { toSpoken, render } from '../src/engine/text.js';
import { rivalsFor } from '../src/engine/fragile.js';
import { suggestFix, fixTarget } from '../src/engine/fix.js';

const part = process.argv[2] ?? 'h12';
const deps = await nodeDeps();
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);
const ci = (xs, seed = 1) => { // percentile bootstrap, 95%
  const r = rng(seed);
  const m = Array.from({ length: 4000 }, () => mean(xs.map(() => xs[Math.floor(r() * xs.length)]))).sort((a, b) => a - b);
  return [m[100], m[3899]];
};

async function h12() {
  const items = JSON.parse(readFileSync('eval/items.json', 'utf8'));
  const SNRS = [6, 0, -6];
  const SEEDS = [11, 23];
  const rows = [];
  for (const [category, pairs] of Object.entries(items)) {
    for (const [i, pair] of pairs.entries()) {
      for (const [word, rival] of [pair, [pair[1], pair[0]]]) {
        const tokens = toSpoken(`Please write the word ${word} now.`);
        const text = render(tokens);
        const other = render(tokens, { 4: rival });
        for (const voice of VOICES) {
          const r = await deps.speak(text, voice);
          const speech = resample(r.audio, r.sampling_rate, SR);
          for (const snr of ['quiet', ...SNRS]) {
            for (const seed of snr === 'quiet' ? [5] : SEEDS) {
              const audio = transmit(speech, { noise: 'white', snr: snr === 'quiet' ? 35 : snr }, { seed });
              const [a, b] = await deps.listener.score(await deps.listener.encode(audio), [text, other]);
              rows.push({ category, pair: i, word, rival, voice, snr, seed, wrong: b > a ? 1 : 0 });
            }
          }
        }
      }
      console.log(category, i + 1, '/', pairs.length);
      writeFileSync('eval/h12-rows.json', JSON.stringify(rows));
    }
  }
  const summary = {};
  for (const category of Object.keys(items)) {
    summary[category] = {};
    for (const snr of ['quiet', ...SNRS]) {
      // the unit that is resampled is the word pair, not the individual play
      const perPair = items[category].map((_, i) => mean(rows.filter((x) => x.category === category && x.pair === i && x.snr === snr).map((x) => x.wrong)));
      summary[category][snr] = { error: mean(perPair), ci: ci(perPair), pairs: perPair.length };
    }
  }
  writeFileSync('eval/results-h12.json', JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary));
}

async function h34() {
  const messages = JSON.parse(readFileSync('eval/messages.json', 'utf8'));
  const other = await pipeline('automatic-speech-recognition', 'onnx-community/moonshine-tiny-ONNX', { dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' } });
  const norm = (s) => ` ${s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ')} `;
  const DIGITS = { five: '5', nine: '9', fifteen: '15', fifty: '50', fourteen: '14', forty: '40', thirteen: '13', thirty: '30', sixteen: '16', eighteen: '18', seven: '7', three: '3' };
  const NEW_SEEDS = [101, 202, 303];
  const fixes = [];
  const cross = [];
  for (const message of messages) {
    const base = await analyze(message, deps, { scene: 'station' });
    // H4: an unrelated recogniser, on noise neither side has used
    const heard = [];
    for (const voice of VOICES.slice(0, 2)) {
      const r = await deps.speak(base.spoken, voice);
      const speech = resample(r.audio, r.sampling_rate, SR);
      for (const seed of NEW_SEEDS) {
        const audio = transmit(speech, SCENES.station, { seed, babble: deps.babble });
        heard.push(norm((await other(audio)).text));
      }
    }
    for (const w of base.words) {
      const forms = [w.word.toLowerCase(), DIGITS[w.word.toLowerCase()]].filter(Boolean);
      const missed = mean(heard.map((h) => (forms.some((f) => h.includes(` ${f} `) || (f.length === 1 && h.includes(f))) ? 0 : 1)));
      cross.push({ message, word: w.word, level: w.level, otherEarMiss: missed });
    }
    // H3: re-test each fix and the original on the same new noise
    for (const w of base.words.filter((x) => x.level === 'high' || x.level === 'some')) {
      const fix = suggestFix(base.tokens, w);
      const target = fix && fixTarget(fix, deps.lexicon);
      if (!target) { fixes.push({ message, word: w.word, fix: fix?.phrase ?? null, tested: false }); continue; }
      const before = await analyze(message, deps, { scene: 'station', seeds: NEW_SEEDS, targets: [{ index: w.index, word: w.word, rivals: rivalsFor(w.word, deps.lexicon) }] });
      const after = await analyze(fix.message, deps, { scene: 'station', seeds: NEW_SEEDS, tokens: fix.tokens, targets: [target] });
      fixes.push({ message, word: w.word, fix: fix.phrase, tested: true, before: before.words[0].risk, after: after.words[0].risk });
    }
    console.log('done', message);
    writeFileSync('eval/h34-rows.json', JSON.stringify({ fixes, cross }));
  }
  const tested = fixes.filter((f) => f.tested);
  const diffs = tested.map((f) => f.before - f.after);
  const flagged = cross.filter((c) => c.level === 'high' || c.level === 'some').map((c) => c.otherEarMiss);
  const clear = cross.filter((c) => c.level === 'clear').map((c) => c.otherEarMiss);
  const summary = {
    h3: {
      flaggedWords: fixes.length, retested: tested.length, noFixOrUntestable: fixes.length - tested.length,
      better: diffs.filter((d) => d > 0.05).length, worse: diffs.filter((d) => d < -0.05).length,
      same: diffs.filter((d) => Math.abs(d) <= 0.05).length,
      meanBefore: mean(tested.map((f) => f.before)), meanAfter: mean(tested.map((f) => f.after)), meanDropCI: ci(diffs),
    },
    h4: { flagged: { n: flagged.length, missRate: mean(flagged), ci: ci(flagged) }, clear: { n: clear.length, missRate: mean(clear), ci: ci(clear) } },
  };
  writeFileSync('eval/results-h34.json', JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary));
}

await (part === 'h12' ? h12() : h34());
