// Safer ways to say a fragile word. Advice such as "say cannot instead of can't" does not
// always help, so every option is played to the AI listener before it is recommended.
import { render, toSpoken } from './text.js';
import { isLetter, rivalsFor } from './fragile.js';
import { analyze } from './analyze.js';

const NATO = { A: 'Alpha', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf', J: 'Juliett', K: 'Kilo', M: 'Mike', N: 'November', P: 'Papa', S: 'Sierra', T: 'Tango', V: 'Victor', Z: 'Zulu' };
const TEENS = { thirteen: 'one three', fourteen: 'one four', fifteen: 'one five', sixteen: 'one six', seventeen: 'one seven', eighteen: 'one eight', nineteen: 'one nine', thirty: 'three zero', forty: 'four zero', fifty: 'five zero', sixty: 'six zero', seventy: 'seven zero', eighty: 'eight zero', ninety: 'nine zero' };
const SWAPS = {
  "can't": ['cannot', 'must not'],
    "don't": 'do not', "won't": 'will not', "isn't": 'is not', can: 'may', no: 'no, zero', gate: 'boarding gate', park: 'leave your car', leave: 'depart', late: 'delayed', bus: 'bus service', cab: 'taxi', cheap: 'low cost', fill: 'complete', call: 'phone', ward: 'hospital ward', sign: 'write your name', collect: 'pick up',
};

/** Up to three rewordings of one word (there may be none). Each says which words now carry the meaning. */
export function suggestFixes(tokens, word) {
  const original = tokens[word.index].word;
  const w = original.toLowerCase();
  const phrases = [];
  if (isLetter(original) && NATO[original]) phrases.push(`${original} as in ${NATO[original]}`);
  if (TEENS[w]) phrases.push(`${original}, that is ${TEENS[w]},`);
  if (w === 'five') phrases.push('five, the number after four,');
  if (w === 'nine') phrases.push('nine, the number after eight,');
  phrases.push(...[SWAPS[w] ?? []].flat());
  // "Say it twice" was tried and dropped: in our evaluation it made 8 of 19 words worse.

  return phrases.slice(0, 3).map((phrase) => {
    const message = render(tokens, { [word.index]: phrase });
    const next = toSpoken(message);
    const parts = toSpoken(phrase).map((t) => t.word.toLowerCase());
    const same = parts.flatMap((p, i) => (p === w ? [word.index + i] : []));
    const indices = same.length ? same : [word.index + parts.length - 1];
    return { phrase: phrase.replace(/,$/, ''), message: render(next), tokens: next, indices };
  });
}

/** What the listener should be asked when re-testing a rewording, or null if nothing can be confused. */
export function fixTarget(fix, lexicon) {
  const index = fix.indices[0];
  const word = fix.tokens[index].word;
  const rivals = rivalsFor(word, lexicon);
  return rivals.length ? { index, indices: fix.indices, word, rivals } : null;
}

export const CHECK_SEEDS = [101, 202, 303];

/**
 * Picks the best rewording on the same noise used for the diagnosis, then confirms it on
 * noise it has never met, so the choice cannot flatter itself.
 */
export async function repair(message, result, word, deps, { onProgress = () => {} } = {}) {
  const scene = result.scene;
  const options = suggestFixes(result.tokens, word)
    .map((fix) => ({ fix, target: fixTarget(fix, deps.lexicon) }))
    .filter((o) => o.target);
  if (!options.length) return null;
  for (const [i, o] of options.entries()) {
    onProgress({ step: 'try', done: i, total: options.length + 1 });
    const r = await analyze(o.fix.message, deps, { scene, tokens: o.fix.tokens, targets: [o.target] });
    o.risk = r.words[0].risk;
  }
  const best = options.reduce((a, b) => (b.risk < a.risk ? b : a));
  onProgress({ step: 'check', done: options.length, total: options.length + 1 });
  const original = { index: word.index, word: word.word, rivals: rivalsFor(word.word, deps.lexicon) };
  const before = await analyze(message, deps, { scene, seeds: CHECK_SEEDS, tokens: result.tokens, targets: [original] });
  const after = await analyze(best.fix.message, deps, { scene, seeds: CHECK_SEEDS, tokens: best.fix.tokens, targets: [best.target] });
  const drop = before.words[0].risk - after.words[0].risk;
  return {
    phrase: best.fix.phrase,
    message: best.fix.message,
    tried: options.map((o) => ({ phrase: o.fix.phrase, risk: o.risk })),
    before: before.words[0],
    after: after.words[0],
    verdict: drop > 0.1 ? 'helps' : drop < -0.1 ? 'worse' : 'same',
  };
}
