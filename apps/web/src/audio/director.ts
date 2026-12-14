import { harmonyVariant } from "./arrangement";
import type { RallyMusic } from "./rally-music";
import { MAX_PLAYERS } from "../simulation/player-count";
import type { GameEvent } from "../simulation/types";

import { arrangementAt } from "./arrangement";
import { composeStep } from "./score";
import { ballTier } from "./ball-layers";
import { SIXTEENTH, type MusicFrame, type MusicCue, type Voice } from "./music-types";
export { MUSIC_BPM, SIXTEENTH } from "./music-types";
export type { MusicCue, MusicFrame } from "./music-types";

interface Part {
  streak: number;
  phrase: number[];
}
const SCALE = [62, 65, 67, 69, 72, 74, 77]; // D minor pentatonic, shared by every seat.
const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** Musical state only. It observes events, never changes match state or consumes match RNG. */
export function createMusicDirector(humanSeat: number, seed: number) {
  const parts: Part[] = Array.from({ length: MAX_PLAYERS }, () => ({ streak: 0, phrase: [] }));
  let frame: MusicFrame = { elapsed: 0, balls: 1, alive: Array<boolean>(MAX_PLAYERS).fill(true) };
  let lastEvent = -1;
  let musicalStep = 0;
  let activeBalls = 1;
  let recoveryStart = -Infinity;
  const rally: RallyMusic = { recoveryStep: Infinity };
  // Read the circular phrase in playing order, even after its sixteenth hit.
  const recent = (seat: number) => {
    const { streak, phrase } = parts[seat]!;
    return Array.from(
      { length: Math.min(streak, 3) },
      (_, i) => phrase[(Math.max(0, streak - 3) + i) % 16]!,
    );
  };
  const focus = () => {
    if (frame.alive[humanSeat]) return humanSeat;
    return parts.reduce(
      (best, part, seat) => (frame.alive[seat] && part.streak > parts[best]!.streak ? seat : best),
      frame.alive.findIndex(Boolean) < 0 ? humanSeat : frame.alive.findIndex(Boolean),
    );
  };
  const intensity = () => clamp(frame.elapsed / 100 + Math.max(0, frame.balls - 1) * 0.13);
  const cue = (
    voice: Voice,
    note: number,
    velocity: number,
    duration = SIXTEENTH * 0.75,
  ): MusicCue => ({ voice, note, duration, velocity });
  return {
    observe(next: MusicFrame, events: readonly GameEvent[]): MusicCue[] {
      frame = next;
      const cues: MusicCue[] = [];
      for (const event of events) {
        if (event.id <= lastEvent) continue;
        lastEvent = event.id;
        if (event.type === "wall" || event.type === "ball" || event.type === "shield") {
          if (event.recovered && musicalStep - recoveryStart >= 4) recoveryStart = musicalStep + 1;
          cues.push(cue("ricochet", 74, 0.65, 0.045));
          continue;
        }
        if (event.type === "launch")
          cues.push(cue("serve", 69, event.seat === humanSeat ? 0.38 : 0.12, 0.1));
        if (event.type === "victory" && event.seat === humanSeat) {
          cues.push(cue("victory", 86, 0.8, 1.2));
        }
        if (event.type === "elimination")
          cues.push(
            cue(
              "eliminate",
              event.seat === humanSeat ? 38 : 81,
              event.seat === humanSeat ? 0.85 : 0.7,
              0.6,
            ),
          );
        if (event.type === "collection" || event.type === "powerup")
          cues.push(
            cue(
              "success",
              event.seat === humanSeat ? 88 : 76,
              event.seat === humanSeat ? 0.85 : 0.3,
              0.35,
            ),
          );
        if (event.type === "supply") cues.push(cue("unlock", 81, 0.25, 0.2));
        if (event.type === "arrival") cues.push(cue("unlock", 74, 0.55, 0.35));
        const part = parts[event.seat];
        if (!part) continue;
        if (event.type === "paddle") {
          part.streak++;
          const direction = event.impact?.outgoing ?? { x: 1, y: 0 };
          const placement = Math.floor(
            ((Math.atan2(direction.y, direction.x) + Math.PI) / (2 * Math.PI)) * 7,
          );
          const note =
            SCALE[((seed >>> 0) + event.seat * 3 + part.streak * 5 + placement) % SCALE.length]!;
          if (part.phrase.length < 16) part.phrase.push(note);
          else part.phrase[(part.streak - 1) % 16] = note;
          cues.push(cue("hit", note, event.seat === humanSeat ? 0.95 : 0.65, 0.12));
        } else if (event.type === "damage") {
          part.streak = 0;
          part.phrase = [];
          if (event.seat === humanSeat) cues.push(cue("damage", 50, 0.95, 0.65));
          else {
            // Every rival capsule needs its own reliable break cue. Wall ticks
            // share a throttle and could previously swallow an unrelated breach.
            cues.push(cue("breach", 79, event.attackerSeat === humanSeat ? 0.85 : 0.6, 0.12));
            if (event.attackerSeat === humanSeat) {
              cues.push(cue("success", 81, 0.8, 0.55));
            }
          }
        }
      }
      return cues;
    },
    step(step: number): MusicCue[] {
      musicalStep = step;
      if (step % 16 === 0) {
        activeBalls = ballTier(frame.balls);
        const survivors = frame.alive.flatMap((live, id) => (live ? [id] : []));
        if (survivors.length === 2) {
          const first = focus();
          rally.duet = [recent(first), recent(survivors.find((id) => id !== first)!)];
        } else delete rally.duet;
      }
      rally.recoveryStep = step - recoveryStart;
      const part = parts[focus()]!;
      return composeStep(
        step,
        part.phrase,
        part.streak,
        intensity(),
        activeBalls,
        harmonyVariant(seed),
        seed,
        rally,
      );
    },
    snapshot() {
      const seat = focus(),
        part = parts[seat]!;
      return {
        section: arrangementAt(musicalStep).section,
        energy: arrangementAt(musicalStep).energy,
        intensity: intensity(),
        streak: part.streak,
        notes: part.phrase.length,
        layers: activeBalls,
        seat,
      };
    },
  };
}
export type MusicDirector = ReturnType<typeof createMusicDirector>;
