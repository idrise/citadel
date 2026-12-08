import { beforeEach, expect, it, vi } from "vite-plus/test";
import { createDrums } from "./tone-drums";
import type { MusicCue } from "./music-types";

const nodes = vi.hoisted(
  () =>
    [] as {
      options: Record<string, unknown>;
      connect: ReturnType<typeof vi.fn>;
      start: ReturnType<typeof vi.fn>;
      triggerAttackRelease: ReturnType<typeof vi.fn>;
      frequency: { setValueAtTime: ReturnType<typeof vi.fn> };
      dispose: ReturnType<typeof vi.fn>;
    }[],
);
vi.mock("tone", () => {
  class Node {
    connect = vi.fn(() => this);
    start = vi.fn();
    triggerAttackRelease = vi.fn();
    frequency = { setValueAtTime: vi.fn() };
    dispose = vi.fn();
    constructor(readonly options: Record<string, unknown>) {
      nodes.push(this);
    }
  }
  return {
    ToneBufferSource: Node,
    MembraneSynth: Node,
    NoiseSynth: Node,
    Filter: Node,
    Synth: Node,
    PolySynth: Node,
  };
});
beforeEach(() => {
  nodes.length = 0;
});
const cue = (voice: MusicCue["voice"]): MusicCue => ({
  voice,
  note: 36,
  velocity: 0.63,
  duration: 0.09,
  brightness: 0.7,
});
function fixture() {
  const buffer = { copyToChannel: vi.fn() };
  const context = { sampleRate: 48000, createBuffer: vi.fn(() => buffer) };
  const output = {} as never;
  const live = {} as never;
  return { drums: createDrums(context as never, output, live), context, buffer, output, live };
}
it("routes the stronger percussion through the music bus while damage retains its independent effects level", () => {
  const { drums, live } = fixture();
  const synths = nodes.filter((n) => n.options.volume !== undefined);
  for (const node of nodes.slice(0, -1)) expect(node.connect.mock.calls[0]![0]).not.toBe(live);
  const damage = nodes.at(-1)!;
  expect(damage.connect).toHaveBeenCalledWith(live);
  expect(damage.options.options).toMatchObject({ volume: -11 });
  const [hat, openHat, clap, snare] = synths;
  expect(Number(snare!.options.volume)).toBeGreaterThan(-18);
  expect(Number(hat!.options.volume)).toBeLessThan(Number(snare!.options.volume));
  expect(Number(openHat!.options.volume)).toBeLessThan(Number(hat!.options.volume));
  expect(Number(clap!.options.volume)).toBeGreaterThan(Number(hat!.options.volume));
  drums.dispose();
  for (const node of nodes) expect(node.dispose).toHaveBeenCalledOnce();
});
it("reuses one procedural kick buffer and schedules each velocity on the score bus", () => {
  const { drums, context, buffer, output } = fixture();
  expect(drums.play(cue("kick"), 12)).toBe(true);
  expect(drums.play({ ...cue("kick"), velocity: 0.9 }, 12.44)).toBe(true);
  expect(context.createBuffer).toHaveBeenCalledExactlyOnceWith(1, 10080, 48000);
  expect(buffer.copyToChannel).toHaveBeenCalledExactlyOnceWith(expect.any(Float32Array), 0);
  const kicks = nodes.filter((node) => node.options.url === buffer);
  expect(kicks).toHaveLength(2);
  expect(kicks[0]!.connect).toHaveBeenCalledExactlyOnceWith(output);
  expect(kicks[1]!.connect).toHaveBeenCalledExactlyOnceWith(output);
  expect(kicks[0]!.start).toHaveBeenCalledExactlyOnceWith(12, 0, undefined, 0.63);
  expect(kicks[1]!.start).toHaveBeenCalledExactlyOnceWith(12.44, 0, undefined, 0.9);
  (kicks[0]!.options.onended as () => void)();
  drums.dispose();
  // Tone owns completed sources. The drum bank still owns any queued or sounding sources.
  expect(kicks[0]!.dispose).not.toHaveBeenCalled();
  expect(kicks[1]!.dispose).toHaveBeenCalledOnce();
});
it("retains exact score timing, velocity accents, paired snare body and brightness automation", () => {
  const { drums } = fixture();
  for (const voice of ["hat", "openHat", "clap", "snare", "tom", "crash", "damage"] as const)
    expect(drums.play(cue(voice), 12)).toBe(true);
  const played = nodes.filter((n) => n.triggerAttackRelease.mock.calls.length);
  expect(played).toHaveLength(8);
  for (const node of played) {
    const call = node.triggerAttackRelease.mock.calls[0]!;
    expect(call.slice(-3)).toEqual([0.09, 12, 0.63]);
  }
  expect(nodes.filter((n) => n.frequency.setValueAtTime.mock.calls.length)).toHaveLength(1);
  expect(
    nodes.find((n) => n.options.frequency === 1300)!.frequency.setValueAtTime,
  ).toHaveBeenCalledWith(2400, 12);
  const tom = nodes.find((n) => n.options.octaves === 1.35)!;
  expect(tom.triggerAttackRelease).toHaveBeenCalledExactlyOnceWith(
    440 * 2 ** (-33 / 12),
    0.09,
    12,
    0.63,
  );
  expect(drums.play(cue("lead"), 13)).toBe(false);
  drums.dispose();
});
