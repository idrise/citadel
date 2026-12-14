import { expect, it } from "vite-plus/test";
import { createEventConductor, nextGrid } from "./event-grid";
import { SIXTEENTH, type MusicCue } from "./music-types";
import { harmonyAt, harmonyVariant } from "./arrangement";
const hit: MusicCue = { voice: "hit", note: 68, duration: 0.12, velocity: 0.8 };
it("aligns bat notes to 32nds within 64ms, with a tiny immediate contact when needed", () => {
  const conductor = createEventConductor(),
    anchor = { time: 1, step: 0 };
  for (let i = 0; i < 200; i++) {
    const now = 1 + i * 0.017,
      notes = conductor.plan([hit], now, anchor),
      main = notes.find((n) => n.cue.voice === "hit")!;
    expect(main.time - now).toBeGreaterThanOrEqual(0.00499);
    expect(main.time - now).toBeLessThanOrEqual(SIXTEENTH / 2 + 0.00501);
    expect(main.step * 2).toBeCloseTo(Math.round(main.step * 2), 8);
    const scale = harmonyAt(Math.floor(main.step / 16)).scale;
    expect(scale.some((note) => (note - main.cue.note) % 12 === 0)).toBe(true);
  }
  const first = createEventConductor().plan([hit], 1.01, anchor);
  expect(first.find((n) => n.cue.voice === "tic")!.time).toBeCloseTo(1.015);
  expect(first.find((n) => n.cue.voice === "answer")!.step % 2).toBe(0);
});
it("uses the current transport anchor after resume and does not drift to wall-clock beats", () => {
  const anchor = { time: 25.3, step: 99 };
  const next = nextGrid(25.31, anchor);
  expect(next.step).toBe(99.5);
  expect(next.time).toBeCloseTo(anchor.time + SIXTEENTH / 2);
});
it("places success and arrivals on eighths and coalesces rapid duplicate successes", () => {
  const c = createEventConductor(),
    anchor = { time: 0, step: 0 };
  const success: MusicCue = { voice: "success", note: 81, duration: 0.55, velocity: 0.8 };
  const a = c.plan([success, { ...success, voice: "unlock" }], 0.013, anchor);
  expect(a).toHaveLength(2);
  for (const n of a) {
    expect(n.step % 2).toBe(0);
    expect(n.cue.notes!.length).toBeGreaterThanOrEqual(3);
  }
  expect(c.plan([success], 0.02, anchor)).toHaveLength(0);
  expect(c.plan([success], 1.1, anchor)).toHaveLength(1);
  c.reset();
  expect(c.plan([success], 0.02, anchor)).toHaveLength(1);
});

it("keeps success gestures strictly rising in each harmony and bounds dense ricochet feedback", () => {
  for (let bar = 0; bar < 16; bar++) {
    const cue: MusicCue = { voice: "success", note: 81, velocity: 0.8, duration: 0.55 };
    const result = createEventConductor().plan([cue], bar * 16 * SIXTEENTH + 0.01, {
      time: 0,
      step: 0,
    })[0]!;
    expect(result.step % 2).toBe(0);
    expect(result.cue.notes![1]).toBeGreaterThan(result.cue.notes![0]!);
    expect(result.cue.notes![2]).toBeGreaterThan(result.cue.notes![1]!);
  }
  const cues: MusicCue[] = Array.from({ length: 100 }, () => ({
    voice: "ricochet",
    note: 74,
    velocity: 0.1,
    duration: 0.04,
  }));
  const conductor = createEventConductor();
  expect(conductor.plan(cues, 0.01, { time: 0, step: 0 })).toHaveLength(1);
  expect(conductor.plan(cues, 0.02, { time: 0, step: 0 })).toHaveLength(0);
});

it("keeps simultaneous personal losses audible as one bounded gesture without suppressing victory", () => {
  const loss: MusicCue = { voice: "damage", note: 50, velocity: 0.95, duration: 0.65 },
    victory: MusicCue = { voice: "victory", note: 86, velocity: 0.8, duration: 1.2 },
    conductor = createEventConductor(),
    anchor = { time: 0, step: 0 };
  const planned = conductor.plan([...Array<MusicCue>(8).fill(loss), victory], 0.01, anchor);
  expect(planned.map((p) => p.cue.voice)).toEqual(["damage", "victory"]);
  expect(planned[0]!.cue.note).toBeGreaterThanOrEqual(46);
  expect(conductor.plan([loss], 0.2, anchor)).toHaveLength(1);
  conductor.reset();
  expect(conductor.plan([loss], 0.01, anchor)).toHaveLength(1);
});

it("retains fast successive wall bounces on separate 32nds while coalescing simultaneous duplicates", () => {
  const conductor = createEventConductor(),
    anchor = { time: 0, step: 0 };
  const wall: MusicCue = { voice: "ricochet", note: 74, velocity: 0.65, duration: 0.045 };
  expect(conductor.plan([wall, wall], 0.01, anchor)).toHaveLength(1);
  expect(conductor.plan([wall], 0.07, anchor)).toHaveLength(1);
  expect(conductor.plan([wall], 0.13, anchor)).toHaveLength(1);
});

it("raises rival impact volume without adding the human-only musical answer", () => {
  const notes = createEventConductor().plan([{ ...hit, velocity: 0.65 }], 1.01, {
    time: 1,
    step: 0,
  });
  expect(notes.some((p) => p.cue.voice === "hit")).toBe(true);
  expect(notes.some((p) => p.cue.voice === "answer")).toBe(false);
});

it("never lets a wall ricochet suppress a capsule breach, and protects outcomes in dense batches", () => {
  const conductor = createEventConductor(),
    anchor = { time: 0, step: 0 };
  conductor.plan([{ voice: "ricochet", note: 74, velocity: 0.1, duration: 0.04 }], 0.01, anchor);
  const breach: MusicCue = { voice: "breach", note: 79, velocity: 0.6, duration: 0.12 };
  expect(conductor.plan([breach], 0.011, anchor).map((p) => p.cue.voice)).toEqual(["breach"]);
  conductor.reset();
  const dense = conductor.plan(
    [
      ...Array<MusicCue>(100).fill(hit),
      breach,
      { voice: "victory", note: 86, velocity: 0.8, duration: 1.2 },
    ],
    0.01,
    anchor,
  );
  expect(dense).toHaveLength(32);
  expect(dense.some((p) => p.cue.voice === "breach")).toBe(true);
  expect(dense.some((p) => p.cue.voice === "victory")).toBe(true);
});
it("plays the countdown attack on the round clock with its exact pitch", () => {
  const conductor = createEventConductor();
  const cue = {
    voice: "countdown",
    note: 69,
    notes: [69, 76, 81],
    duration: 0.21,
    velocity: 0.85,
  } as const;
  expect(conductor.plan([cue], 3.16, { time: 3.2, step: 128 })).toEqual([
    { cue, time: 3.165, step: 128 },
  ]);
});
it("tunes walls and serves to the seeded bass and resolves a late return into the next chord", () => {
  for (const seed of [0, 1, 2026, 65538]) {
    const variant = harmonyVariant(seed);
    for (let bar = 4; bar < 32; bar++) {
      const notes = createEventConductor(variant).plan(
        [hit, { ...hit, voice: "ricochet" }, { ...hit, voice: "serve" }],
        0,
        { time: 0, step: bar * 16 + 15 },
      );
      const chord = harmonyAt(bar, variant);
      expect(notes.find((n) => n.cue.voice === "ricochet")!.cue.note).toBe(chord.bass + 36);
      expect(notes.find((n) => n.cue.voice === "serve")!.cue.note).toBe(chord.bass + 24);
      const answer = notes.find((n) => n.cue.voice === "answer")!;
      expect(answer.step).toBe((bar + 1) * 16);
      expect(harmonyAt(bar + 1, variant).scale.some((n) => (answer.cue.note - n) % 12 === 0)).toBe(
        true,
      );
    }
  }
});
