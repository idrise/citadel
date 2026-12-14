import { it, expect } from "vite-plus/test";
import { createMusicDirector } from "./director";
import { harmonyAt } from "./arrangement";
import type { GameEvent } from "../simulation/types";
import { createBeatEnvelope } from "./beat-envelope";

const duel = { alive: [true, false, true], balls: 3, elapsed: 30 };
function hit(id: number, seat: number): GameEvent {
  return { type: "paddle", id, tick: id, seat, position: { x: 1, y: 2 }, piece: null };
}
const recorded = Array.from({ length: 40 }, (_, id) => hit(id, id % 2 === 0 ? 0 : 2));

it("passes the latest three pitches across the court on the next bar and leaves the hook untouched", () => {
  const director = createMusicDirector(0, 0),
    baseline = createMusicDirector(0, 0);
  const all = { ...duel, alive: [true, true, true] };
  const hits = director.observe(all, recorded);
  baseline.observe(all, recorded);
  director.step(48);
  director.observe(duel, []);
  expect(director.step(50)).toEqual(baseline.step(50));
  const chord = harmonyAt(4, 0);
  const mapped = hits
    .slice(-6)
    .map((c) =>
      chord.scale.reduce<number>(
        (best, n) => (Math.abs(n - c.note) < Math.abs(best - c.note) ? n : best),
        chord.scale[0],
      ),
    );
  const low: number[] = [],
    high: number[] = [];
  for (let step = 64; step < 80; step++) {
    const cues = director.step(step);
    expect(cues.filter((c) => c.voice === "lead")).toEqual(
      baseline.step(step).filter((c) => c.voice === "lead"),
    );
    for (const c of cues) {
      if (c.voice === "organ") low.push(c.note + 12);
      if (c.voice === "pluck") high.push(c.note - 12);
    }
  }
  expect(low).toEqual([mapped[0], mapped[2], mapped[4]]);
  expect(high).toEqual([mapped[1], mapped[3], mapped[5]]);
});
it("plays a single three-note recovery on the score clock and keeps the immediate wall knock", () => {
  const director = createMusicDirector(0, 0);
  director.observe(duel, []);
  director.step(64);
  const wall = { ...hit(1, -1), type: "wall" as const, recovered: true as const };
  expect(director.observe(duel, [wall])).toMatchObject([{ voice: "ricochet" }]);
  const notes: number[] = [];
  for (let step = 65; step <= 70; step++) {
    expect(director.observe(duel, [wall])).toEqual([]);
    const cues = director.step(step);
    const pluck = cues.filter((c) => c.voice === "pluck");
    if (pluck.length) expect(cues.some((c) => c.voice === "arp")).toBe(false);
    notes.push(...pluck.map((c) => c.note));
  }
  const [lo, hi] = harmonyAt(4).shell;
  expect(notes).toEqual([lo, hi, lo + 12]);
});
it("keeps the pre-drop rest and bounded monophonic voices even with repeated recoveries", () => {
  const director = createMusicDirector(0, 42);
  director.observe(duel, recorded);
  for (let step = 0; step < 400; step++) {
    if (step % 5 === 1)
      director.observe(duel, [{ ...hit(100 + step, -1), type: "wall", recovered: true }]);
    const cues = director.step(step);
    for (const voice of ["organ", "pluck", "arp", "player"])
      expect(cues.filter((c) => c.voice === voice).length).toBeLessThanOrEqual(1);
    if (step >= 252 && step < 256)
      expect(cues.map((c) => c.voice)).toEqual(step === 252 ? ["breath"] : []);
  }
});
it("lights pitches on audible time, combines octaves without doubling and decays to silence", () => {
  const lights = createBeatEnvelope();
  lights.scheduleNote(1, 62, 0.75);
  lights.scheduleNote(1, 74, 0.65);
  lights.scheduleNote(1.1, 67, 0.9);
  expect(lights.frame(0.95).pitches).toBeUndefined();
  const onset = lights.frame(1.04).pitches!;
  expect(onset[2]).toBeGreaterThan(0.6);
  expect(onset[2]).toBeLessThan(0.75);
  expect(onset[7]).toBe(0);
  const later = lights.frame(1.15).pitches!;
  expect(later[2]).toBeLessThan(onset[2]!);
  expect(later[7]).toBeGreaterThan(0.6);
  expect(lights.frame(1.6).pitches).toBeUndefined();
});
