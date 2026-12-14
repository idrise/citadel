import { SIXTEENTH, type MusicCue } from "./music-types";

/** The synth and the court read the same attacks, including the delayed notes. */
export function feedbackPhrase(
  cue: MusicCue,
  time: number,
  attack: (time: number, note: number, velocity: number, duration: number) => void,
) {
  if (cue.voice === "serve") {
    attack(time, cue.note, cue.velocity, 0.07);
    attack(time + 0.075, cue.note + 7, cue.velocity * 0.8, 0.1);
    return true;
  }
  if (cue.voice === "countdown") {
    (cue.notes ?? [cue.note]).forEach((n, i) =>
      attack(time + i * SIXTEENTH, n, cue.velocity, i === 0 && cue.notes ? 0.08 : cue.duration),
    );
    return true;
  }
  if (cue.voice === "success" || cue.voice === "victory") {
    const notes = cue.notes ?? [cue.note];
    notes.forEach((n, i) =>
      attack(
        time + i * 0.075,
        n,
        cue.velocity * (0.75 + i * 0.08),
        i === notes.length - 1 ? cue.duration : 0.16,
      ),
    );
    return true;
  }
  return false;
}
