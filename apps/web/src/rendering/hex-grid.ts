/** One world unit between neighbouring centres. Both court effects share the origin. */
export const HEX_GRID = `
  vec2 hexOffset(vec2 point) {
    vec2 period = vec2(1.0, 1.7320508);
    vec2 a = mod(point, period) - period * 0.5;
    vec2 b = mod(point + period * 0.5, period) - period * 0.5;
    return dot(a,a) < dot(b,b) ? a : b;
  }

  float hexJoint(vec2 offset, float pixel) {
    vec2 q = abs(offset);
    float edge = 0.5 - max(q.x, dot(q, vec2(0.5, 0.8660254)));
    return 1.0 - smoothstep(0.0, pixel, edge);
  }
`;
