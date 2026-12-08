import { expect, it } from "vite-plus/test";
import { renderKickDrum } from "./kick-drum";

function rms(samples: Float32Array) {
  return Math.sqrt(samples.reduce((sum, sample) => sum + sample ** 2, 0) / samples.length);
}

it.each([44100, 48000])(
  "renders a repeatable, bounded kick with a falling pitch at %i Hz",
  (rate) => {
    const samples = renderKickDrum(rate);
    expect(samples).toEqual(renderKickDrum(rate));
    expect(samples).toHaveLength(Math.round(rate * 0.21));
    expect(samples[0]).toBe(0);
    expect(Math.abs(samples.at(-1)!)).toBe(0);
    expect(samples.every((sample) => Number.isFinite(sample) && Math.abs(sample) < 1)).toBe(true);
    const window = (start: number, end: number) =>
      samples.slice(Math.round(start * rate), Math.round(end * rate));
    const crossings = (buffer: Float32Array) =>
      buffer.reduce(
        (count, sample, index) => count + Number(sample > 0 && buffer[index - 1]! <= 0),
        0,
      );
    expect(crossings(window(0, 0.05))).toBeGreaterThan(crossings(window(0.09, 0.14)));
    expect(rms(window(0.005, 0.05))).toBeGreaterThan(0.3);
    expect(rms(window(0.18, 0.21))).toBeLessThan(0.04);
  },
);
