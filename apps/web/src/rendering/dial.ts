/** World units, measured outwards from the inner light channel. */
export const DIAL = {
  width: 1.35,
  rail: 0.15,
  key: 0.28,
  tick: 0.12,
  sectors: 24,
  divisions: 6,
} as const;

// Keep tick widths in world units. Compensate for the camera foreshortening
// independently along the radius and tangent, including across atan's seam.
export const DIAL_SHADER = `
  float dialStroke(float distanceToCentre, float width, float pixel) {
    float halfWidth = max(width * 0.5, pixel * 0.52);
    return 1.0 - smoothstep(halfWidth - 0.5 * pixel, halfWidth + 0.5 * pixel, distanceToCentre);
  }

  vec3 dialLight(float offset, float angle, float radius, float pixel, float tangent,
                 vec3 dye, float gain, vec3 sweep) {
    const float width = ${DIAL.width};
    float edge = min(abs(offset), abs(offset - width));
    float centre = abs(offset - 0.5 * width);
    float sector = fract(angle * ${DIAL.sectors}.0 + 0.5) - 0.5;
    float pitch = radius * ${(2 * Math.PI) / DIAL.sectors};
    float dx = abs(sector) * pitch;
    float subdivision = fract(sector * ${DIAL.divisions}.0 + 0.5) - 0.5;
    float fine = abs(subdivision) * pitch / ${DIAL.divisions}.0;

    // A dark inset between a continuous inner rail and a segmented outer lip.
    float band = dialStroke(centre, width + 0.52, pixel);
    float rail = dialStroke(edge, ${DIAL.rail}, pixel);
    float gap = smoothstep(0.18, 0.28 + tangent, dx);
    float track = rail * (offset < 0.5 * width ? 0.66 : gap);
    float spill = 1.0 - smoothstep(0.0, 0.43 + pixel, edge);
    float bevel = dialStroke(abs(centre - 0.5 * width - 0.21), 0.065, pixel);
    float key = dialStroke(dx, ${DIAL.key}, tangent) * dialStroke(centre, 1.05, pixel);
    float tick = dialStroke(fine, ${DIAL.tick}, tangent) * dialStroke(centre, 0.44, pixel);
    vec3 enamel = vec3(0.009, 0.017, 0.036) + dye * 0.024;
    vec3 core = mix(dye, vec3(0.72, 0.91, 1.0), 0.19);
    vec3 light = dye * (spill * 0.105 + bevel * 0.18 + tick * 0.28)
               + core * (track * 0.52 + key * 0.67);
    return band * enamel + light * gain + sweep * (track * 0.6 + key + tick * 0.78 + spill * 0.21);
  }
`;
