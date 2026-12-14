export const TAKES = [
  "deep",
  "deeper-1",
  "deeper-2",
  "deeper-3",
  "deeper-4",
  "sleep-1",
  "sleep-2",
] as const;
export type Take = (typeof TAKES)[number];

// At 128 BPM, eight sixteenths make a half-time beat. Start each word on
// the second quarter of a bar, clear of the lead and kick entrance.
const HALF_TIME_BEAT = 8;
const CYCLE = 24 * 16;
const answers = ["deeper-3", "deeper-4", "deeper-1", "deeper-2"] as const;

export function vocalAt(step: number): Take | undefined {
  if (step % 16 !== 4) return;
  const cycle = Math.floor(step / CYCLE);
  const beat = ((step % CYCLE) - 4) / HALF_TIME_BEAT;
  if (cycle === 0) {
    // Two slow beats per word. Let the opening kick land on its own.
    if (beat === 2) return "sleep-1";
    if (beat === 4) return "deeper-1";
    if (beat === 6) return "sleep-2";
    if (beat === 16) return "deep";
    if (beat === 20) return "deeper-2";
    return;
  }
  // Stretch the same figure over the melodic break after each drop.
  if (beat === 0) return cycle % 2 ? "sleep-2" : "sleep-1";
  if (beat === 4) return answers[(cycle - 1) % answers.length];
  if (beat === 8) return cycle % 2 ? "sleep-1" : "sleep-2";
}
