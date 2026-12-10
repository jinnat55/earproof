# Research notes (10 December 2026)

## Problem
Spoken messages are lost in noise, and the writer never finds out. Safety bodies already
warn about it: ISMP Canada notes that "15" is easily misheard as "50" and advises saying
digits separately ([bulletin](https://ismpcanada.ca/bulletin/strategies-for-safer-telephone-and-other-verbal-orders-in-defined-circumstances)).
Non-native listeners are hit harder in noise ([JASA 2019](https://pubs.aip.org/asa/jasa/article/145/2/EL129/994446/Error-patterns-of-native-and-non-native-listeners)).

## What already exists
| Work | What it does | What it does not do |
| --- | --- | --- |
| [BBC whisper-intelligibility-measure](https://github.com/bbc/whisper-intelligibility-measure) | Scores finished programme audio in an audio workstation | Work from text, name the rival word, or test a rewording |
| [STIPA meters](https://www.nti-audio.com/en/applications/evacuation-systems/speech-intelligibility-stipa) | Measure a room or PA system | Say anything about your wording |
| [open-tts-eval](https://github.com/inworld-ai/open-tts-eval) | Word error rate for TTS engines | Help a person write a message |

We searched Product Hunt and the web and did not find a tool that takes a written message,
shows which word turns into which other word, and verifies a rewording. A search not finding
something is not proof that it does not exist.

## Why a forced choice instead of transcription
Modern recognisers beat people in noise and lean on context, which can hide acoustic damage
([de Oliveira et al. 2026](https://arxiv.org/abs/2605.12107)). Whisper still follows human
trends better than several other recognisers ([JASA-EL](https://pubs.aip.org/asa/jel/article/5/4/045202/3344397/Evaluating-synthesized-speech-intelligibility-in)).
So we ask Whisper a closed question, sentence against sentence with one word changed, in the
spirit of rhyme tests, and we present results as warnings, not as human error rates.

## Ideas considered and dropped
- Search sounds by imitating them with your voice: current open audio models are weak at
  vocal imitation without training data and time we did not have.
- Check that numbers and negations survive translation: many existing tools.
