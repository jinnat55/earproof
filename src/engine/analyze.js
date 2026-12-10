// One full test: speak -> send through the scene -> listen -> count.
import { toSpoken, render, matchShare } from './text.js';
import { fragileWords, isLetter } from './fragile.js';
import { SCENES, SR, resample, transmit } from './channel.js';

const DIGITS = { thirteen: 13, thirty: 30, fourteen: 14, forty: 40, fifteen: 15, fifty: 50, sixteen: 16, sixty: 60, seventeen: 17, seventy: 70, eighteen: 18, eighty: 80, nineteen: 19, ninety: 90, five: 5, nine: 9 };

export const VOICES = ['af_heart', 'am_michael', 'bf_emma'];

const logSumExp = (xs) => {
  const m = Math.max(...xs);
  return m + Math.log(xs.reduce((s, x) => s + Math.exp(x - m), 0));
};

/** Whisper writes "15" as often as "fifteen": count both spellings for the same sound. */
function spellings(tokens, indices, word) {
  const swap = (w) => render(tokens, Object.fromEntries(indices.map((i) => [i, w])));
  const forms = [swap(word)];
  if (DIGITS[word.toLowerCase()] !== undefined) forms.push(swap(String(DIGITS[word.toLowerCase()])));
  return forms;
}

/**
 * @param deps {speak(text, voice) -> {audio, sampling_rate}, listener, lexicon, babble}
 * @param opts {scene, voices, seeds, snr, quietCheck, onProgress, keepAudio, tokens, targets}
 */
export async function analyze(message, deps, opts = {}) {
  const { speak, listener, lexicon, babble, recording } = deps;
  const {
    scene = 'station', voices = VOICES.slice(0, 2), seeds = [11, 23, 37], onProgress = () => {}, keepAudio = false, limit = 9,
  } = opts;
  const tokens = opts.tokens ?? toSpoken(message);
  const text = render(tokens);
  const targets = opts.targets ?? fragileWords(tokens, lexicon, limit);
  const result = { message, spoken: text, scene, tokens, words: targets.map((t) => ({ index: t.index, word: t.word, trials: [] })), clips: [] };
  if (!targets.length) return result;

  // A silent or different recording would make every score meaningless, so stop early.
  if (recording) {
    result.transcript = await listener.transcribe(recording);
    if (matchShare(tokens, toSpoken(result.transcript)) < 0.5) {
      throw new Error(`RECORDING_MISMATCH ${result.transcript}`);
    }
  }

  const sources = recording ? [{ voice: 'your voice', speech: recording }] : [];
  if (!recording) {
    for (const [i, voice] of voices.entries()) {
      onProgress({ step: 'speak', done: i, total: voices.length });
      const r = await speak(text, voice);
      sources.push({ voice, speech: resample(r.audio, r.sampling_rate, SR) });
    }
  }

  const variants = targets.map((t) => [t.word, ...t.rivals]);
  const flat = [];
  const slots = variants.map((forms, k) => forms.map((w) => {
    const strings = spellings(tokens, targets[k].indices ?? [targets[k].index], isLetter(targets[k].word) ? w.toUpperCase() : w);
    return strings.map((s) => flat.push(s) - 1);
  }));

  // The quiet pass separates "noise causes this" from "the AI voice or ear gets this wrong anyway".
  const passes = [
    ...sources.map((s) => ({ ...s, scene: SCENES.quiet, seed: 5, quiet: true })),
    ...sources.flatMap((s) => seeds.map((seed) => ({ ...s, scene: SCENES[scene], seed, quiet: false }))),
  ];
  for (const [p, pass] of passes.entries()) {
    onProgress({ step: 'listen', done: p, total: passes.length });
    const audio = transmit(pass.speech, pass.scene, { seed: pass.seed, babble, snr: pass.quiet ? undefined : opts.snr });
    const scores = await listener.score(await listener.encode(audio), flat);
    targets.forEach((t, k) => {
      const lp = slots[k].map((forms) => logSumExp(forms.map((i) => scores[i])));
      const total = logSumExp(lp);
      const probs = lp.map((x) => Math.exp(x - total));
      const best = probs.indexOf(Math.max(...probs));
      const trial = { voice: pass.voice, seed: pass.seed, heard: variants[k][best], pMissed: 1 - probs[0] };
      if (pass.quiet) (result.words[k].quiet ??= []).push(trial);
      else result.words[k].trials.push(trial);
    });
    if (keepAudio && !pass.quiet && pass.seed === seeds[0]) result.clips.push({ voice: pass.voice, audio, clean: pass.speech });
  }
  result.words.forEach(summarise);
  onProgress({ step: 'done', done: 1, total: 1 });
  return result;
}

export function summarise(w) {
  const mean = (xs) => xs.reduce((s, x) => s + x.pMissed, 0) / (xs.length || 1);
  w.risk = mean(w.trials);
  w.quietRisk = mean(w.quiet ?? []);
  w.missed = w.trials.filter((t) => t.heard !== w.word).length;
  const counts = {};
  for (const t of w.trials) if (t.heard !== w.word) counts[t.heard] = (counts[t.heard] ?? 0) + 1;
  w.heardAs = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  // Wrong even in silence means our voice or ear is at fault, so we do not blame the message.
  const half = w.trials.length && w.missed * 2 >= w.trials.length;
  w.level = w.quietRisk > 0.5 ? 'unsure' : half ? 'high' : w.missed > 0 || w.risk >= 0.25 ? 'some' : 'clear';
  return w;
}
