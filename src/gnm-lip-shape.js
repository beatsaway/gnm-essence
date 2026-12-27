/**
 * Local lip sculpt rows for the GNM Head solver.
 *
 * Four smooth displacement fields are appended after the active official
 * identity rows: Width, Upper, Lower, Pout. They affect lip skin vertices only
 * (never teeth or tongue) and are applied before LBS, so expressions, jaw
 * motion, head rotation and Hold reset all compose correctly.
 */

export const LIP_SHAPE_NAMES = ["width", "upper", "lower", "pout"];
export const LIP_SHAPE_COUNT = LIP_SHAPE_NAMES.length;

const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);
const smooth = (edge0, edge1, x) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

function skinVertexMask(unpacked) {
  const V = unpacked.numVertices;
  const mask = new Uint8Array(V);
  const triangles = unpacked.uvTriangles;
  const remap = unpacked.uvVertexRemap;
  for (const part of ["skin_left", "skin_right"]) {
    for (const k of unpacked.partTriangles[part] || []) {
      const t = Number(k) * 3;
      for (let c = 0; c < 3; c++) {
        const uv = Number(triangles[t + c]);
        const solver = uv < V ? uv : Number(remap?.[uv] ?? uv);
        if (solver >= 0 && solver < V) mask[solver] = 1;
      }
    }
  }
  return mask;
}

/**
 * Build dense float rows plus their quantisation scales. `rows` is
 * Int16Array(count * V * 3), matching the official identity basis layout.
 */
export function buildLipShapeBasis(unpacked) {
  const V = unpacked.numVertices;
  const vertices = unpacked.templateVertices;
  const skin = skinVertexMask(unpacked);
  const count = LIP_SHAPE_COUNT;
  const rows = new Float32Array(count * V * 3);
  for (let i = 0; i < V; i++) {
    if (!skin[i]) continue;
    const x = vertices[i * 3], y = vertices[i * 3 + 1], z = vertices[i * 3 + 2];
    const qx = x / 0.0315, qy = (y - 0.2335) / 0.0125, qz = (z - 0.117) / 0.030;
    const e = qx * qx + qy * qy + qz * qz;
    const mask = smooth(1.18, 0.38, e);
    if (mask <= 0) continue;
    const up = smooth(-0.05, 0.82, qy);
    const low = smooth(0.05, -0.82, qy);
    const b = i * 3;
    // Width: horizontal stretch around the mouth centre.
    rows[b] = 0.16 * x * mask;
    // Upper / Lower: local lift with a small fullness component in Z.
    rows[V * 3 + b + 1] = 0.0022 * up * mask;
    rows[V * 3 + b + 2] = 0.0007 * up * mask;
    rows[2 * V * 3 + b + 1] = -0.0022 * low * mask;
    rows[2 * V * 3 + b + 2] = 0.0007 * low * mask;
    // Pout: forward projection of both lips.
    rows[3 * V * 3 + b + 2] = 0.0032 * mask;
  }
  const scales = new Float32Array(count);
  const quantised = new Int16Array(count * V * 3);
  for (let k = 0; k < count; k++) {
    const base = k * V * 3;
    let max = 0;
    for (let j = 0; j < V * 3; j++) max = Math.max(max, Math.abs(rows[base + j]));
    const scale = max > 1e-9 ? max / 30000 : 1;
    scales[k] = scale;
    for (let j = 0; j < V * 3; j++) {
      quantised[base + j] = Math.max(-32767, Math.min(32767, Math.round(rows[base + j] / scale)));
    }
  }
  return { rows: quantised, scales };
}
