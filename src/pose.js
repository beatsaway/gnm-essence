/* ============================================================================
   pose.js — MediaPipe head pose -> axis angles + smoothing
   ----------------------------------------------------------------------------
   MediaPipe returns `facialTransformationMatrixes[0].data`: a column-major
   4x4 matrix. Its rotation part is R = Ry(yaw) · Rx(pitch) · Rz(roll), which is
   the same convention GNM's `eulerYXZToAxisAngle` expects, so we only have to
   pull the three angles back out of the matrix.

   Column-major means R[row][col] = m[col * 4 + row]:
     R02 = m[8]   R12 = m[9]   R22 = m[10]
     R10 = m[1]   R11 = m[5]
   so
     pitch = asin(-R12)
     yaw   = atan2(R02, R22)
     roll  = atan2(R10, R11)
   ========================================================================== */

/** 16-float column-major matrix -> { pitch, yaw, roll } in radians (or null). */
export function eulerFromMatrix(m) {
  if (!m || m.length !== 16) return null;
  const r02 = m[8], r12 = m[9], r22 = m[10], r10 = m[1], r11 = m[5];
  const pitch = Math.asin(Math.max(-1, Math.min(1, -r12)));
  const yaw = Math.atan2(r02, r22);
  const roll = Math.atan2(r10, r11);
  return { pitch, yaw, roll };
}

/** Exponential smoothing with a configurable weight on the previous sample. */
export class Smoother {
  constructor(size, weight = 0.55) {
    this.v = new Float32Array(size);
    this.weight = weight;
    this.primed = false;
  }
  push(values, weight = this.weight) {
    if (!this.primed) {
      for (let i = 0; i < this.v.length; i++) this.v[i] = values[i] || 0;
      this.primed = true;
      return this.v;
    }
    for (let i = 0; i < this.v.length; i++) {
      this.v[i] = weight * this.v[i] + (1 - weight) * (values[i] || 0);
    }
    return this.v;
  }
  reset() {
    this.v.fill(0);
    this.primed = false;
  }
}

/**
 * Head pose helper: turns the raw matrix into degrees with sign flips,
 * gain, clamping and smoothing. All signs are runtime-flippable, because
 * different tracker versions / cameras disagree about handedness.
 */
export class HeadPose {
  constructor(opts = {}) {
    this.sx = opts.sx ?? 1;
    this.sy = opts.sy ?? -1; // selfie view: yaw is mirrored
    this.sz = opts.sz ?? -1;
    this.gain = opts.gain ?? 1;
    this.maxDeg = opts.maxDeg ?? 55;
    this.smooth = opts.smooth ?? 0.45;
    this.v = [0, 0, 0];
    this.rad = { pitch: 0, yaw: 0, roll: 0 };
  }

  set(mirror) {
    // mirror flips yaw and roll; the L/R blendshape swap is handled elsewhere
    this.sy = mirror ? -Math.abs(this.sy || 1) : Math.abs(this.sy || 1);
    this.sz = mirror ? -Math.abs(this.sz || 1) : Math.abs(this.sz || 1);
  }

  /** Returns [pitchDeg, yawDeg, rollDeg] (smoothed). */
  update(matrix, hasFace) {
    const D = 180 / Math.PI;
    let t = [0, 0, 0];
    const e = hasFace ? eulerFromMatrix(matrix) : null;
    if (e) {
      t = [
        e.pitch * D * this.sx * this.gain,
        e.yaw * D * this.sy * this.gain,
        e.roll * D * this.sz * this.gain,
      ].map((v) => Math.max(-this.maxDeg, Math.min(this.maxDeg, v)));
      this.rad = e;
    }
    const a = this.smooth;
    for (let i = 0; i < 3; i++) this.v[i] = a * this.v[i] + (1 - a) * t[i];
    return this.v;
  }

  reset() {
    this.v = [0, 0, 0];
    this.rad = { pitch: 0, yaw: 0, roll: 0 };
  }
}
