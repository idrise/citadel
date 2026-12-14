import * as Tone from "tone";

// A compressor can pass a fast attack before its gain catches up. Keep the
// ordinary mix linear, then round only those peaks near full scale.
export function peakCurve(sample: number) {
  const excess = Math.abs(sample) - 0.75;
  if (excess <= 0) return sample;
  return Math.sign(sample) * (0.75 + 0.18 * Math.tanh(excess / 0.18));
}

export function createMaster(context: Tone.BaseContext, output: Tone.InputNode) {
  const ceiling = new Tone.WaveShaper({ context, mapping: peakCurve, length: 2049 }).connect(
    output,
  );
  const limiter = new Tone.Limiter({ context, threshold: -3 }).connect(ceiling);
  return {
    input: limiter,
    dispose() {
      limiter.dispose();
      ceiling.dispose();
    },
  };
}
