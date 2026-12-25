/*
 * Body pose helpers extracted from the GNM Studio v4 presenter.
 * They use the official GNM Body bone names and its bone-aligned axis convention.
 */

const DEG = Math.PI / 180;

export const POSE_MAP = {
  spine_yaw: [["spine_1", 2, 0.35], ["spine_2", 2, 0.35], ["spine_3", 2, 0.30]],
  spine_pitch: [["spine_1", 1, 0.35], ["spine_2", 1, 0.35], ["spine_3", 1, 0.30]],
  spine_roll: [["spine_1", 0, 0.35], ["spine_2", 0, 0.35], ["spine_3", 0, 0.30]],
  head_yaw: [["neck", 2, 0.40], ["head", 2, 0.60]],
  head_pitch: [["neck", 1, 0.35], ["head", 1, 0.65]],
  head_roll: [["neck", 0, 0.35], ["head", 0, 0.65]],
  l_arm_lift: [["left_shoulder", 0, -0.15], ["left_arm", 0, -0.85]],
  r_arm_lift: [["right_shoulder", 0, -0.15], ["right_arm", 0, -0.85]],
  l_arm_fwd: [["left_arm", 1, 1.0]],
  r_arm_fwd: [["right_arm", 1, 1.0]],
  l_elbow: [["left_elbow", 1, 1.0]],
  r_elbow: [["right_elbow", 1, 1.0]],
  l_forearm_tw: [["left_hand", 2, 1.0]],
  r_forearm_tw: [["right_hand", 2, 1.0]],
};

for (const side of ["left", "right"]) {
  const grip = [];
  for (const finger of ["index", "middle", "ring", "pinky"]) {
    for (const segment of [1, 2, 3]) grip.push([`${side}_hand_${finger}_${segment}`, 1, 1.0]);
  }
  POSE_MAP[side === "left" ? "l_grip" : "r_grip"] = grip;
}

/** A relaxed-presenter arm baseline, in the same units as the official Body pose controls. */
export const IDLE_BASE = {
  l_arm_lift: -25, r_arm_lift: -25,
  l_arm_fwd: 4, r_arm_fwd: 4,
  l_elbow: 11, r_elbow: 11,
  l_forearm_tw: -8, r_forearm_tw: 8,
  l_grip: 10, r_grip: 10,
  spine_yaw: 0, spine_pitch: 0, spine_roll: 0,
};

export function idleValues(t) {
  const breath = Math.sin(t * 1.22);
  const sway = Math.sin(t * 0.57 + 0.7);
  const slow = Math.sin(t * 0.31 + 1.8);
  return {
    ...IDLE_BASE,
    spine_pitch: 0.55 + breath * 0.55,
    spine_roll: sway * 0.75,
    spine_yaw: slow * 0.85,
    l_arm_lift: IDLE_BASE.l_arm_lift + breath * 1.15 + sway * 0.55,
    r_arm_lift: IDLE_BASE.r_arm_lift + breath * 0.95 - sway * 0.55,
    l_arm_fwd: IDLE_BASE.l_arm_fwd + breath * 0.65,
    r_arm_fwd: IDLE_BASE.r_arm_fwd + breath * 0.55,
    l_elbow: IDLE_BASE.l_elbow + breath * 1.7 + sway * 0.9,
    r_elbow: IDLE_BASE.r_elbow + breath * 1.4 - sway * 0.9,
    l_forearm_tw: IDLE_BASE.l_forearm_tw + sway * 1.2,
    r_forearm_tw: IDLE_BASE.r_forearm_tw - sway * 1.2,
  };
}

/** Fill the official GNMBodySolver's 64 × 3 bone-aligned rotations from pose values. */
export function applyBodyPose(values, solver, rotations) {
  rotations.fill(0);
  for (const key of Object.keys(values)) {
    const defs = POSE_MAP[key];
    if (!defs) continue;
    const rad = values[key] * DEG;
    for (const [joint, axis, weight] of defs) {
      rotations[solver.jointMap[joint] * 3 + axis] += rad * weight;
    }
  }
}
