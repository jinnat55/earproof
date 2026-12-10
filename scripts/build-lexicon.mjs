// Builds src/data/lexicon.json: for common English words, the other common words
// that differ by ONE easily-confused sound. Sources: CMU Pronouncing Dictionary
// (pronunciations) and SUBTLEX-US (spoken-language word frequencies).
import { readFileSync, writeFileSync } from 'node:fs';
import { dictionary } from 'cmu-pronouncing-dictionary';
import { substitutionWeight, WEAK } from '../src/engine/phonemes.js';

const freq = JSON.parse(readFileSync('node_modules/subtlex-word-frequencies/index.json', 'utf8'));
const words = [];
const seen = new Set();
for (const { word, count } of freq) {
  const w = word.toLowerCase();
  if (seen.has(w) || !/^[a-z]+('[a-z]+)?$/.test(w) || !dictionary[w]) continue;
  // Single letters and fragments are handled by the letter rules, not here.
  if (w.length < 2 && w !== 'a' && w !== 'i') continue;
  seen.add(w);
  words.push({ w, count, ph: dictionary[w].split(' ').map((p) => p.replace(/\d/g, '')) });
  if (words.length >= 14000) break;
}

// Index every word under its pronunciation with one position removed or wildcarded.
const buckets = new Map();
const add = (k, i) => (buckets.get(k) ?? buckets.set(k, []).get(k)).push(i);
words.forEach((e, i) => {
  add(e.ph.join(' '), i);
  e.ph.forEach((_, j) => {
    add([...e.ph.slice(0, j), '*', ...e.ph.slice(j + 1)].join(' '), i);
  });
});

const inflection = (a, b) => [`${a}s`, `${a}d`, `${a}ed`, `${a}'s`, `${a}es`, `${a}${a.at(-1)}ed`].includes(b);
const BLOCK = new Set(['fuck', 'shit', 'dick', 'cunt', 'bitch', 'ass', 'cock', 'whore', 'slut', 'nigger', 'fag', 'rape', 'piss', 'tits']);

const out = {};
words.slice(0, 9000).forEach((e, i) => {
  const found = new Map();
  const consider = (j, weight) => {
    const o = words[j];
    if (j === i || o.w === e.w || weight < 0.35 || BLOCK.has(o.w)) return;
    if (o.ph.join(' ') === e.ph.join(' ')) return; // homophones cannot be told apart by ear at all
    if (inflection(e.w, o.w) || inflection(o.w, e.w)) return;
    const score = weight * Math.log10(o.count + 10);
    if (!found.has(o.w) || found.get(o.w) < score) found.set(o.w, score);
  };
  e.ph.forEach((p, j) => {
    // substitution
    const key = [...e.ph.slice(0, j), '*', ...e.ph.slice(j + 1)].join(' ');
    for (const k of buckets.get(key) ?? []) consider(k, substitutionWeight(p, words[k].ph[j]));
    // deletion of a weak sound (the listener misses it)
    if (WEAK[p]) for (const k of buckets.get([...e.ph.slice(0, j), ...e.ph.slice(j + 1)].join(' ')) ?? []) consider(k, WEAK[p]);
  });
  // insertion of a weak sound (the listener adds it)
  for (let j = 0; j <= e.ph.length; j++) {
    const key = [...e.ph.slice(0, j), '*', ...e.ph.slice(j)].join(' ');
    for (const k of buckets.get(key) ?? []) if (WEAK[words[k].ph[j]]) consider(k, WEAK[words[k].ph[j]] * 0.8);
  }
  const heard = new Set();
  const top = [...found].sort((a, b) => b[1] - a[1]).map(([w]) => w)
    .filter((w) => { const k = dictionary[w]; return heard.has(k) ? false : heard.add(k); }) // one spelling per pronunciation
    .slice(0, 4);
  if (top.length) out[e.w] = { c: top, r: i };
});

writeFileSync('src/data/lexicon.json', JSON.stringify(out));
console.log('entries', Object.keys(out).length);
for (const w of ['fifteen', 'gate', 'park', 'leave', 'pin', 'closes', 'platform', 'train', 'nine', 'late', 'take', 'cancel']) console.log(w, out[w]?.c);
