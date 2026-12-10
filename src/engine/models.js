// Loads the two neural models. Same code in the browser worker and in Node scripts.
import { KokoroTTS } from 'kokoro-js';
import { AutoProcessor, AutoTokenizer, WhisperForConditionalGeneration, Tensor } from '@huggingface/transformers';
import { createListener } from './listener.js';

export const TTS_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';
export const ASR_ID = 'onnx-community/whisper-tiny.en';

export async function loadModels({ device = 'cpu', onProgress } = {}) {
  const tts = await KokoroTTS.from_pretrained(TTS_ID, { dtype: 'q8', device, progress_callback: onProgress });
  const [processor, tokenizer, model] = await Promise.all([
    AutoProcessor.from_pretrained(ASR_ID),
    AutoTokenizer.from_pretrained(ASR_ID),
    WhisperForConditionalGeneration.from_pretrained(ASR_ID, {
      dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' }, device, progress_callback: onProgress,
    }),
  ]);
  return {
    speak: (text, voice) => tts.generate(text, { voice }),
    listener: createListener({ model, tokenizer, processor, Tensor }),
  };
}
