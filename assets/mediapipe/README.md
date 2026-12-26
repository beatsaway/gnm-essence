# Local MediaPipe files

Copied from the existing local 3d-gen install so the viewer needs no runtime CDN:

- `vision_bundle.mjs` — `@mediapipe/tasks-vision` 0.10.18 ES module bundle
- `wasm/vision_wasm_internal.js`, `wasm/vision_wasm_internal.wasm`, `wasm/vision_wasm_nosimd_internal.js`, `wasm/vision_wasm_nosimd_internal.wasm` — Tasks Vision WASM
- `face_landmarker.task` — MediaPipe Face Landmarker float16 model (`numFaces: 1`, output blendshapes + facial transformation matrix)
- `pose_landmarker_lite.task` — MediaPipe Pose Landmarker Lite float16 model (`numPoses: 1`, 33 pose landmarks)
- `hand_landmarker.task` — MediaPipe Hand Landmarker float16 model (`numHands: 2`, 21 landmarks per hand)

Source: https://github.com/google-ai-edge/mediapipe and
the official MediaPipe model bucket:

- https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
- https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task
- https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task

MediaPipe is Apache-2.0 licensed. The file forms here are the locally packaged
versions from `3d-gen-main_gnm/node_modules/@mediapipe/tasks-vision` and its
`public/models/face_landmarker.task`. The Pose and Hand task files were
downloaded from the official model bucket above for this viewer.
