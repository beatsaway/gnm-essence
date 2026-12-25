# Local MediaPipe files

Copied from the existing local 3d-gen install so the viewer needs no runtime CDN:

- `vision_bundle.mjs` — `@mediapipe/tasks-vision` 0.10.18 ES module bundle
- `wasm/vision_wasm_internal.js`, `wasm/vision_wasm_internal.wasm`, `wasm/vision_wasm_nosimd_internal.js`, `wasm/vision_wasm_nosimd_internal.wasm` — Tasks Vision WASM
- `face_landmarker.task` — MediaPipe Face Landmarker float16 model (`numFaces: 1`, output blendshapes + facial transformation matrix)

Source: https://github.com/google-ai-edge/mediapipe and
https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task

MediaPipe is Apache-2.0 licensed. The file forms here are the locally packaged
versions from `3d-gen-main_gnm/node_modules/@mediapipe/tasks-vision` and its
`public/models/face_landmarker.task`.
