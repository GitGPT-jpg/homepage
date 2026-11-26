// Camera paths for the 3D shots. Keyframes: t (ms in shot), p (camera), g (look-at), f (fov), r (roll).
// World space is metres, x east, y up, z south. Hermite interpolation keeps velocity continuous across keys.
const lerp = (a, b, u) => a + (b - a) * u;

function track(keys) {
  const n = keys.length, ch = ['p0', 'p1', 'p2', 'g0', 'g1', 'g2', 'f', 'r'];
  const v = keys.map((k) => [k.p[0], k.p[1], k.p[2], k.g[0], k.g[1], k.g[2], k.f, k.r || 0]);
  const tan = v.map((_, i) => {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dt = keys[b].t - keys[a].t || 1;
    return v[i].map((_, c) => {
      const d0 = i > 0 ? (v[i][c] - v[i - 1][c]) / (keys[i].t - keys[i - 1].t) : null;
      const d1 = i < n - 1 ? (v[i + 1][c] - v[i][c]) / (keys[i + 1].t - keys[i].t) : null;
      if (d0 === null) return d1;
      if (d1 === null) return d0;
      if (d0 * d1 <= 0) return 0;
      const m = (v[b][c] - v[a][c]) / dt;
      return Math.sign(m) * Math.min(Math.abs(m), 3 * Math.min(Math.abs(d0), Math.abs(d1)));
    });
  });
  return (t) => {
    t = Math.max(keys[0].t, Math.min(keys[n - 1].t, t));
    let i = 0;
    while (i < n - 2 && t > keys[i + 1].t) i++;
    const h = keys[i + 1].t - keys[i].t, u = (t - keys[i].t) / h, u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    const o = v[i].map((_, c) => h00 * v[i][c] + h10 * h * tan[i][c] + h01 * v[i + 1][c] + h11 * h * tan[i + 1][c]);
    return {p: o.slice(0, 3), g: o.slice(3, 6), f: o[6], r: o[7]};
  };
}

// Shot 2-4: down onto Santiago, past the tower with the Andes behind it, then over the ridge.
export const SCL_MS = 6400;
export const sclPath = track([
  {t: 0, p: [-14000, 7200, 9000], g: [0, 500, 0], f: 34},
  {t: 1500, p: [-5200, 2900, 3300], g: [800, 650, -300], f: 36},
  {t: 3000, p: [-1600, 1160, 900], g: [1800, 950, -200], f: 40},
  {t: 4300, p: [1900, 1230, -450], g: [8200, 1500, -1100], f: 44},
  {t: 5400, p: [9000, 2500, -1600], g: [24000, 2900, -3500], f: 52, r: .05},
  {t: 6400, p: [19000, 4700, -3000], g: [42000, 4200, -6500], f: 58, r: .09}
]);
// Shot 5-6: south along the Temple of Heaven axis to the hall, hold, then rise off the finial.
export const BJ_MS = 6600;
export const bjPath = track([
  {t: 0, p: [-500, 2600, 4200], g: [0, 40, -300], f: 36},
  {t: 1500, p: [-190, 420, 1500], g: [2, 55, -200], f: 38},
  {t: 3200, p: [-70, 105, 150], g: [2, 70, -6], f: 45},
  {t: 3800, p: [-55, 96, 118], g: [2, 72, -6], f: 45},
  {t: 4400, p: [-8, 150, 150], g: [2, 90, -6], f: 45},
  {t: 5400, p: [60, 900, 1500], g: [2, 90, -300], f: 46},
  {t: 6600, p: [200, 16000, 9000], g: [0, 0, -1500], f: 46}
]);
// Keep the camera above terrain: lift y to ground + margin.
export function clampAbove(pt, ground, margin) {
  const gy = ground(pt.p[0], pt.p[2]);
  if (pt.p[1] < gy + margin) pt.p[1] = gy + margin;
  return pt;
}
export {lerp};
