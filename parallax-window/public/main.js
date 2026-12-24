import * as THREE from 'three';
import { NEUTRAL, OneEuro, cameraToScreen, eyeInCamera, frustum, screenSize, solveCentre } from './geometry.js';
import { SCENES, disposeScene } from './scenes.js';

const $ = (id) => document.getElementById(id);
const DEFAULTS = { diagonal: screen.width >= 1900 ? 24 : 14, hfov: 70, strength: 1, smoothing: 0.5, pitch: 0, yaw: 0, scene: 'gallery', preview: true };
let saved = {};
try { saved = JSON.parse(localStorage.getItem('parallax-window')) || {}; } catch { /* corrupt or blocked storage: use defaults */ }
const cfg = { ...DEFAULTS, ...saved };
const save = () => { try { localStorage.setItem('parallax-window', JSON.stringify(cfg)); } catch { /* not persisted */ } };

// ---------- viewer position ----------
const state = { mode: 'idle', raw: null, target: { ...NEUTRAL }, eye: { ...NEUTRAL }, lastSeen: -1e9, lastSample: 0 };
const filters = { x: new OneEuro(), y: new OneEuro(), z: new OneEuro() };
const mouse = { x: 0, y: 0, z: 60 };

function monitor() { return screenSize(cfg.diagonal, screen.width / screen.height); }

/** Physical size and centre of the visible page on the monitor, so the illusion holds when not fullscreen. */
function viewport() {
  const m = monitor(), perPx = m.w / screen.width;
  const w = Math.min(innerWidth * perPx, m.w), h = Math.min(innerHeight * perPx, m.h);
  if (document.fullscreenElement) return { w, h, cx: 0, cy: 0 };
  const left = window.screenX - (screen.availLeft || 0) + (outerWidth - innerWidth) / 2;
  const top = window.screenY - (screen.availTop || 0) + (outerHeight - innerHeight);
  const lim = (v, a) => Math.max(-a, Math.min(a, v));
  return { w, h, cx: lim((left + innerWidth / 2 - screen.width / 2) * perPx, m.w / 2), cy: lim(-(top + innerHeight / 2 - screen.height / 2) * perPx, m.h / 2) };
}

function onFace(lm, w, h, now) {
  drawPreview(lm, w, h);
  const p = lm && eyeInCamera(lm, w, h, cfg.hfov);
  if (!p) return;
  if (now - state.lastSeen > 500) Object.values(filters).forEach((f) => f.reset());
  const dt = Math.min(0.1, Math.max(0.004, (now - state.lastSample) / 1000));
  state.lastSample = now; state.lastSeen = performance.now(); state.raw = p;
  const s = cameraToScreen(p, monitor().h, cfg.pitch, cfg.yaw);
  const cutoff = 4 * Math.pow(0.08, cfg.smoothing); // 0 = twitchy, 1 = very steady
  state.target = {
    x: filters.x.next(s.x, dt, cutoff, 0.12), y: filters.y.next(s.y, dt, cutoff, 0.12),
    z: filters.z.next(s.z, dt, cutoff * 0.6, 0.05), // distance is the noisiest axis
  };
}

function currentTarget(t) {
  if (state.mode === 'mouse') return mouse;
  if (state.mode === 'camera' && performance.now() - state.lastSeen < 1200) return state.target;
  return { x: Math.sin(t * 0.5) * 9, y: Math.sin(t * 0.37) * 4, z: 60 }; // nobody there: drift gently
}

// ---------- rendering ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
const camera = new THREE.PerspectiveCamera();
camera.matrixAutoUpdate = false;
let world = null, shareVideo = null;

function rebuild() {
  if (!innerWidth || !innerHeight) return; // hidden or minimised; the resize event brings us back
  if (world) { disposeScene(world.scene); world.dispose?.(); }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  const v = viewport();
  world = SCENES.find((s) => s.id === cfg.scene).build(v.w, v.h, renderer, { video: shareVideo });
}

function setScene(id) {
  cfg.scene = id; save(); rebuild();
  document.querySelectorAll('#scenes button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === id));
  $('share').hidden = id !== 'relief';
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (!world || !innerWidth || !innerHeight) return;
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const t = now / 1000, goal = currentTarget(t);
  const seen = state.mode === 'mouse' || goal === state.target;
  const k = 1 - Math.exp(-dt / (seen ? 0.03 : 0.6)); // fills in between webcam frames; slow when drifting
  for (const a of ['x', 'y', 'z']) state.eye[a] += (goal[a] - state.eye[a]) * k;

  const v = viewport();
  const eye = { x: state.eye.x * cfg.strength - v.cx, y: state.eye.y * cfg.strength - v.cy, z: Math.max(22, state.eye.z) };
  const near = 1, far = 4000, f = frustum(eye, v.w, v.h, near);
  camera.matrix.makeTranslation(eye.x, eye.y, eye.z);
  camera.matrixWorldNeedsUpdate = true;
  camera.projectionMatrix.makePerspective(f.left, f.right, f.top, f.bottom, near, far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  world.update(t);
  renderer.render(world.scene, camera);
}

// ---------- interface ----------
function status(text) { if ($('status').textContent !== text) $('status').textContent = text; }
setInterval(() => {
  const found = performance.now() - state.lastSeen < 1200;
  $('distance').textContent = state.mode === 'camera' && found ? `${Math.round(state.target.z)} cm` : 'no face';
  if (state.mode === 'camera') status(found ? 'Tracking' : 'Looking for your face');
  if (state.mode === 'mouse') status('Mouse control');
}, 250);

function drawPreview(lm, w, h) {
  const c = $('preview');
  if (c.hidden) return;
  const g = c.getContext('2d');
  c.width = 200; c.height = Math.round((200 * h) / w);
  g.save(); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage($('cam'), 0, 0, c.width, c.height);
  if (lm) { g.fillStyle = '#ffd23f'; for (const i of [33, 133, 362, 263]) { g.beginPath(); g.arc(lm[i].x * c.width, lm[i].y * c.height, 3, 0, 7); g.fill(); } }
  g.restore();
}
function showPreview() { $('preview').hidden = !(cfg.preview && state.mode === 'camera'); }

let tracker = null;
async function useCamera() {
  $('error').textContent = ''; $('start').disabled = true; $('start').textContent = 'Starting…';
  try {
    if (!navigator.mediaDevices) throw new Error('Open this page through localhost to use the webcam.');
    const { Tracker } = await import('./tracker.js');
    tracker ??= new Tracker($('cam'), onFace, () => { state.mode = 'idle'; showPreview(); status('Webcam disconnected'); $('intro').hidden = false; });
    await tracker.start();
    enter('camera');
  } catch (e) {
    console.error(e);
    $('error').textContent = {
      NotAllowedError: 'Webcam access was blocked. Allow it in the address bar or in Windows Settings > Privacy > Camera, then try again. Previews embedded in other apps often block cameras, so use Edge or Chrome.',
      NotFoundError: 'No webcam found. Plug one in, or use the mouse.',
      NotReadableError: 'Another app is using the webcam. Close it, then try again.',
    }[e.name] || `Could not start tracking. ${e.message}`;
  }
  $('start').disabled = false; $('start').textContent = 'Track my head';
}
function enter(mode) { state.mode = mode; $('intro').hidden = true; showPreview(); wake(); }

function centre() {
  if (state.mode !== 'camera' || performance.now() - state.lastSeen > 1200) return status('Need to see your face to centre');
  const c = solveCentre(state.raw, monitor().h);
  cfg.pitch = c.pitch; cfg.yaw = c.yaw; save();
  Object.values(filters).forEach((f) => f.reset());
}

async function share() {
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: { width: { max: 1920 }, frameRate: { ideal: 30 } }, audio: false });
    shareVideo?.srcObject?.getTracks().forEach((t) => t.stop());
    const v = Object.assign(document.createElement('video'), { muted: true, srcObject: stream });
    await v.play(); shareVideo = v;
    stream.getVideoTracks()[0].addEventListener('ended', () => { if (shareVideo === v) { shareVideo = null; if (cfg.scene === 'relief') rebuild(); } });
    if (cfg.scene === 'relief') rebuild();
  } catch (e) { if (e.name !== 'NotAllowedError') status(`Could not share: ${e.message}`); }
}

const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
const toggleSettings = () => { $('settings').hidden = !$('settings').hidden; $('open-settings').setAttribute('aria-expanded', !$('settings').hidden); };

for (const s of SCENES) {
  const b = document.createElement('button'); b.textContent = s.name; b.dataset.id = s.id; b.onclick = () => setScene(s.id); $('scenes').append(b);
}
const formats = { diagonal: (v) => `${v} in`, hfov: (v) => `${v}°`, strength: (v) => `${v.toFixed(1)}×`, smoothing: (v) => `${Math.round(v * 100)}%` };
function syncSettings() {
  for (const k in formats) { $(k).value = cfg[k]; $(`${k}-out`).textContent = formats[k](cfg[k]); }
  $('show-preview').checked = cfg.preview;
}
let timer;
const rebuildSoon = () => { clearTimeout(timer); timer = setTimeout(rebuild, 150); };
for (const k in formats) $(k).oninput = (e) => { cfg[k] = +e.target.value; save(); syncSettings(); if (k === 'diagonal') rebuildSoon(); };
$('show-preview').onchange = (e) => { cfg.preview = e.target.checked; save(); showPreview(); };
$('reset').onclick = () => { Object.assign(cfg, DEFAULTS, { scene: cfg.scene }); save(); syncSettings(); showPreview(); rebuild(); };
$('start').onclick = useCamera; $('use-mouse').onclick = () => enter('mouse');
$('centre').onclick = centre; $('share').onclick = share; $('fullscreen').onclick = fullscreen; $('open-settings').onclick = toggleSettings;

addEventListener('resize', rebuildSoon);
addEventListener('pointermove', (e) => { mouse.x = (e.clientX / innerWidth - 0.5) * 56; mouse.y = (0.5 - e.clientY / innerHeight) * 34; wake(); });
$('view').addEventListener('wheel', (e) => { mouse.z = Math.max(30, Math.min(120, mouse.z + e.deltaY * 0.04)); }, { passive: true });
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.type === 'range') return;
  const n = SCENES[+e.key - 1];
  if (n) setScene(n.id);
  else if (e.key === 'f') fullscreen(); else if (e.key === 'c') centre(); else if (e.key === 's') toggleSettings(); else return;
  wake();
});
let idle;
function wake() {
  document.body.classList.remove('quiet'); clearTimeout(idle);
  idle = setTimeout(() => { if ($('intro').hidden && $('settings').hidden && !document.querySelector('#bar :focus-visible')) document.body.classList.add('quiet'); }, 3000);
}
$('bar').addEventListener('focusin', wake);

if (!SCENES.some((s) => s.id === cfg.scene)) cfg.scene = 'gallery';
syncSettings(); setScene(cfg.scene); requestAnimationFrame(frame);
