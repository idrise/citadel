import { harmonyAt } from "./arrangement";
import { SIXTEENTH, type MusicCue } from "./music-types";

export interface GridAnchor {
  time: number;
  step: number;
}
export interface TimedCue {
  cue: MusicCue;
  time: number;
  step: number;
}
/** A shared audio-clock grid; anchors can move on resume without changing simulation time. */
export function nextGrid(now: number, anchor: GridAnchor, steps = 0.5) {
  const index = Math.ceil(((now - anchor.time) / SIXTEENTH + anchor.step) / steps - 1e-9) * steps;
  return { time: anchor.time + (index - anchor.step) * SIXTEENTH, step: index };
}
function inHarmony(note: number, chord: ReturnType<typeof harmonyAt>) {
  const tones = chord.scale.flatMap((pitch) => [pitch - 12, pitch, pitch + 12]);
  return tones.reduce((best, pitch) =>
    Math.abs(pitch - note) < Math.abs(best - note) ? pitch : best,
  );
}

/** Short impacts snap to 32nds (under 59ms plus 5ms scheduling lead); success/arrival responses use the following eighth. */
export function createEventConductor(variant = 0) {
  const chordAt = (step: number) => harmonyAt(Math.max(0, Math.floor(step / 16)), variant);
  let lastTic = -Infinity;
  const lastGesture = new Map<string, number>();
  return {
    plan(cues: readonly MusicCue[], now: number, anchor: GridAnchor): TimedCue[] {
      const result: TimedCue[] = [];
      for (const source of cues) {
        // Level-start cues follow the simulation clock, independent of the score grid.
        if (source.voice === "countdown") {
          result.push({ cue: source, time: now + 0.005, step: anchor.step });
          continue;
        }
        const grid = nextGrid(
          now + 0.005,
          anchor,
          ["unlock", "success", "victory"].includes(source.voice) ? 2 : 0.5,
        );
        const spacing =
          source.voice === "damage" || source.voice === "breach"
            ? 0.5
            : source.voice === "ricochet"
              ? 0.5
              : source.voice === "serve"
                ? 1
                : source.voice === "success"
                  ? 2
                  : 0;
        if (
          spacing &&
          grid.time - (lastGesture.get(source.voice) ?? -Infinity) < SIXTEENTH * spacing - 1e-7
        )
          continue;
        if (spacing) lastGesture.set(source.voice, grid.time);
        const chord = chordAt(grid.step);
        if (source.voice === "success" || source.voice === "victory") {
          result.push({
            cue: {
              ...source,
              notes:
                source.voice === "victory"
                  ? [chord.scale[0] + 12, chord.scale[3] + 12, chord.scale[5] + 12]
                  : [chord.scale[3], chord.scale[5], chord.scale[6]],
            },
            ...grid,
          });
        } else if (source.voice === "unlock") {
          result.push({
            cue: {
              ...source,
              note: chord.scale[0],
              notes: [chord.scale[0], chord.scale[2], chord.scale[4]],
            },
            ...grid,
          });
        } else {
          if (source.voice === "hit" && grid.time - now > 0.025 && now - lastTic > 0.012) {
            result.push({
              cue: { voice: "tic", note: 0, velocity: source.velocity * 0.18, duration: 0.012 },
              time: now + 0.005,
              step: grid.step,
            });
            lastTic = now;
          }
          result.push({
            cue: {
              ...source,
              note:
                source.voice === "damage"
                  ? chord.bass + 12
                  : source.voice === "ricochet"
                    ? chord.bass + 36
                    : source.voice === "serve"
                      ? chord.bass + 24
                      : inHarmony(source.note, chord),
            },
            ...grid,
          });
          if (source.voice === "hit" && source.velocity > 0.7) {
            const answer = nextGrid(grid.time + 0.001, anchor, 2);
            result.push({
              cue: {
                voice: "answer",
                note: inHarmony(source.note + 7, chordAt(answer.step)),
                duration: SIXTEENTH * 1.3,
                velocity: 0.28,
              },
              ...answer,
            });
          }
        }
      }
      // Dense collisions become a bounded musical gesture, never an unbounded future queue.
      const outcomes = new Set([
        "countdown",
        "damage",
        "breach",
        "success",
        "eliminate",
        "victory",
      ]);
      const important = result.filter((p) => outcomes.has(p.cue.voice));
      const incidental = result.filter((p) => !outcomes.has(p.cue.voice));
      return [...important, ...incidental].slice(0, 32).sort((a, b) => a.time - b.time);
    },
    reset() {
      lastGesture.clear();
      lastTic = -Infinity;
    },
  };
}
