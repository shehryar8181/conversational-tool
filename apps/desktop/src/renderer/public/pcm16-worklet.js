/* global AudioWorkletProcessor, registerProcessor, sampleRate */
/**
 * AudioWorklet processor: posts Float32 mono frames to the main renderer thread.
 * Resampling / PCM16 encoding happens outside the worklet for testability.
 */
class Pcm16CaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) {
      return true;
    }
    const channel = input[0];
    if (!channel || channel.length === 0) {
      return true;
    }
    // Copy because the underlying buffer is reused by the audio thread.
    const copy = new Float32Array(channel.length);
    copy.set(channel);
    this.port.postMessage(
      {
        samples: copy,
        sampleRate: sampleRate,
      },
      [copy.buffer],
    );
    return true;
  }
}

registerProcessor('pcm16-capture-processor', Pcm16CaptureProcessor);
