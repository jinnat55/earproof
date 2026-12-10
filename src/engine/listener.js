// The AI listener. Instead of asking "what did you hear?" (which a language model
// answers by guessing a fluent sentence), we ask a closed question: given this noisy
// audio, how likely is the sentence as written, compared with the same sentence with
// ONE word swapped for a rival? This is a machine version of a rhyme test.
const SOT = 50257; // <|startoftranscript|> in whisper-*.en
const NOTS = 50362; // <|notimestamps|>
const EOT = 50256;

export function createListener({ model, tokenizer, processor, Tensor }) {
  async function encode(audio) {
    const { input_features } = await processor(audio);
    const session = model.sessions.model;
    const out = await session.run({ input_features: input_features.ort_tensor ?? input_features });
    return new Tensor(out.last_hidden_state);
  }

  const ids = (text) => Array.from(tokenizer(` ${text}`, { add_special_tokens: false }).input_ids.data, Number);

  /** log P(sentence | audio) for every sentence */
  async function score(encoded, sentences, batch = 8) {
    const out = [];
    for (let s = 0; s < sentences.length; s += batch) {
      const seqs = sentences.slice(s, s + batch).map((t) => [SOT, NOTS, ...ids(t), EOT]);
      const L = Math.max(...seqs.map((q) => q.length)) - 1;
      const B = seqs.length;
      const dec = new BigInt64Array(B * L).fill(BigInt(EOT));
      seqs.forEach((q, b) => q.slice(0, -1).forEach((id, i) => { dec[b * L + i] = BigInt(id); }));
      const [, T, H] = encoded.dims;
      const enc = new Float32Array(B * T * H);
      for (let b = 0; b < B; b++) enc.set(encoded.data, b * T * H);
      const { logits } = await model.forward({
        input_features: undefined,
        encoder_outputs: new Tensor('float32', enc, [B, T, H]),
        decoder_input_ids: new Tensor('int64', dec, [B, L]),
      });
      const V = logits.dims[2];
      const d = logits.data;
      seqs.forEach((q, b) => {
        let lp = 0;
        for (let i = 1; i < q.length - 1; i++) { // from the position that predicts the first word
          const off = (b * L + i) * V;
          let max = -Infinity;
          for (let k = 0; k < V; k++) if (d[off + k] > max) max = d[off + k];
          let z = 0;
          for (let k = 0; k < V; k++) z += Math.exp(d[off + k] - max);
          lp += d[off + q[i + 1]] - max - Math.log(z);
        }
        out.push(lp);
      });
    }
    return out;
  }

  async function transcribe(audio) {
    const { input_features } = await processor(audio);
    const gen = await model.generate({ input_features, max_new_tokens: 80 });
    return tokenizer.batch_decode(gen, { skip_special_tokens: true })[0].trim();
  }

  return { encode, score, transcribe };
}
