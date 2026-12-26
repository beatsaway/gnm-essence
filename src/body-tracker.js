/*
 * MediaPipe Pose + Hand Landmarker -> GNM Body pose controls.
 *
 * This is the upper-body mapper from the local gnm_v4 experiment, wired to the
 * viewer's locally bundled MediaPipe runtime and models. It controls:
 *   - arm raise (shoulder/arm)
 *   - elbow flex
 *   - finger curl / grip
 * Face/head tracking remains the authority for head rotation and expressions;
 * head-driven gestures only fill body parts that are not tracked.
 */

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const distance2D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const VISIBILITY = 0.35;

/** 0..76 finger-curl control from the 21 landmarks of one HandLandmarker hand. */
export function handCurl(landmarks) {
  const fingers = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
  let sum = 0;
  for (const [mcp, pip, dip, tip] of fingers) {
    const straight = distance2D(landmarks[mcp], landmarks[tip]);
    const curved = distance2D(landmarks[mcp], landmarks[pip])
      + distance2D(landmarks[pip], landmarks[dip])
      + distance2D(landmarks[dip], landmarks[tip]);
    sum += clamp(1 - straight / Math.max(curved, 1e-5), 0, 1);
  }
  return clamp((sum / fingers.length) * 120, 0, 76);
}

/**
 * Pure landmark -> GNM Body pose control values.
 *
 * Expected pose landmarks are MediaPipe Pose's 33 normalized landmarks.
 * Hands is an array of `{ landmarks }` (21 normalized landmarks each) or the
 * HandLandmarker result shape with a `landmarks` array. Returned keys are the
 * official GNM Body pose names (`l_arm_lift`, `r_elbow`, `r_grip`, ...).
 */
export function retargetBody(pose, hands) {
  const out = {};
  if (pose) {
    // GNM Body's left arm is at +X (screen-right when facing the camera).
    // In the raw/unmirrored webcam image MediaPipe's left-side landmarks
    // (11/13/15) are also on screen-right, so pair them with GNM's left arm.
    const arm = (gnmSide, shoulderIndex, elbowIndex, wristIndex) => {
      const shoulder = pose[shoulderIndex], elbow = pose[elbowIndex], wrist = pose[wristIndex];
      if (!shoulder || !elbow || !wrist) return;
      if ((shoulder.visibility ?? 1) < VISIBILITY
        || (elbow.visibility ?? 1) < VISIBILITY
        || (wrist.visibility ?? 1) < VISIBILITY) return;
      const hip = pose[shoulderIndex === 12 ? 24 : 23];
      const torso = Math.max(0.09, (hip ? hip.y : shoulder.y + 0.35) - shoulder.y);
      const normalizedHeight = (shoulder.y - wrist.y) / torso;
      const upper = distance2D(shoulder, elbow);
      const lower = distance2D(elbow, wrist);
      const direct = distance2D(shoulder, wrist);
      let interior = 180;
      if (upper * lower > 1e-7) {
        const cosine = (upper * upper + lower * lower - direct * direct) / (2 * upper * lower);
        interior = Math.acos(clamp(cosine, -1, 1)) * 180 / Math.PI;
      }
      const flex = clamp(180 - interior, 0, 115);
      out[`${gnmSide}_arm_lift`] = clamp(-25 + (normalizedHeight + 0.62) * 150, -42, 92);
      out[`${gnmSide}_elbow`] = clamp(flex + 5, 0, 105);
      // Keep the neutral sagittal arm angle until a reliable depth signal is tuned.
      out[`${gnmSide}_arm_fwd`] = 4;
    };
    arm("l", 11, 13, 15); // screen-right pose side -> GNM left arm (+X)
    arm("r", 12, 14, 16); // screen-left pose side  -> GNM right arm (-X)
  }
  if (hands && hands.length) {
    for (const hand of hands) {
      const landmarks = hand.landmarks || hand.lm;
      if (!landmarks || landmarks.length < 21) continue;
      // HandLandmarker labels assume a mirrored/selfie image. The wrist's
      // screen side is more reliable than the handedness label, so use it.
      const side = landmarks[0].x < 0.5 ? "r" : "l";
      out[`${side}_grip`] = handCurl(landmarks);
    }
  }
  return out;
}

/**
 * Tasks Vision's PoseLandmarker emits `landmarks`; some wrapped/older builds
 * emit `poseLandmarks`. Read both so live pose never silently becomes null.
 */
export function poseLandmarksOf(result) {
  return result?.poseLandmarks?.[0] || result?.landmarks?.[0] || null;
}

export class BodyTracker {
  constructor() {
    this.ready = false;
    this.pose = null;
    this.hands = null;
    this.prev = null;
    this.lastPose = false;
    this.lastHands = false;
  }

  /** @param {object} mp imported MediaPipe Tasks Vision module @param {object} vision FilesetResolver result */
  async init(mp, vision) {
    const poseModel = new URL("../assets/mediapipe/pose_landmarker_lite.task", import.meta.url).href;
    const handModel = new URL("../assets/mediapipe/hand_landmarker.task", import.meta.url).href;
    const poseOptions = (delegate) => ({
      baseOptions: { modelAssetPath: poseModel, delegate },
      runningMode: "VIDEO",
      numPoses: 1,
      outputSegmentationMasks: false,
    });
    try {
      this.pose = await mp.PoseLandmarker.createFromOptions(vision, poseOptions("GPU"));
    } catch (error) {
      console.warn("MediaPipe Pose GPU delegate unavailable; using CPU:", error);
      this.pose = await mp.PoseLandmarker.createFromOptions(vision, poseOptions("CPU"));
    }

    const handOptions = (delegate) => ({
      baseOptions: { modelAssetPath: handModel, delegate },
      runningMode: "VIDEO",
      numHands: 2,
    });
    try {
      this.hands = await mp.HandLandmarker.createFromOptions(vision, handOptions("GPU"));
    } catch (error) {
      console.warn("MediaPipe Hand GPU delegate unavailable; using CPU:", error);
      this.hands = await mp.HandLandmarker.createFromOptions(vision, handOptions("CPU"));
    }
    this.ready = true;
    return this;
  }

  /**
   * Detect pose + hands for a new video frame.
   * Returns smoothed GNM Body pose controls, or null when no upper body/hand is found.
   */
  detect(source, now = performance.now()) {
    if (!this.pose && !this.hands) return null;
    let poseResult = null, handResult = null;
    if (this.pose) {
      try { poseResult = this.pose.detectForVideo(source, now); } catch { poseResult = null; }
    }
    if (this.hands) {
      try { handResult = this.hands.detectForVideo(source, now); } catch { handResult = null; }
    }
    const pose = poseLandmarksOf(poseResult);
    const detectedHands = [];
    if (handResult?.landmarks) {
      const handednesses = handResult.handednesses || handResult.handedness || [];
      for (let i = 0; i < handResult.landmarks.length; i++) {
        detectedHands.push({
          landmarks: handResult.landmarks[i],
          handednesses: handednesses[i] || [],
        });
      }
    }
    this.lastPose = !!(pose && pose.length >= 25);
    this.lastHands = detectedHands.length > 0;
    const raw = retargetBody(this.lastPose ? pose : null, detectedHands);
    const keys = Object.keys(raw);
    if (!keys.length) {
      this.prev = null;
      return null;
    }
    // Slow exponential smoothing suppresses landmark jitter. Keys that vanish
    // are omitted so the caller can fall back to idle/head-driven values.
    const out = {};
    const alpha = 0.24;
    for (const key of keys) {
      out[key] = this.prev && Number.isFinite(this.prev[key])
        ? this.prev[key] + (raw[key] - this.prev[key]) * alpha
        : raw[key];
    }
    this.prev = out;
    return out;
  }

  close() {
    try { this.pose?.close?.(); this.hands?.close?.(); } catch {}
    this.pose = null;
    this.hands = null;
    this.ready = false;
    this.prev = null;
  }
}
