import { Color, Vector4, type Vector3 } from "three";
import { MAX_LIVE_BALLS } from "../simulation/arena-tuning";

// Soft point reflections on the existing materials. Use the rendered positions
// so even a held serve, a morph or a departing wave moves with its reflection.
export function createBallReflections() {
  const positions = Array.from({ length: MAX_LIVE_BALLS }, () => new Vector4());
  const colours = positions.map(() => new Color());
  const count = { value: 0 };
  return {
    uniforms: {
      orbPositions: { value: positions },
      orbColours: { value: colours },
      orbCount: count,
    },
    reset() {
      count.value = 0;
    },
    add(point: Vector3, scale: number, colour: Color) {
      if (count.value >= positions.length || scale <= 0 || point.y > 5) return;
      const index = count.value++;
      positions[index]!.set(point.x, point.y, point.z, scale);
      colours[index]!.copy(colour);
    },
  };
}
export type BallReflections = ReturnType<typeof createBallReflections>;

export const reflectedBalls = `
uniform vec4 orbPositions[${MAX_LIVE_BALLS}];
uniform vec3 orbColours[${MAX_LIVE_BALLS}];
uniform int orbCount;
vec3 orbLight(vec3 point,vec3 ray){
  vec3 light=vec3(0.);
  for(int i=0;i<orbCount;i++){
    vec4 orb=orbPositions[i];
    vec3 delta=orb.xyz-point;
    float d2=dot(delta,delta);
    if(d2>6.25)continue;
    float along=max(0.,dot(delta,ray));
    float miss=max(0.,d2-along*along);
    float glint=1.-smoothstep(.008,.09+.045*d2,miss);
    float halo=.48/(1.+d2*4.);
    light+=mix(orbColours[i],vec3(1.),.23)*orb.w*(halo+.87*glint)*(1.-smoothstep(.16,6.25,d2));
  }
  return min(light,vec3(1.4));
}
`;
