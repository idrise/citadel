// A short, repeatable club kick with a falling pitch, saturated body and beater attack.
const KICK_SECONDS = 0.21;

export function renderKickDrum(sampleRate: number): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.round(KICK_SECONDS * sampleRate));
  let phase = 0;
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    const frequency = 53 + 112 * Math.exp(-time / 0.014) + 150 * Math.exp(-time / 0.0034);
    const body =
      Math.sin(phase) +
      0.32 * Math.exp(-time / 0.044) * Math.sin(2 * phase) +
      0.17 * Math.exp(-time / 0.025) * Math.sin(3 * phase);
    const beater = 0.16 * Math.exp(-time / 0.006) * Math.sin(2 * Math.PI * 1150 * time);
    const attack = Math.min(1, time / 0.0015);
    const tail = Math.min(1, (samples.length - 1 - i) / (0.025 * sampleRate));
    samples[i] = attack * tail * (0.64 * Math.tanh(1.6 * body) * Math.exp(-time / 0.073) + beater);
    phase += (2 * Math.PI * frequency) / sampleRate;
  }
  return samples;
}
