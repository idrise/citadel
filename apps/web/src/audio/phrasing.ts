// Undertow. Two rising fifth/octave calls share a rhythm. Only the descent changes.
// Each row is the second half of one bar in degrees of the current voicing.
const DESCENTS = (
  [
    [4, 3, 2],
    [6, 5, 1],
    [5, 4, 3],
    [3, 2, 0],
    [6, 4, 2],
    [4, 2, 1],
  ] as const
).map(([a, b, c]) => [0, -1, -1, 3, -1, -1, 5, -1, a, -1, -1, b, -1, -1, c, -1]);

// After each drop, stretch one call and its answer across two whole bars.
const WIDE = [
  [0, -1, -1, -1, -1, -1, 3, -1, -1, -1, -1, -1, 5, -1, -1, -1],
  [4, -1, -1, -1, -1, -1, 3, -1, -1, -1, -1, -1, 2, -1, -1, -1],
] as const;

export function isHomeBar(bar: number) {
  return bar === 4 || bar === 5 || bar % 8 < 2;
}
export function melodyAt(bar: number, variant = 0, stretched = false): readonly number[] {
  if (stretched) return WIDE[bar % 2]!;
  const index = isHomeBar(bar) ? bar % 2 : 2 + ((bar + Math.floor(bar / 8) + variant) % 4);
  return DESCENTS[index]!;
}

// Derive slow motion from musical time so a seek or resume needs no oscillator state.
export function barFeel(bar: number, variant = 0) {
  const phase = (period: number) => 2 * Math.PI * (bar / period + variant / 4);
  const swell = Math.sin(phase(7));
  return {
    brightness: 0.18 * swell,
    echo: 0.26 - 0.06 * swell,
    pan: 0.17 * Math.sin(phase(11)),
    articulation: 1 + 0.16 * Math.cos(phase(7)),
  };
}
