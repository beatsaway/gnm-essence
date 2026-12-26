# GNM Essence — GNM Body + Face mocap viewer

A small standalone viewer for recording **GNM Body and GNM Face geometry** with live webcam mocap. The default look is raw blue geometry; an optional **Skin look** procedurally colours skin, lips, brows, eyes, teeth and tongue. Real MediaPipe Pose/Hand tracking drives the arms and hands. It is deliberately just the visual pass: no hair, outfits, photographic skin textures, editor, hair grooming, character library or video generator.

It shows two official Google GNM models side by side or separately:

| View | Mesh | Geometry |
|---|---|---|
| **Body** | official GNM Body v4.0 browser model | 37,105 solver vertices · **72,464 triangles** (skin + eyes/teeth/inner geometry), full body, mean identity |
| **Face** | official GNM Head browser model | 17,821 solver vertices · 18,437 UV vertices · **33,788 rendered triangles** (skin, eyeballs, teeth, tongue), close-up |
| **Both** | separate Body + Face scenes in one canvas | 60/40 side-by-side in landscape; body-top / face-bottom in portrait |

The default look is one `MeshStandardMaterial` in royal blue (`#1c67ff`) on a black canvas. There are no image textures on either mesh; the Skin look uses per-vertex colour only.

![GNM Essence — blue Body raising tracked arms with a blue Face close-up](tests/artifacts/gnm-body-face-blue-tracked.png)

More captures: [Skin look](tests/artifacts/gnm-body-face-skin.png) · [face/head mocap](tests/artifacts/gnm-body-face-blue-smile.png) · [blue body](tests/artifacts/gnm-body-blue.png) · [blue face](tests/artifacts/gnm-face-blue.png) · [tracked arms, body pass](tests/artifacts/gnm-body-blue-tracked.png) · [0–9 shot sheet](tests/artifacts/gnm-shots-0-9.png) · [portrait split](tests/artifacts/gnm-body-face-blue-portrait.png) · [normal HUD](tests/artifacts/gnm-essence-ui.png)

## Hosted on GitHub Pages

**https://beatsaway.github.io/gnm-essence/**

The app is pure static files at the repository root; no build step or base-path setting is needed. GitHub Pages serves the repository's `main` branch root. The root `.nojekyll` file keeps the vendor/model assets unchanged. HTTPS is a secure context, so webcam access works on the Pages URL just like localhost.

Hosted clean examples:

```text
https://beatsaway.github.io/gnm-essence/?view=2&clean=1&autostart=1
https://beatsaway.github.io/gnm-essence/?view=1&clean=1&autostart=1
https://beatsaway.github.io/gnm-essence/?view=0&clean=1&autostart=1
https://beatsaway.github.io/gnm-essence/?view=3&clean=1&autostart=1&look=skin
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
| `0` | **Both** — GNM Body + Face side by side; the default |
| `1` | **Face** — GNM Head close-up only |
| `2` | Body only — **Front** |
| `3` | Body only — **Left ¾** (orbit −30°) |
| `4` | Body only — **Right ¾** (orbit +30°) |
| `5` | Body only — **Left profile** (orbit −80°) |
| `6` | Body only — **Right profile** (orbit +80°) |
| `7` | Body only — **High ¾** (orbit −28°, elevated 22°) |
| `8` | Body only — **Low ¾** (orbit +28°, lowered 14°) |
| `9` | Body only — **Back ¾** (orbit 150°, elevated 8°) |
| `T` | toggle **Blue mesh ↔ Skin look** |
| `H` | hide/show HUD and pointer (clean mode) |
| `F` | fullscreen |
| `B` | cycle canvas background: black → chroma green `#00b140` → transparent → dark navy |
| `Start camera` button | request webcam and start face + Pose/Hand mocap |

URL parameters:

| Parameter | Values | Meaning |
|---|---|---|
| `view` | `0`–`9` | shot preset: `0` Both (default), `1` Face, `2`–`9` GNMBody camera angles. Legacy `both`/`face`/`body` still map to `0`/`1`/`2` |
| `look` | `blue` (default), `skin` | raw blue material or the procedural skin-colour look |
| `clean` | `1` | hide the HUD/cursor and record only the canvas |
| `autostart` | `1` | try to open the camera automatically after the meshes load; if the browser needs a click, a minimal **Start camera** button remains |
| `bg` | `000000` default, any `rrggbb`, `transparent` | canvas background; e.g. `&bg=00b140` for green |
| `gestures` | `0` | disable the heuristic head-driven gestures; tracked arms/hands, head rotation and face still follow mocap |
| `mirror` | `0` | turn off selfie left/right swap (default on) |

Examples:

```text
http://127.0.0.1:8130/?view=0&clean=1&autostart=1
http://127.0.0.1:8130/?view=1&clean=1&autostart=1
http://127.0.0.1:8130/?view=2&clean=1&autostart=1
http://127.0.0.1:8130/?view=3&clean=1&autostart=1
http://127.0.0.1:8130/?view=5&clean=1&autostart=1
http://127.0.0.1:8130/?view=0&clean=1&autostart=1&look=skin
http://127.0.0.1:8130/?view=1&clean=1&autostart=1&look=skin&bg=00b140
http://127.0.0.1:8130/?view=3&clean=1&autostart=1&bg=transparent
```

The clean URL still shows a small centered **Start camera** prompt until the camera starts, so there is always a way to grant permission. Once live, only the mesh remains.

## OBS recording

### Option A — OBS Browser Source (clean, direct)

1. Run `node serve.mjs` in this folder.
2. In OBS: **Sources → + → Browser**.
3. Set the URL to one of the clean URLs above (for example `?view=2&clean=1&autostart=1` for the Body Front shot, or add `&look=skin` for the Skin look).
4. Set the source size to your recording size, e.g. **1920×1080** or **1080×1920**.
5. If the camera does not auto-start, right-click the source → **Interact**, click **Start camera**, and allow webcam access. Some OBS/Chromium builds do not expose camera permission to a Browser Source; that is the browser/permission path, not the GNM viewer. Use Option B if your OBS build refuses.
6. Record the source directly, or use it as the blue motion/control layer in your scene.

### Option B — Chrome window capture (most predictable camera permission)

1. Open e.g. `http://127.0.0.1:8130/?view=2&clean=1` in Chrome.
2. Click **Start camera**, allow webcam access, and wait for the live status line to show **face tracking · arms/hands tracking** (or the relevant searching/fallback state).
3. Press `H` if you need to hide UI, `0`–`9` to choose a shot, `T` for Skin/Blue, and `F`/F11 for fullscreen.
4. In OBS add **Window Capture** → Chrome → crop to the canvas. Default background is pure black, which is easy to key.

### ComfyUI use

Record the pass(es) you need as ordinary OBS video:

- **Body pass** — full-body silhouette, tracked arm raise/elbow flex/hand curls, head/face mocap, GNM Body's own low-detail face, plus fallback gestures for anything not tracked.
- **Face pass** — dedicated close-up facial expression and head-turn reference.
- **Both** — one split-screen control clip if you want both signals in one video.

Use the recording as the geometry/motion control clip in your ComfyUI workflow. This app only makes the blue control footage; it does not run ComfyUI, generate images/video, or export a composited result.

For a **black-background** pass the blue silhouette can be used as a luma/matte key; `&bg=00b140` is there for a chroma route. `&bg=transparent` makes the page/canvas transparent for OBS Browser Source compositing; Window Capture cannot carry alpha. Black is the safest default for ComfyUI control-video/edge/depth-style preprocessing.

## What is driving the meshes

- **MediaPipe Face, Pose and Hand landmarkers** run locally (WASM + all three `.task` models are in `assets/mediapipe`; no CDN at runtime). Face Landmarker produces 52 ARKit-style blendshape scores and a facial transformation matrix. Pose Landmarker Lite produces 33 body landmarks. Hand Landmarker produces up to two hands × 21 landmarks.
- **Expression**: the blendshapes are converted to the official GNM **21-D expression vector** using the same semantic projection as the working GNM Studio v4 path. GNM Head evaluates its own 17,821-vertex skin/eyes/teeth/tongue. GNM Body receives its official **16 named expression controls** from the same vector.
- **Head pose**: the facial transformation matrix gives pitch/yaw/roll. GNM Head's neck/head joints follow it; GNM Body's own neck/head joints follow it too.
- **Real body/arm/hand tracking**: Pose Landmarker's shoulder, elbow and wrist landmarks drive GNM Body's left/right **arm raise** and **elbow flex**; Hand Landmarker's finger joints drive left/right **finger curl / open-close grip** on the official GNM finger bones. When Pose/Hand landmarks are present, these tracked arm/hand values **override** the idle and head-driven gesture values for those parts. Face Landmarker remains the authority for face expressions and head rotation.
- **Fallback, not the only body animation**: if Pose misses the body or a hand is out of frame, the old GNM Studio v4 presenter idle + face/head-driven gesture offsets fill the missing parts (smiling opens posture, talk moves hands, head turns lean the torso). The HUD status line tells you whether it is currently `arms/hands tracking`, `arms/hands searching`, or fallback-driven. `gestures=0` disables only the heuristic fallback gestures.
- **Not all body joints are tracked**: arm raise, elbow flex and finger curl are driven from Pose/Hand landmarks. Arm-forward stays at the neutral GNM value (no tuned depth signal yet); torso twist/bend, forearm twist, hips and legs remain idle/head-driven only. Pose is a conservative upper-body mapper, not a full skeleton solve. See Limitations.
- **Identity**: both models use the zero / mean GNM identity. There are no identity sliders in this raw viewer.
- **Refresh**: both solvers are evaluated at up to ~30 Hz; drawing follows the browser display refresh. Pose/Hand detection runs on each new webcam frame while the body trackers are loading/ready. Solver time measured in Node was about 10 ms for GNM Body and 4 ms for GNM Head per solve; actual FPS depends on GPU, MediaPipe delegates and screen size. Headless SwiftShader is much slower than a real GPU and is not a performance benchmark.

### Looks

- **Blue** (default) — one royal-blue `MeshStandardMaterial` (`#1c67ff`) over the whole mesh, no textures. This is the clean control pass for OBS/ComfyUI.
- **Skin** — `look=skin` or `T`. This is a **procedural vertex-colour look, not a photographic skin texture**. GNM Head gets warm skin shading, rose lips, brow/socket shading, brown irises, off-white sclera and teeth, and a pink tongue. GNMBody uses the same face-colour formulas on its own head plus the official inner-region palette for sclera/iris/pupil/teeth/gums/tongue. There are no hair strands, eyebrows as hair, pores or photo textures, and no colour picker yet.
- **Both looks use the same geometry and mocap**; only the material palette and lighting change. Blue remains the default on every reload.

### What is deliberately absent

No skin texture, hair groom, eyebrows/lashes, clothes, accessories, background scene, character identity, face-builder controls, import/export, or video generation. GNM Body's internal eyes/teeth etc. are present but all share the same blue material. This is the raw blue mesh pass for recording.

## Limitations

- **This is upper-body landmark tracking, not a full-body mocap solver.** It tracks face/head, arm raise, elbow flex and finger curl/open-close from MediaPipe Face + Pose Lite + Hand. It does **not** track legs, hips, torso twist/bend, forearm twist, or arm-forward depth; those stay idle/fallback. The landmark→GNM control calibration is conservative and was tested with synthetic raised-arm/fist landmarks, not tuned against a large set of real users. Keep arms within moderate ranges.
- **Skin look is procedural, not photoreal texture.** It is built from per-vertex colours and fixed palette values (warm skin, rose lips, brown iris, off-white teeth, pink tongue). It has no pores/fine skin detail, hair eyebrows or selectable skin/eye tones, and GNMBody still uses its own simpler inner-region colours. Use Blue if you want the neutral control pass.
- **Mean GNM identity** for both Body and Face. It is not the 3DGEN or RGNM bridge character and has no identity/ethnicity controls here.
- **Headless test camera is not a human.** Automated tests verify the camera, local Face + Pose + Hand model loads, mode switching, exact solver counts, expression/head motion from injected ARKit-style values, and real arm/grip movement from injected 33-point pose + 21-point hand landmarks through the same `retargetBody` → GNMBody pipeline. A real-person webcam test is still the right final check; it was not available in this environment.
- **GNM Body preview limitations carry over**: simplified browser subsets (42 identity dims / 16 expression dims), no trained pose correctives for extreme bends, and GNM Body's own face is lower-detail than the standalone GNM Head model. Extreme tracked arm raises can self-intersect or pinch near wrists; that is why the **Face** pass uses the standalone GNM Head for close-up reference. Keep arm poses moderate.
- **Body and Face in BOTH are two separate meshes**, both driven from the same face mocap; Body additionally receives Pose/Hand tracking. They are not stitched into one character, and they use different GNM browser models/identities.
- **No export or recording inside the app.** Use OBS, screen recorder, or browser capture.
- The viewer is designed for localhost and a current Chrome/Edge. Safari/Firefox are not validated.

## Test

```powershell
npm test
```

Needs Node with a built-in WebSocket (Node 22+ recommended; tested on Node 26) and installed Chrome or Edge. Set `CHROME_EXE` if your browser is elsewhere. The check starts the local server itself, launches headless Chrome with a fake webcam, and asserts:

- initial interactive HUD state; full GNM Body **37,105 vertices / 72,464 triangles** and GNM Face **17,821 / 18,437 UV / 33,788 triangles**;
- one blue mesh per scene, material `#1c67ff` (`MeshStandardMaterial`) with no texture map;
- real **Start camera** button → local MediaPipe wasm + Face/Pose/Hand models → all trackers ready;
- **all ten shots via the actual `0`–`9` key events** in clean mode: `0` Both, `1` Face, and `2`–`9` Body-only with the Front, Left/Right ¾, Left/Right profile, High ¾, Low ¾ and Back ¾ camera angles — layouts and angles are asserted;
- **Skin look** via `look=skin`/`T`: both meshes switch to vertex-coloured `gnm-skin-look`, both colour attributes exist, the palette is present, and `T` switches back to blue; screenshots include open-mouth Skin Face colours (lips/teeth/tongue/iris);
- injected face mocap: the last run moved 30,629 body vertices (max ≈ 15.6 cm through fallback/head-driven gesture) and all 18,437 face UV vertices (max ≈ 5.9 cm), with pose `[4, 18, 3]` and expression max ≈ 2.81;
- injected 33-point raised-arm pose + fist hand landmarks through `retargetBody`: both `arm_lift` = 92, both `elbow` ≈ 61.9°, both `grip` = 76, and the GNM Body moved 30,450 vertices by up to ≈ 78.0 cm. The check asserts thresholds, not these exact run-to-run numbers;
- clean **autostart** URL works for OBS-style use;
- portrait **Both** becomes body-top / face-bottom (800×1340 test).

It writes the screenshots in `tests/artifacts/` (including [tracked arms](tests/artifacts/gnm-body-face-blue-tracked.png)). The fake camera is a test pattern, so the injected expression + pose/hand landmark checks are what prove the solver path; live app frames use the same downstream `applyMocapValues`, `retargetBody`, and GNMBody solve functions.

## Files and provenance

| Path | Purpose |
|---|---|
| `app.js` | renderer, both GNM mesh builders, camera/mocap loop, UI and debug API |
| `src/bodyMotion.js` | GNM Body pose map, idle values and head-driven gesture values (adapted from `gnm_v4`) |
| `src/body-tracker.js` | MediaPipe Pose + Hand landmarkers and the conservative `retargetBody` arm/elbow/finger mapper |
| `src/gnm-look.js` | procedural Skin-look vertex colours for GNM Body and GNM Head (skin, lips/brows, eyes, teeth, tongue) |
| `src/config.js`, `src/pose.js`, `src/head-body-driver.js` | semantic expression projection, head-pose smoothing and head→body gesture helpers adapted from local `gnm_v4` |
| `serve.mjs` | zero-dependency localhost static server (default port 8130) |
| `start.bat` | Windows one-click server + browser launcher |
| `scripts/browser-check.mjs`, `scripts/cdp.mjs` | dependency-free headless integration test |
| `tests/artifacts/` | generated screenshots from the browser check |
| `assets/models/body/` | official GNM Body v4.0 browser data + `GNMBodySolver` + Apache-2.0 licence text |
| `assets/models/head/` | official GNM Head v4 browser data + `GNMSec5Demo` |
| `assets/vendor/three.min.js` | Three.js r134 (MIT; licence alongside) |
| `assets/mediapipe/` | MediaPipe Tasks Vision 0.10.18 bundle/WASM + local `face_landmarker.task`, `pose_landmarker_lite.task`, `hand_landmarker.task` (Apache-2.0), for offline use |

Source references for the GNM assets are in `assets/models/body/README.md` and `assets/models/head/README.md`; see [NOTICE.md](NOTICE.md) for licences. The mocap/expression helpers were taken from the working local `gnm_v4` project; the procedural Skin palette adapts the local `3DGEN_RGNM` GNM Head paint. Nothing in this folder loads network scripts at runtime.

## Quick debug surface

`window.__gnmEssence` exists for recordings/tests:

```js
__gnmEssence.setShot("3");          // 0–9: 0 Both, 1 Face, 2–9 Body camera angles
__gnmEssence.setLook("skin");       // blue | skin (T)
__gnmEssence.setMode("body");       // legacy alias: both→0, face→1, body→2
__gnmEssence.setClean(true);
__gnmEssence.startCamera();
__gnmEssence.debug.stats();         // counts, viewports, FPS, expressions, bodyTracked
__gnmEssence.debug.applyMocap({     // test/pose a live mocap vector for N seconds
  jawOpen: 0.65, mouthSmileLeft: 0.85, mouthSmileRight: 0.85,
}, [4, 18, 3], 8, true);
__gnmEssence.debug.applyBodyLandmarks(poseLandmarks33, handResults, 8, true);
__gnmEssence.debug.snapshot();
__gnmEssence.debug.motion();        // max / changed vertex counts vs snapshot
```

`debug.applyMocap` and `debug.applyBodyLandmarks` only exist for deterministic inspection; real camera frames use the same downstream `applyMocapValues`, Pose/Hand detection and `retargetBody` functions.
