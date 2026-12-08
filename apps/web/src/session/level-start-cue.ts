import type { MatchState } from "../simulation/types";

export const LEVEL_START_TEXT = ["3", "2", "1", "GO!"] as const;
export type LevelStartText = (typeof LEVEL_START_TEXT)[number];
export type LevelStartCue = { text: LevelStartText; age: number };
export const GO_DURATION = 1.32;

/** Read both sides of the level-start boundary from the fixed-step match clock. */
export function levelStartCue(
  phase: MatchState["phase"],
  remaining: number,
  playingSeconds: number,
): LevelStartCue | null {
  if (phase === "playing" && playingSeconds < GO_DURATION)
    return { text: LEVEL_START_TEXT[3], age: playingSeconds };
  if (phase !== "countdown" || remaining <= 0 || remaining > 3 + 1e-7) return null;
  const number = Math.max(1, Math.ceil(remaining - 1e-7));
  return { text: LEVEL_START_TEXT[3 - number]!, age: Math.max(0, number - remaining) };
}
