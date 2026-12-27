import { HeadPose, eulerFromMatrix } from "./src/pose.js";
import { HeadBodyDriver } from "./src/head-body-driver.js";
import { gnmExpression } from "./src/config.js";
import { applyBodyPose, idleValues } from "./src/bodyMotion.js";
import { BodyTracker, retargetBody } from "./src/body-tracker.js";
import { LOOK, paintHeadSkin, paintBodySkin } from "./src/gnm-look.js";
import { DEFAULT_LASH_OPTIONS, LASH_STYLE_OPTIONS, createHeadLashRig } from "./src/gnm-lashes.js";
import { DEFAULT_BROW_OPTIONS, BROW_STYLE_OPTIONS, createHeadBrowRig } from "./src/gnm-brows.js";
import { DEFAULT_HAIR, HAIR_STYLES, createHairRig } from "./src/hair.js";
import { buildHairContext } from "./src/gnm-hair-context.js";
import { FACE_SYNC, PARAM_COUNTS, parameterDefinition, parameterGroupsFor, registerHeadTierDefinitions } from "./src/gnm-params.js";
import { PHOTO_MACRO_SCALE, PHOTO_MACROS, suggestIdentityFromLandmarks } from "./src/photo-identity.js";
import {
  HEAD_TIER_DIMENSIONS, HEAD_TIER_OPTIONS, ensureHeadTier, getHeadTierManifest,
  headTierOption, isValidHeadTierChoice, resolveHeadTier,
} from "./src/gnm-head-tiers.js";

const $ = (selector) => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const DEMEANOR = { expressiveness: 0.55, liveliness: 0.4 };
const HEAD_FROM_BODY = [0, 1, 2, 3, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 20];
const bodyExpressionGain = (index) => (index < 8 ? 0.68 : index < 13 ? 0.50 : 0.58);
const BG_CYCLE = ["#000000", "#00b140", "transparent", "#081426"];
const BLUE_DISPLAY = "#1c67ff";
const SHOTS = {
  "0": { label: "Front", yaw: 0, elevation: 0 },
  "1": { label: "Left ¾", yaw: -30, elevation: 0 },
  "2": { label: "Left profile", yaw: -80, elevation: 0 },
  "3": { label: "Back-left ¾", yaw: -145, elevation: 8 },
  "4": { label: "Back", yaw: 180, elevation: 0 },
  "5": { label: "Back-right ¾", yaw: 145, elevation: 8 },
  "6": { label: "Right profile", yaw: 80, elevation: 0 },
  "7": { label: "Right ¾", yaw: 30, elevation: 0 },
  "8": { label: "High ¾", yaw: -28, elevation: 22 },
  "9": { label: "Low ¾", yaw: 28, elevation: -14 },
};
const LAYOUTS = ["both", "face", "body"];
const LAYOUT_LABELS = { both: "Both", face: "Face", body: "Body" };
function initialViewState() {
  const view = params.get("view");
  if (view === "both" || view === "face" || view === "body") return { shot: "0", layout: view };
  const layout = params.get("layout");
  return {
    shot: view !== null && /^[0-9]$/.test(view) && SHOTS[view] ? view : "0",
    layout: LAYOUTS.includes(layout) ? layout : "both",
  };
}
const initialState = initialViewState();
const initialHeadTier = isValidHeadTierChoice(params.get("tier")) ? params.get("tier") : "auto";

const state = {
  shot: initialState.shot,
  layout: initialState.layout,
  look: params.get("look") === "skin" || params.get("skin") === "1" ? "skin" : "blue",
  clean: params.get("clean") === "1",
  autostart: params.get("autostart") === "1",
  mirror: params.get("mirror") !== "0",
  gestures: params.get("gestures") !== "0",
  lashes: params.get("lashes") !== "0",
  lashLength: DEFAULT_LASH_OPTIONS.length,
  lashStyle: DEFAULT_LASH_OPTIONS.style,
  lashDensity: DEFAULT_LASH_OPTIONS.density,
  lashLower: DEFAULT_LASH_OPTIONS.lower,
  lashArc: DEFAULT_LASH_OPTIONS.arc,
  browLength: DEFAULT_BROW_OPTIONS.length,
  browStyle: DEFAULT_BROW_OPTIONS.style,
  browDensity: DEFAULT_BROW_OPTIONS.density,
  browScaleX: DEFAULT_BROW_OPTIONS.scaleX,
  browScaleY: DEFAULT_BROW_OPTIONS.scaleY,
  browAngle: DEFAULT_BROW_OPTIONS.angle,
  lipColor: LOOK.lips,
  lipFinish: "matte",
  lipWidth: 0,
  lipUpper: 0,
  lipLower: 0,
  lipPout: 0,
  hairStyle: DEFAULT_HAIR.styleId,
  hairColor: DEFAULT_HAIR.color,
  groomOpen: false,
  groomTab: "lashes",
  cameraOn: false,
  starting: false,
  trackerReady: false,
  trackerError: null,
  bodyTrackerReady: false,
  bodyTrackerError: null,
  bodyTracked: null,
  modelsReady: false,
  fatal: null,
  hasFace: false,
  cameraError: null,
  stream: null,
  bg: "#000000",
  bgHex: 0,
  bgAlpha: 1,
  faceEma: new Float32Array(21),
  headOffsets: null,
  poseDeg: [0, 0, 0],
  debugOverride: null,
  debugBodyOverride: null,
  overrideActive: false,
  lastVideoTime: -1,
  fps: 0,
  lastDetectAt: 0,
  settingsOpen: false,
  settingsTab: "head",
  compareReset: false,
  headTier: initialHeadTier,
  headTierResolved: "classic",
  headTierDimensions: PARAM_COUNTS.head.identity,
  headTierChanging: false,
  headTierManifest: null,
  headTierError: null,
  headIdentity: new Float32Array(HEAD_TIER_DIMENSIONS.studio),
  bodyIdentity: new Float32Array(PARAM_COUNTS.body.identity),
  headExpressionBias: new Float32Array(PARAM_COUNTS.head.expression),
  bodyExpressionBias: new Float32Array(PARAM_COUNTS.body.expression),
};

const ZERO_BODY_IDENTITY = new Float32Array(PARAM_COUNTS.body.identity);
const ZERO_HEAD_IDENTITY = new Float32Array(HEAD_TIER_DIMENSIONS.studio);

if (state.clean) document.body.classList.add("clean");

const canvas = $("#stage");
const video = $("#cam-video");
const scenes = { body: new THREE.Scene(), face: new THREE.Scene() };
const models = { body: null, face: null };
const bodyCamera = new THREE.PerspectiveCamera(31, 1, 0.05, 30);
const faceCamera = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
const targetExpression = new Float32Array(21);
let renderer = null;
let blueMaterial = null;
let skinMaterial = null;
let trackerLandmarker = null;
let trackerPromise = null;
let trackerRuntimePromise = null;
let bodyTracker = null;
let bodyTrackerPromise = null;
let photoLandmarker = null;
let photoLandmarkerPromise = null;
let photoCanvas = null;
const photoState = { token: 0, previewUrl: null, suggestion: null };
let headTierLoadToken = 0;
let headBodyDriver = new HeadBodyDriver();
const headPose = new HeadPose({ smooth: 0.45, maxDeg: 55 });
headPose.set(state.mirror);

const FITS = {
  body: { center: new THREE.Vector3(-0.001, 0.854, 0.023), halfW: 0.665, halfD: 0.2, halfH: 0.86 },
  face: { center: new THREE.Vector3(0, 0.296, 0.04), halfW: 0.108, halfD: 0.12, halfH: 0.11 },
};
// Face-only is a full-screen close-up; pull it back ~22% so it does not crowd the screen.
const FACE_ONLY_ZOOM = 1.22;
const FACE_ONLY_FIT = {
  center: FITS.face.center,
  halfW: FITS.face.halfW * FACE_ONLY_ZOOM,
  halfD: FITS.face.halfD * FACE_ONLY_ZOOM,
  halfH: FITS.face.halfH * FACE_ONLY_ZOOM,
};

let nextSolveAt = 0;
let lastFpsAt = performance.now();
let fpsFrames = 0;
let debugSnapshot = null;
let viewportCache = { key: "", views: [] };

function setStatus(text, kind = "") {
  const el = $("#status");
  if (!el) return;
  if (el.textContent === text && el.className === kind) return;
  el.textContent = text;
  el.className = kind;
  el.title = text;
  el.setAttribute("aria-label", text);
}

function refreshTrackingStatus() {
  if (!state.cameraOn) return;
  const face = state.trackerError
    ? "face unavailable"
    : state.trackerReady ? (state.hasFace ? "face tracking" : "face searching") : "face loading";
  const body = state.bodyTrackerError
    ? "arms/hands unavailable"
    : state.bodyTrackerReady ? (state.bodyTracked ? "arms/hands tracking" : "arms/hands searching") : "arms/hands loading";
  setStatus(`Camera live · ${face} · ${body}`, state.trackerError || state.bodyTrackerError ? "error" : "live");
}

function setLoadingDetail(text) {
  const el = $("#loading-detail");
  if (el) el.textContent = text;
}

function showFatal(error) {
  const message = String(error?.message || error);
  console.error("GNM Essence failed:", error);
  state.fatal = message;
  document.body.classList.add("loading");
  $("#loading-title").textContent = "The blue-mesh viewer could not start";
  $("#loading-detail").textContent = message;
  setStatus("Startup error", "error");
}

function normalizeColor(raw) {
  if (raw === "transparent") return { css: "transparent", hex: 0, alpha: 0, transparent: true };
  let hex = String(raw || "").trim().replace(/^#/, "");
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(hex)) hex = "000000";
  return { css: `#${hex.toLowerCase()}`, hex: parseInt(hex, 16), alpha: 1, transparent: false };
}

function setBackground(raw) {
  const bg = normalizeColor(raw);
  state.bg = bg.css;
  state.bgHex = bg.hex;
  state.bgAlpha = bg.alpha;
  document.body.classList.toggle("bg-transparent", bg.transparent);
  document.documentElement.style.setProperty("--bg", bg.css);
  if (renderer) renderer.setClearColor(bg.hex, bg.alpha);
}

function cycleBackground() {
  const current = state.bg === "transparent" ? "transparent" : state.bg;
  const index = BG_CYCLE.indexOf(current);
  setBackground(BG_CYCLE[(index + 1) % BG_CYCLE.length]);
  const url = new URL(location.href);
  url.searchParams.set("bg", state.bg);
  history.replaceState(null, "", url.href);
}

function setClean(on) {
  state.clean = !!on;
  if (state.clean && state.settingsOpen) setSettingsOpen(false);
  if (state.clean) hidePhotoPanel();
  document.body.classList.toggle("clean", state.clean);
  const url = new URL(location.href);
  if (state.clean) url.searchParams.set("clean", "1"); else url.searchParams.delete("clean");
  history.replaceState(null, "", url.href);
}

function setShot(shot, updateUrl = true) {
  if (!SHOTS[shot]) return;
  state.shot = shot;
  const select = $("#angle-select");
  if (select) select.value = shot;
  if (updateUrl) {
    const url = new URL(location.href);
    url.searchParams.set("view", shot);
    history.replaceState(null, "", url.href);
  }
}

function setLayout(layout, updateUrl = true) {
  if (!LAYOUTS.includes(layout)) return;
  state.layout = layout;
  const button = $("#layout-btn");
  if (button) button.textContent = LAYOUT_LABELS[layout];
  if (updateUrl) {
    const url = new URL(location.href);
    if (layout === "both") url.searchParams.delete("layout");
    else url.searchParams.set("layout", layout);
    history.replaceState(null, "", url.href);
  }
}

function cycleLayout() {
  setLayout(LAYOUTS[(LAYOUTS.indexOf(state.layout) + 1) % LAYOUTS.length]);
}

/** Legacy string helper: both / face / body now select the layout. */
function setMode(mode, updateUrl = true) {
  if (LAYOUTS.includes(mode)) setLayout(mode, updateUrl);
}

function setLook(look, updateUrl = true) {
  state.look = look === "skin" ? "skin" : "blue";
  const button = $("#look-btn");
  if (button) {
    button.setAttribute("aria-pressed", state.look === "skin" ? "true" : "false");
    button.textContent = state.look === "skin" ? "Blue" : "Skin";
  }
  if (updateUrl) {
    const url = new URL(location.href);
    if (state.look === "skin") url.searchParams.set("look", "skin");
    else url.searchParams.delete("look");
    history.replaceState(null, "", url.href);
  }
  applyLook();
}

function toggleLook() { setLook(state.look === "skin" ? "blue" : "skin"); }

function updateLashVisibility() {
  const skin = state.look === "skin";
  const visible = skin && state.lashes;
  for (const model of Object.values(models)) {
    if (model?.lashes) model.lashes.mesh.visible = visible;
    if (model?.brows) model.brows.mesh.visible = skin;
    if (model?.hair) model.hair.group.visible = skin;
  }
  if (!skin && state.groomOpen) setGroomOpen(false);
}

function setLashes(on, updateUrl = true) {
  state.lashes = !!on;
  if (updateUrl) {
    const url = new URL(location.href);
    if (state.lashes) url.searchParams.delete("lashes");
    else url.searchParams.set("lashes", "0");
    history.replaceState(null, "", url.href);
  }
  updateLashVisibility();
}

function lashOptions() {
  return { length: state.lashLength, style: state.lashStyle, density: state.lashDensity, lower: state.lashLower, arc: state.lashArc };
}

function browOptions() {
  return {
    length: state.browLength, style: state.browStyle, density: state.browDensity,
    scaleX: state.browScaleX, scaleY: state.browScaleY, angle: state.browAngle,
  };
}

function browPaintOptions() {
  return { scaleX: state.browScaleX, scaleY: state.browScaleY, angle: state.browAngle };
}

function lipOptions() {
  return { color: state.lipColor, finish: state.lipFinish, width: state.lipWidth, upper: state.lipUpper, lower: state.lipLower, pout: state.lipPout };
}

function hairOptions() {
  return { styleId: state.hairStyle, color: state.hairColor };
}

function updateHairRig() {
  const rig = models.face?.hair;
  if (!rig) return;
  rig.setHair(hairOptions());
  nextSolveAt = 0;
}

function lipPaintOptions() {
  return { color: state.lipColor, finish: state.lipFinish };
}

function refreshHeadBrowPaint() {
  const model = models.face;
  if (!model) return;
  paintHeadSkin(model.unpacked, model.colors.array, { brow: browPaintOptions(), lip: lipPaintOptions() });
  model.colors.needsUpdate = true;
}

function refreshLipPaint() {
  refreshHeadBrowPaint();
  const model = models.body;
  if (!model?.raw) return;
  paintBodySkin(model.raw, model.solver, model.colors.array, { lip: lipPaintOptions() });
  model.colors.needsUpdate = true;
}

function updateGroomRigs() {
  if (models.face?.lashes) models.face.lashes.setOptions(lashOptions());
  if (models.face?.brows) models.face.brows.setOptions(browOptions());
}

function syncGroomControls() {
  const setValue = (id, value) => { const input = $(`#${id}`); if (input) input.value = String(value); };
  const setChecked = (id, value) => { const input = $(`#${id}`); if (input) input.checked = !!value; };
  const setText = (id, value) => { const output = $(`#${id}`); if (output) output.textContent = String(value); };
  setValue("lash-length", state.lashLength); setText("lash-length-out", state.lashLength.toFixed(2));
  setValue("lash-arc", state.lashArc); setText("lash-arc-out", state.lashArc.toFixed(2));
  setValue("lash-style", state.lashStyle);
  setValue("lash-density", state.lashDensity); setText("lash-density-out", state.lashDensity);
  setChecked("lash-lower", state.lashLower);
  setValue("brow-length", state.browLength); setText("brow-length-out", state.browLength.toFixed(2));
  setValue("brow-style", state.browStyle);
  setValue("brow-density", state.browDensity); setText("brow-density-out", state.browDensity);
  setValue("brow-width", state.browScaleX); setText("brow-width-out", state.browScaleX.toFixed(2));
  setValue("brow-height", state.browScaleY); setText("brow-height-out", state.browScaleY.toFixed(2));
  setValue("lip-color", state.lipColor); setText("lip-color-out", state.lipColor);
  setValue("lip-finish", state.lipFinish);
  setValue("lip-width", state.lipWidth); setText("lip-width-out", state.lipWidth.toFixed(2));
  setValue("lip-upper", state.lipUpper); setText("lip-upper-out", state.lipUpper.toFixed(2));
  setValue("lip-lower", state.lipLower); setText("lip-lower-out", state.lipLower.toFixed(2));
  setValue("lip-pout", state.lipPout); setText("lip-pout-out", state.lipPout.toFixed(2));
  setValue("hair-style", state.hairStyle);
  setValue("hair-color", state.hairColor); setText("hair-color-out", state.hairColor);
  setValue("brow-angle", state.browAngle); setText("brow-angle-out", `${state.browAngle}°`);
  for (const tab of document.querySelectorAll("[data-groom-tab]")) {
    tab.setAttribute("aria-selected", tab.dataset.groomTab === state.groomTab ? "true" : "false");
  }
  for (const pane of document.querySelectorAll("[data-groom-pane]")) {
    pane.hidden = pane.dataset.groomPane !== state.groomTab;
  }
}

function setGroomTab(tab) {
  if (tab !== "lashes" && tab !== "brows" && tab !== "lips" && tab !== "hair") return;
  state.groomTab = tab;
  syncGroomControls();
}

function setGroomOpen(open) {
  const next = !!open;
  if (next && state.look !== "skin") setLook("skin");
  if (next && state.settingsOpen) setSettingsOpen(false);
  state.groomOpen = next;
  const popover = $("#groom-popover");
  const button = $("#groom-btn");
  if (popover) popover.hidden = !next;
  if (button) button.setAttribute("aria-expanded", next ? "true" : "false");
  if (next) syncGroomControls();
}

function applyGroomControl(input) {
  if (!input?.id) return;
  const number = Number(input.value);
  switch (input.id) {
    case "lash-length": state.lashLength = Math.max(0.5, Math.min(1.6, number)); break;
    case "lash-arc": state.lashArc = Math.max(0.2, Math.min(1.5, number)); break;
    case "lash-style": state.lashStyle = LASH_STYLE_OPTIONS.some((option) => option.id === input.value) ? input.value : "natural"; break;
    case "lash-density": state.lashDensity = Math.max(10, Math.min(80, Math.round(number))); break;
    case "lash-lower": state.lashLower = !!input.checked; break;
    case "brow-length": state.browLength = Math.max(0.5, Math.min(1.6, number)); break;
    case "brow-style": state.browStyle = BROW_STYLE_OPTIONS.some((option) => option.id === input.value) ? input.value : "natural"; break;
    case "brow-density": state.browDensity = Math.max(0, Math.min(180, Math.round(number))); break;
    case "brow-width": state.browScaleX = Math.max(0.7, Math.min(1.3, number)); break;
    case "brow-height": state.browScaleY = Math.max(0.7, Math.min(1.3, number)); break;
    case "brow-angle": state.browAngle = Math.max(-20, Math.min(20, Math.round(number))); break;
    case "lip-color":
      if (/^#[0-9a-f]{6}$/i.test(input.value)) state.lipColor = input.value.toLowerCase();
      break;
    case "lip-finish": state.lipFinish = ["matte", "satin", "gloss"].includes(input.value) ? input.value : "matte"; break;
    case "lip-width": state.lipWidth = Math.max(-1, Math.min(1, number)); break;
    case "lip-upper": state.lipUpper = Math.max(-1, Math.min(1, number)); break;
    case "lip-lower": state.lipLower = Math.max(-1, Math.min(1, number)); break;
    case "lip-pout": state.lipPout = Math.max(-1, Math.min(1, number)); break;
    case "hair-style": state.hairStyle = HAIR_STYLES.some((style) => style.id === input.value) ? input.value : "none"; break;
    case "hair-color": if (/^#[0-9a-f]{6}$/i.test(input.value)) state.hairColor = input.value.toLowerCase(); break;
    default: return;
  }
  updateGroomRigs();
  if (input.id === "brow-width" || input.id === "brow-height" || input.id === "brow-angle") refreshHeadBrowPaint();
  if (input.id === "lip-color" || input.id === "lip-finish") refreshLipPaint();
  if (input.id.startsWith("lip-")) nextSolveAt = 0;
  if (input.id === "hair-style" || input.id === "hair-color") updateHairRig();
  syncGroomControls();
}

function resetGroom() {
  Object.assign(state, {
    lashLength: DEFAULT_LASH_OPTIONS.length, lashStyle: DEFAULT_LASH_OPTIONS.style,
    lashDensity: DEFAULT_LASH_OPTIONS.density, lashLower: DEFAULT_LASH_OPTIONS.lower, lashArc: DEFAULT_LASH_OPTIONS.arc,
    browLength: DEFAULT_BROW_OPTIONS.length, browStyle: DEFAULT_BROW_OPTIONS.style,
    browDensity: DEFAULT_BROW_OPTIONS.density, browScaleX: DEFAULT_BROW_OPTIONS.scaleX,
    browScaleY: DEFAULT_BROW_OPTIONS.scaleY, browAngle: DEFAULT_BROW_OPTIONS.angle,
    lipColor: LOOK.lips, lipFinish: "matte", lipWidth: 0, lipUpper: 0, lipLower: 0, lipPout: 0, lashes: true,
    hairStyle: DEFAULT_HAIR.styleId, hairColor: DEFAULT_HAIR.color,
  });
  const url = new URL(location.href);
  url.searchParams.delete("lashes");
  history.replaceState(null, "", url.href);
  updateGroomRigs();
  refreshLipPaint();
  updateHairRig();
  nextSolveAt = 0;
  updateLashVisibility();
  syncGroomControls();
}

/** Write one official GNM parameter and update its slider/value readout. */
function setParameter(actor, kind, index, value) {
  const def = parameterDefinition(actor, kind, index);
  if (!def) return null;
  const requested = Number(value);
  if (!Number.isFinite(requested)) return null;
  const clamped = Math.max(def.min, Math.min(def.max, requested));
  const numeric = Number((Math.round((clamped - def.min) / def.step) * def.step + def.min).toFixed(4));
  const i = Number(index);
  if (kind === "identity") {
    (actor === "head" ? state.headIdentity : state.bodyIdentity)[i] = numeric;
  } else {
    (actor === "head" ? state.headExpressionBias : state.bodyExpressionBias)[i] = numeric;
  }
  const input = document.querySelector(
    `#settings-scroll input[data-actor="${actor}"][data-kind="${kind}"][data-index="${i}"]`,
  );
  if (input) {
    const shown = numeric.toFixed(2);
    input.value = String(numeric);
    const out = input.closest(".param-row")?.querySelector(".param-value");
    if (out) out.textContent = shown;
    input.setAttribute("aria-valuetext", shown);
  }
  nextSolveAt = 0;
  return numeric;
}

function parameterValues(actor) {
  const identity = actor === "head" ? state.headIdentity : state.bodyIdentity;
  const expression = actor === "head" ? state.headExpressionBias : state.bodyExpressionBias;
  return { identity: Array.from(identity), expression: Array.from(expression) };
}

function resetParameters(actor = null) {
  if (!actor || actor === "head") {
    state.headIdentity.fill(0);
    state.headExpressionBias.fill(0);
  }
  if (!actor || actor === "body") {
    state.bodyIdentity.fill(0);
    state.bodyExpressionBias.fill(0);
  }
  for (const input of document.querySelectorAll("#settings-scroll input[data-actor]")) {
    if (actor && input.dataset.actor !== actor) continue;
    input.value = "0";
    input.setAttribute("aria-valuetext", "0.00");
    const out = input.closest(".param-row")?.querySelector(".param-value");
    if (out) out.textContent = "0.00";
  }
  nextSolveAt = 0;
}

function mapFaceVector(matrix, values) {
  return matrix.map((row) => row.reduce((sum, weight, index) => sum + weight * (values[index] || 0), 0));
}

/**
 * Best-effort face-settings transfer.
 *   source "body": Body Face build + Body expression → Head identity + expression
 *   source "head": Head identity + expression → Body Face build + Body expression
 * Identity uses the fitted FACE_SYNC matrices (Head teeth/eyes have no Body
 * counterpart and become zero on the way into Head). Expression uses the same
 * index/gain map as live mocap. Destination values are overwritten.
 */
function syncFaceSettings(source) {
  if (source !== "body" && source !== "head") return null;
  const toHead = source === "body";
  if (toHead) {
    const headIdentity = mapFaceVector(FACE_SYNC.bodyToHead, state.bodyIdentity.subarray(
      FACE_SYNC.bodyFaceStart, FACE_SYNC.bodyFaceStart + 10,
    ));
    for (let i = 0; i < 10; i++) setParameter("head", "identity", i, headIdentity[i]);
    for (let i = 10; i < state.headIdentity.length; i++) setParameter("head", "identity", i, 0);
    for (let i = 0; i < PARAM_COUNTS.head.expression; i++) setParameter("head", "expression", i, 0);
    for (let i = 0; i < HEAD_FROM_BODY.length; i++) {
      const value = (state.bodyExpressionBias[i] || 0) / bodyExpressionGain(i);
      setParameter("head", "expression", HEAD_FROM_BODY[i], value);
    }
  } else {
    const bodyIdentity = mapFaceVector(FACE_SYNC.headToBody, state.headIdentity);
    for (let i = 0; i < 10; i++) {
      setParameter("body", "identity", FACE_SYNC.bodyFaceStart + i, bodyIdentity[i]);
    }
    for (let i = 0; i < HEAD_FROM_BODY.length; i++) {
      const value = (state.headExpressionBias[HEAD_FROM_BODY[i]] || 0) * bodyExpressionGain(i);
      setParameter("body", "expression", i, value);
    }
  }
  nextSolveAt = 0;
  setSettingsTab(toHead ? "head" : "body");
  return parameterValues(toHead ? "head" : "body");
}

function setSettingsTab(actor, scrollToTop = true) {
  if (actor !== "head" && actor !== "body") return;
  state.settingsTab = actor;
  for (const button of document.querySelectorAll("[data-settings-tab]")) {
    button.setAttribute("aria-selected", button.dataset.settingsTab === actor ? "true" : "false");
  }
  for (const pane of document.querySelectorAll("[data-actor-pane]")) {
    pane.hidden = pane.dataset.actorPane !== actor;
  }
  if (scrollToTop) {
    const scroller = $("#settings-scroll");
    if (scroller) scroller.scrollTop = 0;
  }
}

function setSettingsOpen(open) {
  state.settingsOpen = !!open;
  if (state.settingsOpen && state.groomOpen) setGroomOpen(false);
  if (state.settingsOpen && state.clean) setClean(false);
  const panel = $("#settings-panel");
  const button = $("#settings-btn");
  if (!panel || !button) return;
  panel.classList.toggle("open", state.settingsOpen);
  panel.setAttribute("aria-hidden", state.settingsOpen ? "false" : "true");
  button.setAttribute("aria-expanded", state.settingsOpen ? "true" : "false");
  document.body.classList.toggle("settings-open", state.settingsOpen);
  if (state.settingsOpen) setSettingsTab(state.settingsTab, false);
  else {
    setCompareReset(false);
    hidePhotoPanel();
    if (panel.contains(document.activeElement)) button.focus();
  }
  resizeRenderer();
}

function createHeadTierControl() {
  const wrap = document.createElement("div");
  wrap.className = "tier-control";
  const label = document.createElement("label");
  label.htmlFor = "head-tier-select";
  label.textContent = "Identity detail";
  const select = document.createElement("select");
  select.id = "head-tier-select";
  select.setAttribute("aria-label", "GNM Head identity detail");
  select.title = "GNM Head v4 identity detail tier. Higher tiers load extra official identity rows; values are kept when switching.";
  for (const option of HEAD_TIER_OPTIONS) {
    const item = document.createElement("option");
    item.value = option.id;
    item.textContent = option.id === "auto" ? "Auto" : `${option.label} · ${option.short}`;
    select.appendChild(item);
  }
  select.value = state.headTier;
  const status = document.createElement("div");
  status.id = "head-tier-status";
  status.className = "tier-status";
  wrap.append(label, select, status);
  return wrap;
}

function syncHeadTierUi(message = null) {
  const select = $("#head-tier-select");
  if (select) {
    if (select.value !== state.headTier) select.value = state.headTier;
    select.disabled = state.headTierChanging || !state.headTierManifest;
  }
  const status = $("#head-tier-status");
  if (!status) return;
  if (message) {
    status.textContent = message;
  } else if (state.headTierError) {
    status.textContent = state.headTierError;
  } else if (!state.headTierManifest) {
    status.textContent = "Identity tiers unavailable — using Classic 10D.";
  } else {
    const option = headTierOption(state.headTierResolved);
    const label = state.headTier === "auto" ? `Auto → ${option.label} · ${option.short}` : `${option.label} · ${option.short}`;
    status.textContent = `${label} · ${state.headTierDimensions} identity components active`;
    status.title = option.description || "";
  }
}

function updateHeadTierVisibility() {
  const dimensions = state.headTierDimensions;
  for (const group of document.querySelectorAll("#settings-head .param-group[data-extra-tier='true']")) {
    let active = 0;
    for (const row of group.querySelectorAll(".param-row")) {
      const index = Number(row.dataset.index);
      const show = Number.isFinite(index) && index < dimensions;
      row.hidden = !show;
      if (show) active++;
    }
    group.hidden = active === 0;
    const count = group.querySelector(".param-count");
    if (count) count.textContent = String(active);
  }
  syncHeadTierUi();
}

async function loadHeadTierManifestData() {
  try {
    const manifest = await getHeadTierManifest();
    state.headTierManifest = manifest;
    state.headTierError = null;
    registerHeadTierDefinitions(manifest);
  } catch (error) {
    console.warn("Head identity tier data unavailable:", error);
    state.headTierManifest = null;
    state.headTier = "classic";
    state.headTierResolved = "classic";
    state.headTierDimensions = PARAM_COUNTS.head.identity;
    state.headTierError = "Identity tiers unavailable — using Classic 10D.";
  }
}

async function setHeadTier(choice, { updateUrl = true } = {}) {
  if (!isValidHeadTierChoice(choice) || !state.headTierManifest || !models.face) return false;
  if (state.headTierChanging) return false;
  const actual = resolveHeadTier(choice);
  if (choice === state.headTier && actual === state.headTierResolved && models.face.tier) {
    syncHeadTierUi();
    return true;
  }
  const previous = { choice: state.headTier, resolved: state.headTierResolved, dimensions: state.headTierDimensions };
  const token = ++headTierLoadToken;
  state.headTierChanging = true;
  state.headTierError = null;
  const select = $("#head-tier-select");
  if (select) { select.value = choice; select.disabled = true; }
  const option = headTierOption(actual);
  syncHeadTierUi(`Loading ${option.label} · ${option.short} identity data…`);
  try {
    const info = await ensureHeadTier(actual, models.face.api, models.face.baseUnpacked, models.face.baseSolver);
    if (token !== headTierLoadToken) return false;
    models.face.solver = info.solver;
    models.face.tier = info;
    state.headTier = choice;
    state.headTierResolved = actual;
    state.headTierDimensions = info.dimensions;
    state.headTierChanging = false;
    state.headTierError = null;
    updateHeadTierVisibility();
    if (updateUrl) {
      const url = new URL(location.href);
      if (choice === "auto") url.searchParams.delete("tier");
      else url.searchParams.set("tier", choice);
      history.replaceState(null, "", url.href);
    }
    nextSolveAt = 0;
    return true;
  } catch (error) {
    if (token !== headTierLoadToken) return false;
    console.warn("Head identity tier failed:", error);
    state.headTierChanging = false;
    state.headTier = previous.choice;
    state.headTierResolved = previous.resolved;
    state.headTierDimensions = previous.dimensions;
    state.headTierError = `Could not load ${option.label} identity data — kept ${headTierOption(previous.resolved).label}.`;
    updateHeadTierVisibility();
    if (select) select.disabled = false;
    syncHeadTierUi();
    return false;
  }
}

function buildSettings() {
  const scroller = $("#settings-scroll");
  if (!scroller) return;
  scroller.textContent = "";
  for (const actor of ["head", "body"]) {
    const groups = parameterGroupsFor(actor);
    const pane = document.createElement("section");
    pane.className = "settings-pane";
    pane.id = `settings-${actor}`;
    pane.dataset.actorPane = actor;
    pane.setAttribute("role", "tabpanel");
    pane.setAttribute("aria-label", `${actor === "head" ? "GNM Head" : "GNM Body"} parameters`);
    if (actor === "head") pane.appendChild(createHeadTierControl());
    for (const group of groups) {
      const details = document.createElement("details");
      details.className = "param-group";
      details.open = group.open ?? group.kind === "identity";
      if (group.extra) details.dataset.extraTier = "true";
      if (group.tip) details.title = group.tip;
      const summary = document.createElement("summary");
      const title = document.createElement("span");
      title.textContent = group.title;
      const count = document.createElement("span");
      count.className = "param-count";
      count.textContent = String(group.items.length);
      summary.append(title, count);
      details.appendChild(summary);
      const list = document.createElement("div");
      list.className = "param-list";
      for (const item of group.items) {
        const row = document.createElement("label");
        row.className = "param-row";
        row.dataset.index = String(item.index);
        if (group.extra && item.index >= state.headTierDimensions) row.hidden = true;
        const name = document.createElement("span");
        name.className = "param-name";
        name.textContent = item.label;
        const input = document.createElement("input");
        input.type = "range";
        input.min = String(item.min);
        input.max = String(item.max);
        input.step = String(item.step);
        input.value = "0";
        input.dataset.actor = actor;
        input.dataset.kind = group.kind;
        input.dataset.index = String(item.index);
        input.setAttribute("aria-label", `${actor === "head" ? "GNM Head" : "GNM Body"} ${group.kind} ${item.label}`);
        input.setAttribute("aria-valuetext", "0.00");
        const value = document.createElement("output");
        value.className = "param-value";
        value.textContent = "0.00";
        row.append(name, input, value);
        list.appendChild(row);
      }
      details.appendChild(list);
      pane.appendChild(details);
    }
    scroller.appendChild(pane);
  }
  updateHeadTierVisibility();
  setSettingsTab(state.settingsTab, false);
}

async function ensurePhotoLandmarker() {
  if (photoLandmarker) return photoLandmarker;
  if (photoLandmarkerPromise) return photoLandmarkerPromise;
  photoLandmarkerPromise = (async () => {
    const { mp, vision } = await mediaRuntime();
    const options = (delegate) => ({
      baseOptions: {
        modelAssetPath: new URL("./assets/mediapipe/face_landmarker.task", import.meta.url).href,
        delegate,
      },
      runningMode: "IMAGE",
      numFaces: 2,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: true,
    });
    let landmarker;
    try {
      landmarker = await mp.FaceLandmarker.createFromOptions(vision, options("GPU"));
    } catch (error) {
      console.warn("Photo FaceLandmarker GPU unavailable; using CPU:", error);
      landmarker = await mp.FaceLandmarker.createFromOptions(vision, options("CPU"));
    }
    photoLandmarker = landmarker;
    return landmarker;
  })().catch((error) => { photoLandmarkerPromise = null; throw error; });
  return photoLandmarkerPromise;
}

function photoPanelIsOpen() {
  const panel = $("#photo-panel");
  return !!panel && !panel.hidden;
}

function openPhotoPanel() {
  const panel = $("#photo-panel");
  if (!panel) return;
  panel.hidden = false;
  $("#photo-upload-btn")?.setAttribute("aria-expanded", "true");
}

function resetPhotoPanel() {
  photoState.token++;
  photoState.suggestion = null;
  if (photoState.previewUrl) {
    URL.revokeObjectURL(photoState.previewUrl);
    photoState.previewUrl = null;
  }
  const preview = $("#photo-preview");
  if (preview) { preview.hidden = true; preview.removeAttribute("src"); }
  const status = $("#photo-status");
  if (status) status.hidden = true;
  const result = $("#photo-result");
  if (result) result.hidden = true;
  const bars = $("#photo-macro-bars");
  if (bars) bars.textContent = "";
  const error = $("#photo-error");
  if (error) { error.hidden = true; error.textContent = ""; }
  const empty = $("#photo-drop-empty");
  if (empty) empty.hidden = false;
  $("#photo-dropzone")?.classList.remove("dragover");
  $("#photo-row")?.classList.remove("dragover");
  const apply = $("#photo-apply-btn");
  if (apply) apply.disabled = true;
}

function showPhotoError(message) {
  photoState.suggestion = null;
  const empty = $("#photo-drop-empty");
  if (empty) empty.hidden = true;
  const status = $("#photo-status");
  if (status) status.hidden = true;
  const result = $("#photo-result");
  if (result) result.hidden = true;
  const error = $("#photo-error");
  if (error) { error.textContent = message; error.hidden = false; }
  const apply = $("#photo-apply-btn");
  if (apply) apply.disabled = true;
}

function showPhotoSuggestion(suggestion) {
  photoState.suggestion = suggestion;
  const empty = $("#photo-drop-empty");
  if (empty) empty.hidden = true;
  const status = $("#photo-status");
  if (status) { status.textContent = "Face found · suggestions ready"; status.hidden = false; }
  const bars = $("#photo-macro-bars");
  if (bars) {
    bars.textContent = "";
    for (const macro of PHOTO_MACROS) {
      const value = suggestion.macros[macro.id] || 0;
      const percent = Math.round(Math.max(-1, Math.min(1, value / PHOTO_MACRO_SCALE)) * 100);
      const row = document.createElement("div");
      row.className = "photo-macro-row";
      const name = document.createElement("span");
      name.className = "photo-macro-name";
      name.textContent = macro.label;
      const bar = document.createElement("div");
      bar.className = "photo-macro-bar";
      const fill = document.createElement("i");
      const magnitude = Math.abs(percent) / 2;
      fill.style.left = percent >= 0 ? "50%" : `${50 - magnitude}%`;
      fill.style.width = `${magnitude}%`;
      if (percent < 0) fill.classList.add("negative");
      bar.appendChild(fill);
      const readout = document.createElement("span");
      readout.className = "photo-macro-value";
      readout.textContent = `${percent > 0 ? "+" : ""}${percent}%`;
      row.append(name, bar, readout);
      bars.appendChild(row);
    }
  }
  const result = $("#photo-result");
  if (result) result.hidden = false;
  const error = $("#photo-error");
  if (error) error.hidden = true;
  const apply = $("#photo-apply-btn");
  if (apply) apply.disabled = false;
}

async function analyzePhotoFile(file) {
  resetPhotoPanel();
  openPhotoPanel();
  const token = photoState.token;
  const status = $("#photo-status");
  const preview = $("#photo-preview");
  if (status) { status.textContent = "Analyzing on-device…"; status.hidden = false; }
  const empty = $("#photo-drop-empty");
  if (empty) empty.hidden = true;
  if (!file) { showPhotoError("No photo selected."); return; }
  if (!file.type.startsWith("image/")) {
    showPhotoError("Choose an image file (JPEG, PNG or WebP).");
    return;
  }
  if (file.size > 25 * 1024 * 1024) {
    showPhotoError("That image is too large — use a photo under 25 MB.");
    return;
  }
  if (!preview) return;
  photoState.previewUrl = URL.createObjectURL(file);
  preview.src = photoState.previewUrl;
  preview.hidden = false;
  try {
    await preview.decode();
  } catch {
    if (token !== photoState.token) return;
    showPhotoError("Could not decode this image. Try a JPEG or PNG photo.");
    return;
  }
  if (token !== photoState.token) return;
  const imageWidth = preview.naturalWidth, imageHeight = preview.naturalHeight;
  if (imageWidth < 160 || imageHeight < 160) {
    showPhotoError("Photo is too small — use an image at least 160 px per side.");
    return;
  }
  if (!photoCanvas) photoCanvas = document.createElement("canvas");
  const scale = Math.min(1, 1280 / Math.max(imageWidth, imageHeight));
  photoCanvas.width = Math.max(1, Math.round(imageWidth * scale));
  photoCanvas.height = Math.max(1, Math.round(imageHeight * scale));
  const ctx = photoCanvas.getContext("2d", { willReadFrequently: false });
  if (!ctx) { showPhotoError("This browser could not prepare the image for analysis."); return; }
  ctx.drawImage(preview, 0, 0, photoCanvas.width, photoCanvas.height);

  let landmarker;
  try {
    landmarker = await ensurePhotoLandmarker();
  } catch (error) {
    console.warn("Photo face analysis model failed:", error);
    if (token === photoState.token) showPhotoError("Could not load the on-device face analysis model.");
    return;
  }
  if (token !== photoState.token) return;
  let result;
  try {
    result = landmarker.detect(photoCanvas);
  } catch (error) {
    console.warn("Photo face analysis failed:", error);
    showPhotoError("Face analysis failed on this image. Try another photo.");
    return;
  }
  const faces = result?.faceLandmarks || [];
  if (!faces.length) { showPhotoError("No face found. Use a clear, front-facing photo."); return; }
  if (faces.length > 1) { showPhotoError("More than one face found — use a photo with one face."); return; }
  const landmarks = faces[0];

  const bounds = { minX: 1, maxX: 0, minY: 1, maxY: 0 };
  for (const point of landmarks) {
    bounds.minX = Math.min(bounds.minX, point.x); bounds.maxX = Math.max(bounds.maxX, point.x);
    bounds.minY = Math.min(bounds.minY, point.y); bounds.maxY = Math.max(bounds.maxY, point.y);
  }
  if (bounds.maxY - bounds.minY < 0.14 || bounds.maxX - bounds.minX < 0.10) {
    showPhotoError("Face is too small in this photo. Use a closer portrait.");
    return;
  }
  const matrix = result?.facialTransformationMatrixes?.[0]?.data;
  if (matrix) {
    const angles = eulerFromMatrix(matrix);
    if (angles) {
      const degrees = 180 / Math.PI;
      if (Math.abs(angles.yaw * degrees) > 28
        || Math.abs(angles.pitch * degrees) > 22
        || Math.abs(angles.roll * degrees) > 22) {
        showPhotoError("Face is turned too far. Use a more front-facing photo.");
        return;
      }
    }
  }
  const suggestion = suggestIdentityFromLandmarks(landmarks, photoCanvas.width, photoCanvas.height);
  if (!suggestion) {
    showPhotoError("Could not read the face proportions in this photo. Try another.");
    return;
  }
  if (token !== photoState.token) return;
  showPhotoSuggestion(suggestion);
}

function hidePhotoPanel() {
  const panel = $("#photo-panel");
  if (panel) panel.hidden = true;
  $("#photo-upload-btn")?.setAttribute("aria-expanded", "false");
  resetPhotoPanel();
}

function applyPhotoSuggestion() {
  const suggestion = photoState.suggestion;
  if (!suggestion) return;
  const identity = suggestion.identity.slice();
  hidePhotoPanel();
  for (let i = 0; i < identity.length; i++) setParameter("head", "identity", i, identity[i]);
  for (let i = identity.length; i < state.headIdentity.length; i++) setParameter("head", "identity", i, 0);
  syncFaceSettings("head");
  nextSolveAt = 0;
}

function setCompareReset(on) {
  const next = !!on;
  if (state.compareReset === next) return;
  state.compareReset = next;
  $("#compare-reset-btn")?.setAttribute("aria-pressed", next ? "true" : "false");
  nextSolveAt = 0;
}

function setCameraUi() {
  document.body.classList.toggle("camera-on", state.cameraOn);
  const button = $("#start-camera");
  if (button) {
    button.disabled = state.starting;
    button.textContent = state.starting ? "Starting camera…" : "Start camera";
  }
  const cleanStart = $("#clean-start-btn");
  if (cleanStart) cleanStart.disabled = state.starting;
  const note = $("#clean-start-note");
  if (note) {
    note.textContent = state.trackerError
      ? `Face tracker unavailable: ${state.trackerError}`
      : state.cameraError
        ? state.cameraError
        : state.starting ? "Requesting webcam…" : "Allow webcam access to start face mocap";
    note.classList.toggle("error", !!(state.trackerError || state.cameraError));
  }
}

function setupRenderer() {
  try {
    renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, alpha: true, powerPreference: "high-performance",
    });
  } catch (error) {
    throw new Error("WebGL is not available in this browser. Use a current Chrome or Edge with hardware acceleration.");
  }
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(canvas.clientWidth || 1, canvas.clientHeight || 1, false);
  blueMaterial = new THREE.MeshStandardMaterial({
    // r134's Color(hex) treats the value as linear; convert so this displays as
    // the intended royal blue under the white lights + sRGB output encoding.
    color: new THREE.Color(BLUE_DISPLAY).convertSRGBToLinear(),
    roughness: 0.62,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  blueMaterial.name = "gnm-blue-mesh";
  skinMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.63,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  skinMaterial.name = "gnm-skin-look";
  for (const scene of Object.values(scenes)) {
    // A blue-white key, a cool fill and a rim make the raw form legible.
    const hemi = new THREE.HemisphereLight(0xc9e0ff, 0x030611, 0.74);
    const key = new THREE.DirectionalLight(0xf2f7ff, 1.8);
    key.position.set(-1.8, 3.2, 4.5);
    const fill = new THREE.DirectionalLight(0x77a8ff, 0.8);
    fill.position.set(2.8, 1.4, 2.5);
    const rim = new THREE.DirectionalLight(0x3c78ff, 1.05);
    rim.position.set(1.4, 2.1, -3.2);
    scene.add(hemi, key, fill, rim);
    scene.userData.lights = { hemi, key, fill, rim };
  }
}

function applyLook() {
  const skin = state.look === "skin";
  for (const model of Object.values(models)) {
    if (model) model.mesh.material = skin ? skinMaterial : blueMaterial;
  }
  updateLashVisibility();
  for (const scene of Object.values(scenes)) {
    const lights = scene.userData.lights;
    if (!lights) continue;
    if (skin) {
      // Neutral-warm studio light so skin/lip/eye colours read correctly.
      lights.hemi.color.setHex(0xfff0e3);
      lights.hemi.groundColor.setHex(0x1a100d);
      lights.hemi.intensity = 1.0;
      lights.key.color.setHex(0xfff4e8);
      lights.key.intensity = 1.75;
      lights.fill.color.setHex(0xd4ddff);
      lights.fill.intensity = 0.5;
      lights.rim.color.setHex(0xd9d1ff);
      lights.rim.intensity = 0.75;
    } else {
      lights.hemi.color.setHex(0xc9e0ff);
      lights.hemi.groundColor.setHex(0x030611);
      lights.hemi.intensity = 0.74;
      lights.key.color.setHex(0xf2f7ff);
      lights.key.intensity = 1.8;
      lights.fill.color.setHex(0x77a8ff);
      lights.fill.intensity = 0.8;
      lights.rim.color.setHex(0x3c78ff);
      lights.rim.intensity = 1.05;
    }
  }
}

function resizeRenderer() {
  if (!renderer) return;
  const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
  }
}

function viewsFor(layout, width, height) {
  const gap = Math.max(2, Math.round(Math.min(width, height) * 0.004));
  if (layout === "body") return [{ name: "body", x: 0, y: 0, w: width, h: height }];
  if (layout === "face") return [{ name: "face", x: 0, y: 0, w: width, h: height }];
  if (width / height >= 0.9) {
    const bw = Math.floor((width - gap) * 0.60);
    return [
      { name: "body", x: 0, y: 0, w: bw, h: height },
      { name: "face", x: bw + gap, y: 0, w: width - bw - gap, h: height },
    ];
  }
  const bh = Math.floor((height - gap) * 0.62);
  return [
    { name: "body", x: 0, y: height - bh, w: width, h: bh },
    { name: "face", x: 0, y: 0, w: width, h: height - bh - gap },
  ];
}

function currentViews() {
  const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
  const key = `${state.layout}:${width}:${height}`;
  if (viewportCache.key !== key) viewportCache = { key, views: viewsFor(state.layout, width, height) };
  return viewportCache.views;
}

function fitCamera(camera, fit, aspect, orbit = null) {
  const vfov = camera.fov * Math.PI / 180;
  const tanHalf = Math.tan(vfov / 2);
  const yaw = (orbit?.yaw || 0) * Math.PI / 180;
  const elevation = (orbit?.elevation || 0) * Math.PI / 180;
  const halfH = fit.halfH;
  // When orbiting toward a profile, the model's depth becomes its visible width.
  const halfW = fit.halfW * Math.abs(Math.cos(yaw)) + (fit.halfD || fit.halfW) * Math.abs(Math.sin(yaw));
  const distance = Math.max(halfH / tanHalf, halfW / (tanHalf * Math.max(aspect, 0.01))) * 1.12;
  const horizontal = distance * Math.cos(elevation);
  camera.aspect = aspect;
  camera.position.set(
    fit.center.x + Math.sin(yaw) * horizontal,
    fit.center.y + Math.sin(elevation) * distance,
    fit.center.z + Math.cos(yaw) * horizontal,
  );
  camera.near = Math.max(0.005, distance * 0.012);
  camera.far = distance * 12;
  camera.updateProjectionMatrix();
  camera.lookAt(fit.center);
}

function renderFrame() {
  const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
  const views = currentViews();
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, width, height);
  renderer.clear(true, true, true);
  renderer.setScissorTest(true);
  for (const view of views) {
    renderer.setViewport(view.x, view.y, view.w, view.h);
    renderer.setScissor(view.x, view.y, view.w, view.h);
    if (view.name === "body" && models.body) {
      fitCamera(bodyCamera, FITS.body, view.w / view.h, SHOTS[state.shot]);
      renderer.render(scenes.body, bodyCamera);
    } else if (view.name === "face" && models.face) {
      fitCamera(faceCamera, state.layout === "face" ? FACE_ONLY_FIT : FITS.face, view.w / view.h, SHOTS[state.shot]);
      renderer.render(scenes.face, faceCamera);
    }
  }
  renderer.setScissorTest(false);
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-essence-src="${src}"]`);
    if (existing) {
      if (existing.dataset.essenceLoaded === "1") resolve();
      else existing.addEventListener("load", resolve, { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.essenceSrc = src;
    script.addEventListener("load", () => { script.dataset.essenceLoaded = "1"; resolve(); }, { once: true });
    script.addEventListener("error", () => reject(new Error(`Could not load ${src}`)), { once: true });
    document.head.appendChild(script);
  });
}

async function ensureBodyModel() {
  if (models.body) return models.body;
  await Promise.all([
    loadScript("./assets/models/body/gnm_body_data.js"),
    loadScript("./assets/models/body/gnm_body_widget.js"),
  ]);
  const raw = window.GNM_BODY_DATA;
  const Solver = window.GNMBodyDemo && window.GNMBodyDemo.GNMBodySolver;
  if (!raw || !Solver) throw new Error("The official GNM Body bundle did not load.");
  const solver = new Solver(raw);
  const positions = new THREE.BufferAttribute(new Float32Array(solver.numVertices * 3), 3);
  const normals = new THREE.BufferAttribute(new Float32Array(solver.numVertices * 3), 3);
  const colors = new THREE.BufferAttribute(new Float32Array(solver.numVertices * 3), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  normals.setUsage(THREE.DynamicDrawUsage);
  paintBodySkin(raw, solver, colors.array, { lip: lipPaintOptions() });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", positions);
  geometry.setAttribute("normal", normals);
  geometry.setAttribute("color", colors);
  geometry.setIndex(new THREE.BufferAttribute(solver.visibleTriangles, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(-0.001, 0.854, 0.023), 1.05);
  const mesh = new THREE.Mesh(geometry, blueMaterial);
  mesh.name = "gnm-body-blue";
  mesh.frustumCulled = false;
  scenes.body.add(mesh);
  models.body = {
    raw, solver, mesh, geometry, positions, normals, colors,
    identity: state.bodyIdentity,
    expression: new Float32Array(solver.numExpression),
    rotations: new Float32Array(solver.numControlJoints * 3),
    translation: new Float32Array(3),
    triangles: Math.floor(solver.visibleTriangles.length / 3),
    vertices: solver.numVertices,
  };
  return models.body;
}

async function ensureFaceModel() {
  if (models.face) return models.face;
  await Promise.all([
    loadScript("./assets/models/head/gnm_data.js"),
    loadScript("./assets/models/head/sec5_widget.js"),
  ]);
  const api = window.GNMSec5Demo;
  if (!api || !window.GNM_DATA) throw new Error("The official GNM Head bundle did not load.");
  const unpacked = api.unpackModelData(window.GNM_DATA);
  const solver = new api.GNMSolver(unpacked);
  const uvCount = Number(unpacked.numUvVertices);
  const remap = unpacked.uvVertexRemap;
  const uvTriangles = unpacked.uvTriangles;
  const indices = [];
  const parts = ["skin_left", "skin_right", "teeth", "tongue", "eyeballs"];
  for (const part of parts) {
    const partTriangles = unpacked.partTriangles[part];
    if (!partTriangles) continue;
    for (let i = 0; i < partTriangles.length; i++) {
      const k = Number(partTriangles[i]) * 3;
      indices.push(Number(uvTriangles[k]), Number(uvTriangles[k + 1]), Number(uvTriangles[k + 2]));
    }
  }
  const positions = new THREE.BufferAttribute(new Float32Array(uvCount * 3), 3);
  const normals = new THREE.BufferAttribute(new Float32Array(uvCount * 3), 3);
  const colors = new THREE.BufferAttribute(new Float32Array(uvCount * 3), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  normals.setUsage(THREE.DynamicDrawUsage);
  paintHeadSkin(unpacked, colors.array, { brow: browPaintOptions(), lip: lipPaintOptions() });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", positions);
  geometry.setAttribute("normal", normals);
  geometry.setAttribute("color", colors);
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.236, 0.027), 0.27);
  const mesh = new THREE.Mesh(geometry, blueMaterial);
  mesh.name = "gnm-face-blue";
  mesh.frustumCulled = false;
  scenes.face.add(mesh);
  models.face = {
    api, unpacked, solver, mesh, geometry, positions, normals, colors, remap, parts,
    baseUnpacked: unpacked, baseSolver: solver,
    uvCount, vertexCount: solver.numVertices,
    identity: state.headIdentity,
    expression: new Float32Array(solver.numExpression),
    rotations: new Float32Array(solver.numJoints * 3),
    translation: new Float32Array(3),
    triangles: Math.floor(indices.length / 3),
  };
  models.face.lashes = createHeadLashRig({ THREE, model: models.face, options: lashOptions() });
  models.face.brows = createHeadBrowRig({ THREE, model: models.face, options: browOptions() });
  const hairContext = buildHairContext(unpacked);
  models.face.hair = createHairRig({
    THREE, ...hairOptions(), ...hairContext,
    currentPos: positions.array, currentNorm: normals.array,
  });
  if (models.face.mesh.parent) models.face.mesh.parent.add(models.face.hair.group);
  updateLashVisibility();
  return models.face;
}

function setBodyExpression(phi) {
  const model = models.body;
  if (!model) return;
  for (let i = 0; i < HEAD_FROM_BODY.length; i++) {
    const mocapValue = Math.max(-2, Math.min(2, (phi[HEAD_FROM_BODY[i]] || 0) * bodyExpressionGain(i)));
    const bias = state.compareReset ? 0 : (state.bodyExpressionBias[i] || 0);
    model.expression[i] = Math.max(-3, Math.min(3, mocapValue + bias));
  }
}

function solveBody(now) {
  const model = models.body;
  if (!model) return;
  const values = idleValues(now / 1000);
  if (state.headOffsets) {
    for (const key of Object.keys(state.headOffsets)) {
      values[key] = (values[key] || 0) + state.headOffsets[key];
    }
  }
  // Real arm/hand landmarks are absolute GNM pose controls and take priority
  // over idle values and head-driven gesture offsets for the keys they cover.
  if (state.bodyTracked) {
    for (const key of Object.keys(state.bodyTracked)) values[key] = state.bodyTracked[key];
  }
  applyBodyPose(values, model.solver, model.rotations);
  setBodyExpression(state.faceEma);
  const identity = state.compareReset ? ZERO_BODY_IDENTITY : model.identity;
  const vertices = model.solver.evaluate(identity, model.expression, model.rotations, model.translation);
  const solvedNormals = model.solver.computeNormals();
  (model.positions.array).set(vertices.subarray(0, Math.min(vertices.length, model.positions.array.length)));
  (model.normals.array).set(solvedNormals.subarray(0, Math.min(solvedNormals.length, model.normals.array.length)));
  model.positions.needsUpdate = true;
  model.normals.needsUpdate = true;
}

function solveFace() {
  const model = models.face;
  if (!model) return;
  const api = model.api;
  const [pitch, yaw, roll] = state.poseDeg;
  const d = Math.PI / 180;
  // neck takes a softer share of the head rotation, matching gnm_v4's GNM Head.
  api.eulerYXZToAxisAngle(pitch * d * 0.35, yaw * d * 0.35, roll * d * 0.25, model.rotations, 0);
  api.eulerYXZToAxisAngle(pitch * d, yaw * d, roll * d, model.rotations, 3);
  model.rotations.fill(0, 6);
  const expression = model.expression;
  for (let i = 0; i < expression.length; i++) {
    const min = i === 15 ? -0.5 : -3;
    const max = i === 15 ? 1.5 : 3;
    const bias = state.compareReset ? 0 : (state.headExpressionBias[i] || 0);
    const value = (state.faceEma[i] || 0) + bias;
    expression[i] = Math.max(min, Math.min(max, value));
  }
  // Official identity rows for the active tier, followed by our four local lip
  // sculpt rows. Hold reset zeroes both the identity and lip shape values.
  const solverIdentity = model.solveIdentity && model.solveIdentity.length === model.solver.numIdentity
    ? model.solveIdentity : (model.solveIdentity = new Float32Array(model.solver.numIdentity));
  solverIdentity.fill(0);
  if (!state.compareReset) {
    const dimensions = state.headTierDimensions;
    solverIdentity.set(model.identity.subarray(0, Math.min(dimensions, model.identity.length)), 0);
    solverIdentity[dimensions] = state.lipWidth;
    solverIdentity[dimensions + 1] = state.lipUpper;
    solverIdentity[dimensions + 2] = state.lipLower;
    solverIdentity[dimensions + 3] = state.lipPout;
  }
  const vertices = model.solver.evaluate(solverIdentity, expression, model.rotations, model.translation);
  const solvedNormals = model.solver.computeVertexNormals();
  const pos = model.positions.array, nor = model.normals.array;
  pos.set(vertices.subarray(0, Math.min(vertices.length, pos.length)));
  nor.set(solvedNormals.subarray(0, Math.min(solvedNormals.length, nor.length)));
  if (model.uvCount > model.vertexCount && model.remap) {
    for (let i = model.vertexCount; i < model.uvCount; i++) {
      const src = Number(model.remap[i] ?? i) * 3, dst = i * 3;
      pos[dst] = vertices[src]; pos[dst + 1] = vertices[src + 1]; pos[dst + 2] = vertices[src + 2];
      nor[dst] = solvedNormals[src]; nor[dst + 1] = solvedNormals[src + 1]; nor[dst + 2] = solvedNormals[src + 2];
    }
  }
  model.positions.needsUpdate = true;
  model.normals.needsUpdate = true;
  if (model.lashes) model.lashes.update();
  if (model.brows) model.brows.update();
  if (model.hair) model.hair.update();
}

function applyMocapValues(bs, deg, hasFace, now) {
  state.hasFace = !!hasFace;
  state.lastDetectAt = now;
  gnmExpression(bs || {}, state.mirror, 1.15, targetExpression);
  const smooth = 0.35;
  for (let i = 0; i < 21; i++) state.faceEma[i] = smooth * state.faceEma[i] + (1 - smooth) * targetExpression[i];
  state.poseDeg = [deg[0] || 0, deg[1] || 0, deg[2] || 0];
  if (state.gestures) {
    state.headOffsets = headBodyDriver.sample(bs || {}, state.poseDeg, DEMEANOR, now / 1000);
  } else {
    state.headOffsets = {
      head_pitch: state.poseDeg[0],
      head_yaw: state.poseDeg[1],
      head_roll: state.poseDeg[2],
    };
  }
}

function sampleMocap(now) {
  const faceOverride = state.debugOverride && now < state.debugOverride.until ? state.debugOverride : null;
  const bodyOverride = state.debugBodyOverride && now < state.debugBodyOverride.until ? state.debugBodyOverride : null;
  if (faceOverride) {
    state.overrideActive = true;
    applyMocapValues(faceOverride.bs, faceOverride.deg, true, now);
  }
  if (bodyOverride) state.bodyTracked = retargetBody(bodyOverride.pose || null, bodyOverride.hands || []);
  if (faceOverride || bodyOverride) { refreshTrackingStatus(); return; }

  if (state.overrideActive) {
    state.overrideActive = false;
    state.debugOverride = null;
    if (!state.cameraOn || !state.trackerReady) applyMocapValues({}, [0, 0, 0], false, now);
  }
  if (state.debugOverride) state.debugOverride = null;
  if (state.debugBodyOverride) {
    state.debugBodyOverride = null;
    if (!state.cameraOn || !state.bodyTrackerReady) state.bodyTracked = null;
  }
  if (!state.cameraOn) {
    if (!state.bodyTrackerReady) state.bodyTracked = null;
    return;
  }
  if (video.readyState < 2 || video.currentTime === state.lastVideoTime) return;
  state.lastVideoTime = video.currentTime;

  let detected = { hasFace: false, bs: {}, matrix: null };
  if (state.trackerReady && trackerLandmarker) {
    try {
      detected = detectFace(video, now);
    } catch (error) {
      console.warn("MediaPipe face detect failed:", error);
    }
  }
  if (state.bodyTrackerReady && bodyTracker) {
    try {
      state.bodyTracked = bodyTracker.detect(video, now);
    } catch (error) {
      console.warn("MediaPipe pose/hand detect failed:", error);
      state.bodyTracked = null;
    }
  } else {
    state.bodyTracked = null;
  }
  const deg = headPose.update(detected.matrix, detected.hasFace);
  applyMocapValues(detected.hasFace ? detected.bs : {}, deg, detected.hasFace, now);
  refreshTrackingStatus();
}

function detectFace(source, now) {
  const result = trackerLandmarker.detectForVideo(source, now);
  const out = { hasFace: false, bs: {}, matrix: null };
  if (result && result.faceLandmarks && result.faceLandmarks.length) {
    out.hasFace = true;
    if (result.faceBlendshapes && result.faceBlendshapes.length) {
      for (const category of result.faceBlendshapes[0].categories) out.bs[category.categoryName] = category.score;
    }
    if (result.facialTransformationMatrixes && result.facialTransformationMatrixes.length) {
      out.matrix = result.facialTransformationMatrixes[0].data;
    }
  }
  return out;
}

function mediaRuntime() {
  if (trackerRuntimePromise) return trackerRuntimePromise;
  trackerRuntimePromise = (async () => {
    const mp = await import(new URL("./assets/mediapipe/vision_bundle.mjs", import.meta.url).href);
    const vision = await mp.FilesetResolver.forVisionTasks(new URL("./assets/mediapipe/wasm", import.meta.url).href);
    return { mp, vision };
  })().catch((error) => { trackerRuntimePromise = null; throw error; });
  return trackerRuntimePromise;
}

async function ensureTracker() {
  if (state.trackerReady) return trackerLandmarker;
  if (trackerPromise) return trackerPromise;
  trackerPromise = (async () => {
    setStatus("Camera live · loading face tracker…", "live");
    const { mp, vision } = await mediaRuntime();
    const options = (delegate) => ({
      baseOptions: {
        modelAssetPath: new URL("./assets/mediapipe/face_landmarker.task", import.meta.url).href,
        delegate,
      },
      runningMode: "VIDEO",
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
    });
    let landmarker;
    try {
      landmarker = await mp.FaceLandmarker.createFromOptions(vision, options("GPU"));
    } catch (error) {
      console.warn("MediaPipe GPU delegate unavailable; using CPU:", error);
      landmarker = await mp.FaceLandmarker.createFromOptions(vision, options("CPU"));
    }
    trackerLandmarker = landmarker;
    state.trackerReady = true;
    return landmarker;
  })().catch((error) => { trackerPromise = null; throw error; });
  return trackerPromise;
}

async function ensureBodyTrackers() {
  if (state.bodyTrackerReady && bodyTracker) return bodyTracker;
  if (bodyTrackerPromise) return bodyTrackerPromise;
  bodyTrackerPromise = (async () => {
    setStatus("Camera live · loading pose + hand trackers…", "live");
    const { mp, vision } = await mediaRuntime();
    const tracker = new BodyTracker();
    await tracker.init(mp, vision);
    bodyTracker = tracker;
    state.bodyTrackerReady = true;
    return tracker;
  })().catch((error) => { bodyTrackerPromise = null; throw error; });
  return bodyTrackerPromise;
}

async function startCamera() {
  if (state.cameraOn || state.starting) return;
  state.starting = true;
  state.cameraError = null;
  state.trackerError = null;
  state.bodyTrackerError = null;
  state.bodyTracked = null;
  document.body.classList.remove("tracker-error");
  setCameraUi();
  setStatus("Requesting camera…");
  let stream = null;
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Camera access needs a secure context; open the HTTPS Pages URL or http://127.0.0.1:8130/, not a file:// page.");
    }
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: "user" },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    state.stream = stream;
    state.cameraOn = true;
    state.lastVideoTime = -1;
    setCameraUi();
    setStatus("Camera live · loading face + pose/hand trackers…", "live");
  } catch (error) {
    if (stream) for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
    state.starting = false;
    state.cameraOn = false;
    state.cameraError = error && error.name === "NotAllowedError"
      ? "Camera permission was not granted — click Start camera to retry"
      : `Camera unavailable: ${error?.message || error}`;
    setCameraUi();
    setStatus(state.cameraError, "error");
    return;
  }
  const [faceResult, bodyResult] = await Promise.allSettled([ensureTracker(), ensureBodyTrackers()]);
  if (faceResult.status === "rejected") {
    console.warn("Face tracker failed:", faceResult.reason);
    state.trackerError = String(faceResult.reason?.message || faceResult.reason);
    state.trackerReady = false;
  } else {
    state.trackerReady = true;
  }
  if (bodyResult.status === "rejected") {
    console.warn("Pose/hand tracker failed:", bodyResult.reason);
    state.bodyTrackerError = String(bodyResult.reason?.message || bodyResult.reason);
    state.bodyTrackerReady = false;
    state.bodyTracked = null;
  } else {
    state.bodyTrackerReady = true;
  }
  document.body.classList.toggle("tracker-error", !!state.trackerError);
  state.starting = false;
  setCameraUi();
  refreshTrackingStatus();
}

function stopCamera() {
  if (state.stream) for (const track of state.stream.getTracks()) track.stop();
  state.stream = null;
  video.srcObject = null;
  state.cameraOn = false;
  state.trackerReady = false;
  state.bodyTrackerReady = false;
  state.hasFace = false;
  state.bodyTracked = null;
  state.lastVideoTime = -1;
  document.body.classList.remove("camera-on", "tracker-error");
  setCameraUi();
  setStatus("Camera stopped");
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch (error) {
    console.warn("Fullscreen failed:", error);
  }
}

function bindPhotoDropTarget(target) {
  if (!target) return;
  target.addEventListener("dragover", (event) => {
    if (!event.dataTransfer) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    if (!photoPanelIsOpen()) openPhotoPanel();
    $("#photo-dropzone")?.classList.add("dragover");
    target.classList.add("dragover");
  });
  target.addEventListener("dragleave", (event) => {
    if (target.contains(event.relatedTarget)) return;
    target.classList.remove("dragover");
    $("#photo-dropzone")?.classList.remove("dragover");
  });
  target.addEventListener("drop", (event) => {
    event.preventDefault();
    target.classList.remove("dragover");
    $("#photo-dropzone")?.classList.remove("dragover");
    const files = event.dataTransfer?.files;
    if (!files || !files.length) return;
    const file = [...files].find((item) => item.type.startsWith("image/")) || files[0];
    analyzePhotoFile(file);
  });
}

function bindUi() {
  $("#angle-select")?.addEventListener("change", (event) => setShot(event.currentTarget.value));
  $("#layout-btn")?.addEventListener("click", cycleLayout);
  $("#look-btn")?.addEventListener("click", toggleLook);
  $("#groom-btn")?.addEventListener("click", () => setGroomOpen(!state.groomOpen));
  $("#groom-close")?.addEventListener("click", () => setGroomOpen(false));
  $("#groom-reset")?.addEventListener("click", resetGroom);
  $("#groom-popover")?.addEventListener("input", (event) => applyGroomControl(event.target));
  $("#groom-popover")?.addEventListener("change", (event) => applyGroomControl(event.target));
  for (const tab of document.querySelectorAll("[data-groom-tab]")) {
    tab.addEventListener("click", () => setGroomTab(tab.dataset.groomTab));
  }
  document.addEventListener("pointerdown", (event) => {
    if (!state.groomOpen) return;
    if ($("#groom-popover")?.contains(event.target) || $("#groom-btn")?.contains(event.target)) return;
    setGroomOpen(false);
  });
  $("#start-camera")?.addEventListener("click", startCamera);
  $("#clean-start-btn")?.addEventListener("click", startCamera);
  $("#fullscreen-btn")?.addEventListener("click", toggleFullscreen);
  $("#hide-ui-btn")?.addEventListener("click", () => setClean(true));
  $("#settings-btn")?.addEventListener("click", () => setSettingsOpen(!state.settingsOpen));
  $("#settings-close")?.addEventListener("click", () => setSettingsOpen(false));
  $("#settings-reset")?.addEventListener("click", () => resetParameters());
  $("#sync-body-to-head")?.addEventListener("click", () => syncFaceSettings("body"));
  $("#sync-head-to-body")?.addEventListener("click", () => syncFaceSettings("head"));
  $("#photo-upload-btn")?.addEventListener("click", () => { openPhotoPanel(); $("#photo-file")?.click(); });
  $("#photo-choose-btn")?.addEventListener("click", () => { openPhotoPanel(); $("#photo-file")?.click(); });
  $("#photo-close")?.addEventListener("click", hidePhotoPanel);
  $("#photo-apply-btn")?.addEventListener("click", applyPhotoSuggestion);
  $("#photo-file")?.addEventListener("change", (event) => {
    const input = event.currentTarget;
    const file = input.files && input.files[0];
    input.value = "";
    if (file) analyzePhotoFile(file);
  });
  bindPhotoDropTarget($("#photo-row"));
  bindPhotoDropTarget($("#photo-panel"));
  window.addEventListener("dragover", (event) => {
    if (event.dataTransfer?.types?.includes("Files")) event.preventDefault();
  });
  window.addEventListener("drop", (event) => {
    if (event.dataTransfer?.types?.includes("Files")) event.preventDefault();
  });
  const compareBtn = $("#compare-reset-btn");
  if (compareBtn) {
    compareBtn.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      try { compareBtn.setPointerCapture(event.pointerId); } catch {}
      setCompareReset(true);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      compareBtn.addEventListener(type, () => setCompareReset(false));
    }
    compareBtn.addEventListener("keydown", (event) => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      setCompareReset(true);
    });
    compareBtn.addEventListener("keyup", (event) => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      setCompareReset(false);
    });
    compareBtn.addEventListener("blur", () => setCompareReset(false));
  }
  window.addEventListener("blur", () => setCompareReset(false));
  for (const button of document.querySelectorAll("[data-settings-tab]")) {
    button.addEventListener("click", () => setSettingsTab(button.dataset.settingsTab));
  }
  $("#settings-scroll")?.addEventListener("input", (event) => {
    const input = event.target.closest?.("input[data-actor]");
    if (!input) return;
    setParameter(input.dataset.actor, input.dataset.kind, input.dataset.index, input.value);
  });
  $("#settings-scroll")?.addEventListener("change", (event) => {
    if (event.target?.id === "head-tier-select") setHeadTier(event.target.value);
  });
  $("#settings-scroll")?.addEventListener("dblclick", (event) => {
    const input = event.target.closest?.("input[data-actor]");
    if (input) setParameter(input.dataset.actor, input.dataset.kind, input.dataset.index, 0);
  });
  window.addEventListener("resize", resizeRenderer);
  window.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === "escape" && state.settingsOpen) {
      event.preventDefault();
      if (photoPanelIsOpen()) hidePhotoPanel();
      else setSettingsOpen(false);
      return;
    }
    if (key === "escape" && state.groomOpen) {
      event.preventDefault();
      setGroomOpen(false);
      return;
    }
    if (event.target instanceof Element
      && event.target.closest("input, select, textarea, [contenteditable='true']")) return;
    if (key === "s") { event.preventDefault(); setSettingsOpen(!state.settingsOpen); return; }
    if (/^[0-9]$/.test(key)) setShot(key);
    else if (key === "t") toggleLook();
    else if (key === "f") cycleLayout();
    else if (key === "g") toggleFullscreen();
    else if (key === "h") setClean(!state.clean);
    else if (key === "b") cycleBackground();
    else if (key === "l") setLashes(!state.lashes);
  });
}

function updateFps(now) {
  fpsFrames++;
  if (now - lastFpsAt >= 500) {
    state.fps = Math.round(fpsFrames * 1000 / (now - lastFpsAt));
    fpsFrames = 0;
    lastFpsAt = now;
  }
}

function tick(now) {
  requestAnimationFrame(tick);
  if (!renderer) return;
  if (now >= nextSolveAt) {
    nextSolveAt = now + 33;
    sampleMocap(now);
    solveBody(now);
    solveFace();
  }
  resizeRenderer();
  renderFrame();
  updateFps(now);
}

function debugMotion() {
  if (!debugSnapshot || !models.body || !models.face) return null;
  const measure = (current, previous) => {
    let max = 0, changed = 0;
    for (let i = 0; i < current.length; i += 3) {
      const dx = current[i] - previous[i];
      const dy = current[i + 1] - previous[i + 1];
      const dz = current[i + 2] - previous[i + 2];
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 0.00005) changed++;
      if (dist > max) max = dist;
    }
    return { max, changed };
  };
  return {
    body: measure(models.body.positions.array, debugSnapshot.body),
    face: measure(models.face.positions.array, debugSnapshot.face),
  };
}

function colorBufferHash(colours) {
  if (!colours) return null;
  let hash = 2166136261;
  for (let i = 0; i < colours.length; i++) {
    hash ^= Math.round(colours[i] * 1000000);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function debugStats() {
  return {
    ready: state.modelsReady,
    shot: state.shot,
    mode: state.layout,
    layout: state.layout,
    shotLabel: SHOTS[state.shot].label,
    look: state.look,
    lashes: models.face?.lashes ? models.face.lashes.debugState() : null,
    brows: models.face?.brows ? models.face.brows.debugState() : null,
    browPaintHash: models.face ? colorBufferHash(models.face.colors.array) : null,
    bodyPaintHash: models.body ? colorBufferHash(models.body.colors.array) : null,
    groom: { open: state.groomOpen, tab: state.groomTab, lash: lashOptions(), brow: browOptions(), lip: lipOptions(), hair: hairOptions() },
    headSolverIdentitySlots: models.face?.solver ? models.face.solver.numIdentity : null,
    hair: models.face?.hair ? {
      styleId: models.face.hair.styleId, color: models.face.hair.color,
      vertices: models.face.hair.vertexCount, visible: models.face.hair.group.visible,
      meshes: models.face.hair.group.children.length,
    } : null,
    headTier: state.headTier,
    headTierResolved: state.headTierResolved,
    headTierDimensions: state.headTierDimensions,
    headTierLabel: headTierOption(state.headTierResolved).label,
    headTierChanging: state.headTierChanging,
    headTierError: state.headTierError,
    headIdentitySlots: state.headIdentity.length,
    clean: state.clean,
    settingsOpen: state.settingsOpen,
    settingsTab: state.settingsTab,
    photoPanelOpen: photoPanelIsOpen(),
    compareReset: state.compareReset,
    photoSuggestionReady: !!photoState.suggestion,
    photoSuggestion: photoState.suggestion ? {
      identity: photoState.suggestion.identity.map((value) => Math.round(value * 1000) / 1000),
      macros: photoState.suggestion.macros,
    } : null,
    cameraOn: state.cameraOn,
    trackerReady: state.trackerReady,
    bodyTrackerReady: state.bodyTrackerReady,
    bodyTrackerError: state.bodyTrackerError,
    hasFace: state.hasFace,
    gestures: state.gestures,
    fps: state.fps,
    debugOverride: !!state.debugOverride,
    debugBodyOverride: !!state.debugBodyOverride,
    bodyTracked: state.bodyTracked
      ? Object.fromEntries(Object.entries(state.bodyTracked).map(([key, value]) => [key, Math.round(value * 100) / 100]))
      : null,
    body: models.body ? {
      vertices: models.body.vertices,
      triangles: models.body.triangles,
      meshes: scenes.body.children.filter((child) => child.isMesh).length,
      materialColor: BLUE_DISPLAY,
      materialHasTexture: !!blueMaterial.map,
      materialType: blueMaterial.type,
      materialName: models.body.mesh.material.name,
      materialVertexColors: !!models.body.mesh.material.vertexColors,
      hasColourAttribute: !!models.body.colors,
    } : null,
    face: models.face ? {
      vertices: models.face.vertexCount,
      uvVertices: models.face.positions.count,
      triangles: models.face.triangles,
      parts: models.face.parts,
      meshes: scenes.face.children.filter((child) => child.isMesh).length,
      materialName: models.face.mesh.material.name,
      materialVertexColors: !!models.face.mesh.material.vertexColors,
      hasColourAttribute: !!models.face.colors,
    } : null,
    views: currentViews(),
    skinPalette: LOOK,
    yaw: SHOTS[state.shot].yaw || 0,
    elevation: SHOTS[state.shot].elevation || 0,
    faceZoom: state.layout === "face" ? FACE_ONLY_ZOOM : 1,
    expression: Array.from(state.faceEma).map((value) => Math.round(value * 1000) / 1000),
    poseDeg: Array.from(state.poseDeg, (value) => Math.round(value * 100) / 100),
  };
}

const api = {
  get mode() { return state.layout; },
  get layout() { return state.layout; },
  get shot() { return state.shot; },
  get look() { return state.look; },
  get ready() { return state.modelsReady; },
  get cameraOn() { return state.cameraOn; },
  get trackerReady() { return state.trackerReady; },
  get bodyTrackerReady() { return state.bodyTrackerReady; },
  get hasFace() { return state.hasFace; },
  get clean() { return state.clean; },
  get fps() { return state.fps; },
  get settingsOpen() { return state.settingsOpen; },
  get headTier() { return state.headTierResolved; },
  get lashes() { return state.lashes; },
  get groomOpen() { return state.groomOpen; },
  get error() { return state.fatal || state.cameraError || state.trackerError || state.bodyTrackerError; },
  setMode,
  setShot,
  setLayout,
  cycleLayout,
  setLook,
  setLashes,
  setGroomOpen,
  resetGroom,
  setClean,
  startCamera,
  stopCamera,
  setSettingsOpen,
  setHeadTier,
  resetParameters,
  syncFaceSettings,
  debug: {
    parameters() { return { head: parameterValues("head"), body: parameterValues("body") }; },
    setParameter(actor, kind, index, value) { return setParameter(actor, kind, index, value); },
    resetParameters(actor = null) { resetParameters(actor); return true; },
    applyMocap(bs = {}, deg = [0, 0, 0], seconds = 5, snap = true) {
      const cleanDeg = [Number(deg[0]) || 0, Number(deg[1]) || 0, Number(deg[2]) || 0];
      state.debugOverride = { bs: { ...bs }, deg: cleanDeg, until: performance.now() + seconds * 1000 };
      if (snap) {
        gnmExpression(bs, state.mirror, 1.15, state.faceEma);
        headBodyDriver = new HeadBodyDriver();
        headPose.v = cleanDeg.slice();
        state.poseDeg = cleanDeg.slice();
        state.headOffsets = null;
        state.overrideActive = true;
        applyMocapValues(bs, cleanDeg, true, performance.now());
      }
      return true;
    },
    applyBodyLandmarks(pose = null, hands = [], seconds = 5, snap = true) {
      const handList = Array.isArray(hands) ? hands : [];
      state.debugBodyOverride = {
        pose: pose || null,
        hands: handList,
        until: performance.now() + seconds * 1000,
      };
      if (snap) state.bodyTracked = retargetBody(pose || null, handList);
      return state.bodyTracked;
    },
    clearMocap() {
      state.debugOverride = null;
      state.debugBodyOverride = null;
    },
    snapshot() {
      if (!models.body || !models.face) return false;
      debugSnapshot = {
        body: new Float32Array(models.body.positions.array),
        face: new Float32Array(models.face.positions.array),
      };
      return true;
    },
    motion: debugMotion,
    stats: debugStats,
  },
};
window.__gnmEssence = api;

async function boot() {
  setupRenderer();
  bindUi();
  await loadHeadTierManifestData();
  buildSettings();
  syncGroomControls();
  setBackground(params.get("bg") || "#000000");
  setShot(state.shot, false);
  setLayout(state.layout, false);
  setLook(state.look, false);
  setCameraUi();
  resizeRenderer();
  requestAnimationFrame(tick);
  setLoadingDetail("Loading official GNM Body + GNM Head meshes…");
  await Promise.all([ensureBodyModel(), ensureFaceModel()]);
  if (state.headTierManifest) {
    const requestedOption = headTierOption(resolveHeadTier(state.headTier));
    setLoadingDetail(`Loading ${requestedOption.label} · ${requestedOption.short} identity data…`);
    await setHeadTier(state.headTier, { updateUrl: false });
  }
  applyLook();
  setLoadingDetail("Preparing the meshes…");
  solveBody(performance.now());
  solveFace();
  // Let one rendered frame land before removing the loading veil.
  await new Promise((resolve) => requestAnimationFrame(resolve));
  state.modelsReady = true;
  nextSolveAt = 0;
  document.body.classList.remove("loading");
  setStatus("Ready · click Start camera");
  if (state.autostart) startCamera();
}

boot().catch(showFatal);
