import { expect, it } from "vite-plus/test";
import { createMatch, stepMatch } from "../simulation/match";
import { IDLE_INTENT } from "../simulation/types";
import { createServeBuffer } from "./serve-buffer";
const press = { ...IDLE_INTENT, launch: true };
it("carries a near-ready tap through arming exactly once and preserves steering", () => {
  let state = createMatch();
  state.phase = "playing";
  state.balls[0]!.seat = 0;
  state.balls[0]!.age = 0.16;
  const buffer = createServeBuffer();
  const steer = { ...IDLE_INTENT, steer: 1 };
  for (let i = 0; i < 16; i++) {
    const input = buffer.read(state, 0, i ? steer : press);
    if (i) expect(input.steer).toBe(1);
    state = stepMatch(state, input);
    if (i < 10) expect(state.balls[0]!.phase).toBe("ready");
  }
  expect(state.balls[0]!.phase).toBe("active");
  expect(buffer.read(state, 0, steer)).toBe(steer);
});
it("ignores premature taps and cancels on pause, seat change or replacement", () => {
  const state = createMatch(),
    b = state.balls[0]!,
    buffer = createServeBuffer();
  state.phase = "playing";
  b.seat = 0;
  buffer.read(state, 0, press);
  b.age = 0.2;
  expect(buffer.read(state, 0, IDLE_INTENT).launch).toBe(false);
  buffer.read(state, 0, press);
  buffer.clear();
  expect(buffer.read(state, 0, IDLE_INTENT).launch).toBe(false);
  buffer.read(state, 0, press);
  expect(buffer.read(state, 1, IDLE_INTENT).launch).toBe(false);
  buffer.read(state, 0, press);
  state.balls = [{ ...b, id: b.id + 1 }];
  expect(buffer.read(state, 0, IDLE_INTENT).launch).toBe(false);
});
