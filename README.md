# GNM Essence — raw blue mesh mocap

A small standalone viewer for recording **untextured, all-blue GNM geometry** with live webcam face mocap. It is deliberately just the visual pass: no hair, outfits, skin textures, editor, hair grooming, character library or video generator.

It shows two official Google GNM models side by side or separately:

| View | Mesh | Geometry |
|---|---|---|
| **Body** | official GNM Body v4.0 browser model | 37,105 solver vertices · **72,464 triangles** (skin + eyes/teeth/inner geometry), full body, mean identity |
| **Face** | official GNM Head browser model | 17,821 solver vertices · 18,437 UV vertices · **33,788 rendered triangles** (skin, eyeballs, teeth, tongue), close-up |
| **Both** | separate Body + Face scenes in one canvas | 60/40 side-by-side in landscape; body-top / face-bottom in portrait |

Everything visible is one `MeshStandardMaterial` in royal blue (`#1c67ff`), on a black canvas by default. There are no image textures on either mesh.

![GNM Essence — blue Body and Face during a smile and head turn](tests/artifacts/gnm-body-face-blue-smile.png)

More captures: [blue body](tests/artifacts/gnm-body-blue.png) · [blue face](tests/artifacts/gnm-face-blue.png) · [portrait split](tests/artifacts/gnm-body-face-blue-portrait.png) · [normal HUD](tests/artifacts/gnm-essence-ui.png)

## Hosted on GitHub Pages

**https://beatsaway.github.io/gnm-essence/**

The app is pure static files at the repository root; no build step or base-path setting is needed. GitHub Pages serves the repository's `main` branch root. The root `.nojekyll` file keeps the vendor/model assets unchanged. HTTPS is a secure context, so webcam access works on the Pages URL just like localhost.

Hosted clean examples:

```text
https://beatsaway.github.io/gnm-essence/?view=body&clean=1&autostart=1
https://beatsaway.github.io/gnm-essence/?view=face&clean=1&autostart=1
https://beatsaway.github.io/gnm-essence/?view=both&clean=1&autostart=1
```

To enable Pages yourself: repository **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: main / (root)**. No GitHub Action is required.

## Run

No install or build step is needed; the small Node server only serves local files.

```powershell
cd gnm-body-face-essence
node serve.mjs
```

Open **http://127.0.0.1:8130/**. Then click **Start camera** and allow webcam access.

On Windows you can also double-click `start.bat` (or `start.bat 9000` for another port). `npm start` is the same server. Webcam access needs a secure context — `http://127.0.0.1` / `http://localhost` or the HTTPS Pages URL — not a `file://` page.

The default page loads with the normal small HUD. The pure OBS view is the same page with a clean URL, below.

## Keys and URL options

| Control | Action |
|---|---|
| `1` | Body pass |
| `2` | Face pass |
| `3` | Body + Face split |
| `H` | hide/show HUD and pointer (clean mode) |
| `F` | fullscreen |
| `B` | cycle canvas background: black → chroma green `#00b140` → transparent → dark navy |
| `Start camera` button | request webcam and start face mocap |

URL parameters:

| Parameter | Values | Meaning |
|---|---|---|
| `view` | `both` (default), `body`, `face` | which blue pass to render |
| `clean` | `1` | hide the HUD/cursor and record only the canvas |
| `autostart` | `1` | try to open the camera automatically after the meshes load; if the browser needs a click, a minimal **Start camera** button remains |
| `bg` | `000000` default, any `rrggbb`, `transparent` | canvas background; e.g. `&bg=00b140` for green |
| `gestures` | `0` | disable the heuristic head-driven body gestures; head rotation and face still follow mocap |
| `mirror` | `0` | turn off selfie left/right swap (default on) |

Examples:

```text
http://127.0.0.1:8130/?view=body&clean=1&autostart=1
http://127.0.0.1:8130/?view=face&clean=1&autostart=1
http://127.0.0.1:8130/?view=both&clean=1&autostart=1
http://127.0.0.1:8130/?view=face&clean=1&autostart=1&bg=00b140
http://127.0.0.1:8130/?view=body&clean=1&autostart=1&bg=transparent
```

The clean URL still shows a small centered **Start camera** prompt until the camera starts, so there is always a way to grant permission. Once live, only the blue mesh remains.

## OBS recording

### Option A — OBS Browser Source (clean, direct)

1. Run `node serve.mjs` in this folder.
2. In OBS: **Sources → + → Browser**.
3. Set the URL to one of the clean URLs above (for example `?view=body&clean=1&autostart=1`).
4. Set the source size to your recording size, e.g. **1920×1080** or **1080×1920**.
5. If the camera does not auto-start, right-click the source → **Interact**, click **Start camera**, and allow webcam access. Some OBS/Chromium builds do not expose camera permission to a Browser Source; that is the browser/permission path, not the GNM viewer. Use Option B if your OBS build refuses.
6. Record the source directly, or use it as the blue motion/control layer in your scene.

### Option B — Chrome window capture (most predictable camera permission)

1. Open e.g. `http://127.0.0.1:8130/?view=body&clean=1` in Chrome.
2. Click **Start camera**, allow webcam access, and wait for **Camera live · face mocap**.
3. Press `H` if you need to hide UI, `1`/`2`/`3` to choose a pass, and `F`/F11 for fullscreen.
4. In OBS add **Window Capture** → Chrome → crop to the canvas. Default background is pure black, which is easy to key.

### ComfyUI use

Record the pass(es) you need as ordinary OBS video:

- **Body pass** — full-body silhouette, body/head pose, GNM Body's own low-detail face, face-driven body gestures.
- **Face pass** — dedicated close-up facial expression and head-turn reference.
- **Both** — one split-screen control clip if you want both signals in one video.

Use the recording as the geometry/motion control clip in your ComfyUI workflow. This app only makes the blue control footage; it does not run ComfyUI, generate images/video, or export a composited result.

For a **black-background** pass the blue silhouette can be used as a luma/matte key; `&bg=00b140` is there for a chroma route. `&bg=transparent` makes the page/canvas transparent for OBS Browser Source compositing; Window Capture cannot carry alpha. Black is the safest default for ComfyUI control-video/edge/depth-style preprocessing.

## What is driving the meshes

- **MediaPipe Face Landmarker** runs locally (WASM + `face_landmarker.task` copied into this folder; no CDN at runtime). It produces 52 ARKit-style face blendshape scores and a facial transformation matrix per webcam frame.
- **Expression**: the blendshapes are converted to the official GNM **21-D expression vector** using the same semantic projection as the working GNM Studio v4 path. GNM Head evaluates its own 17,821-vertex skin/eyes/teeth/tongue. GNM Body receives its official **16 named expression controls** from the same vector.
- **Head pose**: the facial transformation matrix gives pitch/yaw/roll. GNM Head's neck/head joints follow it; GNM Body's own neck/head joints follow it too.
- **Body in camera mode**: GNM Body's arms, spine and fingers get subtle presenter idle + the same face/head-driven gesture offsets used by GNM Studio v4 (smile opens the posture, talking moves the hands, head turn leans the torso). This is a heuristic **head-mocap-to-body-gesture** layer, not anatomical full-body pose tracking. See Limitations.
- **Identity**: both models use the zero / mean GNM identity. There are no identity sliders in this raw viewer.
- **Refresh**: both solvers are evaluated at up to ~30 Hz; drawing follows the browser display refresh. Solver time measured in Node was about 10 ms for GNM Body and 4 ms for GNM Head per solve on this machine; actual FPS depends on GPU and screen size. Headless SwiftShader is much slower than a real GPU and is not a performance benchmark.

### What is deliberately absent

No skin texture, hair groom, eyebrows/lashes, clothes, accessories, background scene, character identity, face-builder controls, import/export, or video generation. GNM Body's internal eyes/teeth etc. are present but all share the same blue material. This is the raw blue mesh pass for recording.

## Limitations

- **No true body/hand pose tracking.** The camera tracks your face and head. GNM Body's head follows your real head rotation and its face follows your expressions, but its arms and fingers do not reconstruct your arms/hands; they respond through heuristics to your face/head. If you need actual shoulder/arm/hand mocap, this version does not claim to provide it.
- **Mean GNM identity** for both Body and Face. It is not the 3DGEN or RGNM bridge character and has no identity/ethnicity controls here.
- **Headless test camera is not a human face.** Automated tests verify the camera, local MediaPipe load, mode switching, the exact solver counts, and motion from injected ARKit-style values through the same expression/pose/body path. Live expression quality on a real face was not measured in this environment.
- **GNM Body preview limitations carry over**: simplified browser subsets (42 identity dims / 16 expression dims), no trained pose correctives for extreme bends, and GNM Body's own face is lower-detail than the standalone GNM Head model. That is why the **Face** pass uses the standalone GNM Head for close-up reference.
- **Body and Face in BOTH are two separate meshes**, both driven from the same mocap. They are not stitched into one character, and they use different GNM browser models/identities.
- **No export or recording inside the app.** Use OBS, screen recorder, or browser capture.
- The viewer is designed for localhost and a current Chrome/Edge. Safari/Firefox are not validated.

## Test

```powershell
npm test
```

Needs Node with a built-in WebSocket (Node 22+ recommended; tested on Node 26) and installed Chrome or Edge. Set `CHROME_EXE` if your browser is elsewhere. The check starts the local server itself, launches headless Chrome with a fake webcam, and asserts:

- initial interactive HUD state; full GNM Body **37,105 vertices / 72,464 triangles** and GNM Face **17,821 / 18,437 UV / 33,788 triangles**;
- one blue mesh per scene, material `#1c67ff` (`MeshStandardMaterial`) with no texture map;
- real **Start camera** button → MediaPipe local wasm/model load → tracker ready;
- **Body**, **Face**, and **Both** mode switching in clean mode;
- injected ARKit-style mocap: the last run moved **30,627 body vertices** (max ≈ 18.9 cm including the head-driven arm gesture) and all **18,437 face UV vertices** (max ≈ 5.9 cm), with pose `[4, 18, 3]` and expression max ≈ 2.81. The check asserts meaningful motion (> 1 cm and hundreds/thousands of vertices), not these exact counts — frame timing can vary them slightly;
- clean **autostart** URL works for OBS-style use;
- portrait **Both** becomes body-top / face-bottom (800×1340 test).

It writes the screenshots in `tests/artifacts/`. The fake camera is a test pattern, so the injected motion check is what proves the real solver path; the app never substitutes demo motion for a real face when the camera is live.

## Files and provenance

| Path | Purpose |
|---|---|
| `app.js` | renderer, both GNM mesh builders, camera/mocap loop, UI and debug API |
| `src/bodyMotion.js` | GNM Body pose map, idle values and head-driven gesture values (adapted from `gnm_v4`) |
| `src/config.js`, `src/pose.js`, `src/head-body-driver.js` | semantic expression projection, head-pose smoothing and head→body gesture helpers adapted from local `gnm_v4` |
| `serve.mjs` | zero-dependency localhost static server (default port 8130) |
| `start.bat` | Windows one-click server + browser launcher |
| `scripts/browser-check.mjs`, `scripts/cdp.mjs` | dependency-free headless integration test |
| `tests/artifacts/` | generated screenshots from the browser check |
| `assets/models/body/` | official GNM Body v4.0 browser data + `GNMBodySolver` + Apache-2.0 licence text |
| `assets/models/head/` | official GNM Head v4 browser data + `GNMSec5Demo` |
| `assets/vendor/three.min.js` | Three.js r134 (MIT; licence alongside) |
| `assets/mediapipe/` | MediaPipe Tasks Vision 0.10.18 bundle/WASM + `face_landmarker.task` (Apache-2.0), copied from the local 3d-gen install for offline use |

Source references for the GNM assets are in `assets/models/body/README.md` and `assets/models/head/README.md`; see [NOTICE.md](NOTICE.md) for licences. The mocap/expression helpers were taken from the working local `gnm_v4` project. Nothing in this folder loads network scripts at runtime.

## Quick debug surface

`window.__gnmEssence` exists for recordings/tests:

```js
__gnmEssence.setMode("body");      // body | face | both
__gnmEssence.setClean(true);
__gnmEssence.startCamera();
__gnmEssence.debug.stats();         // counts, viewports, FPS, expression, pose
__gnmEssence.debug.applyMocap({     // test/pose a live mocap vector for N seconds
  jawOpen: 0.65, mouthSmileLeft: 0.85, mouthSmileRight: 0.85,
}, [4, 18, 3], 8, true);
__gnmEssence.debug.snapshot();
__gnmEssence.debug.motion();        // max / changed vertex counts vs snapshot
```

`debug.applyMocap` only exists for deterministic inspection; real camera frames use the same downstream `applyMocapValues` function.
