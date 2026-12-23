// Waypoints of the path painted in assets/scenes/term-map.webp, in fractions of the canvas (3:2).
// It goes from the bottom left corner to the foot of the castle without crossing itself.
const outline = [
  [.075, .89], [.12, .865], [.20, .835], [.30, .81], [.40, .795], [.455, .775], [.47, .745], [.46, .71],
  [.49, .685], [.54, .66], [.575, .63], [.54, .585], [.45, .57], [.35, .54], [.33, .50], [.36, .48],
  [.42, .47], [.49, .455], [.54, .44], [.565, .42], [.555, .39], [.58, .37], [.62, .36], [.66, .35],
  [.69, .345], [.73, .32], [.755, .30], [.80, .285], [.85, .27], [.875, .25], [.88, .23], [.85, .21],
  [.80, .20], [.755, .19], [.745, .17], [.77, .155], [.82, .15]
];
const ASPECT = 1.5;
const steps = (() => {
  const output = [];
  for (let i = 1; i < outline.length; i++) {
    const [x1, y1] = outline[i - 1], [x2, y2] = outline[i];
    const n = Math.max(1, Math.ceil(Math.hypot((x2 - x1) * ASPECT, y2 - y1) / .002));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) output.push({ x: x1 + (x2 - x1) * k / n, y: y1 + (y2 - y1) * k / n });
  }
  return output;
})();
const distance = (a, b) => Math.hypot((a.x - b.x) * ASPECT, a.y - b.y);

// Places the nodes at the same direct distance from their neighbours: tight curves do not pile them up.
function deal(gap) {
  const nodes = [steps[0]];
  for (const point of steps) if (nodes.every(node => distance(point, node) >= gap)) nodes.push(point);
  return nodes;
}

export function routePoints(count) {
  if (!Number.isInteger(count) || count < 1) return [];
  if (count === 1) return [{ x: .47, y: .745 }];
  let low = 0, high = 1;
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (deal(middle).length >= count) low = middle; else high = middle;
  }
  const nodes = deal(low).slice(0, count);
  // With more nodes than fit, the last one stays at the end of the path.
  nodes[count - 1] = steps.at(-1);
  return nodes;
}

// Draws the painted path as a smooth curve through its waypoints (Catmull-Rom → Bézier).
export function routeSvg(points) {
  if (points.length < 2) return "";
  const p = outline.map(([x, y]) => [x * 1000, y * 667]);
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], f = p[Math.min(p.length - 1, i + 2)];
    const c1 = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], c2 = [c[0] - (f[0] - b[0]) / 6, c[1] - (f[1] - b[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${c[0].toFixed(1)},${c[1].toFixed(1)}`;
  }
  return d;
}

// ---- Map of the whole subject: picture assets/scenes/subject-map.webp (3:2) ----
// Painted path, from the bottom left corner to the entrance of the dragon's lair, in fractions of the canvas.
export const subjectRoute = [
  [.027, .949], [.051, .918], [.077, .895], [.143, .872], [.208, .866], [.262, .855], [.322, .818], [.363, .784], [.443, .772],
  [.522, .762], [.564, .719], [.552, .686], [.517, .629], [.455, .601], [.403, .585], [.372, .552], [.379, .523], [.42, .502],
  [.486, .493], [.559, .501], [.638, .493], [.67, .465], [.667, .447], [.627, .426], [.56, .399], [.512, .382], [.504, .362],
  [.515, .346], [.571, .326], [.651, .321], [.71, .3], [.755, .26], [.806, .242], [.836, .213], [.839, .177], [.861, .172], [.898, .171]
];
// The six villages painted along the path, in the order they are visited.
const villages = [[.208, .866], [.564, .719], [.379, .523], [.667, .447], [.504, .362], [.806, .242]];
// Which villages the terms take depending on how many there are, spread along the path.
const spread = { 0: [], 1: [2], 2: [1, 4], 3: [0, 2, 4], 4: [0, 1, 3, 5], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };

// With more villages than painted they are spread at equal distances along the path.
function byLength(count) {
  const stretches = subjectRoute.slice(1).map(([x, y], i) => Math.hypot((x - subjectRoute[i][0]) * 1536, (y - subjectRoute[i][1]) * 1024));
  const long = stretches.reduce((sum, stretch) => sum + stretch, 0);
  return Array.from({ length: count }, (_, k) => {
    let missing = (k + .5) / (count + .5) * long;
    for (let i = 0; i < stretches.length; i++) {
      if (missing <= stretches[i]) {
        const f = missing / stretches[i];
        return [subjectRoute[i][0] + (subjectRoute[i + 1][0] - subjectRoute[i][0]) * f, subjectRoute[i][1] + (subjectRoute[i + 1][1] - subjectRoute[i][1]) * f];
      }
      missing -= stretches[i];
    }
    return subjectRoute.at(-1);
  });
}

// One stop for each term and, at the end, the dragon's lair.
export function subjectPoints(termCount) {
  if (!Number.isInteger(termCount) || termCount < 0) return [];
  const towns = termCount <= 6 ? spread[termCount].map(i => villages[i]) : byLength(termCount);
  return [...towns, subjectRoute.at(-1)].map(([x, y]) => ({ x, y }));
}
