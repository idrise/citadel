import { ExtrudeGeometry, Group, Mesh, ShaderMaterial, Shape, Vector2 } from "three";

// Outlines in cap-height units. The split peak and floating keystone form the A.
const letters = [
  [
    0.96, 1, 0.2, 1, 0, 0.8, 0, 0.2, 0.2, 0, 0.96, 0, 0.96, 0.24, 0.33, 0.24, 0.27, 0.3, 0.27, 0.7,
    0.33, 0.76, 0.96, 0.76,
  ],
  [0, 0, 0.27, 0, 0.27, 1, 0, 1],
  [0, 1, 0.96, 1, 0.96, 0.76, 0.62, 0.76, 0.62, 0, 0.34, 0, 0.34, 0.76, 0, 0.76],
  [0, 0, 0.49, 1.13, 0.7, 1.13, 1.19, 0, 0.89, 0, 0.595, 0.73, 0.3, 0],
  [
    0, 1, 0.73, 1, 0.98, 0.75, 0.98, 0.25, 0.73, 0, 0, 0, 0, 0.64, 0.27, 0.64, 0.27, 0.24, 0.61,
    0.24, 0.71, 0.34, 0.71, 0.66, 0.61, 0.76, 0, 0.76,
  ],
  [
    0, 1, 0.88, 1, 0.88, 0.76, 0.27, 0.76, 0.27, 0.61, 0.78, 0.61, 0.78, 0.39, 0.27, 0.39, 0.27,
    0.24, 0.88, 0.24, 0.88, 0, 0, 0,
  ],
  [0, 1, 0.27, 1, 0.27, 0.24, 0.88, 0.24, 0.88, 0, 0, 0],
];

export function createWordmark() {
  const shapes: Shape[] = [];
  let x = 0,
    peak = 0;
  function outline(points: number[]) {
    const path = new Shape();
    for (let i = 0; i < points.length; i += 2) {
      const y = points[i + 1]!;
      const u = x + points[i]! + y * 0.095;
      if (i === 0) path.moveTo(u, y);
      else path.lineTo(u, y);
    }
    path.closePath();
    shapes.push(path);
  }
  for (const [i, points] of letters.entries()) {
    if (i === 3) {
      peak = x;
      outline([0.46, 0.08, 0.595, 0.4, 0.73, 0.08, 0.595, -0.07]);
    }
    outline(points);
    x += Math.max(...points.filter((_, j) => j % 2 === 0)) + 0.105;
  }
  const geometry = new ExtrudeGeometry(shapes, {
    depth: 0.16,
    bevelSize: 0.019,
    bevelThickness: 0.025,
    bevelSegments: 1,
  });
  geometry.center();
  geometry.computeBoundingBox();
  const left = geometry.boundingBox!.min.x;
  const material = new ShaderMaterial({
    name: "CitadelAlloy",
    uniforms: {
      peak: { value: new Vector2(left + peak - 0.02, left + peak + 1.265) },
      rise: { value: 1 },
    },
    vertexShader: `
 varying vec3 p;
 varying vec3 n;
 void main(){ p=position; n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
 `,
    fragmentShader: `
 varying vec3 p;
 varying vec3 n;
 uniform vec2 peak;
 uniform float rise;
 void main(){
 float h=p.y+0.56;
 float u=p.x-p.y*.095;
 bool crown=u>peak.x && u<peak.y;
 vec3 tint=crown?vec3(1.,.12,.045):vec3(.36,.82,1.);
 float face=smoothstep(.87,.98,n.z);
 float bevel=step(.1,n.z)*(1.-face);
 vec3 side=tint*(.04+.09*max(n.y,0.)+.15*smoothstep(.035,.09,p.z));
 vec3 alloy=mix(tint*.38,tint*1.5,smoothstep(.39,.44,h));
 alloy+=tint*(.52*pow(1.-clamp(h,0.,1.),3.)+.18*h);
 vec3 colour=mix(side,alloy,face)+bevel*tint*(.48+1.6*max(0.,n.y));
 float sweep=1.-smoothstep(.0,.8,abs(u+p.y*.56-mix(-4.7,4.7,rise)));
 colour+=vec3(1.,.92,.76)*sweep*max(n.z,0.);
 gl_FragColor=vec4(colour,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const group = new Group();
  group.name = "neon-text:CITADEL";
  group.add(new Mesh(geometry, material));
  return { group, rise: material.uniforms.rise! };
}
