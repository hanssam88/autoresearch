// 마이크 → AudioWorklet → PCM16 16kHz Int16 chunk emitter.
// iOS Safari: 반드시 사용자 제스처 이후 start() 호출, 아니면 AudioContext 재개 실패.

export type AudioCapture = {
  stop: () => Promise<void>;
  stream: MediaStream;
  context: AudioContext;
};

export async function startAudioCapture(
  onChunk: (pcm: ArrayBuffer) => void,
): Promise<AudioCapture> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    },
    video: false,
  });

  const ACtor: typeof AudioContext =
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext ?? window.AudioContext;
  const context = new ACtor();
  if (context.state === "suspended") await context.resume();

  await context.audioWorklet.addModule("/pcm-worklet.js");

  const source = context.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(context, "pcm-worklet", {
    numberOfInputs: 1,
    numberOfOutputs: 0,
    channelCount: 1,
  });
  node.port.onmessage = (ev) => {
    onChunk(ev.data as ArrayBuffer);
  };
  source.connect(node);

  return {
    stream,
    context,
    async stop() {
      try {
        node.port.onmessage = null;
        source.disconnect();
        node.disconnect();
      } catch {
        /* ignore */
      }
      stream.getTracks().forEach((t) => t.stop());
      await context.close();
    },
  };
}
