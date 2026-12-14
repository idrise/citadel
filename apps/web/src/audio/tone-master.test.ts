import { expect, it } from "vite-plus/test";
import { peakCurve } from "./tone-master";

it("leaves quiet and normal playback alone and rounds overshoots symmetrically", () => {
  for (let i = 0; i <= 2000; i++) {
    const sample = i / 1000;
    const shaped = peakCurve(sample);
    if (sample <= 0.75) expect(shaped).toBe(sample);
    expect(peakCurve(-sample)).toBe(-shaped);
    expect(shaped).toBeLessThan(0.93);
    expect(shaped).toBeGreaterThanOrEqual(peakCurve(sample - 0.001));
  }
});
