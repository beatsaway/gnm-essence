/**
 * Procedural eyebrow hairs for GNM Head Skin look.
 *
 * Each root is a barycentric anchor on official skin triangles inside the
 * painted eyebrow band. Short tapered ribbons are recomputed from posed skin
 * vertices and the local triangle deformation, so they follow expressions,
 * identity, Hold reset and head turns.
 */

import { HEAD_BROW_ANCHORS } from "./gnm-brow-anchors.js";

export const BROW_RINGS = 4;
export const DEFAULT_BROW_OPTIONS = { length: 0.7, style: "natural", density: 140, scaleX: 1, scaleY: 1, angle: 0 };
export const BROW_STYLE_OPTIONS = [
  { id: "natural", label: "Natural" },
  { id: "straight", label: "Straight" },
  { id: "arched", label: "Arched" },
  { id: "bold", label: "Bold" },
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
function pickEven(count, poolLength) {
  const n = clamp(Math.round(count), 0, poolLength);
  if (n <= 0) return [];
  if (n === 1) return [Math.floor(poolLength / 2)];
  const selected = [];
  for (let i = 0; i < n; i++) selected.push(Math.round(i * (poolLength - 1) / (n - 1)));
  return selected;
}

function makeHair(side, anchor, seed, options) {
  const u = clamp((anchor[6] + 0.8) / 1.6, 0, 1);
  const v = anchor[7] * 1.25;
  const style = BROW_STYLE_OPTIONS.some((option) => option.id === options.style) ? options.style : "natural";
  const lengthFactor = clamp(Number(options.length) || 1, 0.45, 1.7);
  const r0 = hash(seed + 1.31), r1 = hash(seed + 3.73), r2 = hash(seed + 8.17);
  const r3 = hash(seed + 13.21), r4 = hash(seed + 21.43), r5 = hash(seed + 34.97);
  let angleDeg;
  if (style === "straight") angleDeg = 18 - v * 11;
  else if (style === "arched") angleDeg = 82 - 134 * u - v * 16;
  else angleDeg = 72 - 98 * u - v * 18;
  angleDeg += (r1 - 0.5) * (style === "straight" ? 8 : 14);
  angleDeg += clamp(Number(options.angle) || 0, -20, 20);
  const theta0 = angleDeg * Math.PI / 180;
  let lengthBase = 0.0047 * (1 - 0.18 * u * u * (3 - 2 * u));
  let widthBase = 0.00016 + 0.00006 * r3;
  if (style === "bold") { lengthBase *= 1.15; widthBase *= 1.45; }
  else if (style === "arched") { lengthBase *= 1.04; }
  else if (style === "straight") { lengthBase *= 0.96; }
  const length = lengthBase * lengthFactor * (0.86 + 0.30 * r0);
  const bend = style === "straight" ? 0.025 : 0.08 + 0.11 * u + 0.05 * r2;
  const theta1 = theta0 - bend;
  const dir0 = [side * Math.cos(theta0), Math.sin(theta0)];
  const dir1 = [side * Math.cos(theta1), Math.sin(theta1)];
  const p1 = [dir0[0] * length * 0.32, dir0[1] * length * 0.32, length * (0.15 + 0.04 * r4)];
  const p2 = [dir1[0] * length * 0.68, dir1[1] * length * 0.68, length * (0.25 + 0.04 * r5)];
  const p3 = [dir1[0] * length, dir1[1] * length, length * (0.20 + 0.06 * r5)];
  const curve = (t) => {
    const s = 1 - t;
    const b0 = s * s * s, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b3 = t * t * t;
    return [
      b1 * p1[0] + b2 * p2[0] + b3 * p3[0],
      b1 * p1[1] + b2 * p2[1] + b3 * p3[1],
      b1 * p1[2] + b2 * p2[2] + b3 * p3[2],
    ];
  };
  const rings = [];
  for (let k = 0; k < BROW_RINGS; k++) {
    const t = k / (BROW_RINGS - 1);
    const point = curve(t);
    const a = curve(Math.max(0, t - 0.06)), b = curve(Math.min(1, t + 0.06));
    const tangent = normalize(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const widthDirection = normalize(...cross(0, 0, 1, ...tangent));
    const taper = Math.pow(1 - t, 0.85) * 0.95 + 0.05;
    rings.push({ point, width: widthBase * taper, widthDirection });
  }
  return { rings, length };
}

function localizeRings(ids, form, rest) {
  const restAt = (id) => [rest[id * 3], rest[id * 3 + 1], rest[id * 3 + 2]];
  const r0 = restAt(ids[0]), r1 = restAt(ids[1]), r2 = restAt(ids[2]);
  const a = [r1[0] - r0[0], r1[1] - r0[1], r1[2] - r0[2]];
  const b = [r2[0] - r0[0], r2[1] - r0[1], r2[2] - r0[2]];
  const n = normalize(...cross(...a, ...b));
  const inverse = inverseBasis(a, b, n);
  for (const ring of form.rings) {
    ring.localPoint = localCoordinates(inverse, ...ring.point);
    ring.localWidthDirection = localCoordinates(inverse, ...ring.widthDirection);
  }
  return form;
}

const BROW_ACTIVE_E = 0.86;

function activeAnchors(pool, options) {
  const scaleX = clamp(Number(options.scaleX) || 1, 0.7, 1.3);
  const scaleY = clamp(Number(options.scaleY) || 1, 0.7, 1.3);
  const angle = clamp(Number(options.angle) || 0, -20, 20) * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const active = [];
  for (let i = 0; i < pool.length; i++) {
    const bx = pool[i][6] * 0.0305, by = pool[i][7] * 0.0075;
    // Invert the area Rotation then Width/Height scaling, and test the same
    // normalized ellipsoid used by the painted brow mask.
    const rx = bx * cos + by * sin, ry = -bx * sin + by * cos;
    const e = Math.sqrt((rx / scaleX / 0.0305) ** 2 + (ry / scaleY / 0.0075) ** 2 + pool[i][8] ** 2);
    if (e <= BROW_ACTIVE_E) active.push(i);
  }
  return active;
}

function buildStrands(options) {
  const density = clamp(Math.round(Number(options.density) || 0), 0, 180);
  const strands = [];
  for (const [side, eye] of [[-1, "left"], [1, "right"]]) {
    const pool = HEAD_BROW_ANCHORS[eye];
    const active = activeAnchors(pool, options);
    for (const activeIndex of pickEven(density, active.length)) {
      const anchorIndex = active[activeIndex];
      const anchor = pool[anchorIndex];
      const seed = 11 + anchorIndex * 29 + (side > 0 ? 1000 : 0);
      const form = makeHair(side, anchor, seed, options);
      strands.push({
        side, eye, index: anchorIndex, ids: anchor.slice(0, 3), weights: anchor.slice(3, 6),
        ...form,
      });
    }
  }
  return strands;
}

export function createHeadBrowRig({ THREE, model, options: initialOptions = {} }) {
  const rest = model.unpacked.templateVertices;
  const verticesPerStrand = BROW_RINGS * 2;
  let options = { ...DEFAULT_BROW_OPTIONS, ...initialOptions };
  let current = null;
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#1c120e").convertSRGBToLinear(),
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  material.name = "gnm-brow-hair";
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.name = "gnm-eyebrows";
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const parent = model.mesh.parent;
  if (parent) parent.add(mesh);

  function buildGeometry() {
    const strands = buildStrands(options);
    for (const strand of strands) localizeRings(strand.ids, strand, rest);
    const positions = new Float32Array(strands.length * verticesPerStrand * 3);
    const indices = new Uint16Array(strands.length * (BROW_RINGS - 1) * 6);
    for (let s = 0; s < strands.length; s++) {
      const base = s * verticesPerStrand;
      for (let k = 0; k < BROW_RINGS - 1; k++) {
        const a = base + k * 2, b = a + 2;
        const out = (s * (BROW_RINGS - 1) + k) * 6;
        indices[out] = a; indices[out + 1] = a + 1; indices[out + 2] = b;
        indices[out + 3] = a + 1; indices[out + 4] = b + 1; indices[out + 5] = b;
      }
    }
    const geometry = new THREE.BufferGeometry();
    const positionAttribute = new THREE.BufferAttribute(positions, 3);
    positionAttribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", positionAttribute);
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.327, 0.115), 0.065);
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
      for (let k = 0; k < BROW_RINGS; k++) {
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
    const start = base * 3, tip = (base + (BROW_RINGS - 1) * 2) * 3;
    return {
      root: [current.positions[start], current.positions[start + 1], current.positions[start + 2]],
      tip: [current.positions[tip], current.positions[tip + 1], current.positions[tip + 2]],
    };
  }
  function debugState() {
    const strands = current.strands;
    const counts = { left: 0, right: 0 };
    for (const strand of strands) counts[strand.eye]++;
    const active = {
      left: activeAnchors(HEAD_BROW_ANCHORS.left, options).length,
      right: activeAnchors(HEAD_BROW_ANCHORS.right, options).length,
    };
    return {
      visible: mesh.visible, strands: strands.length, meshVertices: current.positions.length / 3,
      active,
      left: { strands: counts.left, ...sampleOf(strands.find((s) => s.eye === "left")) },
      right: { strands: counts.right, ...sampleOf(strands.find((s) => s.eye === "right")) },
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
