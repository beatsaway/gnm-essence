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
  assert.equal(s.face.meshes, 1);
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

  // 3. Clean OBS state. Exercise all ten shots through the actual digit keys.
  await client.evaluate("__gnmEssence.setClean(true); true");
  await client.waitFor("__gnmEssence.clean === true && __gnmEssence.shot === '0'", 5000);
  await sleep(700);
  assert.equal(await client.evaluate("getComputedStyle(document.getElementById('hud')).display === 'none' && getComputedStyle(document.getElementById('hint')).display === 'none'"), true);
  await shot("gnm-body-face-blue.png");
  console.log("Saved: tests/artifacts/gnm-body-face-blue.png");
  const expectedViews = {
    0: ["body", "face"], 1: ["face"], 2: ["body"], 3: ["body"], 4: ["body"],
    5: ["body"], 6: ["body"], 7: ["body"], 8: ["body"], 9: ["body"],
  };
  const expectedAngles = {
    2: [0, 0], 3: [-30, 0], 4: [30, 0], 5: [-80, 0], 6: [80, 0],
    7: [-28, 22], 8: [28, -14], 9: [150, 8],
  };
  for (const id of ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]) {
    await client.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'${id}'})); true`);
    await sleep(id === "0" ? 300 : 500);
    s = await stats();
    assert.equal(s.shot, id, `digit ${id} selects shot ${id}`);
    assert.equal(s.look, "blue");
    assert.deepEqual(s.views.map((view) => view.name), expectedViews[id], `shot ${id} view layout`);
    if (Number(id) >= 2) {
      assert.deepEqual([s.yaw, s.elevation], expectedAngles[id], `shot ${id} body camera angle`);
      await shot(`gnm-body-shot-${id}.png`);
    } else if (id === "1") {
      await shot("gnm-face-blue.png");
      console.log("Saved: tests/artifacts/gnm-face-blue.png");
    }
    if (id === "2") {
      await shot("gnm-body-blue.png");
      console.log("Saved: tests/artifacts/gnm-body-blue.png");
    }
  }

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

  await client.evaluate("__gnmEssence.setShot('2'); true");
  await sleep(700);
  await shot("gnm-body-blue-smile.png");
  await client.evaluate("__gnmEssence.setShot('1'); true");
  await sleep(700);
  await shot("gnm-face-blue-smile.png");

  // 4b. Inject the Pose + Hand landmark path that live body tracking uses.
  // The fake test camera has no human body, so this is the deterministic proof
  // that arm raise, elbow flex and finger curl reach GNMBody's own rig.
  await client.evaluate("__gnmEssence.setShot('0'); true");
  await sleep(500);
  await client.evaluate("__gnmEssence.debug.snapshot(); true");
  const bodyExpression = `(()=>{
    const pose=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:.99}));
    pose[11]={x:.38,y:.42,z:0,visibility:.99}; pose[12]={x:.62,y:.42,z:0,visibility:.99};
    pose[13]={x:.30,y:.30,z:0,visibility:.99}; pose[14]={x:.70,y:.30,z:0,visibility:.99};
    pose[15]={x:.36,y:.16,z:0,visibility:.99}; pose[16]={x:.64,y:.16,z:0,visibility:.99};
    pose[23]={x:.42,y:.75,z:0,visibility:.99}; pose[24]={x:.58,y:.75,z:0,visibility:.99};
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
  await client.evaluate("__gnmEssence.setShot('2'); true");
  await sleep(700);
  await shot("gnm-body-blue-tracked.png");
  await client.evaluate("__gnmEssence.setShot('0'); true");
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
  assert.equal(await client.evaluate("document.getElementById('look-btn').getAttribute('aria-pressed') === 'true' && document.getElementById('look-btn').textContent === 'Blue look'"), true);
  await shot("gnm-body-face-skin.png");
  console.log("Saved: tests/artifacts/gnm-body-face-skin.png");
  await client.evaluate("__gnmEssence.setShot('1'); true");
  await sleep(700);
  await shot("gnm-face-skin.png");
  await client.evaluate("__gnmEssence.setShot('2'); true");
  await sleep(700);
  await shot("gnm-body-skin.png");
  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'t'})); true");
  await sleep(350);
  s = await stats();
  assert.equal(s.look, "blue", "T toggles back to raw blue");
  assert.equal(s.body.materialName, "gnm-blue-mesh");
  assert.equal(s.face.materialName, "gnm-blue-mesh");
  await client.evaluate("__gnmEssence.setShot('0'); true");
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
  await client.navigate(`${baseUrl}/?view=2&clean=1&autostart=1`, 700);
  await waitReady();
  await client.waitFor("__gnmEssence.cameraOn === true", 120000);
  await waitLive();
  await sleep(700);
  s = await stats();
  console.log("OBS autostart:", JSON.stringify({ shot: s.shot, mode: s.mode, clean: s.clean, cameraOn: s.cameraOn, trackerReady: s.trackerReady, bodyTrackerReady: s.bodyTrackerReady, views: s.views.map((v) => v.name) }));
  assert.equal(s.shot, "2");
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
