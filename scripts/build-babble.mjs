// A crowd murmur made from six synthetic voices talking over each other.
import { loadModels } from '../src/engine/models.js';
import { resample, SR } from '../src/engine/channel.js';
import { writeWav } from './wav.mjs';

const LINES = [
  ['af_bella', 'We were going to visit my sister but the weather turned and nobody wanted to drive all that way.'],
  ['am_adam', 'The report is nearly finished, I only need the figures from the second quarter before Monday.'],
  ['bf_isabella', 'Could you hold this for a moment while I look for my glasses somewhere in this bag.'],
  ['bm_george', 'They have changed the menu again and the soup I liked has completely disappeared.'],
  ['af_nicole', 'If the children get home early tell them there is fruit on the kitchen table.'],
  ['am_puck', 'I thought the film was far too long although the music was rather wonderful.'],
];
const { speak } = await loadModels();
const len = SR * 8;
const mix = new Float32Array(len);
for (const [i, [voice, text]] of LINES.entries()) {
  const r = await speak(text, voice);
  const s = resample(r.audio, r.sampling_rate, SR);
  for (let j = 0; j < len; j++) mix[j] += s[(j + i * 9000) % s.length];
}
const peak = mix.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
writeWav('public/babble.wav', mix.map((v) => (v * 0.9) / peak));
console.log('babble written');
