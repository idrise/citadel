import { arrangementAt, harmonyAt } from "./arrangement";
import { SIXTEENTH, type MusicCue } from "./music-types";
import { melodyAt } from "./phrasing";
import { victoryOutro } from "./victory-outro";

/** Keep the live chord progression. The glass voice stretches one call across two bars. */
export function createAmbientMix(variant = 0) {
  let ambient = false;
  let depth = 0;
  let victoryStep = -1;
  let entered = false;
  let played = false;
  return {
    setAmbient(value: boolean) {
      if (ambient !== value) entered = value;
      ambient = value;
      if (!value) victoryStep = -1;
    },
    finish(won: boolean) {
      victoryStep = won ? 0 : -1;
    },
    step(step: number, score: readonly MusicCue[]) {
      const a = arrangementAt(step);
      // Thin the groove over two beats and bring it back over a whole bar.
      depth = !played
        ? Number(ambient)
        : Math.max(0, Math.min(1, depth + (ambient ? 1 / 8 : -1 / 16)));
      played = true;
      if (!depth) return { cues: score, energy: a.energy };
      const cues: MusicCue[] = [];
      const chord = harmonyAt(a.bar, variant);
      // Reopen even if the result landed inside the pre-drop rest.
      if (entered || a.position === 0) {
        cues.push({ voice: "open", note: 0, duration: 0, velocity: 0 });
        cues.push({
          voice: "pad",
          note: chord.pad[0]!,
          notes: chord.pad,
          duration: (16 - a.position) * SIXTEENTH,
          velocity: 0.5,
          brightness: 0.18,
        });
      }
      entered = false;
      const note = chord.scale[melodyAt(a.bar, variant, true)[a.position]!];
      if (note !== undefined)
        cues.push({ voice: "pulse", note, velocity: 0.62 * depth, duration: 3.5 * SIXTEENTH });
      if (depth < 1)
        for (const cue of score) {
          if (cue.voice === "pulse" && note !== undefined) continue;
          if (cue.voice === "open" || cue.voice === "breath" || cue.voice === "pad") continue;
          cues.push({ ...cue, velocity: cue.velocity * (1 - depth) });
        }
      if (victoryStep >= 0) {
        for (const cue of victoryOutro(victoryStep)) {
          if (cue.voice !== "pad") cues.push({ ...cue, velocity: cue.velocity * 0.65 });
        }
        if (++victoryStep > 36) victoryStep = -1;
      }
      return { cues, energy: a.energy * (1 - depth) + 0.2 * depth };
    },
  };
}
