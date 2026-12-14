import { createMaster } from "../apps/web/src/audio/tone-master";
import { harmonyVariant } from "../apps/web/src/audio/arrangement";
import * as Tone from "tone";
import { createMusicDirector, MUSIC_BPM } from "../apps/web/src/audio/director";
import { createInstruments } from "../apps/web/src/audio/tone-instruments";
import type { MusicCue, Voice } from "../apps/web/src/audio/music-types";
import type { GameEvent } from "../apps/web/src/simulation/types";
import { createEventConductor } from "../apps/web/src/audio/event-grid";
import { encodeWave } from "./pcm-wave";

/** Render the actual score and synth graph, including a no-hit audition or isolated stems. */
export async function renderMusicPreview(
  options: {
    duration?: number;
    sampleRate?: number;
    voices?: readonly Voice[];
    hits?: boolean;
    balls?: number;
    seed?: number;
    startStep?: number;
    demo?: "layers" | "success" | "loss" | "duel";
    mix?: { music: number; effects: number };
  } = {},
) {
  const duration = options.duration ?? 74;
  const includeVocals = !options.voices && (options.mix?.music ?? 1) > 0;
  const sampleRate = options.sampleRate ?? 44100;
  let instruments: ReturnType<typeof createInstruments> | undefined,
    master: ReturnType<typeof createMaster> | undefined;
  const only = (cues: readonly MusicCue[]) =>
    options.voices
      ? cues.filter(
          (cue) =>
            options.voices!.includes(cue.voice) || cue.voice === "open" || cue.voice === "breath",
        )
      : cues;
  const audio = await Tone.Offline(
    async (context) => {
      context.destination.volume.value = options.mix ? 0 : 20 * Math.log10(0.45);
      master = createMaster(context, context.destination);
      instruments = createInstruments(context, master.input);
      if (includeVocals) await instruments.setVocals(true);
      if (options.mix) instruments.setMix(options.mix.music, options.mix.effects, 0);
      const director = createMusicDirector(0, options.seed ?? 2026);
      const conductor = createEventConductor(harmonyVariant(options.seed ?? 2026));
      let step = 0,
        eventId = 0;
      context.transport.bpm.value = MUSIC_BPM;
      context.transport.scheduleRepeat((time) => {
        const musicalStep =
          options.demo === "layers" ? 64 + (step % 64) : step + (options.startStep ?? 0);
        const balls =
          options.balls ??
          (options.demo === "layers"
            ? 1 + Math.min(3, Math.floor(step / 64))
            : 1 + Math.min(3, Math.floor(time / 15)));
        const frame = {
          elapsed: time,
          balls,
          alive: options.demo === "duel" ? [true, true] : [true, true, true, true],
        };
        director.observe(frame, []);
        instruments!.play(only(director.step(musicalStep)), time, "music");
        if (includeVocals) instruments!.playVocals(musicalStep, time);
        const events: GameEvent[] = [];
        if (options.demo === "duel" && step % 64 === 37)
          events.push({
            id: eventId++,
            tick: step,
            type: "wall",
            recovered: true,
            seat: -1,
            piece: null,
            position: { x: 5, y: 0 },
          });
        if (options.demo === "duel" && step % 8 === 2)
          events.push({
            id: eventId++,
            tick: step,
            type: "paddle",
            seat: Math.floor(step / 8) % 2,
            piece: null,
            position: { x: 0, y: 0 },
          });
        if (options.demo !== "duel" && options.hits !== false && step >= 32 && step % 14 === 4)
          events.push({
            id: eventId++,
            tick: step,
            type: "paddle",
            seat: 0,
            piece: null,
            position: { x: 0, y: 0 },
          });
        if (
          (["success", "loss"].includes(options.demo ?? "") && step === 8) ||
          (options.hits !== false && [144, 304].includes(step))
        )
          events.push({
            id: eventId++,
            tick: step,
            type: "damage",
            seat: options.demo === "loss" ? 0 : 1,
            attackerSeat: options.demo === "loss" ? 1 : 0,
            piece: 0,
            position: { x: 0, y: 0 },
          });
        const cues = director.observe(frame, events);
        for (const planned of conductor.plan(cues, time + 0.027, { time, step: musicalStep }))
          instruments!.play(only([planned.cue]), planned.time);
        step++;
      }, "16n");
      context.transport.start(0);
    },
    duration,
    2,
    sampleRate,
  );
  const channels = [audio.getChannelData(0), audio.getChannelData(1)];
  const sections = [
    { section: "intro", from: 0, to: 64 },
    { section: "groove", from: 64, to: 128 },
    { section: "breakdown", from: 128, to: 192 },
    { section: "build", from: 192, to: 256 },
    { section: "drop", from: 256, to: 384 },
    { section: "melodic", from: 384, to: 512 },
  ].map(({ section, from, to }) => {
    const start = Math.floor(((from * 60) / MUSIC_BPM / 4) * sampleRate),
      end = Math.min(channels[0]!.length, Math.floor(((to * 60) / MUSIC_BPM / 4) * sampleRate));
    let sum = 0;
    for (let i = start; i < end; i++) sum += channels[0]![i]! ** 2;
    return { section, rms: end > start ? Math.sqrt(sum / (end - start)) : 0 };
  });
  const encoded = encodeWave(channels, sampleRate);
  instruments?.dispose();
  master?.dispose();
  audio.dispose();
  return {
    ...encoded,
    duration,
    sampleRate,
    bpm: MUSIC_BPM,
    sections: options.demo || options.startStep ? [] : sections,
  };
}
