# Official GNM Body presenter assets (Google GNM, Apache-2.0)

These files come from Google's official GNM Body preview, released 21 Dec 2026:

- Project: <https://github.com/google/GNM>
- Live demo: <https://google.github.io/GNM/body/>
- Model guide: <https://github.com/google/GNM/blob/main/gnm/shape/README_BODY.md>
- Licence: Apache-2.0 (copy in `LICENSE.gnm.txt`)

| File | Source | Purpose |
|---|---|---|
| `gnm_body_data.js` | Official demo `assets/model/gnm_body_data.js?v=4.0` | Decoded weights/basis for the browser **GNM Body v4.0 preview** |
| `gnm_body_widget.js` | Official demo `assets/sec4_widget.js?v=4.0` | `GNMBodySolver` pure-JS forward pass (we do not mount its demo UI) |

## What the official browser bundle does

- Full body + hands + head geometry: **37,105 vertices**; the official browser skin index has 63,496 triangles before our upper-body trim.
- **64 bone-aligned control joints** + 24 twist helpers (88-joint LBS); pose is `64 × 3` axis-angle rotations plus root translation.
- Browser demo exposes a **42-dimensional interactive identity subset** and **16 interactive facial-expression modes** (not the full 352/383 spaces of the Python package).
- At zero pose the body is a ground-planted A-pose; official presets include A-pose, T-pose, wave and stride.
- No trained pose correctives in this preview; extreme bends can lose volume.
- Geometry only: no clothing, hair, skin albedo texture, or built-in webcam body tracker.

## How gnm_v4 uses it

`js/avatars/gnm-body-presenter.js` instantiates Google's `GNMBodySolver` and renders
the **unified official GNM Body mesh with its own head, neck, torso and arms**.
Only the legs below the upper-body crop are omitted. The body is placed at
y = −1.30 m for framing. While `Body: on`, the app hides our separate GNM Head
skin, eyes and teeth, so there is no second face, graft, trimmed neck, collar or
seam. Our strand hair groom stays visible as a fitted overlay (currently lifted
10% around the skull centre to sit on GNM Body's fuller head; this is an
approximate fit, not a true vertex rebind). `Body: off` hides the official Body
presenter and restores the original strand-haired GNM Head mode.

The presenter drives relaxed arm/elbow/finger values with procedural breathing and
shoulder sway. In Live, our optional `js/body-tracker.js` MediaPipe Pose+Hand
Landmarker maps a conservative subset (arm lift, elbow flex, finger curl) to the
official bone-aligned pose convention. If the pose is missing or loading, the
presenter falls back to idle. Unified Body facial expressions are not retargeted
yet; the Body's face stays neutral while arm/hand pose and idle animate.

The short-sleeve dark top is **not an official GNM garment**. It is a smooth
vertex-colour treatment of torso/upper-arm triangles by rest position — a
deliberate temporary outfit for this presenter spike. Replace it with real garment
geometry before calling it production clothing.

Data/API credit: Google GNM (Apache-2.0). MediaPipe Tasks Vision Pose and Hand
Landmarker models: Apache-2.0, loaded from the official Google Cloud model bucket
by `js/config.js`.
