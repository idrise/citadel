import { Vector4, type Group } from "three";
import { ARENA } from "../simulation/arena";
import { SUPPLIES } from "../simulation/supplies";
import { CAPSULE_HEIGHT } from "./health-piece";

/** Only the defending bank is close enough to resolve in this bat.
 * Read the rendered transforms so a lost or rising capsule follows its own reflection. */
export function createCapsuleReflections() {
  const pieces = Array.from({ length: SUPPLIES.maxPieces }, () => new Vector4());
  const count = { value: 0 };
  return {
    uniforms: { capsuleBases: { value: pieces }, capsuleCount: count },
    update(bank: readonly Group[], enabled: boolean) {
      count.value = 0;
      if (!enabled) return;
      for (const piece of bank) {
        if (!piece.visible || piece.scale.x <= 0) continue;
        const { x, y, z } = piece.position;
        pieces[count.value++]!.set(x, y, z, piece.scale.x);
      }
    },
  };
}
export type CapsuleReflections = ReturnType<typeof createCapsuleReflections>;

// Closest point of the reflected ray to each vertical axis. Soften the
// projected outline with distance, keeping the cap brighter than the body.
export const reflectedCapsules = `
uniform vec4 capsuleBases[${SUPPLIES.maxPieces}];
uniform int capsuleCount;
uniform vec3 capsuleTint;
vec3 capsuleLight(vec3 point,vec3 ray){
  float intensity=0.;
  float horizontal=max(.001,dot(ray.xz,ray.xz));
  for(int i=0;i<capsuleCount;i++){
    vec4 base=capsuleBases[i];
    vec3 delta=base.xyz-point;
    float distanceAlong=dot(delta.xz,ray.xz)/horizontal;
    if(distanceAlong<=0. || distanceAlong>6.)continue;
    vec3 offset=distanceAlong*ray-delta;
    float radius=${ARENA.pieceRadius}*base.w;
    float height=${CAPSULE_HEIGHT}*base.w;
    float blur=.042+.03*distanceAlong;
    float across=length(offset.xz);
    float side=1.-smoothstep(radius*.44,radius+blur,across);
    float top=offset.y-height;
    float body=smoothstep(-blur,blur,offset.y)*(1.-smoothstep(-blur,blur,top));
    // At grazing angles the round cap projects to a shallow ellipse.
    float slope=abs(ray.y)*inversesqrt(horizontal);
    float cap=length(vec2(across,(top+.07*base.w)/max(.53,slope)));
    float rim=1.-smoothstep(.03,blur*2.,max(0.,cap-radius*.40));
    float image=.11*side*body+.25*rim;
    intensity=max(intensity,image*min(1.,base.w)*(1.-smoothstep(3.,6.,distanceAlong)));
  }
  return mix(capsuleTint,vec3(1.),.18)*intensity;
}
`;
