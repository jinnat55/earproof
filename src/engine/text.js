// Turns a written message into the words a voice would actually say.
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

export const MAX_WORDS = 30;

export function numberToWords(n) {
  if (n < 20) return [ONES[n]];
  if (n < 100) return n % 10 ? [TENS[Math.floor(n / 10)], ONES[n % 10]] : [TENS[n / 10]];
  if (n < 1000) return [ONES[Math.floor(n / 100)], 'hundred', ...(n % 100 ? numberToWords(n % 100) : [])];
  if (n < 10000 && n % 100 === 0 && n % 1000 !== 0) return [...numberToWords(n / 100), 'hundred'];
  if (n < 1000000) return [...numberToWords(Math.floor(n / 1000)), 'thousand', ...(n % 1000 ? numberToWords(n % 1000) : [])];
  return String(n).split('').map((d) => ONES[Number(d)]); // long codes are read digit by digit
}

function expandToken(tok) {
  const time = tok.match(/^(\d{1,2}):(\d{2})$/);
  if (time) {
    const [h, m] = [Number(time[1]), Number(time[2])];
    if (m === 0) return [...numberToWords(h), "o'clock"];
    return [...numberToWords(h), ...(m < 10 ? ['oh'] : []), ...numberToWords(m)];
  }
  // "B9", "12A": letters are spoken as letters, digits as a number
  return (tok.match(/\d+|[A-Za-z']+/g) ?? []).flatMap((part) => {
    if (/^\d/.test(part)) return part.length > 1 && part[0] === '0' ? part.split('').map((d) => ONES[d]) : numberToWords(Number(part));
    if (/\d/.test(tok) && part.length <= 2) return part.toUpperCase().split('');
    return [part];
  });
}

/** @returns {{word:string, before:string, after:string}[]} spoken words with their punctuation */
/** Share of the message words that also appear in what was transcribed (0 to 1). */
export function matchShare(tokens, heard) {
  const left = heard.map((t) => t.word.toLowerCase());
  const found = tokens.filter((t) => {
    const i = left.indexOf(t.word.toLowerCase());
    if (i >= 0) left.splice(i, 1);
    return i >= 0;
  });
  return tokens.length ? found.length / tokens.length : 0;
}

export function toSpoken(message) {
  const out = [];
  const clean = message.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/(\d),(\d{3})/g, '$1$2').replace(/[-–—/]/g, ' ');
  for (const chunk of clean.split(/\s+/).filter(Boolean)) {
    const m = chunk.match(/^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9']*)$/);
    const words = expandToken(m[2]);
    words.forEach((word, i) => out.push({ word, before: i === 0 ? m[1] : '', after: i === words.length - 1 ? m[3] : '' }));
  }
  return out;
}

export function render(tokens, replace = {}) {
  return tokens.map((t, i) => t.before + (replace[i] ?? t.word) + t.after).join(' ').replace(/\s+/g, ' ').trim();
}
