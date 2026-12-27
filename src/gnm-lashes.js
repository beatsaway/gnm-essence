/**
 * Procedural upper/lower eyelid lashes for GNM Head.
 *
 * Roots are barycentric anchors on official skin triangles along the visible
 * lid boundaries (see gnm-lash-anchors.js). Roots are recomputed from current
 * posed UV vertices each solve; curl offsets are mapped through the local
 * rest-to-posed skin triangle deformation. Lashes therefore follow identity,
 * expressions, Hold-reset neutral rendering and head pose.
 */

import { HEAD_LASH_ANCHORS } from "./gnm-lash-anchors.js";

export const LASH_RINGS = 5;
export const DEFAULT_LASH_OPTIONS = { length: 1, style: "natural", density: 50, lower: true, arc: 0.75 };
export const LASH_STYLE_OPTIONS = [
  { id: "natural", label: "Natural" },
  { id: "straight", label: "Straight" },
  { id: "cat", label: "Cat" },
  { id: "doll", label: "Doll" },
];

function clamp(value, lo, hi) { return Math.max(lo, Math.min(hi, value)); }

function hash(n) {
  const value = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

function normalize(x, y, z) {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

function cross(ax, ay, az, bx, by, bz) {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

/** Rows of the inverse of the matrix whose columns are a, b, c. */
function inverseBasis(a, b, c) {
  const bc = cross(...b, ...c), ca = cross(...c, ...a), ab = cross(...a, ...b);
  const det = dot(a, bc) || 1;
  return [bc.map((v) => v / det), ca.map((v) => v / det), ab.map((v) => v / det)];
}

function localCoordinates(inverse, x, y, z) {
  return [
    inverse[0][0] * x + inverse[0][1] * y + inverse[0][2] * z,
    inverse[1][0] * x + inverse[1][1] * y + inverse[1][2] * z,
    inverse[2][0] * x + inverse[2][1] * y + inverse[2][2] * z,
  ];
}

/** Evenly select `count` entries from a sorted anchor pool. */
function pickEven(count, poolLength) {
  const n = clamp(Math.round(count), 0, poolLength);
  if (n <= 0) return [];
  if (n === 1) return [Math.floor(poolLength / 2)];
  const selected = [];
  for (let i = 0; i < n; i++) selected.push(Math.round(i * (poolLength - 1) / (n - 1)));
  return selected;
}

/** One tapered ribbon following a rest-space cubic Bézier from a lid root. */
function makeStrand(side, anchor, seed, region, options) {
  const tOuter = anchor[6];
  const r0 = hash(seed + 1.31), r1 = hash(seed + 3.73), r2 = hash(seed + 8.17);
  const r3 = hash(seed + 13.21), r4 = hash(seed + 21.43), r5 = hash(seed + 34.97);
  const style = LASH_STYLE_OPTIONS.some((option) => option.id === options.style) ? options.style : "natural";
  const lower = region === "lower";
  const lengthFactor = clamp(Number(options.length) || 1, 0.45, 1.7);
  // Both ends of the lid (true eye corners) stay short; the middle/outer
  // middle carries the longest lashes. Arc only changes how many roots along
  // this envelope are in play, never the corner taper itself.
  const cornerEnvelope = Math.sin(Math.PI * Math.pow(clamp(tOuter, 0, 1), 0.86));
  let lengthBase = lower
    ? 0.00215 + 0.00155 * cornerEnvelope
    : 0.00425 + 0.00315 * cornerEnvelope;
  let fan = lower ? 0.30 : 0.48;
  let lift = (lower ? 0.84 : 0.90) + 0.16 * r2;
  let p1y = lower ? 0.20 : 0.29, p2y = lower ? 0.52 : 0.64;
  let p1z = lower ? 0.32 : 0.43, p2z = lower ? 0.42 : 0.50, p3z = lower ? 0.25 : 0.32;
  let widthBase = (lower ? 0.000165 : 0.00025) + (lower ? 0.000055 : 0.000085) * r3;
  if (style === "straight") {
    lift *= 0.72; fan *= 0.66;
    p1y *= 0.84; p2y *= 0.83; p1z += 0.035; p2z += 0.065; p3z += 0.13;
    lengthBase *= 0.96;
  } else if (style === "cat") {
    fan *= 1.55;
    lengthBase *= 0.72 + 0.56 * tOuter;
    lift *= 0.93;
  } else if (style === "doll") {
    lift *= 1.14; fan *= 0.88;
    p1y *= 0.90; p2y *= 1.07; p2z *= 0.96; p3z *= 0.94;
    lengthBase *= 1.03; widthBase *= 1.08;
  }
  const length = lengthBase * lengthFactor * (0.83 + 0.32 * r0);
  const tipX = side * length * ((tOuter - 0.18) * fan + (r1 - 0.5) * 0.09);
  const sign = lower ? -1 : 1;
  const p0 = [0, 0, 0];
  const p1 = [tipX * 0.18, sign * length * (p1y + 0.03 * r3), length * (p1z + 0.04 * r4)];
  const p2 = [tipX * 0.62, sign * length * (p2y + 0.05 * r5), length * (p2z + 0.03 * r4)];
  const p3 = [tipX, sign * length * lift, length * (p3z + 0.07 * r5)];
  const curve = (t) => {
    const s = 1 - t;
    const b0 = s * s * s, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b3 = t * t * t;
    return [
      b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0],
      b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1],
      b0 * p0[2] + b1 * p1[2] + b2 * p2[2] + b3 * p3[2],
    ];
  };
  const rings = [];
  for (let k = 0; k < LASH_RINGS; k++) {
    const t = k / (LASH_RINGS - 1);
    const point = curve(t);
    const a = curve(Math.max(0, t - 0.04)), b = curve(Math.min(1, t + 0.04));
    const tangent = normalize(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const widthDirection = normalize(...cross(0, 0, 1, ...tangent));
    const taper = Math.pow(1 - t, 0.8) * 0.94 + 0.06;
    rings.push({ point, width: widthBase * taper, widthDirection });
  }
  return { rings, length, tipX, region };
}

function restLocalRingSetup(ids, form, rest) {
  const restAt = (id) => [rest[id * 3], rest[id * 3 + 1], rest[id * 3 + 2]];
  const r0 = restAt(ids[0]), r1 = restAt(ids[1]), r2 = restAt(ids[2]);
  const restA = [r1[0] - r0[0], r1[1] - r0[1], r1[2] - r0[2]];
  const restB = [r2[0] - r0[0], r2[1] - r0[1], r2[2] - r0[2]];
  const restN = normalize(...cross(...restA, ...restB));
  const inverse = inverseBasis(restA, restB, restN);
  for (const ring of form.rings) {
    ring.localPoint = localCoordinates(inverse, ...ring.point);
    ring.localWidthDirection = localCoordinates(inverse, ...ring.widthDirection);
  }
  return form;
}

/** Build strand list for current options. Upper density is hairs per eye. */
function buildStrands(options) {
  const density = clamp(Math.round(Number(options.density) || 50), 4, 80);
  const lowerCount = options.lower ? Math.max(1, Math.round(density * 0.48)) : 0;
  const strands = [];
  for (const [side, eye] of [[-1, "left"], [1, "right"]]) {
    for (const [region, count] of [["upper", density], ["lower", lowerCount]]) {
      if (!count) continue;
      const active = arcPool(HEAD_LASH_ANCHORS[region][eye], options.arc);
      for (const activeIndex of pickEven(count, active.length)) {
        const { anchor, anchorIndex } = active[activeIndex];
        const ids = anchor.slice(0, 3), weights = anchor.slice(3, 6);
        const seed = 1 + anchorIndex * 17 + (side > 0 ? 1000 : 0) + (region === "lower" ? 5000 : 0);
        const form = makeStrand(side, anchor, seed, region, options);
        strands.push({ side, eye, index: anchorIndex, ids, weights, ...form });
      }
    }
  }
  return strands;
}

/**
 * Centered coverage window over tOuter. Arc 0.2 narrows to 64%; Arc 1 is the
 * original full lid boundary; Arc 1–1.5 extends beyond it into the fitted
 * corner-extension roots (tOuter outside 0..1) until almost touching the true
 * upper/lower corner meeting points.
 */
function arcPool(pool, arcValue) {
  const arc = clamp(Number.isFinite(Number(arcValue)) ? Number(arcValue) : 0.75, 0.2, 1.5);
  let low, high;
  if (arc <= 1) {
    const coverage = 0.55 + 0.45 * arc;
    low = 0.5 - coverage / 2; high = 0.5 + coverage / 2;
  } else {
    const extension = (arc - 1) / 0.5;
    const minT = pool[0][6], maxT = pool[pool.length - 1][6];
    low = -extension * Math.max(0, -minT);
    high = 1 + extension * Math.max(0, maxT - 1);
  }
  const active = [];
  for (let i = 0; i < pool.length; i++) {
    if (pool[i][6] >= low - 1e-9 && pool[i][6] <= high + 1e-9) active.push({ anchor: pool[i], anchorIndex: i });
  }
  return active;
}

function countsByEye(strands) {
  const result = { upper: { left: 0, right: 0 }, lower: { left: 0, right: 0 } };
  for (const strand of strands) result[strand.region][strand.eye]++;
  return result;
}

/**
 * Create the dark lash layer and its per-frame updater.
 * @param {{THREE: any, model: any, options?: any}} args
 */
export function createHeadLashRig({ THREE, model, options: initialOptions = {} }) {
  const rest = model.unpacked.templateVertices;
  const verticesPerStrand = LASH_RINGS * 2;
  let options = { ...DEFAULT_LASH_OPTIONS, ...initialOptions };
  let current = null;
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#1a110e").convertSRGBToLinear(),
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  material.name = "gnm-lash-dark";
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.name = "gnm-eyelashes";
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const parent = model.mesh.parent;
  if (parent) parent.add(mesh);

  function buildGeometry() {
    const strands = buildStrands(options);
    for (const strand of strands) {
      const ids = strand.ids;
      const form = restLocalRingSetup(ids, strand, rest);
      strand.rings = form.rings;
    }
    const positions = new Float32Array(strands.length * verticesPerStrand * 3);
    const indices = new Uint16Array(strands.length * (LASH_RINGS - 1) * 6);
    for (let s = 0; s < strands.length; s++) {
      const base = s * verticesPerStrand;
      for (let k = 0; k < LASH_RINGS - 1; k++) {
        const a = base + k * 2, b = a + 2;
        const out = (s * (LASH_RINGS - 1) + k) * 6;
        indices[out] = a; indices[out + 1] = a + 1; indices[out + 2] = b;
        indices[out + 3] = a + 1; indices[out + 4] = b + 1; indices[out + 5] = b;
      }
    }
    const geometry = new THREE.BufferGeometry();
    const positionAttribute = new THREE.BufferAttribute(positions, 3);
    positionAttribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", positionAttribute);
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.303, 0.113), 0.055);
    return { strands, geometry, positions, positionAttribute };
  }

  function update() {
    if (!current) return;
    const pos = model.positions.array;
    const { strands, positions, positionAttribute } = current;
    for (let s = 0; s < strands.length; s++) {
      const strand = strands[s];
      const ids = strand.ids, bw = strand.weights;
      let rx = 0, ry = 0, rz = 0;
      for (let a = 0; a < 3; a++) {
        const b = ids[a] * 3;
        rx += bw[a] * pos[b]; ry += bw[a] * pos[b + 1]; rz += bw[a] * pos[b + 2];
      }
      const c0 = ids[0] * 3, c1 = ids[1] * 3, c2 = ids[2] * 3;
      const colA = [pos[c1] - pos[c0], pos[c1 + 1] - pos[c0 + 1], pos[c1 + 2] - pos[c0 + 2]];
      const colB = [pos[c2] - pos[c0], pos[c2 + 1] - pos[c0 + 1], pos[c2 + 2] - pos[c0 + 2]];
      const colN = normalize(...cross(...colA, ...colB));
      const base = s * verticesPerStrand;
      for (let k = 0; k < LASH_RINGS; k++) {
        const ring = strand.rings[k];
        const [lx, ly, lz] = ring.localPoint;
        const ox = lx * colA[0] + ly * colB[0] + lz * colN[0];
        const oy = lx * colA[1] + ly * colB[1] + lz * colN[1];
        const oz = lx * colA[2] + ly * colB[2] + lz * colN[2];
        const [wx, wy, wz] = ring.localWidthDirection;
        let vx = wx * colA[0] + wy * colB[0] + wz * colN[0];
        let vy = wx * colA[1] + wy * colB[1] + wz * colN[1];
        let vz = wx * colA[2] + wy * colB[2] + wz * colN[2];
        const widthNorm = Math.hypot(vx, vy, vz) || 1;
        vx /= widthNorm; vy /= widthNorm; vz /= widthNorm;
        const p = base + k * 2;
        for (let side = 0; side < 2; side++) {
          const sign = side === 0 ? -1 : 1;
          const dx = ox + sign * ring.width * vx;
          const dy = oy + sign * ring.width * vy;
          const dz = oz + sign * ring.width * vz;
          positions[(p + side) * 3] = rx + dx;
          positions[(p + side) * 3 + 1] = ry + dy;
          positions[(p + side) * 3 + 2] = rz + dz;
        }
      }
    }
    positionAttribute.needsUpdate = true;
  }

  function rebuild() {
    const previous = mesh.geometry;
    current = buildGeometry();
    mesh.geometry = current.geometry;
    if (previous) previous.dispose();
    update();
  }

  function setOptions(next = {}) {
    options = { ...options, ...next };
    rebuild();
  }

  function sampleOf(strand) {
    if (!strand) return null;
    const base = current.strands.indexOf(strand) * verticesPerStrand;
    const start = base * 3, tip = (base + (LASH_RINGS - 1) * 2) * 3;
    const root = [current.positions[start], current.positions[start + 1], current.positions[start + 2]];
    const tipPoint = [current.positions[tip], current.positions[tip + 1], current.positions[tip + 2]];
    return { root, tip: tipPoint, length: Math.hypot(tipPoint[0] - root[0], tipPoint[1] - root[1], tipPoint[2] - root[2]) };
  }

  function debugState() {
    const strands = current.strands;
    const counts = countsByEye(strands);
    const firstFor = (region, eye) => strands.find((s) => s.region === region && s.eye === eye);
    const lastFor = (region, eye) => [...strands].reverse().find((s) => s.region === region && s.eye === eye);
    const left = sampleOf(firstFor("upper", "left")), right = sampleOf(firstFor("upper", "right"));
    const upperLengths = strands.filter((s) => s.region === "upper").map((s) => sampleOf(s).length);
    const active = { upper: {}, lower: {} };
    for (const region of ["upper", "lower"]) {
      for (const eye of ["left", "right"]) active[region][eye] = arcPool(HEAD_LASH_ANCHORS[region][eye], options.arc).length;
    }
    return {
      visible: mesh.visible, strands: strands.length, meshVertices: current.positions.length / 3,
      upper: counts.upper, lower: counts.lower,
      arcActive: active,
      maxUpperLength: Math.max(...upperLengths),
      outerSamples: { left: sampleOf(lastFor("upper", "left")), right: sampleOf(lastFor("upper", "right")) },
      left: { strands: counts.upper.left, ...left },
      right: { strands: counts.upper.right, ...right },
      lowerSamples: { left: sampleOf(firstFor("lower", "left")), right: sampleOf(firstFor("lower", "right")) },
      options: { ...options },
    };
  }

  rebuild();
  return {
    mesh, material, update, debugState, setOptions,
    get options() { return { ...options }; },
    get geometry() { return mesh.geometry; },
    get strands() { return current.strands; },
    get vertexCount() { return current.positions.length / 3; },
  };
}
