# Devpost submission text for AI OpenBuild

Copy each block into the matching Devpost field. Replace VIDEO_LINK after uploading.

## Project name

Earproof

## Elevator pitch (200 characters max)

Proofreading for ears: an AI voice says your announcement in a noisy station, an AI listener shows which words turn into other words, and safer wording is checked before it is suggested.

## About the project

### Who it is for and the problem

Anyone whose words will be heard and not read: front desks, station and venue staff, teachers, volunteers, people recording phone menus or voice messages. On the page "room 14" is perfect. In a loud hall it can arrive as "room 40", and "won't" can arrive as "will". The writer never finds out, and the cost lands on listeners, especially those using a second language or a poor line.

### What it does

- Finds the fragile words in a short message
- Speaks it with an AI voice (or records yours) and adds a station hall, phone line or busy street
- Shows word by word what got through and what it turned into
- Lets you hear the noisy audio, with a blind "what did you catch?" test
- Tries rewordings and recommends one only if it passes on noise it has not heard

### How the AI is used

- **Kokoro-82M** (text to speech) produces the speech in two voices.
- **Whisper tiny.en** is the listener. It does not transcribe freely, because a recogniser guesses fluent sentences and hides the damage. For each fragile word it scores your sentence against the same sentence with one rival word.
- Noise, echo and the phone band are ordinary signal processing. Rival words come from the CMU Pronouncing Dictionary and SUBTLEX-US frequencies.
- Everything runs in the browser with Transformers.js. No server, no API key, and no text or audio leaves the device.

**Representative input and output** (station hall): "Bus 16 won't stop at the main gate today." Output: "Bus" heard as "but" in 6 of 6 noisy plays; "won't" heard as "will" in 6 of 6; "stop", "main" and "gate" got through. Rewording "will not" passed the check on fresh noise.

### How we tested it, and what failed

Expectations were written down and committed before the evaluation ran.

- Teens and tens (fifteen/fifty): wrong choices rose from 5% in silence to 43% in heavy noise.
- Sound pairs: "place" contrasts (pin/tin) were harder than nasal ones (bat/mat), as human studies would predict, but not clearly harder than voicing.
- **Rewordings did not help on average**: of 30 fragile words, 9 better, 10 no change, 11 worse. "Say it twice" did worst and was removed afterwards (not re-tested). This is why nothing is recommended without a check.
- **A second recogniser could not confirm the flags**: at the planned noise level it heard almost nothing. In quieter noise it leaned the right way, with overlapping ranges.
- Unit tests, plus end-to-end browser runs for typed messages, recorded voice, a mismatched recording and rewording.

### Limitations and a failure case

An AI ear is not a human ear, and no listening study with people has been done. A short word in loud babble, such as "gate", can be flagged in every play although a person with context might work it out. Words with no known rival are not judged. English only, up to 30 words. The first run downloads about 160 MB and a test takes one to a few minutes on a laptop.

### What was built during the event, and AI assistance

The whole project was created on 10 December 2026, during the event, with no pre-existing project code. It was designed and coded with Claude (Anthropic), including research, code, evaluation and text. The video narration is a synthetic Kokoro voice. Open-source models, libraries and data are listed in the README with their licences.

### Team

jinnat55 (solo): direction, requirements, review, publishing and submission.

### What's next

A listening study with people, more languages, and checking whole phone menus at once.

## Built with

javascript, vite, transformers.js, onnx-runtime-web, kokoro, whisper, web-audio, web-workers, github-pages

## Try it out links

- Live app: https://jinnat55.github.io/earproof/
- Code: https://github.com/jinnat55/earproof

## Video demo link

VIDEO_LINK

## Image gallery (docs/img), with captions

1. thumbnail.png (set as thumbnail): Earproof, proofreading for ears
2. hero.png: What got through: "Gate B9" arrived as "Get B line"
3. report.png: Word by word: "won't" heard as "will" in 6 of 6 plays
4. rewording.png: A rewording is recommended only after it passes on fresh noise
5. how-it-works.png: Speak, disturb, listen, repair
6. results.png: Test results, including what did not work

## YouTube upload

Title:

    Earproof: proofreading for ears (AI OpenBuild demo)

Description:

    Earproof says your announcement with an AI voice, adds station, phone or street noise,
    and shows which words an AI listener hears as other words. It runs in the browser.
    Code: https://github.com/jinnat55/earproof
    Built for AI OpenBuild. Narration is a synthetic voice (Kokoro-82M).

Audience: not made for kids. Visibility: Public.
