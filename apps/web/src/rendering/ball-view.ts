import type { BallReflections } from "./ball-reflections";
import { createBallTrail } from "./ball-trail";
import { createReadyCharge } from "./ready-charge";
import type { EffectsQuality } from "./quality";
import {
  Color,
  GreaterDepth,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3,
  InstancedMesh,
  Matrix4,
} from "three";
import { ARENA, FIXED_DT } from "../simulation/arena";
import { MAX_LIVE_BALLS, MULTIBALL_BONUS } from "../simulation/arena-tuning";
import type { BallState, MatchState } from "../simulation/types";
import { createSpinView } from "./spin-view";
import { SEATS } from "./palette";
import { createBallAura, createBallMaterial } from "./ball-surface";
import { DEPARTURE_SECONDS, REDUCED_DEPARTURE_SECONDS, departureLift } from "./vertical-departure";

// A larger luminous presentation shell; authoritative collision radius stays in simulation.
export const BALL_VISUAL_RADIUS = ARENA.ballRadius * 1.35;
export { DEPARTURE_SECONDS as BALL_DEPARTURE_SECONDS } from "./vertical-departure";
export const BALL_APPEAR_SECONDS = 0.16;
const WAVE_DEPARTURE_SPACING = 0.045;
const REDUCED_WAVE_DEPARTURE_SPACING = 0.02;
type Departure = {
  age: number;
  start: Vector3;
  scale: number;
  tail: Float32Array;
  count: number;
  expiredWave: boolean;
};
const WARP_TRAIL_COLOUR = new Color(0xe1bfff);

export function createBallView(root: Group, orbs?: BallReflections) {
  const sphere = new SphereGeometry(BALL_VISUAL_RADIUS, 24, 16);
  const trailSphere = new SphereGeometry(BALL_VISUAL_RADIUS, 8, 6);
  const makeBall = () => {
    const material = createBallMaterial();
    const mesh = new Mesh(sphere, material);
    mesh.name = "game-ball";
    mesh.visible = false;
    root.add(mesh);
    const aura = createBallAura(sphere);
    mesh.add(aura);
    // Solid wall caps can occlude a low ball. Show a faint ghost behind opaque geometry.
    const occluded = new Mesh(
      sphere,
      new MeshBasicMaterial({
        color: 0xb4efff,
        transparent: true,
        opacity: 0.45,
        depthFunc: GreaterDepth,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    occluded.name = "occluded-ball";
    occluded.visible = false;
    occluded.renderOrder = 10;
    root.add(occluded);
    const tailMaterial = new MeshBasicMaterial({
      color: 0x68cde5,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      toneMapped: false,
    });
    const trail = new InstancedMesh(trailSphere, tailMaterial, 20);
    trail.name = "ball-trail";
    trail.count = 0;
    trail.frustumCulled = false;
    root.add(trail);
    return {
      mesh,
      material,
      occluded,
      trail,
      tailMaterial,
      spin: createSpinView(root),
      aura,
      rotation: 0,
      history: createBallTrail(),
      samples: new Float32Array(40),
      id: -1,
      temporary: false,
      appearance: 1,
      appearing: false,
      departure: null as Departure | null,
    };
  };
  type BallView = ReturnType<typeof makeBall>;
  const balls = Array.from({ length: MAX_LIVE_BALLS }, makeBall);
  const charge = createReadyCharge(root);
  const matrix = new Matrix4(),
    scale = new Vector3();
  const incoming = new Map<number, BallState>();
  const slots = new Map<BallView, BallState>();
  const free: BallView[] = [];
  let lastTick = -1;
  let lastPhase: MatchState["phase"] | undefined;
  const startDeparture = (view: BallView, waveDelay?: number) => {
    if (!view.mesh.visible || view.departure) return;
    view.departure = {
      age: -(waveDelay ?? 0),
      start: view.mesh.position.clone(),
      scale: view.mesh.scale.x,
      tail: new Float32Array(view.trail.instanceMatrix.array),
      count: view.trail.count,
      expiredWave: waveDelay !== undefined,
    };
  };
  const depart = () => {
    for (const view of balls) startDeparture(view);
  };
  return {
    depart,
    update(
      state: MatchState,
      reduced: boolean,
      trailLimit = 20,
      owners?: ReadonlyMap<number, number>,
      hide = false,
      quality: EffectsQuality = "high",
      dt = FIXED_DT,
      serveTimeout?: number,
    ) {
      if (state.phase === "finished" && lastPhase !== "finished") depart();
      const drawing = !hide && state.phase !== "finished";
      incoming.clear();
      slots.clear();
      free.length = 0;
      if (drawing) for (const ball of state.balls) incoming.set(ball.id, ball);
      const duration = reduced ? REDUCED_DEPARTURE_SECONDS : DEPARTURE_SECONDS;
      const continuingPlay =
        drawing && state.phase === "playing" && lastPhase === "playing" && state.tick > lastTick;
      const spacing = reduced ? REDUCED_WAVE_DEPARTURE_SPACING : WAVE_DEPARTURE_SPACING;
      let waveIndex = 0;
      for (const view of balls) {
        const active = incoming.get(view.id);
        if (continuingPlay && view.temporary && !active && !view.departure)
          startDeparture(view, waveIndex++ * spacing);
        if (view.departure) {
          view.departure.age += Math.max(0, Math.min(0.1, dt));
          if (view.departure.age < duration) continue;
          view.departure = null;
          view.id = -1;
          view.mesh.visible = false;
        }
        if (active && view.id === active.id) {
          slots.set(view, active);
          incoming.delete(active.id);
        } else free.push(view);
      }
      // Preserve the live views while an expired wave lifts, even if a new wave arrives.
      const liftingWave = balls.some((view) => view.departure?.expiredWave);
      let nextFree = 0;
      for (const active of incoming.values()) {
        let view = free[nextFree++];
        if (!view && liftingWave && balls.length < MAX_LIVE_BALLS + MULTIBALL_BONUS) {
          view = makeBall();
          balls.push(view);
        }
        if (view) slots.set(view, active);
      }
      lastPhase = state.phase;
      const well = state.pickups?.gravity;
      balls.forEach((view) => {
        const departing = view.departure;
        if (departing) {
          const age = Math.max(0, departing.age);
          view.mesh.position.copy(departing.start);
          if (!reduced) view.mesh.position.y += departureLift(age);
          view.mesh.scale.setScalar(departing.scale * (reduced ? 1 - age / duration : 1));
          view.occluded.position.copy(view.mesh.position);
          view.occluded.scale.copy(view.mesh.scale);
          view.spin.place(view.mesh.position.y);
          view.trail.count = reduced ? 0 : departing.count;
          for (let part = 0; part < view.trail.count; part++) {
            matrix.fromArray(departing.tail, part * 16);
            matrix.elements[13]! += departureLift(Math.max(0, age - part * 0.008));
            view.trail.setMatrixAt(part, matrix);
          }
          view.trail.visible = view.trail.count > 0;
          view.trail.instanceMatrix.needsUpdate = view.trail.count > 0;
          return;
        }
        const active = slots.get(view);
        if (active && (active.id !== view.id || state.tick < lastTick)) {
          view.appearance = 0;
          view.appearing = true;
        }
        if (!active) {
          view.appearance = 0;
          view.appearing = true;
        } else if (view.appearing || active.id !== view.id || state.tick < lastTick) {
          view.appearance = Math.min(1, view.appearance + Math.max(0, dt) / BALL_APPEAR_SECONDS);
          view.appearing = view.appearance < 1;
        }
        const appearance = view.appearance * view.appearance * (3 - 2 * view.appearance);
        const owner =
          active?.phase === "ready"
            ? active.seat
            : active
              ? (owners?.get(active.id) ?? (active.temporary ? active.striker : undefined))
              : undefined;
        const colour = owner === undefined ? 0xe4f7ff : SEATS[owner]!.colour;
        const warped =
          well &&
          active?.phase === "active" &&
          state.elapsed < well.until &&
          Math.abs(active.spin ?? 0) > 0.25 &&
          (active.position.x - well.position.x) ** 2 + (active.position.y - well.position.y) ** 2 <
            well.radius ** 2;
        view.tailMaterial.color.setHex(colour);
        if (warped) view.tailMaterial.color.lerp(WARP_TRAIL_COLOUR, 0.56);
        view.tailMaterial.color.multiplyScalar(2);
        view.material.color.setHex(colour);
        view.material.emissive.setHex(colour);
        view.aura.material.uniforms.colour!.value.setHex(colour);
        view.occluded.material.color.setHex(colour);
        view.tailMaterial.opacity = (warped ? 0.72 : 0.45) * appearance;
        view.spin.update(active, state.tick, reduced);
        view.mesh.visible = Boolean(active);
        view.mesh.scale.setScalar(appearance);
        view.spin.place(0.58, appearance);
        if (active?.id !== view.id || state.tick < lastTick || active?.phase !== "active")
          view.rotation = 0;
        else if (!reduced && lastTick >= 0)
          view.rotation += Math.max(0, state.tick - lastTick) * FIXED_DT * (active.spin ?? 0) * 5;
        view.mesh.rotation.y = -view.rotation;
        view.aura.scale.setScalar(reduced ? 1.45 : active?.phase === "ready" ? 2.15 : 1.8);
        if (active) view.mesh.position.set(active.position.x, 0.58, active.position.y);
        view.occluded.visible = view.mesh.visible;
        view.occluded.position.copy(view.mesh.position);
        view.occluded.rotation.copy(view.mesh.rotation);
        view.occluded.scale.copy(view.mesh.scale);
        if (!active || active.phase !== "active" || active.id !== view.id || state.tick < lastTick)
          view.history.reset();
        view.id = active?.id ?? -1;
        view.temporary = active?.temporary === true;
        if (active?.phase === "active")
          view.history.push(state.tick * FIXED_DT, active.position.x, active.position.y);
        const count =
          reduced || active?.phase !== "active"
            ? 0
            : view.history.sample(
                state.tick * FIXED_DT,
                Math.hypot(active.velocity.x, active.velocity.y),
                Math.min(trailLimit, 20),
                view.samples,
                warped,
              );
        view.trail.count = count;
        view.trail.visible = count > 0;
        for (let part = 0; part < count; part++) {
          const x = view.samples[part * 2]!,
            z = view.samples[part * 2 + 1]!;
          const previous = Math.max(0, part - 1) * 2;
          const dx = view.samples[previous]! - x,
            dz = view.samples[previous + 1]! - z;
          const width = (1 - part / count) * 0.8;
          // Join sparse mobile samples along the actual path, including curves.
          scale.set(width + Math.hypot(dx, dz) / (2 * BALL_VISUAL_RADIUS), width, width);
          matrix
            .makeRotationY(-Math.atan2(dz, dx))
            .scale(scale)
            .setPosition(x + dx * 0.5, 0.58, z + dz * 0.5);
          view.trail.setMatrixAt(part, matrix);
        }
        view.trail.instanceMatrix.needsUpdate = count > 0;
      });
      if (orbs) {
        orbs.reset();
        if (!reduced && quality !== "low")
          for (const { mesh, material } of balls)
            if (mesh.visible) orbs.add(mesh.position, mesh.scale.x, material.color);
      }
      charge.update(
        state,
        reduced,
        hide,
        quality,
        (id) => {
          const view = balls.find((item) => item.id === id && !item.departure);
          return view ? view.appearance * view.appearance * (3 - 2 * view.appearance) : 0;
        },
        serveTimeout,
      );
      lastTick = state.tick;
    },
  };
}
