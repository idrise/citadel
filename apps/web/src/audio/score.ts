import { pulseAt } from "./ostinato";
import { rallyPart, type RallyMusic } from "./rally-music";
import { barFeel, isHomeBar, melodyAt } from "./phrasing";
import { addBallLayers, harmonyNote } from "./ball-layers";
import { arrangementAt, harmonyAt } from "./arrangement";
import { SIXTEENTH, type MusicCue, type Voice } from "./music-types";
import { phraseFillAt } from "./phrase-fills";
import { accompanimentAt } from "./accompaniment";

const UPPER_VOICES = new Set<Voice>([
  "lead",
  "pulse",
  "player",
  "harmony",
  "arp",
  "answer",
  "brass",
  "organ",
  "pluck",
]);

export function composeStep(
  step: number,
  phrase: readonly number[],
  streak: number,
  pressure: number,
  balls = 1,
  variant = 0,
  fillSeed = variant,
  rally?: RallyMusic,
): MusicCue[] {
  const a = arrangementAt(step),
    p = a.position;
  const cue = (
    voice: Voice,
    note: number,
    velocity: number,
    duration = SIXTEENTH * 0.8,
    brightness = 0.6,
  ): MusicCue => ({ voice, note, velocity, duration, brightness });
  if (a.breath) return p === 12 ? [cue("breath", 0, 0, 4 * SIXTEENTH)] : [];
  const out: MusicCue[] = [];
  const arrange = () => {
    const layers = [...out, ...addBallLayers(step, out, balls, streak, variant)];
    const cues = rally ? rallyPart(a, variant, rally, layers) : layers;
    const fill = phraseFillAt(a, variant, fillSeed);
    if (!fill) return cues;
    // Replace occupied parts so a dense arrangement still leaves room for the fill.
    return [
      ...cues.filter(
        ({ voice }) =>
          !(fill.clearMelody && UPPER_VOICES.has(voice)) &&
          !(fill.replaceSnare && voice === "snare") &&
          !fill.cues.some((hit) => hit.voice === voice),
      ),
      ...fill.cues,
    ];
  };
  if (p === 0) out.push(cue("open", 0, 0));
  const chord = harmonyAt(a.bar, variant);
  const feel = barFeel(step / 16, variant),
    home = isHomeBar(a.bar);
  const drop = a.section === "drop",
    groove = a.section === "groove",
    build = a.section === "build",
    space = a.section === "breakdown" || a.section === "melodic";
  const intro = a.section === "intro";
  const bright = drop ? 0.8 : build ? 0.25 + a.progress * 0.55 : space ? 0.36 : intro ? 0.22 : 0.55;
  const stretched = a.section === "melodic" && a.bar % 4 >= 2;
  const theme = melodyAt(a.bar, variant, stretched);
  const note = chord.scale[theme[p]!];
  const pulse = pulseAt(a, note);
  if (pulse) out.push(pulse);
  if (p === 0 && (!build || a.progress < 0.75))
    out.push({
      ...cue(
        "pad",
        chord.pad[0]!,
        space ? 0.66 : intro ? 0.56 : 0.42,
        SIXTEENTH * 15,
        bright + feel.brightness,
      ),
      notes: chord.pad,
    });
  if (note !== undefined && a.bar >= 2) {
    const accent = p === 0 ? 0.13 : p === 6 || p === 8 ? 0.08 : 0;
    const velocity = drop ? 0.75 : space ? 0.69 : intro ? 0.56 : 0.64;
    const duration =
      SIXTEENTH * (stretched ? 3.5 : p === 6 || p === 14 ? 1.2 : 1.9) * feel.articulation;
    out.push({
      ...cue("lead", note, velocity + accent, duration, bright + feel.brightness),
      pan: feel.pan,
      echo: feel.echo,
      notes: drop ? [note, note - 12] : [note],
    });
    if (!intro && balls < 2 && home && p === 8)
      out.push(cue("harmony", harmonyNote(note, chord.pad), 0.27, duration * 1.5, 0.45));
  }
  if (intro) {
    if (p % 2 === 0) out.push(cue("mutedHat", 0, p % 4 === 0 ? 0.32 : 0.2, 0.018));
    if (a.bar >= 2 && [4, 12].includes(p))
      out.push(cue("snare", 0, a.bar === 2 ? 0.25 : 0.37, 0.05, 0.2));
    if (a.bar === 3 && p === 10) out.push(cue("bass", chord.bass, 0.48, SIXTEENTH * 3, 0.15));
    if (phrase.length && p % 4 === 0)
      out.push(cue("player", phrase[Math.floor(step / 4) % phrase.length]!, 0.38, SIXTEENTH, 0.3));
    return arrange();
  }
  // Give the melody room after the drop, then let a half-time pulse lead back to the build.
  const returningPulse = a.section === "melodic" && a.progress >= 0.5;
  const buildingPulse = build && a.progress >= 0.25;
  const quarterNotes = drop || groove || (buildingPulse && a.progress >= 0.5);
  if (p % (quarterNotes ? 4 : 8) === 0 && (quarterNotes || buildingPulse || returningPulse)) {
    const accent = p === 0 ? 0.06 : 0;
    const velocity = drop ? 0.94 : groove ? 0.84 : build ? 0.64 + a.progress * 0.22 : 0.67;
    out.push(cue("kick", 0, velocity + accent, 0.21));
  }
  // Let the kick own the beat. The low note blooms in the space after it,
  // with a short octave pickup into the second half of alternating bars.
  if (!space && (!build || a.progress < 0.75)) {
    if (p % 4 === 2 || p === 0) {
      const root = chord.bass;
      out.push(cue("bass", root, p === 0 ? 0.42 : drop ? 0.8 : 0.7, SIXTEENTH * 1.5, bright));
      if (p % 8 === 2) out.push(cue("sub", root - 12, 0.56, SIXTEENTH * 1.75));
    } else if (p === 7 && a.bar % 2 === 1) {
      out.push(cue("bass", chord.bass + 12, 0.37, SIXTEENTH * 0.66, bright));
    }
  }
  const accompaniment = accompanimentAt(a, chord, theme, balls, variant);
  if (accompaniment) out.push(accompaniment);
  if (phrase.length && p % (stretched ? 4 : 2) === 0) {
    out.push(
      cue(
        "player",
        phrase[Math.floor(step / (stretched ? 4 : 2)) % phrase.length]!,
        0.32 + Math.min(streak, 16) * 0.01,
        SIXTEENTH,
        bright,
      ),
    );
  }
  if (!space && p % 2 === 0) out.push(cue("hat", 0, p % 4 === 2 ? 0.42 : 0.18, 0.035));
  if ((drop || groove) && p % 4 === 2) out.push(cue("openHat", 0, p === 14 ? 0.36 : 0.26, 0.09));
  if ((drop || groove) && [4, 12].includes(p))
    out.push(cue("clap", 0, (drop ? 0.64 : 0.56) + (p === 12 ? 0.06 : 0), 0.1));
  if (build) {
    const spacing = a.progress < 0.45 ? 4 : a.progress < 0.78 ? 2 : 1;
    if (p % spacing === 0)
      out.push(cue("snare", 0, 0.16 + a.progress * 0.4, 0.055, 0.3 + a.progress * 0.7));
    if (p % 4 === 0)
      out.push(cue("riser", 0, 0.13 + a.progress * 0.32, SIXTEENTH * 3.9, a.progress));
  }
  if (a.first && drop) out.push(cue("crash", 0, 0.4, 1.2));
  if (drop && pressure > 0.5 && streak < 4 && p === 15) out.push(cue("hat", 0, 0.32, 0.04));
  return arrange();
}
