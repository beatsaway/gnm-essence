/* ============================================================================
   Head-mocap → GNM Body gesture driver

   A webcam close-up reliably gives face blendshapes + head rotation, but not
   shoulders/elbows/wrists. This turns that reliable signal into small,
   continuous body-pose offsets on top of the presenter's procedural idle.

   Output keys use the same official GNM Body pose names as POSE_MAP in
   gnm-body-presenter.js: spine_yaw/pitch/roll, arm lift/forward, elbow,
   forearm twist and grip. These are offsets (idle pose + these values).
   ========================================================================== */

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const num = (v) => (Number.isFinite(v) ? v : 0);

class OnePole {
  constructor(rate = 0.16) { this.rate = rate; this.value = 0; this.started = false; }
  step(target) {
    target = num(target);
    if (!this.started) { this.value = target; this.started = true; }
    else this.value += (target - this.value) * this.rate;
    return this.value;
  }
}

export class HeadBodyDriver {
  constructor() {
    this.s = {
      smile: new OnePole(0.14), jaw: new OnePole(0.22), wide: new OnePole(0.18),
      brow: new OnePole(0.14), pucker: new OnePole(0.16),
      yaw: new OnePole(0.16), pitch: new OnePole(0.16), roll: new OnePole(0.16),
    };
  }

  /** Soft, zero-mean-ish body language from the current face tracking frame. */
  sample(bs = {}, deg = [0, 0, 0], demeanor = {}, t = 0) {
    const s = this.s;
    const smile = s.smile.step(Math.max(num(bs.mouthSmileLeft), num(bs.mouthSmileRight)));
    const jaw = s.jaw.step(clamp(num(bs.jawOpen), 0, 1));
    const wide = s.wide.step((num(bs.eyeWideLeft) + num(bs.eyeWideRight)) / 2);
    const brow = s.brow.step((num(bs.browInnerUp) + num(bs.browOuterUpLeft) + num(bs.browOuterUpRight)) / 3);
    const pucker = s.pucker.step(Math.max(num(bs.mouthPucker), num(bs.mouthFunnel)));
    const yaw = s.yaw.step(clamp(num(deg[1]), -32, 32));
    const pitch = s.pitch.step(clamp(num(deg[0]), -22, 22));
    const roll = s.roll.step(clamp(num(deg[2]), -22, 22));

    const expressive = clamp(0.55 + 0.75 * num(demeanor.expressiveness ?? 0.5), 0.5, 1.4);
    const lively = clamp(0.7 + 0.6 * num(demeanor.liveliness ?? 0.5), 0.6, 1.35);
    const amp = expressive * lively;

    /* A talking face creates a relaxed alternating hand beat. Smiling / brows
       up open the posture. Pitching the head adds a tiny weight shift. */
    const talk = clamp(jaw * 1.35, 0, 1) * (0.55 + 0.45 * Math.sin(t * 1.7) * 0.15 + 0.1);
    const beat = 0.5 + 0.5 * Math.sin(t * 2.65);
    const beat2 = 0.5 + 0.5 * Math.sin(t * 2.65 + 0.85);
    const surprise = clamp(wide * 0.55 + brow * 0.45, 0, 1.3);
    const warm = clamp(smile, 0, 1.3);

    return {
      /* Body head follows the same tracked head orientation so the fitted
         strand hair (bound to the hidden GNM Head) stays on its skull. */
      head_yaw: yaw, head_pitch: pitch, head_roll: roll,
      spine_yaw: yaw * 0.05 + talk * Math.sin(t * 1.5) * 1.8 * amp,
      spine_pitch: pitch * 0.04 + warm * 1.1 + talk * 1.0 + surprise * 0.5,
      spine_roll: roll * 0.05 + yaw * 0.025 + Math.sin(t * 0.8) * 0.55 * expressive,
      l_arm_lift: yaw * 0.11 + pitch * 0.09 + warm * 5.2 * amp + surprise * 5.0 * amp + talk * (4 + 12 * beat) * amp,
      r_arm_lift: -yaw * 0.11 + pitch * 0.09 + warm * 4.6 * amp + surprise * 4.4 * amp + talk * (3 + 9 * beat2) * amp,
      l_arm_fwd: warm * 2.5 * amp + talk * (3 + 7 * beat) * amp + surprise * 2 * amp,
      r_arm_fwd: warm * 2.2 * amp + talk * (2 + 5 * beat2) * amp + surprise * 1.7 * amp,
      l_elbow: warm * 3.4 * amp + surprise * 4.5 * amp + talk * (7 + 20 * beat) * amp + pitch * 0.13,
      r_elbow: warm * 3.0 * amp + surprise * 4.0 * amp + talk * (5 + 15 * beat2) * amp + pitch * 0.10,
      l_forearm_tw: talk * (3 + 11 * beat) * amp + yaw * 0.11 + warm * 2,
      r_forearm_tw: -talk * (2 + 8 * beat2) * amp - yaw * 0.10 - warm * 2,
      l_grip: -warm * 3.5 * amp + pucker * 4.5 + talk * (2.5 + 4 * beat) - surprise * 5,
      r_grip: -warm * 3.5 * amp + pucker * 4.0 + talk * (2 + 3 * beat2) - surprise * 5,
    };
  }
}
