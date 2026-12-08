import { expect, it } from "vite-plus/test";
import { harmonyAt } from "./arrangement";
import { composeStep } from "./score";

it("backs the hook with rootless chord stabs and fills its gaps with an upper-register reply", () => {
  const heard = new Set<string>();
  for (const variant of [0, 1, 2, 3]) {
    for (let step = 64; step < 510; step++) {
      const cues = composeStep(step, [], 0, 0, 1, variant);
      const chord = harmonyAt(Math.floor(step / 16), variant);
      for (const cue of cues) {
        if (cue.voice !== "organ" && cue.voice !== "pluck") continue;
        heard.add(cue.voice);
        expect(cues.some((other) => other.voice === "lead")).toBe(false);
        if (cue.voice === "pluck")
          expect(cues.some((other) => other.voice === "answer")).toBe(false);
        const notes = cue.notes ?? [cue.note];
        expect(notes).toHaveLength(cue.voice === "organ" ? 2 : 1);
        for (const note of notes) {
          expect(note).toBeGreaterThan(54);
          expect(note % 12).not.toBe(chord.bass % 12);
          expect(chord.pad.map((pitch) => pitch % 12)).toContain(note % 12);
        }
      }
    }
  }
  expect(heard).toEqual(new Set(["organ", "pluck"]));
});

it("keeps the organ under the four-ball drop and leaves the pluck's slots to arpeggios", () => {
  const drop = Array.from({ length: 64 }, (_, p) => composeStep(256 + p, [], 0, 0, 4)).flat();
  expect(drop.some((cue) => cue.voice === "organ")).toBe(true);
  expect(drop.some((cue) => cue.voice === "arp")).toBe(true);
  expect(drop.some((cue) => cue.voice === "pluck")).toBe(false);
});

it("moves the organ one sixteenth later when the hook owns the offbeat", () => {
  const at = (p: number) => composeStep(64 + p, [], 0, 0).map((cue) => cue.voice);
  expect(at(2)).toContain("organ");
  expect(at(3)).not.toContain("organ");
  expect(at(6)).toContain("lead");
  expect(at(6)).not.toContain("organ");
  expect(at(7)).toContain("organ");
});
