import { expect, it } from "vite-plus/test";
import { arrangementAt, harmonyAt } from "./arrangement";
import { createMusicDirector } from "./director";
import { phraseFillAt } from "./phrase-fills";
import { isHomeBar, melodyAt } from "./phrasing";
import { composeStep } from "./score";

const barSteps = (bar: number) => Array.from({ length: 16 }, (_, position) => bar * 16 + position);

it("varies the actual director's fills with the full seed even when the four harmony variants match", () => {
  const wrap = (seed: number) => {
    const director = createMusicDirector(0, seed);
    return [3, 7, 11, 15, 19, 23].flatMap((bar) =>
      barSteps(bar).map((step) => director.step(step)),
    );
  };
  expect(wrap(2026)).toEqual(wrap(2026));
  const seeds = Array.from({ length: 12 }, (_, i) => 2026 + 4 * i);
  expect(new Set(seeds.map((seed) => JSON.stringify(wrap(seed)))).size).toBe(seeds.length);
});

it("chooses multiple cadences for the same passage and remains repeatable out of order", () => {
  const family = (bar: number) =>
    Array.from({ length: 40 }, (_, seed) => {
      const steps = barSteps(bar);
      const normal = steps.map((step) => phraseFillAt(arrangementAt(step), 0, seed));
      expect(
        steps
          .reverse()
          .map((step) => phraseFillAt(arrangementAt(step), 0, seed))
          .reverse(),
      ).toEqual(normal);
      return JSON.stringify(normal.map((fill) => fill?.cues.map((cue) => cue.voice) ?? []));
    });
  for (const bar of [3, 7, 11, 15, 23, 31, 39])
    expect(new Set(family(bar)).size).toBeGreaterThanOrEqual(3);
});

it("begins each melodic pickup on the current chord and approaches the next melody by step", () => {
  for (const bar of [3, 7, 11, 15, 19, 23, 31, 39, 47]) {
    for (const variant of [0, 1, 2, 3]) {
      const notesInChord = harmonyAt(bar, variant).pad.map((note) => note % 12);
      const next = harmonyAt(bar + 1, variant);
      const target = next.scale.at(melodyAt(bar + 1, variant).find((degree) => degree !== -1)!)!;
      for (let seed = 0; seed < 16; seed++) {
        const notes = barSteps(bar).flatMap((step) =>
          (phraseFillAt(arrangementAt(step), variant, seed)?.cues ?? [])
            .filter((cue) => cue.voice === "answer")
            .map((cue) => cue.note),
        );
        if (!notes.length) continue;
        const [start, neighbor, anticipation] = notes as [number, number, number?];
        expect(notesInChord).toContain(start % 12);
        expect([1, 2]).toContain(Math.abs(target - neighbor));
        expect(Math.sign(neighbor - start)).toBe(Math.sign(target - neighbor));
        if (anticipation !== undefined) expect(anticipation).toBe(target);
      }
    }
  }
});

it("keeps every returning hook, uses one voice per percussion hit and preserves the drop's silence", () => {
  for (const seed of [0, 1, 2026, 2030, 0xffffffff]) {
    for (let bar = 0; bar < 56; bar++) {
      for (const step of barSteps(bar)) {
        const a = arrangementAt(step);
        const fill = phraseFillAt(a, 2, seed);
        const cues = composeStep(step, [62, 65, 69], 16, 1, 16, 2, seed);
        if (isHomeBar(bar) || a.breath) expect(fill).toBeUndefined();
        if (a.breath) expect(cues.map((c) => c.voice)).toEqual(a.position === 12 ? ["breath"] : []);
        for (const voice of ["kick", "hat", "mutedHat", "snare", "tom", "arp", "acid"]) {
          expect(cues.filter((cue) => cue.voice === voice).length).toBeLessThanOrEqual(1);
        }
        if (fill?.clearMelody) {
          expect(
            cues.filter((cue) =>
              ["lead", "harmony", "arp", "player", "brass", "organ", "pluck"].includes(cue.voice),
            ),
          ).toEqual([]);
          expect(cues.filter((cue) => cue.voice === "answer")).toEqual(
            fill.cues.filter((cue) => cue.voice === "answer"),
          );
        }
      }
    }
  }
});
