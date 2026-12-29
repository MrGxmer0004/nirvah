// Turns a recording from the browser into a WAV, because Sarvam copies no voice from WebM or MP4.

const RATE = 24_000;
const MAX_SECONDS = 14.5; // Sarvam takes 15 at most

/** Mono, 16 bits, with the plain 44-byte start that our server checks. */
export function wavOf(samples: Float32Array, rate: number): Uint8Array<ArrayBuffer> {
  const wav = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(wav.buffer);
  const word = (at: number, letters: string) => [...letters].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
  word(0, "RIFF");
  view.setUint32(4, wav.length - 8, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // not compressed
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 0x7fff, true));
  return wav;
}

export async function recordingToWav(recording: Blob): Promise<Blob> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await recording.arrayBuffer());
    const seconds = Math.min(decoded.duration, MAX_SECONDS);
    // Mixes to one channel and changes the rate in one go.
    const mono = new OfflineAudioContext(1, Math.ceil(seconds * RATE), RATE);
    const source = mono.createBufferSource();
    source.buffer = decoded;
    source.connect(mono.destination);
    source.start();
    return new Blob([wavOf((await mono.startRendering()).getChannelData(0), RATE)], { type: "audio/wav" });
  } finally {
    void context.close();
  }
}
