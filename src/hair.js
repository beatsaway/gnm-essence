/* ============================================================================
   hair.js — curated, GNM-fitted procedural hairstyles
   ----------------------------------------------------------------------------
   These are original sculpted hair meshes generated in the GNM rest-head
   coordinate space. They are not MakeHuman hair assets (whose meshes are bound
   to a different base head). Each hair vertex is attached to nearby scalp
   vertices, so it follows identity changes and head/neck pose with the head.

   The style vocabulary and "one primary style, replace or remove" semantics
   were inspired by MakeHuman2's hair system. Geometry and code are local.
   ========================================================================== */

import { clamp, clamp01, lerp } from "./config.js";

export const HAIR_COLORS = [
  { id: "espresso", name: "Espresso", color: "#2b1b15" },
  { id: "soft-black", name: "Soft black", color: "#171514" },
  { id: "chestnut", name: "Chestnut", color: "#5a3828" },
  { id: "auburn", name: "Auburn", color: "#783f2b" },
  { id: "honey", name: "Honey brown", color: "#a3713f" },
  { id: "platinum", name: "Platinum", color: "#d5c4a2" },
  { id: "silver", name: "Silver", color: "#9da4ad" },
  { id: "plum", name: "Plum", color: "#63435f" },
];

/* MakeHuman2 organises hair with Style / Era / Occasion / Gender filters. For
   this first GNM pass we keep only non-sensitive visual style labels. */
export const HAIR_STYLES = [
  { id: "none", name: "No hair", sub: "bare head", filter: "None" },
  { id: "short", name: "Tidy crop", sub: "short & swept", filter: "Short" },
  { id: "bob", name: "Bob", sub: "blunt fringe", filter: "Bob" },
  { id: "long", name: "Long wave", sub: "soft waves", filter: "Long" },
  { id: "curly", name: "Curly", sub: "full curls", filter: "Curly" },
  { id: "bun", name: "Top knot", sub: "sleek updo", filter: "Updo" },
];

export const DEFAULT_HAIR = Object.freeze({ styleId: "none", color: "#2b1b15" });
const STYLE_MAP = Object.fromEntries(HAIR_STYLES.map((s) => [s.id, s]));
const COLOR_HEX = /^#[0-9a-f]{6}$/i;

export function normalizeHair(input) {
  const src = input && typeof input === "object" ? input : {};
  const styleId = STYLE_MAP[src.styleId] ? src.styleId : DEFAULT_HAIR.styleId;
  const color = COLOR_HEX.test(String(src.color)) ? String(src.color).toLowerCase() : DEFAULT_HAIR.color;
  return { styleId, color };
}

export function hairColorById(id) {
  return HAIR_COLORS.find((c) => c.id === id) || null;
}

/* --- small deterministic helpers ----------------------------------------- */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/* --- geometry accumulator ------------------------------------------------- */
function newPart() {
  return { positions: [], uvs: [], indices: [] };
}

function appendGeometry(part, geo) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (!pos) return;
  const base = part.positions.length / 3;
  for (let i = 0; i < pos.count; i++) {
    part.positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    if (uv) part.uvs.push(uv.getX(i), uv.getY(i));
    else part.uvs.push(0.5, 0.5);
  }
  if (geo.index) {
    for (let i = 0; i < geo.index.count; i++) part.indices.push(geo.index.getX(i) + base);
  } else {
    for (let i = 0; i < pos.count; i++) part.indices.push(base + i);
  }
  geo.dispose();
}

/* --- shared hair strand texture ------------------------------------------ */
let sharedTexture = null;
let sharedTextureTHREE = null;
let sharedMaterial = null;
let sharedMaterialTHREE = null;
let sharedMaterialColor = "";

function makeHairTexture(THREE) {
  if (sharedTexture && sharedTextureTHREE === THREE) return sharedTexture;
  const size = 256;
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#bdbdbd";
  ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(0x51a7);
  for (let i = 0; i < 620; i++) {
    const x = rnd() * size;
    const shade = Math.round(70 + rnd() * 145);
    const alpha = 0.035 + rnd() * 0.14;
    ctx.strokeStyle = `rgba(${shade},${shade},${shade},${alpha})`;
    ctx.lineWidth = 0.45 + rnd() * 1.8;
    const bend = (rnd() * 2 - 1) * 6;
    for (const wrap of [-size, 0, size]) {
      ctx.beginPath();
      ctx.moveTo(x + wrap, -8);
      ctx.bezierCurveTo(
        x + bend + wrap, size * 0.28,
        x - bend + wrap, size * 0.7,
        x + wrap + (rnd() * 2 - 1) * 4, size + 8
      );
      ctx.stroke();
    }
  }
  // Sparse brighter streaks give the sculpted masses a hair-like sheen.
  for (let i = 0; i < 120; i++) {
    const x = rnd() * size;
    ctx.strokeStyle = `rgba(255,255,255,${0.025 + rnd() * 0.07})`;
    ctx.lineWidth = 0.5 + rnd() * 1.3;
    ctx.beginPath();
    ctx.moveTo(x, -6);
    ctx.quadraticCurveTo(x + (rnd() * 2 - 1) * 8, size * 0.5, x + (rnd() * 2 - 1) * 4, size + 6);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.6, 2.2);
  tex.anisotropy = 4;
  if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
  sharedTexture = tex;
  sharedTextureTHREE = THREE;
  return tex;
}

function getHairMaterial(THREE, color) {
  if (!sharedMaterial || sharedMaterialTHREE !== THREE) {
    sharedMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color).convertSRGBToLinear(),
      map: makeHairTexture(THREE),
      roughness: 0.78,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    sharedMaterialTHREE = THREE;
    sharedMaterialColor = color;
  } else if (sharedMaterialColor !== color) {
    sharedMaterial.color.set(color).convertSRGBToLinear();
    sharedMaterialColor = color;
  }
  return sharedMaterial;
}

/* --- GNM rest-head helpers ------------------------------------------------ */
function hairlineY(x, z, style) {
  const az = Math.atan2(x, z - 0.025);
  const front = smooth(-0.82, 0.10, Math.cos(az));
  // A gently rounded hairline: slightly lower at the centre, a little higher
  // toward the temples instead of a ruler-straight band across the forehead.
  const temple = 0.010 * (Math.abs(x) / 0.07) ** 1.8 - 0.003;
  let y = lerp(style.backY, style.frontY, front) + front * temple;
  if (style.sideDrop) {
    // Full curls cover the sides/temples and drop toward the ears, while the
    // forehead keeps its higher, rounded hairline.
    const side = smooth(0.042, 0.082, Math.abs(x));
    const beforeForehead = 1 - smooth(0.048, 0.10, z);
    y -= style.sideDrop * side * beforeForehead;
  }
  return y;
}

function scanSurface(THREE, restPos, restNorm, R, x, z, lift = 0.005, minY = 0.28) {
  let best = -1, bestD = Infinity;
  for (let i = 0; i < R; i++) {
    const y = restPos[i * 3 + 1];
    if (y < minY) continue;
    const dx = restPos[i * 3] - x, dz = restPos[i * 3 + 2] - z;
    const d = dx * dx * 2.5 + dz * dz;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (best < 0) return [x, 0.35, z];
  return [
    restPos[best * 3] + restNorm[best * 3] * lift,
    restPos[best * 3 + 1] + restNorm[best * 3 + 1] * lift,
    restPos[best * 3 + 2] + restNorm[best * 3 + 2] * lift,
  ];
}

/* --- smooth parametric cap fitted by ray casts against the GNM rest skin -- */
const HEAD_C = [0, 0.325, 0.025];

/* Ray casting the raw 25k-triangle skull ~2000 times per hairstyle was a
   multi-second hitch. A tiny median-split AABB tree brings each style rebuild
   down to a few milliseconds. The tree only depends on the GNM rest mesh, so
   it is cached per restPos reference. */
const bvhCache = new WeakMap();

function buildSkinBVH(restPos, tris) {
  const triCount = tris.length / 3;
  const cx = new Float32Array(triCount), cy = new Float32Array(triCount), cz = new Float32Array(triCount);
  for (let t = 0; t < triCount; t++) {
    const a = tris[t * 3] * 3, b = tris[t * 3 + 1] * 3, c = tris[t * 3 + 2] * 3;
    cx[t] = (restPos[a] + restPos[b] + restPos[c]) / 3;
    cy[t] = (restPos[a + 1] + restPos[b + 1] + restPos[c + 1]) / 3;
    cz[t] = (restPos[a + 2] + restPos[b + 2] + restPos[c + 2]) / 3;
  }
  const nodes = [], leafTris = [];
  function build(list) {
    let minx = Infinity, miny = Infinity, minz = Infinity, maxx = -Infinity, maxy = -Infinity, maxz = -Infinity;
    for (const t of list) {
      for (let k = 0; k < 3; k++) {
        const v = tris[t * 3 + k] * 3;
        const x = restPos[v], y = restPos[v + 1], z = restPos[v + 2];
        if (x < minx) minx = x; if (x > maxx) maxx = x;
        if (y < miny) miny = y; if (y > maxy) maxy = y;
        if (z < minz) minz = z; if (z > maxz) maxz = z;
      }
    }
    const id = nodes.length;
    nodes.push(null);
    if (list.length <= 8) {
      const start = leafTris.length;
      for (const t of list) leafTris.push(t);
      nodes[id] = { minx, miny, minz, maxx, maxy, maxz, left: -1, right: -1, start, count: list.length };
      return id;
    }
    const ex = maxx - minx, ey = maxy - miny, ez = maxz - minz;
    const axis = ez > ey && ez > ex ? cz : (ey > ex ? cy : cx);
    list.sort((a, b) => axis[a] - axis[b]);
    const mid = list.length >> 1;
    const left = build(list.slice(0, mid));
    const right = build(list.slice(mid));
    nodes[id] = { minx, miny, minz, maxx, maxy, maxz, left, right, start: -1, count: 0 };
    return id;
  }
  build(Array.from({ length: triCount }, (_, i) => i));
  return { nodes, leafTris, restPos, tris };
}

function rayRadius(restPos, tris, dx, dy, dz) {
  let bvh = bvhCache.get(restPos);
  if (!bvh) {
    bvh = buildSkinBVH(restPos, tris);
    bvhCache.set(restPos, bvh);
  }
  const ox = HEAD_C[0], oy = HEAD_C[1], oz = HEAD_C[2];
  let best = Infinity;
  const nodes = bvh.nodes, leafTris = bvh.leafTris;
  const stack = [0];
  const invx = 1 / (dx || 1e-20), invy = 1 / (dy || 1e-20), invz = 1 / (dz || 1e-20);
  function hitBox(n) {
    let t1 = (n.minx - ox) * invx, t2 = (n.maxx - ox) * invx;
    let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
    t1 = (n.miny - oy) * invy; t2 = (n.maxy - oy) * invy;
    tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
    t1 = (n.minz - oz) * invz; t2 = (n.maxz - oz) * invz;
    tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
    return tmax >= Math.max(tmin, 0) && tmin < best;
  }
  while (stack.length) {
    const n = nodes[stack.pop()];
    if (!hitBox(n)) continue;
    if (n.left < 0) {
      for (let i = n.start; i < n.start + n.count; i++) {
        const t = leafTris[i];
        const a = tris[t * 3] * 3, b = tris[t * 3 + 1] * 3, c = tris[t * 3 + 2] * 3;
        const ax = restPos[a], ay = restPos[a + 1], az = restPos[a + 2];
        const e1x = restPos[b] - ax, e1y = restPos[b + 1] - ay, e1z = restPos[b + 2] - az;
        const e2x = restPos[c] - ax, e2y = restPos[c + 1] - ay, e2z = restPos[c + 2] - az;
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-11) continue;
        const inv = 1 / det;
        const tx = ox - ax, ty = oy - ay, tz = oz - az;
        const u = (tx * px + ty * py + tz * pz) * inv;
        if (u < -1e-5 || u > 1 + 1e-5) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < -1e-5 || u + v > 1 + 1e-5) continue;
        const dist = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (dist > 0.002 && dist < best) best = dist;
      }
    } else {
      stack.push(n.left, n.right);
    }
  }
  return Number.isFinite(best) ? best : 0.1;
}

function thetaForY(phi, targetY, restPos, tris) {
  let lo = 0.04, hi = 2.68;
  const sinP = Math.sin(phi), cosP = Math.cos(phi);
  for (let k = 0; k < 13; k++) {
    const mid = (lo + hi) * 0.5;
    const st = Math.sin(mid);
    const r = rayRadius(restPos, tris, st * sinP, Math.cos(mid), st * cosP);
    const y = HEAD_C[1] + Math.cos(mid) * r;
    if (y > targetY) lo = mid; else hi = mid;
  }
  return (lo + hi) * 0.5;
}

function thetaForHairline(phi, style, restPos, tris) {
  let lo = 0.04, hi = 2.68;
  const sinP = Math.sin(phi), cosP = Math.cos(phi);
  for (let k = 0; k < 13; k++) {
    const mid = (lo + hi) * 0.5;
    const st = Math.sin(mid);
    const dx = st * sinP, dy = Math.cos(mid), dz = st * cosP;
    const r = rayRadius(restPos, tris, dx, dy, dz);
    const px = HEAD_C[0] + dx * r, py = HEAD_C[1] + dy * r, pz = HEAD_C[2] + dz * r;
    if (py > hairlineY(px, pz, style)) lo = mid; else hi = mid;
  }
  return (lo + hi) * 0.5;
}

/**
 * Parametric scalp cap. Its boundary follows the analytic hairline smoothly
 * (unlike selecting original GNM triangles, which leaves a saw-toothed edge).
 * Returns the rim points so the bob/long curtains can start exactly there.
 */
function addSmoothCap(part, { restPos, restNorm, skinTriangles, style }) {
  const N = 56, ROWS = 12;
  const local = { positions: [], uvs: [], indices: [] };
  const topDir = [0, 1, 0];
  const rTop = rayRadius(restPos, skinTriangles, 0, 1, 0);
  local.positions.push(0, HEAD_C[1] + rTop + style.capOffset + style.topBoost, HEAD_C[2]);
  local.uvs.push(0.5, 0.96);
  const rings = [];
  let index = 1;
  for (let row = 1; row <= ROWS; row++) {
    rings[row] = index;
    const f = row / ROWS;
    for (let j = 0; j < N; j++) {
      const phi = (j / N) * Math.PI * 2;
      const thB = thetaForHairline(phi, style, restPos, skinTriangles);
      const theta = thB * f;
      const st = Math.sin(theta), ct = Math.cos(theta);
      const dx = st * Math.sin(phi), dy = ct, dz = st * Math.cos(phi);
      const r = rayRadius(restPos, skinTriangles, dx, dy, dz);
      const px = HEAD_C[0] + dx * r, py = HEAD_C[1] + dy * r, pz = HEAD_C[2] + dz * r;
      const crown = smooth(0.326, 0.399, py);
      const edge = 0.80 + 0.20 * smooth(0, 0.22, f);
      let off = style.capOffset * edge + style.topBoost * crown;
      if (style.id === "curly") {
        off += 0.0024 * Math.sin(px * 118 + py * 84) * Math.sin(pz * 131 - py * 67) + 0.001 * Math.sin(phi * 19 + row);
      } else if (style.id === "short") {
        off += 0.0036 * Math.max(0, Math.sin(phi * 0.95 - 0.35)) * smooth(0.336, 0.398, py);
        off += 0.0007 * Math.sin(phi * 17 + row * 0.7);
      }
      const rr = r + off;
      local.positions.push(HEAD_C[0] + dx * rr, HEAD_C[1] + dy * rr, HEAD_C[2] + dz * rr);
      local.uvs.push(j / N, 0.96 - f * 0.86);
      index++;
    }
  }
  for (let j = 0; j < N; j++) {
    const j2 = (j + 1) % N;
    local.indices.push(0, rings[1] + j, rings[1] + j2);
  }
  for (let row = 1; row < ROWS; row++) {
    for (let j = 0; j < N; j++) {
      const j2 = (j + 1) % N;
      const a = rings[row] + j, b = rings[row + 1] + j;
      const c = rings[row] + j2, d = rings[row + 1] + j2;
      local.indices.push(a, b, c, b, d, c);
    }
  }
  const rim = [];
  for (let j = 0; j < N; j++) {
    const src = (rings[ROWS] + j) * 3;
    rim.push({
      phi: (j / N) * Math.PI * 2,
      point: [local.positions[src], local.positions[src + 1], local.positions[src + 2]],
    });
  }
  const base = part.positions.length / 3;
  for (let i = 0; i < local.positions.length; i++) part.positions.push(local.positions[i]);
  for (let i = 0; i < local.uvs.length; i++) part.uvs.push(local.uvs[i]);
  for (let i = 0; i < local.indices.length; i++) part.indices.push(local.indices[i] + base);
  return { rim, cols: N };
}

/* Slightly different outer profiles per curtain style. Each key is
   [y, horizontal x radius, front/back z radius]. */
const CURTAIN_PROFILES = {
  bob: {
    keys: [
      [0.405, 0.096, 0.095], [0.365, 0.107, 0.100], [0.325, 0.113, 0.100],
      [0.285, 0.114, 0.094], [0.242, 0.105, 0.082], [0.232, 0.101, 0.077],
    ],
    bottom: (phi) => 0.239 + 0.004 * Math.cos(phi * 2.0),
    startDeg: 64, rows: 13,
  },
  long: {
    keys: [
      [0.405, 0.096, 0.095], [0.365, 0.107, 0.100], [0.325, 0.114, 0.101],
      [0.285, 0.120, 0.100], [0.245, 0.126, 0.099], [0.205, 0.130, 0.096],
      [0.165, 0.128, 0.091], [0.125, 0.118, 0.082],
    ],
    bottom: (phi) => 0.138 + 0.015 * Math.sin(phi * 3.0 + 0.4) + 0.008 * Math.sin(phi * 5.2 + 1.3),
    startDeg: 62, rows: 25,
  },
};

function sampleProfile(keys, y) {
  if (y >= keys[0][0]) return [keys[0][1], keys[0][2]];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (y <= a[0] && y >= b[0]) {
      const t = (y - a[0]) / (b[0] - a[0]);
      return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    }
  }
  const last = keys[keys.length - 1];
  return [last[1], last[2]];
}

function addCurtain(part, { rim, cols: N }, styleId) {
  const profile = CURTAIN_PROFILES[styleId];
  if (!profile) return;
  const jStart = Math.round((profile.startDeg / 360) * N);
  const jEnd = N - jStart;
  const cols = jEnd - jStart + 1, rows = profile.rows;
  const cols3 = [];
  const base = part.positions.length / 3;
  for (let c = 0; c < cols; c++) {
    const j = jStart + c;
    const phi = (j / N) * Math.PI * 2;
    const top = rim[j].point;
    const topR = Math.hypot(top[0] - HEAD_C[0], top[2] - HEAD_C[2]);
    const topY = top[1];
    const bottomY = profile.bottom(phi);
    cols3.push([]);
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1);
      let x, y, z;
      if (r === 0) {
        x = top[0]; y = top[1]; z = top[2];
      } else {
        y = lerp(topY, bottomY, t);
        let [rx, rz] = sampleProfile(profile.keys, y);
        const profileR = 1 / Math.sqrt((Math.sin(phi) / rx) ** 2 + (Math.cos(phi) / rz) ** 2);
        let rad = lerp(topR, profileR, smooth(0, 0.24, t));
        if (styleId === "long") {
          const wv = smooth(0.08, 0.68, t) * 0.016 *
            (0.62 * Math.sin(phi * 3.0 + t * 7.0 + 0.6) + 0.38 * Math.sin(phi * 5.0 - t * 5.5));
          rad += wv;
          y += smooth(0.15, 0.9, t) * 0.005 * Math.sin(phi * 4.0 + t * 5.0);
        }
        x = HEAD_C[0] + rad * Math.sin(phi);
        z = HEAD_C[2] + rad * Math.cos(phi);
      }
      part.positions.push(x, y, z);
      part.uvs.push((j / N) * 1.0, t * 1.22 + 0.05);
      cols3[c].push(base + (c * rows + r));
    }
  }
  for (let c = 0; c < cols - 1; c++) {
    for (let r = 0; r < rows - 1; r++) {
      const a = cols3[c][r], b = cols3[c][r + 1], cc = cols3[c + 1][r], d = cols3[c + 1][r + 1];
      // c goes around toward the left, r goes down: this winding faces outward.
      part.indices.push(a, b, cc, b, d, cc);
    }
  }
}

/**
 * Polar fringe shell: rows run from near the crown to a shaped lower edge,
 * columns span the forehead. Used for the bob's blunt fringe, the long
 * centre-part and the short crop's brushed front.
 */
function addFringe(part, { restPos, skinTriangles, style }, kind) {
  const spec = [];
  if (kind === "bob") {
    const phiB = 1.27, gap = 0, cols = 31;
    spec.push({ from: -phiB, to: phiB, gap, cols, tip: (u) => 0.338 - 0.010 * (Math.abs(u * 2 - 1) ** 1.7), bulge: 0.006, start: 0.27 });
  } else if (kind === "long") {
    const phiB = 1.29, gap = 0.20, cols = 18;
    for (const side of [-1, 1]) {
      spec.push({
        from: side > 0 ? gap : -phiB, to: side > 0 ? phiB : -gap, gap, cols,
        tip: (u) => (side > 0 ? 0.368 - 0.040 * smooth(0, 1, u) + 0.010 * Math.sin(Math.PI * u)
          : 0.368 - 0.040 * smooth(0, 1, 1 - u) + 0.010 * Math.sin(Math.PI * (1 - u))),
        bulge: 0.007, start: 0.25,
      });
    }
  } else if (kind === "short") {
    // Side-parted tidy crop: a short left section and a longer swept right
    // section leave a small visible part rather than a straight bowl rim.
    spec.push({
      from: -1.03, to: -0.28, gap: 0, cols: 11,
      tip: (u) => 0.373 - 0.004 * Math.sin(Math.PI * u), bulge: 0.006, start: 0.27,
    });
    spec.push({
      from: -0.22, to: 1.10, gap: 0, cols: 19,
      tip: (u) => 0.374 - 0.014 * smooth(0.12, 0.94, u) + 0.003 * Math.sin(Math.PI * u), bulge: 0.008, start: 0.27,
    });
  }
  for (const sheet of spec) {
    const rows = kind === "long" ? 13 : 11;
    const base = part.positions.length / 3;
    for (let c = 0; c < sheet.cols; c++) {
      const u = c / (sheet.cols - 1);
      const phi = lerp(sheet.from, sheet.to, u);
      const yTip = sheet.tip(u);
      const thTip = thetaForY(phi, yTip, restPos, skinTriangles);
      for (let r = 0; r < rows; r++) {
        const t = r / (rows - 1);
        const theta = lerp(sheet.start, thTip, t);
        const st = Math.sin(theta), ct = Math.cos(theta);
        const dx = st * Math.sin(phi), dy = ct, dz = st * Math.cos(phi);
        const rad = rayRadius(restPos, skinTriangles, dx, dy, dz);
        const px = HEAD_C[0] + dx * rad, py = HEAD_C[1] + dy * rad, pz = HEAD_C[2] + dz * rad;
        const crown = smooth(0.326, 0.399, py);
        const extra = 0.0032 + sheet.bulge * Math.sin(Math.PI * t);
        const off = style.capOffset * (0.82 + 0.18 * smooth(0, 0.25, t)) + style.topBoost * crown * 0.72 + extra;
        part.positions.push(HEAD_C[0] + dx * (rad + off), HEAD_C[1] + dy * (rad + off), HEAD_C[2] + dz * (rad + off));
        part.uvs.push(u, 0.04 + t * 0.9);
      }
    }
    for (let c = 0; c < sheet.cols - 1; c++) {
      for (let r = 0; r < rows - 1; r++) {
        const a = base + c * rows + r, b = a + 1, cc = a + rows, d = cc + 1;
        part.indices.push(a, b, cc, b, d, cc);
      }
    }
  }
}

function capPoint(style, restPos, skinTriangles, phi, theta, extra = 0) {
  const st = Math.sin(theta), ct = Math.cos(theta);
  const dx = st * Math.sin(phi), dy = ct, dz = st * Math.cos(phi);
  const r = rayRadius(restPos, skinTriangles, dx, dy, dz);
  const px = HEAD_C[0] + dx * r, py = HEAD_C[1] + dy * r, pz = HEAD_C[2] + dz * r;
  const off = style.capOffset + style.topBoost * smooth(0.326, 0.399, py) + extra;
  return [HEAD_C[0] + dx * (r + off), HEAD_C[1] + dy * (r + off), HEAD_C[2] + dz * (r + off)];
}

function buildShortRidges(part, THREE, { restPos, skinTriangles, style }) {
  // Sweep four raised sections from the side part toward the right temple,
  // giving the tidy crop a combed direction without lifting a horn off the cap.
  for (let i = 0; i < 4; i++) {
    const phiStart = -0.34 + i * 0.025;
    const phiEnd = -0.26 + i * 0.255;
    const thStart = 0.19 + i * 0.06;
    const thEnd = thetaForHairline(phiEnd, style, restPos, skinTriangles) - 0.035 - i * 0.02;
    const pts = [];
    for (let k = 0; k < 7; k++) {
      const t = k / 6;
      const phi = lerp(phiStart, phiEnd, smooth(0.05, 0.95, t));
      const theta = lerp(thStart, thEnd, t);
      pts.push(capPoint(style, restPos, skinTriangles, phi, theta, 0.0028 + 0.0022 * Math.sin(Math.PI * t)));
    }
    addLock(part, THREE, pts, {
      width: 0.031 - i * 0.0015, depth: 0.010,
      taper: { root: 0.46, peak: 0.3, tip: 0.32 }, segments: 15,
    });
  }
}

/* --- flat, tapered lock built around a Catmull-Rom centre curve ----------- */
function lockTaper(t, opts = {}) {
  const root = opts.root ?? 0.70, peak = opts.peak ?? 0.34, tip = opts.tip ?? 0.38;
  if (t < peak) return lerp(root, 1, smooth(0, 1, t / peak));
  return lerp(1, tip, smooth(0, 1, (t - peak) / (1 - peak)));
}

function addLock(part, THREE, points, opts = {}) {
  const width = opts.width ?? 0.032, depth = opts.depth ?? 0.015;
  const segments = opts.segments ?? 16, radial = opts.radial ?? 8;
  const center = opts.center || [0, 0.325, 0.02];
  const taperOpts = opts.taper || {};
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, "centripetal", 0.5);
  const base = part.positions.length / 3;
  const P = new THREE.Vector3(), T = new THREE.Vector3(), O = new THREE.Vector3();
  const N = new THREE.Vector3(), S = new THREE.Vector3(), tmp = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPoint(t, P);
    curve.getTangent(t, T).normalize();
    O.set(P.x - center[0], P.y - center[1], P.z - center[2]);
    N.copy(O).addScaledVector(T, -O.dot(T));
    if (N.lengthSq() < 1e-8) {
      N.set(0, 1, 0).addScaledVector(T, -T.y);
      if (N.lengthSq() < 1e-8) N.set(1, 0, 0);
    }
    N.normalize();
    S.crossVectors(T, N).normalize();
    const k = lockTaper(t, taperOpts);
    const w = width * k * 0.5, d = depth * k * 0.5;
    for (let r = 0; r < radial; r++) {
      const ang = (r / radial) * Math.PI * 2;
      const cx = Math.cos(ang) * w, sy = Math.sin(ang) * d;
      part.positions.push(P.x + S.x * cx + N.x * sy, P.y + S.y * cx + N.y * sy, P.z + S.z * cx + N.z * sy);
      part.uvs.push(r / radial, t * (opts.vRepeat ?? 1.1));
    }
    if (i < segments) {
      for (let r = 0; r < radial; r++) {
        const r2 = (r + 1) % radial;
        const a = base + i * radial + r, b = base + i * radial + r2;
        const c = base + (i + 1) * radial + r, d2 = base + (i + 1) * radial + r2;
        part.indices.push(a, c, b, b, c, d2);
      }
    }
  }
  // Close both ends so a turned head never sees an open tube.
  const startCenter = part.positions.length / 3;
  const p0 = curve.getPoint(0, P);
  part.positions.push(p0.x, p0.y, p0.z); part.uvs.push(0.5, 0);
  const endCenter = part.positions.length / 3;
  const p1 = curve.getPoint(1, P);
  part.positions.push(p1.x, p1.y, p1.z); part.uvs.push(0.5, 1.1);
  for (let r = 0; r < radial; r++) {
    const r2 = (r + 1) % radial;
    part.indices.push(startCenter, base + r2, base + r);
    part.indices.push(endCenter, base + segments * radial + r, base + segments * radial + r2);
  }
}

/* --- individual style builders -------------------------------------------- */
const STYLE_DEFS = {
  none: null,
  short: { id: "short", frontY: 0.352, backY: 0.235, capOffset: 0.007, topBoost: 0.006 },
  bob: { id: "bob", frontY: 0.349, backY: 0.242, capOffset: 0.011, topBoost: 0.006 },
  long: { id: "long", frontY: 0.351, backY: 0.235, capOffset: 0.010, topBoost: 0.006 },
  curly: { id: "curly", frontY: 0.351, backY: 0.244, capOffset: 0.016, topBoost: 0.005, sideDrop: 0.052 },
  bun: { id: "bun", frontY: 0.353, backY: 0.237, capOffset: 0.007, topBoost: 0.003 },
};

/** Raised strand sections that follow (rather than float beside) the curtain. */
function addCurtainAccents(part, THREE, { rim, cols: N }, styleId) {
  const profile = CURTAIN_PROFILES[styleId];
  if (!profile) return;
  const js = styleId === "bob"
    ? [13, 17, 22, 28, 34, 39, 43]
    : [12, 16, 20, 24, 32, 36, 40, 44];
  for (const j of js) {
    const phi = (j / N) * Math.PI * 2;
    const top = rim[j].point;
    const topR = Math.hypot(top[0] - HEAD_C[0], top[2] - HEAD_C[2]);
    const topY = top[1];
    const bottomY = profile.bottom(phi);
    const tList = styleId === "bob"
      ? [0.025, 0.2, 0.42, 0.64, 0.84, 0.96]
      : [0.02, 0.13, 0.27, 0.41, 0.55, 0.69, 0.82, 0.93];
    const points = [];
    for (const t of tList) {
      let y = lerp(topY, bottomY, t);
      const [rx, rz] = sampleProfile(profile.keys, y);
      const profileR = 1 / Math.sqrt((Math.sin(phi) / rx) ** 2 + (Math.cos(phi) / rz) ** 2);
      let rad = lerp(topR, profileR, smooth(0, 0.24, t));
      if (styleId === "long") {
        rad += smooth(0.08, 0.68, t) * 0.016 *
          (0.62 * Math.sin(phi * 3.0 + t * 7.0 + 0.6) + 0.38 * Math.sin(phi * 5.0 - t * 5.5));
        y += smooth(0.15, 0.9, t) * 0.005 * Math.sin(phi * 4.0 + t * 5.0);
      }
      rad += 0.0065;
      points.push([HEAD_C[0] + rad * Math.sin(phi), y, HEAD_C[2] + rad * Math.cos(phi)]);
    }
    addLock(part, THREE, points, {
      width: styleId === "long" ? 0.028 : 0.024,
      depth: 0.011,
      taper: { root: 0.28, peak: 0.26, tip: 0.42 },
      segments: styleId === "long" ? 20 : 16,
    });
  }
}

function buildCurly(part, THREE, restPos, restNorm, R, style) {
  // One curl per small scalp cell: enough overlap to hide the cap, without
  // hundreds of tiny objects. Cells are chosen from the actual rest geometry.
  const cells = new Map();
  for (let i = 0; i < R; i++) {
    const x = restPos[i * 3], y = restPos[i * 3 + 1], z = restPos[i * 3 + 2];
    if (y < 0.245 || y < hairlineY(x, z, style) + 0.006) continue;
    // Keep outer scalp skin, not inner mouth/eye anatomy that shares this height.
    const nx = restNorm[i * 3], ny = restNorm[i * 3 + 1], nz = restNorm[i * 3 + 2];
    if (nx * x + ny * (y - 0.32) + nz * (z - 0.02) < 0.01) continue;
    const key = `${Math.round(x / 0.022)}:${Math.round(y / 0.022)}:${Math.round(z / 0.022)}`;
    const prev = cells.get(key);
    if (!prev) cells.set(key, { i, x, y, z });
  }
  const centers = [...cells.values()];
  const rnd = mulberry32(0xc071);
  for (const c of centers) {
    const idx = c.i;
    const nx = restNorm[idx * 3], ny = restNorm[idx * 3 + 1], nz = restNorm[idx * 3 + 2];
    const radius = 0.0135 + rnd() * 0.0053;
    const tube = 0.0060 + rnd() * 0.0016;
    const cx = restPos[idx * 3] + nx * (style.capOffset * 0.68 + tube + 0.002 + rnd() * 0.004);
    const cy = restPos[idx * 3 + 1] + ny * (style.capOffset * 0.68 + tube + 0.002 + rnd() * 0.004);
    const cz = restPos[idx * 3 + 2] + nz * (style.capOffset * 0.68 + tube + 0.002 + rnd() * 0.004);
    const N = new THREE.Vector3(nx, ny, nz).normalize();
    let U = new THREE.Vector3(0, 1, 0);
    if (Math.abs(N.dot(U)) > 0.88) U.set(1, 0, 0);
    const T1 = new THREE.Vector3().crossVectors(N, U).normalize();
    const T2 = new THREE.Vector3().crossVectors(N, T1).normalize();
    const phase = rnd() * Math.PI * 2;
    const pts = [];
    const count = 8;
    for (let j = 0; j < count; j++) {
      const a = (j / count) * Math.PI * 2;
      const rr = radius * (1 + 0.16 * Math.sin(a * 2 + phase));
      const p = new THREE.Vector3(cx, cy, cz)
        .addScaledVector(T1, Math.cos(a) * rr)
        .addScaledVector(T2, Math.sin(a) * rr * 0.78)
        .addScaledVector(N, 0.0045 * Math.sin(a * 2 + phase * 0.7));
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts, true, "centripetal", 0.5);
    const geo = new THREE.TubeGeometry(curve, 12, tube, 5, true);
    appendGeometry(part, geo);
  }
}

function buildBun(part, THREE, top) {
  const bun = new THREE.SphereGeometry(0.033, 24, 18);
  bun.scale(1.06, 0.9, 1.0);
  bun.translate(0, 0.416, -0.039);
  appendGeometry(part, bun);

  // Two wrapped coils at the base of the bun.
  for (let k = 0; k < 2; k++) {
    const torus = new THREE.TorusGeometry(0.0245 - k * 0.002, 0.0062, 8, 28);
    const center = new THREE.Vector3(0, 0.416, -0.039);
    const base = new THREE.Vector3(0, 0.343, -0.020);
    const dir = center.clone().sub(base).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    torus.applyQuaternion(q);
    const off = center.clone().addScaledVector(dir, -0.026 + k * 0.008);
    torus.translate(off.x, off.y, off.z);
    appendGeometry(part, torus);
  }

  // Sleek sections combed from the temples to the knot.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const z0 = 0.034 - i * 0.039;
      const root = top(s * (0.068 - i * 0.004), z0 + 0.006, 0.004, 0.30);
      addLock(part, THREE, [
        root,
        [s * 0.080, 0.375, z0 - 0.008],
        [s * 0.056, 0.398, -0.003 - i * 0.007],
        [s * 0.030, 0.415, -0.026 - i * 0.003],
        [s * 0.011, 0.417, -0.039],
      ], { width: 0.028, depth: 0.012, taper: { root: 0.72, peak: 0.3, tip: 0.34 }, segments: 15 });
    }
    const root = top(s * 0.069, 0.040, 0.004, 0.30);
    addLock(part, THREE, [
      root,
      [s * 0.084, 0.359, 0.063],
      [s * 0.087, 0.311, 0.062],
      [s * 0.081, 0.271, 0.057],
    ], { width: 0.012, depth: 0.008, taper: { root: 0.75, tip: 0.22 }, segments: 12 });
  }
}

/**
 * Build the rest-space hair mesh. Returns null for the "none" style.
 * The caller provides restPositions/restNormals for GNM UV vertices and the
 * flat skin-triangle index list.
 */
export function buildHairGeometry({ THREE, styleId, restPos, restNorm, skinTriangles, R }) {
  const style = STYLE_DEFS[styleId];
  if (!style) return null;
  const part = newPart();
  const ctx = { restPos, restNorm, skinTriangles, style };
  const cap = addSmoothCap(part, ctx);
  const top = (x, z, lift = 0.005, minY = 0.28) => scanSurface(THREE, restPos, restNorm, R, x, z, lift, minY);
  if (styleId === "short") {
    // Smooth sweep in the cap itself; the front hairline stays visible.
    buildShortRidges(part, THREE, ctx);
  } else if (styleId === "bob") {
    addCurtain(part, cap, "bob");
    addFringe(part, ctx, "bob");
    addCurtainAccents(part, THREE, cap, "bob");
  } else if (styleId === "long") {
    addCurtain(part, cap, "long");
    addFringe(part, ctx, "long");
    addCurtainAccents(part, THREE, cap, "long");
  } else if (styleId === "curly") {
    buildCurly(part, THREE, restPos, restNorm, R, style);
  } else if (styleId === "bun") {
    buildBun(part, THREE, top);
  }
  if (!part.positions.length) return null;
  return {
    positions: new Float32Array(part.positions),
    uvs: new Float32Array(part.uvs),
    indices: new Uint32Array(part.indices),
  };
}

/* --- runtime rig: anchors, following and rebuilding ---------------------- */
function computeAnchors(THREE, hairPositions, restPos, restNorm, skinTriangles) {
  const candidates = [];
  const seen = new Set();
  for (let k = 0; k < skinTriangles.length; k++) {
    const i = skinTriangles[k];
    if (seen.has(i)) continue;
    seen.add(i);
    if (restPos[i * 3 + 1] < 0.205) continue;
    candidates.push(i);
  }
  // A regular subsample is plenty dense for smooth inverse-distance weights
  // and keeps the one-time nearest-neighbour pass quick.
  const maxAnchors = 2200;
  const stride = Math.max(1, Math.ceil(candidates.length / maxAnchors));
  const chosen = [];
  for (let i = 0; i < candidates.length; i += stride) chosen.push(candidates[i]);
  const count = hairPositions.length / 3;
  const anchorIdx = new Uint32Array(count * 3);
  const anchorWeight = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const hx = hairPositions[i * 3], hy = hairPositions[i * 3 + 1], hz = hairPositions[i * 3 + 2];
    let d0 = Infinity, d1 = Infinity, d2 = Infinity, i0 = -1, i1 = -1, i2 = -1;
    for (let j = 0; j < chosen.length; j++) {
      const c = chosen[j];
      const dx = restPos[c * 3] - hx, dy = restPos[c * 3 + 1] - hy, dz = restPos[c * 3 + 2] - hz;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < d0) { d2 = d1; i2 = i1; d1 = d0; i1 = i0; d0 = d; i0 = c; }
      else if (d < d1) { d2 = d1; i2 = i1; d1 = d; i1 = c; }
      else if (d < d2) { d2 = d; i2 = c; }
    }
    const eps = 1e-7;
    const w0 = 1 / (d0 + eps), w1 = i1 >= 0 ? 1 / (d1 + eps) : 0, w2 = i2 >= 0 ? 1 / (d2 + eps) : 0;
    const sum = w0 + w1 + w2;
    anchorIdx[i * 3] = i0; anchorIdx[i * 3 + 1] = i1; anchorIdx[i * 3 + 2] = i2;
    anchorWeight[i * 3] = w0 / sum; anchorWeight[i * 3 + 1] = w1 / sum; anchorWeight[i * 3 + 2] = w2 / sum;
  }
  return { anchorIdx, anchorWeight };
}

/**
 * Owns a hair group attached to one GNM head.
 * update() reads the head's live vertex/normal buffers and follows the scalp.
 */
export function createHairRig({
  THREE, styleId, color, restPos, restNorm, currentPos, currentNorm, skinTriangles, R,
}) {
  const group = new THREE.Group();
  group.name = "gnm-hair";
  const material = getHairMaterial(THREE, normalizeHair({ styleId, color }).color);
  let geometry = null, mesh = null;
  let state = normalizeHair({ styleId, color });
  let anchors = null, restHairPos = null, restHairNorm = null;

  function disposeCurrent() {
    if (mesh) {
      group.remove(mesh);
      mesh.geometry.dispose();
    }
    geometry = null; mesh = null; anchors = null; restHairPos = null; restHairNorm = null;
  }

  function rebuild(style) {
    disposeCurrent();
    const built = buildHairGeometry({ THREE, styleId: style, restPos, restNorm, skinTriangles, R });
    if (!built) return;
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(built.positions, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(built.uvs, 2));
    geometry.setIndex(new THREE.BufferAttribute(built.indices, 1));
    geometry.computeVertexNormals();
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.32, 0), 0.36);
    restHairPos = new Float32Array(built.positions);
    restHairNorm = new Float32Array(geometry.attributes.normal.array);
    anchors = computeAnchors(THREE, built.positions, restPos, restNorm, skinTriangles);
    mesh = new THREE.Mesh(geometry, material);
    mesh.name = "hair-mesh";
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  function update() {
    if (!mesh || !geometry || !anchors) return;
    const hpos = geometry.attributes.position.array;
    const hnorm = geometry.attributes.normal.array;
    const n = hpos.length / 3;
    const ai = anchors.anchorIdx, aw = anchors.anchorWeight;
    for (let i = 0; i < n; i++) {
      let dx = 0, dy = 0, dz = 0, nx = 0, ny = 0, nz = 0;
      for (let k = 0; k < 3; k++) {
        const a = ai[i * 3 + k], w = aw[i * 3 + k], b = a * 3;
        dx += w * (currentPos[b] - restPos[b]);
        dy += w * (currentPos[b + 1] - restPos[b + 1]);
        dz += w * (currentPos[b + 2] - restPos[b + 2]);
        nx += w * (currentNorm[b] - restNorm[b]);
        ny += w * (currentNorm[b + 1] - restNorm[b + 1]);
        nz += w * (currentNorm[b + 2] - restNorm[b + 2]);
      }
      const b = i * 3;
      hpos[b] = restHairPos[b] + dx;
      hpos[b + 1] = restHairPos[b + 1] + dy;
      hpos[b + 2] = restHairPos[b + 2] + dz;
      let nxx = restHairNorm[b] + nx, nyy = restHairNorm[b + 1] + ny, nzz = restHairNorm[b + 2] + nz;
      const len = Math.hypot(nxx, nyy, nzz) || 1;
      hnorm[b] = nxx / len; hnorm[b + 1] = nyy / len; hnorm[b + 2] = nzz / len;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.normal.needsUpdate = true;
  }

  rebuild(state.styleId);
  update();

  return {
    group,
    get styleId() { return state.styleId; },
    get color() { return state.color; },
    get vertexCount() { return restHairPos ? restHairPos.length / 3 : 0; },
    get positions() { return geometry ? geometry.attributes.position.array : null; },
    update,
    setHair(next) {
      const clean = normalizeHair(next);
      const changedStyle = clean.styleId !== state.styleId;
      state = clean;
      material.color.set(clean.color).convertSRGBToLinear();
      material.needsUpdate = true;
      if (changedStyle) { rebuild(clean.styleId); update(); }
    },
    dispose() {
      disposeCurrent();
    },
  };
}
