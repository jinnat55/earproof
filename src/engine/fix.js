// Safer ways to say a fragile word. Every suggestion is re-tested by the AI listener;
// nothing is shown as an improvement unless the re-test says so.
import { render, toSpoken } from './text.js';
import { isLetter, rivalsFor } from './fragile.js';

const NATO = { A: 'Alpha', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf', J: 'Juliett', K: 'Kilo', M: 'Mike', N: 'November', P: 'Papa', S: 'Sierra', T: 'Tango', V: 'Victor', Z: 'Zulu' };
const TEENS = { thirteen: 'one three', fourteen: 'one four', fifteen: 'one five', sixteen: 'one six', seventeen: 'one seven', eighteen: 'one eight', nineteen: 'one nine', thirty: 'three zero', forty: 'four zero', fifty: 'five zero', sixty: 'six zero', seventy: 'seven zero', eighty: 'eight zero', ninety: 'nine zero' };
const SWAPS = {
  "can't": 'cannot', "don't": 'do not', "won't": 'will not', "isn't": 'is not', can: 'may', no: 'no, zero', gate: 'boarding gate', park: 'leave your car', leave: 'depart', late: 'delayed', bus: 'bus service', cab: 'taxi', cheap: 'low cost', fill: 'complete', call: 'phone', ward: 'hospital ward', sign: 'write your name', collect: 'pick up',
};

export function suggestFix(tokens, word) {
  const w = word.word.toLowerCase();
  const original = tokens[word.index].word;
  let phrase = null;
  if (isLetter(original) && NATO[original]) phrase = `${original} as in ${NATO[original]}`;
  else if (TEENS[w]) phrase = `${original}, that is ${TEENS[w]},`;
  else if (w === 'five') phrase = 'five, the number after four,';
  else if (w === 'nine') phrase = 'nine, the number after eight,';
  else if (SWAPS[w]) phrase = SWAPS[w];
  else return null;
  const next = toSpoken(render(tokens, { [word.index]: phrase }));
  // The word that now carries the meaning: the head of a new phrase, or the original word.
  const parts = phrase.split(' ');
  const head = SWAPS[w] && !TEENS[w] ? Math.max(parts.findIndex((p) => p.toLowerCase() === w), 0) : 0;
  const target = word.index + head;
  return { phrase, message: render(next), tokens: next, target };
}

/** The target to hand back to analyze() when re-testing a fix, or null if it has no rival to test. */
export function fixTarget(fix, lexicon) {
  const word = fix.tokens[fix.target].word;
  const rivals = rivalsFor(word, lexicon);
  return rivals.length ? { index: fix.target, word, rivals } : null;
}
