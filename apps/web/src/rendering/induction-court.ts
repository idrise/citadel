import { HEX_GRID } from "./hex-grid";
import { createWallDisplay } from "./wall-display";
import { AdditiveBlending, Color, Mesh, ShaderMaterial, Vector4, type BufferGeometry } from "three";
import type { GameEvent } from "../simulation/types";
import { SEATS } from "./palette";

const SLOTS = 6;
const LIFE = 0.52;

/** The mirror already tracks every morph. Share its polygon, including when reflections are off. */
export function createInductionCourt(geometry: BufferGeometry) {
  const hits = Array.from({ length: SLOTS }, () => new Vector4(0, 0, 1, 0));
  const colours = hits.map(() => new Color());
  const fading = new Set<Vector4>();
  const material = new ShaderMaterial({
    name: "InductionCourt",
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      hits: { value: hits },
      colours: { value: colours },
    },
    vertexShader: `
 varying vec2 ground;
 void main(){
 vec4 p=modelMatrix*vec4(position,1.);
 ground=p.xz;
 gl_Position=projectionMatrix*viewMatrix*p;
 }`,
    fragmentShader: `
 varying vec2 ground;
 uniform vec4 hits[${SLOTS}];
 uniform vec3 colours[${SLOTS}];
 ${HEX_GRID}
 void main(){
 vec2 offset=hexOffset(ground);
 float pixel=max(.003,length(fwidth(ground))*.55);
 float joint=hexJoint(offset,pixel);
 vec3 light=vec3(.075,.52,.88)*joint*.014;
 for(int i=0;i<${SLOTS};i++){
 vec4 hit=hits[i];
 if(hit.z>=1.)continue;
 float dist=length(ground-offset-hit.xy);
 float wave=1.-smoothstep(.05,.96,abs(dist-(.25+hit.w*hit.z)));
 float fade=smoothstep(0.,.09,hit.z)*(1.-smoothstep(.12,1.,hit.z));
 light+=colours[i]*wave*fade*(.095+.52*joint);
 }
 gl_FragColor=vec4(light,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const walls = createWallDisplay(hits, colours);
  const mesh = new Mesh(geometry, material);
  mesh.name = "induction-court";
  mesh.layers.set(1);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.032;
  mesh.renderOrder = 1;
  return {
    mesh,
    walls,
    hits,
    colours,
    emit(event: Pick<GameEvent, "type" | "seat" | "position" | "recovered">) {
      const reach = event.recovered
        ? 6
        : event.type === "damage"
          ? 7
          : event.type === "paddle"
            ? 4.8
            : event.type === "wall"
              ? 2.6
              : 0;
      if (!reach) return;
      const slot = hits.findIndex((h) => h.z >= 1);
      if (slot < 0) return;
      hits[slot]!.set(event.position.x, event.position.y, 0, reach);
      colours[slot]!.setHex(
        event.recovered
          ? 0xffb437
          : event.type === "wall"
            ? 0x399aff
            : (SEATS[event.seat]?.colour ?? 0x85cdff),
      );
    },
    advance(dt: number, reduced: boolean) {
      if (!(dt > 0)) return;
      hits.forEach((hit, index) => {
        if (hit.z >= 1) return;
        if (reduced) fading.add(hit);
        if (!fading.has(hit)) {
          hit.z = Math.min(1, hit.z + dt / LIFE);
          return;
        }
        // Hold the current radius and fade the shared floor and wall colour together.
        const colour = colours[index]!;
        colour.multiplyScalar(Math.exp(-dt / 0.024));
        if (Math.max(colour.r, colour.g, colour.b) < 0.001) {
          hit.z = 1;
          fading.delete(hit);
        }
      });
    },
    place(shape: BufferGeometry) {
      mesh.geometry = shape;
    },
  };
}
