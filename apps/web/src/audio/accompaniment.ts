import type { Arrangement, harmonyAt } from "./arrangement";
import { SIXTEENTH, type MusicCue } from "./music-types";

/** Short chord shells leave the low register to the bass. Plucks answer from the other side. */
export function accompanimentAt(
  a: Arrangement,
  chord: ReturnType<typeof harmonyAt>,
  melody: readonly number[],
  balls: number,
  variant: number,
): MusicCue | undefined {
  const { bar, position, section } = a;
  if (melody[position]! >= 0) return;
  const drop = section === "drop";
  const space = section === "breakdown" || section === "melodic";
  const [lower, upper] = chord.shell;
  // If the lead takes an offbeat, delay the chord by one sixteenth to answer it.
  const offbeat = position % 4 === 2 || (position % 4 === 3 && melody[position - 1]! >= 0);
  if ((section === "groove" || drop) && offbeat) {
    const notes = (bar + variant) % 2 === 0 ? [lower, upper] : [upper - 12, lower];
    return {
      voice: "organ",
      note: notes[0]!,
      notes,
      velocity: (drop ? 0.58 : 0.52) + (position >= 8 ? 0.06 : 0),
      duration: SIXTEENTH * 0.68,
    };
  }
  // The higher ball tiers already have an arpeggio in the busy sections.
  if (
    (space && [6, 9, 11, 13, 15].includes(position)) ||
    (drop && balls < 3 && [7, 15].includes(position) && melody[position - 1]! < 0)
  ) {
    return {
      voice: "pluck",
      note: (position < 12 ? lower : upper) + 12,
      velocity: space ? 0.61 : 0.42,
      duration: SIXTEENTH * (space ? 1.2 : 0.75),
    };
  }
}
