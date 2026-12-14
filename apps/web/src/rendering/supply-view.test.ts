import {
  Group,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from "three";
import { expect, it, vi } from "vite-plus/test";
import { createSupplyView } from "./supply-view";
import { createArenaView } from "./arena-view";
import { createMatch } from "../simulation/match";
import { collectSupply, stepSupplies, SUPPLIES } from "../simulation/supplies";
import { disposeScene } from "./dispose-scene";
import { DEPARTURE_SECONDS, REDUCED_DEPARTURE_SECONDS, departureLift } from "./vertical-departure";

it("falls, holds on pause, transfers the awarded container, and keeps reduced motion static", () => {
  const state = createMatch(2026),
    root = new Group(),
    view = createSupplyView(root);
  state.phase = "playing";
  state.supplies = [{ id: 0, age: 0.3, position: { x: 1, y: -1 } }];
  view.update(state, 0, false);
  const drop = root.getObjectByName("supply-drop")!;
  const height = drop.children[0]!.position.y;
  expect(height).toBeGreaterThan(1);
  view.update(state, 0, false);
  expect(drop.children[0]!.position.y).toBe(height);
  state.supplies[0]!.age = 1;
  view.update(state, 0.1, false);
  expect(drop.children[0]!.position.y).toBe(0);
  state.balls[0]!.striker = 0;
  const event = collectSupply(state, state.balls[0]!, 0);
  expect(event).toBeTruthy();
  view.update(state, 0.2, false);
  expect(drop.visible).toBe(false);
  expect(view.inTransit(0, 3)).toBe(true);
  const flight = root.children.find(
    (object) => object.name === "supply-transfer" && object.visible,
  )!;
  const pose = flight.position.clone();
  view.update(state, 0, false);
  expect(flight.position).toEqual(pose);
  view.update(state, 0.7, false);
  expect(view.inTransit(0, 3)).toBe(false);
  view.update(state, 0, true);
  expect(root.children.filter((p) => p.name === "supply-transfer").every((p) => !p.visible)).toBe(
    true,
  );
  disposeScene(root);
});
it("renders exactly three initial containers then the actual awarded fourth, without hiding a live collider during the transfer effect", () => {
  const state = createMatch(7),
    view = createArenaView(0, state.arena);
  const options = { humanSeat: 0, preview: false, slowdown: false, reducedEffects: false };
  state.phase = "playing";
  view.update(state, 0, options);
  const visibleHealth = () =>
    view.root.children.filter((object) => object.name.startsWith("health-0-") && object.visible);
  expect(visibleHealth()).toHaveLength(3);
  // There should be no freestanding polygon hidden behind the cylinders.
  expect(
    view.root.children.some((o) => o instanceof Mesh && o.geometry.type === "CylinderGeometry"),
  ).toBe(false);
  state.supplies = [{ id: 0, age: 1, position: { x: 0, y: 0 } }];
  state.balls[0]!.striker = 0;
  collectSupply(state, state.balls[0]!, 0);
  view.update(state, 0.1, options);
  expect(visibleHealth()).toHaveLength(4);
  view.update(state, 0.6, options);
  expect(visibleHealth()).toHaveLength(4);
  view.dispose();
  disposeScene(view.root);
});

it("updates the transfer outline's actual drawing uniforms so an award cannot expand into a screen-wide flash", () => {
  const root = new Group();
  createSupplyView(root);
  const flight = root.children.find((object) => object.name === "supply-transfer")!;
  const edge = flight.getObjectByName("feature-edges") as Mesh;
  const material = edge.material as ShaderMaterial;
  const renderer = {
    getCurrentViewport: (target: { set: (x: number, y: number, w: number, h: number) => void }) =>
      target.set(0, 0, 1280, 900),
    getPixelRatio: () => 2,
  } as unknown as WebGLRenderer;
  edge.onBeforeRender(
    renderer,
    new Scene(),
    new PerspectiveCamera(),
    edge.geometry,
    material,
    new Group(),
  );
  expect(material.uniforms.resolution!.value).toEqual(new Vector2(1280, 900));
  expect(material.uniforms.pixelRatio!.value).toBe(2);
  expect(material.uniforms.opacity!.value).toBe(0.8);
  disposeScene(root);
});

it("shows a paused streak and fires one reward when the transfer reaches the arrival ring", () => {
  const state = createMatch(3),
    root = new Group(),
    view = createSupplyView(root);
  state.phase = "playing";
  state.supplies = [{ id: 0, age: 1, position: { x: 0, y: 0 } }];
  state.balls[0]!.striker = 0;
  collectSupply(state, state.balls[0]!, 0);
  const arrival = vi.fn(),
    saved = structuredClone(state),
    resources = root.children.map((p) => p.uuid);
  view.update(state, 0.3, false, arrival);
  const trail = root.children.find((p) => p.name === "supply-streak" && p.visible) as Mesh;
  expect(trail).toBeDefined();
  const points = Array.from(trail.geometry.getAttribute("position").array);
  view.update(state, 0, false, arrival);
  expect(Array.from(trail.geometry.getAttribute("position").array)).toEqual(points);
  expect(arrival).not.toHaveBeenCalled();
  view.update(state, 0.6, false, arrival);
  expect(arrival).toHaveBeenCalledExactlyOnceWith(0, state.players[0]!.pieces[3]!.position);
  expect(root.children.filter((p) => p.name === "supply-arrival" && p.visible)).toHaveLength(1);
  expect(root.children.filter((p) => p.name === "supply-transfer" && p.visible)).toHaveLength(0);
  view.update(state, 0.7, false, arrival);
  expect(arrival).toHaveBeenCalledTimes(1);
  expect(state).toEqual(saved);
  expect(root.children.map((p) => p.uuid)).toEqual(resources);
  view.reset();
  view.update(state, 0, true, arrival);
  expect(arrival).toHaveBeenCalledTimes(2);
  view.update(state, 0.9, false, arrival);
  expect(arrival).toHaveBeenCalledTimes(2);
  disposeScene(root);
});

it.each(["collected", "expired", "finished"] as const)(
  "launches a %s power from its last pose while keeping the other drop in its own slot",
  (reason) => {
    const state = createMatch(2026),
      root = new Group(),
      view = createSupplyView(root);
    state.phase = "playing";
    state.supplies = [
      { id: 1000, kind: "multiball", age: SUPPLIES.lifetime - 0.05, position: { x: 2, y: 3 } },
      { id: 1001, kind: "shield", age: 0.3, position: { x: -2, y: 0 } },
    ];
    view.update(state, 0, false);
    const [departure, survivor] = root.children.filter((node) => node.name === "supply-drop");
    const icon = departure!.getObjectByName("pickup-multiball")!;
    const anchor = departure!.position.clone();
    const origin = icon.position.y;
    if (reason === "collected") expect(collectSupply(state, state.balls[0]!, 1000)).toBeTruthy();
    if (reason === "expired") stepSupplies(state, 0.1);
    if (reason === "finished") {
      state.phase = "finished";
      state.supplies = [];
    }
    view.update(state, 0.1, false);
    expect(departure!.visible).toBe(true);
    expect(icon.position.y).toBe(origin);
    const shield = survivor!.getObjectByName("pickup-shield")!;
    expect(shield.visible).toBe(true);
    expect(survivor!.position.x).toBe(-2);
    view.update(state, 0.1, false);
    expect(departure!.position).toEqual(anchor);
    expect(icon.position.y).toBeCloseTo(origin + departureLift(0.1));
    view.update(state, 0, false);
    expect(icon.position.y).toBeCloseTo(origin + departureLift(0.1));
    for (let frame = 0; frame <= DEPARTURE_SECONDS / 0.1; frame++) view.update(state, 0.1, false);
    expect(departure!.visible).toBe(false);
    expect(survivor!.visible).toBe(reason !== "finished");
    disposeScene(root);
  },
);

it("shrinks a departing reduced-effects power in place and handles a reused drop ID on reset", () => {
  const root = new Group();
  const view = createSupplyView(root);
  const state = createMatch(5);
  state.phase = "playing";
  state.supplies = [{ id: 1000, kind: "gravity-warp", age: 1, position: { x: 1, y: 2 } }];
  view.update(state, 0, true);
  const outgoing = root.getObjectByName("supply-drop")!;
  const origin = outgoing.getObjectByName("pickup-gravity-warp")!.getWorldPosition(new Vector3());
  view.reset(true);
  state.supplies = [{ id: 1000, kind: "shield", age: 1, position: { x: 4, y: 5 } }];
  view.update(state, REDUCED_DEPARTURE_SECONDS / 2, true);
  expect(outgoing.visible).toBe(true);
  expect(outgoing.scale.x).toBeCloseTo(0.5);
  expect(outgoing.getObjectByName("pickup-gravity-warp")!.getWorldPosition(new Vector3())).toEqual(
    origin,
  );
  expect(root.children.filter((node) => node.name === "supply-drop" && node.visible)).toHaveLength(
    2,
  );
  view.update(state, REDUCED_DEPARTURE_SECONDS / 2, true);
  expect(outgoing.visible).toBe(false);
  expect(root.children.filter((node) => node.name === "supply-drop" && node.visible)).toHaveLength(
    1,
  );
  disposeScene(root);
});
