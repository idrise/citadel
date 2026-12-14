import { createMaster } from "./tone-master";
import { feedbackPhrase } from "./feedback-phrase";
import * as Tone from "tone";
import { MUSIC_BPM, type MusicCue } from "./director";
import { createInstruments } from "./tone-instruments";
import type { MusicEngine } from "./ports";
import { createBeatEnvelope } from "./beat-envelope";
import { createEventConductor, type GridAnchor } from "./event-grid";
import { createScheduleWindow, MUSIC_LOOK_AHEAD, MUSIC_TICK_INTERVAL } from "./schedule-window";
import { createAmbientMix } from "./ambient";

let replacedDefaultContext = false;

export function createToneEngine(
  native: AudioContext,
  onStep: (step: number) => readonly MusicCue[],
  options: { variant?: number; lookAhead?: number } = {},
): MusicEngine {
  // Tone's public entrypoint creates a default context. Replace it with our gesture-unlocked
  // owned context, and close the unused default rather than leaving a second worker/context alive.
  if (!replacedDefaultContext) {
    Tone.getContext().dispose();
    replacedDefaultContext = true;
  }
  const lookAhead = options.lookAhead ?? MUSIC_LOOK_AHEAD;
  const context = new Tone.Context({
    context: native,
    lookAhead,
    updateInterval: MUSIC_TICK_INTERVAL,
  });
  Tone.setContext(context);
  const gate = native.createGain();
  gate.gain.value = 0;
  gate.connect(native.destination);
  const master = createMaster(context, gate);
  const instruments = createInstruments(context, master.input);
  const transport = context.transport;
  transport.bpm.value = MUSIC_BPM;
  let step = 0;
  let running = false;
  let scoreAudible = true,
    effectsAudible = true;
  const mix = createAmbientMix(options.variant);
  const beats = createBeatEnvelope();
  const conductor = createEventConductor(options.variant);
  let anchor: GridAnchor = { time: native.currentTime + lookAhead, step: 0 };
  const acceptStep = createScheduleWindow();
  const event = transport.scheduleRepeat((time) => {
    anchor = { time, step };
    const { cues, energy } = mix.step(step, onStep(step));
    step++;
    if (!acceptStep(time, native.currentTime)) return;
    beats.scheduleEnergy(time, energy);
    for (const cue of cues) {
      if (
        (cue.voice === "pulse" && !cues.some((c) => c.voice === "lead")) ||
        cue.voice === "lead" ||
        cue.voice === "organ" ||
        cue.voice === "pluck"
      )
        beats.scheduleNote(time, cue.note, cue.velocity);
      if (cue.voice === "kick") beats.schedule(time, cue.velocity);
      else if (cue.voice === "pad" && !cues.some((item) => item.voice === "kick"))
        beats.schedule(time, 0.4);
    }
    if (scoreAudible) {
      instruments.play(cues, time, "music");
      instruments.playVocals(anchor.step, time);
    }
  }, "16n");
  return {
    diagnostics: () => ({
      ...acceptStep.snapshot(),
      lookAheadMs: lookAhead * 1000,
      updateIntervalMs: MUSIC_TICK_INTERVAL * 1000,
      running,
    }),
    steer: (velocity, position) => instruments.steer(effectsAudible ? velocity : 0, position),
    setMix(music, effects) {
      scoreAudible = music > 0;
      void instruments.setVocals(scoreAudible);
      effectsAudible = effects > 0;
      instruments.setMix(music, effects, native.currentTime);
      if (!effectsAudible) instruments.steer(0, 0);
    },
    play(cues) {
      if (!effectsAudible) return;
      for (const planned of conductor.plan(cues, native.currentTime, anchor)) {
        const { cue, time } = planned;
        instruments.play([cue], time);
        if (feedbackPhrase(cue, time, (at, note, gain) => beats.scheduleNote(at, note, gain)))
          continue;
        if (["hit", "answer", "ricochet", "breach", "unlock"].includes(cue.voice))
          for (const note of cue.notes ?? [cue.note]) beats.scheduleNote(time, note, cue.velocity);
      }
    },
    pulse: () => (running ? beats.read(native.currentTime) : 0),
    visuals: () => (running ? beats.frame(native.currentTime) : { pulse: 0, phase: -1, energy: 0 }),
    setPlaying(value, volume) {
      const now = native.currentTime;
      if (!value) instruments.steer(0, 0);
      gate.gain.cancelScheduledValues(now);
      gate.gain.setTargetAtTime(value ? volume : 0, now, 0.008);
      if (value === running) return;
      running = value;
      if (value) {
        acceptStep.resume();
        anchor = { time: now + lookAhead, step };
        conductor.reset();
        transport.start(now + lookAhead);
      } else transport.pause(now);
    },
    setAmbient: (value) => mix.setAmbient(value),
    finish(won = false) {
      mix.setAmbient(true);
      mix.finish(won);
    },
    dispose() {
      gate.gain.cancelScheduledValues(native.currentTime);
      gate.gain.value = 0;
      transport.clear(event);
      instruments.dispose();
      master.dispose();
      gate.disconnect();
      context.dispose();
    },
  };
}
