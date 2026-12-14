import { harmonyAt, type Arrangement } from "./arrangement";
import { SIXTEENTH, type MusicCue } from "./music-types";

export interface RallyMusic {
  duet?: readonly [readonly number[], readonly number[]];
  recoveryStep: number;
}

/** Trade two-beat phrases in a 3+3+2 rhythm. Retune each player's last
 * three returns to the current harmony and leave the lead line alone. */
export function rallyPart(a: Arrangement, variant: number, music: RallyMusic, cues: MusicCue[]) {
  if (a.breath || a.bar < 2) return cues;
  const { position: p } = a;
  const recovery = [0, 1, 3].indexOf(music.recoveryStep);
  const reply = p >= 8;
  const phrase = music.duet?.[reply ? 1 : 0];
  if (recovery < 0 && (!phrase?.length || a.section === "intro")) return cues;
  const chord = harmonyAt(a.bar, variant);
  // A rim recovery climbs from the lower shell to its octave. Keep the
  // original ricochet on the effects bus even if the score is muted.
  if (recovery >= 0) {
    const [low, high] = chord.shell;
    const note = [low, high, low + 12][recovery]!;
    return [
      ...cues.filter((c) => c.voice !== "pluck" && c.voice !== "arp"),
      {
        voice: "pluck" as const,
        note,
        velocity: 0.78 - recovery * 0.07,
        duration: SIXTEENTH * 0.72,
      },
    ];
  }
  const out = cues.filter(
    (c) => c.voice !== "player" && c.voice !== "organ" && c.voice !== "pluck",
  );
  const index = [0, 3, 6].indexOf(p % 8);
  if (index < 0 || !phrase?.length) return out;
  const raw = phrase[index % phrase.length]!;
  const pitch = chord.scale.reduce<number>(
    (best, n) => (Math.abs(raw - n) < Math.abs(raw - best) ? n : best),
    chord.scale[0],
  );
  const accent = index === 0 ? 0.72 : index === 1 ? 0.5 : 0.62;
  if (reply) {
    // Avoid two short high notes fighting for the same attack in a busy drop.
    const answer = out.filter((c) => c.voice !== "arp");
    answer.push({ voice: "pluck", note: pitch + 12, duration: SIXTEENTH * 0.86, velocity: accent });
    return answer;
  }
  const bass = pitch - 12;
  out.push({
    voice: "organ",
    note: bass,
    notes: [bass, pitch],
    velocity: accent,
    duration: SIXTEENTH * (index === 0 ? 1.6 : 0.84),
  });
  return out;
}
