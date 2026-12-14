import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from "three";

/** Draw the bevel, keyline and paired markers in one pass at CSS pixel scale. */
export function createMenuPlate(width: number, height: number, primary: boolean) {
  const uniforms = {
    size: { value: new Vector2(width, height) },
    accent: { value: new Color(primary ? 0xff6845 : 0x79cff2) },
    primary: { value: primary },
    hover: { value: 0 },
  };
  const material = new ShaderMaterial({
    name: "MenuPlate",
    uniforms,
    transparent: true,
    toneMapped: false,
    vertexShader: `
      varying vec2 coord;
      void main(){
        coord = uv - 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      uniform vec2 size;
      uniform vec3 accent;
      uniform bool primary;
      uniform float hover;
      void main(){
        vec2 inset = (0.5 - abs(coord)) * size;
        float cut = (inset.x + inset.y - 10.0) * 0.7071;
        float edge = min(min(inset.x, inset.y), cut);
        float aa = max(fwidth(edge), 0.1);
        float line = 1.0 - smoothstep(1.5 - aa * 0.5, 1.5 + aa * 0.5, edge);
        vec3 base = vec3(0.003, 0.009, 0.023);
        float fill = primary ? 0.90 + 0.26 * coord.y : 0.018;
        float ink = line * (primary ? 1.0 : 0.46);
        if(primary){
          float dy = abs(coord.y * size.y);
          float chevron = abs(inset.x - 22.0 + dy * 0.75);
          ink -= (1.0 - smoothstep(1.3, 2.5, chevron)) * (1.0 - smoothstep(7.0, 8.0, dy));
        }
        vec3 colour = base + accent * max(0.,fill + 0.16 * hover + ink * (1.0 + hover));
        if(primary) colour+=vec3(.08,.38,.27)*(line*.66+hover*.5);
        gl_FragColor = vec4(colour, smoothstep(0.0, aa, edge));
        #include <colorspace_fragment>
      }
    `,
  });
  return { body: new Mesh(new PlaneGeometry(width, height), material), uniforms };
}
