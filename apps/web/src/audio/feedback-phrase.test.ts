import { expect, it } from "vite-plus/test";
import { feedbackPhrase } from "./feedback-phrase";
import { SIXTEENTH } from "./music-types";
import { createBeatEnvelope } from "./beat-envelope";
it("lights both serve pitches at their audible attacks and resolves GO on high D", () => {
  const beats = createBeatEnvelope(),
    cue = { note: 62, duration: 0.2, velocity: 0.8 };
  feedbackPhrase({ ...cue, voice: "serve" }, 1, (t, n, v) => beats.scheduleNote(t, n, v));
  expect(beats.frame(1.04).pitches![2]).toBeGreaterThan(0);
  expect(beats.frame(1.04).pitches![9]).toBe(0);
  expect(beats.frame(1.11).pitches![9]).toBeGreaterThan(0);
  const attacks: number[][] = [];
  feedbackPhrase({ ...cue, voice: "countdown", note: 72, notes: [72, 74] }, 2, (...args) =>
    attacks.push(args),
  );
  expect(attacks).toEqual([
    [2, 72, 0.8, 0.08],
    [2 + SIXTEENTH, 74, 0.8, 0.2],
  ]);
});
it("reserves the long release for the final success note and ignores nonmelodic events", () => {
  const attacks: number[][] = [];
  const cue = { note: 65, notes: [65, 69, 72], duration: 0.4, velocity: 1 };
  for (const voice of ["success", "tic"] as const)
    feedbackPhrase({ ...cue, voice }, 0, (...args) => attacks.push(args));
  expect(attacks.map(([t, n, , d]) => [t, n, d])).toEqual([
    [0, 65, 0.16],
    [0.075, 69, 0.16],
    [0.15, 72, 0.4],
  ]);
});
