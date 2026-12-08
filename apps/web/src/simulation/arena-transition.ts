import type { ArenaMorph } from "./types";
import type { Vec2 } from "./vector";

export interface PostReveal {
  vertices: readonly Vec2[];
  lift: number;
}

const clamp = (t: number) => Math.max(0, Math.min(1, t));
/** Zero velocity and acceleration at each mechanical stop. */
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const PEAK_EASING_RATE = 1.875;
const MAX_FORTRESS_SPEED = 6;
const MORPH_POST_RETRACT_SECONDS = 0.16;
const MORPH_POST_RISE_SECONDS = 0.24;

function transitionPhase(elapsed: number, duration: number, retractFor: number, riseFor: number) {
  const reshapeEnd = duration - riseFor;
  return {
    shape: ease(clamp((elapsed - retractFor) / (reshapeEnd - retractFor))),
    retract: retractFor > 0 ? 1 - ease(clamp(elapsed / retractFor)) : 0,
    rise: ease(clamp((elapsed - reshapeEnd) / riseFor)),
  };
}

/** The presentation-only title and victory sequences use proportional timing. */
export function arenaTransition(time: number) {
  return transitionPhase(time, 1, 0.15, 0.15);
}

export function arenaMorphDuration(travel: number, timeBudget: number, postLift: number) {
  const reshapeFor = (travel * PEAK_EASING_RATE) / MAX_FORTRESS_SPEED;
  return Math.max(
    timeBudget,
    MORPH_POST_RETRACT_SECONDS * postLift + reshapeFor + MORPH_POST_RISE_SECONDS,
  );
}

/** Only the reshape stretches for longer travel. Hidden posts need no retraction. */
export function arenaMorphPhase(morph: ArenaMorph) {
  return transitionPhase(
    morph.elapsed,
    morph.duration,
    MORPH_POST_RETRACT_SECONDS * (morph.postSource?.lift ?? 1),
    MORPH_POST_RISE_SECONDS,
  );
}

function postReveal(
  phase: ReturnType<typeof transitionPhase>,
  source: PostReveal,
  target: readonly Vec2[],
): PostReveal {
  return phase.shape < 0.5
    ? { vertices: source.vertices, lift: source.lift * phase.retract }
    : { vertices: target, lift: phase.rise };
}

export function transitionPosts(
  time: number,
  source: PostReveal,
  target: readonly Vec2[],
): PostReveal {
  return postReveal(arenaTransition(time), source, target);
}

export function morphPosts(morph: ArenaMorph): PostReveal {
  return postReveal(
    arenaMorphPhase(morph),
    morph.postSource ?? { vertices: morph.from.vertices, lift: 1 },
    morph.to.vertices,
  );
}
