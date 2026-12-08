import { Color, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from "three";
import type { ArenaGeometry } from "../simulation/arena";
import { polygonEdges } from "../simulation/polygon";
import type { MatchState } from "../simulation/types";
import { PICKUP_COLOURS } from "./pickup-art";
import { GRID_LINE_SHADER, GRID_MAJOR_SPACING, GRID_MINOR_SPACING } from "./world-grid";

// Rounded and faceted layouts use up to 32 edges. Morph outlines retain that bound.
const EDGE_LIMIT = 32;
const GRAVITY_FADE_SECONDS = 0.24;

export function createGravityWarpView(root: Group) {
  const geometry = new PlaneGeometry(2, 2, 64, 64);
  geometry.rotateX(-Math.PI / 2);
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      radius: { value: 1 },
      depth: { value: 0 },
      centre: { value: new Vector2() },
      colour: { value: new Color(PICKUP_COLOURS["gravity-warp"]) },
      edgeColour: { value: new Color(0x42b2df) },
      minorSpacing: { value: GRID_MINOR_SPACING },
      majorSpacing: { value: GRID_MAJOR_SPACING },
      edgeCount: { value: 0 },
      edges: { value: Array.from({ length: EDGE_LIMIT }, () => new Vector3()) },
      opacity: { value: 0 },
    },
    vertexShader: `
      uniform float radius;
      uniform float depth;
      uniform vec2 centre;
      uniform int edgeCount;
      uniform vec3 edges[${EDGE_LIMIT}];
      varying vec2 ground;
      varying float distanceToWell;
      varying float edgeMargin;
      void main() {
        ground = position.xz * radius + centre;
        distanceToWell = length(position.xz);
        edgeMargin = 100.0;
        for (int i = 0; i < ${EDGE_LIMIT}; i++) {
          if (i >= edgeCount) break;
          edgeMargin = min(edgeMargin, dot(ground, edges[i].xy) - edges[i].z);
        }
        // Keep the shoulder down on the floor where it meets the walls.
        float inset = smoothstep(0.65, max(2.4, radius * 0.27), edgeMargin);
        float bowl = 1.0 - exp(-11.5 * dot(position.xz, position.xz));
        float lift = depth * bowl * inset;
        // Cap lift so the view ray through this vertex still lands inside the floor.
        // This keeps the lines behind the far rim, even on the deepest layouts.
        float room = max(0.0, edgeMargin - 0.55);
        float limit = max(cameraPosition.y - 0.045, 0.0) * room /
          max(0.001, length(cameraPosition.xz - ground) + room);
        float join = max(0.0, 1.0 - abs(lift - limit) / 0.8);
        float height = 0.045 + max(0.0, min(lift, limit) - join * join * 0.2);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, height, position.z, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 colour;
      uniform vec3 edgeColour;
      uniform float radius;
      uniform float minorSpacing;
      uniform float majorSpacing;
      uniform float opacity;
      varying vec2 ground;
      varying float distanceToWell;
      varying float edgeMargin;
      ${GRID_LINE_SHADER}
      void main() {
        float minor = gridLine(ground, minorSpacing);
        float major = gridLine(ground, majorSpacing);
        float shoulder = smoothstep(0.65, max(2.4, radius * 0.27), edgeMargin);
        float inside = 1.0 - smoothstep(0.38, 0.72, distanceToWell);
        float detail = gridLine(ground, minorSpacing * 0.5) * inside * shoulder;
        float lines = max(max(minor * 0.47, major * 0.7), detail * 0.35);
        if (edgeMargin <= 0.45) discard;
        float coverage = lines * (1.0 - smoothstep(0.66, 1.0, distanceToWell));
        coverage *= smoothstep(0.45, 1.6, edgeMargin);
        gl_FragColor = vec4(mix(edgeColour, colour, shoulder), opacity * coverage);
        #include <colorspace_fragment>
      }`,
  });
  const grid = new Mesh(geometry, material);
  grid.name = "gravity-deformed-grid";
  grid.visible = false;
  root.add(grid);
  let outline: ArenaGeometry["vertices"] | undefined;
  return {
    grid,
    update(state: MatchState, dt: number) {
      const well = state.pickups?.gravity;
      const active = state.phase === "playing" && well && well.until > state.elapsed;
      const opacity = material.uniforms.opacity!;
      opacity.value = active
        ? 1
        : Math.max(0, opacity.value - Math.max(0, dt) / GRAVITY_FADE_SECONDS);
      grid.visible = opacity.value > 0;
      if (!grid.visible) return;
      if (active) {
        const { x, y } = well.position;
        grid.position.set(x, 0, y);
        grid.scale.set(well.radius, 1, well.radius);
        material.uniforms.radius!.value = well.radius;
        material.uniforms.centre!.value.set(x, y);
      }
      material.uniforms.depth!.value = 0.31 * material.uniforms.radius!.value * opacity.value;
      if (outline !== state.arena.vertices) {
        outline = state.arena.vertices;
        const edges = polygonEdges(outline);
        material.uniforms.edgeCount!.value = edges.length;
        edges.forEach(({ start, normal }, index) =>
          material.uniforms.edges!.value[index]!.set(
            normal.x,
            normal.y,
            start.x * normal.x + start.y * normal.y,
          ),
        );
      }
    },
  };
}
