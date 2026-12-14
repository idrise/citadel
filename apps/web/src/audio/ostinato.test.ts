import { expect, it } from "vite-plus/test";
import { arrangementAt } from "./arrangement";
import { pulseAt } from "./ostinato";
import { composeStep } from "./score";

it("introduces the complete figure on the pulse, then hands it to the lead", () => {
  const melody = (start: number, voice: string) =>
    Array.from({ length: 32 }, (_, i) =>
      composeStep(start + i, [], 0, 0, 1)
        .filter((c) => c.voice === voice)
        .map((c) => [i, c.note]),
    ).flat();
  expect(melody(0, "pulse")).toEqual(melody(64, "lead"));
  expect(melody(0, "pulse")).toHaveLength(12);
  expect(melody(0, "lead")).toEqual([]);
  expect(melody(32, "lead").slice(0, 3)).toEqual([
    [0, 62],
    [3, 69],
    [6, 74],
  ]);
});

it("shifts the five-note counterline against four beats and realigns after five bars", () => {
  const beats = Array.from(
    { length: 40 },
    (_, i) => pulseAt(arrangementAt(33 + i * 4), undefined)!.note,
  );
  expect(beats.slice(0, 5)).toEqual([57, 60, 62, 65, 67]);
  expect(beats.slice(20)).toEqual(beats.slice(0, 20));
  expect(beats.filter((_, i) => i % 4 === 0).slice(0, 5)).toEqual([57, 67, 65, 62, 60]);
});

it("threads the pulse between lead attacks, yielding to pickups and the pre-drop breath", () => {
  for (let step = 32; step < 800; step++) {
    const cues = composeStep(step, [62, 67], 16, 1, 16);
    if (!cues.some((c) => c.voice === "pulse")) continue;
    expect(step % 4).toBe(1);
    expect(cues.some((c) => c.voice === "lead")).toBe(false);
    expect(arrangementAt(step).breath).toBe(false);
  }
});
