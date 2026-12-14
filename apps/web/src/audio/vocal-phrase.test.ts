import { readFileSync } from "node:fs";
import { expect, it } from "vite-plus/test";
import { arrangementAt } from "./arrangement";
import { TAKES, vocalAt } from "./vocal-phrase";

const wordsInCycle = (cycle: number) =>
  Array.from({ length: 24 * 16 }, (_, step) => ({
    step,
    word: vocalAt(cycle * 24 * 16 + step),
  })).filter(({ word }) => word !== undefined);

it("opens with sleep, deeper, sleep two half-time beats apart and leaves the kick clear", () => {
  expect(wordsInCycle(0)).toEqual([
    { step: 20, word: "sleep-1" },
    { step: 36, word: "deeper-1" },
    { step: 52, word: "sleep-2" },
    { step: 132, word: "deep" },
    { step: 164, word: "deeper-2" },
  ]);
});
it("doubles the spacing on each return, varies the takes and leaves builds and drops clear", () => {
  const words = new Set(wordsInCycle(0).map(({ word }) => word));
  for (let cycle = 1; cycle <= 8; cycle++) {
    const phrase = wordsInCycle(cycle);
    expect(phrase.map(({ step }) => step)).toEqual([4, 36, 68]);
    expect(phrase.map(({ word }) => word?.split("-")[0])).toEqual(["sleep", "deeper", "sleep"]);
    expect(phrase[0]!.word).not.toBe(phrase[2]!.word);
    for (const { word, step } of phrase) {
      expect(arrangementAt(cycle * 24 * 16 + step).section).toBe("melodic");
      words.add(word);
    }
  }
  expect(words).toEqual(new Set(TAKES));
});
it("ships seven short mono PCM takes with quiet edits and headroom", () => {
  for (const name of TAKES) {
    const data = readFileSync(new URL(`./vocals/${name}.wav`, import.meta.url));
    expect(data.toString("ascii", 0, 4)).toBe("RIFF");
    expect(data.readUInt16LE(20)).toBe(1);
    expect(data.readUInt16LE(22)).toBe(1);
    expect(data.readUInt32LE(24)).toBe(24000);
    expect(data.readUInt16LE(34)).toBe(16);
    const samples = Array.from({ length: (data.length - 44) / 2 }, (_, i) =>
      Math.abs(data.readInt16LE(44 + i * 2) / 32768),
    );
    expect(samples.length).toBeGreaterThan(12000);
    expect(samples.length).toBeLessThan(24000);
    expect(Math.max(...samples)).toBeLessThan(0.96);
    expect(Math.max(...samples.slice(0, 100), ...samples.slice(-100))).toBeLessThan(0.01);
    expect(Math.sqrt(samples.reduce((sum, n) => sum + n * n, 0) / samples.length)).toBeCloseTo(
      0.155,
      2,
    );
  }
});
