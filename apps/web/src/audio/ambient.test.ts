import { expect, it } from "vite-plus/test";
import { createAmbientMix } from "./ambient";
import { harmonyAt } from "./arrangement";
import { composeStep } from "./score";

const score = (step: number) => composeStep(step, [65, 69], 8, 1, 6, 2);

it("keeps the stretched hook and current chord through builds, drops and rests", () => {
  const mix = createAmbientMix(2);
  mix.setAmbient(true);
  for (let bar = 0; bar < 48; bar++) {
    const cues = Array.from(
      { length: 16 },
      (_, p) => mix.step(bar * 16 + p, score(bar * 16 + p)).cues,
    ).flat();
    expect(cues.map((c) => c.voice)).toEqual(["open", "pad", "pulse", "pulse", "pulse"]);
    expect(cues[1]!.notes).toEqual(harmonyAt(bar, 2).pad);
  }
});
it.each([true, false])(
  "eases out of a rally, plays past the results and re-enters in phase (win %s)",
  (won) => {
    const mix = createAmbientMix(2);
    mix.step(256, score(256));
    mix.setAmbient(true);
    mix.finish(won);
    const result = Array.from({ length: 96 }, (_, i) => mix.step(257 + i, score(257 + i)));
    expect(result[0]!.energy).toBeCloseTo(0.9);
    expect(result[7]!.energy).toBe(0.2);
    expect(
      result
        .slice(8)
        .flatMap((r) => r.cues)
        .some((c) => c.voice === "brass"),
    ).toBe(won);
    expect(
      result
        .slice(48)
        .flatMap((r) => r.cues)
        .some((c) => c.voice === "pad"),
    ).toBe(true);
    mix.setAmbient(false);
    expect(mix.step(353, score(353)).energy).toBeCloseTo(0.25);
    for (let i = 354; i < 368; i++) mix.step(i, score(i));
    expect(mix.step(368, score(368)).cues).toEqual(score(368));
  },
);
it("reopens a muted pre-drop rest and cancels a win phrase on quick retry", () => {
  const mix = createAmbientMix();
  mix.step(252, score(252));
  mix.setAmbient(true);
  mix.finish(true);
  expect(
    mix
      .step(253, score(253))
      .cues.slice(0, 2)
      .map((c) => c.voice),
  ).toEqual(["open", "pad"]);
  mix.setAmbient(false);
  mix.step(254, []);
  expect(mix.step(255, []).cues).toEqual([]);
});
