import { createVocalPart } from "./tone-vocals";
import { createPaddleSwish } from "./tone-swish";
import * as Tone from "tone";
import type { MusicCue } from "./music-types";
import { createMelodic } from "./tone-melodic";
import { createReactiveVoices } from "./tone-reactive";
import { createFeedback } from "./tone-feedback";
import { createDrums } from "./tone-drums";
import { createImpactFeedback } from "./tone-impacts";

// Effects need room above the score even when their slider is already at maximum.
const EFFECTS_GAIN = 10 ** (5 / 20);

/** Independent dynamics keep the score from suppressing live gameplay feedback. */
export function createInstruments(context: Tone.BaseContext, output: Tone.InputNode) {
  const compressor = new Tone.Compressor({
    context,
    threshold: -12,
    ratio: 2.5,
    attack: 0.008,
    release: 0.12,
  }).connect(output);
  const effectsCompressor = new Tone.Compressor({
    context,
    threshold: -10,
    ratio: 4,
    attack: 0.001,
    release: 0.08,
  }).connect(output);
  const scoreLevel = new Tone.Gain({ context, gain: 1 }).connect(compressor);
  const effectsLevel = new Tone.Gain({ context, gain: EFFECTS_GAIN }).connect(effectsCompressor);
  const arranged = new Tone.Gain({ context, gain: 1 }).connect(scoreLevel);
  const swish = createPaddleSwish(context, effectsLevel);
  const melodic = createMelodic(context, arranged);
  const drums = createDrums(context, arranged, effectsLevel);
  const feedback = createFeedback(context, effectsLevel);
  const impacts = createImpactFeedback(context, effectsLevel);
  const reactive = createReactiveVoices(context, arranged, effectsLevel);
  let vocals: ReturnType<typeof createVocalPart> | undefined;
  return {
    setVocals(enabled: boolean) {
      if (enabled) {
        vocals ??= createVocalPart(context, arranged);
        return vocals.ready;
      }
      vocals?.dispose();
      vocals = undefined;
    },
    playVocals(step: number, time: number) {
      vocals?.play(step, time);
    },
    steer: swish.steer,
    setMix(music: number, effects: number, time: number) {
      for (const [bus, value] of [
        [scoreLevel, music],
        [effectsLevel, effects * EFFECTS_GAIN],
      ] as const) {
        bus.gain.cancelScheduledValues(time);
        bus.gain.setTargetAtTime(value, time, 0.015);
      }
    },
    play(cues: readonly MusicCue[], time: number, source: "music" | "effects" = "effects") {
      for (const cue of cues) {
        const at = time;
        if (cue.voice === "breath") {
          arranged.gain.setTargetAtTime(0, at, 0.008);
        } else if (cue.voice === "open") {
          arranged.gain.setTargetAtTime(1, at, 0.01);
        } else {
          if (cue.voice === "kick") melodic.duck(at);
          if (
            !impacts.play(cue, at) &&
            !feedback.play(cue, at) &&
            !reactive.play(cue, at, source === "effects") &&
            !drums.play(cue, at)
          )
            melodic.play(cue, at);
        }
      }
    },
    dispose() {
      vocals?.dispose();
      swish.dispose();
      feedback.dispose();
      impacts.dispose();
      reactive.dispose();
      melodic.dispose();
      drums.dispose();
      arranged.dispose();
      scoreLevel.dispose();
      effectsLevel.dispose();
      compressor.dispose();
      effectsCompressor.dispose();
    },
  };
}
