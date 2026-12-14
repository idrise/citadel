import { arrangementAt, harmonyAt } from "./arrangement";
import { SIXTEENTH, type MusicCue } from "./music-types";
export function ballTier(balls: number) {
  return Math.max(1, Math.min(4, Math.floor(balls)));
}
export function harmonyNote(note: number, notes: readonly number[]) {
  const candidates = notes
    .flatMap((pitch) => [pitch - 12, pitch, pitch + 12, pitch + 24])
    .filter((pitch) => pitch <= note - 3 && pitch >= note - 9);
  return candidates.reduce(
    (best, pitch) => (Math.abs(pitch - (note - 4)) < Math.abs(best - (note - 4)) ? pitch : best),
    candidates[0] ?? note - 7,
  );
}

/** Distinct instrument identities, all following the current harmony rather than stacked random notes. */
export function addBallLayers(
  step: number,
  base: readonly MusicCue[],
  balls: number,
  streak: number,
  variant = 0,
): MusicCue[] {
  const a = arrangementAt(step),
    tier = ballTier(balls),
    p = a.position,
    chord = harmonyAt(a.bar, variant);
  if (a.breath || a.bar < 2) return [];
  const space = a.section === "breakdown" || a.section === "melodic",
    out: MusicCue[] = [];
  if (tier >= 2) {
    for (const cue of base)
      if (cue.voice === "lead" && p % 8 !== 3)
        out.push({
          voice: "harmony",
          note: harmonyNote(cue.note, chord.pad),
          velocity: 0.44,
          duration: cue.duration * 1.55,
          brightness: 0.55,
        });
  }
  if (tier >= 3 && [4, 12].includes(p) && !base.some((c) => c.voice === "lead")) {
    const degree = p === 4 ? 0 : 3;
    out.push({
      voice: "arp",
      note: chord.scale[degree]! + 12,
      velocity: 0.29,
      duration: SIXTEENTH * 1.3,
      brightness: 0.8,
    });
  }
  if (tier >= 3 && !space && [7, 15].includes(p))
    out.push({
      voice: "acid",
      note: chord.bass + (p === 7 ? 19 : 12),
      velocity: 0.36,
      duration: SIXTEENTH * 0.75,
      brightness: 0.35 + ((p + Math.floor(step / 16)) % 5) * 0.13,
    });
  if (tier >= 4 && p === 8)
    out.push({
      voice: "brass",
      note: chord.pad[0]! + 12,
      notes: chord.pad.map((note) => note + 12),
      velocity: space ? 0.29 : 0.38,
      duration: SIXTEENTH * 4.5,
      brightness: 0.75,
    });
  if (streak >= 4 && p % 8 === 3)
    out.push({ voice: "hat", note: 0, velocity: 0.3, duration: 0.02 });
  if (streak >= 8 && p % 8 === 2)
    out.push({
      voice: "answer",
      note: chord.scale[(Math.floor(step / 2) + 2) % 7]! + 12,
      velocity: 0.4,
      duration: SIXTEENTH,
      brightness: 0.7,
    });
  if (streak >= 12 && p === 14)
    out.push({
      voice: "brass",
      note: chord.pad[0]!,
      notes: chord.pad.map((note) => note + 12),
      velocity: 0.4,
      duration: SIXTEENTH * 1.5,
      brightness: 0.9,
    });
  return out;
}
