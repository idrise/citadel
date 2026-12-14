import { createBallReflections, reflectedBalls } from "./ball-reflections";
import { Mesh, type Color, type Vector4, type MeshPhysicalMaterial, type Object3D } from "three";
import { WALL_PANEL_CENTRE_Y, WALL_PANEL_HEIGHT } from "./wall-section";

import { studioReflection, reflectedView } from "./polished-metal";

// The glass is smoky in the middle. The upper and lower lips pick up
// light from the two recessed cyan strips behind the pane.
const panel = `
  float y=abs(wallPoint.y-${WALL_PANEL_CENTRE_Y})/${WALL_PANEL_HEIGHT * 0.5};
  float lip=pow(clamp(y,0.,1.),5.);
  totalEmissiveRadiance+=studioLight(ray,wallPoint)*vec3(.05,.12,.22);
  totalEmissiveRadiance+=vec3(.008,.36,.76)*lip*(.43+drive*1.65);
`;
const frame = `
  float across=wallLocal.z-.48;
  float deck=smoothstep(2.17,2.21,wallPoint.y);
  // Vary reflection angle slightly over the crown of the long metal rail.
  ray.y+=deck*across*1.32;
  vec3 chrome=studioLight(ray,wallPoint);
  float rim=smoothstep(.19,.3,abs(across));
  totalEmissiveRadiance+=chrome*(.14+.53*deck+.13*rim);
  float seam=1.-smoothstep(.025,.075,abs(across+.17));
  totalEmissiveRadiance+=vec3(.008,.4,.92)*deck*seam*(.62+drive*1.4);
  totalEmissiveRadiance+=vec3(.01,.22,.46)*drive*.5*rim;
`;
const post = `
  totalEmissiveRadiance+=studioLight(ray,wallPoint)*.38;
`;

export function createWallDisplay(hits: Vector4[], colours: Color[]) {
  const pitches = { value: new Float32Array(12) },
    kick = { value: 0 };
  return {
    update(dt: number, reduced: boolean, pulse = 0, notes?: Float32Array) {
      if (dt <= 0 && !reduced) return;
      kick.value = reduced ? 0 : pulse;
      if (notes && !reduced) pitches.value.set(notes);
      else pitches.value.fill(0);
    },
    attach(root: Object3D, orbs = createBallReflections()) {
      root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        // Cap and foot share their physical material.
        const detail =
          node.name === "wall-cap"
            ? frame
            : node.name === "wall-panel"
              ? panel
              : node.name === "corner-post"
                ? post
                : null;
        if (!detail) return;
        const material = node.material as MeshPhysicalMaterial;
        material.customProgramCacheKey = () => "chrome-" + node.name;
        material.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, orbs.uniforms, {
            courtHits: { value: hits },
            courtColours: { value: colours },
            wallNotes: pitches,
            wallKick: kick,
          });
          const varying = "varying vec3 wallPoint; varying vec3 wallLocal;\n";
          shader.vertexShader =
            (detail === frame ? "attribute float sectionDepth;\n" : "") +
            varying +
            shader.vertexShader.replace(
              "#include <begin_vertex>",
              `#include <begin_vertex>
 wallPoint=(modelMatrix*vec4(position,1.)).xyz;wallLocal=position; ${detail === frame ? "wallLocal.z=sectionDepth;" : ""}`,
            );
          shader.fragmentShader =
            varying +
            studioReflection +
            reflectedBalls +
            `
 uniform vec4 courtHits[${hits.length}];
 uniform vec3 courtColours[${hits.length}];
 uniform float wallNotes[12];
 uniform float wallKick;
 ` +
            shader.fragmentShader.replace(
              "#include <emissivemap_fragment>",
              `#include <emissivemap_fragment>
 vec3 ray=${reflectedView};
 totalEmissiveRadiance+=orbLight(wallPoint,ray);
 // Crossfade pitch classes along the perimeter, including the wrap seam.
 float note=(atan(wallPoint.z,wallPoint.x)/6.28318530718+.5)*24.;
 int pitch=int(mod(floor(note),12.));
 float light=mix(wallNotes[pitch],wallNotes[(pitch+1)%12],smoothstep(0.,1.,fract(note)));
 float drive=min(1.,light*1.6+wallKick*.28);
 ${detail}
 for(int i=0;i<${hits.length};i++){
 vec4 hit=courtHits[i];
 if(hit.z>=1.)continue;
 float d=distance(wallPoint.xz,hit.xy);
 float t=hit.z;
 float energy=smoothstep(0.,.065,t)*(1.-smoothstep(.15,1.,t));
 float band=1.-smoothstep(.12,1.45,abs(d-.45-hit.w*t*1.7));
 totalEmissiveRadiance+=courtColours[i]*energy*(band*.95+.26/(1.+d*d));
 }`,
            );
        };
      });
    },
  };
}
