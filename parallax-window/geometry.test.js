import test from 'node:test';
import assert from 'node:assert/strict';
import { screenSize, eyeInCamera, cameraToScreen, solveCentre, frustum, OneEuro } from './public/geometry.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

/** Project an unrotated face centred at (x,y,z) into a pinhole webcam. */
function face(x, y, z, W = 640, H = 480, hfov = 70) {
  const f = W / 2 / Math.tan((hfov * Math.PI) / 360);
  const at = (dx) => ({ x: 0.5 - ((x + dx) * f) / z / W, y: 0.5 - (y * f) / z / H, z: 0 });
  return { 33: at(4.45), 133: at(1.5), 362: at(-1.5), 263: at(-4.45) };
}

test('24in 16:9 screen is about 53 x 30 cm', () => {
  const s = screenSize(24, 16 / 9);
  near(s.w, 53.13, 0.01); near(s.h, 29.89, 0.01);
});

test('recovers a known eye position from landmarks', () => {
  const p = eyeInCamera(face(12, -7, 55), 640, 480, 70);
  near(p.x, 12); near(p.y, -7); near(p.z, 55);
});

test('centring maps the current position onto the screen axis', () => {
  const p = { x: 6, y: -4, z: 60 };
  const c = solveCentre(p, 30);
  const s = cameraToScreen(p, 30, c.pitch, c.yaw);
  near(s.x, 0); near(s.y, 0); assert.ok(s.z > 55);
});

test('screen-plane corners stay pinned to the window edges from any eye position', () => {
  for (const eye of [{ x: 0, y: 0, z: 60 }, { x: 20, y: -9, z: 45 }, { x: -30, y: 12, z: 80 }]) {
    const n = 1, f = frustum(eye, 50, 30, n);
    const ndc = (px, py) => {
      const X = ((px - eye.x) * n) / eye.z, Y = ((py - eye.y) * n) / eye.z;
      return [(2 * X - f.left - f.right) / (f.right - f.left), (2 * Y - f.top - f.bottom) / (f.top - f.bottom)];
    };
    const [a, b] = ndc(25, 15), [c, d] = ndc(-25, -15);
    near(a, 1); near(b, 1); near(c, -1); near(d, -1);
  }
});

test('filter converges and damps jitter', () => {
  const f = new OneEuro(); let v;
  for (let i = 0; i < 200; i++) v = f.next(10 + (i % 2 ? 0.2 : -0.2), 1 / 30, 1, 0.05);
  near(v, 10, 0.06);
});
