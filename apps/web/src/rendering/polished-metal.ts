import { reflectedCapsules, type CapsuleReflections } from "./capsule-reflections";
import { reflectedBalls, type BallReflections } from "./ball-reflections";
import { Color, MeshPhysicalMaterial } from "three";

// A ring of softboxes above and below the court. Vertical faces reflect
// downwards at this camera angle, below the existing environment lights.
// Sample the rig along the reflected view ray, with no extra capture passes.
export const studioReflection = `
vec3 studioLight(vec3 ray, vec3 point) {
  vec3 r=normalize(ray+point*.023);
  vec2 u=normalize(r.xz+vec2(.0001));
  float slope=r.y+.12*u.x-.055*u.y;
  float key=abs(u.x*.92+u.y*.392+.095*slope);
  float fill=abs(u.x*.34-u.y*.94);
  float strip=1.-smoothstep(.022,.085,key);
  float soft=1.-smoothstep(.025,.32,key);
  float bank=1.-smoothstep(.08,.24,fill);
  float sky=smoothstep(.04,.86,slope);
  vec3 light=mix(vec3(.002,.006,.017),vec3(.018,.047,.093),sky);
  light+=vec3(.44,.69,.93)*(.55*strip+.21*soft+.14*bank);
  light+=vec3(.14,.25,.39)*(1.-smoothstep(.003,.065,abs(slope+.57)));
  light+=vec3(.39,.54,.72)*(1.-smoothstep(.01,.067,abs(slope-.59)));
  light+=vec3(.09,.03,.15)*(1.-smoothstep(.015,.17,abs(slope+.88)));
  return light;
}
`;
export const reflectedView =
  "inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix)";

export function polishedMetal(colour: number, roughness = 0.27) {
  return new MeshPhysicalMaterial({
    color: colour,
    metalness: 0.94,
    roughness,
    clearcoat: 0.34,
    clearcoatRoughness: 0.26,
  });
}

export function paddleMetal(
  colour: number,
  face: boolean,
  orbs?: BallReflections,
  bank?: CapsuleReflections,
) {
  const material = polishedMetal(0x8693a6, face ? 0.285 : 0.31);
  const tint = new Color(colour);
  material.color.lerp(tint, 0.38);
  material.emissive.copy(tint);
  material.emissiveIntensity = face ? 0.052 : 0.19;
  if (!face || (!orbs && !bank)) return material;
  material.customProgramCacheKey = () => `paddle-metal-${Boolean(orbs)}-${Boolean(bank)}`;
  material.onBeforeCompile = (shader) => {
    if (orbs) Object.assign(shader.uniforms, orbs.uniforms);
    if (bank) Object.assign(shader.uniforms, bank.uniforms, { capsuleTint: { value: tint } });
    const varying = "varying vec3 batPoint;\n";
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
    batPoint=(modelMatrix*vec4(position,1.)).xyz;`,
      );
    shader.fragmentShader =
      varying +
      (orbs ? reflectedBalls : "") +
      (bank ? reflectedCapsules : "") +
      shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
      vec3 ray=${reflectedView};
      ${orbs ? "totalEmissiveRadiance+=.55*orbLight(batPoint,ray);" : ""}
      ${bank ? "totalEmissiveRadiance+=capsuleLight(batPoint,ray);" : ""}`,
      );
  };
  return material;
}
