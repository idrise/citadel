import { HEX_GRID } from "./hex-grid";
import {
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
} from "three";
import type { PowerPickup } from "../simulation/types";
import { createFeatureEdgeFactory } from "./feature-edges";
import { frostedMaterial } from "./frosted-material";

export const PICKUP_COLOURS: Record<PowerPickup, number> = {
  multiball: 0xffb64f,
  shield: 0x66eaff,
  "gravity-warp": 0xb89aff,
};

function createGravityPickupOrb() {
  const material = frostedMaterial(0x251b43);
  material.emissive.setHex(PICKUP_COLOURS["gravity-warp"]);
  material.emissiveIntensity = 1.6;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 orbGrid;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\norbGrid = uv;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec2 orbGrid;\n${HEX_GRID}`)
      .replace(
        "#include <emissivemap_fragment>",
        `
        #include <emissivemap_fragment>
        // Whole columns meet across the UV seam. Fade into solid violet at the poles.
        vec2 grid = orbGrid * vec2(8.0, 4.0);
        float pixel = clamp(length(fwidth(grid)) * 0.65, 0.08, 0.25);
        float line = hexJoint(hexOffset(grid), pixel)
          * smoothstep(0.0, 0.18, min(orbGrid.y, 1.0 - orbGrid.y));
        totalEmissiveRadiance *= 0.04 + line * 0.96;
      `,
      );
  };
  return new Mesh(new SphereGeometry(0.69, 32, 18), material);
}

export function createPickupArt() {
  const multiball = new Group();
  const sphere = new SphereGeometry(0.155, 16, 12);
  const gold = new Color(PICKUP_COLOURS.multiball);
  const material = new MeshStandardMaterial({
    color: gold,
    emissive: gold,
    emissiveIntensity: 0.75,
    roughness: 0.28,
    metalness: 0.22,
  });
  for (const x of [-0.16, 0.16])
    for (const z of [-0.16, 0.16]) {
      const ball = new Mesh(sphere, material);
      ball.position.set(x, 0.2, z);
      multiball.add(ball);
    }
  const tip = new Mesh(sphere, material);
  tip.position.y = 0.43;
  multiball.add(tip);
  multiball.scale.setScalar(2.05);

  const plate = new Shape();
  plate.moveTo(-0.37, 0.8);
  plate.lineTo(0.37, 0.8);
  plate.lineTo(0.31, 0.46);
  plate.lineTo(0, 0.12);
  plate.lineTo(-0.31, 0.46);
  plate.closePath();
  const geometry = new ExtrudeGeometry(plate, {
    depth: 0.12,
    bevelThickness: 0.045,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  geometry.translate(0, 0, -0.06);
  const shield = new Mesh(geometry, frostedMaterial(0x163f53));
  shield.scale.setScalar(1.82);
  shield.add(
    createFeatureEdgeFactory(geometry, PICKUP_COLOURS.shield, { width: 2.5, power: 1.5 })(),
  );
  const orb = createGravityPickupOrb();
  const gravity = new Group();
  orb.position.y = 0.75;
  gravity.add(orb);

  const icons = { multiball, shield, "gravity-warp": gravity };
  for (const [kind, icon] of Object.entries(icons)) {
    icon.name = `pickup-${kind}`;
    icon.visible = false;
  }
  return icons;
}
