import { readFileSync, existsSync } from 'node:fs';
import { loadModels } from '../src/engine/models.js';
import { readWav } from './wav.mjs';

export async function nodeDeps() {
  const deps = await loadModels({ device: 'cpu' });
  deps.lexicon = JSON.parse(readFileSync('src/data/lexicon.json', 'utf8'));
  if (existsSync('public/babble.wav')) deps.babble = readWav('public/babble.wav');
  return deps;
}
