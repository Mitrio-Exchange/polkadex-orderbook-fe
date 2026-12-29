export function contrast(foreground: string, background: string) {
  const luminance = (colour: string) => {
    const channels = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(colour);
    if (!channels) throw new Error(`Expected an opaque RGB colour, got ${colour}`);
    const [r, g, b] = channels.slice(1).map(value => {
      const v = Number(value) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const a = luminance(foreground), b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
