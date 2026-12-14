import type { Arrangement } from "./arrangement";
import { SIXTEENTH, type MusicCue } from "./music-types";

// The glass figure first sounds alone. As the brighter lead takes it over,
// this softer instrument moves between its attacks, cycling over five beats.
const CURRENT = [57, 60, 62, 65, 67] as const;
export function pulseAt(a: Arrangement, melodyNote: number | undefined): MusicCue | undefined {
  const { bar, position } = a;
  if (bar < 2) {
    if (melodyNote === undefined) return;
    return {
      voice: "pulse",
      note: melodyNote,
      velocity: position % 8 === 0 ? 0.94 : 0.76,
      duration: SIXTEENTH * 1.65,
    };
  }
  if (position % 4 !== 1 || a.breath) return;
  const beat = (bar - 2) * 4 + Math.floor(position / 4);
  const index = beat % CURRENT.length;
  return {
    voice: "pulse",
    note: CURRENT[index]!,
    velocity: (index === 0 ? 0.64 : 0.47) * (a.section === "drop" ? 0.85 : 1),
    duration: SIXTEENTH * (index === 0 ? 2.4 : 1.35),
  };
}
