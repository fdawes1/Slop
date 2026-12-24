import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Every builder receives the window's physical size (cm). z=0 is the glass, z<0 is behind it.

function rng(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

let envMap;
function environment(renderer) {
  if (!envMap) {
    const pm = new THREE.PMREMGenerator(renderer);
    envMap = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
  }
  return envMap;
}

const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
};
const std = (color, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function tiles(a, b, line, nx, ny) {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S * 2;
  const g = c.getContext('2d');
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * S, j * S, S, S);
    g.strokeStyle = line; g.lineWidth = 3; g.strokeRect(i * S, j * S, S, S);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(nx / 2, ny / 2);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Five inward-facing walls whose open side is exactly the screen. */
function box(w, h, d, { floor, ceil, side, back }) {
  const g = new THREE.Group(), P = (a, b) => new THREE.PlaneGeometry(a, b);
  const add = (geo, mat, pos, rot) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(...pos); m.rotation.set(...rot); m.receiveShadow = true; g.add(m);
  };
  add(P(w, d), floor, [0, -h / 2, -d / 2], [-Math.PI / 2, 0, 0]);
  add(P(w, d), ceil, [0, h / 2, -d / 2], [Math.PI / 2, 0, 0]);
  add(P(d, h), side, [-w / 2, 0, -d / 2], [0, Math.PI / 2, 0]);
  add(P(d, h), side, [w / 2, 0, -d / 2], [0, -Math.PI / 2, 0]);
  add(P(w, h), back, [0, 0, -d], [0, 0, 0]);
  return g;
}

function gallery(w, h, renderer) {
  const scene = new THREE.Scene(), d = w * 1.15, u = h / 10;
  scene.background = new THREE.Color('#d8d2c4');
  scene.environment = environment(renderer); scene.environmentIntensity = 0.45;

  const n = Math.max(6, Math.round(w / h * 6)), nd = Math.round(d / (w / n)), nh = Math.round(h / (w / n));
  const T = (x, y) => new THREE.MeshStandardMaterial({ map: tiles('#e4ddcd', '#e0d8c6', '#c9bfa9', x, y), roughness: 0.95 });
  scene.add(box(w, h, d, {
    floor: new THREE.MeshStandardMaterial({ map: tiles('#2f5d5a', '#e7dfcd', '#26403e', n, nd), roughness: 0.35 }),
    ceil: T(n, nd), side: T(nd, nh), back: T(n, nh),
  }));

  const light = new THREE.SpotLight('#fff1d8', 1, 0, 1.25, 0.6, 0);
  light.intensity = 1.7; light.position.set(-w * 0.18, h * 0.47, -d * 0.22);
  light.target.position.set(w * 0.05, -h / 2, -d * 0.45);
  light.castShadow = true; light.shadow.mapSize.set(2048, 2048); light.shadow.radius = 5;
  light.shadow.bias = -0.0004; light.shadow.normalBias = 0.05;
  light.shadow.camera.near = 1; light.shadow.camera.far = d * 2;
  scene.add(light, light.target, new THREE.HemisphereLight('#ffffff', '#7a9a92', 0.55));

  const plinth = (x, z, ph, item) => {
    scene.add(mesh(new THREE.BoxGeometry(u * 1.7, ph, u * 1.7), std('#f3eee2'), x, -h / 2 + ph / 2, z));
    item.position.set(x, -h / 2 + ph + item.userData.lift, z); item.castShadow = item.receiveShadow = true; scene.add(item);
  };
  const put = (geo, mat, lift) => { const m = new THREE.Mesh(geo, mat); m.userData.lift = lift; return m; };
  plinth(-w * 0.33, -d * 0.3, h * 0.28, put(new THREE.SphereGeometry(u, 48, 32), std('#ffffff', 0.05, 1), u));
  const cone = put(new THREE.IcosahedronGeometry(u * 1.05, 0), std('#e2a72e', 0.5), u * 1.35);
  plinth(w * 0.34, -d * 0.42, h * 0.38, cone);
  plinth(-w * 0.14, -d * 0.78, h * 0.5, put(new THREE.CylinderGeometry(u * 0.55, u * 0.8, u * 2, 6), std('#2b6cb0', 0.4), u));
  plinth(w * 0.17, -d * 0.86, h * 0.22, put(new THREE.TorusGeometry(u * 0.9, u * 0.32, 24, 64), std('#c8452f', 0.3), u * 1.22));

  // The star of the show floats out in front of the glass, well clear of the edges.
  const knot = mesh(new THREE.TorusKnotGeometry(u * 0.95, u * 0.3, 200, 24), std('#d9482b', 0.25), 0, 0, w * 0.16);
  scene.add(knot);
  const beads = Array.from({ length: 14 }, (_, i) => {
    const b = mesh(new THREE.SphereGeometry(u * 0.2, 24, 16), std(['#2f5d5a', '#e2a72e', '#2b6cb0'][i % 3], 0.3));
    scene.add(b); return b;
  });
  return { scene, update(t) {
    knot.rotation.set(t * 0.25, t * 0.4, 0); knot.position.y = Math.sin(t * 0.9) * u * 0.3;
    cone.rotation.y = t * 0.5;
    beads.forEach((b, i) => {
      const a = (i / beads.length) * Math.PI * 2 + t * 0.3;
      b.position.set(Math.cos(a) * w * 0.24, Math.sin(a * 2 + t * 0.4) * h * 0.13, -d * 0.36 + Math.sin(a) * d * 0.28);
    });
  } };
}

function lookout(w, h) {
  const scene = new THREE.Scene(), r = rng(7), u = h / 10;
  const haze = new THREE.Color('#f3b48a');
  const S = h / 30, land = new THREE.Group(); land.scale.setScalar(S); scene.add(land); // landscape is authored for a 30 cm tall screen
  scene.background = haze; scene.fog = new THREE.Fog(haze, 60 + 120 * S, 60 + 1500 * S);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 p; void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p; void main(){ vec3 d=normalize(p); float y=max(d.y,0.);
      vec3 c=mix(vec3(.91,.46,.26),vec3(.80,.36,.36),smoothstep(0.,.14,y)); c=mix(c,vec3(.13,.17,.36),smoothstep(.08,.55,y));
      float s=dot(d,normalize(vec3(.16,.085,-1.))); c+=vec3(1.,.62,.3)*pow(max(s,0.),180.)*.55; c=mix(c,vec3(1.,.9,.68),smoothstep(.9988,.9992,s));
      gl_FragColor=vec4(c,1.); #include <colorspace_fragment>
    }`.replace('#include', '\n#include'),
  }));
  scene.add(sky);

  scene.add(new THREE.HemisphereLight('#b9c4ff', '#6b4a3a', 1.5));
  const sun = new THREE.DirectionalLight('#ffb070', 3.2); sun.position.set(160, 100, -600); scene.add(sun);
  const room = new THREE.DirectionalLight('#ffe2c0', 1.3); room.position.set(-20, 40, 60); scene.add(room);

  const base = -62;
  const height = (x, z) => {
    const far = Math.pow(Math.min(1, Math.max(0, (-z - 90) / 750)), 1.7);
    const f = (s, o) => Math.sin(x * s + o) * Math.cos(z * s * 1.15 + o * 1.7);
    const ridge = 1 - Math.abs(f(0.0085, 2.1));
    return base + f(0.03, 1) * 5 + f(0.07, 4) * 2 + far * (Math.pow(ridge, 3) * 165 + f(0.02, 3) * 26 + f(0.05, 5) * 9) * (0.25 + 0.75 * Math.min(1, Math.abs(x - 40) / 260));
  };
  const geo = new THREE.PlaneGeometry(2400, 1500, 200, 150); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -760);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = height(pos.getX(i), pos.getZ(i)); pos.setY(i, y);
    const k = y - base;
    c.set(k > 125 ? '#f4ece6' : k > 60 ? '#7d6470' : k > 22 ? '#5c6b52' : '#6f8a4c').offsetHSL(0, 0, (r() - 0.5) * 0.04);
    c.toArray(col, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  land.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })));

  const N = 1100, treeGeo = new THREE.ConeGeometry(1, 3.4, 6); treeGeo.translate(0, 1.6, 0);
  const trees = new THREE.InstancedMesh(treeGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 1 }), N);
  const o = new THREE.Object3D();
  for (let i = 0; i < N; i++) {
    const z = -50 - Math.pow(r(), 1.4) * 480, x = (r() - 0.5) * (170 - z * 1.7), s = 1.3 + r() * 1.7;
    const y = height(x, z);
    o.position.set(x, y - 0.3, z); o.scale.setScalar(y - base > 70 ? 0 : s); o.rotation.y = r() * 6; o.updateMatrix();
    trees.setMatrixAt(i, o.matrix); trees.setColorAt(i, c.setHSL(0.27 + r() * 0.12, 0.32, 0.2 + r() * 0.1));
  }
  land.add(trees);

  const balloon = (x, y, z, s, a, b) => {
    const g = new THREE.Group(), pts = [];
    for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI; pts.push(new THREE.Vector2(Math.max(i < 10 ? 0.25 : 0, Math.sin(a)), 1.4 - Math.cos(a) * (i < 10 ? 1.4 : 1))); }
    const env = new THREE.LatheGeometry(pts, 24).toNonIndexed(), n = env.attributes.position.count, cc = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set(Math.floor(i / 6 / 20) % 4 < 2 ? a : b).toArray(cc, i * 3);
    env.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    g.add(new THREE.Mesh(env, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })));
    g.add(mesh(new THREE.BoxGeometry(0.34, 0.28, 0.34), std('#7a4a2a'), 0, -0.3, 0));
    g.position.set(x, y, z); g.scale.setScalar(s); g.userData = { x, y }; land.add(g); return g;
  };
  const balloons = [
    balloon(-24, -4, -75, 5.5, '#d9482b', '#f6e7cf'), balloon(48, 10, -150, 8, '#2f7f86', '#f4c95d'),
    balloon(-75, 32, -290, 10, '#f4c95d', '#8b3a62'), balloon(18, 6, -420, 10, '#f6e7cf', '#38508f'),
  ];

  // Window frame right at the glass: the near reference that makes the far view move.
  const wood = std('#efe6d6', 0.7), t = u * 0.45, dp = u * 1.6;
  const bar = (bw, bh, x, y, z = -dp / 2, bd = dp) => scene.add(mesh(new THREE.BoxGeometry(bw, bh, bd), wood, x, y, z));
  bar(w, t, 0, h / 2 - t / 2); bar(t, h, -w / 2 + t / 2, 0); bar(t, h, w / 2 - t / 2, 0);
  bar(w, t, 0, -h / 2 + t / 2, -dp, dp * 2);
  bar(t * 0.6, h, 0, 0, -dp * 0.8, t * 0.6); bar(w, t * 0.6, 0, h * 0.14, -dp * 0.8, t * 0.6);
  const pot = (x, s, color, leaf) => {
    const y = -h / 2 + t, z = -dp * 1.25;
    scene.add(mesh(new THREE.CylinderGeometry(s, s * 0.72, s * 1.5, 24), std(color), x, y + s * 0.75, z));
    for (let i = 0; i < 16; i++) {
      const g = new THREE.ConeGeometry(s * 0.17, s * 2.2, 5); g.translate(0, s * 1.1, 0);
      const l = mesh(g, std(leaf), x, y + s * 1.4, z); l.rotation.set((r() - 0.5) * 1.5, r() * 6, (r() - 0.5) * 1.5); scene.add(l);
    }
  };
  pot(-w * 0.36, u * 0.6, '#b9552f', '#3f7a4a'); pot(-w * 0.27, u * 0.42, '#2f5d5a', '#7a9a45'); pot(w * 0.37, u * 0.52, '#d9a441', '#3b6b52');

  return { scene, update(time) {
    balloons.forEach((b, i) => { b.position.y = b.userData.y + Math.sin(time * 0.35 + i * 2) * 2; b.position.x = b.userData.x + Math.sin(time * 0.08 + i) * 6; b.rotation.y = time * 0.08 + i; });
  } };
}

function aquarium(w, h) {
  const scene = new THREE.Scene(), d = w * 0.95, u = h / 10, r = rng(21);
  const water = new THREE.Color('#0b5a78');
  scene.background = water; scene.fog = new THREE.Fog(water, 60, 60 + d * 2.8);
  scene.add(new THREE.HemisphereLight('#e6fbff', '#5d8a80', 2.3));
  const top = new THREE.DirectionalLight('#eaffff', 2.6); top.position.set(-w * 0.2, h * 2, w * 0.4); top.target.position.set(0, 0, -d / 2);
  top.castShadow = true; top.shadow.mapSize.set(2048, 2048); top.shadow.normalBias = 0.05;
  Object.assign(top.shadow.camera, { left: -w, right: w, top: w, bottom: -w, near: 1, far: h * 6 }); scene.add(top, top.target);

  const glass = new THREE.MeshStandardMaterial({ color: '#0f6d8c', roughness: 1 });
  scene.add(box(w, h, d, { floor: std('#d9bf8c', 1), ceil: new THREE.MeshBasicMaterial({ color: '#9fe6f2' }), side: glass, back: glass }));
  const sand = new THREE.PlaneGeometry(w, d, 60, 60); sand.rotateX(-Math.PI / 2);
  for (let i = 0, p = sand.attributes.position; i < p.count; i++) p.setY(i, u * 0.35 + (Math.sin(p.getX(i) * 0.35) + Math.cos(p.getZ(i) * 0.5 + p.getX(i) * 0.2)) * u * 0.14);
  sand.computeVertexNormals(); scene.add(mesh(sand, std('#e3c994', 1), 0, -h / 2, -d / 2));

  for (let i = 0; i < 16; i++) {
    const s = u * (0.4 + r() * 1.1), side = r() < 0.5 ? -1 : 1;
    const m = mesh(new THREE.DodecahedronGeometry(s, 0), std(['#56636b', '#6f6a63', '#44545c'][i % 3], 1), side * w * (0.18 + r() * 0.3), -h / 2 + s * 0.6, -d * (0.12 + r() * 0.82));
    m.rotation.set(r() * 3, r() * 3, 0); m.scale.y = 0.7; m.material.flatShading = true; scene.add(m);
  }

  const time = { value: 0 }, weeds = ['#3fa06a', '#7fb548', '#c4546c'].map((color) => {
    const m = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.8 });
    m.onBeforeCompile = (s) => { s.uniforms.uT = time;
      s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float k=uv.y*uv.y; vec3 wp=(modelMatrix*vec4(position,1.)).xyz; transformed.x+=sin(uT*1.1+wp.x*.3+wp.z*.2+uv.y*3.)*k*${(u * 0.6).toFixed(3)};`); };
    return m;
  });
  for (let i = 0; i < 70; i++) {
    const cl = i % 7, side = cl % 2 ? 1 : -1, H = h * (0.2 + r() * 0.45);
    const g = new THREE.PlaneGeometry(u * 0.35, H, 1, 14); g.translate(0, H / 2, 0);
    for (let j = 0, p = g.attributes.position; j < p.count; j++) p.setX(j, p.getX(j) * (1 - 0.85 * p.getY(j) / H));
    const m = mesh(g, weeds[cl % 3], side * w * (0.2 + cl * 0.038) + (r() - 0.5) * u * 1.8, -h / 2 + u * 0.2, -d * (0.14 + cl * 0.12) + (r() - 0.5) * u * 1.8);
    m.rotation.y = (r() - 0.5) * 1.2; scene.add(m);
  }

  const body = new THREE.SphereGeometry(1, 24, 16); body.scale(1, 0.55, 0.26);
  const tri = (pts) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return g; };
  const tail = tri([0, 0, 0, -0.75, 0.55, 0, -0.5, 0, 0, 0, 0, 0, -0.5, 0, 0, -0.75, -0.55, 0]);
  const fin = tri([0.35, 0.42, 0, -0.45, 0.85, 0, -0.55, 0.38, 0]);
  const eyeW = new THREE.SphereGeometry(0.11, 12, 8), eyeB = new THREE.SphereGeometry(0.07, 12, 8), black = std('#0b1418', 0.2), white = std('#ffffff', 0.4);
  const species = [['#ff7a2f', '#ffd9a8', 0.75], ['#ffd23f', '#fff0a8', 0.55], ['#4fb7ff', '#e6f6ff', 0.4], ['#e84a6f', '#ffc2cf', 0.6]];
  const fish = Array.from({ length: 34 }, (_, i) => {
    const hero = i === 0, sp = species[i % 4], g = new THREE.Group(), s = u * (hero ? 1.15 : sp[2] * (0.8 + r() * 0.5));
    const mb = std(sp[0], 0.45), mf = std(sp[1], 0.6); mf.side = THREE.DoubleSide;
    const b = mesh(body, mb), tl = mesh(tail, mf, -0.9, 0, 0); g.add(b, tl, mesh(fin, mf));
    for (const z of [-1, 1]) { g.add(mesh(eyeW, white, 0.66, 0.12, z * 0.16), mesh(eyeB, black, 0.7, 0.12, z * 0.23)); }
    g.scale.setScalar(s); scene.add(g);
    // Ellipses reach their nearest point mid-tank, so the hero fish exits the glass without clipping the edge.
    const rz = hero ? d * 0.3 : d * (0.06 + r() * 0.22), rx = w * (hero ? 0.3 : 0.12 + r() * 0.2);
    return { g, tl, rx, rz, cx: hero ? 0 : (r() - 0.5) * 2 * (w * 0.44 - rx), cz: hero ? -d * 0.12 : -rz - u - r() * (d * 0.94 - 2 * rz - u),
      y: hero ? h * 0.05 : (r() - 0.42) * h * 0.66, sp: (hero ? 0.4 : 0.22 + r() * 0.35) * (r() < 0.5 ? -1 : 1), ph: r() * 6.28 };
  });

  const NB = 70, bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshStandardMaterial({ color: '#dffaff', transparent: true, opacity: 0.45, roughness: 0.05, depthWrite: false }), NB);
  bubbles.frustumCulled = false;
  const bs = Array.from({ length: NB }, (_, i) => ({ x: [-0.3, 0.12, 0.36][i % 3] * w, z: [-0.3, -0.75, -0.5][i % 3] * d, p: r(), v: 0.09 + r() * 0.06, s: u * (0.05 + r() * 0.13) }));
  scene.add(bubbles);
  const o = new THREE.Object3D();
  return { scene, update(t) {
    time.value = t;
    for (const f of fish) {
      const a = t * f.sp + f.ph, q = Math.sign(f.sp);
      f.g.position.set(f.cx + Math.sin(a) * f.rx, f.y + Math.sin(a * 1.7) * u * 0.5, f.cz + Math.cos(a) * f.rz);
      f.g.rotation.y = Math.atan2(Math.sin(a) * f.rz * q, Math.cos(a) * f.rx * q) + Math.sin(t * 7 + f.ph) * 0.07;
      f.tl.rotation.y = Math.sin(t * 7 + f.ph) * 0.5;
    }
    bs.forEach((b, i) => { const k = (b.p + t * b.v) % 1;
      o.position.set(b.x + Math.sin(k * 20 + i) * u * 0.2, -h / 2 + k * h, b.z); o.scale.setScalar(b.s * (0.6 + k * 0.6)); o.updateMatrix(); bubbles.setMatrixAt(i, o.matrix); });
    bubbles.instanceMatrix.needsUpdate = true;
  } };
}

function placeholder() {
  const c = document.createElement('canvas'); c.width = 1600; c.height = 900;
  const g = c.getContext('2d');
  g.fillStyle = '#f2ede2'; g.fillRect(0, 0, 1600, 900);
  g.fillStyle = '#1e3b3a'; g.font = '700 150px "Segoe UI", system-ui, sans-serif'; g.fillText('Your screen,', 110, 290); g.fillText('in relief', 110, 450);
  g.font = '400 46px "Segoe UI", system-ui, sans-serif'; g.fillText('Choose "Pick a window" below. Text, icons and', 116, 560); g.fillText('pictures lift off the page as you move.', 116, 624);
  ['#d9482b', '#e2a72e', '#2b6cb0', '#2f5d5a'].forEach((k, i) => { g.fillStyle = k; g.beginPath(); g.roundRect(116 + i * 170, 700, 130, 110, 24); g.fill(); });
  g.fillStyle = '#d9482b'; g.beginPath(); g.arc(1330, 330, 130, 0, 7); g.fill();
  return new THREE.CanvasTexture(c);
}

/** Most common colour around each cell of a coarse grid: the page's local background, which stays flat. */
function backgroundMap(source) {
  const GX = 6, GY = 4, W = 192, H = 108;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false;
  const tex = new THREE.DataTexture(new Uint8Array(GX * GY * 4), GX, GY); // nearest filtering by default
  tex.colorSpace = THREE.SRGBColorSpace;
  const refresh = () => {
    g.drawImage(source, 0, 0, W, H);
    const px = g.getImageData(0, 0, W, H).data, cw = W / GX, ch = H / GY;
    for (let gy = 0; gy < GY; gy++) for (let gx = 0; gx < GX; gx++) {
      const bins = new Map(); let best = null;
      const x0 = Math.max(0, (gx - 0.5) * cw), x1 = Math.min(W, (gx + 1.5) * cw), y0 = Math.max(0, (gy - 0.5) * ch), y1 = Math.min(H, (gy + 1.5) * ch);
      for (let y = Math.ceil(y0); y < y1; y++) for (let x = Math.ceil(x0); x < x1; x++) {
        const i = (y * W + x) * 4, key = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
        let b = bins.get(key); if (!b) bins.set(key, (b = [0, 0, 0, 0]));
        b[0]++; b[1] += px[i]; b[2] += px[i + 1]; b[3] += px[i + 2];
        if (!best || b[0] > best[0]) best = b;
      }
      // DataTexture rows run bottom-up, canvas rows top-down.
      tex.image.data.set([best[1] / best[0], best[2] / best[0], best[3] / best[0], 255], ((GY - 1 - gy) * GX + gx) * 4);
    }
    tex.needsUpdate = true;
  };
  refresh();
  return { tex, refresh };
}

function relief(w, h, renderer, { video }) {
  const scene = new THREE.Scene(), d = w * 0.7; scene.background = new THREE.Color('#14201f');
  const wall = (x, y) => new THREE.MeshBasicMaterial({ map: tiles('#1b2c2b', '#1e3130', '#35514e', x, y) });
  scene.add(box(w, h, d, { floor: wall(16, 11), ceil: wall(16, 11), side: wall(11, 9), back: wall(16, 9) }));

  const map = video ? new THREE.VideoTexture(video) : placeholder();
  map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = 8;
  const aspect = video ? video.videoWidth / video.videoHeight : 16 / 9;
  const pw = Math.min(w * 0.84, h * 0.84 * aspect), ph = pw / aspect, L = 40;
  const background = backgroundMap(video ?? map.image);
  // A stack of thin slices. Each keeps only pixels that stand out from their surroundings by enough,
  // so text and icons become solid extrusions.
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, bgMap: { value: background.tex }, depth: { value: w * 0.045 } }, side: THREE.DoubleSide,
    vertexShader: `uniform float depth; varying vec2 vUv; varying float k;
      void main(){ vUv=uv; k=float(gl_InstanceID)/${L - 1}.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy,position.z+k*depth,1.); }`,
    fragmentShader: `uniform sampler2D map, bgMap; varying vec2 vUv; varying float k;
      void main(){ vec3 c=texture2D(map,vUv).rgb; vec3 bg=texture2D(bgMap,vUv).rgb;
        float e=length(sqrt(c)-sqrt(bg)); float ht=smoothstep(.07,.3,e);
        if(k>0. && k>ht) discard;
        float topFace=step(ht-k,${(1.02 / (L - 1)).toFixed(5)});
        gl_FragColor=vec4(c*mix(.28+.3*k,1.,topFace),1.);
        #include <colorspace_fragment>
      }`,
  });
  const slab = new THREE.InstancedMesh(new THREE.PlaneGeometry(pw, ph), mat, L);
  for (let i = 0; i < L; i++) slab.setMatrixAt(i, new THREE.Matrix4());
  slab.frustumCulled = false; slab.position.z = -w * 0.045; scene.add(slab);
  scene.add(mesh(new THREE.BoxGeometry(pw * 1.02, ph * 1.03, w * 0.012), new THREE.MeshBasicMaterial({ color: '#0a1211' }), 0, 0, -w * 0.052));
  let next = 0;
  return { scene, dispose: () => background.tex.dispose(), update(t) {
    if (video && t > next) { background.refresh(); next = t + 0.5; }
  } };
}

export const SCENES = [
  { id: 'gallery', name: 'Gallery', build: gallery }, { id: 'lookout', name: 'Lookout', build: lookout },
  { id: 'aquarium', name: 'Aquarium', build: aquarium }, { id: 'relief', name: 'My screen', build: relief },
];

export function disposeScene(scene) {
  scene.traverse((o) => {
    o.geometry?.dispose();
    if (o.isInstancedMesh) o.dispose();
    o.shadow?.map?.dispose();
    for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.uniforms?.map?.value?.dispose(); m.dispose(); }
  });
}
