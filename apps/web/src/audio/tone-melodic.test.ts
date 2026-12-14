import { expect, it, vi } from "vite-plus/test";
import { createMelodic } from "./tone-melodic";

const nodes = vi.hoisted(
  () =>
    [] as {
      options: Record<string, unknown>;
      triggerAttackRelease: ReturnType<typeof vi.fn>;
      dispose: ReturnType<typeof vi.fn>;
    }[],
);
vi.mock("tone", () => {
  class Node {
    connect() {
      return this;
    }
    triggerAttackRelease = vi.fn();
    dispose = vi.fn();
    pan = { setTargetAtTime: vi.fn() };
    wet = { setTargetAtTime: vi.fn() };
    frequency = { setTargetAtTime: vi.fn() };
    constructor(readonly options: Record<string, unknown>) {
      nodes.push(this);
    }
  }
  return {
    PolySynth: Node,
    Synth: Node,
    MonoSynth: Node,
    FMSynth: Node,
    NoiseSynth: Node,
    Filter: Node,
    Gain: Node,
    Panner: Node,
    PingPongDelay: Node,
  };
});

it("keeps the lead's fast attack and separates the pulse, sharing power across doubled octaves", () => {
  const synth = createMelodic({} as never, {} as never);
  const note = { note: 69, duration: 0.15, velocity: 0.8 };
  synth.play({ ...note, voice: "lead" }, 1);
  synth.play({ ...note, voice: "lead", notes: [69, 57] }, 2);
  synth.play({ ...note, voice: "pulse" }, 3);
  const played = nodes.filter((n) => n.triggerAttackRelease.mock.calls.length);
  expect(played).toHaveLength(2);
  expect(nodes[0]!.options).toMatchObject({ delayTime: 0.3515625, feedback: 0.34 });
  const lead = played.find((n) => n.triggerAttackRelease.mock.calls.length === 2)!;
  expect(lead.options.options).toMatchObject({
    oscillator: { type: "custom", partials: [1, 0.34, 0.12, 0.4, 0.02, 0.16, 0, 0.09] },
    envelope: { attack: 0.002, decay: 0.26, sustain: 0.1, release: 0.21 },
  });
  expect(lead.triggerAttackRelease).toHaveBeenNthCalledWith(1, [440], 0.15, 1, 0.8);
  expect(lead.triggerAttackRelease).toHaveBeenNthCalledWith(
    2,
    [440, 220],
    0.15,
    2,
    0.8 / Math.sqrt(2),
  );
  expect(played.find((n) => n !== lead)!.triggerAttackRelease).toHaveBeenCalledExactlyOnceWith(
    440,
    0.15,
    3,
    0.8,
  );
  synth.dispose();
  for (const n of nodes) expect(n.dispose).toHaveBeenCalledOnce();
});
