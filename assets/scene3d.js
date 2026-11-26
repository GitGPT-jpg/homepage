// Real-time city scenes for the opening: Santiago (Mapocho, Gran Torre, Andes) and Beijing (Temple of Heaven).
// Terrain, imagery and footprints are baked offline into assets/scene/ (see README for sources).
import * as THREE from './three.module.min.js';

const BASE = new URL('./scene/', import.meta.url).href;
const KLAT = 110574;
const GRIDS = {
  sclWide: {ext: [-50000, 75000, -55000, 55000], n: [768, 672], f: 'scl_wide'},
  sclMid: {ext: [-9000, 9000, -9000, 9000], n: [320, 320], f: 'scl_mid'},
  bjWide: {ext: [-45000, 45000, -45000, 45000], n: [640, 640], f: 'bj_wide'},
  bjMid: {ext: [-4600, 4600, -4600, 4600], n: [256, 256], f: 'bj_mid'}
};

const fetchBin = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.arrayBuffer(); });
const fetchJson = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
function loadTex(u, renderer) {
  return new Promise((ok, no) => {
    new THREE.TextureLoader().load(u, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      ok(t);
    }, undefined, () => no(new Error(u)));
  });
}

function makeField(g, buf) {
  const [nx, ny] = g.n, raw = new Uint16Array(buf), [w, e, s, n] = g.ext;
  const h = new Float32Array(nx * ny);
  for (let i = 0; i < h.length; i++) h[i] = raw[i] * 0.12 - 100;
  return {
    g, h, nx, ny,
    at(x, y) {
      const fx = (x - w) / (e - w) * (nx - 1), fy = (n - y) / (n - s) * (ny - 1);
      if (fx < 0 || fy < 0 || fx > nx - 1 || fy > ny - 1) return null;
      const ix = Math.min(nx - 2, fx | 0), iy = Math.min(ny - 2, fy | 0), ax = fx - ix, ay = fy - iy;
      const k = iy * nx + ix;
      return (h[k] * (1 - ax) + h[k + 1] * ax) * (1 - ay) + (h[k + nx] * (1 - ax) + h[k + nx + 1] * ax) * ay;
    }
  };
}

// skip: optional [w,e,s,n] rectangle whose cells are left out (covered by a finer layer)
function terrainMesh(field, tex, mat, skip) {
  const {g, h, nx, ny} = field, [w, e, s, n] = g.ext;
  const pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, fx = i / (nx - 1), fy = j / (ny - 1);
    pos[k * 3] = w + (e - w) * fx; pos[k * 3 + 1] = h[k]; pos[k * 3 + 2] = -(n - (n - s) * fy);
    uv[k * 2] = fx; uv[k * 2 + 1] = 1 - fy;
  }
  const idx = [];
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    if (skip) {
      const cx = w + (e - w) * (i + .5) / (nx - 1), cy = n - (n - s) * (j + .5) / (ny - 1);
      if (cx > skip[0] && cx < skip[1] && cy > skip[2] && cy < skip[3]) continue;
    }
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  mat.map = tex;
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  return m;
}

async function loadLayer(key, renderer) {
  const g = GRIDS[key];
  const [buf, tex] = await Promise.all([fetchBin(BASE + g.f + '.bin'), loadTex(BASE + g.f + '.jpg', renderer)]);
  return {field: makeField(g, buf), tex};
}

const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// Flat-shaded extruded footprints merged into one geometry.
function Soup() { this.p = []; this.n = []; this.c = []; }
Soup.prototype.tri = function (a, b, c, nrm, col) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
  if (gx * nrm[0] + gy * nrm[1] + gz * nrm[2] < 0) { const t = b; b = c; c = t; }
  for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.n.push(nrm[0], nrm[1], nrm[2]); this.c.push(col[0], col[1], col[2]); }
};
Soup.prototype.geometry = function () {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
  return g;
};
Soup.prototype.prism = function (pts, y0, y1, wallCol, roofCol) {
  let ring = pts.slice();
  const f = ring[0], l = ring[ring.length - 1];
  if (f[0] === l[0] && f[1] === l[1]) ring.pop();
  if (ring.length < 3) return;
  let area = 0;
  for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const sgn = area >= 0 ? 1 : -1;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    const nrm = [sgn * dy / L, 0, sgn * dx / L];
    const a0 = [a[0], y0, -a[1]], b0 = [b[0], y0, -b[1]], a1 = [a[0], y1, -a[1]], b1 = [b[0], y1, -b[1]];
    this.tri(a0, b0, b1, nrm, wallCol); this.tri(a0, b1, a1, nrm, wallCol);
  }
  const tris = THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), []);
  for (const t of tris) this.tri([ring[t[0]][0], y1, -ring[t[0]][1]], [ring[t[1]][0], y1, -ring[t[1]][1]], [ring[t[2]][0], y1, -ring[t[2]][1]], [0, 1, 0], roofCol);
};

const centroid = (pts) => {
  let x = 0, y = 0;
  for (const p of pts) { x += p[0]; y += p[1]; }
  return [x / pts.length, y / pts.length];
};

function skyEnvironment(renderer) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#5f8fd0'); g.addColorStop(.5, '#bcd3ea'); g.addColorStop(.52, '#9c9486'); g.addColorStop(1, '#4a463e');
  x.fillStyle = g; x.fillRect(0, 0, 256, 128);
  const sun = x.createRadialGradient(150, 50, 0, 150, 50, 22);
  sun.addColorStop(0, 'rgba(255,238,200,1)'); sun.addColorStop(1, 'rgba(255,238,200,0)');
  x.fillStyle = sun; x.fillRect(0, 0, 256, 128);
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(t).texture;
  pm.dispose(); t.dispose();
  return env;
}

function terrainMaterial() {
  return new THREE.MeshLambertMaterial({color: 0xffffff});
}

function groundAt(L, x, y) {
  let v = L.mid.field.at(x, y);
  if (v === null) v = L.wide.field.at(x, y);
  return v === null ? 0 : v;
}

function buildSantiago(L, vec) {
  const grp = new THREE.Group();
  const tm = terrainMaterial();
  const mid = L.mid.field.g.ext;
  const wide = terrainMesh(L.wide.field, L.wide.tex, tm, [mid[0] + 150, mid[1] - 150, mid[2] + 150, mid[3] - 150]);
  const midM = terrainMesh(L.mid.field, L.mid.tex, terrainMaterial());
  grp.add(wide, midM);

  const R = rng(7), soup = new Soup();
  const tones = [[.74, .70, .64], [.80, .77, .72], [.66, .64, .62], [.84, .80, .74], [.70, .66, .60]];
  let tower = null;
  for (const b of vec.buildings) {
    const hh = b[0], name = b[1], ring = b[2] || b[1];
    const pts = Array.isArray(ring) ? ring : b[2];
    if (!Array.isArray(pts) || pts.length < 3) continue;
    if (hh >= 290 && typeof name === 'string' && /Gran Torre/i.test(name)) { tower = pts; continue; }
    const c = centroid(pts), g = groundAt(L, c[0], c[1]);
    const h = hh > 0 ? hh : 9 + R() * 14;
    const t = tones[(R() * tones.length) | 0], k = .9 + R() * .2;
    soup.prism(pts, g - 3, g + h, [t[0] * k, t[1] * k, t[2] * k], [t[0] * .8, t[1] * .8, t[2] * .8]);
  }
  const bm = new THREE.Mesh(soup.geometry(), new THREE.MeshStandardMaterial({vertexColors: true, roughness: .85, metalness: 0}));
  bm.frustumCulled = false;
  grp.add(bm);

  // river: ribbon of lit water following both polylines
  const rv = [];
  for (const line of vec.river) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      const wdt = 14, nx = -dy / l * wdt, ny = dx / l * wdt;
      const ya = groundAt(L, a[0], a[1]) + 1.2, yb = groundAt(L, b[0], b[1]) + 1.2;
      const A = [a[0] + nx, ya, -(a[1] + ny)], B = [a[0] - nx, ya, -(a[1] - ny)], C = [b[0] + nx, yb, -(b[1] + ny)], D = [b[0] - nx, yb, -(b[1] - ny)];
      rv.push(...A, ...B, ...C, ...B, ...D, ...C);
    }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3));
  rg.computeVertexNormals();
  const river = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({color: 0x6f8d93, roughness: .12, metalness: .55, side: THREE.DoubleSide}));
  river.frustumCulled = false;
  grp.add(river);

  // Gran Torre: tapering faceted glass prism, three stacked sections, thin crown
  const glass = new THREE.MeshStandardMaterial({color: 0x7da4c4, roughness: .06, metalness: .9, flatShading: true, envMapIntensity: 1.5});
  const tc = centroid(tower), tg = groundAt(L, tc[0], tc[1]);
  const sec = [[0, 70, 1], [70, 180, .93], [180, 270, .8], [270, 300, .58]];
  const ts = new Soup();
  for (const [y0, y1, sc] of sec) {
    const pts = tower.map((p) => [tc[0] + (p[0] - tc[0]) * sc, tc[1] + (p[1] - tc[1]) * sc]);
    ts.prism(pts, tg + y0 - 3, tg + y1, [1, 1, 1], [.7, .75, .8]);
  }
  const tg2 = ts.geometry();
  const tm2 = new THREE.Mesh(tg2, glass);
  tm2.frustumCulled = false;
  grp.add(tm2);
  const base = new THREE.Vector3(tc[0], tg, -tc[1]);
  return {grp, tower: tm2, towerBase: base, river, buildings: bm, wide, mid: midM, ground: (x, z) => groundAt(L, x, -z)};
}

function lathe(profile, mat, seg) {
  const m = new THREE.Mesh(new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), seg || 64), mat);
  m.castShadow = false;
  return m;
}

function buildHall(mats) {
  const g = new THREE.Group();
  // three-tier white marble platform (outer diameter ~91 m)
  [[45.5, 0, 2], [39.5, 2, 4], [33.5, 4, 6]].forEach(([r, y0, y1]) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r + .4, y1 - y0, 96), mats.marble);
    t.position.y = (y0 + y1) / 2; g.add(t);
    // balustrade ring: posts + rail
    const posts = Math.round(r * 2.4), pg = new THREE.BoxGeometry(.5, 1.1, .5);
    const im = new THREE.InstancedMesh(pg, mats.marble, posts), m4 = new THREE.Matrix4();
    for (let i = 0; i < posts; i++) {
      const a = i / posts * Math.PI * 2;
      m4.makeTranslation(Math.cos(a) * (r - .35), y1 + .55, Math.sin(a) * (r - .35)); im.setMatrixAt(i, m4);
    }
    g.add(im);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(r - .35, .22, 6, 128), mats.marble);
    rail.rotation.x = Math.PI / 2; rail.position.y = y1 + 1.05; g.add(rail);
  });
  const y0 = 6;
  // red columns ring + inner wall
  const cols = new THREE.InstancedMesh(new THREE.CylinderGeometry(.55, .6, 11, 12), mats.red, 28), m4 = new THREE.Matrix4();
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; m4.makeTranslation(Math.cos(a) * 14.2, y0 + 5.5, Math.sin(a) * 14.2); cols.setMatrixAt(i, m4); }
  g.add(cols);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 11, 48, 1, true), mats.red); wall.position.y = y0 + 5.5; g.add(wall);
  // three blue-tile eaves with upturned lip, trimmed in gold
  const eave = (r0, r1, yb, yt) => lathe([[r0, yb], [r0 + .3, yb + .5], [r0 * .93, yb + (yt - yb) * .25], [r1 * 1.25, yt - (yt - yb) * .1], [r1, yt]], mats.tile, 96);
  const tiers = [[18.2, 12.4, y0 + 11, y0 + 17], [15.4, 9.6, y0 + 18, y0 + 24], [12.6, 6.0, y0 + 24.8, y0 + 31]];
  tiers.forEach(([a, b, yb, yt]) => {
    const e = eave(a, b, yb, yt); e.material.side = THREE.DoubleSide; g.add(e);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(a + .1, .25, 6, 128), mats.gold);
    rim.rotation.x = Math.PI / 2; rim.position.y = yb + .45; g.add(rim);
    const rw = new THREE.Mesh(new THREE.CylinderGeometry(b * .9, b * .9, yb - (yb - 2.2), 48, 1, true), mats.red);
  });
  // red drum bands under upper eaves
  [[11.2, y0 + 17, y0 + 18.2], [8.6, y0 + 24, y0 + 24.9]].forEach(([r, a, b]) => {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, b - a + 2, 40), mats.red); d.position.y = (a + b) / 2; g.add(d);
  });
  // gold finial
  const fin = new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 16), mats.gold); fin.position.y = y0 + 32.6; g.add(fin);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.18, .5, 2.4, 12), mats.gold); mast.position.y = y0 + 34; g.add(mast);
  g.userData.finialY = y0 + 32.6;
  return g;
}

function cypressField(L, park, hallXY, R) {
  const n = 5200, geo = new THREE.ConeGeometry(2.4, 12, 7), mat = new THREE.MeshStandardMaterial({color: 0x24401f, roughness: .9, flatShading: true});
  const im = new THREE.InstancedMesh(geo, mat, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const inside = (x, y) => {
    let c = false;
    for (let i = 0, j = park.length - 1; i < park.length; j = i++) {
      const a = park[i], b = park[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  };
  let k = 0, tries = 0;
  while (k < n && tries++ < n * 40) {
    const x = (R() - .5) * 1400, y = (R() - .5) * 1500;
    if (!inside(x, y)) continue;
    const dx = x - hallXY[0], dy = y - hallXY[1];
    const onAxis = Math.abs(x) < 24 && y > -760 && y < 260;
    const nearHall = dx * dx + dy * dy < 62 * 62;
    if (onAxis || nearHall) continue;
    const sc = .8 + R() * .9;
    s.set(sc, sc * (.9 + R() * .5), sc); p.set(x, groundAt(L, x, y) + 6 * s.y, -y);
    im.setMatrixAt(k++, m4.compose(p, q, s));
  }
  im.count = k; im.frustumCulled = false;
  return im;
}

function buildBeijing(L, vec) {
  const grp = new THREE.Group();
  const mid = L.mid.field.g.ext;
  grp.add(terrainMesh(L.wide.field, L.wide.tex, terrainMaterial(), [mid[0] + 100, mid[1] - 100, mid[2] + 100, mid[3] - 100]));
  grp.add(terrainMesh(L.mid.field, L.mid.tex, terrainMaterial()));
  const R = rng(11), soup = new Soup();
  const hall = vec.named['祈年殿'] || [2, 6];
  for (const b of vec.b) {
    const [name, type, hh, pts] = b;
    if (name === '祈年殿' || !pts || pts.length < 3) continue;
    const c = centroid(pts), g = groundAt(L, c[0], c[1]);
    const roofy = type === 'roof' || type === 'gate' || name;
    const h = hh > 0 ? hh : (roofy ? 7 + R() * 4 : 14 + R() * 20);
    const wall = roofy ? [.62, .12, .1] : [.78, .76, .72], top = roofy ? [.1, .28, .46] : [.55, .53, .5];
    soup.prism(pts, g - 1, g + h, wall, top);
  }
  const mats = {
    marble: new THREE.MeshStandardMaterial({color: 0xeeeae0, roughness: .55}),
    red: new THREE.MeshStandardMaterial({color: 0xa3231b, roughness: .6}),
    tile: new THREE.MeshStandardMaterial({color: 0x1f5fb0, roughness: .3, metalness: .15, envMapIntensity: 1.4}),
    gold: new THREE.MeshStandardMaterial({color: 0xe3b24a, roughness: .25, metalness: .9})
  };
  const bm = new THREE.Mesh(soup.geometry(), new THREE.MeshStandardMaterial({vertexColors: true, roughness: .8}));
  bm.frustumCulled = false; grp.add(bm);
  const H = buildHall(mats);
  const gy = groundAt(L, hall[0], hall[1]);
  H.position.set(hall[0], gy, -hall[1]);
  grp.add(H);
  grp.add(cypressField(L, vec.park, hall, rng(23)));
  return {grp, hall: H, ground: (x, z) => groundAt(L, x, -z), hallPos: new THREE.Vector3(hall[0], gy, -hall[1]), finial: new THREE.Vector3(hall[0], gy + H.userData.finialY, -hall[1])};
}

function mkScene(env, fogCol, fogNear, fogFar, sunDir, sunCol) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(fogCol);
  const top = new THREE.Color(fogCol).lerp(new THREE.Color(0x2c5a96), .85);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {hz: {value: new THREE.Color(fogCol)}, zn: {value: top}},
    vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 hz,zn;varying vec3 v;void main(){float k=pow(clamp(v.y*2.2,0.,1.),.6);gl_FragColor=vec4(mix(hz,zn,k),1.);}'
  }));
  dome.frustumCulled = false; dome.renderOrder = -1; dome.onBeforeRender = (r, sc, c) => dome.position.copy(c.position);
  s.add(dome);
  s.fog = new THREE.Fog(fogCol, fogNear, fogFar);
  s.environment = env; s.environmentIntensity = .55;
  const sun = new THREE.DirectionalLight(sunCol, 3.2); sun.position.copy(sunDir).multiplyScalar(1e4); s.add(sun);
  s.add(new THREE.HemisphereLight(0xaac4e6, 0x6a5e50, .55));
  return s;
}

export async function createScenes(canvas, onProgress) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: false, powerPreference: 'high-performance'});
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const env = skyEnvironment(renderer);
  const sclSun = new THREE.Vector3(.55, .55, -.62).normalize();
  const bjSun = new THREE.Vector3(-.45, .38, .8).normalize();
  const scl = mkScene(env, 0xb9c9db, 9000, 170000, sclSun, 0xfff0d8);
  const bj = mkScene(env, 0xc7cfd6, 6000, 70000, bjSun, 0xffe6bf);
  const cam = new THREE.PerspectiveCamera(40, 1, 2, 400000);
  const jobs = ['sclWide', 'sclMid', 'bjWide', 'bjMid'].map((k) => loadLayer(k, renderer));
  jobs.forEach((j) => j.then(() => onProgress && onProgress()));
  const [sw, sm, bw, bmid, sv, bv] = await Promise.all([...jobs, fetchJson(BASE + 'scl_vec.json'), fetchJson(BASE + 'bj_vec.json')]);
  const S = buildSantiago({wide: sw, mid: sm}, sv), B = buildBeijing({wide: bw, mid: bmid}, bv);
  scl.add(S.grp); bj.add(B.grp);
  const api = {
    renderer, cam, S, B, scenes: {scl, bj}, W: 1, H: 1,
    resize(w, h, dpr) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); api.W = w; api.H = h; },
    render(which, pos, target, fov, roll, exposure) {
      renderer.toneMappingExposure = exposure || (which === 'bj' ? .62 : .85);
      cam.position.set(pos[0], pos[1], pos[2]);
      cam.up.set(Math.sin(roll || 0), Math.cos(roll || 0), 0);
      cam.lookAt(target[0], target[1], target[2]);
      if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
      renderer.render(which === 'bj' ? bj : scl, cam);
    },
    dispose() {
      for (const sc of [scl, bj]) sc.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        ms.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
      });
      env.dispose(); renderer.dispose(); renderer.forceContextLoss();
    }
  };
  return api;
}
export {smooth, clamp01};
