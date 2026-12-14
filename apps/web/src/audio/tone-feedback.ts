import { feedbackPhrase } from "./feedback-phrase";
import { createExplosion } from "./tone-explosion";
import * as Tone from "tone";
import type { MusicCue } from "./music-types";
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);
/** Short, bright event gestures stay on the live bus, including a build's breath. */
export function createFeedback(context: Tone.BaseContext, output: Tone.InputNode) {
  const explosion = createExplosion(context, output);
  const synth = new Tone.PolySynth({
    context,
    voice: Tone.FMSynth,
    maxPolyphony: 8,
    options: {
      volume: -13,
      harmonicity: 1.5,
      modulationIndex: 0.8,
      envelope: { attack: 0.003, decay: 0.13, sustain: 0.06, release: 0.12 },
      modulationEnvelope: { attack: 0.002, decay: 0.08, sustain: 0.05, release: 0.1 },
    },
  }).connect(output);
  const fracture = new Tone.PolySynth({
    context,
    voice: Tone.FMSynth,
    maxPolyphony: 8,
    options: {
      volume: -1,
      harmonicity: 3.5,
      modulationIndex: 3,
      envelope: { attack: 0.001, decay: 0.07, sustain: 0, release: 0.06 },
      modulationEnvelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.04 },
    },
  }).connect(output);
  const crackFilter = new Tone.Filter({
    context,
    type: "bandpass",
    frequency: 2400,
    Q: 0.6,
  }).connect(output);
  const crack = new Tone.NoiseSynth({
    context,
    volume: -12,
    envelope: { attack: 0.001, decay: 0.018, sustain: 0, release: 0.015 },
  }).connect(crackFilter);
  return {
    play(cue: MusicCue, time: number): boolean {
      if (cue.voice === "eliminate") {
        explosion.play(time, cue.velocity, cue.note < 60);
        return true;
      }
      if (cue.voice === "breach") {
        fracture.triggerAttackRelease(hz(cue.note), cue.duration, time, cue.velocity);
        crack.triggerAttackRelease(0.025, time, cue.velocity);
        return true;
      }
      return feedbackPhrase(cue, time, (at, note, gain, duration) =>
        synth.triggerAttackRelease(hz(note), duration, at, gain),
      );
    },
    dispose() {
      explosion.dispose();
      synth.dispose();
      fracture.dispose();
      crack.dispose();
      crackFilter.dispose();
    },
  };
}
