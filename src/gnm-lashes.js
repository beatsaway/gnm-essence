/**
 * Procedural upper-eyelid lashes for GNM Head.
 *
 * Roots are barycentric anchors on the official skin triangles at the visible
 * upper-lid boundary (see gnm-lash-anchors.js). Each root is evaluated from the
 * current posed UV vertex positions, and the lash curl offsets are rotated by
 * the same joint rotations used by GNM's linear-blend skinning. That means
 * lashes follow identity, expressions, Hold-reset neutral rendering and head
 * pose without a separate simulation or asset.
 */

import { HEAD_LASH_ANCHORS } from "./gnm-lash-anchors.js";

export const LASHES_PER_EYE = 50;
export const LASH_RINGS = 5;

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

/** Deterministic rest-space curl for one lash: a tapered ribbon along a cubic Bézier. */
function makeStrand(side, anchor, seed) {
  const tOuter = anchor[6];
  const r0 = hash(seed + 1.31), r1 = hash(seed + 3.73), r2 = hash(seed + 8.17);
  const r3 = hash(seed + 13.21), r4 = hash(seed + 21.43), r5 = hash(seed + 34.97);
  const length = (0.00425 + 0.00315 * Math.pow(tOuter, 0.8)) * (0.83 + 0.32 * r0);
  // Inner lashes lean slightly toward the nose; outer lashes fan outward.
  const tipX = side * length * ((tOuter - 0.18) * 0.48 + (r1 - 0.5) * 0.09);
  const lift = 0.90 + 0.16 * r2;
  const p0 = [0, 0, 0];
  const p1 = [tipX * 0.18, length * (0.29 + 0.03 * r3), length * (0.43 + 0.04 * r4)];
  const p2 = [tipX * 0.62, length * (0.64 + 0.05 * r5), length * (0.50 + 0.03 * r4)];
  const p3 = [tipX, length * lift, length * (0.32 + 0.07 * r5)];
  const curve = (t) => {
    const s = 1 - t;
    const b0 = s * s * s, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b3 = t * t * t;
    return [
      b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0],
      b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1],
      b0 * p0[2] + b1 * p1[2] + b2 * p2[2] + b3 * p3[2],
    ];
  };
  const halfWidth = 0.00025 + 0.000085 * r3;
  const rings = [];
  for (let k = 0; k < LASH_RINGS; k++) {
    const t = k / (LASH_RINGS - 1);
    const point = curve(t);
    const a = curve(Math.max(0, t - 0.04)), b = curve(Math.min(1, t + 0.04));
    const tangent = normalize(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    // Width lies mostly along the eyelid line, perpendicular to the strand and
    // facing the front of the face; it rotates with the Head joints below.
    const widthDirection = normalize(...cross(0, 0, 1, ...tangent));
    const taper = Math.pow(1 - t, 0.8) * 0.94 + 0.06;
    // At the tip the taper leaves a tiny 2% width so the ribbon still has a
    // normalizable width direction without a degenerate zero-area end.
    const width = halfWidth * taper;
    rings.push({ point, width, widthDirection });
  }
  return { rings, length, tipX };
}

/**
 * Create the dark lash layer and its per-frame updater.
 * @param {{THREE: any, model: any}} options
 */
export function createHeadLashRig({ THREE, model }) {
  const solver = model.solver;
  const vertexCount = solver.numVertices;
  const rest = model.unpacked.templateVertices;
  const restAt = (id) => [rest[id * 3], rest[id * 3 + 1], rest[id * 3 + 2]];
  const strands = [];
  let seed = 1;
  for (const [side, anchors] of [[-1, HEAD_LASH_ANCHORS.left], [1, HEAD_LASH_ANCHORS.right]]) {
    anchors.forEach((anchor, index) => {
      const ids = anchor.slice(0, 3);
      const weights = anchor.slice(3, 6);
      const form = makeStrand(side, anchor, seed);
      const r0 = restAt(ids[0]), r1 = restAt(ids[1]), r2 = restAt(ids[2]);
      const restA = [r1[0] - r0[0], r1[1] - r0[1], r1[2] - r0[2]];
      const restB = [r2[0] - r0[0], r2[1] - r0[1], r2[2] - r0[2]];
      const restN = normalize(...cross(...restA, ...restB));
      const inverse = inverseBasis(restA, restB, restN);
      for (const ring of form.rings) {
        ring.localPoint = localCoordinates(inverse, ...ring.point);
        ring.localWidthDirection = localCoordinates(inverse, ...ring.widthDirection);
      }
      strands.push({
        side, eye: side < 0 ? "left" : "right", index,
        ids, weights: [...weights],
        ...form,
      });
      seed += 17;
    });
  }

  const verticesPerStrand = LASH_RINGS * 2;
  const vertexTotal = strands.length * verticesPerStrand;
  const positions = new Float32Array(vertexTotal * 3);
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
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.31, 0.118), 0.055);
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#1a110e").convertSRGBToLinear(),
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  material.name = "gnm-lash-dark";
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "gnm-eyelashes";
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const parent = model.mesh.parent;
  if (parent) parent.add(mesh);

  function update() {
    const pos = model.positions.array;
    for (let s = 0; s < strands.length; s++) {
      const strand = strands[s];
      const ids = strand.ids, bw = strand.weights;
      let rx = 0, ry = 0, rz = 0;
      for (let a = 0; a < 3; a++) {
        const b = ids[a] * 3;
        rx += bw[a] * pos[b]; ry += bw[a] * pos[b + 1]; rz += bw[a] * pos[b + 2];
      }
      // Local skin triangle deformation: rest triangle -> currently posed lid.
      // This carries head rotation, identity and eyelid expressions into the
      // lash curl, not just the root position.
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

  function debugState() {
    const first = strands[0], second = strands[50];
    const tip = (strand) => {
      const p = (strands.indexOf(strand) * LASH_RINGS + (LASH_RINGS - 1)) * 2;
      return [positions[p * 3], positions[p * 3 + 1], positions[p * 3 + 2]];
    };
    const root = (strand) => {
      const p = strands.indexOf(strand) * LASH_RINGS * 2;
      return [positions[p * 3], positions[p * 3 + 1], positions[p * 3 + 2]];
    };
    return {
      visible: mesh.visible, strands: strands.length, meshVertices: vertexTotal,
      modelVertices: vertexCount,
      left: { strands: HEAD_LASH_ANCHORS.left.length, root: root(first), tip: tip(first) },
      right: { strands: HEAD_LASH_ANCHORS.right.length, root: root(second), tip: tip(second) },
    };
  }

  return { mesh, material, geometry, update, debugState, strands, vertexCount: vertexTotal };
}
