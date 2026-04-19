// PCM worklet — AudioContext sampleRate(보통 44.1/48kHz) → 16kHz mono PCM16.
// public/에 두는 이유: AudioWorkletProcessor는 별도 실행 컨텍스트라 Vite 번들링 피하는 게 안전.

class PCMWorklet extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetRate = 16000;
    this.srcRate = sampleRate; // AudioWorkletGlobalScope 제공
    this.ratio = this.srcRate / this.targetRate;
    this.buf = [];
    // 대략 100ms씩 내보냄 → 1600 샘플
    this.chunkSize = 1600;
    this._acc = 0;
  }

  // 선형 다운샘플. 16kHz로 내려가면서 근사치 취함.
  _downsample(input) {
    const out = new Float32Array(Math.floor(input.length / this.ratio));
    let j = 0;
    for (let i = 0; i < out.length; i++) {
      const idx = Math.floor(i * this.ratio);
      out[j++] = input[idx];
    }
    return out;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const ch = input[0]; // mono
    if (!ch) return true;

    const down = this._downsample(ch);
    for (let i = 0; i < down.length; i++) this.buf.push(down[i]);

    while (this.buf.length >= this.chunkSize) {
      const chunk = this.buf.splice(0, this.chunkSize);
      const pcm = new Int16Array(chunk.length);
      for (let i = 0; i < chunk.length; i++) {
        const s = Math.max(-1, Math.min(1, chunk[i]));
        pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      // transferable로 복사 비용 줄임
      this.port.postMessage(pcm.buffer, [pcm.buffer]);
    }
    return true;
  }
}

registerProcessor("pcm-worklet", PCMWorklet);
