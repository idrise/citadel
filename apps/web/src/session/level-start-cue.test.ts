import { expect, it } from "vite-plus/test";
import { GO_DURATION, levelStartCue } from "./level-start-cue";

it("uses a second per digit during the end of the existing briefing", () => {
  expect(levelStartCue("countdown", 5.25, 0)).toBeNull();
  expect(levelStartCue("countdown", 3.001, 0)).toBeNull();
  expect(levelStartCue("countdown", 3 + 1e-10, 0)).toEqual({ text: "3", age: 0 });
  expect(levelStartCue("countdown", 2.5, 0)).toEqual({ text: "3", age: 0.5 });
  expect(levelStartCue("countdown", 2, 0)).toEqual({ text: "2", age: 0 });
  expect(levelStartCue("countdown", 1, 0)).toEqual({ text: "1", age: 0 });
  expect(levelStartCue("countdown", 0.125, 0)).toEqual({ text: "1", age: 0.875 });
  expect(levelStartCue("countdown", 0, 0)).toBeNull();
});

it("shows GO from the first playing tick through its short fade", () => {
  expect(levelStartCue("playing", 0, 0)).toEqual({ text: "GO!", age: 0 });
  expect(levelStartCue("playing", 0, 0.45)).toEqual({ text: "GO!", age: 0.45 });
  expect(levelStartCue("playing", 0, GO_DURATION)).toBeNull();
  expect(levelStartCue("finished", 0, 0)).toBeNull();
});
