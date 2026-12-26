/**
 * Approximate GNM Head identity suggestions from one photographed face.
 *
 * The landmark indices, damped face-proportion scores and seven macro weights
 * are adapted from the local gnm_v4 GNM Studio webcam scanner
 * (js/webcam-scan.js + js/character.js). They are a styling aid only — not
 * biometric identification and not a faithful 3D reconstruction. A single 2D
 * photo cannot recover full identity; lens, lighting, angle and expression all
 * affect the measured ratios.
 */

const LANDMARK = {
  forehead: 10,
  chin: 152,
  faceLeft: 234,
  faceRight: 454,
  jawLeft: 172,
  jawRight: 397,
  eyeLeftOuter: 33,
  eyeLeftInner: 133,
  eyeRightInner: 362,
  eyeRightOuter: 263,
  eyeLeftContour: [33, 7, 163, 144, 145, 153, 154, 155, 133],
  eyeRightContour: [362, 382, 381, 380, 374, 373, 390, 249, 263],
  cheekLeft: 50,
  cheekRight: 280,
  noseBridge: 168,
  noseTip: 1,
  noseLeft: 98,
  noseRight: 327,
};

export const PHOTO_MACRO_SCALE = 0.68;
export const PHOTO_IDENTITY_LIMIT = 2.6;

export const PHOTO_MACROS = [
  { id: "faceLength", label: "Face length", weights: [0.92, 0, 0.16, 0.10, 0, 0, 0, 0, 0, 0] },
  { id: "faceWidth", label: "Face width", weights: [0, 1, 0, 0.16, 0.14, 0, 0, 0, 0, 0] },
  { id: "jawChin", label: "Jaw & chin", weights: [0.06, 0, 0.10, 1, 0.14, 0, 0, 0, 0, 0] },
  { id: "cheeks", label: "Cheeks & brow", weights: [0, 0.16, 0, 0.10, 1, 0, 0, 0, 0, 0] },
  { id: "noseProfile", label: "Nose & profile", weights: [0.12, 0, 1, 0, 0.14, 0, 0, 0, 0, 0] },
  { id: "eyeSpacing", label: "Eye spacing", weights: [0, 0.10, 0, 0, 0, 0, 0, 0, 1, 0.12] },
  { id: "eyeSize", label: "Eye size", weights: [0, 0, 0, 0, 0.10, 0, 0, 0, 0.14, 1] },
];

// Pivots / half-widths measured against upstream GNM example portraits and
// typical 478-landmark face proportions in the local GNM Studio scanner.
export const PHOTO_FACE_FIT = {
  faceLength: { pivot: 2.75, half: 0.34 },
  faceWidth: { pivot: 2.10, half: 0.22 },
  jawChin: { pivot: 0.785, half: 0.065 },
  cheeks: { pivot: 0.737, half: 0.060 },
  noseProfile: { pivot: 0.255, half: 0.075 },
  eyeSpacing: { pivot: 0.470, half: 0.055 },
  eyeSize: { pivot: 0.155, half: 0.050 },
};

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function faceMetrics(landmarks, width = 1, height = 1) {
  if (!landmarks || landmarks.length < 455) return null;
  const needed = [
    LANDMARK.forehead, LANDMARK.chin, LANDMARK.faceLeft, LANDMARK.faceRight,
    LANDMARK.jawLeft, LANDMARK.jawRight, LANDMARK.eyeLeftOuter, LANDMARK.eyeLeftInner,
    LANDMARK.eyeRightInner, LANDMARK.eyeRightOuter, LANDMARK.cheekLeft, LANDMARK.cheekRight,
    LANDMARK.noseBridge, LANDMARK.noseTip, LANDMARK.noseLeft, LANDMARK.noseRight,
  ];
  for (const i of needed) {
    if (!landmarks[i] || !Number.isFinite(landmarks[i].x) || !Number.isFinite(landmarks[i].y)) return null;
  }
  const at = (i) => [landmarks[i].x * width, landmarks[i].y * height];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const extent = (ids, axis) => {
    const values = ids.map((i) => (axis === 0 ? landmarks[i].x * width : landmarks[i].y * height));
    return Math.max(...values) - Math.min(...values);
  };

  const faceLength = dist(at(LANDMARK.forehead), at(LANDMARK.chin));
  const faceWidth = dist(at(LANDMARK.faceLeft), at(LANDMARK.faceRight));
  const jawWidth = dist(at(LANDMARK.jawLeft), at(LANDMARK.jawRight));
  if (faceLength < 1 || faceWidth < 1) return null;

  const eyeLeftCenter = mid(at(LANDMARK.eyeLeftOuter), at(LANDMARK.eyeLeftInner));
  const eyeRightCenter = mid(at(LANDMARK.eyeRightOuter), at(LANDMARK.eyeRightInner));
  const interEye = dist(eyeLeftCenter, eyeRightCenter);
  if (interEye < 1) return null;

  const eyeWidth = (dist(at(LANDMARK.eyeLeftOuter), at(LANDMARK.eyeLeftInner))
    + dist(at(LANDMARK.eyeRightOuter), at(LANDMARK.eyeRightInner))) / 2;
  const eyeHeight = (extent(LANDMARK.eyeLeftContour, 1) + extent(LANDMARK.eyeRightContour, 1)) / 2;
  const noseLength = dist(at(LANDMARK.noseBridge), at(LANDMARK.noseTip));
  const noseWidth = dist(at(LANDMARK.noseLeft), at(LANDMARK.noseRight));
  const cheekWidth = dist(at(LANDMARK.cheekLeft), at(LANDMARK.cheekRight));

  return {
    faceLength, faceWidth, jawWidth, interEye, eyeWidth, eyeHeight,
    noseLength, noseWidth, cheekWidth,
    faceLengthRatio: faceLength / interEye,
    faceWidthRatio: faceWidth / interEye,
    jawRatio: jawWidth / faceWidth,
    cheekRatio: cheekWidth / faceWidth,
    noseRatio: 0.62 * (noseLength / faceLength) + 0.38 * (noseWidth / faceWidth),
    eyeSpacingRatio: interEye / faceWidth,
    eyeSizeRatio: 0.68 * (eyeWidth / faceWidth) + 0.32 * (eyeHeight / faceWidth),
  };
}

function dampedScore(value, pivot, half) {
  if (!Number.isFinite(value) || !Number.isFinite(pivot) || !Number.isFinite(half) || half <= 0) return 0;
  return clamp((value - pivot) / half, -1, 1) * PHOTO_MACRO_SCALE;
}

export function faceMacrosFromMetrics(metrics) {
  const values = {
    faceLength: metrics?.faceLengthRatio,
    faceWidth: metrics?.faceWidthRatio,
    jawChin: metrics?.jawRatio,
    cheeks: metrics?.cheekRatio,
    noseProfile: metrics?.noseRatio,
    eyeSpacing: metrics?.eyeSpacingRatio,
    eyeSize: metrics?.eyeSizeRatio,
  };
  const out = {};
  for (const macro of PHOTO_MACROS) {
    const fit = PHOTO_FACE_FIT[macro.id];
    out[macro.id] = fit ? dampedScore(values[macro.id], fit.pivot, fit.half) : 0;
  }
  return out;
}

const dot = (a, b) => a.reduce((sum, value, i) => sum + value * (b[i] || 0), 0);

function normalizeCore(identity) {
  const out = new Array(10).fill(0);
  for (let i = 0; i < 10; i++) {
    const value = Number(identity[i]) || 0;
    out[i] = Math.round(clamp(value, -PHOTO_IDENTITY_LIMIT, PHOTO_IDENTITY_LIMIT) * 1000) / 1000;
  }
  return out;
}

function readFaceMacro(identity, macro) {
  const denominator = dot(macro.weights, macro.weights) || 1;
  return clamp(dot(identity, macro.weights) / denominator, -1, 1);
}

/** Move one macro axis to target [-1..1], preserving orthogonal components. */
export function setFaceMacro(identity, macro, target) {
  const current = readFaceMacro(identity, macro);
  const delta = clamp(Number(target) || 0, -1, 1) - current;
  return normalizeCore(identity.map((value, i) => value + delta * macro.weights[i]));
}

export function identityFromFaceMacros(macros) {
  let identity = new Array(10).fill(0);
  for (const macro of PHOTO_MACROS) identity = setFaceMacro(identity, macro, macros[macro.id] || 0);
  return identity;
}

/** One-call suggestion: landmarks → metrics → damped macros → 10D GNM Head identity. */
export function suggestIdentityFromLandmarks(landmarks, width = 1, height = 1) {
  const metrics = faceMetrics(landmarks, width, height);
  if (!metrics) return null;
  const macros = faceMacrosFromMetrics(metrics);
  return { metrics, macros, identity: identityFromFaceMacros(macros) };
}
