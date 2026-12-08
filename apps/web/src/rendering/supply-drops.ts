import { Group, Mesh, MeshBasicMaterial, TorusGeometry, type Object3D } from "three";
import { fortress } from "../simulation/arena";
import { SUPPLIES } from "../simulation/supplies";
import type { MatchState, SupplyDrop } from "../simulation/types";
import { createHealthFactory } from "./health-piece";
import { createPickupArt, PICKUP_COLOURS } from "./pickup-art";
import { DEPARTURE_SECONDS, REDUCED_DEPARTURE_SECONDS, departureLift } from "./vertical-departure";

const HEALTH_COLOUR = 0xe5ff9b;
type Departure = { age: number; height: number; ringOpacity: number; reduced: boolean };

export function createSupplyDrops(root: Group) {
  const neutral = createHealthFactory(HEALTH_COLOUR);
  function makeDrop() {
    const group = new Group();
    const container = neutral();
    group.name = "supply-drop";
    group.visible = false;
    container.scale.setScalar(1.55);
    const ring = new Mesh(
      new TorusGeometry(0.65, 0.035, 6, 40),
      new MeshBasicMaterial({
        color: HEALTH_COLOUR,
        transparent: true,
        opacity: 0.65,
        toneMapped: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    const icons = createPickupArt();
    group.add(container, ring, ...Object.values(icons));
    root.add(group);
    return {
      group,
      container,
      ring,
      icons,
      item: container as Object3D,
      id: null as number | null,
      departure: null as Departure | null,
    };
  }
  type DropView = ReturnType<typeof makeDrop>;
  const views = Array.from({ length: 3 }, makeDrop);
  const incoming = new Map<number, SupplyDrop>();
  let lastReduced = false;

  function place(view: DropView, drop: SupplyDrop, reduced: boolean, shieldFacing: number) {
    view.group.visible = true;
    view.group.scale.setScalar(1);
    view.group.position.set(drop.position.x, 0, drop.position.y);
    view.id = drop.id;
    const fall = Math.min(1, drop.age / SUPPLIES.fall);
    const item = (view.item = drop.kind ? view.icons[drop.kind] : view.container);
    view.container.visible = !drop.kind;
    for (const icon of Object.values(view.icons)) icon.visible = icon === item;
    item.position.y = reduced ? 0 : 8 * (1 - fall) ** 2;
    item.rotation.y =
      drop.kind === "shield"
        ? shieldFacing + (reduced ? 0 : Math.sin(drop.age * 2) * 0.34)
        : reduced
          ? 0
          : drop.age * 0.7;
    view.ring.material.color.setHex(drop.kind ? PICKUP_COLOURS[drop.kind] : HEALTH_COLOUR);
    view.ring.scale.setScalar(reduced ? 1 : 1 + Math.sin(drop.age * 4) * 0.08);
    view.ring.material.opacity = Math.min(0.65, (SUPPLIES.lifetime - drop.age) / 3);
  }

  function depart(view: DropView, reduced: boolean) {
    view.id = null;
    if (view.item === view.container) {
      view.group.visible = false;
      return;
    }
    view.departure = {
      age: 0,
      height: view.item.position.y,
      ringOpacity: view.ring.material.opacity,
      reduced,
    };
  }

  return {
    reset(animate: boolean) {
      for (const view of views) {
        if (animate) {
          if (view.id !== null) depart(view, lastReduced);
        } else {
          view.id = null;
          view.departure = null;
          view.group.visible = false;
        }
      }
    },
    update(state: MatchState, dt: number, reduced: boolean, viewer: number) {
      lastReduced = reduced;
      incoming.clear();
      if (state.phase !== "finished")
        for (const drop of state.supplies) incoming.set(drop.id, drop);
      const home = state.supplies.some((drop) => drop.kind === "shield")
        ? fortress(viewer, state.arena)
        : undefined;
      const shieldFacing = home ? Math.atan2(home.anchor.x, home.anchor.y) : 0;
      for (const view of views) {
        const exit = view.departure;
        if (exit) {
          exit.age += Math.max(0, Math.min(0.1, dt));
          const duration = exit.reduced ? REDUCED_DEPARTURE_SECONDS : DEPARTURE_SECONDS;
          const remaining = Math.max(0, 1 - exit.age / duration);
          if (remaining === 0) {
            view.departure = null;
            view.group.visible = false;
          } else {
            if (exit.reduced) view.group.scale.setScalar(remaining);
            else view.item.position.y = exit.height + departureLift(exit.age);
            view.ring.material.opacity = exit.ringOpacity * Math.max(0, 1 - exit.age / 0.2);
          }
          continue;
        }
        if (view.id === null) continue;
        const drop = incoming.get(view.id);
        if (drop) {
          place(view, drop, reduced, shieldFacing);
          incoming.delete(drop.id);
        } else depart(view, reduced);
      }
      for (const drop of incoming.values()) {
        let view = views.find((slot) => slot.id === null && !slot.departure);
        if (!view) {
          view = makeDrop();
          views.push(view);
        }
        place(view, drop, reduced, shieldFacing);
      }
    },
  };
}
