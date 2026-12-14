import { expect, it, vi } from "vite-plus/test";
import { createGameMusic } from "./music-session";
import type { MusicEngine } from "./ports";
const frame = { elapsed: 1, balls: 1, alive: [true, true, true, true] };
const hit = {
  id: 0,
  tick: 0,
  type: "paddle" as const,
  seat: 0,
  piece: null,
  position: { x: 0, y: 0 },
};
const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};
function fixture() {
  const host = {
    currentTime: 0,
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
  };
  const engine: MusicEngine = {
    play: vi.fn(),
    setPlaying: vi.fn(),
    pulse: vi.fn(() => 0.8),
    visuals: vi.fn(() => ({ pulse: 0.8, phase: 0.2, energy: 0.5 })),
    finish: vi.fn(),
    dispose: vi.fn(),
  };
  const deps = {
    createContext: vi.fn(() => host as unknown as AudioContext),
    load: vi.fn(async () => engine),
  };
  return { host, engine, deps, music: createGameMusic(2026, 0, deps) };
}
it("creates/resumes audio only on a gesture, and pauses/mutes live notes and visual beats", async () => {
  const { host, engine, deps, music } = fixture();
  music.setPlaying(true);
  expect(deps.createContext).not.toHaveBeenCalled();
  music.unlock();
  expect(host.resume).toHaveBeenCalledOnce();
  await flush();
  expect(engine.setPlaying).toHaveBeenLastCalledWith(true, 0.45);
  expect(music.snapshot().status).toBe("playing");
  expect(music.pulse()).toBe(0.8);
  expect(music.visuals()).toEqual({ pulse: 0.8, phase: 0.2, energy: 0.5 });
  music.observe(frame, [hit]);
  expect(engine.play).toHaveBeenCalledOnce();
  music.setPlaying(false);
  expect(engine.setPlaying).toHaveBeenLastCalledWith(false, 0.45);
  expect(music.pulse()).toBe(0);
  expect(music.snapshot().status).toBe("paused");
  expect(music.visuals()).toEqual({ pulse: 0, phase: -1, energy: 0 });
  music.observe(frame, [{ ...hit, id: 1 }]);
  expect(engine.play).toHaveBeenCalledOnce();
  music.configure({ music: false, musicVolume: 0.2 });
  expect(music.snapshot().status).toBe("off");
  music.unlock();
  expect(host.resume).toHaveBeenCalledOnce();
  music.configure({ music: true, musicVolume: 0 });
  music.setPlaying(true);
  expect(music.pulse()).toBe(0);
  music.dispose();
  music.dispose();
  expect(engine.dispose).toHaveBeenCalledOnce();
  expect(host.close).toHaveBeenCalledOnce();
});
it("does not resurrect audio when a lazy import completes after teardown", async () => {
  const { host, engine } = fixture();
  let complete!: (engine: MusicEngine) => void;
  const music = createGameMusic(2026, 0, {
    createContext: () => host as unknown as AudioContext,
    load: () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  });
  music.unlock();
  music.setPlaying(true);
  music.dispose();
  complete(engine);
  await flush();
  expect(engine.dispose).toHaveBeenCalledOnce();
  expect(engine.setPlaying).not.toHaveBeenCalled();
  expect(music.pulse()).toBe(0);
});
it("contains unsupported audio, rejected imports and playback errors", async () => {
  const missing = createGameMusic(1, 0, {
    createContext: () => {
      throw Error("unsupported");
    },
    load: vi.fn(),
  });
  expect(() => missing.unlock()).not.toThrow();
  expect(missing.snapshot().status).toBe("unavailable");
  const { music, deps, engine } = fixture();
  deps.load.mockRejectedValueOnce(Error("offline"));
  music.unlock();
  await flush();
  expect(music.snapshot().status).toBe("unavailable");
  music.unlock();
  music.setPlaying(true);
  await flush();
  expect(music.snapshot().status).toBe("playing");
  vi.mocked(engine.play).mockImplementation(() => {
    throw Error("device lost");
  });
  expect(() => music.observe(frame, [hit])).not.toThrow();
  expect(music.snapshot().status).toBe("unavailable");
  expect(music.pulse()).toBe(0);
  music.dispose();
  missing.dispose();
});

it("lets the final victory phrase resolve without delaying results, while mute can still cut it", async () => {
  const { music, engine, host } = fixture();
  music.unlock();
  music.setPlaying(true);
  await flush();
  music.observe(frame, [
    { ...hit, type: "damage" },
    { ...hit, id: 1, type: "victory" },
  ]);
  expect(engine.finish).toHaveBeenCalledOnce();
  music.setPlaying(false);
  expect(music.snapshot().status).toBe("ending");
  expect(engine.setPlaying).toHaveBeenLastCalledWith(true, 0.45);
  expect(engine.finish).toHaveBeenLastCalledWith(true);
  host.currentTime = 6.1;
  music.setPlaying(false);
  expect(engine.setPlaying).toHaveBeenLastCalledWith(false, 0.45);
  music.dispose();
});

it("can mute the final victory tail immediately", async () => {
  const { music, engine } = fixture();
  music.unlock();
  music.setPlaying(true);
  await flush();
  music.observe(frame, [
    { ...hit, type: "damage" },
    { ...hit, id: 1, type: "victory" },
  ]);
  music.setPlaying(false);
  music.configure({ music: false, musicVolume: 0.45 });
  expect(music.snapshot().status).toBe("off");
  expect(engine.setPlaying).toHaveBeenLastCalledWith(false, 0);
  music.dispose();
});

it("cuts the final victory tail on explicit pause or focus loss", async () => {
  const { music, engine } = fixture();
  music.unlock();
  music.setPlaying(true);
  await flush();
  music.observe(frame, [{ ...hit, type: "victory" }]);
  music.setPlaying(false);
  expect(music.snapshot().status).toBe("ending");
  music.silence();
  expect(music.snapshot().status).toBe("paused");
  expect(engine.setPlaying).toHaveBeenLastCalledWith(false, 0.45);
  music.setPlaying(false);
  expect(music.snapshot().status).toBe("paused");
  music.dispose();
});
it("reports an interrupted Safari context honestly and recovers on the next explicit gesture", async () => {
  const { host, engine, deps } = fixture();
  const events = new EventTarget();
  let state = "suspended";
  Object.assign(host, {
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  });
  Object.defineProperty(host, "state", { get: () => state });
  host.resume.mockImplementation(async () => {
    state = "running";
    events.dispatchEvent(new Event("statechange"));
  });
  const music = createGameMusic(1, 0, deps);
  music.setPlaying(true);
  music.unlock();
  await flush();
  expect(music.snapshot().status).toBe("playing");
  state = "interrupted";
  events.dispatchEvent(new Event("statechange"));
  expect(music.snapshot().status).toBe("waiting");
  expect(engine.setPlaying).toHaveBeenLastCalledWith(false, 0.45);
  expect(music.pulse()).toBe(0);
  // Safari can resolve resume while still interrupted. Do not show a false playing status.
  host.resume.mockImplementationOnce(async () => {});
  music.unlock();
  await flush();
  expect(music.snapshot().status).toBe("waiting");
  music.unlock();
  await flush();
  expect(music.snapshot().status).toBe("playing");
  expect(deps.createContext).toHaveBeenCalledOnce();
  expect(deps.load).toHaveBeenCalledOnce();
  music.dispose();
});

it("keeps impacts enabled with the score muted, independently updates both buses and silences all on pause", async () => {
  const { music, engine, host } = fixture();
  engine.setMix = vi.fn();
  music.configure({ music: false, musicVolume: 0, effectsVolume: 0.8 });
  music.setPlaying(true);
  music.unlock();
  await flush();
  expect(engine.setMix).toHaveBeenLastCalledWith(0, 0.8);
  expect(engine.setPlaying).toHaveBeenLastCalledWith(true, 1);
  music.observe(frame, [hit]);
  expect(engine.play).toHaveBeenCalledOnce();
  expect(music.pulse()).toBe(0);
  expect(music.snapshot().status).toBe("off");
  music.configure({ music: true, musicVolume: 0.2, effectsVolume: 0 });
  expect(engine.setMix).toHaveBeenLastCalledWith(0.2, 0);
  music.silence();
  expect(engine.setPlaying).toHaveBeenLastCalledWith(false, 1);
  music.configure({ music: false, musicVolume: 0, effectsVolume: 0 });
  music.unlock();
  expect(host.resume).toHaveBeenCalledOnce();
  music.dispose();
});

it("plays the four start sounds once through effects, without replaying a frozen or stale cue", async () => {
  const { music, engine } = fixture();
  music.configure({ music: false, musicVolume: 0, effectsVolume: 0.8 });
  music.setPlaying(true);
  music.unlock();
  await flush();
  music.observe(frame, [], { text: "3", age: 0.02 });
  music.observe(frame, [], { text: "3", age: 0.04 });
  music.silence();
  music.observe(frame, [], { text: "2", age: 0.03 });
  music.setPlaying(true);
  music.observe(frame, [], { text: "2", age: 0.03 });
  music.observe(frame, [], { text: "1", age: 0.24 });
  music.observe(frame, [], { text: "1", age: 0.02 });
  music.observe(frame, [], { text: "GO!", age: 0 });
  const cues = vi.mocked(engine.play).mock.calls.flatMap(([cues]) => cues);
  expect(cues.map((cue) => [cue.voice, cue.note])).toEqual([
    ["countdown", 62],
    ["countdown", 69],
    ["countdown", 74],
    ["countdown", 62],
  ]);
  expect(cues.at(-1)?.notes).toEqual([62, 69, 74]);
  music.configure({ music: true, musicVolume: 0.4, effectsVolume: 0 });
  music.observe(frame, [], { text: "3", age: 0 });
  expect(engine.play).toHaveBeenLastCalledWith([]);
  music.dispose();
});

it("applies either volume immediately during the result tail while leaving the other bus audible", async () => {
  const { music, engine } = fixture();
  engine.setMix = vi.fn();
  music.configure({ music: true, musicVolume: 0.45, effectsVolume: 0.75 });
  music.setPlaying(true);
  music.unlock();
  await flush();
  music.observe(frame, [{ ...hit, type: "victory", seat: 0 }]);
  music.setPlaying(false);
  music.configure({ music: true, musicVolume: 0.2, effectsVolume: 0 });
  expect(engine.setMix).toHaveBeenLastCalledWith(0.2, 0);
  music.configure({ music: false, musicVolume: 0, effectsVolume: 0.6 });
  expect(engine.setMix).toHaveBeenLastCalledWith(0, 0.6);
  music.dispose();
});
it("exports bounded context changes, optional native underruns, and scheduling counters without changing playback", async () => {
  const { engine } = fixture();
  const events = new EventTarget();
  const host = {
    state: "suspended",
    currentTime: 1,
    sampleRate: 48000,
    baseLatency: 0.01,
    outputLatency: 0.02,
    playbackStats: { underrunEvents: 2, underrunDuration: 0.004, totalDuration: 10 },
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    resume: async () => {
      host.state = "running";
      events.dispatchEvent(new Event("statechange"));
    },
    close: async () => {},
  };
  engine.diagnostics = () => ({
    accepted: 10,
    late: 1,
    duplicate: 0,
    invalid: 0,
    minHeadroomMs: -3,
    lastHeadroomMs: 100,
    maxCallbackGapMs: 140,
    lookAheadMs: 200,
    updateIntervalMs: 15,
    running: true,
  });
  const music = createGameMusic(1, 0, {
    createContext: () => host as unknown as AudioContext,
    load: async () => engine,
  });
  expect(music.diagnostics()).toMatchObject({
    contextState: "unavailable",
    playback: null,
    schedule: null,
  });
  music.unlock();
  music.setPlaying(true);
  await flush();
  const report = music.diagnostics();
  expect(report).toMatchObject({
    contextState: "running",
    sampleRate: 48000,
    playback: { underrunEvents: 2 },
    schedule: { late: 1 },
  });
  expect(report.contextChanges.map((change) => change.state)).toEqual(["suspended", "running"]);
  report.contextChanges[0]!.state = "mutated";
  expect(music.diagnostics().contextChanges[0]?.state).toBe("suspended");
  for (let i = 0; i < 100; i++) {
    host.state = i % 2 ? "running" : "suspended";
    events.dispatchEvent(new Event("statechange"));
  }
  expect(music.diagnostics().contextChanges).toHaveLength(64);
  music.dispose();
});

it.each([0, 1])(
  "keeps one clock through title, result and new seat after winner %i",
  async (winner) => {
    const { music, host, deps, engine } = fixture();
    engine.setAmbient = vi.fn();
    music.setAmbient(true);
    music.setPlaying(true);
    music.unlock();
    await flush();
    expect(engine.setAmbient).toHaveBeenLastCalledWith(true);
    music.setAmbient(false);
    music.observe(frame, [hit, { ...hit, type: "victory", id: 1, seat: winner }]);
    expect(engine.finish).toHaveBeenCalledWith(winner === 0);
    host.currentTime = 10;
    music.setPlaying(true);
    expect(music.snapshot()).toMatchObject({ ambient: true, status: "playing" });
    music.resetRound(1);
    music.setAmbient(false);
    music.observe(frame, [{ ...hit, seat: 1 }]);
    expect(music.snapshot()).toMatchObject({ seat: 1, streak: 1, ambient: false });
    expect(engine.setPlaying).toHaveBeenCalledOnce();
    expect(deps.createContext).toHaveBeenCalledOnce();
    expect(host.close).not.toHaveBeenCalled();
    music.dispose();
    expect(host.close).toHaveBeenCalledOnce();
  },
);
