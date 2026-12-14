import { BoxGeometry, Color, Vector2, InstancedMesh, Matrix4, ShaderMaterial } from "three";

/** A deterministic city below the arena. Main camera only, never recaptured in the mirrors. */
export function createSkyline() {
  let seed = 317;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const transforms: Matrix4[] = [];
  function block(x: number, z: number, top: number, w: number, d: number, h: number) {
    transforms.push(new Matrix4().makeScale(w, h, d).setPosition(x, top - h / 2, z));
  }
  for (let i = -19; i <= 19; i++)
    for (let j = -19; j <= 19; j++) {
      const x = i * 3.65,
        z = j * 3.65;
      const r = Math.hypot(x, z);
      if (r < 12 || r > 70 || random() < 0.13) continue;
      const w = 1.45 + random() * 1.8,
        d = 1.45 + random() * 1.8;
      const roof = -6 - random() * 16 - Math.max(0, 20 - r) * 0.75;
      block(x, z, roof, w, d, 40 + roof);
      if (random() < 0.68) {
        block(x, z, roof + 0.62, w * 0.68, d * 0.68, 0.63);
        if (random() < 0.28) block(x, z, roof + 2, 0.09, 0.09, 1.4);
      }
    }
  const pitches = new Float32Array(12);
  const pulse = { value: 0 };
  const phase = { value: 0 },
    origin = new Vector2(),
    tint = new Color(0x60ddff);
  const material = new ShaderMaterial({
    name: "MidnightCity",
    uniforms: {
      pitches: { value: pitches },
      pulse,
      phase,
      origin: { value: origin },
      tint: { value: tint },
    },
    vertexShader: `
 uniform float pitches[12];
 varying vec3 world;
 varying vec3 local;
 varying vec3 size;
 varying vec3 norm;
 varying vec2 id;
 varying float noteLight;
 void main(){
 size=vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z);
 world=(instanceMatrix*vec4(position,1.)).xyz;
 local=position*size;
 norm=normal;
 id=instanceMatrix[3].xz;
 // All sections of a tower share one pitch, regardless of view or camera movement.
 noteLight=pitches[int(mod(dot(round(id/3.65),vec2(5.,7.)),12.))];
 gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
 }`,
    fragmentShader: `
 uniform float pulse;
 uniform float phase;
 uniform vec2 origin;
 uniform vec3 tint;
 varying vec3 world;
 varying vec3 local;
 varying vec3 size;
 varying vec3 norm;
 varying vec2 id;
 varying float noteLight;
 float hash(vec2 p){
 vec3 p3=fract(p.xyx*vec3(.1031,.103,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
 }
 void main(){
 float key=hash(id);
 float depth=size.y*.5-local.y;
 float w=abs(norm.x)>.5 ? local.z : local.x;
 vec2 cell=vec2(w*3.5,depth*3.15);
 vec2 aa=min(vec2(.5),fwidth(cell));
 vec2 panel=1.-smoothstep(vec2(.31,.18)-aa,vec2(.31,.18)+aa,abs(fract(cell)-.5));
 float lit=step(.78,hash(floor(cell)+id))*panel.x*panel.y;
 vec3 light=mix(vec3(.036,.39,.85),vec3(.65,.075,.31),step(.72,key));
 if(key<.14)light=vec3(.9,.38,.12);
 float band=1.-smoothstep(.02,.09,abs(depth-.24));
 vec2 edge=size.xz*.5-abs(local.xz);
 float trim=1.-smoothstep(.018,.075,min(edge.x,edge.y));
 float roof=step(.5,norm.y);
 float tower=step(1.,size.x);
 float glow=mix((lit*.42+band*.55)*step(.44,depth+.35),trim*.44,roof);
 vec3 colour=vec3(.004,.009,.028)*(1.+norm.x*.45+roof*1.6);
 colour+=light*(glow*mix(.16,1.,step(.29,key))+.018*roof)*tower;
 colour+=vec3(.9,.03,.04)*(1.-tower)*(1.-smoothstep(.04,.18,depth));
 // Neighbouring rooftops catch the light in sequence, like a stadium wave.
 float front=distance(id,origin)+depth*.55-82.*phase;
 float wave=1.-smoothstep(0.,10.,abs(front));
 float envelope=smoothstep(0.,.09,phase)*(1.-smoothstep(.72,1.,phase));
 colour+=tint*(glow*.72+.038)*wave*envelope;
 // A kick picks out rooflines and window strips, leaving the fog dark.
 colour+=light*noteLight*(.095+.94*lit+.42*band)*tower;
 colour+=light*pulse*(roof*trim*.72+lit*.19)*tower;
 float haze=smoothstep(4.,38.,-world.y);
 vec3 fog=mix(vec3(.014,.048,.105),vec3(.078,.019,.11),.5+.5*sin(world.x*.13+world.z*.08));
 colour=mix(colour,fog,haze);
 colour=mix(colour,vec3(.008,.012,.033),smoothstep(42.,78.,length(world.xz)));
 gl_FragColor=vec4(colour,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const mesh = new InstancedMesh(new BoxGeometry(), material, transforms.length);
  transforms.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.name = "skyline";
  mesh.layers.set(1);
  return {
    mesh,
    phase,
    origin,
    tint,
    celebrate(x: number, z: number, colour: number) {
      if (phase.value < 1) return;
      origin.set(x, z);
      tint.setHex(colour);
      phase.value = 0;
    },
    update(dt: number, paused: boolean, reduced: boolean, beat = 0, notes?: Float32Array) {
      if (!paused && !reduced && notes?.length === 12) pitches.set(notes);
      else pitches.fill(0);
      pulse.value = reduced || paused ? 0 : Math.min(1, Math.max(0, beat));
      if (reduced) phase.value = 1;
      else if (!paused && dt > 0) phase.value = Math.min(1, phase.value + dt / 1.65);
    },
  };
}
