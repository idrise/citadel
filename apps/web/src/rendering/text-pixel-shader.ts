export const TEXT_PIXEL_WORLD_SIZE = 0.068;

export const textPixelVertexShader = `
  uniform sampler2D sprite;
  uniform vec2 grid;
  uniform vec4 viewport;
  uniform float pixelDensity;
  uniform float magnification;
  uniform float pixelMix;
  uniform float firework;
  attribute vec2 texel;
  varying float emission;
  varying float displayTile;
  varying float acrossText;
  varying float spark;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(23.61, 71.19))) * 43758.5453);
  }

  void main() {
    emission = texture2D(sprite, (texel + 0.5) / grid).r;
    acrossText = (texel.x + 0.5) / grid.x;
    spark = 0.0;
    if (emission < 0.12) {
      displayTile = 1.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    float pixelSize = ${TEXT_PIXEL_WORLD_SIZE} * min(1.0, magnification);
    vec4 view = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    // The entrance shrinks the lettering in place. Move it towards the camera
    // from its anchor once the rush begins, keeping it above the arena floor.
    view.xyz /= max(1.0, magnification);
    vec2 topLeft = texel - grid * 0.5 + vec2(0.0, 1.0);
    view.xy += topLeft * pixelSize;
    if (firework > 0.0) {
      spark = hash(texel);
      float angle = hash(texel + 31.7) * 6.283185;
      vec2 flare = vec2(cos(angle), sin(angle)) * mix(1.1, 5.3, spark);
      vec2 outward = (texel / grid - 0.5) * vec2(7.0, 3.7);
      view.xy += (outward + flare) * (1.0 - exp(-1.8 * firework));
      view.y += 0.65 * firework - 1.7 * firework * firework;
      view.z += (spark - 0.5) * min(firework, 1.0) * 2.0;
    }
    vec4 clip = projectionMatrix * view;
    vec2 cellOffset = (position.xy + vec2(0.5, -0.5)) * pixelSize;
    vec4 filledClip = clip + projectionMatrix * vec4(cellOffset, 0.0, 0.0);

    // Keep the tile anchored to the cell's first pixel. Increase its width only
    // once the projected cell has room for a larger square and a clear gap.
    vec2 corner = (clip.xy / clip.w * 0.5 + 0.5) * viewport.zw + viewport.xy;
    vec2 centre = vec2(ceil(corner.x - 0.5), floor(corner.y - 0.5)) + 0.5;
    float spacing = abs(projectionMatrix[0][0] * pixelSize / clip.w) * viewport.z * 0.5;
    float displaySpacing = spacing / max(pixelDensity, 0.001);
    // Display pixels keep the steps visible on high-DPI screens. Snap the actual
    // quad to whole framebuffer pixels, even when adaptive resolution is active.
    displayTile = 1.0 + step(4.5, displaySpacing) + step(9.0, displaySpacing);
    float tileSize = max(displayTile, floor(displayTile * pixelDensity + 0.5));
    if (firework > 0.0) {
      displayTile = spark < 0.24 ? 3.0 : 2.0;
      tileSize = max(displayTile, floor(displayTile * pixelDensity + 0.5));
    }
    vec2 tileOffset = vec2(0.5, -0.5) * (tileSize - 1.0) + position.xy * tileSize;
    vec2 ndc = (centre + tileOffset - viewport.xy) * 2.0 / viewport.zw - 1.0;
    vec4 tileClip = vec4(ndc * clip.w, clip.z, clip.w);
    gl_Position = mix(filledClip, tileClip, pixelMix);
  }
`;

export const textPixelFragmentShader = `
  uniform vec3 tint;
  uniform float brightnessGain;
  uniform float opacity;
  uniform vec4 clearance;
  uniform float pixelMix;
  uniform float sheen;
  uniform float firework;
  varying float emission;
  varying float displayTile;
  varying float acrossText;
  varying float spark;

  void main() {
    // Reduce the gain per pixel as the lit area grows, leaving each tile a bright core.
    float core = smoothstep(0.45, 1.7, emission);
    float glow = smoothstep(0.65, 1.0, pixelMix);
    float highlight = 1.0 - smoothstep(0.03, 0.21, abs(acrossText - sheen));
    vec3 colour = mix(tint, vec3(1.0), (mix(0.16, 0.29, glow) + highlight * 0.34) * core);
    float tileGain = pow(displayTile, -0.64);
    float brightness = mix(min(emission * 1.55, 4.6), min(emission * 8.0, 13.0) * tileGain, glow);
    brightness *= 1.0 + highlight * 0.26;
    float fade = opacity;
    if (firework > 0.0) {
      float scatter = smoothstep(0.0, 0.16, firework);
      vec3 embers = mix(vec3(1.0, 0.14, 0.055), vec3(1.0, 0.88, 0.37), spark);
      colour = mix(colour, embers, scatter * 0.78);
      fade *= 1.0 - smoothstep(0.42 + spark * 0.29, 0.84 + spark * 0.37, firework);
      brightness *= 0.87 + 0.13 * cos(firework * 29.0 + spark * 16.0);
    }
    if (clearance.z > 0.0) {
      float distanceFromCentre = length((gl_FragCoord.xy - clearance.xy) / clearance.zw);
      fade *= smoothstep(1.0, 1.8, distanceFromCentre);
    }
    gl_FragColor = vec4(colour * brightness * brightnessGain, fade);
    #include <colorspace_fragment>
  }
`;
