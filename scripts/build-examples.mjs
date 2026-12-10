// Records real analyses so a visitor sees results at once, without downloading models.
import { writeFileSync } from 'node:fs';
import { nodeDeps } from './node-deps.mjs';
import { analyze } from '../src/engine/analyze.js';
import { repair } from '../src/engine/fix.js';
import { writeWav } from './wav.mjs';

const EXAMPLES = [
  { id: 'gate', title: 'Airport gate', scene: 'station', message: "Gate B9 closes at 15 past. You can't park here." },
  { id: 'bus', title: 'Bus stop', scene: 'station', message: "Bus 16 won't stop at the main gate today." },
  { id: 'room', title: 'Phone message', scene: 'phone', message: 'Collect your badge from room 14, not room 40.' },
];
const deps = await nodeDeps();
const index = [];
// `npm run examples -- bus` re-records only that one
const only = process.argv.slice(2);
for (const ex of EXAMPLES) {
  index.push({ id: ex.id, title: ex.title, scene: ex.scene, message: ex.message });
  if (only.length && !only.includes(ex.id)) continue;
  const result = await analyze(ex.message, deps, { scene: ex.scene, keepAudio: true });
  result.clips.forEach((c, i) => {
    writeWav(`public/examples/${ex.id}-${i}-noisy.wav`, c.audio);
    writeWav(`public/examples/${ex.id}-${i}-clean.wav`, c.clean);
  });
  result.clips = result.clips.map((c, i) => ({ voice: c.voice, noisy: `examples/${ex.id}-${i}-noisy.wav`, clean: `examples/${ex.id}-${i}-clean.wav` }));
  result.fixes = {};
  for (const w of result.words.filter((x) => x.level === 'high' || x.level === 'some')) {
    const fix = await repair(ex.message, result, w, deps);
    if (fix) result.fixes[w.index] = fix;
  }
  writeFileSync(`public/examples/${ex.id}.json`, JSON.stringify(result));
  console.log(ex.id, result.words.map((w) => `${w.word}:${w.level}:${w.heardAs ?? ''}`).join(' '), Object.values(result.fixes).map((f) => `${f.phrase} ${f.before.risk.toFixed(2)}>${f.after.risk.toFixed(2)} ${f.verdict}`));
}
writeFileSync('public/examples/index.json', JSON.stringify(index));
