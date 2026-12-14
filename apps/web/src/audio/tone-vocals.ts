import * as Tone from "tone";
import { SIXTEENTH } from "./music-types";
import { TAKES, vocalAt, type Take } from "./vocal-phrase";

// Shared by the dry voice and the echo send, before the music fader.
const VOCAL_GAIN = 0.29;

async function loadTake(context: Tone.BaseContext, take: Take, signal: AbortSignal) {
  const response = await fetch(new URL(`./vocals/${take}.wav`, import.meta.url), { signal });
  if (!response.ok) throw new Error(`Cannot load vocal ${take}`);
  return context.decodeAudioData(await response.arrayBuffer());
}

// A dry centre voice stays intelligible. Only the quieter returns pass through
// the low-pass filter. The whole part shares the music fader and breath gate.
export function createVocalPart(
  context: Tone.BaseContext,
  output: Tone.InputNode,
  load = loadTake,
) {
  const abort = new AbortController();
  const buffers = new Map<Take, AudioBuffer>();
  const active = new Set<Tone.ToneBufferSource>();
  const echo = new Tone.PingPongDelay({
    context,
    delayTime: 6 * SIXTEENTH,
    feedback: 0.24,
    wet: 1,
  }).connect(output);
  const filter = new Tone.Filter({ context, frequency: 2300, type: "lowpass" }).connect(echo);
  const send = new Tone.Gain({ context, gain: 0.26 }).connect(filter);
  const ready = Promise.all(
    TAKES.map(async (take) => {
      try {
        const buffer = await load(context, take, abort.signal);
        if (!abort.signal.aborted) buffers.set(take, buffer);
      } catch {
        // An unavailable clip must not interrupt gameplay or the rest of the score.
      }
    }),
  );
  return {
    ready,
    play(step: number, time: number) {
      const take = vocalAt(step);
      if (!take) return;
      const buffer = buffers.get(take);
      if (!buffer) return;
      const source = new Tone.ToneBufferSource({
        context,
        url: buffer,
        onended: () => active.delete(source),
      });
      source.connect(output);
      source.connect(send);
      active.add(source);
      source.start(time, 0, undefined, VOCAL_GAIN);
    },
    dispose() {
      abort.abort();
      for (const source of active) source.dispose();
      active.clear();
      buffers.clear();
      send.dispose();
      filter.dispose();
      echo.dispose();
    },
  };
}
