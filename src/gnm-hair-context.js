/**
 * Rest-space scalp inputs for the local procedural hair rig.
 *
 * Matches the arrays the Studio hair module was written for: one rest position
 * and rest normal per GNM UV vertex plus the flat list of skin-triangle UV
 * indices used for ray fitting and nearest-scalp anchor weights.
 */

export function buildHairContext(unpacked) {
  const V = unpacked.numVertices;
  const R = unpacked.numUvVertices;
  const remap = unpacked.uvVertexRemap;
  const template = unpacked.templateVertices;
  const restPos = new Float32Array(R * 3);
  for (let i = 0; i < R; i++) {
    const source = i < V ? i : Number(remap ? (remap[i] ?? i) : i);
    restPos[i * 3] = template[source * 3];
    restPos[i * 3 + 1] = template[source * 3 + 1];
    restPos[i * 3 + 2] = template[source * 3 + 2];
  }
  const triangles = unpacked.uvTriangles;
  const skinTriangles = [];
  for (const part of ["skin_left", "skin_right"]) {
    for (const k of unpacked.partTriangles[part] || []) {
      const t = Number(k) * 3;
      skinTriangles.push(Number(triangles[t]), Number(triangles[t + 1]), Number(triangles[t + 2]));
    }
  }
  const restNorm = restSkinNormals(restPos, skinTriangles, R);
  return { restPos, restNorm, skinTriangles, R };
}

function restSkinNormals(restPos, triangles, R) {
  const normals = new Float32Array(R * 3);
  for (let t = 0; t < triangles.length; t += 3) {
    const a = triangles[t] * 3, b = triangles[t + 1] * 3, c = triangles[t + 2] * 3;
    const abx = restPos[b] - restPos[a], aby = restPos[b + 1] - restPos[a + 1], abz = restPos[b + 2] - restPos[a + 2];
    const acx = restPos[c] - restPos[a], acy = restPos[c + 1] - restPos[a + 1], acz = restPos[c + 2] - restPos[a + 2];
    const nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx;
    normals[a] += nx; normals[a + 1] += ny; normals[a + 2] += nz;
    normals[b] += nx; normals[b + 1] += ny; normals[b + 2] += nz;
    normals[c] += nx; normals[c + 1] += ny; normals[c + 2] += nz;
  }
  let outward = 0;
  for (let i = 0; i < R; i++) {
    outward += normals[i * 3] * restPos[i * 3]
      + normals[i * 3 + 1] * (restPos[i * 3 + 1] - 0.32)
      + normals[i * 3 + 2] * (restPos[i * 3 + 2] - 0.02);
  }
  const sign = outward < 0 ? -1 : 1;
  for (let i = 0; i < R; i++) {
    const b = i * 3;
    const length = Math.hypot(normals[b], normals[b + 1], normals[b + 2]) || 1;
    normals[b] = (normals[b] / length) * sign;
    normals[b + 1] = (normals[b + 1] / length) * sign;
    normals[b + 2] = (normals[b + 2] / length) * sign;
  }
  return normals;
}
