// Records whatever reaches `input` as raw stereo PCM and hands it back as a
// 16-bit WAV, so the download is lossless and identical in every browser.

const TAP_SOURCE = `registerProcessor("performance-tap", class extends AudioWorkletProcessor {
  process(inputs) {
    const channels = inputs[0];
    if (channels.length === 2) this.port.postMessage([channels[0].slice(), channels[1].slice()]);
    return true;
  }
});`;

// A worklet name can only be registered once per AudioContext.
const tapLoaded = new WeakMap<BaseAudioContext, Promise<void>>();

function loadTap(ctx: BaseAudioContext): Promise<void> {
  let loading = tapLoaded.get(ctx);
  if (!loading) {
    const url = URL.createObjectURL(new Blob([TAP_SOURCE], { type: "text/javascript" }));
    loading = ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
    tapLoaded.set(ctx, loading);
  }
  return loading;
}

export interface PerformanceRecorder {
  // false pauses the tape: audio arriving meanwhile is dropped, not recorded as silence.
  setRunning: (running: boolean) => void;
  // Returns the WAV, or null when nothing was captured.
  stop: () => Blob | null;
}

export async function startRecorder(
  ctx: AudioContext,
  input: AudioNode,
  onSeconds: (seconds: number) => void
): Promise<PerformanceRecorder> {
  await loadTap(ctx);
  const tap = new AudioWorkletNode(ctx, "performance-tap", {
    channelCount: 2,
    channelCountMode: "explicit",
  });
  const chunks: Float32Array[][] = [];
  let frames = 0;
  let running = false;
  let lastSecond = 0;

  tap.port.onmessage = (e: MessageEvent<Float32Array[]>) => {
    if (!running) return;
    chunks.push(e.data);
    frames += e.data[0].length;
    const second = Math.floor(frames / ctx.sampleRate);
    if (second !== lastSecond) onSeconds((lastSecond = second));
  };
  input.connect(tap);
  // The tap outputs silence; connecting it keeps every browser pulling audio through it.
  tap.connect(ctx.destination);

  return {
    setRunning: (r) => {
      running = r;
    },
    stop: () => {
      running = false;
      input.disconnect(tap);
      tap.disconnect();
      tap.port.close();
      return frames ? encodeWav(chunks, frames, ctx.sampleRate) : null;
    },
  };
}

export function encodeWav(chunks: Float32Array[][], frames: number, sampleRate: number): Blob {
  const view = new DataView(new ArrayBuffer(44 + frames * 4));
  const text = (offset: number, s: string) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + frames * 4, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 2, true); // stereo
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true); // bytes per second
  view.setUint16(32, 4, true); // bytes per frame
  view.setUint16(34, 16, true); // bits per sample
  text(36, "data");
  view.setUint32(40, frames * 4, true);

  let offset = 44;
  for (const [left, right] of chunks) {
    for (let i = 0; i < left.length; i++) {
      for (const sample of [left[i], right[i]]) {
        const s = Math.max(-1, Math.min(1, sample));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        offset += 2;
      }
    }
  }
  return new Blob([view], { type: "audio/wav" });
}
