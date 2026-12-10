import '@fontsource/barlow-semi-condensed/500.css';
import '@fontsource/barlow-semi-condensed/600.css';
import '@fontsource/barlow-semi-condensed/700.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import './style.css';
import { showBoard } from './board.js';
import { renderEvidence } from './evidence.js';
import { SCENES, SR, resample, transmit } from '../engine/channel.js';
import { toSpoken } from '../engine/text.js';
import { suggestFixes } from '../engine/fix.js';

const $ = (s) => document.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), attrs);
  el.append(...kids.filter((k) => k !== null && k !== undefined));
  return el;
};
const base = new URL('.', document.baseURI).href;

const state = { result: null, view: 'heard', fixes: {}, busy: false, recorded: null, title: '' };

/* ---------- worker ---------- */
let worker;
let jobs = 0;
const pending = new Map();
function call(payload, onProgress) {
  if (!worker) {
    worker = new Worker(new URL('../engine/worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.type === 'download') { status(data.total < 5e6 ? 'Downloading the AI models once (about 160 MB)' : `Downloading the AI models once: ${(data.loaded / 1e6).toFixed(0)} of ${(data.total / 1e6).toFixed(0)} MB`, data.total < 5e6 ? undefined : data.loaded / data.total); return; }
      const job = pending.get(data.id);
      if (!job) return;
      if (data.type === 'progress') job.onProgress(data);
      else {
        pending.delete(data.id);
        if (data.type === 'done') job.resolve(data.result);
        else job.reject(new Error(data.message));
      }
    };
    worker.onerror = (e) => {
      for (const job of pending.values()) job.reject(new Error(e.message || 'The model worker could not start.'));
      pending.clear();
      worker = undefined;
    };
  }
  const id = ++jobs;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    worker.postMessage({ ...payload, id, base });
  });
}

function status(text, share) {
  $('#status').hidden = !text;
  if (!text) return;
  $('#status-text').textContent = text;
  $('#status-bar').style.width = `${Math.round((share || 0) * 100)}%`;
}
const fail = (message) => { $('#error').hidden = !message; $('#error').textContent = message ?? ''; };

/* ---------- audio ---------- */
let ctx;
let playing;
async function play(src) {
  if (!src) return;
  ctx ??= new AudioContext();
  await ctx.resume();
  const buffer = typeof src.data === 'string'
    ? await ctx.decodeAudioData(await (await fetch(new URL(src.data, base))).arrayBuffer())
    : (() => { const b = ctx.createBuffer(1, src.data.length, src.rate); b.copyToChannel(src.data, 0); return b; })();
  try { playing?.stop(); } catch { /* already stopped */ }
  playing = ctx.createBufferSource();
  playing.buffer = buffer;
  playing.connect(ctx.destination);
  playing.start();
}
const clip = (kind, i = 0) => {
  const c = state.result?.clips?.[i];
  return c && { data: c[kind], rate: c.rate };
};

/* ---------- rendering ---------- */
const byIndex = () => new Map(state.result.words.map((w) => [w.index, w]));

function boardWords() {
  const tested = byIndex();
  return state.result.tokens.map((t, i) => {
    const w = tested.get(i);
    const swap = state.view === 'heard' && w?.level === 'high' && w.heardAs; // only flip words lost in half the plays or more
    const text = (swap ? w.heardAs : t.word) + (t.after.match(/[.,?!:]/)?.[0] ?? '');
    const level = state.view === 'heard' && w ? w.level : '';
    const label = swap ? `${t.word}, often heard as ${w.heardAs}` : w?.level === 'some' ? `${t.word}, shaky` : t.word;
    return { text, level, label };
  });
}

const LEVEL = { high: 'Often lost', some: 'Shaky', clear: 'Got through', unsure: 'Not judged' };

function summary(w) {
  const n = w.trials.length;
  if (w.level === 'unsure') return 'The AI voice or ear gets this wrong even in silence, so we do not judge your wording by it.';
  if (w.missed) return `Heard as “${w.heardAs}” in ${w.missed} of ${n} noisy plays.`;
  if (w.level === 'some') return `Never flipped, but the listener was ${Math.round(w.risk * 100)}% unsure.`;
  return `Came through in all ${n} noisy plays.`;
}

function fixView(w) {
  const fix = state.fixes[w.index];
  if (!fix) {
    if (w.level !== 'high' && w.level !== 'some') return null;
    if (!suggestFixes(state.result.tokens, w).length) {
      return h('p', { className: 'fix', textContent: 'No ready rewording for this word. Change the sentence in the box and test it again.' });
    }
    const b = h('button', { type: 'button', className: 'secondary small', textContent: 'Test safer wording' });
    b.addEventListener('click', () => repairWord(w, b));
    return b;
  }
  if (fix === 'none') return h('p', { className: 'fix', textContent: 'No ready rewording for this word. Change the sentence in the box and test it again, and show the word in writing if you can.' });
  const pct = (x) => `${Math.round(x * 100)}%`;
  const head = { helps: 'This helps', worse: 'Do not use this, it did worse', same: 'No rewording passed. The closest made no real difference' }[fix.verdict];
  const box = h('div', { className: `fix ${fix.verdict}` },
    h('p', {}, h('strong', { textContent: head }), `: “${fix.phrase}”`),
    h('p', { textContent: `Listener's doubt on fresh noise: ${pct(fix.before.risk)} before, ${pct(fix.after.risk)} after.` }),
    h('p', { className: 'tried', textContent: `Tried: ${fix.tried.map((t) => `“${t.phrase}” ${pct(t.risk)}`).join(', ')}` }));
  if (fix.verdict === 'helps') {
    const use = h('button', { type: 'button', className: 'secondary small', textContent: 'Put it in my message' });
    use.addEventListener('click', () => { $('#message').value = fix.message; $('#compose').scrollIntoView(); $('#run').focus(); });
    box.append(use);
  }
  return box;
}

function renderReport() {
  const { result } = state;
  const bad = result.words.filter((w) => w.level === 'high');
  const shaky = result.words.filter((w) => w.level === 'some');
  const names = (list) => list.map((w) => `“${w.word}”`).join(', ');
  $('#verdict').textContent = !result.words.length ? 'None of these words has a known rival, so there is nothing to test. Try a message with numbers, letters or short words.'
    : bad.length ? `In the ${SCENES[result.scene].label.toLowerCase()}, ${names(bad)} often did not get through.`
      : shaky.length ? `Mostly clear. Keep an eye on ${names(shaky)}.`
        : 'Every tested word got through. That is a good message.';
  const order = { high: 0, some: 1, unsure: 2, clear: 3 };
  $('#words').replaceChildren(...[...result.words].sort((a, b) => order[a.level] - order[b.level] || a.index - b.index).map((w) => {
    const dots = h('span', { className: 'dots' }, ...w.trials.map((t) => h('i', { className: t.heard === w.word ? 'ok' : 'miss', title: `${t.voice}: heard “${t.heard}”` })));
    dots.setAttribute('aria-hidden', 'true');
    return h('li', { className: w.level },
      h('h3', { textContent: w.word }),
      h('p', { className: 'tag', textContent: LEVEL[w.level] }),
      h('p', { className: 'what', textContent: summary(w) }),
      dots,
      fixView(w));
  }));
}

function render() {
  $('#board-title').textContent = state.title;
  showBoard($('#flaps'), boardWords());
  renderReport();
}

function show(result, title, source) {
  state.result = result;
  state.title = title;
  state.fixes = { ...result.fixes };
  $('#source').textContent = source;
  for (const b of document.querySelectorAll('.play')) b.disabled = !result.clips?.length;
  render();
}

/* ---------- actions ---------- */
const scene = () => document.querySelector('input[name=scene]:checked').value;
const setBusy = (busy) => {
  state.busy = busy;
  for (const el of document.querySelectorAll('#run, #record, #words button, #examples button')) el.disabled = busy;
};
const stepText = (p) => (p.step === 'speak' ? `Speaking your message, voice ${p.done + 1} of ${p.total}`
  : p.step === 'listen' ? `Listening through the noise, play ${p.done + 1} of ${p.total}`
    : p.step === 'try' ? `Trying rewording ${p.done + 1}` : p.step === 'check' ? 'Checking the best one on fresh noise' : 'Done');

async function run(message, recording) {
  if (state.busy) return;
  if (!message.trim()) { fail('Type a message first.'); return; }
  if (toSpoken(message).length > 30) { fail('Keep it to 30 spoken words. Test long notices one sentence at a time.'); return; }
  fail();
  setBusy(true);
  status('Getting the models ready. The first time takes a few minutes on a slow connection.', 0);
  try {
    const result = await call({ type: 'analyze', message, scene: scene(), recording }, (p) => status(stepText(p), p.done / p.total));
    result.fromRecording = Boolean(recording);
    state.view = 'heard';
    syncSwitch();
    setBusy(false);
    show(result, 'Your message', recording ? 'Your voice, tested just now on this device' : 'Tested just now on this device');
    document.querySelector('.hero .rig').scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (e) {
    if (e.message.startsWith('RECORDING_MISMATCH')) {
      const got = e.message.slice('RECORDING_MISMATCH '.length).trim();
      fail(`That recording does not sound like the message${got ? ` (the listener wrote “${got}”)` : ''}. Read it exactly as written, close to the microphone, and try again.`);
    } else fail(`The test could not finish: ${e.message}. Check your connection and try again, or open the recorded examples above.`);
  } finally {
    status();
    setBusy(false);
  }
}

async function repairWord(word, button) {
  if (state.busy) return;
  fail();
  setBusy(true);
  button.textContent = 'Testing';
  const target = state.result;
  try {
    const fix = await call({ type: 'repair', result: { ...target, clips: [] }, index: word.index, fromRecording: target.fromRecording }, (p) => status(stepText(p), p.done / p.total));
    if (state.result === target) state.fixes[word.index] = fix ?? 'none';
  } catch (e) {
    fail(`Could not test a rewording: ${e.message}`);
  } finally {
    status();
    setBusy(false);
    renderReport();
  }
}

let recorder;
async function toggleRecording() {
  const button = $('#record');
  if (recorder?.state === 'recording') { recorder.stop(); return; }
  fail();
  const message = $('#message').value;
  if (!message.trim()) { fail('Type the message first, then read it aloud.'); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      button.textContent = 'Use my own voice';
      try {
        ctx ??= new AudioContext();
        const audio = await ctx.decodeAudioData(await new Blob(chunks).arrayBuffer());
        if (audio.duration < 0.8) { fail('That recording was too short. Read the whole message, then press stop.'); return; }
        await run(message, resample(audio.getChannelData(0), audio.sampleRate, SR));
      } catch { fail('The recording could not be read. Try again.'); }
    };
    recorder.start();
    button.textContent = 'Stop and test';
    setTimeout(() => { if (recorder.state === 'recording') recorder.stop(); }, 20000);
  } catch {
    fail('No microphone access. Allow it in your browser, or use the AI voices with “Test this message”.');
  }
}

function syncSwitch() {
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-checked', String(b.dataset.view === state.view));
}

/* ---------- examples ---------- */
let examples = [];
async function openExample(i) {
  const ex = examples[i];
  try {
    const result = await (await fetch(new URL(`examples/${ex.id}.json`, base))).json();
    show(result, ex.title, `Recorded result from the real models, ${SCENES[result.scene].label.toLowerCase()}`);
    for (const [j, b] of [...$('#examples').children].entries()) b.setAttribute('aria-pressed', String(i === j));
  } catch { fail('The recorded example could not be loaded. Reload the page.'); }
}

let blindExample;
async function blindPlay() {
  // a recorded clip the visitor has not been looking at
  const pick = examples.filter((e) => e.title !== state.title);
  blindExample ??= pick[Math.floor(Math.random() * pick.length)];
  if (!blindExample) return;
  $('#blind-out').textContent = '';
  await play({ data: `examples/${blindExample.id}-0-noisy.wav` });
}

/* ---------- start ---------- */
$('#scenes').append(...Object.entries(SCENES).filter(([k]) => k !== 'quiet').map(([key, s], i) =>
  h('label', {}, h('input', { type: 'radio', name: 'scene', value: key, checked: i === 0 }), h('span', { textContent: s.label }))));
$('#form').addEventListener('submit', (e) => { e.preventDefault(); run($('#message').value); });
$('#record').addEventListener('click', toggleRecording);
for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => { state.view = b.dataset.view; syncSwitch(); showBoard($('#flaps'), boardWords()); });
for (const b of document.querySelectorAll('.play')) b.addEventListener('click', () => play(clip(b.dataset.play)).catch(() => fail('This browser could not play the clip.')));
$('#blind-play').addEventListener('click', () => blindPlay().catch(() => fail('This browser could not play the clip.')));
$('#blind-check').addEventListener('click', () => {
  if (!blindExample) { $('#blind-out').textContent = 'Play the hidden message first.'; return; }
  const said = toSpoken(blindExample.message).map((t) => t.word.toLowerCase());
  const typed = new Set(toSpoken($('#blind-input').value).map((t) => t.word.toLowerCase()));
  const got = said.filter((w) => typed.has(w)).length;
  $('#blind-out').textContent = `It said: “${blindExample.message}” You caught ${got} of ${said.length} words.`;
  blindExample = undefined;
});

const board = $('.board');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches && matchMedia('(hover: hover)').matches) {
  $('.rig').addEventListener('pointermove', (e) => {
    const r = board.getBoundingClientRect();
    board.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 4}deg`);
    board.style.setProperty('--rx', `${3 - ((e.clientY - r.top) / r.height - 0.5) * 4}deg`);
  });
}

renderEvidence($('#ev-tables'));
examples = await (await fetch(new URL('examples/index.json', base))).json();
$('#examples').append(...examples.map((ex, i) => {
  const b = h('button', { type: 'button', textContent: ex.title });
  b.addEventListener('click', () => openExample(i));
  return b;
}));
await openExample(0);
