# Earproof

**Spellcheck reads your message. Nobody checks how it will be heard.**

**Live app: https://jinnat55.github.io/earproof/**

Earproof is "proofreading for ears". Type a short announcement or voice instruction. An AI voice says it, signal processing buries it in a station hall, a phone line or a busy street, and an AI listener reports **which word turns into which other word**. Then it tries rewordings and recommends one only if it passes a check on fresh noise.

Everything runs in your browser. No account, no API key, and your text and voice never leave your device.

![Earproof testing a message](docs/img/hero.png)

## The problem

"Room fourteen" becomes "room forty". "Can't" becomes "can". The person writing the notice never finds out, because on the page the message is perfect. The people hit hardest listen in a second language, on a poor line, or in a loud place.

It is for anyone whose words will be heard and not read: front desks, station and venue staff, teachers, volunteers, and people recording voice messages or phone menus.

## What it does

- Picks the fragile words in your message (numbers, letters, negations, words with close sound neighbours).
- Plays the message through a chosen scene: station hall, phone call or busy street.
- Marks each word **Often lost**, **Shaky**, **Got through** or **Not judged**, and names what it was heard as.
- Lets you hear the noisy version yourself, and play a blind "what did you catch?" test.
- Tests rewordings such as "fifteen, that is one five" or "B as in Bravo".
- Can test your own voice instead of the AI voice. A recording that does not match the text is rejected.
- Opens with recorded examples, so you can see results before downloading any model.

![The word-by-word report](docs/img/report.png)

## How the AI is used

| Part | Model | Role |
| --- | --- | --- |
| Speaker | [Kokoro-82M](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) (q8) | Says the message in two voices |
| Listener | [Whisper tiny.en](https://huggingface.co/onnx-community/whisper-tiny.en) | Scores forced choices, word by word |

```mermaid
flowchart LR
  T[Your message] --> P[Find fragile words and rivals<br/>CMU dictionary + word frequency]
  T --> K[Kokoro voice<br/>or your recording]
  K --> C[Noise, echo, phone band<br/>plain signal processing]
  C --> W[Whisper listener<br/>sentence vs one-word swap]
  P --> W
  W --> R[Report per word]
  R --> F[Rewordings] --> K
```

**Why not just transcribe?** A speech recogniser guesses fluent sentences from context, which hides the damage. Earproof asks a closed question instead: given this audio, how likely is the sentence as written, compared with the same sentence with one word swapped (fifteen for fifty)? A pass in silence runs first, so a word the model gets wrong anyway is not blamed on your wording.

### Example

Input, station hall: `Bus 16 won't stop at the main gate today.`

| Word | Result |
| --- | --- |
| Bus | Often lost, heard as "but" in 6 of 6 noisy plays |
| won't | Often lost, heard as "will" in 6 of 6 |
| sixteen | Shaky, never flipped but 27% unsure |
| stop, main, gate | Got through |

## What we tested, including what failed

Hypotheses were written down in [eval/PREREGISTRATION.md](eval/PREREGISTRATION.md) and committed before the evaluation ran. Raw outputs are in [eval/](eval/).

**H1: does the listener confuse sounds the way people do? Partly.** People in white noise lose place of articulation long before voicing or nasality (Miller & Nicely, 1955). Share of wrong choices:

| Pair type | Silence | 6 dB | 0 dB | -6 dB |
| --- | --- | --- | --- | --- |
| Place (pin/tin) | 0% | 11% | 33% | 44% |
| Voicing (pin/bin) | 3% | 14% | 25% | 42% |
| Nasality (bat/mat) | 0% | 1% | 12% | 32% |
| Teens and tens | 5% | 8% | 14% | 43% |

Place was clearly harder than nasality. It was not clearly harder than voicing.

**H2: do teens and tens get worse in noise? Yes**, from 5% to 43%.

**H3: do the rewordings help? No, not on average.** On 30 fragile words from 12 messages: 9 better, 10 no real change, 11 worse (mean doubt 60% before, 66% after). "Say the word twice" was the weakest option (4 better, 8 worse out of 19), so we removed it. That change was made after seeing the results and has not been re-tested. The practical lesson is built into the product: **never trust a rewording that was not checked**.

**H4: does an unrelated recogniser agree? Not confirmed.**

| Second recogniser | Missed words we called fragile | Missed words we called clear |
| --- | --- | --- |
| Moonshine tiny, planned | 88% | 98% |
| Moonshine base, added later | 93% | 98% |
| Moonshine base, 12 dB noise, added later | 76% | 64% |

The follow-up script is [eval/followup.mjs](eval/followup.mjs). At the planned noise level the second recogniser heard almost nothing, so the test could not separate the groups. In quieter noise the direction is as expected, but the ranges overlap.

**One change after preregistration:** the thresholds that turn scores into labels were adjusted before the evaluation ran (see git history). Three of the 12 H3/H4 messages had also been used while building.

**Software checks:** `npm test` covers number reading, rival selection, noise mixing, scoring and the recording check. The built app was run end to end in headless Chromium with a typed message, a recorded voice, a mismatched recording and the rewording button.

## Limitations

- **An AI ear is not a human ear.** No listening study with people has been done. Read results as "look at this word", never as the share of people who will mishear.
- **Failure case:** short words alone, such as "gate" in loud babble, can be flagged in every play even when a person with context would work them out.
- A word with no known rival is not tested, and the tool cannot judge it.
- English only. Messages up to 30 spoken words.
- The first run downloads about 160 MB and a test takes one to a few minutes on a laptop CPU.

## Run it

```bash
npm ci
npm run dev       # local app
npm test          # unit tests
npm run build     # static site in dist/
npm run eval      # re-run the evaluation (about 45 minutes on 2 CPU cores)
npm run examples  # re-record the built-in examples
```

The live site at https://jinnat55.github.io/earproof/ is the built `dist/` folder published on the `gh-pages` branch. GitHub Actions runs the tests and a build on every push to `main`.

## Built with

- [Transformers.js](https://github.com/huggingface/transformers.js) (Apache-2.0) and ONNX Runtime Web (MIT)
- [kokoro-js](https://github.com/hexgrad/kokoro) (Apache-2.0), whose phonemizer includes eSpeak NG (GPL-3.0)
- Kokoro-82M weights (Apache-2.0), Whisper tiny.en (MIT), Moonshine for evaluation only (MIT)
- [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict) and [SUBTLEX-US](https://www.ugent.be/pp/experimentele-psychologie/en/research/documents/subtlexus) word frequencies
- Barlow Semi Condensed and Atkinson Hyperlegible fonts (OFL)
- Vite

Prior work and why this is different: [docs/RESEARCH.md](docs/RESEARCH.md).

## AI assistance and team

Earproof was designed and coded with **Claude** (Anthropic), including research, code, evaluation scripts, text and the demo video voice (synthesised with Kokoro). It was built from scratch on 10 December 2026, during the event, with no pre-existing project code.

Team: **jinnat55** (solo): direction, requirements, review, publishing and submission.

## Licence

MIT for the code in this repository. Third-party components keep their own licences.
