// Colours are picked in OKLCH, so that every language and every family of words
// is as loud as every other.
export function lch(l, c, h) {
  const a = c * Math.cos(h * Math.PI / 180), b = c * Math.sin(h * Math.PI / 180);
  const L = (l + .3963377774 * a + .2158037573 * b) ** 3, M = (l - .1055613458 * a - .0638541728 * b) ** 3, S = (l - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * L - 3.3077115913 * M + .2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - .3413193965 * S, -.0041960863 * L - .7034186147 * M + 1.707614701 * S]
    .map((x) => Math.round(255 * Math.max(0, Math.min(1, x <= .0031308 ? 12.92 * x : 1.055 * Math.max(x, 0) ** (1 / 2.4) - .055))));
}
export const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const HUES = [38, 235, 98, 345, 175, 292, 65, 205, 320, 140, 15, 262];
export const tint = (i) => lch(.72, .135, HUES[i % HUES.length] + Math.floor(i / HUES.length) * 13);
export const pale = (i) => lch(.9, .07, HUES[i % HUES.length] + Math.floor(i / HUES.length) * 13);
