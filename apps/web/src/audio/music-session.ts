import { harmonyVariant } from "./arrangement";
import { playbackStats } from "./playback-stats";
import {
  createPlaybackContext,
  releasePlaybackContext,
  primeContext,
  contextRunning,
} from "./mobile-context";
import { createMusicDirector, type MusicFrame } from "./director";
import type { EngineLoader, MusicEngine, MusicStatus } from "./ports";
import type { GameEvent } from "../simulation/types";
import type { LevelStartCue, LevelStartText } from "../session/level-start-cue";
import type { MusicCue, MusicVisuals } from "./music-types";
import { VICTORY_TAIL_SECONDS } from "./victory-outro";

interface Dependencies {
  createContext: () => AudioContext;
  load: EngineLoader;
}
const defaults: Dependencies = {
  createContext: createPlaybackContext,
  load: async (context, onStep, variant) =>
    (await import("./tone-engine")).createToneEngine(context, onStep, { variant }),
};
const START_SOUNDS: Record<LevelStartText, MusicCue> = {
  "3": { voice: "countdown", note: 62, duration: 0.07, velocity: 0.58 },
  "2": { voice: "countdown", note: 69, duration: 0.08, velocity: 0.63 },
  "1": { voice: "countdown", note: 74, duration: 0.1, velocity: 0.7 },
  "GO!": { voice: "countdown", note: 62, notes: [62, 69, 74], duration: 0.21, velocity: 0.85 },
};

/** Owns gesture unlocking, lazy loading and teardown. Audio failure never interrupts the match. */
export function createGameMusic(seed: number, humanSeat: number, dependencies = defaults) {
  let director = createMusicDirector(humanSeat, seed);
  let context: AudioContext | null = null;
  let engine: MusicEngine | null = null;
  let loading: Promise<void> | null = null;
  let unlocked = false;
  let failed = false;
  let disposed = false;
  let enabled = true;
  let volume = 0.45;
  let effectsVolume = 0.45;
  let scoreEnabled = true;
  let wanted = false;
  let ambient = false;
  let applied = "";
  let appliedMix = "";
  let endingUntil = 0;
  let lastStartCue: LevelStartText | null = null;
  const contextChanges: { atMs: number; state: string }[] = [];
  const rememberContext = () => {
    const state = context?.state ?? "unavailable";
    if (contextChanges.at(-1)?.state !== state) {
      contextChanges.push({ atMs: performance.now(), state });
      if (contextChanges.length > 64) contextChanges.shift();
    }
  };
  const sync = () => {
    if (!engine || disposed) return;
    if (!wanted) engine.steer?.(0, 0);
    const mixKey = `${scoreEnabled}:${volume}:${effectsVolume}`;
    if (engine.setMix && mixKey !== appliedMix) {
      engine.setMix(scoreEnabled ? volume : 0, effectsVolume);
      appliedMix = mixKey;
    }
    if (
      endingUntil > (context?.currentTime ?? 0) &&
      enabled &&
      (volume > 0 || effectsVolume > 0) &&
      !failed
    )
      return;
    endingUntil = 0;
    const playing = enabled && wanted && unlocked && !failed && contextRunning(context);
    const key = `${playing}:${scoreEnabled}:${volume}:${effectsVolume}`;
    if (applied === key) return;
    applied = key;
    engine.setPlaying(
      playing,
      engine.setMix ? 1 : Math.max(scoreEnabled ? volume : 0, effectsVolume),
    );
  };
  const fail = () => {
    failed = true;
    try {
      sync();
    } catch {
      /* Audio is optional. */
    }
  };
  const stateChanged = () => {
    rememberContext();
    if (!contextRunning(context)) {
      unlocked = false;
      endingUntil = 0;
    } else unlocked = true;
    try {
      sync();
    } catch {
      fail();
    }
  };
  const close = (host: AudioContext) => {
    host.removeEventListener?.("statechange", stateChanged);
    releasePlaybackContext(host);
    void host.close().catch(() => {});
  };
  return {
    unlock() {
      if (!enabled || disposed || (unlocked && contextRunning(context) && !failed)) return;
      try {
        // Native resume runs inside the Play/Resume click, before any dynamic import awaits.
        context ??= dependencies.createContext();
        const host = context;
        rememberContext();
        host.addEventListener?.("statechange", stateChanged);
        primeContext(host);
        failed = false;
        void host
          .resume()
          .then(() => {
            if (!disposed) {
              rememberContext();
              unlocked = contextRunning(host);
              sync();
            }
          })
          .catch(fail);
        loading ??= dependencies
          .load(host, (step) => director.step(step), harmonyVariant(seed))
          .then((loaded) => {
            if (disposed) {
              loaded.dispose();
              return;
            }
            engine = loaded;
            engine.setAmbient?.(ambient);
            sync();
          })
          .catch(() => {
            loading = null;
            fail();
          });
      } catch {
        fail();
      }
    },
    steer(velocity: number, position: number) {
      if (engine && wanted && enabled && unlocked && !failed) engine.steer?.(velocity, position);
    },
    configure(next: { music: boolean; musicVolume: number; effectsVolume?: number }) {
      scoreEnabled = next.music;
      volume = Number.isFinite(next.musicVolume)
        ? Math.max(0, Math.min(1, next.musicVolume))
        : 0.45;
      const effects = next.effectsVolume ?? (next.music ? volume : 0);
      effectsVolume = Number.isFinite(effects) ? Math.max(0, Math.min(1, effects)) : 0.75;
      enabled = next.music || effectsVolume > 0;
      try {
        sync();
      } catch {
        fail();
      }
    },
    resetRound(seat: number) {
      // Rebase match event IDs and phrases, retaining the engine's harmonic seed and clock.
      humanSeat = seat;
      director = createMusicDirector(seat, seed);
      lastStartCue = null;
      endingUntil = 0;
      engine?.steer?.(0, 0);
    },
    setAmbient(value: boolean) {
      if (ambient === value) return;
      ambient = value;
      engine?.setAmbient?.(value);
    },
    setPlaying(value: boolean) {
      wanted = value;
      try {
        sync();
      } catch {
        fail();
      }
    },
    silence() {
      // Explicit pause/focus loss cancels the tail retained for automatic results.
      wanted = false;
      endingUntil = 0;
      try {
        sync();
      } catch {
        fail();
      }
    },
    observe(
      frame: MusicFrame,
      events: readonly GameEvent[],
      startCue: LevelStartCue | null = null,
    ) {
      if (disposed) return;
      const cues = director.observe(frame, events);
      if (engine && wanted && enabled && unlocked && !failed && !disposed)
        try {
          // Allow for a short gesture-unlock or lazy-load delay near the beat.
          if (startCue && startCue.age < 0.18 && startCue.text !== lastStartCue) {
            lastStartCue = startCue.text;
            if (effectsVolume > 0) cues.push(START_SOUNDS[startCue.text]);
          }
          engine.play(cues);
          const victory = events.find((event) => event.type === "victory");
          if (victory) {
            const won = victory.seat === humanSeat;
            endingUntil = (context?.currentTime ?? 0) + (won ? VICTORY_TAIL_SECONDS : 2);
            engine.steer?.(0, 0);
            ambient = true;
            engine.finish(won);
          }
        } catch {
          fail();
        }
    },
    diagnostics() {
      return {
        kind: "Audio scheduling and context state; optional native playback statistics reported separately",
        playback: playbackStats(context),
        contextChanges: contextChanges.map((change) => ({ ...change })),
        contextState: context?.state ?? "unavailable",
        sampleRate: context?.sampleRate ?? null,
        baseLatency: context?.baseLatency ?? null,
        outputLatency: context?.outputLatency ?? null,
        clockTime: context?.currentTime ?? null,
        musicEnabled: scoreEnabled,
        effectsEnabled: effectsVolume > 0,
        schedule: engine?.diagnostics?.() ?? null,
      };
    },
    snapshot() {
      const status: MusicStatus = !enabled
        ? "off"
        : failed
          ? "unavailable"
          : endingUntil > (context?.currentTime ?? 0)
            ? "ending"
            : wanted && context && !contextRunning(context)
              ? "waiting"
              : engine && unlocked
                ? wanted
                  ? "playing"
                  : "paused"
                : loading
                  ? "loading"
                  : "idle";
      return {
        status: scoreEnabled ? status : ("off" as const),
        needsGesture: enabled && (failed || Boolean(wanted && context && !contextRunning(context))),
        ...director.snapshot(),
        ambient,
      };
    },
    pulse() {
      return enabled &&
        scoreEnabled &&
        (wanted || endingUntil > (context?.currentTime ?? 0)) &&
        volume > 0 &&
        unlocked &&
        !failed &&
        !disposed
        ? (engine?.pulse() ?? 0)
        : 0;
    },
    visuals(): MusicVisuals {
      return enabled &&
        scoreEnabled &&
        (wanted || endingUntil > (context?.currentTime ?? 0)) &&
        volume > 0 &&
        unlocked &&
        !failed &&
        !disposed
        ? (engine?.visuals() ?? { pulse: 0, phase: -1, energy: 0 })
        : { pulse: 0, phase: -1, energy: 0 };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      engine?.dispose();
      if (context) close(context);
    },
  };
}
export type MusicSnapshot = ReturnType<ReturnType<typeof createGameMusic>["snapshot"]>;
