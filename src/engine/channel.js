// The noisy world between the speaker and the listener. Pure DSP on 16 kHz audio.
export const SR = 16000;

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function biquad(x, type, f0, q = 0.707) {
  const w = (2 * Math.PI * f0) / SR;
  const alpha = Math.sin(w) / (2 * q);
  const c = Math.cos(w);
  const [b0, b1, b2] = type === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [(1 + c) / 2, -(1 + c), (1 + c) / 2];
  const a0 = 1 + alpha;
  const a1 = -2 * c;
  const a2 = 1 - alpha;
  const y = new Float32Array(x.length);
  let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

export function resample(x, from, to = SR) {
  if (from === to) return Float32Array.from(x);
  let src = x;
  if (from > to) {
    // low-pass first so high sounds do not fold back as fake ones
    const k = to / from;
    const half = 24;
    const h = Array.from({ length: 2 * half + 1 }, (_, i) => {
      const n = i - half;
      const sinc = n === 0 ? k : Math.sin(Math.PI * k * n) / (Math.PI * n);
      return sinc * (0.54 + 0.46 * Math.cos((Math.PI * n) / half));
    });
    src = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) {
      let v = 0;
      for (let j = -half; j <= half; j++) v += h[j + half] * (x[i - j] ?? 0);
      src[i] = v;
    }
  }
  const out = new Float32Array(Math.floor((x.length * to) / from));
  for (let i = 0; i < out.length; i++) {
    const p = (i * from) / to;
    const j = Math.floor(p);
    out[i] = src[j] + ((src[j + 1] ?? 0) - src[j]) * (p - j);
  }
  return out;
}

/** Schroeder reverberator: a hard, echoing hall. */
export function reverb(x, rt60 = 1.1, wet = 0.45) {
  const out = new Float32Array(x.length + Math.floor(SR * 0.35));
  for (const delay of [1116, 1188, 1277, 1356]) {
    const d = Math.floor((delay * SR) / 44100) * 2;
    const g = 10 ** ((-3 * d) / (SR * rt60));
    const buf = new Float32Array(d);
    for (let i = 0; i < out.length; i++) {
      const v = buf[i % d];
      buf[i % d] = (x[i] ?? 0) + v * g;
      out[i] += v / 4;
    }
  }
  for (const d of [202, 160]) {
    const buf = new Float32Array(d);
    for (let i = 0; i < out.length; i++) {
      const b = buf[i % d];
      const v = out[i] + b * 0.5;
      buf[i % d] = v;
      out[i] = b - v * 0.5;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = (x[i] ?? 0) * (1 - wet) + out[i] * wet * 2;
  return out;
}

function noise(kind, n, random, babble) {
  const out = new Float32Array(n);
  if (kind === 'babble' && babble) {
    const start = Math.floor(random() * babble.length);
    for (let i = 0; i < n; i++) out[i] = babble[(start + i) % babble.length];
    return out;
  }
  let b0 = 0; let b1 = 0; let b2 = 0;
  for (let i = 0; i < n; i++) {
    const white = random() * 2 - 1;
    if (kind === 'pink') {
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      out[i] = b0 + b1 + b2 + white * 0.1848;
    } else out[i] = white;
  }
  return out;
}

const power = (x) => x.reduce((s, v) => s + v * v, 0) / (x.length || 1);

/** Mean power of the parts that actually contain speech, so silence does not skew the level. */
export function speechPower(x) {
  const frames = [];
  for (let i = 0; i + 320 <= x.length; i += 320) frames.push(power(x.subarray(i, i + 320)));
  const peak = Math.max(...frames, 1e-12);
  const voiced = frames.filter((p) => p > peak * 0.01);
  return voiced.reduce((s, v) => s + v, 0) / (voiced.length || 1);
}

export const SCENES = {
  quiet: { label: 'Quiet room', noise: 'white', snr: 35 },
  station: { label: 'Station hall', noise: 'babble', snr: 3, reverb: 1.2 },
  phone: { label: 'Phone call', noise: 'white', snr: 8, band: [300, 3400] },
  street: { label: 'Busy street', noise: 'pink', snr: -2 },
};

export function transmit(speech, scene, { seed = 1, babble, snr } = {}) {
  const random = rng(seed);
  let x = scene.reverb ? reverb(speech, scene.reverb) : speech;
  const pad = Math.floor(SR * 0.25);
  const out = new Float32Array(x.length + pad * 2);
  out.set(x, pad);
  const nz = noise(scene.noise, out.length, random, babble);
  const gain = Math.sqrt(speechPower(speech) / 10 ** ((snr ?? scene.snr) / 10) / (power(nz) || 1));
  for (let i = 0; i < out.length; i++) out[i] += nz[i] * gain;
  x = out;
  if (scene.band) {
    x = biquad(biquad(x, 'high', scene.band[0]), 'high', scene.band[0]);
    x = biquad(biquad(x, 'low', scene.band[1]), 'low', scene.band[1]);
  }
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
  if (peak > 0.98) for (let i = 0; i < x.length; i++) x[i] *= 0.98 / peak;
  return x;
}
