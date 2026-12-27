# GNM Essence — GNM Body + GNM Face mocap viewer

A small standalone viewer for recording **GNM Body and GNM Face geometry** with live webcam mocap. The default look is raw blue geometry; an optional **Skin look** procedurally colours skin, lips, brows, eyes, teeth and tongue, and adds **procedural eyelashes, eyebrow hairs, lip styling and scalp hair** with a tiny Groom popover. Real MediaPipe Pose/Hand tracking drives the arms and hands. It is deliberately just the visual pass: no body hair, beard, outfits, photographic skin textures, editor, strand simulation, character library or video generator.

**Hosted page:** https://beatsaway.github.io/gnm-essence/

![GNM Essence — blue Body raising tracked arms with blue Face close-up](tests/artifacts/gnm-body-face-blue-tracked.png)

More captures: [Skin look](tests/artifacts/gnm-body-face-skin.png) · [blue Face](tests/artifacts/gnm-face-blue.png) · [tracked arms, body layout](tests/artifacts/gnm-body-blue-tracked.png) · [0–9 angle sheet](tests/artifacts/gnm-shots-0-9.png) · [portrait split](tests/artifacts/gnm-body-face-blue-portrait.png) · [compact header](tests/artifacts/gnm-essence-ui.png) · [Settings Head](tests/artifacts/gnm-settings-head.png) · [Settings Body](tests/artifacts/gnm-settings-body.png) · [Head Full · 253D](tests/artifacts/gnm-head-tier-253d.png) · [Photo reveal panel](tests/artifacts/gnm-photo-panel.png) · [Photo applied to Head + Body](tests/artifacts/gnm-photo-applied.png)

## Layout and camera angles are separate

The viewer now has **two independent controls**:

- **`F` cycles the layout:** **Both side-by-side → Face only → Body only → Both**.
- **`0`–`9` chooses the camera angle for every visible model.** The **same angle** is used for GNMBody and GNM Head, so both panels in the Both layout match.

| Key | Shared camera angle | Orbit |
|---|---|---|
| `0` | **Front** | yaw 0°, level |
| `1` | **Left ¾** | yaw −30° |
| `2` | **Left profile** | yaw −80° |
| `3` | **Back-left ¾** | yaw −145°, up 8° |
| `4` | **Back** | yaw 180° |
| `5` | **Back-right ¾** | yaw 145°, up 8° |
| `6` | **Right profile** | yaw 80° |
| `7` | **Right ¾** | yaw 30° |
| `8` | **High ¾** | yaw −28°, elevated 22° |
| `9` | **Low ¾** | yaw 28°, lowered 14° |

The default is **layout Both · angle 0 Front**. Face/body layouts use the same chosen angle; for example, `4` with `F` set to Face shows the back of the GNM Head, while `1` with Body shows the body's left three-quarter view. **Face-only** is pulled back **22%** compared with the close-up used inside Both (one shared zoom for every Face-only angle), so the head is less oversized on screen.

### Minimal header

The interface is one thin **44px, full-width** top strip:

- **Angle dropdown** — the ten shared angles `0`–`9`
- **Layout button** — `Both` / `Face` / `Body`; click it or press `F`
- **Start camera / Skin / Groom icon / Settings / Fullscreen / Hide UI** actions
- A tiny state dot (hover for its status text; errors show text)

There is **no footer, hint bar or persistent status sentence**. `H` hides even the header for clean recording.

Other keys: **`S`** opens Settings · **`Esc`** closes it / Groom · **`T`** toggles Blue ↔ Skin · **`L`** toggles lashes in Skin look · **`G`** fullscreen · **`B`** background · **`H`** hide/show UI. `F` is layout only. The icon-only **Groom** button in the header opens the Lashes/Brows controls from either look; from Blue it switches to Skin automatically.

### GNM parameters — Settings

Click **Settings** or press **`S`**. The right-hand drawer has **Head** and **Body** tabs, collapsible parameter groups, a value readout per slider and one **Reset** button. The canvas narrows to stay visible beside the drawer (still side-by-side on desktop); closing it restores full width. `Esc` or the **×** closes it.

The controls are the official browser-bundle interactive parameter sets, using the official labels and ranges:

- **Head** — identity: classic 10 controls (Head shape PC 1–5, Teeth PC 1–3, Eyeball PC 1–2), optionally expanded to 32 / 96 / 253 official identity components with the **Identity detail** selector below. Expression offsets: Left eye 1–5, Right eye 1–5, Lower face 1–5, Tongue 1–4 + Tongue mean, Pupil dilation (21 controls).
- **Body (58 controls)** — identity: Skeleton PC 1–8, Bone scale (spine/neck/shoulder/upper arm/forearm/hip/thigh/shin length), Body build PC 1–8, Face build PC 1–10, Hands PC 1–8. Expression offsets: left/right eye 1–4, lower face 1–5, Tongue mean, Tongue 1, Pupils.
- Typical range is **−3…3** in **0.05** steps; Head **Tongue mean** uses the official **−0.5…1.5** range.
- **Identity sliders write the solver's identity vector directly** — changing Head shape deforms the GNM Head; changing Body build / Face build / Bone scale / Hand PCs deforms GNMBody. Head and Body identity vectors are separate.
- **Expression sliders are offsets added to the live GNM expression** (or to neutral when the camera is off). They coexist with mocap; **Reset** (or double-clicking a slider) sets everything back to 0 so mocap/neutral expression returns.
- **Pose is not duplicated here:** arm/hand pose and head turns remain driven by mocap, idle or fallback gestures. Values are session-only; a reload returns the mean GNM identity and zero expression offsets.

Head/Body parameter values and counts are available through the debug surface below (`debug.parameters()`, `debug.setParameter(...)`, `debug.resetParameters(...)`).

#### Head identity detail tiers

At the top of the **Head** tab, **Identity detail** chooses how many official **GNM Head v4** linear identity components the Head solver uses. The original browser bundle's ten controls stay first; extra official rows are appended in official order and loaded lazily only when needed:

| Choice | Active identity components | Composition | Extra data |
|---|---:|---|---:|
| **Auto** (default) | resolves per device | Balanced on normal devices, Classic on low-memory devices | resolved tier |
| **Classic · 10D** | 10 | 5 head + 3 teeth + 2 eyes (original browser subset) | none |
| **Balanced · 32D** | 32 | 26 head + 3 eyes + 3 teeth | +2.35 MB (22 rows) |
| **High · 96D** | 96 | 90 head + 3 eyes + 3 teeth | +9.20 MB total (86 extra rows) |
| **Full · 253D** | 253 | 170 head + 3 eyes + 80 teeth | +26.00 MB total (243 extra rows) |

- The first ten slots are identical to the classic vector, so older 10-value inputs remain valid zero-padded prefixes. All **253 identity slots stay in memory**; switching to a lower tier only hides the rows above its active count (their values are preserved), and switching back shows them again. **Reset** clears all 253.
- Extended controls appear in collapsed groups **Extra head shape** (165 at Full), **Extra eye components** (1), and **Extra teeth & bite** (77), named from the official identity rows (e.g. Head 006, Eye 003, Teeth 004) with the same −3…3 / 0.05 range. The tier status line shows how many identity components are active.
- Tier batches come from the official GNM Head v4 weights (Apache-2.0); the manifest is about 72 KB and the three int16 row binaries total 26 MB. Only the batches required for the chosen tier are fetched. Full 253D is the heaviest solver option; expect slower Head solving than Classic.
- **Full tier is Head-only.** Photo suggestions still estimate only the core 10 identity values (5 head-shape + 2 eyeball PCs), and Face sync maps only the classic ten into Body Face build; extended Head identity rows are not mapped to Body. A proper photo → full 253 identity fit needs Google's separate Python/JAX [GNM Prediction](https://github.com/google/GNM/blob/main/gnm/prediction/README.md) stack (not part of this static viewer).

#### Face sync ≈

The row above the sliders has two best-effort transfer buttons. They **overwrite** the destination values and switch to that tab so you can see what changed:

- **`Body → Head`** — takes the ten **Body Face build** PCs, maps them through a fitted 10×10 matrix into the ten **core Head identity** values (Head shape, Teeth, Eyeballs), and copies Body expression offsets into Head expression offsets using the same index/gain mapping as mocap. Head-only expression components and all extended Head identity rows are zeroed.
- **`Head → Body`** — takes the first ten (classic) **Head identity** values, maps them through the fitted inverse 10×10 matrix into **Body Face build PC 1–10**, and copies Head expression offsets into Body expression offsets. Skeleton, Bone scale, Body build and Hands are not touched. Extended 11–253 Head identity rows are ignored by this Body mapping.

**This is approximate, not an exact identity transfer.** Even at Full 253D, this sync maps only the classic ten Head identity components — extended 11–253 Head identity rows stay Head-only. GNM Head and Body are separate models with different identity bases; Body's face subset is ten Face-build PCs from a different basis. The matrices were fitted offline from matched skin-vertex displacements of both official solvers; the spaces overlap weakly (residuals remain large), so synced faces will be related rather than identical. Body has no Face-build counterpart for Head teeth/eyeballs, so `Body → Head` sets those Head identity components and all extended rows to 0. It is a convenient best-effort starting point — keep adjusting the destination sliders if needed. Values stay session-only; **Reset** clears both models.

#### Photo → GNM Head + Body

Open **Settings**, then click **Upload photo** in the highlighted **Photo → GNM** row right below Face sync. The uploader is an **inline reveal panel directly under that button, inside the right-hand Settings drawer** (no modal). Clicking **Upload photo** reveals the panel and opens the file picker; you can also **drag and drop** an image onto the photo row or the revealed panel. Choose **one** front-facing photo (JPEG/PNG/WebP, up to 25 MB, at least 160 px per side). Everything happens in the browser tab: the file is not uploaded to a server.

1. The image is decoded, resized to a maximum 1280 px side, and passed to a dedicated **IMAGE-mode MediaPipe Face Landmarker** created lazily from the same local `face_landmarker.task` model. Live webcam tracking is separate and unaffected.
2. Exactly one face must be found. No face, multiple faces, a face that is too small or turned too far, or a photo that cannot be decoded shows a plain error in the panel; nothing is applied.
3. From the 478 landmarks, seven damped proportions become seven shape macro bars: **Face length, Face width, Jaw & chin, Cheeks & brow, Nose & profile, Eye spacing, Eye size**. These use the same formulas/reference pivots/weights as the local GNM Studio `webcam-scan.js` (suggestions are damped to ±68%).
4. The panel shows the photo preview and the seven suggestion bars. **Apply to Head + Body** is enabled only after a valid analysis. It overwrites the ten core GNM Head identity values with the snapped (0.05-step) suggestion, zeroes any extended Head identity rows (the photo does not estimate them), then immediately runs the **Head → Body** sync from the core ten: Body Face build PC 1–10 and expression offsets are updated too. The drawer switches to the **Body** tab so you can see the mapped values. **Choose photo** retries; the panel’s **×** hides it without applying. Dragging a photo onto the upload row also reveals the panel automatically. Nothing is changed until you press Apply.

This is an **approximate styling suggestion, not biometric identification or a faithful face reconstruction**. A single 2D photo cannot recover reliable 3D identity: lighting, lens, perspective, pose, expression, glasses and hair can all affect proportions. The suggestion changes the five core head-shape PCs and two eyeball PCs; teeth PCs and all extended-tier identity components stay zero. The automatic Body mapping inherits the face-sync approximation (and only changes Body Face build + expression). Values are session-only; use **Reset** or a reload for neutral.

#### Hold reset — compare with neutral

**Hold reset** sits permanently in the Settings top bar beside Reset, on both tabs. **Press and hold** it (mouse or touch) to temporarily render both models with **neutral GNM identity and zero expression offsets** — the same values as Reset. Your saved/current slider values are not changed. **Release** to restore the current Head + Body settings instantly. It also works while focused via **Space / Enter** (keydown holds, keyup releases), and releases automatically if focus/window is lost. Live mocap, tracking pose, layout and look continue during the comparison; only the GNM identity/expression settings being edited are bypassed while held.

## Open and run

Hosted (HTTPS, camera works):

**https://beatsaway.github.io/gnm-essence/**

Local:

```powershell
cd gnm-body-face-essence
node serve.mjs
# open http://127.0.0.1:8130/
```

Or double-click `start.bat` (optionally `start.bat 9000`). No install or build step is needed; the tiny Node server only serves local files. Webcam access needs a secure context — `http://127.0.0.1` / `http://localhost` or the HTTPS Pages URL — not `file://`.

Click **Start camera** and allow webcam access once. The state dot turns blue when the camera is live. If camera or trackers are unavailable, the dot/text or the clean-start prompt reports the error.

## URL options

| Parameter | Values | Meaning |
|---|---|---|
| `view` | `0`–`9` | shared camera angle (default `0` Front) |
| `tier` | `auto` (default), `classic`, `balanced`, `high`, `studio` | GNM Head identity detail: Auto, Classic 10D, Balanced 32D, High 96D, or Full 253D (`studio`) |
| `lashes` | `0` hides the procedural lashes; visible by default in Skin look | eyelash overlay toggle (same as `L` for Skin) |
| `layout` | `both` (default), `face`, `body` | which layout to show |
| `look` | `blue` (default), `skin` | raw blue material or procedural Skin look |
| `clean` | `1` | hide header and Groom UI for clean recording; the mouse cursor stays visible (a Start camera button remains until live) |
| `autostart` | `1` | try to open the camera after loading; may still need one permission click |
| `bg` | `000000` default, any `rrggbb`, `transparent` | canvas background; e.g. `&bg=00b140` for green |
| `gestures` | `0` | disable heuristic head-driven fallback gestures; tracked arms/hands, head rotation and face still follow mocap |
| `mirror` | `0` | turn off selfie left/right swap (default on) |

Legacy word URLs still work: `?view=both|face|body` sets the **layout** at angle 0. Numeric `view` is now always the camera angle.

Examples:

```text
https://beatsaway.github.io/gnm-essence/?view=0&clean=1&autostart=1
https://beatsaway.github.io/gnm-essence/?view=1&clean=1&autostart=1
https://beatsaway.github.io/gnm-essence/?view=2&clean=1&autostart=1&layout=face
https://beatsaway.github.io/gnm-essence/?view=0&layout=body&clean=1&autostart=1
https://beatsaway.github.io/gnm-essence/?view=8&layout=both&clean=1&autostart=1
https://beatsaway.github.io/gnm-essence/?view=3&layout=body&look=skin&clean=1&autostart=1
https://beatsaway.github.io/gnm-essence/?view=0&layout=both&look=skin&bg=00b140&clean=1&autostart=1
```

Local versions use `http://127.0.0.1:8130/` with the same query string.

## OBS recording

### Browser Source

1. Run `node serve.mjs`, or use the hosted Pages URL.
2. OBS: **Sources → + → Browser**.
3. Use a clean URL, e.g. `https://beatsaway.github.io/gnm-essence/?view=0&layout=body&clean=1&autostart=1` for a body-front pass, or `...?view=0&layout=face...` for a face close-up. Add `&look=skin` for the coloured look.
4. Set the source size to your recording size (1920×1080, 1080×1920, etc.).
5. If the camera does not auto-start, right-click the source → **Interact**, click **Start camera**, and allow access. Some OBS/Chromium builds do not expose camera permission to Browser Sources; in that case use Chrome Window Capture below.
6. Record the source directly.

### Chrome Window Capture

1. Open e.g. `http://127.0.0.1:8130/?view=0&clean=1` in Chrome.
2. Click **Start camera** and allow access. In the normal UI, hover the small state dot for tracking details.
3. Press `H` to hide the header, `F` to cycle layout, `0`–`9` for the shared angle, `T` for Skin, `G`/F11 for fullscreen.
4. In OBS add **Window Capture → Chrome**, crop to the canvas. The default background is pure black.

### ComfyUI

Record the layout you need as ordinary OBS video:

- **Body** (`layout=body`) — full-body silhouette/mocap, tracked arm raise, elbow flex and hand curls, GNMBody's own low-detail face and fallback gestures.
- **Face** (`layout=face`) — dedicated GNM Head close-up facial expression/head-turn reference.
- **Both** (`layout=both`) — body and face side by side (landscape) or body-top/face-below (portrait), both using the same camera angle.

Use the recording as the geometry/motion control clip in your ComfyUI workflow. This app only makes the mocap footage; it does not run ComfyUI, generate images/video, or export a composited result.

Black background is the safest default for control/matte preprocessing. `&bg=00b140` gives chroma green; `&bg=transparent` makes the canvas transparent for OBS Browser Source compositing (Window Capture cannot carry alpha).

## What is driving the meshes

- **MediaPipe Face, Pose and Hand landmarkers** run locally (WASM + `face_landmarker.task`, `pose_landmarker_lite.task`, `hand_landmarker.task` in `assets/mediapipe`; no CDN at runtime). Face gives 52 ARKit-style blendshapes + a facial transformation matrix; Pose Lite gives 33 body landmarks; Hand gives up to two hands × 21 landmarks.
- **Expression:** blendshapes become the official GNM **21-D expression vector**. GNM Head evaluates its own skin/eyes/teeth/tongue; GNMBody receives its official **16 named expression controls** from the same vector.
- **Head pose:** the facial transformation matrix gives pitch/yaw/roll; both GNM models' own neck/head joints follow it.
- **Real body/arm/hand tracking:** Pose Landmarker's shoulder/elbow/wrist landmarks drive GNMBody's **arm raise** and **elbow flex**; Hand Landmarker drives **left/right finger curl / open-close grip**. When Pose/Hand landmarks are present, these tracked values **override** idle and heuristic head-driven gesture values for those parts. Face Landmarker remains the authority for expressions and head rotation.
- **Live Pose result reading:** Tasks Vision's PoseLandmarker returns its result under `poseResult.landmarks` (not `poseLandmarks`; some wrappers/older builds use the latter). `poseLandmarksOf()` reads both. The retarget pairs screen-right pose landmarks (MediaPipe indices 11/13/15) with GNM's left arm (+X), and uses the wrist's screen side for HandLandmarker, so arm raise and finger grip land on the same visible arm.
- **Fallback:** if Pose misses the body or a hand leaves the frame, GNM Studio v4's presenter idle and face/head-driven gesture offsets fill the missing parts. The header dot's tooltip reports `arms/hands tracking`, `arms/hands searching`, etc. `gestures=0` disables only the heuristic fallback.
- **Not all body joints are tracked:** arm raise, elbow flex and finger curl come from Pose/Hand. Arm-forward stays at the neutral GNM value; torso twist/bend, forearm twist, hips and legs are not driven by body landmarks. See Limitations.
- **Identity:** both models use the zero / mean GNM identity; no identity controls here.
- **Refresh:** both solvers are evaluated at up to ~30 Hz; drawing follows display refresh. Pose/Hand detection runs on each new webcam frame once loaded. Actual FPS depends on GPU, MediaPipe delegates, screen size and browser. Headless SwiftShader is slower than a real GPU and is not a performance benchmark.

### Looks

- **Blue** (default) — one royal-blue `MeshStandardMaterial` (`#1c67ff`) over the whole mesh, no textures. This is the clean control pass for OBS/ComfyUI.
- **Skin** — `look=skin` or `T`. This is a **procedural vertex-colour look, not a photographic skin texture**. GNM Head gets warm skin shading, default rose lips (customisable in Groom), brow/socket shading, brown irises, off-white sclera and teeth, and a pink tongue, plus procedural eyelashes, eyebrow hairs and an optional stylised scalp-hair sculpt. GNMBody uses the same face-colour formulas on its own head plus the official inner-region palette for sclera/iris/pupil/teeth/gums/tongue. There are no pores, photo textures or body hair; Groom exposes lip and hair colour pickers, while the other palette colours stay fixed.
- Both looks use the same geometry and mocap; only the material palette and lighting change. Blue remains the default on every reload.

#### Lashes, brows, lips & hair (Groom)

An **icon-only Groom button** sits in the header between Blue/Skin and Settings. It stays clickable in both looks; from Blue it switches to Skin so the layers are visible. It opens a small four-tab popover (`Lashes`, `Brows`, `Lips`, `Hair`) with one-word labels — no explanatory copy in the UI. Values are session-only.

- **Lashes** — `Length` 0.5–1.6×, `Arc` 0.2–1.5, `Style` Natural / Straight / Cat / Doll, `Density` 10–80 upper lashes per lid, and `Lower`. Default Natural, length 1, arc 0.75, density 50 gives **50 upper + 24 lower lashes per eye** = 148 strands / 1,480 vertices. Lower density is about 48% of upper; max density gives 80 upper + 38 lower per eye. All lashes share the chosen length and style. **Arc** changes how far the root row reaches toward the eye corners without changing the count. Arc 1 is the previous full lid boundary; Arc 1–1.5 progressively adds fitted corner-extension roots, with **Arc 1.5 reaching almost to the true inner/outer corners**. Upper and lower lengths peak around the middle/outer-middle and are shorter at **both** corners; even at Arc 1.5 the corner lashes stay short.
- **Brows** — `Length` 0.5–1.6×, `Style` Natural / Straight / Arched / Bold, `Density` 0–180 hairs per brow, `Width` 0.7–1.3×, `Height` 0.7–1.3×, `Angle` −20°…20°. Default Natural, length 0.7, density 140, Width 1, Height 1, Angle 0 gives **140 hairs per brow** = 280 strands / 2,240 vertices. Density 0 removes the brow hair (the painted brow shading remains). Bold uses longer, thicker hair. Width/Height/Angle transform the **whole eyebrow area** — hair roots and painted brow shading together — around each brow's centre; positive Angle lifts the outer tails.
- **Lips** — `Color` (native picker; default `#8f514c`), `Finish` Matte / Satin / Gloss, and `Width`, `Upper`, `Lower`, `Pout` each −1…1 (default 0). Color/finish repaint lip vertices on both GNM Head and GNM Body. The four shape rows are Head-only local sculpt fields appended after the active official identity rows (Classic solver: 10 official + 4 lip = 14 identity slots; every tier gets +4). They affect lip skin only, never teeth/tongue, and are applied before skinning so they compose with expression, jaw motion, head pose and Hold reset. Width stretches horizontally; Upper/Lower add local vertical fullness plus a small forward component; Pout projects both lips forward. Zero defaults leave the original lip shape unchanged; Groom Reset returns all to neutral. Gloss is a stylised baked vertex-colour sheen, not a separate PBR material or texture.
- **Hair** — `Style` None / Tidy crop / Bob / Long wave / Curly / Top knot and `Color` (native picker; default `#2b1b15`). Default None keeps the original bare head. These are **five original sculpted procedural GNM-fitted hairstyles**, ported from the local Studio `hair.js`: a procedural strand texture is drawn on a canvas, the cap/curtains/curls/knot are fitted to the GNM rest scalp, and every hair vertex is inverse-distance weighted to nearby scalp anchors. Each Head solve updates hair from the current skin positions/normals, so it follows identity, expressions, lip-shape rows, Hold reset and head/neck pose. Hair appears only in Skin look (hidden in Blue like lashes/brows) and is Head-only; the Body stays bald. Style vertex counts: Tidy crop **1,193**, Bob **2,461**, Long wave **3,426**, Curly **14,791**, Top knot **2,402**. Only the selected style is built; changing color is immediate, changing style rebuilds geometry and weights (Curly is the heaviest). Groom Reset returns None and the default color.
- **Anchors/deformation** — Upper and lower lash roots are barycentric anchors on official skin triangles along the visible lid boundaries, found by front-view ray casting against the eyeball surface (`src/gnm-lash-anchors.js`: core pools of 160 upper + 80 lower per eye, plus 40 upper + 24 lower corner-extension roots per eye ray-cast along the fitted lid curves toward the corner meeting points; Arc and Density select an active subset). Brow roots come from a wider 900-anchor-per-brow skin field (`src/gnm-brow-anchors.js`); Width/Height/Angle select the active ellipsoid (461 roots per brow at defaults). Each solve recomputes roots from posed Head vertices and maps curl through the local skin-triangle deformation, so lashes and brow hairs follow identity, expressions, Hold-reset neutral comparison and head turns. Geometry is dark matte brown; both layers are hidden in Blue look.
- **Actions** — `↺` resets lashes, brows, lips and hair to defaults and lashes on; `×`, Esc or an outside click closes the popover. Opening Settings closes Groom. `L` or `?lashes=0` still toggles all lashes only; brow hair stays until its Density is 0 or the look leaves Skin. `H` hides the whole HUD including Groom, while the mouse cursor remains visible. Changing a slider rebuilds that layer's lightweight ribbon geometry immediately; changing Hair Style rebuilds that style only.
- **Limits** — No blink-aware downward curl, wind/physics, lash colour controls, per-eye differences or independent lower-lash style; on fully closed eyes the lashes stay more upright than a polished groom. Brow hairs are a stylised short-stroke layer, not strand-accurate grooming. Lip shaping is a compact four-field sculpt (no per-side asymmetry, cupid's-bow control, presets or photoreal gloss yet); lip shape is Head-only — Body lips follow colour and finish only. Scalp hair is five fixed stylised sculpts: no length, volume, parting, flyaway or physics controls, no strand-accurate grooming, and it is Head-only. Curly is the heaviest style; style switches rebuild on demand.

### Deliberately absent

No body hair, beard, strand-level hair grooming (length/volume/parting controls, physics or styles beyond the five fixed scalp looks), clothes, accessories, background scene, character identity builder, face-builder controls, import/export or video generation. GNMBody's internal eyes/teeth etc. are present; its whole mesh is blue by default. The Skin look is vertex colour plus the small procedural lash/brow layers and the stylised scalp-hair sculpt.

## Limitations

- **Upper-body landmark tracking, not a full-body mocap solver.** Tracks face/head, arm raise, elbow flex and finger curl/open-close from MediaPipe Face + Pose Lite + Hand. It does **not** track legs, hips, torso twist/bend, forearm twist or arm-forward depth; those stay idle/fallback. Calibration was tested with synthetic raised-arm/fist landmarks and has not been tuned against a large real-user set. Keep arms within moderate ranges.
- **If arms/hands still don't move:** The earlier live bug is fixed — our PoseLandmarker result reader was looking for `poseLandmarks` while this Tasks Vision version returns `landmarks`, so live pose was always null and only fallback gestures moved the Body. A direct regression test now guards this. If it still seems unresponsive: keep shoulders, elbows and both hands inside the webcam frame (Pose needs shoulder→elbow→wrist visible; Hand needs the hand visible), try the Body layout at angle `0`, use good front lighting and a clear background, and hover the small header status dot to see whether arms/hands are `tracking` or `searching`. Hands raised above the top of the frame or behind the head will not be mapped to arms; keep them visible. The Pose and Hand `.task` models are local assets on the hosted repo.
- **Skin look is procedural, not photoreal texture.** Per-vertex colours with a warm skin default, customisable lip colour/finish, brown iris, off-white teeth and pink tongue. No pores, fine skin detail, selectable skin/eye tones or texture maps; lip finish is a baked vertex-colour sheen, and GNMBody's inner colours are simpler than the standalone Head's. Use Blue for a neutral control pass.
- **One eyebrow raised is not independently mapped.** The browser GNM Head/body expression target is 21 localized components and the hand-written semantic map uses only `browInnerUp` (inside symmetric `EYE_SURPRISE`) among the brow blendshapes. MediaPipe's `browOuterUpLeft` / `browOuterUpRight` (and `browDownLeft` / `browDownRight`) are mirror-swapped and accepted as inputs, but no GNM semantic row uses them, so mostly one-sided brow motion produces little or no visible asymmetry. Left/right mouth controls do have separate GNM rows (`MOUTH_LEFT` / `MOUTH_RIGHT`), which is why one mouth corner moves well. A true one-brow control needs asymmetric eyebrow-capable GNM expression rows or a new tuned mapping, not just a mirror fix.
- **Mean GNM identity** for both Body and Face; not the 3DGEN/RGNM bridge and no identity/ethnicity controls.
- **Headless test camera is not a human.** Tests verify camera, local Face + Pose + Hand model loads, all ten angles, layout cycling, exact solver counts, expression/head motion from injected ARKit values, and arm/grip movement from injected 33-point pose + 21-point hand landmarks through the same `retargetBody` → GNMBody path. Real-person webcam quality still needs user testing.
- **GNM Body preview limits carry over:** browser subsets (42 identity dims / 16 expression dims), no trained pose correctives for extreme bends, and its own face is lower-detail than standalone GNM Head. Extreme tracked arm raises can self-intersect/pinch near wrists; keep arm poses moderate.
- **Body and Face in Both are separate meshes**, both driven by the same face mocap, with Body also receiving Pose/Hand tracking. They are not stitched into one character.
- **No export/recording inside the app.** Use OBS, a screen recorder, or browser capture.
- Designed for localhost or GitHub Pages HTTPS in current Chrome/Edge; Safari/Firefox are not validated.

## Test

```powershell
npm test
```

Needs Node 22+ recommended (tested on Node 26; built-in WebSocket) and Chrome or Edge. Set `CHROME_EXE` if needed. The check starts its own local server, launches headless Chrome with a fake webcam, and asserts:

- initial clean HUD state and compact header: 10-option angle select, no footer hint;
- full GNM Body **37,105 vertices / 72,464 triangles**, GNM Face **17,821 / 18,437 UV / 33,788 triangles**; blue material `#1c67ff`, no texture map, plus Skin colour buffers;
- real **Start camera** → local MediaPipe Face + Pose + Hand models all ready;
- all **ten angle keys `0`–`9`** via actual key events: both panels use the chosen yaw/elevation and Both layout remains unchanged;
- **`F` cycles layout** Both → Face → Body → Both while keeping angle 0, and the layout button text tracks it;
- **Skin look + Groom**: both meshes switch to vertex-coloured `gnm-skin-look`; GNM Head then has 3 direct meshes (skin/eyes, lashes, brow hairs), plus an optional Hair group holding one scalp-hair mesh when a style is selected. Defaults show 148 lash strands (50 upper + 24 lower per eye; 1,480 vertices) and 280 brow hairs (140 per brow; 2,240 vertices); upper/lower lash roots and tips move with the eyelids; `L` hides lashes only; Blue hides both layers; the Groom icon stays visible in both looks and opening it from Blue switches to Skin. Hide UI leaves the mouse cursor visible. The real icon/popover controls are exercised: lash Length 1.4× scales tip distance ~1.4×; Arc 1 activates 160/159 upper + 80/80 lower core roots with both corner lashes below 75% of the longest; Arc 1.5 adds the near-corner pools (200/199 upper + 104/104 lower active), grows root span >10%, keeps 50 upper/24 lower selected and still keeps both corner lashes short; Arc min keeps 50/24 counts but cuts root span to <75%; Cat vs Straight changes the tip; Density 80 gives 236 strands (80 upper + 38 lower per eye); Lower off leaves 160 upper-only strands; Brows density 180 gives 360 strands / 2,880 vertices; Bold vs Straight changes a brow tip; Width 1.3 / Height 1.3 / Angle 20 change active roots (569 → 741 → 559 per brow), root positions and the painted brow-color hash; the solver has +4 lip sculpt rows after the active official tier (Balanced 32D = 36 slots); Lips Color `#a62b45` and Finish `Gloss` change both Head and Body paint hashes; each of Width/Upper/Lower/Pout moves only 183–648 lip-skin Head vertices (teeth/tongue untouched); Hair tab builds all five styles (vertex counts 1,193 / 2,461 / 3,426 / 14,791 / 2,402), Color `#783f2b` updates, Short persists hidden in Blue and returns visible when opening Groom auto-switches to Skin; reset restores lip defaults, hair None/default color, both original paint hashes, 148 lashes / 280 brows and all defaults; Escape closes the popover;
- **Settings drawer** via the real header button: 332 parameter inputs exist = Head 253 identity slots + 21 expression, Body 42 identity + 16 expression; default Head tier Auto resolves on this machine to Balanced 32D with 32 active Head identity rows and 10 visible Head groups; Head/Body tabs; full-width header stays, canvas yields room, Both remains side-by-side on desktop;
- **Head identity detail tiers** via the actual selector: options Auto / Classic 10D / Balanced 32D / High 96D / Full 253D; Classic 10D, High 96D, and Full 253D activate 10, 96 and 253 identity rows; zero-valued extra rows leave geometry unchanged; at Full, official extended slider **Head 006** (index 11) moves 18,434 vertices; switching down to Classic hides that row while preserving its value; Reset clears it; Balanced 32D is restored for the rest of the check;
- Head identity PC 1 moves all 18,437 Head vertices (max ≈ 1.73 cm); Head expression offset moves 6,418 Head vertices; Body identity PC moves 30k+ Body vertices and leaves the separate Head untouched (0 change); Body expression offset moves 30k+ Body vertices; Reset returns all four vectors to zero; Esc closes and S toggles;
- **Face-only zoom** reports `faceZoom = 1.22` in the Face layout and `1` in Both/Body, with all ten shared angles unchanged;
- **Face sync buttons**: `Head → Body` maps a known Head test shape to the expected quantized Body Face-build values and Body expression offset and moves 30k+ Body vertices; `Body → Head` maps a known Body Face-build test vector to known non-zero Head identity values and Head expression and moves all 18,437 Head vertices; Reset afterwards returns both to neutral;
- **Photo upload** via the visible Upload photo button in Settings: clicking reveals the inline panel and calls the picker; the self-generated GNM face screenshot is dropped on the panel and accepted by the local IMAGE-mode Face Landmarker (non-neutral 10-value suggestion, 7 macro bars, Apply enabled); Apply snaps the Head identity to .05 steps, automatically writes the exact fitted Head → Body Face-build mapping, moves both meshes (Head >1,000 vertices, Body 30k+ vertices) and switches to Body; a blank image dropped on the collapsed upload row reveals the panel, reports “No face found”, leaves Apply disabled and can be closed without changes;
- **Hold reset** is visible in the Settings top bar: pointerdown renders the neutral Head while the stored identity/expression values remain; pointerup restores the exact current Head geometry (0 vertex movement vs the pre-hold snapshot);
- injected face mocap and injected raised-arm/fist Pose+Hand landmarks move GNMBody and GNM Face (thresholds, not fragile exact counts);
- direct live-Pose regression guards: `poseLandmarksOf` reads the real `poseResult.landmarks` shape (and wrapped `poseLandmarks`); a screen-right raised-arm probe maps to GNM's left arm (`l_arm_lift > 80`, `l_elbow > 50`) and the occluded opposite arm is not driven;
- clean **autostart** URL works for OBS-style use;
- portrait Both becomes body-top / face-bottom (800×1340 test).

The check writes the screenshots in `tests/artifacts/`, including the [0–9 angle sheet](tests/artifacts/gnm-shots-0-9.png), [Skin look with lashes + brows](tests/artifacts/gnm-body-face-skin.png), [face close-up](tests/artifacts/gnm-face-skin.png), [Groom popover](tests/artifacts/gnm-groom-popover.png), [Lips tab styled](tests/artifacts/gnm-groom-lips.png), [Hair tab — Long wave](tests/artifacts/gnm-groom-hair.png), [Settings Head](tests/artifacts/gnm-settings-head.png), [Settings Body](tests/artifacts/gnm-settings-body.png), [Head Full 253D](tests/artifacts/gnm-head-tier-253d.png), [Photo reveal panel](tests/artifacts/gnm-photo-panel.png), [Photo applied](tests/artifacts/gnm-photo-applied.png), and [tracked arms](tests/artifacts/gnm-body-face-blue-tracked.png). The fake camera is a test pattern; injected expression + Pose/Hand landmarks are what prove the solver path. Live app frames use the same downstream `applyMocapValues`, `retargetBody`, and GNMBody solve functions.

Manual real-photo QA (not part of `npm test`, since the photos are not vendored): two public hands-raised photos were run through the actual local Pose + Hand models. Both returned 33 landmarks; the webcam-style upper-body photo returned one Hand. Its raised hand mapped to `l_arm_lift ≈ 52.5`, `l_elbow ≈ 105`, while the hiker with both arms up mapped both to `arm_lift = 92`. This confirms live Pose results are now being read and drive the Body rather than being silently dropped.

## Files and provenance

| Path | Purpose |
|---|---|
| `app.js` | renderer, GNM mesh builders, camera/mocap loop, shared angle/layout, Skin look and debug API |
| `src/bodyMotion.js` | GNM Body pose map, idle values and head-driven gesture values (adapted from `gnm_v4`) |
| `src/body-tracker.js` | MediaPipe Pose + Hand landmarkers and conservative `retargetBody` arm/elbow/finger mapper |
| `src/gnm-look.js` | procedural Skin-look vertex colours for GNM Body and GNM Head, including lip colour/finish and brow-area mask transforms |
| `src/gnm-lip-shape.js` | four Head-only local lip sculpt rows (Width, Upper, Lower, Pout) quantised and appended after the active official identity rows |
| `src/hair.js` | five original GNM-fitted procedural scalp styles (Tidy crop, Bob, Long wave, Curly, Top knot), canvas strand texture, scalp-anchor rig and style/color state; ported from the local Studio hair module with renderer-correct sRGB hair colors |
| `src/gnm-hair-context.js` | rest-space scalp inputs for the hair rig: UV rest positions, rest skin normals and flat skin-triangle list |
| `src/gnm-lashes.js` | original procedural upper/lower eyelid lash ribbons with Length, Arc, Style, Density and Lower controls; corner-tapered lengths, arc filtering, local skin-deformation mapping and per-frame update |
| `src/gnm-lash-anchors.js` | rest-pose barycentric lash root pools on official GNM Head skin triangles: core 160 upper + 80 lower per eye, plus 40 upper + 24 lower fitted corner-extension roots per eye (ray-cast along lid curves toward the true corners) |
| `src/gnm-brows.js` | original procedural eyebrow hair ribbons with Length, Style, Density, Width, Height and Angle controls; area filters roots and rotates hair flow |
| `src/gnm-brow-anchors.js` | 900 rest-pose barycentric brow root anchors per brow across a wider skin field; active Width/Height/Angle subset selected at runtime |
| `src/gnm-params.js` | official GNM Head/Body parameter labels, groups and ranges, plus the fitted face-sync approximation matrices |
| `src/gnm-head-tiers.js` | lazy GNM Head v4 identity tiers (Classic 10D → Balanced 32D → High 96D → Full 253D) and expanded GNMSolver construction |
| `src/photo-identity.js` | photo landmark metrics → seven damped shape macros → ten GNM Head identity values (adapted from local GNM Studio's scanner) |
| `src/config.js`, `src/pose.js`, `src/head-body-driver.js` | semantic expression projection, head-pose smoothing and head→body gesture helpers adapted from local `gnm_v4` |
| `serve.mjs` | zero-dependency localhost static server (default port 8130) |
| `start.bat` | Windows one-click server + browser launcher |
| `scripts/browser-check.mjs`, `scripts/cdp.mjs` | dependency-free headless integration test |
| `tests/artifacts/` | generated screenshots and the 0–9 shared-angle sheet |
| `assets/models/body/` | official GNM Body v4.0 browser data + `GNMBodySolver` + Apache-2.0 licence |
| `assets/models/head/` | official GNM Head v4 browser data + `GNMSec5Demo`, plus `identity-tiers/` with the official extended-row manifest and 22/64/157-row binaries (26 MB lazy) |
| `assets/vendor/three.min.js` | Three.js r134 (MIT; licence alongside) |
| `assets/mediapipe/` | MediaPipe Tasks Vision 0.10.18 bundle/WASM + local `face_landmarker.task`, `pose_landmarker_lite.task`, `hand_landmarker.task` (Apache-2.0) |

Source notes are in `assets/models/body/README.md`, `assets/models/head/README.md` and [NOTICE.md](NOTICE.md). Mocap/expression helpers were adapted from the local `gnm_v4` project; the Skin palette adapts the local `3DGEN_RGNM` GNM Head paint. Settings labels/ranges mirror the official GNM Body/Head browser widgets. Nothing in this folder loads network scripts at runtime.

## Quick debug surface

```js
__gnmEssence.setShot("3");          // shared camera angle 0–9
__gnmEssence.setLayout("body");     // both | face | body (F cycles)
__gnmEssence.cycleLayout();
__gnmEssence.setLook("skin");       // blue | skin (T)
__gnmEssence.setSettingsOpen(true); // Settings button (S); false closes
await __gnmEssence.setHeadTier("studio"); // auto | classic | balanced | high | studio (253D)
__gnmEssence.debug.parameters();     // { head: {identity, expression}, body: {...} }
__gnmEssence.debug.setParameter("head", "identity", 0, 1.5); // actor, kind, index, value
__gnmEssence.debug.resetParameters();// all GNM identity/expression values → 0
__gnmEssence.syncFaceSettings("head"); // Head → Body; "body" = Body → Head (approximate)
__gnmEssence.setClean(true);
__gnmEssence.startCamera();
__gnmEssence.debug.stats();         // shot/layout/look, views, counts, Head tier, bodyTracked, FPS
__gnmEssence.debug.applyMocap({     // deterministic face/head vector for N seconds
  jawOpen: 0.65, mouthSmileLeft: 0.85, mouthSmileRight: 0.85,
}, [4, 18, 3], 8, true);
__gnmEssence.debug.applyBodyLandmarks(poseLandmarks33, handResults, 8, true);
__gnmEssence.debug.snapshot();
__gnmEssence.debug.motion();        // max / changed vertex counts vs snapshot
```

`debug.applyMocap` and `debug.applyBodyLandmarks` exist for deterministic inspection; real camera frames use the same downstream functions. `setMode("body")` remains a legacy alias for the layout.
