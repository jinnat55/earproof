// Runs the models off the main thread so the page never freezes.
import { env } from '@huggingface/transformers';
import { loadModels } from './models.js';
import { analyze } from './analyze.js';
import { repair } from './fix.js';
import { SR } from './channel.js';
import lexicon from '../data/lexicon.json';

env.allowLocalModels = false;

let ready;
let base;

function load() {
  ready ??= (async () => {
    env.backends.onnx.wasm.wasmPaths = new URL('ort/', base).href;
    const files = new Map();
    const deps = await loadModels({
      device: 'wasm',
      onProgress: (p) => {
        if (p.status !== 'progress') return;
        files.set(p.file, [p.loaded, p.total]);
        const [loaded, total] = [...files.values()].reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
        postMessage({ type: 'download', loaded, total });
      },
    });
    deps.lexicon = lexicon;
    const wav = await (await fetch(new URL('babble.wav', base))).arrayBuffer();
    deps.babble = Float32Array.from(new Int16Array(wav, 44), (v) => v / 32767);
    return deps;
  })().catch((e) => { ready = undefined; throw e; });
  return ready;
}

onmessage = async ({ data }) => {
  const { id, type } = data;
  base = data.base ?? base;
  const onProgress = (p) => postMessage({ type: 'progress', id, ...p });
  try {
    const deps = await load();
    let result;
    if (type === 'analyze') {
      result = await analyze(data.message, { ...deps, recording: data.recording }, { scene: data.scene, keepAudio: true, onProgress });
      result.clips = result.clips.map((c) => ({ voice: c.voice, noisy: c.audio, clean: c.clean, rate: SR }));
    } else if (type === 'repair') {
      // rewordings are always spoken by the AI voices, so they compare like with like
      let basis = data.result;
      if (data.fromRecording) basis = await analyze(data.result.message, deps, { scene: data.result.scene, onProgress });
      const word = basis.words.find((w) => w.index === data.index);
      result = await repair(basis.message, basis, word, deps, { onProgress });
    }
    postMessage({ type: 'done', id, result });
  } catch (error) {
    console.error(error);
    postMessage({ type: 'error', id, message: String(error?.message ?? error) });
  }
};
