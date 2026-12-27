/*
 * Procedural skin-look vertex colours for the official GNM meshes.
 *
 * The exported browser previews ship geometry, not a photographic skin texture.
 * This reproduces the known-good warm GNM Head palette from 3DGEN_RGNM and
 * applies the same face painting to GNM Body's own head coordinates.
 *
 * These colours are per-vertex / linear-space colours, not an image texture.
 */

export const LOOK = {
  skin: "#b77b5e",
  lips: "#8f514c",
  iris: "#3e2a21",
  sclera: "#f2efe7",
  teeth: "#f6f1e6",
  tongue: "#a8565c",
};

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (edge0, edge1, x) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
const ellip = (p, c, r) =>
  ((p[0] - c[0]) / r[0]) ** 2 + ((p[1] - c[1]) / r[1]) ** 2 + ((p[2] - c[2]) / r[2]) ** 2;

function hexToLinear(hex) {
  const clean = hex.replace("#", "");
  const value = parseInt(clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
}

const SKIN = hexToLinear(LOOK.skin);
const LIPS = hexToLinear(LOOK.lips);
const IRIS = hexToLinear(LOOK.iris);
const SCLERA = hexToLinear(LOOK.sclera);
const TEETH = hexToLinear(LOOK.teeth);
const TONGUE = hexToLinear(LOOK.tongue);
const PUPIL = [0.012, 0.011, 0.012];

/** Squared normalized distance from one of the two brow ellipsoids, in brow-local coordinates. */
function browDistance(x, y, z, brow) {
  if (!brow) {
    return Math.min(
      ellip([x, y, z - 0.106], [0.030, 0.3275, 0], [0.0305, 0.0075, 0.05]),
      ellip([x, y, z - 0.106], [-0.030, 0.3275, 0], [0.0305, 0.0075, 0.05]),
    );
  }
  const sx = Math.max(0.1, Number(brow.scaleX) || 1);
  const sy = Math.max(0.1, Number(brow.scaleY) || 1);
  const angle = (Number(brow.angle) || 0) * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const ox = Math.abs(x) - 0.030, oy = y - 0.3275;
  // Inverse area rotation then inverse Width/Height scaling.
  const rx = (ox * cos + oy * sin) / sx;
  const ry = (-ox * sin + oy * cos) / sy;
  return (rx / 0.0305) ** 2 + (ry / 0.0075) ** 2 + ((z - 0.106) / 0.05) ** 2;
}

function normalizeLipPaint(lip) {
  const color = typeof lip?.color === "string" && /^#[0-9a-f]{6}$/i.test(lip.color) ? lip.color : LOOK.lips;
  const finish = ["matte", "satin", "gloss"].includes(lip?.finish) ? lip.finish : "matte";
  return { color: hexToLinear(color), finish };
}

function lipTargetColour(x, y, z, lipPaint) {
  let target = lipPaint.color.slice();
  if (lipPaint.finish === "matte") return target;
  target = target.map((v) => Math.min(1, v * (lipPaint.finish === "gloss" ? 1.10 : 1.05) + (lipPaint.finish === "gloss" ? 0.012 : 0.004)));
  const qx = x / 0.0315;
  const qy = (y - 0.2335) / 0.0125;
  const lower = Math.exp(-(qx * qx) / (2 * 0.27 * 0.27) - ((qy + 0.42) ** 2) / (2 * 0.19 * 0.19));
  const upper = Math.exp(-(qx * qx) / (2 * 0.22 * 0.22) - ((qy - 0.34) ** 2) / (2 * 0.10 * 0.10));
  const sheen = Math.min(1, lower + upper * 0.25);
  return mix(target, [1, 1, 1], lipPaint.finish === "gloss" ? sheen * 0.34 : sheen * 0.12);
}

function paintFaceColour(x, y, z, skin = SKIN, brow = null, lipPaint = { color: LIPS, finish: "matte" }) {
  const front = z > 0.02;
  let colour = skin.slice();
  const cheek = Math.max(
    smooth(1.6, 0.15, ellip([x, y, z], [0.058, 0.262, 0.075], [0.040, 0.030, 0.050])),
    smooth(1.6, 0.15, ellip([x, y, z], [-0.058, 0.262, 0.075], [0.040, 0.030, 0.050])),
  );
  if (front && cheek > 0) {
    colour = mix(colour, [Math.min(1, colour[0] * 1.14 + 0.02), colour[1] * 0.92, colour[2] * 0.9], cheek * 0.24);
  }
  const socket = Math.max(
    smooth(1.0, 0.2, ellip([x, y, z], [0.031, 0.303, 0.088], [0.022, 0.017, 0.045])),
    smooth(1.0, 0.2, ellip([x, y, z], [-0.031, 0.303, 0.088], [0.022, 0.017, 0.045])),
  );
  if (socket > 0) colour = colour.map((v) => v * (1 - 0.14 * socket));
  const browMask = smooth(1.0, 0.05, browDistance(x, y, z, brow));
  if (front && browMask > 0) colour = colour.map((v) => v * (1 - 0.58 * browMask));
  const lip = smooth(1.35, 0.35, ellip([x, y, z], [0, 0.2335, 0.117], [0.0315, 0.0125, 0.030]));
  if (front && lip > 0) colour = mix(colour, lipTargetColour(x, y, z, lipPaint), lip);
  const nose = smooth(1.2, 0.2, ellip([x, y, z], [0, 0.272, 0.118], [0.016, 0.020, 0.030]));
  if (nose > 0) colour = mix(colour, [Math.min(1, colour[0] * 1.18), colour[1] * 0.93, colour[2] * 0.9], nose * 0.35);
  return colour;
}

function decodeB64(value, TypedArray) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TypedArray(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / TypedArray.BYTES_PER_ELEMENT));
}

/** Paint the standalone GNM Head UV vertices and inner mouth/eye geometry. */
export function paintHeadSkin(unpacked, colours, options = {}) {
  const uvTriangles = unpacked.uvTriangles;
  const remap = unpacked.uvVertexRemap;
  const src = unpacked.templateVertices;
  const uvCount = unpacked.numUvVertices;
  const lipPaint = normalizeLipPaint(options.lip);

  for (let i = 0; i < uvCount; i++) {
    const b = (remap ? Number(remap[i] ?? i) : i) * 3;
    const colour = paintFaceColour(src[b], src[b + 1], src[b + 2], SKIN, options.brow || null, lipPaint);
    colours[i * 3] = colour[0]; colours[i * 3 + 1] = colour[1]; colours[i * 3 + 2] = colour[2];
  }

  const verticesOf = (part) => {
    const triangles = unpacked.partTriangles[part];
    const out = new Set();
    if (!triangles) return out;
    for (let i = 0; i < triangles.length; i++) {
      const t = Number(triangles[i]) * 3;
      out.add(Number(uvTriangles[t])); out.add(Number(uvTriangles[t + 1])); out.add(Number(uvTriangles[t + 2]));
    }
    return out;
  };
  const paintTriangles = (part, rgb) => {
    for (const uv of verticesOf(part)) {
      colours[uv * 3] = rgb[0]; colours[uv * 3 + 1] = rgb[1]; colours[uv * 3 + 2] = rgb[2];
    }
  };
  paintTriangles("teeth", TEETH);
  paintTriangles("tongue", TONGUE);
  paintTriangles("eyeballs", SCLERA);

  const eyeball = verticesOf("eyeballs");
  const iris = verticesOf("irises");
  const pupil = verticesOf("pupils");
  const centers = [];
  for (const side of [-1, 1]) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const uv of iris) {
      const b = (remap ? Number(remap[uv] ?? uv) : uv) * 3;
      if (Math.sign(src[b]) !== side) continue;
      sx += src[b]; sy += src[b + 1]; sz += src[b + 2]; n++;
    }
    if (!n) continue;
    const c = [sx / n, sy / n, sz / n];
    const measure = (set) => {
      let radius = 0;
      for (const uv of set) {
        const b = (remap ? Number(remap[uv] ?? uv) : uv) * 3;
        if (Math.sign(src[b]) !== side) continue;
        radius = Math.max(radius, Math.hypot(src[b] - c[0], src[b + 1] - c[1], src[b + 2] - c[2]));
      }
      return radius;
    };
    centers.push({ c, irisR: measure(iris), pupilR: measure(pupil), sphereR: measure(eyeball) });
  }
  const eyeVertices = new Set([...iris, ...pupil]);
  for (const { c, irisR, pupilR, sphereR } of centers) {
    for (const uv of eyeVertices) {
      const b = (remap ? Number(remap[uv] ?? uv) : uv) * 3;
      if (Math.sign(src[b]) !== Math.sign(c[0])) continue;
      const distance = Math.hypot(src[b] - c[0], src[b + 1] - c[1], src[b + 2] - c[2]);
      let rgb = SCLERA;
      if (pupil.has(uv) && distance <= pupilR * 1.02) rgb = PUPIL;
      else if (distance <= irisR * 1.02) {
        const ring = clamp01((distance - pupilR * 0.9) / Math.max(1e-6, irisR - pupilR * 0.9));
        rgb = mix(IRIS.map((v) => v * 0.55), IRIS, ring);
      }
      colours[uv * 3] = rgb[0]; colours[uv * 3 + 1] = rgb[1]; colours[uv * 3 + 2] = rgb[2];
    }
  }
}

const BODY_INNER_RGB = {
  0: [215, 215, 215],
  1: [242, 242, 240],
  2: [64, 102, 138],
  3: [18, 20, 24],
  4: [238, 234, 224],
  5: [204, 126, 134],
  6: [192, 108, 118],
  7: [74, 38, 42],
};

/**
 * Paint the unified GNM Body. Its face aligns closely with GNM Head's face
 * coordinate system shifted by (+1.3013m in Y, +0.0138m in Z). The official
 * inner geometry (4583 vertices) already carries eye/teeth/tongue regions, so
 * those get their own palette; the outer skin gets the same face formulas.
 */
export function paintBodySkin(raw, solver, colours, options = {}) {
  const template = solver.templateVertices;
  const innerRemap = decodeB64(raw.innerRemap, Uint16Array);
  const innerRegion = decodeB64(raw.innerRegion, Uint8Array);
  const inner = new Set(innerRemap);
  const vertexCount = solver.numVertices;
  const headY = 1.3013, headZ = 0.0138;
  const lipPaint = normalizeLipPaint(options.lip);
  for (let i = 0; i < vertexCount; i++) {
    if (inner.has(i)) continue;
    const b = i * 3;
    const colour = paintFaceColour(template[b], template[b + 1] - headY, template[b + 2] - headZ, SKIN, null, lipPaint);
    colours[b] = colour[0]; colours[b + 1] = colour[1]; colours[b + 2] = colour[2];
  }
  const linear = [];
  for (let region = 0; region < 8; region++) {
    const rgb = BODY_INNER_RGB[region];
    linear[region] = rgb.map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
  }
  for (let i = 0; i < innerRemap.length; i++) {
    const rgb = linear[innerRegion[i]] || linear[0];
    const b = innerRemap[i] * 3;
    colours[b] = rgb[0]; colours[b + 1] = rgb[1]; colours[b + 2] = rgb[2];
  }
}
