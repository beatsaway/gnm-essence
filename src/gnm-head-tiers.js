import { buildLipShapeBasis, LIP_SHAPE_COUNT } from "./gnm-lip-shape.js";

/**
 * GNM Head v4 identity detail tiers for the browser solver.
 *
 * The official browser bundle exposes 10 identity components. The full GNM
 * Head v4 basis has 253 rows (170 head + 3 eyes + 80 teeth). These assets were
 * derived from the official GNM v4 head model (Apache-2.0) and are loaded
 * lazily: Classic = 10, Balanced = 32 (+22), High = 96 (+64), Full = 253 (+157).
 * The first ten slots stay identical to the browser bundle's classic vector,
 * so existing values are valid zero-padded prefixes at every tier.
 */

const ASSET_BASE = new URL("../assets/models/head/identity-tiers/", import.meta.url);
const MANIFEST_URL = new URL("gnm_identity_tiers.json", ASSET_BASE).href;

export const HEAD_TIER_OPTIONS = [
  { id: "auto", label: "Auto", short: "Auto", description: "Balanced on normal devices, Classic on low-memory devices" },
  { id: "classic", label: "Classic", short: "10D", description: "Classic browser bundle · fastest startup" },
  { id: "balanced", label: "Balanced", short: "32D", description: "26 head + 3 eye + 3 teeth components · recommended for most devices" },
  { id: "high", label: "High", short: "96D", description: "90 head + 3 eye + 3 teeth components · more subtle identity detail" },
  { id: "studio", label: "Full", short: "253D", description: "Full GNM Head v4 identity: 170 head + 3 eye + 80 teeth" },
];

export const HEAD_TIER_DIMENSIONS = { classic: 10, balanced: 32, high: 96, studio: 253 };
const VALID_TIER_IDS = new Set(["auto", "classic", "balanced", "high", "studio"]);

export function isValidHeadTierChoice(value) {
  return VALID_TIER_IDS.has(value);
}

export function headTierOption(choice) {
  return HEAD_TIER_OPTIONS.find((option) => option.id === choice) || HEAD_TIER_OPTIONS[0];
}

export function resolveHeadTier(choice) {
  if (choice !== "auto") return VALID_TIER_IDS.has(choice) && choice !== "auto" ? choice : "balanced";
  const cores = Number(globalThis.navigator?.hardwareConcurrency) || 4;
  const memory = Number(globalThis.navigator?.deviceMemory) || 4;
  return cores < 4 || memory < 4 ? "classic" : "balanced";
}

let manifestPromise = null;
let manifest = null;
const segmentCache = new Map();
const tierCache = new Map();
let lipShapeCache = null;

export async function getHeadTierManifest() {
  if (manifest) return manifest;
  if (!manifestPromise) {
    manifestPromise = fetch(MANIFEST_URL, { cache: "force-cache" })
      .then((response) => {
        if (!response.ok) throw new Error(`GNM identity tier manifest failed (${response.status})`);
        return response.json();
      })
      .then((data) => {
        data._extraScales = new Float32Array(data.extraScales);
        data._extraJoint = new Float32Array(data.extraJointBasis);
        manifest = data;
        return data;
      })
      .catch((error) => { manifestPromise = null; throw error; });
  }
  return manifestPromise;
}

async function loadSegment(segment, vertexCount) {
  if (segmentCache.has(segment.tier)) return segmentCache.get(segment.tier);
  const response = await fetch(new URL(segment.url, ASSET_BASE).href, { cache: "force-cache" });
  if (!response.ok) throw new Error(`Could not load ${segment.tier} identity data (${response.status})`);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== segment.bytes) {
    throw new Error(`${segment.tier} identity data has ${bytes.byteLength} bytes; expected ${segment.bytes}`);
  }
  const raw = new Int16Array(bytes);
  if (raw.length !== segment.rows * vertexCount * 3) {
    throw new Error(`${segment.tier} identity row count does not match the model`);
  }
  segmentCache.set(segment.tier, raw);
  return raw;
}

/**
 * Return the cached GNM Head solver for a concrete tier. `baseUnpacked` and
 * optional `baseSolver` are the classic 10D unpack/solver created at boot.
 */
export async function ensureHeadTier(tierId, api, baseUnpacked, baseSolver = null) {
  if (tierId === "auto") throw new Error("Resolve Auto to a concrete Head identity tier first.");
  if (tierCache.has(tierId)) return tierCache.get(tierId);
  const m = await getHeadTierManifest();
  const def = m.tiers.find((tier) => tier.id === tierId);
  if (!def) throw new Error(`Unknown GNM Head identity tier: ${tierId}`);
  const dimensions = def.dimensions;
  const option = headTierOption(tierId);
  const V = baseUnpacked.numVertices;
  const J = baseUnpacked.numJoints;
  const solverDimensions = dimensions + LIP_SHAPE_COUNT;
  const raw = new Int16Array(solverDimensions * V * 3);
  raw.set(baseUnpacked.identityBasisRaw.subarray(0, Math.min(baseUnpacked.identityBasisRaw.length, 10 * V * 3)), 0);
  const scales = new Float32Array(solverDimensions);
  scales.set(baseUnpacked.identityScales.subarray(0, 10), 0);
  const joint = new Float32Array(solverDimensions * J * 3);
  joint.set(baseUnpacked.jointIdentityBasis.subarray(0, 10 * J * 3), 0);
  for (const segment of m.segments) {
    if (segment.to > dimensions) continue;
    const rows = await loadSegment(segment, V);
    raw.set(rows, segment.from * V * 3);
    scales.set(m._extraScales.subarray(segment.from - 10, segment.to - 10), segment.from);
    joint.set(
      m._extraJoint.subarray((segment.from - 10) * J * 3, (segment.to - 10) * J * 3),
      segment.from * J * 3,
    );
  }
  if (!lipShapeCache) lipShapeCache = buildLipShapeBasis(baseUnpacked);
  raw.set(lipShapeCache.rows, dimensions * V * 3);
  scales.set(lipShapeCache.scales, dimensions);
  const unpacked = {
    ...baseUnpacked,
    numIdentity: solverDimensions,
    identityBasisRaw: raw,
    identityScales: scales,
    jointIdentityBasis: joint,
  };
  const solver = new api.GNMSolver(unpacked);
  const info = {
    id: tierId, dimensions, solverDimensions, label: option.label, short: option.short,
    solver, unpacked, names: m.names.slice(0, dimensions), groups: m.groups.slice(0, dimensions),
  };
  tierCache.set(tierId, info);
  return info;
}
