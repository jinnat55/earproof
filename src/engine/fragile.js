// Decides which words of a message are worth testing, and against which rivals.
import { numberToWords } from './text.js';

const TEEN_TY = [['thirteen', 'thirty'], ['fourteen', 'forty'], ['fifteen', 'fifty'], ['sixteen', 'sixty'], ['seventeen', 'seventy'], ['eighteen', 'eighty'], ['nineteen', 'ninety']];
const RULES = {
  can: ["can't"], "can't": ['can'], cannot: ['can'], no: ['know', 'now'], not: ['now'], is: ["isn't"], "isn't": ['is'],
  do: ["don't"], "don't": ['do'], will: ["won't"], "won't": ['want', 'will'], now: ['not', 'no'], five: ['nine'], nine: ['five'],
};
for (const [a, b] of TEEN_TY) { RULES[a] = [b]; RULES[b] = [a]; }
const LETTERS = { B: ['D', 'P', 'V'], C: ['T', 'Z'], D: ['B', 'T', 'G'], E: ['D', 'B'], G: ['D', 'J'], P: ['T', 'B'], T: ['P', 'D'], V: ['B', 'D'], Z: ['C', 'V'], M: ['N'], N: ['M'], A: ['K', 'J'], J: ['A', 'G'], K: ['A', 'J'], F: ['S', 'X'], S: ['F', 'X'] };
const NUMBERS = new Set(Array.from({ length: 100 }, (_, i) => numberToWords(i).join(' ')));
const SKIP = new Set(['a', 'an', 'the', 'of', 'to', 'and', 'or', 'are', 'be', 'at', 'it', 'i', 'we', 'you', 'he', 'she', 'they', 'this', 'that', 'for', 'with', 'was', 'were', 'am', 'as', 'by', 'if', 'so', 'my', 'your', 'our', 'his', 'her', 'its', 'but', 'from', 'on', 'in', 'is', 'please', 'has', 'have', 'had', 'will', 'do', "o'clock"]);

export const isLetter = (w) => w.length === 1 && w >= 'A' && w <= 'Z';

export function rivalsFor(word, lexicon) {
  if (isLetter(word)) return LETTERS[word] ?? [];
  const w = word.toLowerCase();
  const rules = RULES[w] ?? [];
  if (TEEN_TY.some((p) => p.includes(w))) return rules; // the classic pair, kept clean
  const rivals = [...new Set([...rules, ...(lexicon[w]?.c ?? [])])].slice(0, 4);
  return rivals;
}

/** Picks at most `limit` words, the most consequential first. */
export function fragileWords(tokens, lexicon, limit = 9) {
  return tokens
    .map((t, index) => {
      const w = t.word.toLowerCase();
      const rivals = rivalsFor(t.word, lexicon);
      const critical = NUMBERS.has(w) || isLetter(t.word) || /n't$|^(no|not|cannot|never|can)$/.test(w);
      if (!rivals.length || (SKIP.has(w) && !critical && !isLetter(t.word))) return null;
      return { index, word: t.word, rivals, priority: critical ? 0 : 1, rank: lexicon[w]?.r ?? 0 };
    })
    .filter(Boolean)
    .sort((a, b) => a.priority - b.priority || b.rank - a.rank)
    .slice(0, limit)
    .sort((a, b) => a.index - b.index);
}
