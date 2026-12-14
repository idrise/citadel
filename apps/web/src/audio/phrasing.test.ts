import { expect, it } from "vite-plus/test";
import { barFeel, isHomeBar, melodyAt } from "./phrasing";
import { composeStep } from "./score";
import { harmonyAt } from "./arrangement";
it("keeps the rising fifth, octave and 3+3+2 metre across the returning two-bar hook", () => {
  for (const variant of [0, 1, 2, 3])
    for (const start of [4, 8, 16, 24, 32, 40, 48, 56])
      for (const bar of [start, start + 1]) {
        expect(isHomeBar(bar)).toBe(true);
        const attacks = Array.from({ length: 16 }, (_, p) =>
          composeStep(bar * 16 + p, [], 0, 0, 1, variant)
            .filter((c) => c.voice === "lead")
            .map((c) => [p, c.note]),
        ).flat();
        expect(attacks.map(([p]) => p)).toEqual([0, 3, 6, 8, 11, 14]);
        expect(attacks.slice(0, 3)).toEqual([
          [0, 62],
          [3, 69],
          [6, 74],
        ]);
        expect(attacks[3]![1]).toBe(bar % 2 === 0 ? 72 : harmonyAt(bar, variant).scale[6]);
      }
});
it("holds chords for two bars, with D over every bass and a seeded journey home", () => {
  const paths = new Set<string>();
  for (const variant of [0, 1, 2, 3]) {
    const roots = [];
    for (let bar = 0; bar < 64; bar += 2) {
      const chord = harmonyAt(bar, variant);
      expect(harmonyAt(bar + 1, variant)).toEqual(chord);
      expect(chord.pad.map((n) => n % 12)).toContain(2);
      if (bar % 8 === 0) expect(chord.bass).toBe(38);
      roots.push(chord.bass);
    }
    paths.add(roots.join(","));
  }
  expect(paths.size).toBe(4);
});
it("moves the stereo image independently of the seven-bar filter swell", () => {
  const a = barFeel(0);
  expect(barFeel(7).brightness).toBeCloseTo(a.brightness);
  expect(barFeel(7).pan).not.toBeCloseTo(a.pan);
  expect(barFeel(11).pan).toBeCloseTo(a.pan);
  expect(barFeel(11).brightness).not.toBeCloseTo(a.brightness);
});
it("keeps departures between returns while colouring every neighbouring bar differently", () => {
  for (const variant of [0, 1, 2, 3]) {
    const departures = Array.from({ length: 6 }, (_, i) => melodyAt(10 + i, variant));
    expect(new Set(departures.map((t) => JSON.stringify(t))).size).toBeGreaterThanOrEqual(4);
    const feels = Array.from({ length: 8 }, (_, i) => barFeel(16 + i, variant));
    expect(new Set(feels.map((f) => JSON.stringify(f))).size).toBe(8);
    for (const feel of feels) {
      expect(feel.echo).toBeGreaterThanOrEqual(0.1);
      expect(feel.echo).toBeLessThanOrEqual(0.35);
      expect(Math.abs(feel.pan)).toBeLessThanOrEqual(0.2);
    }
  }
});
it("adds a few quiet chord-aware harmonies under the one-ball home melody", () => {
  const cues = Array.from({ length: 32 }, (_, i) => composeStep(64 + i, [], 0, 0, 1)).flat(),
    harmonies = cues.filter((c) => c.voice === "harmony");
  expect(harmonies.length).toBeGreaterThan(0);
  expect(harmonies.length).toBeLessThan(cues.filter((c) => c.voice === "lead").length);
  expect(harmonies.every((c) => c.velocity <= 0.3)).toBe(true);
});
it("bounds added voices and never duplicates a monophonic instrument at the same audio step", () => {
  for (const variant of [0, 1, 2, 3])
    for (const balls of [1, 2, 3, 4, 16])
      for (let step = 0; step < 768; step++) {
        const cues = composeStep(step, [62, 65, 69], 16, 1, balls, variant);
        for (const voice of ["hat", "mutedHat", "snare", "bass", "sub", "arp"])
          expect(cues.filter((c) => c.voice === voice).length).toBeLessThanOrEqual(1);
        for (const cue of cues) {
          expect(cue.velocity).toBeGreaterThanOrEqual(0);
          expect(cue.velocity).toBeLessThanOrEqual(1);
          if (cue.echo !== undefined) expect(cue.echo).toBeLessThanOrEqual(0.35);
        }
      }
});

it("doubles the hook's spacing after each drop while the five-note pulse keeps time", () => {
  for (const bar of [26, 30, 50, 54]) {
    const events = Array.from({ length: 16 }, (_, i) => composeStep(bar * 16 + i, [], 0, 0, 4));
    const positions = (voice: string) =>
      events.flatMap((cs, i) => (cs.some((c) => c.voice === voice) ? [i] : []));
    expect(positions("lead")).toEqual([0, 6, 12]);
    expect(positions("pulse")).toEqual([1, 5, 9, 13]);
    expect(positions("arp")).toEqual([4]);
  }
});
