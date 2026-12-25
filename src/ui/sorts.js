// Small pictures of the sorts of things there are, so that nobody has to be told
// in English which fish is meant. Each is a few strokes in a box 44 by 28, drawn
// in whatever colour its word has: b filled, s a line, k a dark line, K dark.

const f = (n) => +n.toFixed(1);
// a fish, nose to the left
const fish = (x, y, l, h, tail = .8) => `M${f(x - l)} ${y}Q${f(x - l * .3)} ${f(y - h * 1.35)} ${f(x + l * .6)} ${f(y - h * .22)}L${f(x + l)} ${f(y - h * tail)}L${f(x + l * .84)} ${y}L${f(x + l)} ${f(y + h * tail)}L${f(x + l * .6)} ${f(y + h * .22)}Q${f(x - l * .3)} ${f(y + h * 1.35)} ${f(x - l)} ${y}Z`;
const dot = (x, y, r) => `M${f(x - r)} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const lines = (a) => a.map(([x, y, u, v]) => `M${x} ${y}L${u} ${v}`).join('');
const flake = (x, y, r) => lines([[x - r, y, x + r, y], [f(x - r / 2), f(y - r * .87), f(x + r / 2), f(y + r * .87)], [f(x + r / 2), f(y - r * .87), f(x - r / 2), f(y + r * .87)]]);

// a goat: body, neck and head, legs, and then whatever makes it itself
const goat = (x = 0, y = 0, k = 1) => {
  const p = (a, b) => `${f(x + a * k)} ${f(y + b * k)}`;
  return [['b', `M${p(12, 11)}Q${p(20, 9)} ${p(31, 11)}Q${p(34, 13)} ${p(32, 18)}L${p(32, 26)}L${p(30, 26)}L${p(29, 19)}L${p(18, 19)}L${p(17, 26)}L${p(15, 26)}L${p(14, 18)}L${p(11, 12)}L${p(5, 11)}L${p(4, 9)}L${p(9, 5)}L${p(13, 6)}Z`], ['b', `M${p(32, 12)}L${p(36, 8)}L${p(34, 13)}Z`]];
};
const horns = 'M10 6Q13 0 20 2', beard = 'M6 11L6.5 15L8.5 11.5Z';
const trunk = (x, y, w) => `M${x - w} 26L${f(x - w * .6)} ${y}L${f(x + w * .6)} ${y}L${x + w} 26Z`;
const sea = 'M2 24Q7 21 12 24T22 24T32 24T42 24';
const stem = (x, y, u, v = 27) => `M${u} ${v}Q${u} ${f((y + v) / 2)} ${x} ${y}`;

export const SORTS = {
  fish: {
    sprat: [[10, 7], [25, 5], [17, 14], [33, 13], [11, 22], [27, 22]].map(([x, y]) => ['b', fish(x, y, 7, 2.3)]),
    flat: [['b', 'M4 16Q14 6 25 9Q33 11 35 15L41 11L41 21L35 17Q32 22 24 22Q12 23 4 16Z'], ['K', dot(11, 13, 1.3)], ['K', dot(14.5, 11.5, 1.3)], ['k', 'M17 16L33 16', 1], ['s', 'M3 26L41 26', 1]],
    cod: [['b', 'M3 14Q8 4 19 7Q29 9 36 13L42 8L42 20L36 15Q28 20 18 21Q7 23 3 14Z'], ['b', 'M13 7L17 2L20 7Z'], ['b', 'M21 7L25 4L27 9Z'], ['b', 'M28 10L31 7L33 11Z'], ['s', 'M7 20Q6 24 9 25', 1.4], ['K', dot(9, 12, 1.5)], ['k', 'M15 9Q18 14 15 19', 1.2]],
    tunny: [['b', 'M1 14Q12 3 24 7Q32 10 37 13L42 3Q39 14 42 25L37 15Q31 19 23 21Q11 24 1 14Z'], ['b', 'M20 7Q22 1 27 1Q24 4 25 8Z'], ['b', 'M21 21Q23 27 28 27Q25 24 26 20Z'], ['K', dot(8, 12.5, 1.3)], ['k', 'M14 15Q19 19 23 17', 1.3]],
    red: [['b', 'M5 15Q12 5 23 8Q31 10 34 14L40 9L40 21L34 16Q30 21 22 23Q11 24 5 15Z'], ['b', 'M12 9L13 3L16 7L18 2L21 6.5L23 2L26 7L28 4L30 10Z'], ['K', dot(11, 13, 1.6)], ['k', 'M17 10Q20 15 17 21', 1.2]],
    salmon: [['b', 'M7 8Q18 -1 28 7Q34 13 34 19L40 21L31 25L31 19Q26 14 19 13Q12 13 7 8Z'], ['K', dot(12.5, 7, 1.2)], ['k', 'M17 5Q18 8 16 11', 1.1], ['s', 'M3 25Q8 21 13 25T23 26', 1.5], ['s', 'M35 27L42 27', 1.5]],
    trout: [['b', fish(22, 14, 18, 7.5, .85)], ['b', 'M18 8L23 4L26 9Z'], ['K', dot(9, 13, 1.2)], ...[[15, 11], [19, 14], [23, 11.5], [27, 14], [18, 17.5], [24, 17]].map(([x, y]) => ['K', dot(x, y, 1.1)])],
    pike: [['b', 'M1 14L12 11Q24 9 34 12L41 8L41 20L34 16Q24 19 12 18Z'], ['b', 'M28 12L32 7L35 12Z'], ['K', dot(12, 13.4, 1.1)], ['k', 'M1 14.5L9 15.5', 1], ['s', 'M20 27L20 20M25 27L25 20M17 8L17 1M23 8L24 1', 1.4]],
  },
  tree: {
    broad: [['b', trunk(22, 14, 3.4)], ['b', 'M22 2Q29 0 32 5Q39 6 38 12Q38 18 31 17Q22 20 13 17Q6 18 6 12Q5 6 12 5Q15 0 22 2Z']],
    pine: [['b', trunk(22, 20, 1.6)], ['b', 'M22 0L28 8L25 8L31 15L27 15L34 23L10 23L17 15L13 15L19 8L16 8Z']],
    birch: [['b', 'M20.5 27L21 9L23 9L23.5 27Z'], ['k', 'M20.5 13L22.5 13M21.5 17L23.5 17M20.5 21L22.5 21M21.5 24.5L23.5 24.5', 1.1], ['s', 'M22 14L14 6M22 11L30 4M22 9L22 2M22 18L31 11', 1.2], ...[[13, 6], [17, 3], [22, 2.5], [30, 4], [27, 7], [32, 10.5], [11, 10], [16, 9], [34, 6]].map(([x, y]) => ['b', dot(x, y, 2)])],
    willow: [['b', 'M17 26Q19 16 16 8L21 7Q23 17 22 26Z'], ['b', 'M8 9Q14 0 24 3Q34 3 37 11Q30 7 22 9Q14 6 8 9Z'], ['s', 'M9 8Q6 14 8 21M14 7Q12 14 13 22M26 8Q28 15 27 22M31 8Q34 15 32 23M36 10Q39 16 37 23', 1.5], ['s', 'M26 26.5L42 26.5', 1.3]],
    apple: [['b', trunk(22, 15, 2.4)], ['b', 'M22 3Q31 2 34 9Q36 17 27 17L17 17Q8 17 10 9Q13 2 22 3Z'], ...[[16, 8], [22, 12], [28, 8], [22, 6], [15, 13], [29, 13.5]].map(([x, y]) => ['K', dot(x, y, 1.7)])],
    dead: [['b', 'M19.5 27L21 12L23 12L25 27Z'], ['s', 'M22 14L22 2M21.5 16L12 9L11 3M12 9L6 9M22.5 13L31 7L32 1M31 7L38 8M22 7L18 3', 1.7]],
    young: [['s', 'M22 26L22 13', 1.7], ['b', 'M22 17Q13 17 12 9Q20 9 22 17Z'], ['b', 'M22 14Q23 6 31 5Q31 13 22 14Z'], ['s', 'M14 26.5L30 26.5', 1.2]],
  },
  snow: {
    falling: [['s', [[8, 7, 4], [22, 5, 3], [35, 9, 4.5], [15, 18, 4.5], [29, 21, 3.5], [41, 22, 2.5], [4, 23, 2.5]].map((a) => flake(...a)).join(''), 1.3]],
    deep: [['b', 'M1 27L1 16Q6 8 14 11Q20 4 28 10Q37 7 43 16L43 27Z'], ['K', 'M13 22L21 14.5L29 22L26.5 22L26.5 27L15.5 27L15.5 22Z']],
    crust: [['b', 'M1 10L43 10L43 15L1 15Z'], ['k', 'M9 10L12 12.5L10 15M28 10L26 13L30 15', 1.1], ['s', 'M4 20L9 20M16 22L23 22M30 19L36 19M8 25L13 25M27 26L33 26', 1.3], ['b', 'M20 9L20 5L18 2L22 1L24 5L24 9Z']],
    wet: [['b', 'M1 4L43 4L43 9Q40 9 39 13Q37 18 35 12Q33 8 30 11Q28 19 25 19Q22 18 21 12Q18 8 15 12Q13 17 11 15Q9 9 6 10Q3 11 1 9Z'], ['b', dot(12, 21, 1.7)], ['b', dot(25, 24.5, 2)], ['b', dot(37, 20, 1.6)]],
    driven: [['b', 'M1 27Q18 26 27 15Q32 10 39 12Q33 13 34 18Q36 25 43 27Z'], ['s', 'M2 6L24 6Q29 6 28 3M7 11L20 11M2 16L14 16', 1.5]],
    old: [['b', 'M8 21Q12 15 20 17Q26 13 32 18Q37 18 38 21Z'], ['K', dot(17, 19.4, .9)], ['K', dot(24, 18, .9)], ['K', dot(30, 19.6, .9)], ['s', 'M2 23L43 23M5 23L4 19M41 23L42 18M7 27L14 27M25 27L36 27', 1.2], ['s', `${'M34 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0'}M37 2L37 .5M42 7L43.5 7M37 12L37 13.5M32 7L30.5 7`, 1.2]],
  },
  goat: {
    kid: [...goat(10, 9, .68), ['s', 'M17 12.5L18 10M19 12.8L20.5 10.6', 1.3], ['s', 'M4 26.5L41 26.5', 1]],
    nanny: [...goat(), ['s', 'M11 6Q14 3 16 4', 1.7], ['b', 'M24 18Q25 24 27.5 23Q30 23 30 18Z'], ['b', dot(27, 24, 1)]],
    billy: [...goat(), ['s', horns, 2.6], ['s', 'M13 7Q19 2 25 7', 2.2], ['b', beard]],
    white: [...goat().map(([, d]) => ['s', d, 1.2]), ['s', 'M10 5.5Q13 1 17 3', 1.4]],
    black: [...goat(), ['s', 'M11 6Q13 2 17 2', 1.7], ['b', 'M14 18L20 23L30 23L32 17Z'], ['K', dot(8, 8, .9)]],
    wild: [...goat(8, 0, .72), ['s', 'M15 4Q19 -2 27 2', 2], ['b', 'M8 28L13 20L22 18.5L34 19L42 28Z']],
  },
  wave: {
    ripple: [['s', 'M4 9Q9 7 14 9T24 9M20 15Q25 13 30 15T40 15M6 21Q11 19 16 21T26 21', 1.5]],
    swell: [['b', 'M1 20Q11 20 18 13Q23 8 29 13Q35 20 43 20L43 26L1 26Z']],
    breaker: [['b', 'M1 26Q10 25 13 14Q17 3 29 4Q38 6 38 15Q35 9 29 11Q23 14 27 21Q31 25 43 24L43 27L1 27Z'], ['b', dot(36, 19, 1.4)], ['b', dot(40, 15, 1.1)], ['b', dot(32.5, 17, 1.2)]],
    chop: [['b', 'M1 26L1 20Q6 19 8 12Q10 18 15 20Q19 19 21 10Q24 18 29 20Q33 18 35 12Q37 19 43 20L43 26Z'], ['s', 'M4 5L18 5Q22 5 21 2M25 7L36 7', 1.3]],
    drag: [['b', 'M1 27L43 27L43 12Q32 22 1 24Z'], ['s', 'M32 9L13 17M13 17L18 11.5M13 17L20.5 18', 1.6]],
    taker: [['b', 'M1 27Q6 24 8 12Q11 0 26 0Q40 2 41 13Q36 6 29 9Q22 13 26 21Q30 26 43 26L43 27Z'], ['b', 'M34 26L35 20L37 20L38 26Z'], ['b', dot(36, 18, 1.6)]],
  },
  reed: {
    shoot: [['b', 'M12 27L14 14L17 27Z'], ['b', 'M20 27L23 9L26 27Z'], ['b', 'M29 27L32 16L34 27Z'], ['s', 'M4 27L41 27', 1.2]],
    plume: [['s', stem(14, 8, 17) + stem(30, 6, 25), 1.6], ['b', 'M14 11Q6 9 7 1Q14 2 16 10Z'], ['b', 'M29 10Q28 1 37 0Q38 7 31 11Z']],
    dry: [['s', 'M12 27L12 9L6 13M20 27L20 5L27 10M28 27L28 12L23 16M35 27L35 7L41 12', 1.6], ['s', 'M12 9L14 5M35 7L33 2', 1]],
    thatch: [['b', 'M14 2L30 2L25 13L33 27L11 27L19 13Z'], ['k', 'M18 12L26 12M18 14.5L26 14.5', 1.3], ['k', 'M22 3L22 10M22 17L22 26M18 4L20.5 10M26 4L23.5 10M17 25L20 17M27 25L24 17', .9]],
    pipe: [['b', 'M5 19L37 8L39 12L7 23Z'], ['K', dot(17, 17, 1.2)], ['K', dot(23, 15, 1.2)], ['K', dot(29, 13, 1.2)], ['s', 'M38 5Q41 3 40 0M42 8Q44 7 44 5', 1.3]],
    fallen: [['s', 'M3 19L30 10M10 21L41 13M7 14L26 20', 1.9], ['s', sea, 1.4]],
  },
};

const DARK = '#122c34';
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function picture(idea, sort, color, label = '') {
  return `<svg class="sort" viewBox="0 0 44 28" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${label ? `<title>${esc(label)}</title>` : ''}${SORTS[idea][sort].map(([how, d, w]) => (how === 'b' || how === 'K' ? `<path d="${d}" fill="${how === 'b' ? color : DARK}"/>` : `<path d="${d}" fill="none" stroke="${how === 's' ? color : DARK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`)).join('')}</svg>`;
}

// The same again, but the thing itself: caught, and laid on a mat. Back, belly, fins.
const CATCH = {
  sprat: [[150, 176, 190], [236, 240, 234]], flat: [[142, 112, 78], [186, 158, 116]], cod: [[112, 118, 84], [216, 208, 172]], tunny: [[36, 52, 88], [176, 190, 204]],
  red: [[186, 62, 48], [240, 150, 116]], salmon: [[110, 122, 140], [238, 178, 158]], trout: [[122, 104, 58], [226, 196, 128]], pike: [[72, 98, 62], [200, 200, 140]],
};
// k: a colour, under the present light
export function caught(g, sort, x, y, width, k) {
  const [back, belly] = CATCH[sort], many = sort === 'sprat';
  g.save(); g.translate(x, y); g.scale(width / 44, width / 44); g.translate(-22, -14); g.lineCap = g.lineJoin = 'round';
  for (const [how, d, w] of SORTS.fish[sort]) {
    if (how === 's' && sort !== 'cod') continue; // the water it was in
    const p = new Path2D(d);
    if (how === 'b') {
      g.save(); g.translate(many ? .8 : 1.2, many ? 1 : 1.8); g.fillStyle = 'rgba(48,34,40,.34)'; g.fill(p); g.restore();
      const top = many ? +d.split(/[ Q]/)[1] - 3 : 5, f = g.createLinearGradient(0, top, 0, top + (many ? 6 : 17));
      f.addColorStop(0, k(back)); f.addColorStop(.42, k(back)); f.addColorStop(.85, k(belly)); f.addColorStop(1, k(belly));
      g.fillStyle = f; g.fill(p);
      if (!many) { g.save(); g.clip(p); g.strokeStyle = 'rgba(255,250,232,.3)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(5, 11); g.quadraticCurveTo(18, 5, 34, 12); g.stroke(); g.restore(); }
    } else if (how === 'K') { g.fillStyle = k([28, 26, 36]); g.fill(p); } else { g.strokeStyle = how === 's' ? k(back) : k(back.map((c) => c * .55)); g.lineWidth = w; g.stroke(p); }
  }
  g.restore();
}

// The same, on the map.
const made = new Map();
export function draw(g, idea, sort, color, x, y, width) {
  const key = idea + sort;
  if (!made.has(key)) made.set(key, SORTS[idea][sort].map(([how, d, w]) => [how, new Path2D(d), w]));
  g.save(); g.translate(x, y); g.scale(width / 44, width / 44); g.lineCap = g.lineJoin = 'round';
  for (const [how, d, w] of made.get(key)) if (how === 'b' || how === 's') { g.strokeStyle = 'rgba(12,30,36,.55)'; g.lineWidth = (w || 0) + 5; g.stroke(d); }
  for (const [how, d, w] of made.get(key)) {
    if (how === 'b' || how === 'K') { g.fillStyle = how === 'b' ? color : DARK; g.fill(d); } else { g.strokeStyle = how === 's' ? color : DARK; g.lineWidth = w; g.stroke(d); }
  }
  g.restore();
}
