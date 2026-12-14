import type { MusicSection } from "./music-types";

/** Original club structure: a short mix-in, groove, melodic space, tension and a real release. */
export function arrangementAt(step: number) {
  const bar = Math.floor(step / 16);
  let section: MusicSection;
  let start: number;
  let bars: number;
  if (bar < 4) {
    section = "intro";
    start = 0;
    bars = 4;
  } else if (bar < 8) {
    section = "groove";
    start = 4;
    bars = 4;
  } else if (bar < 12) {
    section = "breakdown";
    start = 8;
    bars = 4;
  } else if (bar < 16) {
    section = "build";
    start = 12;
    bars = 4;
  } else if (bar < 24) {
    section = "drop";
    start = 16;
    bars = 8;
  } else {
    const cycle = Math.floor((bar - 24) / 24),
      position = (bar - 24) % 24;
    section = position < 8 ? "melodic" : position < 16 ? "build" : "drop";
    start = 24 + cycle * 24 + (position < 8 ? 0 : position < 16 ? 8 : 16);
    bars = 8;
  }
  const progress = Math.min(1, (step - start * 16) / (bars * 16 - 1));
  const energy =
    section === "drop"
      ? 1
      : section === "build"
        ? 0.45 + progress * 0.55
        : section === "groove"
          ? 0.65
          : section === "intro"
            ? 0.45
            : 0.35;
  return {
    bar,
    position: step % 16,
    section,
    progress,
    energy,
    first: step === start * 16,
    breath: section === "build" && step >= (start + bars) * 16 - 4,
  };
}

// Dm(add9), B-flat maj7, Gm9 and Cadd9 all hold D in the upper voices.
// The lead's D, A and high D occupy the same slots throughout.
export const HARMONY = [
  { bass: 38, pad: [50, 53, 57, 64], scale: [62, 64, 65, 69, 72, 74, 77], shell: [65, 69] },
  { bass: 34, pad: [46, 53, 57, 62], scale: [62, 65, 67, 69, 72, 74, 77], shell: [62, 69] },
  { bass: 43, pad: [46, 53, 57, 62], scale: [62, 65, 67, 69, 72, 74, 77], shell: [65, 69] },
  { bass: 36, pad: [48, 55, 62, 64], scale: [62, 64, 67, 69, 72, 74, 79], shell: [62, 67] },
] as const;
export function harmonyVariant(seed: number) {
  return ((seed ^ (seed >>> 16)) >>> 0) % 4;
}
export type Arrangement = ReturnType<typeof arrangementAt>;

const CHANGES = [
  [0, 1, 0, 3],
  [0, 2, 0, 1],
  [0, 1, 2, 3],
  [0, 3, 1, 2],
] as const;
export function harmonyAt(bar: number, variant = 0) {
  const cycle = Math.floor(bar / 8);
  const changes = CHANGES[(cycle + variant) % CHANGES.length]!;
  const chord = HARMONY[changes[Math.floor(bar / 2) % 4]!]!;
  const inversion = cycle % 3;
  const pad = chord.pad.map((note, i) => note + (i < inversion ? 12 : 0)).sort((a, b) => a - b);
  return { ...chord, pad };
}
