import { FIXED_DT } from "../simulation/arena";
import { SERVE_ARM_SECONDS } from "../simulation/serving";
import type { MatchState, PlayerIntent } from "../simulation/types";

/** Remember one press during the last eighth-second of a human serve's lockout. */
export function createServeBuffer() {
  let pending: number | undefined;
  return {
    clear() {
      pending = undefined;
    },
    read(state: MatchState, seat: number, input: PlayerIntent): PlayerIntent {
      if (!input.launch && pending === undefined) return input;
      const ball =
        state.phase === "playing"
          ? state.balls.find((b) => b.phase === "ready" && b.seat === seat)
          : undefined;
      const retry = ball !== undefined && pending === ball.id;
      pending = undefined;
      if (!ball || (!input.launch && !retry)) return input;
      if (ball.age >= SERVE_ARM_SECONDS - 0.125 && ball.age + FIXED_DT < SERVE_ARM_SECONDS)
        pending = ball.id;
      return retry && !input.launch ? { ...input, launch: true } : input;
    },
  };
}
