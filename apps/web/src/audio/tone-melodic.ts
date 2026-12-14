import * as Tone from "tone";
import { MUSIC_BPM, type MusicCue } from "./music-types";
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
export function createMelodic(context: Tone.BaseContext, output: Tone.InputNode) {
  const delay = new Tone.PingPongDelay({
    context,
    delayTime: (60 / MUSIC_BPM) * 0.75,
    feedback: 0.34,
    wet: 0.22,
  }).connect(output);
  const leadFilter = new Tone.Filter({
    context,
    frequency: 2600,
    type: "lowpass",
    rolloff: -24,
    Q: 0.8,
  }).connect(delay);
  const leadPan = new Tone.Panner({ context, pan: 0 }).connect(leadFilter);
  const lead = new Tone.PolySynth({
    context,
    voice: Tone.Synth,
    maxPolyphony: 6,
    options: {
      volume: -5.5,
      oscillator: { type: "custom", partials: [1, 0.34, 0.12, 0.4, 0.02, 0.16, 0, 0.09] },
      envelope: { attack: 0.002, decay: 0.26, sustain: 0.1, release: 0.21 },
    },
  }).connect(leadPan);
  // The rounder pulse shares the lead's dotted-eighth reflections.
  const pulse = new Tone.Synth({
    context,
    volume: -9.5,
    oscillator: { type: "custom", partials: [1, 0.08, 0.24, 0, 0.08] },
    envelope: { attack: 0.004, decay: 0.27, sustain: 0.16, release: 0.14 },
  }).connect(delay);
  const padPan = new Tone.Panner({ context, pan: -0.12 }).connect(delay);
  const padFilter = new Tone.Filter({
    context,
    frequency: 1200,
    type: "lowpass",
    rolloff: -24,
  }).connect(padPan);
  const pad = new Tone.PolySynth({
    context,
    voice: Tone.Synth,
    maxPolyphony: 8,
    options: {
      volume: -13,
      oscillator: { type: "fatsawtooth", count: 2, spread: 6 },
      envelope: { attack: 0.42, decay: 0.55, sustain: 0.72, release: 0.68 },
    },
  }).connect(padFilter);
  const organPan = new Tone.Panner({ context, pan: -0.22 }).connect(output);
  const organ = new Tone.PolySynth({
    context,
    voice: Tone.Synth,
    maxPolyphony: 4,
    options: {
      volume: -14,
      oscillator: { type: "custom", partials: [1, 0.44, 0.28, 0.12] },
      envelope: { attack: 0.004, decay: 0.07, sustain: 0.18, release: 0.045 },
    },
  }).connect(organPan);
  const bassGain = new Tone.Gain({ context, gain: 1 }).connect(output);
  const bass = new Tone.MonoSynth({
    context,
    volume: -9.5,
    oscillator: { type: "sawtooth" },
    filter: { Q: 1.4, type: "lowpass", rolloff: -24 },
    envelope: { attack: 0.009, decay: 0.17, sustain: 0.45, release: 0.055 },
    filterEnvelope: {
      attack: 0.002,
      decay: 0.14,
      sustain: 0.1,
      release: 0.08,
      baseFrequency: 140,
      octaves: 2.25,
    },
  }).connect(bassGain);
  const sub = new Tone.Synth({
    context,
    volume: -14,
    oscillator: { type: "sine" },
    envelope: { attack: 0.012, decay: 0.22, sustain: 0.4, release: 0.08 },
  }).connect(bassGain);
  const arpPan = new Tone.Panner({ context, pan: 0.18 }).connect(delay);
  const pluck = new Tone.Synth({
    context,
    volume: -14,
    oscillator: { type: "custom", partials: [1, 0.18, 0.48, 0.06, 0.22] },
    envelope: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.09 },
  }).connect(arpPan);
  const arp = new Tone.FMSynth({
    context,
    volume: -16,
    harmonicity: 2,
    modulationIndex: 1.4,
    envelope: { attack: 0.003, decay: 0.08, sustain: 0, release: 0.08 },
  }).connect(arpPan);
  const player = new Tone.FMSynth({
    context,
    volume: -18,
    harmonicity: 1.5,
    modulationIndex: 1.8,
    envelope: { attack: 0.003, decay: 0.1, sustain: 0, release: 0.08 },
  }).connect(delay);
  const riseFilter = new Tone.Filter({ context, type: "bandpass", frequency: 700, Q: 0.7 }).connect(
    output,
  );
  const rise = new Tone.NoiseSynth({
    context,
    volume: -22,
    envelope: { attack: 0.07, decay: 0.05, sustain: 0.5, release: 0.01 },
  }).connect(riseFilter);
  return {
    duck(time: number) {
      bassGain.gain.setValueAtTime(0.2, time);
      bassGain.gain.setValueAtTime(0.2, time + 0.045);
      bassGain.gain.exponentialRampToValueAtTime(1, time + 0.17);
    },
    play(cue: MusicCue, time: number) {
      const { voice, duration, velocity } = cue,
        brightness = cue.brightness ?? 0.6;
      if (voice === "lead") {
        leadPan.pan.setTargetAtTime(Math.max(-0.2, Math.min(0.2, cue.pan ?? 0)), time, 0.08);
        delay.wet.setTargetAtTime(Math.max(0.1, Math.min(0.35, cue.echo ?? 0.22)), time, 0.08);
        leadFilter.frequency.setTargetAtTime(720 + brightness * 4100, time, 0.035);
        // Share the lead's power between the two octaves at the drop.
        const notes = cue.notes ?? [cue.note];
        lead.triggerAttackRelease(
          notes.map(hz),
          duration,
          time,
          velocity / Math.sqrt(notes.length),
        );
      } else if (voice === "pulse")
        pulse.triggerAttackRelease(hz(cue.note), duration, time, velocity);
      else if (voice === "pad") {
        padFilter.frequency.setValueAtTime(420 + brightness * 1100, time);
        pad.triggerAttackRelease((cue.notes ?? [cue.note]).map(hz), duration, time, velocity);
      } else if (voice === "organ") {
        organ.triggerAttackRelease((cue.notes ?? [cue.note]).map(hz), duration, time, velocity);
      } else if (voice === "pluck") {
        pluck.triggerAttackRelease(hz(cue.note), duration, time, velocity);
      } else if (voice === "bass") {
        bass.filter.detune.setValueAtTime((brightness - 0.5) * 1800, time);
        bass.triggerAttackRelease(hz(cue.note), duration, time, velocity);
      } else if (voice === "sub") sub.triggerAttackRelease(hz(cue.note), duration, time, velocity);
      else if (voice === "arp") arp.triggerAttackRelease(hz(cue.note), duration, time, velocity);
      else if (voice === "player")
        player.triggerAttackRelease(hz(cue.note), duration, time, velocity);
      else if (voice === "riser") {
        riseFilter.frequency.setValueAtTime(500 + brightness * 6500, time);
        rise.triggerAttackRelease(duration, time, velocity);
      }
    },
    dispose() {
      for (const node of [
        lead,
        pulse,
        leadPan,
        leadFilter,
        pad,
        padFilter,
        organ,
        organPan,
        padPan,
        bass,
        sub,
        bassGain,
        arp,
        pluck,
        arpPan,
        player,
        rise,
        riseFilter,
        delay,
      ])
        node.dispose();
    },
  };
}
