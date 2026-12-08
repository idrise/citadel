import { arrangementAt, harmonyAt, type Arrangement } from "./arrangement";
import { SIXTEENTH, type MusicCue } from "./music-types";
import { isHomeBar, melodyAt } from "./phrasing";

type DrumHit = readonly [step: number, voice: "tom" | "snare" | "hat" | "mutedHat", accent: number];
interface Fill {
  drums: readonly DrumHit[];
  pickup?: readonly [number, number] | readonly [number, number, number];
}

// Each family has a role in the arrangement. Positions are sixteenths within a bar.
const INTRO_PICKUPS: readonly Fill[] = [
  { drums: [[15, "mutedHat", 0.24]], pickup: [13, 15] },
  {
    drums: [
      [13, "mutedHat", 0.28],
      [15, "mutedHat", 0.17],
    ],
    pickup: [14, 15],
  },
  { drums: [[14, "snare", 0.26]], pickup: [13, 14] },
];
const TURNAROUNDS: readonly Fill[] = [
  {
    drums: [
      [8, "tom", 0.44],
      [11, "tom", 0.55],
      [14, "snare", 0.66],
    ],
    pickup: [13, 15],
  },
  {
    drums: [
      [10, "snare", 0.3],
      [13, "snare", 0.46],
      [15, "snare", 0.68],
    ],
  },
  {
    drums: [
      [10, "hat", 0.46],
      [13, "tom", 0.51],
      [15, "tom", 0.64],
    ],
    pickup: [11, 13, 15],
  },
  {
    drums: [
      [9, "tom", 0.45],
      [11, "snare", 0.46],
      [14, "tom", 0.65],
    ],
    pickup: [11, 14],
  },
];
const BREAK_PICKUPS: readonly Fill[] = [
  { drums: [[14, "mutedHat", 0.34]], pickup: [11, 13, 15] },
  {
    drums: [
      [13, "tom", 0.38],
      [15, "mutedHat", 0.29],
    ],
    pickup: [12, 15],
  },
  {
    drums: [
      [12, "snare", 0.32],
      [15, "snare", 0.42],
    ],
    pickup: [11, 14],
  },
];
const DROP_PICKUPS: readonly Fill[] = [
  {
    drums: [
      [6, "tom", 0.5],
      [8, "snare", 0.62],
      [10, "snare", 0.7],
      [11, "snare", 0.85],
    ],
    pickup: [7, 9, 11],
  },
  {
    drums: [
      [7, "snare", 0.48],
      [9, "tom", 0.6],
      [11, "tom", 0.76],
    ],
    pickup: [8, 11],
  },
  {
    drums: [
      [6, "snare", 0.48],
      [8, "snare", 0.56],
      [9, "snare", 0.65],
      [10, "snare", 0.74],
      [11, "snare", 0.83],
    ],
    pickup: [7, 10],
  },
  {
    drums: [
      [7, "tom", 0.54],
      [8, "tom", 0.66],
      [10, "snare", 0.68],
      [11, "snare", 0.84],
    ],
    pickup: [7, 9, 11],
  },
];
const D_MINOR = [0, 2, 4, 5, 7, 9, 10];

/** The full round seed and bar determine the choice, independent of scheduler history. */
function fillHash(seed: number, bar: number) {
  let hash = seed ^ Math.imul(bar + 1, 0x9e3779b1);
  hash = Math.imul(hash ^ (hash >>> 16), 0x21f0aaad);
  hash = Math.imul(hash ^ (hash >>> 15), 0x735a2d97);
  return (hash ^ (hash >>> 15)) >>> 0;
}

function pickupNotes(bar: number, variant: number, rise: boolean, anticipation: boolean) {
  const chord = harmonyAt(bar, variant);
  const nextChord = harmonyAt(bar + 1, variant);
  const target = nextChord.scale.at(
    melodyAt(bar + 1, variant).find((degree) => degree !== -1) ?? 0,
  )!;
  const direction = rise ? -1 : 1;
  const step = D_MINOR.includes((target + direction) % 12) ? 1 : 2;
  const neighbor = target + direction * step;
  // Start from the current chord, then approach the incoming melody from above or below.
  const start =
    [1, 2, 3, 4, 5]
      .map((distance) => neighbor + direction * distance)
      .find((note) => chord.pad.some((pitch) => pitch % 12 === note % 12)) ?? neighbor;
  return anticipation ? [start, neighbor, target] : [start, neighbor];
}

/** Phrase endings briefly hand the upper register to a pickup, then the written melody takes over. */
export function phraseFillAt(a: Arrangement, variant: number, seed: number) {
  const { bar, position, section } = a;
  if (position < 6 || a.breath || bar % 4 !== 3 || isHomeBar(bar)) return;

  const hash = fillHash(seed, bar);
  const next = arrangementAt((bar + 1) * 16).section;
  const landingOnDrop = section === "build" && next === "drop";
  const inBreak = section === "breakdown" || section === "melodic";
  // Leave some four-bar midpoints alone. Save a bigger gesture for the next phrase or section.
  if (section === next && bar % 8 !== 7 && (hash >>> 8) % 3 === 0) return;
  const choices =
    section === "intro"
      ? INTRO_PICKUPS
      : landingOnDrop
        ? DROP_PICKUPS
        : inBreak
          ? BREAK_PICKUPS
          : TURNAROUNDS;
  const fill = choices[hash % choices.length]!;
  const hit = fill.drums.find(([step]) => step === position);
  const replaceSnare = landingOnDrop || hit?.[1] === "snare";
  const pickupIndex = fill.pickup?.indexOf(position) ?? -1;
  const clearMelody = fill.pickup !== undefined && position >= fill.pickup[0];
  if (!hit && pickupIndex < 0 && !replaceSnare && !clearMelody) return;

  const cues: MusicCue[] = [];
  if (hit) {
    const [, voice, accent] = hit;
    const toms = fill.drums.filter(([, voice]) => voice === "tom");
    const highTom = Boolean((hash >>> 5) & 1) === (toms[0] === hit);
    cues.push({
      voice,
      note: voice === "tom" ? harmonyAt(bar, variant).bass + (highTom ? 19 : 12) : 0,
      velocity: accent,
      duration: voice === "tom" ? 0.095 : 0.045,
      brightness: landingOnDrop ? 0.62 + position * 0.03 : section === "intro" ? 0.22 : 0.54,
    });
  }
  if (pickupIndex >= 0) {
    const notes = pickupNotes(bar, variant, Boolean((hash >>> 4) & 1), fill.pickup!.length === 3);
    cues.push({
      voice: "answer",
      note: notes[pickupIndex]!,
      velocity: (section === "intro" ? 0.35 : inBreak ? 0.66 : 0.61) + pickupIndex * 0.05,
      duration: SIXTEENTH * 0.65,
    });
  }
  return { cues, clearMelody, replaceSnare };
}
