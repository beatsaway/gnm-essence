/**
 * Headless integration check for GNM Essence.
 *
 *   npm test
 *
 * Uses Chrome/Edge with a fake webcam. The fake pattern is not a human face,
 * so real MediaPipe expression tracking is verified separately from the
 * deterministic mocap-vector injection below. That injection runs through the
 * same expression + head-pose + head-driven-body path used by live tracking.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createStaticServer } from "../serve.mjs";
import { CDP, sleep } from "./cdp.mjs";
import { poseLandmarksOf, retargetBody } from "../src/body-tracker.js";
import { FACE_SYNC } from "../src/gnm-params.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const artifacts = path.join(root, "tests", "artifacts");
fs.mkdirSync(artifacts, { recursive: true });

function findChrome() {
  const candidates = [
    process.env.CHROME_EXE,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  ];
  const found = candidates.find((candidate) => candidate && fs.existsSync(candidate));
  if (!found) throw new Error("Chrome/Edge was not found. Set CHROME_EXE to a Chromium executable.");
  return found;
}

async function waitJson(url, timeout = 30000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    try {
      const response = await fetch(url);
      if (response.ok) return await response.json();
    } catch (error) { last = error; }
    await sleep(150);
  }
  throw new Error(`Timed out waiting for ${url}: ${last?.message || ""}`);
}

async function freePort() {
  const net = await import("node:net");
  return await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

const server = createStaticServer(root);
await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(0, "127.0.0.1", resolve);
});
const baseUrl = `http://127.0.0.1:${server.address().port}`;
const debugPort = await freePort();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "gnm-essence-check-"));
const chrome = spawn(findChrome(), [
  "--headless=new",
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--mute-audio",
  "--window-size=1500,960", "--hide-scrollbars",
  "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist",
  "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
  "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required",
  "about:blank",
], { stdio: "ignore", windowsHide: true });

let client = null;
let failed = false;
try {
  const version = await waitJson(`http://127.0.0.1:${debugPort}/json/version`);
  console.log(`Chrome: ${version.Browser}`);
  const target = await (await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: "PUT" })).json();
  client = new CDP(target.webSocketDebuggerUrl);
  await client.connect();
  await client.setViewport(1500, 960, 1);

  const stats = async () => JSON.parse(await client.evaluate("JSON.stringify(__gnmEssence.debug.stats())"));
  const shot = (name) => client.screenshot(path.join(artifacts, name));
  const waitReady = () => client.waitFor("!!window.__gnmEssence && __gnmEssence.ready === true", 180000);
  const waitLive = () => client.waitFor("__gnmEssence.cameraOn === true && __gnmEssence.trackerReady === true && __gnmEssence.bodyTrackerReady === true", 300000);

  // 1. Normal interactive landing state, before the camera button is pressed.
  await client.navigate(`${baseUrl}/?view=0`, 500);
  await waitReady();
  await sleep(700);
  let s = await stats();
  console.log("Initial:", JSON.stringify(s));
  assert.equal(s.ready, true);
  assert.equal(s.shot, "0");
  assert.equal(s.mode, "both");
  assert.equal(s.layout, "both");
  assert.equal(s.look, "blue");
  assert.equal(s.cameraOn, false);
  assert.equal(s.trackerReady, false);
  assert.equal(s.bodyTrackerReady, false);
  assert.equal(s.body.vertices, 37105, "full official GNM Body vertex count");
  assert.equal(s.body.triangles, 72464, "all official visible GNM Body triangles, including inner geometry");
  assert.equal(s.face.vertices, 17821, "official GNM Head solver vertices");
  assert.equal(s.face.uvVertices, 18437);
  assert.equal(s.face.triangles, 33788);
  assert.deepEqual(s.face.parts, ["skin_left", "skin_right", "teeth", "tongue", "eyeballs"]);
  assert.equal(s.body.meshes, 1);
  assert.equal(s.face.meshes, 3, "GNM Head mesh plus procedural eyelashes and eyebrow hair");
  assert.equal(s.lashes.visible, false, "lashes are hidden in the raw Blue look");
  assert.equal(s.brows.visible, false, "brows are hidden in the raw Blue look");
  assert.equal(s.lashes.strands, 148, "default 50 upper + 24 lower lashes per eye");
  assert.deepEqual(s.lashes.upper, { left: 50, right: 50 });
  assert.deepEqual(s.lashes.lower, { left: 24, right: 24 });
  assert.equal(s.lashes.meshVertices, 1480, "148 strands × 5 ribbon rings × 2 sides");
  assert.equal(s.brows.strands, 280, "default 140 eyebrow hairs per brow");
  assert.equal(s.brows.left.strands, 140);
  assert.equal(s.brows.right.strands, 140);
  assert.equal(s.brows.meshVertices, 2240, "280 brow hairs × 4 ribbon rings × 2 sides");
  assert.deepEqual(s.groom.lash, { length: 1, style: "natural", density: 50, lower: true, arc: 0.75 });
  assert.deepEqual(s.groom.brow, { length: 0.7, style: "natural", density: 140, scaleX: 1, scaleY: 1, angle: 0 });
  assert.deepEqual(s.groom.lip, { color: "#8f514c", finish: "matte", width: 0, upper: 0, lower: 0, pout: 0 });
  assert.deepEqual(s.groom.hair, { styleId: "none", color: "#2b1b15" });
  assert.equal(s.hair.styleId, "none");
  assert.equal(s.hair.vertices, 0);
  assert.equal(s.hair.meshes, 0);
  assert.equal(s.hair.visible, false, "no hair is shown in Blue look");
  assert.equal(s.headSolverIdentitySlots, s.headTierDimensions + 4, "four local lip sculpt rows follow the active official identity rows");
  assert.deepEqual(s.lashes.arcActive, { upper: { left: 142, right: 141 }, lower: { left: 70, right: 70 } });
  assert.equal(s.brows.active.left, 461, "default brow area keeps 461 active root anchors");
  const initialBrowPaintHash = s.browPaintHash;
  assert.equal(typeof initialBrowPaintHash, "number");
  const initialBodyPaintHash = s.bodyPaintHash;
  assert.equal(typeof initialBodyPaintHash, "number");
  assert.equal(s.groom.open, false);
  assert.equal(await client.evaluate("document.getElementById('groom-btn').hidden === false && getComputedStyle(document.getElementById('groom-btn')).display !== 'none' && document.getElementById('groom-popover').hidden === true"), true, "Groom icon is always available; popover starts closed");
  assert.equal(s.body.materialColor, "#1c67ff");
  assert.equal(s.body.materialHasTexture, false, "the blue pass uses no texture map");
  assert.equal(s.body.materialType, "MeshStandardMaterial");
  assert.equal(s.body.materialName, "gnm-blue-mesh");
  assert.equal(s.body.hasColourAttribute, true, "body also carries the skin-look colour buffer");
  assert.equal(s.face.materialName, "gnm-blue-mesh");
  assert.equal(s.face.hasColourAttribute, true, "face carries the skin-look colour buffer");
  assert.deepEqual(s.views.map((view) => view.name), ["body", "face"]);
  assert.equal(await client.evaluate("getComputedStyle(document.getElementById('hud')).display !== 'none'"), true);
  await shot("gnm-essence-ui.png");

  // Regression guards for the live Pose -> GNM Body path. MediaPipe Tasks
  // Vision emits PoseLandmarker results under `landmarks` (not `poseLandmarks`).
  const sentinel = [{ x: 0.5, y: 0.5, visibility: 1 }];
  assert.equal(poseLandmarksOf({ landmarks: [sentinel] }), sentinel, "PoseLandmarker `landmarks` result is read");
  assert.equal(poseLandmarksOf({ poseLandmarks: [sentinel] }), sentinel, "legacy/wrapped poseLandmarks result is read");
  assert.equal(poseLandmarksOf({ landmarks: [] }), null);
  const armProbe = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.99 }));
  armProbe[11] = { x: 0.62, y: 0.42, z: 0, visibility: 0.99 }; // screen-right shoulder
  armProbe[13] = { x: 0.7, y: 0.3, z: 0, visibility: 0.99 };
  armProbe[15] = { x: 0.64, y: 0.16, z: 0, visibility: 0.99 };
  armProbe[23] = { x: 0.58, y: 0.75, z: 0, visibility: 0.99 };
  for (const i of [12, 14, 16]) armProbe[i].visibility = 0;
  const armValues = retargetBody(armProbe, []);
  assert.ok(armValues.l_arm_lift > 80, "screen-right raised pose maps to the GNM left arm");
  assert.ok(armValues.l_elbow > 50, "screen-right bent pose maps to the GNM left elbow");
  assert.ok(!("r_arm_lift" in armValues), "an occluded opposite arm is not driven by the visible arm");

  // 1b. GNM parameter drawer: official identity PC vectors + expression offsets.
  await client.evaluate("document.getElementById('settings-btn').click(); true");
  await client.waitFor("__gnmEssence.settingsOpen === true", 3000);
  await sleep(500);
  s = await stats();
  assert.equal(s.settingsOpen, true);
  assert.equal(s.settingsTab, "head");
  assert.equal(await client.evaluate("document.getElementById('settings-btn').getAttribute('aria-expanded')"), "true");
  assert.equal(await client.evaluate("document.getElementById('settings-panel').classList.contains('open')"), true);
  assert.equal(await client.evaluate("document.getElementById('hud').getBoundingClientRect().width === window.innerWidth"), true, "header stays full width");
  assert.equal(await client.evaluate("document.getElementById('stage').getBoundingClientRect().width < window.innerWidth"), true, "canvas yields room to the drawer");
  assert.equal(s.views.length, 2);
  assert.equal(s.views[1].y, 0, "Both stays side-by-side with the drawer open on desktop");
  assert.equal(s.headTier, "auto", "Head identity detail defaults to Auto");
  assert.ok(["balanced", "classic"].includes(s.headTierResolved), "Auto resolves to Balanced or Classic for this device");
  assert.equal(s.headIdentitySlots, 253, "all 253 Head identity slots are kept in memory");
  assert.equal(s.headTierError, null);
  const settingsOverview = JSON.parse(await client.evaluate(`JSON.stringify((()=>{
    const all = [...document.querySelectorAll('#settings-scroll input')];
    const count = (actor, kind) => all.filter((input) => input.dataset.actor === actor && input.dataset.kind === kind).length;
    const identityInputs = all.filter((input) => input.dataset.actor === 'head' && input.dataset.kind === 'identity');
    const visibleHeadIdentity = identityInputs.filter((input) => !input.closest('.param-row').hidden && !input.closest('.param-group').hidden).length;
    const headGroups = [...document.querySelectorAll('#settings-head details')];
    return {
      all: all.length,
      counts: {
        head: { identity: count('head', 'identity'), expression: count('head', 'expression') },
        body: { identity: count('body', 'identity'), expression: count('body', 'expression') },
      },
      visibleHeadIdentity,
      visible: [...document.querySelectorAll('[data-actor-pane]')].filter((pane) => !pane.hidden).map((pane) => pane.dataset.actorPane),
      headGroups: headGroups.filter((group) => !group.hidden).map((group) => group.querySelector('summary').textContent),
      headGroupTotal: headGroups.length,
      bodyGroups: [...document.querySelectorAll('#settings-body details')].map((group) => group.querySelector('summary').textContent),
      tierValue: document.getElementById('head-tier-select')?.value,
      tierOptions: [...(document.getElementById('head-tier-select')?.options || [])].map((option) => option.value),
    };
  })())`));
  console.log("Settings drawer:", JSON.stringify(settingsOverview));
  assert.equal(settingsOverview.all, 332, "all Head/expression/Body inputs exist");
  assert.deepEqual(settingsOverview.counts, {
    head: { identity: 253, expression: 21 }, body: { identity: 42, expression: 16 },
  });
  assert.equal(settingsOverview.visibleHeadIdentity, s.headTierDimensions, "only the active Head identity tier rows are visible");
  assert.deepEqual(settingsOverview.visible, ["head"]);
  assert.equal(settingsOverview.headGroupTotal, 11, "core identity + extra identity groups + expression groups exist");
  assert.ok(settingsOverview.headGroups.includes("Head shape5"));
  assert.ok(settingsOverview.headGroups.includes("Left eye5"));
  assert.equal(settingsOverview.bodyGroups.length, 6);
  assert.equal(settingsOverview.tierValue, "auto");
  assert.deepEqual(settingsOverview.tierOptions, ["auto", "classic", "balanced", "high", "studio"]);
  await shot("gnm-settings-head.png");
  await client.evaluate("document.querySelector('[data-settings-tab=\"body\"]').click(); true");
  await sleep(300);
  s = await stats();
  assert.equal(s.settingsTab, "body");
  assert.deepEqual(JSON.parse(await client.evaluate("JSON.stringify([...document.querySelectorAll('[data-actor-pane]')].filter((pane) => !pane.hidden).map((pane) => pane.dataset.actorPane))")), ["body"]);
  await shot("gnm-settings-body.png");

  const setSlider = async (actor, kind, index, value) => JSON.parse(await client.evaluate(`(()=>{
    const input = document.querySelector('#settings-scroll input[data-actor="${actor}"][data-kind="${kind}"][data-index="${index}"]');
    if (!input) return JSON.stringify({ missing: true });
    input.value = ${JSON.stringify(String(value))};
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const row = input.closest('.param-row');
    return JSON.stringify({ value: input.value, shown: row.querySelector('.param-value').textContent, label: row.querySelector('.param-name').textContent });
  })()`));
  const parameterState = async () => JSON.parse(await client.evaluate("JSON.stringify(__gnmEssence.debug.parameters())"));
  const settingsMotion = async () => JSON.parse(await client.evaluate("JSON.stringify(__gnmEssence.debug.motion())"));
  let slider;

  // 1b2. GNM Head identity detail tiers: lazy official rows, active-row counts,
  // extended identity deformation and values surviving tier switches.
  await client.evaluate("document.querySelector('[data-settings-tab=\"head\"]').click(); true");
  await sleep(200);
  const visibleHeadIdentityCount = async () => Number(await client.evaluate("[...document.querySelectorAll('#settings-scroll input[data-actor=\"head\"][data-kind=\"identity\"]')].filter((input) => !input.closest('.param-row').hidden && !input.closest('.param-group').hidden).length"));
  const changeHeadTier = async (choice, dimensions, resolved = choice) => {
    await client.evaluate(`(()=>{const select=document.getElementById('head-tier-select');select.value=${JSON.stringify(choice)};select.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
    await client.waitFor(`(()=>{const stat=__gnmEssence.debug.stats();return stat.headTier === ${JSON.stringify(choice)} && stat.headTierResolved === ${JSON.stringify(resolved)} && stat.headTierDimensions === ${dimensions} && stat.headTierChanging === false;})()`, 180000);
    await sleep(500);
    return stats();
  };
  await client.evaluate("__gnmEssence.debug.snapshot(); true");
  await sleep(100);
  let tierState = await changeHeadTier("classic", 10);
  let tierMotion = await settingsMotion();
  assert.equal(tierMotion.face.max, 0, "Classic 10D with zero extras leaves the classic geometry unchanged");
  assert.equal(await visibleHeadIdentityCount(), 10);
  assert.equal(await client.evaluate("document.querySelectorAll('#settings-head .param-group[data-extra-tier=\"true\"]:not([hidden])').length"), 0);
  tierState = await changeHeadTier("high", 96);
  tierMotion = await settingsMotion();
  assert.equal(tierMotion.face.max, 0, "High 96D adds zero-valued rows without changing geometry");
  assert.equal(await visibleHeadIdentityCount(), 96);
  tierState = await changeHeadTier("studio", 253);
  tierMotion = await settingsMotion();
  assert.equal(tierMotion.face.max, 0, "Full 253D adds zero-valued rows without changing geometry");
  assert.equal(await visibleHeadIdentityCount(), 253);
  assert.equal(tierState.headTierDimensions, 253);
  assert.equal(tierState.headTierError, null);
  await client.evaluate("__gnmEssence.debug.snapshot(); true");
  await sleep(100);
  slider = await setSlider("head", "identity", 11, 1);
  assert.deepEqual(slider, { value: "1", shown: "1.00", label: "Head 006" });
  await sleep(600);
  const extendedMoved = await settingsMotion();
  console.log("Full 253D extended Head 006:", JSON.stringify(extendedMoved.face));
  assert.ok(extendedMoved.face.max > 0.001 && extendedMoved.face.changed > 1000, "official extended Head identity row deforms the mesh");
  assert.equal((await parameterState()).head.identity[11], 1);
  await shot("gnm-head-tier-253d.png");
  tierState = await changeHeadTier("classic", 10);
  assert.equal(await visibleHeadIdentityCount(), 10);
  assert.equal((await parameterState()).head.identity[11], 1, "extended Head value survives switching down to Classic");
  assert.equal(await client.evaluate("document.querySelector('#settings-scroll input[data-actor=\"head\"][data-kind=\"identity\"][data-index=\"11\"]').closest('.param-row').hidden"), true);
  await client.evaluate("document.getElementById('settings-reset').click(); true");
  await sleep(250);
  assert.equal((await parameterState()).head.identity[11], 0, "Reset clears extended Head identity rows too");
  tierState = await changeHeadTier("balanced", 32);
  assert.equal(await visibleHeadIdentityCount(), 32);
  console.log("Head identity tiers: Classic 10D → High 96D → Full 253D → Classic → Balanced 32D; extended row deformation and persistence verified");

  // Head identity: real GNM Head identity vector writes deform the standalone Head.
  await client.evaluate("document.querySelector('[data-settings-tab=\"head\"]').click(); document.querySelector('[data-settings-tab=\"head\"]').blur(); __gnmEssence.debug.snapshot(); true");
  slider = await setSlider("head", "identity", 0, 2);
  assert.deepEqual(slider, { value: "2", shown: "2.00", label: "Head PC 1" });
  await sleep(500);
  let settingsMoved = await settingsMotion();
  console.log("Settings Head identity:", JSON.stringify(settingsMoved));
  assert.ok(settingsMoved.face.max > 0.005 && settingsMoved.face.changed > 1000, "Head identity PC deforms the GNM Head mesh");
  assert.equal((await parameterState()).head.identity[0], 2);

  await client.evaluate("__gnmEssence.debug.snapshot(); true");
  slider = await setSlider("head", "expression", 10, 1.5);
  assert.deepEqual(slider, { value: "1.5", shown: "1.50", label: "Lower face 1" });
  await sleep(500);
  settingsMoved = await settingsMotion();
  console.log("Settings Head expression:", JSON.stringify(settingsMoved));
  assert.ok(settingsMoved.face.max > 0.005 && settingsMoved.face.changed > 500, "Head expression offset deforms the GNM Head mesh");
  assert.equal((await parameterState()).head.expression[10], 1.5);

  // Body identity + expression: GNMBody uses independent vectors.
  await client.evaluate("document.querySelector('[data-settings-tab=\"body\"]').click(); document.querySelector('[data-settings-tab=\"body\"]').blur(); __gnmEssence.debug.snapshot(); true");
  slider = await setSlider("body", "identity", 24, 2);
  assert.deepEqual(slider, { value: "2", shown: "2.00", label: "Face PC 1" });
  await sleep(500);
  settingsMoved = await settingsMotion();
  console.log("Settings Body identity:", JSON.stringify(settingsMoved));
  assert.ok(settingsMoved.body.max > 0.005 && settingsMoved.body.changed > 1000, "Body identity PC deforms the GNM Body mesh");
  assert.equal(settingsMoved.face.max, 0, "Body identity does not change the separate GNM Head");
  assert.equal((await parameterState()).body.identity[24], 2);

  await client.evaluate("__gnmEssence.debug.snapshot(); true");
  slider = await setSlider("body", "expression", 8, 1.5);
  assert.deepEqual(slider, { value: "1.5", shown: "1.50", label: "Lower face 1" });
  await sleep(500);
  settingsMoved = await settingsMotion();
  console.log("Settings Body expression:", JSON.stringify(settingsMoved));
  assert.ok(settingsMoved.body.max > 0.005 && settingsMoved.body.changed > 1000, "Body expression offset deforms the GNM Body mesh");
  assert.equal((await parameterState()).body.expression[8], 1.5);

  // Reset all → every parameters zero again; Escape closes; S toggles.
  await client.evaluate("document.getElementById('settings-reset').blur(); document.getElementById('settings-reset').click(); true");
  await sleep(250);
  const resetValues = await parameterState();
  assert.ok(Object.values(resetValues).every((actor) => [...actor.identity, ...actor.expression].every((value) => value === 0)), "Reset zeroes all GNM identity/expression vectors");
  assert.equal(await client.evaluate("[...document.querySelectorAll('#settings-scroll input')].every((input) => input.value === '0')"), true);

  // Face sync: fitted Head identity ↔ Body Face-build matrices + expression map.
  await client.evaluate("__gnmEssence.debug.setParameter('head','identity',0,1); __gnmEssence.debug.setParameter('head','identity',2,-0.5); __gnmEssence.debug.setParameter('head','expression',10,1.5); __gnmEssence.debug.snapshot(); true");
  await sleep(250);
  await client.evaluate("document.getElementById('sync-head-to-body').click(); true");
  await sleep(600);
  let synced = await parameterState();
  settingsMoved = await settingsMotion();
  assert.equal((await stats()).settingsTab, "body", "Head → Body switches to the Body tab");
  assert.deepEqual(synced.head.identity.slice(0, 5), [1, 0, -0.5, 0, 0], "Head → Body keeps the source Head identity");
  assert.deepEqual(
    synced.body.identity.slice(24, 34).map((value) => Number(value.toFixed(2))),
    [-0.75, -0.5, -0.25, -0.45, 0.2, 0.05, 0.2, 0, 0.1, 0.05],
    "Head identity maps through the fitted matrix into Body Face build",
  );
  assert.equal(synced.body.expression[8], 0.75, "Head expression offset maps into Body expression");
  assert.ok(settingsMoved.body.max > 0.001 && settingsMoved.body.changed > 1000, "Head → Body sync deforms the GNM Body mesh");
  console.log("Face sync Head → Body:", JSON.stringify({ bodyFace: synced.body.identity.slice(24, 34), bodyExpression: synced.body.expression, motion: settingsMoved.body }));

  await client.evaluate("__gnmEssence.resetParameters(); true");
  const syncBodyFace = [1.45, 2.8, 2.9, -2.6, -2.95, 2.35, -1.55, -2.75, -2.4, 2.75];
  await client.evaluate(`(()=>{const values=${JSON.stringify(syncBodyFace)}; values.forEach((value, i) => __gnmEssence.debug.setParameter('body', 'identity', 24 + i, value)); __gnmEssence.debug.setParameter('body', 'expression', 8, 1.5); __gnmEssence.debug.snapshot(); return true;})()`);
  await sleep(250);
  await client.evaluate("document.getElementById('sync-body-to-head').click(); true");
  await sleep(600);
  synced = await parameterState();
  settingsMoved = await settingsMotion();
  assert.equal((await stats()).settingsTab, "head", "Body → Head switches to the Head tab");
  assert.deepEqual(synced.body.identity.slice(24, 34).map((value) => Number(value.toFixed(2))), syncBodyFace, "Body → Head keeps the source Body Face build");
  assert.deepEqual(synced.head.identity.slice(0, 10).map((value) => Number(value.toFixed(2))), [-0.05, -0.05, 0.1, -0.1, -0.3, 0, 0, 0, 0, 0], "Body Face build maps through the fitted matrix into Head identity");
  assert.ok(synced.head.identity.slice(10).every((value) => value === 0), "Body → Head zeroes extended Head identity it cannot estimate");
  assert.equal(synced.head.expression[10], 3, "Body expression maps back into Head expression");
  assert.ok(settingsMoved.face.max > 0.001 && settingsMoved.face.changed > 1000, "Body → Head sync deforms the GNM Head mesh");
  console.log("Face sync Body → Head:", JSON.stringify({ headIdentity: synced.head.identity.slice(0, 10), headSlots: synced.head.identity.length, headExpression10: synced.head.expression[10], motion: settingsMoved.face }));

  await client.evaluate("__gnmEssence.resetParameters(); true");
  await sleep(200);
  const afterSyncReset = await parameterState();
  assert.ok(Object.values(afterSyncReset).every((actor) => [...actor.identity, ...actor.expression].every((value) => value === 0)), "Reset after sync returns to neutral");

  // 1c. Photo upload is an inline reveal panel under Upload photo — no modal.
  // Upload reveals it and invokes the picker; a drag/drop on the panel or row works.
  assert.equal(await client.evaluate("(()=>{const b=document.getElementById('photo-upload-btn');const r=b.getBoundingClientRect();return !!b && r.width>0 && r.height>0;})()"), true, "Upload photo button is visible in Settings");
  assert.equal((await stats()).photoPanelOpen, false, "photo panel starts collapsed");
  const reveal = JSON.parse(await client.evaluate(`(()=>{
    const input = document.getElementById('photo-file');
    const originalClick = input.click;
    let pickerCalls = 0;
    input.click = function () { pickerCalls++; };
    document.getElementById('photo-upload-btn').click();
    input.click = originalClick;
    const button = document.getElementById('photo-upload-btn');
    const panel = document.getElementById('photo-panel');
    const settings = document.getElementById('settings-panel').getBoundingClientRect();
    const rect = panel.getBoundingClientRect();
    return JSON.stringify({
      pickerCalls, open: !panel.hidden, expanded: button.getAttribute('aria-expanded'),
      inSettings: rect.left >= settings.left && rect.right <= settings.right + 0.5 && rect.top >= 44,
      emptyShown: !document.getElementById('photo-drop-empty').hidden,
      emptyText: document.getElementById('photo-drop-empty').textContent,
    });
  })()`));
  console.log("Upload reveal:", JSON.stringify(reveal));
  assert.equal(reveal.pickerCalls, 1, "Upload photo opens the picker");
  assert.equal(reveal.open, true);
  assert.equal(reveal.expanded, "true");
  assert.equal(reveal.inSettings, true, "photo panel is inside the Settings drawer below Upload photo");
  assert.equal(reveal.emptyShown, true);
  assert.equal(reveal.emptyText, "Drop a face photo here");

  await client.evaluate(`(async()=>{
    const blob = await fetch('/tests/artifacts/gnm-face-blue.png').then((response) => response.blob());
    const file = new File([blob], 'gnm-face-blue.png', { type: 'image/png' });
    const transfer = new DataTransfer(); transfer.items.add(file);
    const zone = document.getElementById('photo-dropzone');
    zone.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    return true;
  })()`);
  await client.waitFor("__gnmEssence.debug.stats().photoSuggestionReady === true || (document.getElementById('photo-error') && !document.getElementById('photo-error').hidden)", 180000);
  await sleep(500);
  s = await stats();
  const photoError = await client.evaluate("document.getElementById('photo-error').hidden ? '' : document.getElementById('photo-error').textContent");
  assert.equal(photoError, "", "the GNM face fixture dropped on the panel is detected");
  assert.equal(s.photoPanelOpen, true);
  assert.equal(s.photoSuggestionReady, true);
  assert.equal(s.photoSuggestion.identity.length, 10);
  assert.ok(s.photoSuggestion.identity.some((value) => Math.abs(value) > 0.01), "photo suggestions are non-neutral");
  assert.equal(await client.evaluate("document.querySelectorAll('#photo-macro-bars .photo-macro-row').length"), 7);
  assert.equal(await client.evaluate("document.getElementById('photo-apply-btn').disabled"), false);
  assert.equal(await client.evaluate("document.getElementById('photo-drop-empty').hidden"), true);
  const photoSuggestion = s.photoSuggestion;
  console.log("Photo suggestion:", JSON.stringify(photoSuggestion));
  await shot("gnm-photo-panel.png");
  await client.evaluate("__gnmEssence.debug.snapshot(); true");
  await sleep(100);
  await client.evaluate("document.getElementById('photo-apply-btn').click(); true");
  await sleep(900);
  s = await stats();
  assert.equal(s.photoPanelOpen, false);
  assert.equal(await client.evaluate("document.getElementById('photo-panel').hidden"), true);
  assert.equal(s.settingsTab, "body", "photo Apply switches to the Body tab");
  await shot("gnm-photo-applied.png");
  const photoParams = await parameterState();
  const snapToStep = (value) => Number((Math.round((Math.max(-3, Math.min(3, value)) + 3) / 0.05) * 0.05 - 3).toFixed(4));
  const expectedHead = photoSuggestion.identity.map(snapToStep);
  const expectedBody = FACE_SYNC.headToBody.map((row) => snapToStep(row.reduce((sum, weight, i) => sum + weight * expectedHead[i], 0)));
  assert.deepEqual(photoParams.head.identity.slice(0, 10).map((value) => Number(value.toFixed(4))), expectedHead, "photo sets the snapped Head identity");
  assert.ok(photoParams.head.identity.slice(10).every((value) => value === 0), "photo Apply zeroes extended Head identity rows it does not estimate");
  assert.deepEqual(photoParams.body.identity.slice(24, 34).map((value) => Number(value.toFixed(4))), expectedBody, "photo auto-maps Head identity into Body Face build");
  const photoMoved = await settingsMotion();
  assert.ok(photoMoved.face.max > 0.001 && photoMoved.face.changed > 1000, "photo identity deforms the GNM Head");
  assert.ok(photoMoved.body.max > 0.001 && photoMoved.body.changed > 1000, "photo auto-sync deforms the GNM Body");
  console.log("Photo applied:", JSON.stringify({ head: photoParams.head.identity.slice(0, 10), headSlots: photoParams.head.identity.length, bodyFace: photoParams.body.identity.slice(24, 34), motion: photoMoved }));
  await client.evaluate("__gnmEssence.resetParameters(); true");
  await sleep(200);

  // Drop a blank image onto the upload row while the panel is collapsed: it
  // must reveal the panel and reject with an error, with Apply disabled.
  await client.evaluate(`(async()=>{
    const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 320;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#20242b'; ctx.fillRect(0, 0, 320, 320);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const file = new File([blob], 'blank.png', { type: 'image/png' });
    const transfer = new DataTransfer(); transfer.items.add(file);
    const row = document.getElementById('photo-row');
    row.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    row.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    return true;
  })()`);
  await client.waitFor("__gnmEssence.debug.stats().photoPanelOpen === true && document.getElementById('photo-error') && !document.getElementById('photo-error').hidden", 30000);
  const noFaceError = await client.evaluate("document.getElementById('photo-error').textContent");
  console.log("Photo no-face error:", noFaceError);
  assert.match(noFaceError, /No face found/);
  assert.equal(await client.evaluate("document.getElementById('photo-apply-btn').disabled"), true);
  assert.equal((await stats()).photoPanelOpen, true);
  assert.equal((await stats()).photoSuggestionReady, false);
  await client.evaluate("document.getElementById('photo-close').click(); true");
  await sleep(250);
  assert.equal((await stats()).photoPanelOpen, false);

  // Hold reset: press and hold → render neutral; release → restore current values.
  await client.evaluate("__gnmEssence.debug.setParameter('head','identity',0,1); __gnmEssence.debug.setParameter('head','expression',10,1.5); true");
  await sleep(500);
  await client.evaluate("__gnmEssence.debug.snapshot(); true");
  await sleep(100);
  const holdButton = JSON.parse(await client.evaluate("JSON.stringify((()=>{const b=document.getElementById('compare-reset-btn');const r=b.getBoundingClientRect();return {text:b.textContent,w:r.width,h:r.height,aria:b.getAttribute('aria-pressed')}})())"));
  assert.ok(holdButton.w > 0 && holdButton.h > 0, "Hold reset button is visible in the Settings top bar");
  assert.equal(holdButton.text, "Hold reset");
  assert.equal(holdButton.aria, "false");
  await client.evaluate("(()=>{const b=document.getElementById('compare-reset-btn');b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:515,pointerType:'mouse',button:0,isPrimary:true}));return true;})()");
  await sleep(500);
  s = await stats();
  assert.equal(s.compareReset, true, "holding Hold reset enters comparison");
  assert.equal(await client.evaluate("document.getElementById('compare-reset-btn').getAttribute('aria-pressed')"), "true");
  const heldParams = await parameterState();
  assert.equal(heldParams.head.identity[0], 1, "Hold reset does not erase the stored Head identity");
  assert.equal(heldParams.head.expression[10], 1.5, "Hold reset does not erase the stored expression offset");
  const whileHeld = await settingsMotion();
  console.log("Hold reset → neutral:", JSON.stringify(whileHeld));
  assert.ok(whileHeld.face.max > 0.002 && whileHeld.face.changed > 1000, "Hold reset renders the neutral Head while held");
  await client.evaluate("(()=>{const b=document.getElementById('compare-reset-btn');b.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,cancelable:true,pointerId:515,pointerType:'mouse',button:0,isPrimary:true}));return true;})()");
  await sleep(500);
  s = await stats();
  assert.equal(s.compareReset, false, "releasing Hold reset exits comparison");
  assert.equal(await client.evaluate("document.getElementById('compare-reset-btn').getAttribute('aria-pressed')"), "false");
  const afterRelease = await settingsMotion();
  console.log("Hold reset → restored:", JSON.stringify(afterRelease));
  assert.ok(afterRelease.face.max < 0.0001, "releasing Hold reset restores the current Head geometry");
  const restoredHoldParams = await parameterState();
  assert.equal(restoredHoldParams.head.identity[0], 1);
  assert.equal(restoredHoldParams.head.expression[10], 1.5);
  await client.evaluate("__gnmEssence.resetParameters(); true");
  await sleep(200);

  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); true");
  await sleep(250);
  assert.equal((await stats()).settingsOpen, false);
  assert.equal(await client.evaluate("document.getElementById('stage').getBoundingClientRect().width === window.innerWidth"), true);
  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'s'})); true");
  await sleep(300);
  assert.equal((await stats()).settingsOpen, true);
  await client.evaluate("document.getElementById('settings-close').click(); true");
  await sleep(250);
  assert.equal((await stats()).settingsOpen, false);
  console.log("Settings reset / face sync / Escape / S toggle passed");

  // 2. Start camera with the real button; fake camera makes MediaPipe load locally.
  await client.evaluate("document.getElementById('start-camera').click(); true");
  await client.waitFor("__gnmEssence.cameraOn === true", 120000);
  await waitLive();
  await sleep(700);
  s = await stats();
  console.log("Live:", JSON.stringify({ cameraOn: s.cameraOn, trackerReady: s.trackerReady, bodyTrackerReady: s.bodyTrackerReady, fps: s.fps, views: s.views.map((v) => v.name) }));
  assert.equal(s.cameraOn, true);
  assert.equal(s.trackerReady, true);
  assert.equal(s.bodyTrackerReady, true, "MediaPipe Pose + Hand landmarkers loaded");
  assert.equal(s.bodyTrackerError, null);
  assert.equal(await client.evaluate("document.body.classList.contains('camera-on')"), true);

  // 3. Clean OBS state. Digits 0–9 are shared camera angles for both meshes.
  await client.evaluate("__gnmEssence.setClean(true); true");
  await client.waitFor("__gnmEssence.clean === true && __gnmEssence.shot === '0'", 5000);
  await sleep(700);
  assert.equal(await client.evaluate("getComputedStyle(document.getElementById('hud')).display === 'none' && document.getElementById('hint') === null"), true);
  assert.equal(await client.evaluate("getComputedStyle(document.body).cursor !== 'none' && getComputedStyle(document.getElementById('stage')).cursor !== 'none'"), true, "Hide UI keeps the mouse cursor visible");
  assert.equal(await client.evaluate("document.getElementById('angle-select').options.length"), 10);
  await shot("gnm-body-face-blue.png");
  console.log("Saved: tests/artifacts/gnm-body-face-blue.png");
  const expectedAngles = {
    0: [0, 0], 1: [-30, 0], 2: [-80, 0], 3: [-145, 8], 4: [180, 0],
    5: [145, 8], 6: [80, 0], 7: [30, 0], 8: [-28, 22], 9: [28, -14],
  };
  for (const id of ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]) {
    await client.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'${id}'})); true`);
    await sleep(500);
    s = await stats();
    assert.equal(s.shot, id, `digit ${id} selects camera angle ${id}`);
    assert.equal(s.layout, "both", "digits change angle, not layout");
    assert.equal(s.look, "blue");
    assert.deepEqual(s.views.map((view) => view.name), ["body", "face"], "both meshes use the chosen angle");
    assert.deepEqual([s.yaw, s.elevation], expectedAngles[id], `camera angle ${id}`);
    await shot(`gnm-angle-${id}.png`);
  }

  // F cycles layout only: Both → Face → Body → Both, keeping the angle.
  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'0'})); true");
  await sleep(350);
  for (const [layout, viewNames, buttonText] of [
    ["face", ["face"], "Face"],
    ["body", ["body"], "Body"],
    ["both", ["body", "face"], "Both"],
  ]) {
    await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'f'})); true");
    await sleep(600);
    s = await stats();
    assert.equal(s.layout, layout, `F switches layout to ${layout}`);
    assert.equal(s.shot, "0", "layout switching keeps the angle");
    assert.deepEqual(s.views.map((view) => view.name), viewNames, `${layout} layout views`);
    assert.equal(s.faceZoom, layout === "face" ? 1.22 : 1, `${layout} Face framing zoom`);
    assert.equal(await client.evaluate("document.getElementById('layout-btn').textContent"), buttonText);
    if (layout === "face") await shot("gnm-face-blue.png");
    if (layout === "body") await shot("gnm-body-blue.png");
  }
  console.log("Layout/F toggle: face, body, both with angle 0");

  // 4. Inject the same semantic values live tracking produces and verify both solvers moved.
  await client.evaluate("__gnmEssence.setShot('0'); true");
  await sleep(500);
  assert.equal(await client.evaluate("__gnmEssence.debug.snapshot()"), true);
  await client.evaluate("__gnmEssence.debug.applyMocap({jawOpen:0.65,mouthSmileLeft:0.85,mouthSmileRight:0.85,eyeSquintLeft:0.2,eyeSquintRight:0.2,browInnerUp:0.35},[4,18,3],8,true); true");
  await sleep(1700);
  s = await stats();
  const motion = JSON.parse(await client.evaluate("JSON.stringify(__gnmEssence.debug.motion())"));
  console.log("Mocap motion:", JSON.stringify(motion));
  console.log("Mocap state:", JSON.stringify({ hasFace: s.hasFace, poseDeg: s.poseDeg, expressionMax: Math.max(...s.expression.map(Math.abs)), fps: s.fps }));
  assert.equal(s.hasFace, true);
  assert.equal(s.debugOverride, true);
  assert.equal(s.poseDeg[0], 4);
  assert.equal(s.poseDeg[1], 18);
  assert.equal(s.poseDeg[2], 3);
  assert.ok(Math.max(...s.expression.map(Math.abs)) > 0.3, "expression vector is active");
  assert.ok(motion.body.max > 0.01, "the GNM Body moves with the injected mocap");
  assert.ok(motion.body.changed > 1000, "many GNM Body vertices move");
  assert.ok(motion.face.max > 0.01, "the GNM Face moves with the injected mocap");
  assert.ok(motion.face.changed > 100, "many GNM Face vertices move");
  await shot("gnm-body-face-blue-smile.png");
  console.log("Saved: tests/artifacts/gnm-body-face-blue-smile.png");

  await client.evaluate("__gnmEssence.setLayout('body'); true");
  await sleep(700);
  await shot("gnm-body-blue-smile.png");
  await client.evaluate("__gnmEssence.setLayout('face'); true");
  await sleep(700);
  await shot("gnm-face-blue-smile.png");

  // 4b. Inject the Pose + Hand landmark path that live body tracking uses.
  // The fake test camera has no human body, so this is the deterministic proof
  // that arm raise, elbow flex and finger curl reach GNMBody's own rig.
  await client.evaluate("__gnmEssence.setLayout('both'); true");
  await sleep(500);
  await client.evaluate("__gnmEssence.debug.snapshot(); true");
  const bodyExpression = `(()=>{
    const pose=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:.99}));
    // Raw/unmirrored webcam conventions: MediaPipe left landmarks (11/13/15)
    // are screen-right, matching GNM's +X left arm.
    pose[11]={x:.62,y:.42,z:0,visibility:.99}; pose[12]={x:.38,y:.42,z:0,visibility:.99};
    pose[13]={x:.70,y:.30,z:0,visibility:.99}; pose[14]={x:.30,y:.30,z:0,visibility:.99};
    pose[15]={x:.64,y:.16,z:0,visibility:.99}; pose[16]={x:.36,y:.16,z:0,visibility:.99};
    pose[23]={x:.58,y:.75,z:0,visibility:.99}; pose[24]={x:.42,y:.75,z:0,visibility:.99};
    const hand=(wx)=>Array.from({length:21},(_,i)=>({x:wx+(i%5)*.005,y:.2+(i%3)*.02,z:0}));
    const hands=[{landmarks:hand(.36)},{landmarks:hand(.64)}];
    return JSON.stringify(__gnmEssence.debug.applyBodyLandmarks(pose,hands,12,true));
  })()`;
  const bodyApplied = JSON.parse(await client.evaluate(bodyExpression));
  console.log("Injected arm/grip controls:", JSON.stringify(bodyApplied));
  assert.ok(bodyApplied.l_arm_lift > 80 && bodyApplied.r_arm_lift > 80, "both arms track the raised pose");
  assert.ok(bodyApplied.l_elbow > 50 && bodyApplied.r_elbow > 50, "both elbows track the bent pose");
  assert.ok(bodyApplied.l_grip > 50 && bodyApplied.r_grip > 50, "both fists track the closed-hand landmarks");
  await sleep(1800);
  s = await stats();
  const bodyMotion = JSON.parse(await client.evaluate("JSON.stringify(__gnmEssence.debug.motion())"));
  console.log("Body tracker state:", JSON.stringify({ bodyTrackerReady: s.bodyTrackerReady, debugBodyOverride: s.debugBodyOverride, bodyTracked: s.bodyTracked, fps: s.fps }));
  console.log("Body tracker motion:", JSON.stringify(bodyMotion));
  assert.equal(s.bodyTrackerReady, true);
  assert.equal(s.debugBodyOverride, true);
  assert.ok(s.bodyTracked.l_arm_lift > 80 && s.bodyTracked.r_arm_lift > 80);
  assert.ok(s.bodyTracked.l_grip > 50 && s.bodyTracked.r_grip > 50);
  assert.ok(bodyMotion.body.max > 0.1, "the GNM Body follows the tracked arm/hand landmarks");
  assert.ok(bodyMotion.body.changed > 1000, "many GNM Body vertices move with the tracked arms/hands");
  await shot("gnm-body-face-blue-tracked.png");
  console.log("Saved: tests/artifacts/gnm-body-face-blue-tracked.png");
  await client.evaluate("__gnmEssence.setLayout('body'); true");
  await sleep(700);
  await shot("gnm-body-blue-tracked.png");
  await client.evaluate("__gnmEssence.setLayout('both'); true");
  await sleep(400);

  // 4c. Procedural Skin look: warm skin shading, lips/brows/eye/teeth/tongue
  // colours and neutral lighting. The T key toggles it back to raw blue.
  await client.evaluate("__gnmEssence.debug.applyMocap({jawOpen:0.55,mouthSmileLeft:0.42,mouthSmileRight:0.42,browInnerUp:0.2},[3,10,0],12,true); __gnmEssence.setLook('skin'); true");
  await client.waitFor("__gnmEssence.look === 'skin'", 5000);
  await sleep(800);
  s = await stats();
  console.log("Skin look:", JSON.stringify({ look: s.look, bodyMaterial: s.body.materialName, faceMaterial: s.face.materialName, bodyVertexColors: s.body.materialVertexColors, faceVertexColors: s.face.materialVertexColors, palette: s.skinPalette }));
  assert.equal(s.look, "skin");
  assert.equal(s.body.materialName, "gnm-skin-look");
  assert.equal(s.face.materialName, "gnm-skin-look");
  assert.equal(s.body.materialVertexColors, true);
  assert.equal(s.face.materialVertexColors, true);
  assert.equal(s.body.hasColourAttribute, true);
  assert.equal(s.face.hasColourAttribute, true);
  assert.equal(s.skinPalette.skin, "#b77b5e");
  assert.equal(s.lashes.visible, true, "Skin look shows the procedural eyelashes");
  assert.equal(s.lashes.strands, 148);
  assert.deepEqual(s.lashes.upper, { left: 50, right: 50 });
  assert.deepEqual(s.lashes.lower, { left: 24, right: 24 });
  assert.equal(s.lashes.meshVertices, 1480);
  assert.equal(s.brows.visible, true, "Skin look shows procedural eyebrow hairs");
  assert.equal(s.brows.strands, 280);
  assert.equal(s.brows.left.strands, 140);
  assert.equal(s.brows.meshVertices, 2240);
  assert.equal(await client.evaluate("document.getElementById('groom-btn').hidden === false"), true, "Groom icon shows in Skin look");
  assert.equal(await client.evaluate("document.getElementById('look-btn').getAttribute('aria-pressed') === 'true' && document.getElementById('look-btn').textContent === 'Blue'"), true);
  await shot("gnm-body-face-skin.png");
  console.log("Saved: tests/artifacts/gnm-body-face-skin.png");
  await client.evaluate("__gnmEssence.setLayout('face'); true");
  await sleep(700);
  await shot("gnm-face-skin.png");
  await client.evaluate("__gnmEssence.setLayout('body'); true");
  await sleep(700);
  await shot("gnm-body-skin.png");
  // Eyelash layer: roots/tips follow the posed lid; L toggles it in Skin look.
  let lashBefore = (await stats()).lashes;
  await client.evaluate("__gnmEssence.debug.applyMocap({eyeWideLeft:1,eyeWideRight:1,browInnerUp:0.3},[3,10,0],4,true); true");
  await sleep(500);
  s = await stats();
  const lashDelta = (a, b) => Math.max(...a.map((value, index) => Math.abs(value - b[index])));
  const lashMove = Math.max(
    lashDelta(s.lashes.left.root, lashBefore.left.root), lashDelta(s.lashes.left.tip, lashBefore.left.tip),
    lashDelta(s.lashes.right.root, lashBefore.right.root), lashDelta(s.lashes.right.tip, lashBefore.right.tip),
    lashDelta(s.lashes.lowerSamples.left.root, lashBefore.lowerSamples.left.root), lashDelta(s.lashes.lowerSamples.left.tip, lashBefore.lowerSamples.left.tip),
    lashDelta(s.lashes.lowerSamples.right.root, lashBefore.lowerSamples.right.root), lashDelta(s.lashes.lowerSamples.right.tip, lashBefore.lowerSamples.right.tip),
  );
  console.log("Skin lashes:", JSON.stringify({ visible: s.lashes.visible, strands: s.lashes.strands, upper: s.lashes.upper, lower: s.lashes.lower, meshVertices: s.lashes.meshVertices, lidMotion: lashMove }));
  assert.ok(lashMove > 0.00005, "upper and lower lash roots/tips move with the posed eyelids");
  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'l'})); true");
  await sleep(250);
  s = await stats();
  assert.equal(s.lashes.visible, false, "L hides the lashes in Skin look");
  assert.equal(s.brows.visible, true, "L hides lashes only; eyebrow hairs remain");
  assert.equal(await client.evaluate("__gnmEssence.lashes"), false);
  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'l'})); true");
  await sleep(250);
  s = await stats();
  assert.equal(s.lashes.visible, true, "L shows the lashes again");

  // Groom popover: compact real controls for lashes and brows.
  await client.evaluate("__gnmEssence.setClean(false); __gnmEssence.setLayout('both'); true");
  await sleep(450);
  assert.equal(await client.evaluate("getComputedStyle(document.getElementById('groom-btn')).display !== 'none'"), true, "Groom icon is visible in Skin UI");
  await client.evaluate("document.getElementById('groom-btn').click(); true");
  await sleep(300);
  s = await stats();
  assert.equal(s.groom.open, true);
  assert.equal(await client.evaluate("document.getElementById('groom-popover').hidden"), false);
  assert.equal(await client.evaluate("document.getElementById('groom-btn').getAttribute('aria-expanded')"), "true");
  assert.equal(await client.evaluate("document.getElementById('groom-lashes').hidden === false && document.getElementById('groom-brows').hidden === true"), true);
  const groomControl = async (id, value, event = "input") => {
    await client.evaluate(`(()=>{const el=document.getElementById(${JSON.stringify(id)});if(el.type==='checkbox')el.checked=${JSON.stringify(value)};else el.value=${JSON.stringify(String(value))};el.dispatchEvent(new Event('${event}',{bubbles:true}));return true;})()`);
    await sleep(350);
    return stats();
  };
  const tipDistance = (lash) => Math.hypot(lash.left.tip[0] - lash.left.root[0], lash.left.tip[1] - lash.left.root[1], lash.left.tip[2] - lash.left.root[2]);
  const tipChange = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const upperRootSpan = (lash) => Math.hypot(
    lash.outerSamples.left.root[0] - lash.left.root[0],
    lash.outerSamples.left.root[1] - lash.left.root[1],
    lash.outerSamples.left.root[2] - lash.left.root[2],
  );
  const lashLengthBefore = tipDistance(s.lashes);
  s = await groomControl("lash-length", 1.4);
  assert.equal(s.groom.lash.length, 1.4);
  assert.ok(tipDistance(s.lashes) > lashLengthBefore * 1.3, "Lash Length scales the lash tips");
  s = await groomControl("lash-arc", 1);
  assert.equal(s.groom.lash.arc, 1);
  assert.deepEqual(s.lashes.arcActive, { upper: { left: 160, right: 159 }, lower: { left: 80, right: 80 } });
  assert.ok(s.lashes.left.length < s.lashes.maxUpperLength * 0.75, "At Arc 1 the inner-corner lash is shorter than the longest");
  assert.ok(s.lashes.outerSamples.left.length < s.lashes.maxUpperLength * 0.75, "At Arc 1 the outer-corner lash is shorter than the longest");
  const coreArcSpan = upperRootSpan(s.lashes);
  s = await groomControl("lash-arc", 1.5);
  assert.equal(s.groom.lash.arc, 1.5);
  assert.deepEqual(s.lashes.arcActive, { upper: { left: 200, right: 199 }, lower: { left: 104, right: 104 } }, "Arc above 1 includes the near-corner extension roots");
  assert.deepEqual(s.lashes.upper, { left: 50, right: 50 }, "Arc 1.5 still respects the chosen density");
  assert.deepEqual(s.lashes.lower, { left: 24, right: 24 });
  assert.ok(upperRootSpan(s.lashes) > coreArcSpan * 1.1, "Arc above 1 extends the root span toward the eye corners");
  assert.ok(s.lashes.left.length < s.lashes.maxUpperLength * 0.75, "At Arc 1.5 the innermost corner lash stays short");
  assert.ok(s.lashes.outerSamples.left.length < s.lashes.maxUpperLength * 0.75, "At Arc 1.5 the outermost corner lash stays short");
  s = await groomControl("lash-arc", 0.2);
  assert.equal(s.groom.lash.arc, 0.2);
  assert.deepEqual(s.lashes.arcActive, { upper: { left: 102, right: 101 }, lower: { left: 50, right: 50 } });
  assert.deepEqual(s.lashes.upper, { left: 50, right: 50 }, "Arc does not change lash count");
  assert.deepEqual(s.lashes.lower, { left: 24, right: 24 });
  assert.ok(upperRootSpan(s.lashes) < coreArcSpan * 0.75, "Lower Arc shortens the root span along the lid");
  s = await groomControl("lash-arc", 0.75);
  s = await groomControl("lash-style", "cat", "change");
  assert.equal(s.groom.lash.style, "cat");
  const catLashTip = s.lashes.left.tip;
  s = await groomControl("lash-style", "straight", "change");
  assert.equal(s.groom.lash.style, "straight");
  assert.ok(tipChange(catLashTip, s.lashes.left.tip) > 0.0005, "Lash Style changes the curved lash form");
  s = await groomControl("lash-density", 80);
  assert.deepEqual(s.lashes.upper, { left: 80, right: 80 });
  assert.deepEqual(s.lashes.lower, { left: 38, right: 38 });
  assert.equal(s.lashes.strands, 236);
  assert.equal(s.lashes.meshVertices, 2360);
  s = await groomControl("lash-lower", false);
  assert.deepEqual(s.lashes.lower, { left: 0, right: 0 });
  assert.equal(s.lashes.strands, 160);
  assert.equal(s.lashes.lowerSamples.left, null, "Lower off hides/removes lower lash strands");
  await client.evaluate("document.querySelector('[data-groom-tab=\"brows\"]').click(); true");
  await sleep(200);
  assert.equal(await client.evaluate("document.getElementById('groom-brows').hidden === false && document.getElementById('groom-lashes').hidden === true"), true);
  s = await stats();
  assert.deepEqual(s.groom.brow, { length: 0.7, style: "natural", density: 140, scaleX: 1, scaleY: 1, angle: 0 });
  s = await groomControl("brow-density", 180);
  assert.equal(s.brows.strands, 360);
  assert.equal(s.brows.left.strands, 180);
  assert.equal(s.brows.meshVertices, 2880);
  s = await groomControl("brow-length", 1);
  assert.equal(s.groom.brow.length, 1);
  s = await groomControl("brow-style", "bold", "change");
  const boldBrowTip = s.brows.left.tip;
  s = await groomControl("brow-style", "straight", "change");
  assert.equal(s.groom.brow.style, "straight");
  assert.ok(tipChange(boldBrowTip, s.brows.left.tip) > 0.0003, "Brow Style changes hair direction and form");
  const browPaintAtDefaultArea = s.browPaintHash;
  const defaultActiveBrowRoots = s.brows.active.left;
  s = await groomControl("brow-width", 1.3);
  assert.equal(s.groom.brow.scaleX, 1.3);
  assert.equal(s.brows.active.left, 569, "Width expands active brow roots on the skin");
  assert.notEqual(s.browPaintHash, browPaintAtDefaultArea, "Width also scales the painted eyebrow mask");
  s = await groomControl("brow-height", 1.3);
  assert.equal(s.groom.brow.scaleY, 1.3);
  assert.equal(s.brows.active.left, 741, "Height expands active brow roots on the skin");
  assert.notEqual(s.browPaintHash, browPaintAtDefaultArea, "Height also scales the painted eyebrow mask");
  const rootBeforeAngle = s.brows.left.root, paintBeforeAngle = s.browPaintHash;
  s = await groomControl("brow-angle", 20);
  assert.equal(s.groom.brow.angle, 20);
  assert.equal(s.brows.active.left, 559, "Angle rotates the active brow region");
  assert.ok(tipChange(rootBeforeAngle, s.brows.left.root) > 0.0005, "Angle rotates brow hair roots around the brow centre");
  assert.notEqual(s.browPaintHash, paintBeforeAngle, "Angle also rotates the painted eyebrow mask");

  // Lips tab: colour/finish repaint both Head and Body; four local sculpt rows
  // move lip skin only before LBS, and Reset restores all defaults.
  await client.evaluate("document.querySelector('[data-groom-tab=\"lips\"]').click(); true");
  await sleep(200);
  s = await stats();
  assert.equal(s.groom.tab, "lips");
  assert.equal(await client.evaluate("document.getElementById('groom-lips').hidden === false && document.getElementById('groom-brows').hidden === true"), true);
  assert.deepEqual(s.groom.lip, { color: "#8f514c", finish: "matte", width: 0, upper: 0, lower: 0, pout: 0 });
  const lipHeadHashBefore = s.browPaintHash, lipBodyHashBefore = s.bodyPaintHash;
  s = await groomControl("lip-color", "#a62b45");
  assert.equal(s.groom.lip.color, "#a62b45");
  assert.notEqual(s.browPaintHash, lipHeadHashBefore, "Lip Color repaints the Head lips");
  assert.notEqual(s.bodyPaintHash, lipBodyHashBefore, "Lip Color also repaints the Body lips");
  const lipHeadHashAfterColor = s.browPaintHash, lipBodyHashAfterColor = s.bodyPaintHash;
  s = await groomControl("lip-finish", "gloss", "change");
  assert.equal(s.groom.lip.finish, "gloss");
  assert.notEqual(s.browPaintHash, lipHeadHashAfterColor, "Gloss finish changes Head lip shading");
  assert.notEqual(s.bodyPaintHash, lipBodyHashAfterColor, "Gloss finish changes Body lip shading");
  const lipPaintAfterFinish = s.browPaintHash;
  await client.evaluate("__gnmEssence.debug.applyMocap({},[0,0,0],15,true); true");
  await sleep(300);
  const lipMotionLog = {};
  for (const [id, key] of [["lip-width", "width"], ["lip-upper", "upper"], ["lip-lower", "lower"], ["lip-pout", "pout"]]) {
    await client.evaluate("__gnmEssence.debug.snapshot(); true");
    await sleep(120);
    s = await groomControl(id, 1);
    const lipMotion = JSON.parse(await client.evaluate("JSON.stringify(__gnmEssence.debug.motion())"));
    lipMotionLog[key] = { max: lipMotion.face.max, changed: lipMotion.face.changed };
    assert.equal(s.groom.lip[key], 1);
    assert.ok(lipMotion.face.max > 0.001, `Lip ${key} moves the mouth geometry`);
    assert.ok(lipMotion.face.changed > 100 && lipMotion.face.changed < 1000, `Lip ${key} moves only the lip skin (teeth/tongue/other face vertices stay put)`);
    assert.equal(s.browPaintHash, lipPaintAfterFinish, "Lip shape controls do not repaint the skin");
  }
  console.log("Lips:", JSON.stringify({ defaults: { color: "#8f514c", finish: "matte", width: 0, upper: 0, lower: 0, pout: 0 }, styled: s.groom.lip, motion: lipMotionLog, bodyPaintChanged: s.bodyPaintHash !== lipBodyHashBefore }));
  await shot("gnm-groom-lips.png");
  await client.evaluate("document.getElementById('groom-reset').click(); true");
  await sleep(500);
  s = await stats();
  assert.deepEqual(s.groom.lash, { length: 1, style: "natural", density: 50, lower: true, arc: 0.75 });
  assert.deepEqual(s.groom.brow, { length: 0.7, style: "natural", density: 140, scaleX: 1, scaleY: 1, angle: 0 });
  assert.deepEqual(s.groom.lip, { color: "#8f514c", finish: "matte", width: 0, upper: 0, lower: 0, pout: 0 });
  assert.equal(s.browPaintHash, initialBrowPaintHash, "Groom Reset restores the original painted brow mask");
  assert.equal(s.bodyPaintHash, initialBodyPaintHash, "Groom Reset restores the original Body lip paint");
  assert.equal(s.brows.active.left, defaultActiveBrowRoots);
  assert.equal(s.lashes.strands, 148);
  assert.equal(s.brows.strands, 280);
  assert.equal(s.groom.tab, "lips");
  assert.deepEqual(s.groom.hair, { styleId: "none", color: "#2b1b15" });
  assert.equal(s.hair.vertices, 0);
  assert.equal(s.hair.meshes, 0);
  console.log("Groom controls:", JSON.stringify({ popover: s.groom.open, tab: s.groom.tab, lashDefaults: s.groom.lash, browDefaults: s.groom.brow, lashCounts: s.lashes.upper, lowerCounts: s.lashes.lower, browCounts: { left: s.brows.left.strands, right: s.brows.right.strands }, browBoldDensityTested: 360, lengthAndStyleMotion: true }));
  await client.evaluate("document.querySelector('[data-groom-tab=\"hair\"]').click(); true");
  await sleep(200);
  assert.equal((await stats()).groom.tab, "hair");
  assert.equal(await client.evaluate("document.getElementById('groom-hair').hidden === false && document.getElementById('groom-lips').hidden === true"), true);
  const hairStyleVertices = { short: 1193, bob: 2461, long: 3426, curly: 14791, bun: 2402 };
  for (const [style, vertexCount] of Object.entries(hairStyleVertices)) {
    s = await groomControl("hair-style", style, "change");
    assert.equal(s.hair.styleId, style);
    assert.equal(s.hair.vertices, vertexCount, `Hair style ${style} vertex count`);
    assert.equal(s.hair.meshes, 1);
    assert.equal(s.hair.visible, true);
  }
  s = await groomControl("hair-color", "#783f2b");
  assert.equal(s.hair.color, "#783f2b");
  s = await groomControl("hair-style", "long", "change");
  await shot("gnm-groom-hair.png");
  console.log("Hair styles:", JSON.stringify({ vertices: hairStyleVertices, color: s.hair.color, faceMeshes: s.face.meshes, hairMeshes: s.hair.meshes }));
  s = await groomControl("hair-style", "short", "change");
  assert.equal(s.hair.vertices, 1193);
  await client.evaluate("document.querySelector('[data-groom-tab=\"brows\"]').click(); true");
  await sleep(200);
  await shot("gnm-groom-popover.png");
  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); true");
  await sleep(250);
  s = await stats();
  assert.equal(s.groom.open, false, "Escape closes the Groom popover");
  assert.equal(await client.evaluate("document.getElementById('groom-popover').hidden"), true);
  await client.evaluate("__gnmEssence.setClean(true); true");
  await sleep(250);

  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'t'})); true");
  await sleep(350);
  s = await stats();
  assert.equal(s.look, "blue", "T toggles back to raw blue");
  assert.equal(s.lashes.visible, false, "lashes hide again in raw Blue look");
  assert.equal(s.brows.visible, false, "brow hair hides again in raw Blue look");
  assert.equal(s.hair.styleId, "short", "Hair style persists across looks");
  assert.equal(s.hair.vertices, 1193);
  assert.equal(s.hair.visible, false, "hair hides in raw Blue look");
  assert.equal(s.body.materialName, "gnm-blue-mesh");
  assert.equal(s.face.materialName, "gnm-blue-mesh");
  await client.evaluate("__gnmEssence.setClean(false); true");
  await sleep(300);
  assert.equal(await client.evaluate("document.getElementById('groom-btn').hidden === false && getComputedStyle(document.getElementById('groom-btn')).display !== 'none'"), true, "Groom icon remains visible in Blue look");
  await client.evaluate("document.getElementById('groom-btn').click(); true");
  await sleep(500);
  s = await stats();
  assert.equal(s.look, "skin", "Opening Groom from Blue switches to Skin");
  assert.equal(s.groom.open, true);
  assert.equal(s.lashes.visible, true);
  assert.equal(s.brows.visible, true);
  assert.equal(s.hair.visible, true, "hair returns when opening Groom from Blue switches to Skin");
  assert.equal(s.hair.styleId, "short");
  assert.equal(await client.evaluate("document.getElementById('groom-popover').hidden"), false);
  await client.evaluate("__gnmEssence.setGroomOpen(false); __gnmEssence.setLook('blue'); __gnmEssence.setClean(true); true");
  await sleep(300);
  await client.evaluate("__gnmEssence.setLayout('both'); true");
  await sleep(350);

  // 5. Portrait layout: body on top, face at the bottom (still clean).
  await client.setViewport(800, 1340, 1);
  await sleep(700);
  s = await stats();
  console.log("Portrait views:", JSON.stringify(s.views));
  assert.equal(s.views.length, 2);
  assert.equal(s.views[0].name, "body");
  assert.equal(s.views[1].name, "face");
  assert.ok(s.views[0].y > 0, "body is the top viewport in portrait");
  assert.equal(s.views[1].y, 0, "face is the bottom viewport in portrait");
  await shot("gnm-body-face-blue-portrait.png");

  // 6. OBS-style clean autostart URL: no HUD and no click needed once permitted.
  await client.setViewport(1500, 960, 1);
  await client.navigate(`${baseUrl}/?view=0&layout=body&clean=1&autostart=1`, 700);
  await waitReady();
  await client.waitFor("__gnmEssence.cameraOn === true", 120000);
  await waitLive();
  await sleep(700);
  s = await stats();
  console.log("OBS autostart:", JSON.stringify({ shot: s.shot, layout: s.layout, mode: s.mode, clean: s.clean, cameraOn: s.cameraOn, trackerReady: s.trackerReady, bodyTrackerReady: s.bodyTrackerReady, views: s.views.map((v) => v.name) }));
  assert.equal(s.shot, "0");
  assert.equal(s.layout, "body");
  assert.equal(s.mode, "body");
  assert.equal(s.look, "blue");
  assert.equal(s.clean, true);
  assert.equal(s.cameraOn, true);
  assert.equal(s.trackerReady, true);
  assert.equal(s.bodyTrackerReady, true);
  assert.deepEqual(s.views.map((view) => view.name), ["body"]);
  assert.equal(await client.evaluate("getComputedStyle(document.getElementById('hud')).display === 'none'"), true);
  await shot("gnm-essence-obs-body.png");

  const badLogs = client.logs.filter((entry) => (entry.type === "error" || entry.type === "exception") && !/XNNPACK/i.test(entry.text));
  if (badLogs.length) console.log("Browser errors:", JSON.stringify(badLogs));
  assert.deepEqual(badLogs, [], "no browser errors");
  console.log("GNM Essence browser check passed.");
} catch (error) {
  failed = true;
  console.error(error.stack || error);
  if (client) console.error("Recent browser logs:", JSON.stringify(client.logs.filter((entry) => entry.type.includes("error") || entry.type === "exception").slice(-12)));
  process.exitCode = 1;
} finally {
  if (client) {
    try { await client.send("Browser.close"); } catch {}
    try { client.close(); } catch {}
  }
  await sleep(300);
  if (chrome.exitCode === null) chrome.kill();
  await new Promise((resolve) => server.close(resolve));
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  if (failed) process.exitCode = 1;
}
