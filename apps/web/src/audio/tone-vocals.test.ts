import { expect, it, vi } from "vite-plus/test";
import { createVocalPart } from "./tone-vocals";
import { TAKES } from "./vocal-phrase";

const nodes = vi.hoisted(
  () => [] as { start: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn> }[],
);
vi.mock("tone", () => {
  class Node {
    constructor() {
      nodes.push(this);
    }
    connect() {
      return this;
    }
    start = vi.fn();
    dispose = vi.fn();
  }
  return { ToneBufferSource: Node, Filter: Node, Gain: Node, PingPongDelay: Node };
});
it("skips missing takes and never replays an onset late when the bank loads", async () => {
  nodes.length = 0;
  const load = vi.fn(async (_context: unknown, take: string) => {
    if (take === "sleep-1") throw Error("unavailable");
    return {} as AudioBuffer;
  });
  const vocals = createVocalPart({} as never, {} as never, load);
  vocals.play(52, 1);
  await vocals.ready;
  expect(load).toHaveBeenCalledTimes(TAKES.length);
  vocals.play(20, 4);
  vocals.play(21, 5);
  expect(nodes.every((n) => !n.start.mock.calls.length)).toBe(true);
  vocals.play(52, 8);
  expect(nodes.at(-1)!.start).toHaveBeenCalledExactlyOnceWith(8, 0, undefined, 0.29);
  vocals.dispose();
  for (const node of nodes) expect(node.dispose).toHaveBeenCalledOnce();
});

it("cancels all requests on disable and ignores late decodes", async () => {
  nodes.length = 0;
  const load = vi.fn(
    async (_context: unknown, _take: string, _signal: AbortSignal) => ({}) as AudioBuffer,
  );
  const part = createVocalPart({} as never, {} as never, load);
  part.dispose();
  await part.ready;
  for (const call of load.mock.calls) expect(call[2].aborted).toBe(true);
  part.play(20, 2);
  expect(nodes.every((n) => !n.start.mock.calls.length)).toBe(true);
});

it("keeps sleep, deeper and deep at the same backing level on their scheduled beats", async () => {
  nodes.length = 0;
  const part = createVocalPart({} as never, {} as never, async () => ({}) as AudioBuffer);
  await part.ready;
  for (const step of [20, 36, 52, 132, 164]) part.play(step, step * 0.125);
  expect(nodes.flatMap((node) => node.start.mock.calls)).toEqual(
    [20, 36, 52, 132, 164].map((step) => [step * 0.125, 0, undefined, 0.29]),
  );
  part.dispose();
});
