// Pure maths, no DOM. All distances are centimetres.
// World space: origin at the centre of the screen, +x to the viewer's right, +y up, +z towards the viewer.

export const NEUTRAL = { x: 0, y: 0, z: 60 };
const EYE_CORNER_SPAN = 8.9; // outer eye corner to outer eye corner on an average adult face
const OUTER_R = 33, INNER_R = 133, INNER_L = 362, OUTER_L = 263;
const rad = (d) => (d * Math.PI) / 180;

/** Physical size of the monitor from its diagonal (inches) and pixel aspect ratio. */
export function screenSize(diagonalInches, aspect) {
  const h = (diagonalInches * 2.54) / Math.hypot(aspect, 1);
  return { w: h * aspect, h };
}

/** Eye midpoint in the webcam's own frame, from normalised face landmarks. */
export function eyeInCamera(lm, imgW, imgH, hfovDeg) {
  const f = imgW / 2 / Math.tan(rad(hfovDeg) / 2);
  const a = lm[OUTER_R], b = lm[OUTER_L];
  // Landmark z shares x's scale; including it keeps distance steady when the head turns.
  const span = Math.hypot((a.x - b.x) * imgW, (a.y - b.y) * imgH, (a.z - b.z) * imgW);
  if (span < 1) return null;
  const z = (f * EYE_CORNER_SPAN) / span;
  const mean = (k) => (lm[OUTER_R][k] + lm[INNER_R][k] + lm[INNER_L][k] + lm[OUTER_L][k]) / 4;
  return {
    x: (-(mean('x') - 0.5) * imgW * z) / f, // the camera faces the viewer, so left/right flips
    y: (-(mean('y') - 0.5) * imgH * z) / f,
    z,
  };
}

/** Webcam frame to screen frame. The webcam sits just above the top edge; pitch/yaw are its aim. */
export function cameraToScreen(p, screenH, pitchDeg, yawDeg) {
  const cp = Math.cos(rad(pitchDeg)), sp = Math.sin(rad(pitchDeg));
  const cy = Math.cos(rad(yawDeg)), sy = Math.sin(rad(yawDeg));
  const y = p.y * cp - p.z * sp;
  const z = p.y * sp + p.z * cp;
  return { x: p.x * cy + z * sy, y: y + screenH / 2 + 1, z: z * cy - p.x * sy };
}

/** Pitch/yaw that put the viewer's current position dead centre in front of the screen. */
export function solveCentre(p, screenH) {
  const deg = 180 / Math.PI;
  const r = Math.hypot(p.y, p.z);
  // Want p.y*cos(t) - p.z*sin(t) = -(screenH/2 + 1), i.e. r*sin(phi - t) = target.
  const s = Math.max(-1, Math.min(1, -(screenH / 2 + 1) / r));
  const pitch = Math.atan2(p.y, p.z) - Math.asin(s);
  const z = p.y * Math.sin(pitch) + p.z * Math.cos(pitch);
  return { pitch: pitch * deg, yaw: Math.atan2(-p.x, z) * deg };
}

/** Asymmetric frustum whose cross-section at z=0 is exactly the window. */
export function frustum(eye, w, h, near) {
  const k = near / eye.z;
  return {
    left: (-w / 2 - eye.x) * k, right: (w / 2 - eye.x) * k,
    top: (h / 2 - eye.y) * k, bottom: (-h / 2 - eye.y) * k,
  };
}

/** One Euro filter: heavy smoothing when still, low lag when moving. */
export class OneEuro {
  constructor() { this.reset(); }
  reset() { this.x = null; this.dx = 0; }
  next(v, dt, minCutoff, beta) {
    if (this.x === null) { this.x = v; return v; }
    const alpha = (fc) => { const r = 2 * Math.PI * fc * dt; return r / (r + 1); };
    this.dx += alpha(1.5) * ((v - this.x) / dt - this.dx);
    this.x += alpha(minCutoff + beta * Math.abs(this.dx)) * (v - this.x);
    return this.x;
  }
}
