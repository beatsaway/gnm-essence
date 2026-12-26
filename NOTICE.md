# Third-party notices

This folder is a small integration viewer. It includes or reuses the following components.

| Component | Source / provenance | Licence |
|---|---|---|
| **GNM Body v4.0 browser bundle** — `assets/models/body/gnm_body_data.js`, `gnm_body_widget.js` | Google GNM project (github.com/google/GNM), copied via local `gnm_v4` asset set | **Apache-2.0**; full licence text in `assets/models/body/LICENSE.gnm.txt` |
| **GNM Head browser bundle** — `assets/models/head/gnm_data.js`, `sec5_widget.js` | Google GNM project, copied via local `gnm_v4` asset set | **Apache-2.0**; see `assets/models/body/LICENSE.gnm.txt` and the upstream GNM project |
| **GNM Head v4 full identity tier data** — `assets/models/head/identity-tiers/*` | Derived from official GNM Head v4 weights (`v4_0/gnm_head.npz`, Google GNM); manifest and extra-row binaries taken from the local `gnm_with_pics` Studio build. No local sculpt/detail rows included. | **Apache-2.0**; see `assets/models/body/LICENSE.gnm.txt` and upstream GNM project |
| **MediaPipe Tasks Vision 0.10.18** — `assets/mediapipe/vision_bundle.mjs`, `wasm/*`, `face_landmarker.task`, `pose_landmarker_lite.task`, `hand_landmarker.task` | `@mediapipe/tasks-vision` package and Google MediaPipe Models bucket (Face from the local install; Pose Lite + Hand models from the official bucket) | **Apache-2.0** (MediaPipe); model card/terms are in the upstream MediaPipe project |
| **Three.js r134** — `assets/vendor/three.min.js` | Three.js (MIT), copied from local `gnm_v4` vendor folder | **MIT**; `assets/vendor/LICENSE.three.txt` |
| **Mocap/expression helpers** — `src/config.js`, `src/pose.js`, `src/head-body-driver.js`, plus pose-map/idle adaptation in `src/bodyMotion.js` | Adapted from the local `gnm_v4` GNM Studio project | Project-local code; no separate third-party licence asserted here |
| **Procedural skin-look palette/formulas** — `src/gnm-look.js` | GNM Head painting adapted from the local `3DGEN_RGNM` GNM-head renderer; GNM Body inner-region palette uses GNM's official browser data | Project-local adaptation of the GNM reference implementation; no photo textures or external paint assets |
| **GNM parameter schema/labels** — `src/gnm-params.js` | Labels, groups and slider ranges mirrored from the official GNM Body/Head browser widgets; the Face-sync matrices are locally fitted from those official solvers' geometry | Project-local schema/fit; official GNM data remains Apache-2.0 as above |
| **Photo suggestion math** — `src/photo-identity.js` | Landmark measurements, damped macro score pivots and seven macro weights adapted from the local `gnm_v4` GNM Studio `webcam-scan.js` / `character.js` | Project-local adaptation; no photo upload, biometric model or external image asset |
| **Procedural lashes & eyebrow hairs** — `src/gnm-lashes.js`, `src/gnm-brows.js`, `src/gnm-lash-anchors.js`, `src/gnm-brow-anchors.js` | Original Three.js ribbon rigs; upper/lower lash roots are ray-cast barycentric anchors on official GNM Head skin triangles; brow roots are sampled inside the painted brow band. No third-party hair mesh, texture or generator is included. | Project-local code; no extra third-party asset |

The GNM and MediaPipe assets remain the property of their respective authors. This viewer is not affiliated with or endorsed by Google or MediaPipe. See the README files in `assets/models/body` and `assets/models/head` for the original provenance and upstream links.
