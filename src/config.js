/* ============================================================================
   config.js — constants, palettes, mapping tables
   ----------------------------------------------------------------------------
   Pure data + a few helpers. No DOM, no Three.js. Everything here can be
   tuned without touching the renderer.
   ========================================================================== */

/* --- CDN dependencies (loaded as classic scripts by index.html) ---------- */
export const CDN = {
  three: "https://cdn.jsdelivr.net/npm/three@0.134.0/build/three.min.js",
  orbit: "https://cdn.jsdelivr.net/npm/three@0.134.0/examples/js/controls/OrbitControls.js",
  gltf: "https://cdn.jsdelivr.net/npm/three@0.134.0/examples/js/loaders/GLTFLoader.js",
  gnmData: "https://google.github.io/GNM/head/assets/model/gnm_data.js",
  gnmWidget: "https://google.github.io/GNM/head/assets/sec5_widget.js",
  mediapipeWasm: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm",
  mediapipeBundle: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs",
  faceModel:
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
  poseModel:
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  handModel:
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
};

/* --- ARKit-style blendshape names MediaPipe emits (52) ------------------- */
export const ARKIT = [
  "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight",
  "cheekPuff", "cheekSquintLeft", "cheekSquintRight",
  "eyeBlinkLeft", "eyeBlinkRight", "eyeLookDownLeft", "eyeLookDownRight",
  "eyeLookInLeft", "eyeLookInRight", "eyeLookOutLeft", "eyeLookOutRight",
  "eyeLookUpLeft", "eyeLookUpRight", "eyeSquintLeft", "eyeSquintRight",
  "eyeWideLeft", "eyeWideRight",
  "jawForward", "jawLeft", "jawOpen", "jawRight",
  "mouthClose", "mouthDimpleLeft", "mouthDimpleRight", "mouthFrownLeft", "mouthFrownRight",
  "mouthFunnel", "mouthLeft", "mouthLowerDownLeft", "mouthLowerDownRight",
  "mouthPressLeft", "mouthPressRight", "mouthPucker", "mouthRight",
  "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper",
  "mouthSmileLeft", "mouthSmileRight", "mouthStretchLeft", "mouthStretchRight",
  "mouthUpperUpLeft", "mouthUpperUpRight", "noseSneerLeft", "noseSneerRight", "tongueOut",
];

/* --- left/right swap for the mirrored selfie view ------------------------ */
export const LR_SWAP = {
  mouthSmileLeft: "mouthSmileRight", mouthSmileRight: "mouthSmileLeft",
  eyeWideLeft: "eyeWideRight", eyeWideRight: "eyeWideLeft",
  eyeSquintLeft: "eyeSquintRight", eyeSquintRight: "eyeSquintLeft",
  eyeBlinkLeft: "eyeBlinkRight", eyeBlinkRight: "eyeBlinkLeft",
  eyeLookInLeft: "eyeLookInRight", eyeLookInRight: "eyeLookInLeft",
  eyeLookOutLeft: "eyeLookOutRight", eyeLookOutRight: "eyeLookOutLeft",
  eyeLookUpLeft: "eyeLookUpRight", eyeLookUpRight: "eyeLookUpLeft",
  eyeLookDownLeft: "eyeLookDownRight", eyeLookDownRight: "eyeLookDownLeft",
  mouthLeft: "mouthRight", mouthRight: "mouthLeft",
  mouthFrownLeft: "mouthFrownRight", mouthFrownRight: "mouthFrownLeft",
  mouthDimpleLeft: "mouthDimpleRight", mouthDimpleRight: "mouthDimpleLeft",
  mouthStretchLeft: "mouthStretchRight", mouthStretchRight: "mouthStretchLeft",
  mouthPressLeft: "mouthPressRight", mouthPressRight: "mouthPressLeft",
  mouthLowerDownLeft: "mouthLowerDownRight", mouthLowerDownRight: "mouthLowerDownLeft",
  mouthUpperUpLeft: "mouthUpperUpRight", mouthUpperUpRight: "mouthUpperUpLeft",
  browDownLeft: "browDownRight", browDownRight: "browDownLeft",
  browOuterUpLeft: "browOuterUpRight", browOuterUpRight: "browOuterUpLeft",
  cheekSquintLeft: "cheekSquintRight", cheekSquintRight: "cheekSquintLeft",
  noseSneerLeft: "noseSneerRight", noseSneerRight: "noseSneerLeft",
};

/* --- extra morph-target aliases for third-party rigs ---------------------
   Matching first ignores case and separators, so "EyeBlinkLeft",
   "eye_blink_left" and "eyeblinkleft" all line up already. These cover the
   other common vocabularies (MetaHuman / UE / VRM / Mixamo).               */
export const MORPH_ALIASES = {
  jawOpen: ["jawopen", "jawdrop", "mouthopen", "jaw", "visemeaa", "aa"],
  mouthClose: ["mouthclose", "lipsclose"],
  mouthPucker: ["mouthpucker", "pucker", "visemeuw", "ou", "uw"],
  mouthFunnel: ["mouthfunnel", "funnelmouth", "visemeoh", "oh"],
  mouthSmileLeft: ["mouthsmileleft", "smileleft", "smilel"],
  mouthSmileRight: ["mouthsmileright", "smileright", "smiler"],
  mouthFrownLeft: ["mouthfrownleft", "frownleft"],
  mouthFrownRight: ["mouthfrownright", "frownright"],
  mouthLeft: ["mouthleft", "mouthl"],
  mouthRight: ["mouthright", "mouthr"],
  browInnerUp: ["browinnerup", "browsup", "browraise"],
  browDownLeft: ["browdownleft", "browlowerleft"],
  browDownRight: ["browdownright", "browlowerright"],
  eyeBlinkLeft: ["eyeblinkleft", "blinkleft", "eyelidcloseleft", "blinkl"],
  eyeBlinkRight: ["eyeblinkright", "blinkright", "eyelidcloseright", "blinkr"],
  eyeSquintLeft: ["eyesquintleft", "cheekraiseleft"],
  eyeSquintRight: ["eyesquintright", "cheekraiseright"],
  eyeWideLeft: ["eyewideleft", "eyewidel"],
  eyeWideRight: ["eyewideright", "eyewider"],
  noseSneerLeft: ["nosesneerleft", "sneerleft"],
  noseSneerRight: ["nosesneerright", "sneerright"],
  cheekPuff: ["cheekpuff", "puff"],
  tongueOut: ["tongueout", "tongue"],
};

/* --- GNM semantic expression table --------------------------------------
   The browser GNM bundle exposes 21 localized expression PCs:
     left_eye 0..4 | right_eye 5..9 | lower_face 10..14 | tongue 15..19 | pupils 20
   Each row is a GNM semantic expression class projected from the 383-dim
   Python model onto those 21 PCs (same classes and gains as face_mapping.py). */
export const SEMANTIC = [
  { cls: "SURPRISE", region: "mouth", drivers: [["jawOpen", 1.7]], coeffs: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1.118, 0.549, 0.058, -0.234, -0.058, 0.003, -0.015, -0.066, 0.066, -0.036, 0] },
  { cls: "HAPPY", region: "mouth", drivers: [["mouthSmileLeft", 1.0], ["mouthSmileRight", 1.0]], coeffs: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -0.234, -1.193, -0.007, -1.456, -0.580, -0.029, -0.023, 0.251, -0.345, -0.183, 0] },
  { cls: "PUCKER", region: "mouth", drivers: [["mouthPucker", 1.5]], coeffs: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.639, 1.517, 0.135, -1.132, -0.174, -0.033, -0.003, 0.175, -0.145, -0.068, 0] },
  { cls: "FUNNELER", region: "mouth", drivers: [["mouthFunnel", 1.3]], coeffs: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -0.153, 1.695, 0.176, -1.087, 0.211, -0.053, -0.058, 0.191, -0.008, -0.077, 0] },
  { cls: "MOUTH_LEFT", region: "mouth", drivers: [["mouthLeft", 1.5]], coeffs: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.248, 0.049, 3.668, -1.052, 1.016, 0.131, 0.027, -0.338, 0.027, -0.533, 0] },
  { cls: "MOUTH_RIGHT", region: "mouth", drivers: [["mouthRight", 1.5]], coeffs: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.298, 0.601, -3.712, -0.726, 0.291, 0.040, 0.011, -0.104, 0.140, 0.219, 0] },
  { cls: "CORNERS_DOWN", region: "mouth", drivers: [["mouthFrownLeft", 1.0], ["mouthFrownRight", 1.0]], coeffs: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -0.204, -0.362, 0.035, 0.589, -0.667, -0.034, -0.028, 0.214, -0.012, -0.033, 0] },
  { cls: "BLOW", region: "mouth", drivers: [["cheekPuff", 1.3]], coeffs: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1.269, 0.994, 0.030, -0.988, -0.589, -0.072, -0.009, 0.176, -0.140, -0.027, 0] },
  { cls: "EYE_SURPRISE", region: "eye", drivers: [["browInnerUp", 0.8], ["eyeWideLeft", 0.5], ["eyeWideRight", 0.5]], coeffs: [0.581, -0.433, 0.260, 0.245, -0.114, 0.490, -0.333, 0.087, 0.252, -0.103, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cls: "SQUINT", region: "eye", drivers: [["eyeSquintLeft", 0.7], ["eyeSquintRight", 0.7]], coeffs: [-1.568, -0.662, 0.855, 0.755, -0.079, -1.573, -0.584, 0.614, 0.701, -0.236, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cls: "WINK_LEFT", region: "eyeL", drivers: [["eyeBlinkLeft", 1.4]], coeffs: [-1.768, -1.266, 0.997, 1.192, 0.925, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cls: "WINK_RIGHT", region: "eyeR", drivers: [["eyeBlinkRight", 1.4]], coeffs: [0, 0, 0, 0, 0, -1.774, -1.140, 0.916, 1.135, 0.747, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
];

/* --- 24 GNM identities sampled from GNM's IdentitySampler ----------------
   (gender x ethnicity), 10 identity PCs each: 5 head, 3 teeth, 2 eyeballs. */
export const IDENTITIES = [
  [-0.43, -0.61, -0.25, -0.28, 0.61, 0, 0, 0, 0, 0],
  [-0.20, -0.81, 0.02, -0.81, -1.05, 0, 0, 0, 0, 0],
  [-0.14, 0.07, 0.41, 1.02, -0.25, 0, 0, 0, 0, 0],
  [-1.07, 0.00, -0.71, -0.50, -0.50, 0, 0, 0, 0, 0],
  [-0.25, 0.33, 0.32, -2.45, -0.05, 0, 0, 0, 0, 0],
  [-0.16, -0.27, -0.43, -0.07, -0.56, 0, 0, 0, 0, 0],
  [-1.29, 0.05, -0.01, -0.88, 0.47, 0, 0, 0, 0, 0],
  [-0.29, 0.47, -0.39, -1.17, 0.04, 0, 0, 0, 0, 0],
  [-1.16, 0.96, -0.62, -1.43, -0.28, 0, 0, 0, 0, 0],
  [-1.10, 0.81, 0.31, -1.58, -1.08, 0, 0, 0, 0, 0],
  [-0.97, 0.72, -0.53, 0.23, 0.46, 0, 0, 0, 0, 0],
  [-0.47, 0.72, -0.24, -0.40, -0.20, 0, 0, 0, 0, 0],
  [-0.20, 0.09, -0.34, -0.49, -0.31, 0, 0, 0, 0, 0],
  [-0.25, 0.22, 0.60, -0.39, -0.47, 0, 0, 0, 0, 0],
  [-0.49, 1.18, -0.40, -0.55, 0.10, 0, 0, 0, 0, 0],
  [-0.76, 0.29, -0.23, -0.34, 1.46, 0, 0, 0, 0, 0],
  [-0.32, 0.68, -0.54, -1.05, 0.65, 0, 0, 0, 0, 0],
  [-0.63, -0.06, -0.25, -0.23, 0.95, 0, 0, 0, 0, 0],
  [-0.08, 0.30, -0.43, -0.97, -0.56, 0, 0, 0, 0, 0],
  [-0.43, 0.52, -0.32, -0.75, 0.30, 0, 0, 0, 0, 0],
  [-1.86, 0.23, -1.10, -1.47, -0.57, 0, 0, 0, 0, 0],
  [1.19, 0.14, -0.52, -1.85, 0.57, 0, 0, 0, 0, 0],
  [0.19, 0.85, -1.68, 0.04, -0.85, 0, 0, 0, 0, 0],
  [-1.64, 1.45, 0.07, -0.78, 0.06, 0, 0, 0, 0, 0],
];

/* --- identity sliders: 10 PCs, labelled by the region they deform -------- */
export const IDENTITY_CHANNELS = [
  { i: 0, label: "Head shape 1", hint: "face height, eye line" },
  { i: 1, label: "Head shape 2", hint: "width and depth" },
  { i: 2, label: "Head shape 3", hint: "profile, nose bridge" },
  { i: 3, label: "Head shape 4", hint: "jaw and chin" },
  { i: 4, label: "Head shape 5", hint: "cheeks and brow" },
  { i: 5, label: "Teeth 1", hint: "dental arch width" },
  { i: 6, label: "Teeth 2", hint: "bite depth" },
  { i: 7, label: "Teeth 3", hint: "tooth size" },
  { i: 8, label: "Eye shape 1", hint: "eye spacing" },
  { i: 9, label: "Eye shape 2", hint: "eye size" },
];

/* --- look presets -------------------------------------------------------- */
export const DEFAULT_LOOK = {
  style: "skin",          // "skin" | "clay" | "edge"
  skin: "#e2a887",
  lips: "#b15f5a",
  iris: "#4b3226",
  sclera: "#f2efe7",
  teeth: "#f6f1e6",
  gums: "#b8767c",
  tongue: "#a8565c",
  roughness: 0.62,
  detail: true,           // procedural skin grain on the GNM head
};

export const SKIN_TONES = [
  { name: "Porcelain", skin: "#f5ddd0", lips: "#c9857f" },
  { name: "Fair", skin: "#eec3ab", lips: "#bd726d" },
  { name: "Warm", skin: "#e2a887", lips: "#b15f5a" },
  { name: "Tan", skin: "#c98a63", lips: "#a2504b" },
  { name: "Olive", skin: "#b07c4c", lips: "#8c4743" },
  { name: "Brown", skin: "#8d5d3a", lips: "#753a37" },
  { name: "Deep", skin: "#63402a", lips: "#552b2a" },
];

export const EYE_COLORS = [
  { name: "Brown", iris: "#4b3226" },
  { name: "Blue", iris: "#4f7ea8" },
  { name: "Green", iris: "#3f6f58" },
  { name: "Hazel", iris: "#7a5b33" },
  { name: "Grey", iris: "#6f7d8c" },
  { name: "Violet", iris: "#6d5786" },
];

export const LIP_COLORS = ["#b15f5a", "#c07873", "#a8504c", "#8f3f43", "#c78a86", "#7a3a3c"];

/* --- curated GNM faces: identity index + look ---------------------------- */
export const FACE_PRESETS = [
  { id: "f1", name: "Mara", thumb: "assets/thumbs/f1.jpg", identity: 0, look: { skin: "#e2a887", lips: "#b15f5a", iris: "#4b3226" } },
  { id: "f2", name: "Ines", thumb: "assets/thumbs/f2.jpg", identity: 3, look: { skin: "#f5ddd0", lips: "#c9857f", iris: "#4f7ea8" } },
  { id: "f3", name: "Kai", thumb: "assets/thumbs/f3.jpg", identity: 5, look: { skin: "#c98a63", lips: "#a2504b", iris: "#3f6f58" } },
  { id: "f4", name: "Noor", thumb: "assets/thumbs/f4.jpg", identity: 9, look: { skin: "#b07c4c", lips: "#8c4743", iris: "#4b3226" } },
  { id: "f5", name: "Tomas", thumb: "assets/thumbs/f5.jpg", identity: 16, look: { skin: "#eec3ab", lips: "#bd726d", iris: "#6f7d8c" } },
  { id: "f6", name: "Adaeze", thumb: "assets/thumbs/f6.jpg", identity: 20, look: { skin: "#8d5d3a", lips: "#753a37", iris: "#4b3226" } },
];

/* --- small helpers ------------------------------------------------------- */
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const round2 = (v) => Math.round(v * 100) / 100;

/** Mirror-aware blendshape read (selfie view). */
export function readShape(bs, name, mirror) {
  if (!mirror) return bs[name] || 0;
  return bs[LR_SWAP[name] || name] || 0;
}

/** 52 MediaPipe blendshapes -> GNM's 21 localized expression PCs. */
export function gnmExpression(bs, mirror, gain, out = new Float32Array(21)) {
  out.fill(0);
  for (const row of SEMANTIC) {
    let w = 0;
    for (const [name, g] of row.drivers) w += g * readShape(bs, name, mirror);
    if (w <= 1e-4) continue;
    if (w > 1.5) w = 1.5;
    for (let i = 0; i < 21; i++) out[i] += w * row.coeffs[i];
  }
  for (let i = 0; i < 21; i++) out[i] = clamp(out[i] * gain, -3, 3);
  return out;
}

/** Mirror-corrected copy of the 52 blendshapes, ready to drive morph targets. */
export function arkitMap(bs, mirror, out = Object.create(null)) {
  for (const name of ARKIT) out[name] = clamp01(readShape(bs, name, mirror));
  return out;
}
