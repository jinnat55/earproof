// How easily one English sound is taken for another in noise, 0..1.
// The ordering follows Miller & Nicely (1955): place of articulation is lost first,
// voicing and nasality survive much longer. The numbers are our own heuristic and
// only decide WHICH rival words get tested; the verdict comes from the AI listener.
const C = {
  P: ['stop', 'lab', 0], B: ['stop', 'lab', 1], T: ['stop', 'alv', 0], D: ['stop', 'alv', 1], K: ['stop', 'vel', 0], G: ['stop', 'vel', 1],
  F: ['fric', 'lab', 0], V: ['fric', 'lab', 1], TH: ['fric', 'den', 0], DH: ['fric', 'den', 1], S: ['fric', 'alv', 0], Z: ['fric', 'alv', 1],
  SH: ['fric', 'pal', 0], ZH: ['fric', 'pal', 1], HH: ['fric', 'glo', 0], CH: ['affr', 'pal', 0], JH: ['affr', 'pal', 1],
  M: ['nas', 'lab', 1], N: ['nas', 'alv', 1], NG: ['nas', 'vel', 1],
  L: ['appr', 'alv', 1], R: ['appr', 'pal', 1], W: ['appr', 'lab', 1], Y: ['appr', 'pal2', 1],
};
const VOWEL_PAIRS = {
  'IH IY': 0.8, 'EH IH': 0.7, 'AE EH': 0.7, 'AA AH': 0.6, 'AA AO': 0.8, 'UH UW': 0.6, 'AH UH': 0.4, 'AH EH': 0.4,
  'AO OW': 0.6, 'EY IY': 0.4, 'EH EY': 0.5, 'AY OY': 0.4, 'AA AE': 0.5, 'AH IH': 0.4, 'AA AY': 0.4, 'AW OW': 0.4,
};
export const WEAK = { T: 0.7, D: 0.65, HH: 0.5, N: 0.4, S: 0.4, L: 0.4 };

export function substitutionWeight(a, b) {
  if (a === b) return 0;
  const x = C[a];
  const y = C[b];
  if (!x && !y) return VOWEL_PAIRS[[a, b].sort().join(' ')] ?? 0.1;
  if (!x || !y) return 0;
  const [m1, p1, v1] = x;
  const [m2, p2, v2] = y;
  if (m1 === m2 && v1 === v2) return m1 === 'appr' ? 0.4 : 1.0; // only place differs
  if (m1 === m2 && p1 === p2) return 0.45; // only voicing differs
  if (p1 === p2 && v1 === v2) return 0.4; // only manner differs
  if ((a === 'F' && b === 'TH') || (a === 'TH' && b === 'F')) return 1.0;
  return 0.1;
}
