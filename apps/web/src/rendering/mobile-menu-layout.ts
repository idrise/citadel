/** One centred bottom stack, independent of width, orientation, touch mode or arena camera. */
export function mobileMenuLayout(width: number, height: number, result: boolean, loss = false) {
  const density = Math.max(0.92, Math.min(1, height / 600));
  const bottom = height - 18;
  const row = bottom - 152 * density;
  const labelY = row - 43 * density;
  const primary = { x: 0, y: bottom - 87 * density, width: 210, height: 54 * density };
  const secondary = { y: bottom - 24 * density, height: 48 * density };
  return {
    title: {
      x: 0,
      y: Math.min(height * 0.46, result ? bottom - 87 * density - 110 : labelY - 44),
      width: Math.min(width - 40, 500, height * 0.65),
    },
    label: { x: 0, y: labelY },
    count: { x: 0, y: row },
    controls: {
      start: primary,
      rematch: primary,
      retry: primary,
      back: { ...secondary, x: -62, width: 112 },
      options: { ...secondary, x: loss ? 62 : 0, width: loss ? 112 : 180 },
    },
  };
}
