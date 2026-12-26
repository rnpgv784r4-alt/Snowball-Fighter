// Everything drawn in 3D: the pieces the course is built from, the snowmen, the snow and the view.
// Units are metres. Inside the player's rig the screen is a pane of glass at z = 0, with the eye behind it.
import * as THREE from './vendor/three.module.js';

export const HAND_Z = 0.2;

const lam = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
const flat = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });
const SNOW = lam(0xf3f6ff), WARM = flat(0xffcf73), WOOD = lam(0x6b4433), DARK = lam(0x232842);

function add(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ball = (r, s = 20) => new THREE.SphereGeometry(r, s, Math.ceil(s * 0.7));

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.35, 'rgba(255,255,255,.38)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 256);
  l.addColorStop(0, '#1b2a5c');
  l.addColorStop(0.5, '#4d5a9c');
  l.addColorStop(0.78, '#c98a9d');
  l.addColorStop(1, '#ffc59a');
  g.fillStyle = l;
  g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function gable(w, rise, d) { // a roof prism whose ridge runs along z
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, rise); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return g;
}

function house(x, z, w, h, color, face) { // the front looks along +z until it is turned by face
  const g = new THREE.Group(), d = 4.6, wall = lam(color);
  add(g, box(w, h, d), wall, 0, h / 2);
  add(g, gable(w, w * 0.42, d - 0.02), wall, 0, h);
  const roof = add(g, gable(w + 0.7, w * 0.42 + 0.3, d + 0.5), SNOW, 0, h + 0.14, -0.35);
  roof.scale.y = 1.02;
  add(g, box(0.55, 1.5, 0.55), lam(0x8c4a43), w * 0.27, h + w * 0.36, -0.7);
  add(g, box(0.72, 0.16, 0.72), SNOW, w * 0.27, h + w * 0.36 + 0.8, -0.7);
  const f = d / 2;
  const pane = (px, py, pw, ph) => {
    add(g, box(pw + 0.2, ph + 0.2, 0.08), lam(0xfff3df), px, py, f + 0.02);
    add(g, box(pw, ph, 0.1), WARM, px, py, f + 0.04);
    add(g, box(0.06, ph, 0.12), WOOD, px, py, f + 0.05);
    add(g, box(pw, 0.06, 0.12), WOOD, px, py, f + 0.05);
    add(g, box(pw + 0.34, 0.12, 0.26), SNOW, px, py - ph / 2 - 0.12, f + 0.1);
  };
  pane(-w * 0.27, 1.45, 1.05, 1.1);
  pane(w * 0.29, 1.45, 0.9, 1.1);
  if (h > 3) { pane(-w * 0.25, 3.15, 0.85, 0.95); pane(w * 0.25, 3.15, 0.85, 0.95); }
  add(g, box(0.95, 2, 0.1), lam(0xa52f38), 0, 1, f + 0.04);
  const wreath = add(g, new THREE.TorusGeometry(0.2, 0.07, 8, 18), lam(0x2f6b4a), 0, 1.45, f + 0.14);
  wreath.rotation.z = 0.3;
  add(g, box(1.5, 0.18, 0.9), SNOW, 0, 0.09, f + 0.45);
  g.position.set(x, 0, z);
  g.rotation.y = face;
  return g;
}

function tree(x, z, s, glow) {
  const g = new THREE.Group(), green = lam(0x2c5a58);
  add(g, new THREE.CylinderGeometry(0.13, 0.17, 0.7, 8), WOOD, 0, 0.35);
  for (let i = 0; i < 3; i++) {
    const r = 1.05 - i * 0.26, y = 1.05 + i * 0.68;
    add(g, new THREE.ConeGeometry(r, 1.15, 12), green, 0, y);
    add(g, new THREE.ConeGeometry(r * 0.66, 0.62, 12), SNOW, 0, y + 0.3);
  }
  if (glow) for (let i = 0; i < 16; i++) {
    const t = i / 16, a = i * 2.4, r = 1.0 * (1 - t) + 0.1;
    add(g, ball(0.055, 6), flat([0xffd27a, 0xff7a6b, 0x8fd8ff][i % 3]), Math.cos(a) * r, 0.75 + t * 1.9, Math.sin(a) * r);
  }
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return g;
}

// Joins meshes into one per material type, painted with vertex colours, to save drawing time.
function join(list, matrixOf) {
  const out = [];
  for (const lit of [true, false]) {
    const parts = list.filter(o => !!o.material.isMeshLambertMaterial === lit).map(o => ({
      g: (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(matrixOf(o)), c: o.material.color }));
    if (!parts.length) continue;
    const total = parts.reduce((a, p) => a + p.g.attributes.position.count, 0);
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    let at = 0;
    for (const { g, c } of parts) {
      const n = g.attributes.position.count;
      pos.set(g.attributes.position.array, at * 3);
      nor.set(g.attributes.normal.array, at * 3);
      for (let i = at; i < at + n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      at += n;
      g.dispose();
    }
    const all = new THREE.BufferGeometry();
    all.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    all.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    all.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.push(new THREE.Mesh(all, lit ? PAINT_LIT : PAINT_FLAT));
  }
  return out;
}
const PAINT_LIT = new THREE.MeshLambertMaterial({ vertexColors: true }), PAINT_FLAT = new THREE.MeshBasicMaterial({ vertexColors: true });
function fuse(group, except) {
  const list = group.children.filter(o => o.isMesh && o !== except);
  list.forEach(o => o.updateMatrix());
  const made = join(list, o => o.matrix);
  list.forEach(o => { o.removeFromParent(); o.geometry.dispose(); });
  made.forEach(m => group.add(m));
}

function snowman() {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const snow = lam(0xffffff), coal = lam(0x1c1f33);
  add(body, ball(0.56, 28), snow, 0, 0.48);
  add(body, ball(0.41, 28), snow, 0, 1.18);
  const head = new THREE.Group();
  head.position.y = 1.72;
  body.add(head);
  add(head, ball(0.29, 28), snow);
  const nose = add(head, new THREE.ConeGeometry(0.055, 0.36, 10), lam(0xff8a34), 0, -0.01, 0.42);
  nose.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    add(head, ball(0.045, 10), coal, s * 0.11, 0.08, 0.26);
    const brow = add(head, box(0.13, 0.03, 0.03), coal, s * 0.11, 0.165, 0.265);
    brow.rotation.z = s * 0.38;
  }
  for (let i = -2; i <= 2; i++) add(head, ball(0.022, 8), coal, i * 0.05, -0.12 + Math.abs(i) * 0.012, 0.265);
  const hat = new THREE.Group();
  head.add(hat);
  add(hat, new THREE.CylinderGeometry(0.33, 0.33, 0.035, 24), DARK, 0, 0.23);
  add(hat, new THREE.CylinderGeometry(0.2, 0.21, 0.34, 24), DARK, 0, 0.41);
  add(hat, new THREE.CylinderGeometry(0.214, 0.214, 0.07, 24), lam(0xd8343f), 0, 0.29);
  const scarf = add(body, new THREE.TorusGeometry(0.25, 0.075, 10, 24), lam(0xd8343f), 0, 1.5);
  scarf.rotation.x = Math.PI / 2;
  add(body, box(0.14, 0.46, 0.06), lam(0xd8343f), 0.16, 1.26, 0.37).rotation.z = 0.12;
  for (let i = 0; i < 3; i++) add(body, ball(0.035, 8), coal, 0, 1.32 - i * 0.16, 0.39 + (i === 1 ? 0.02 : 0));
  const arm = side => {
    const a = new THREE.Group();
    a.position.set(side * 0.34, 1.3, 0.05);
    add(a, new THREE.CylinderGeometry(0.022, 0.034, 0.72, 7), WOOD, 0, 0.36);
    for (const t of [-0.5, 0.5]) add(a, new THREE.CylinderGeometry(0.012, 0.016, 0.2, 5), WOOD, t * 0.13, 0.75).rotation.z = -t;
    body.add(a);
    return a;
  };
  const left = arm(-1), right = arm(1);
  left.rotation.z = 1.15;
  right.rotation.z = -0.9;
  const held = add(right, ball(0.13, 14), snow, 0, 0.82);
  held.visible = false;
  // Three dots over his head count the hits he can still take.
  const pips = [-1, 0, 1].map(i => add(root, ball(0.07, 12), flat(0xff5a55, { fog: false }), i * 0.2, 2.42));
  [body, head, hat, left].forEach(g => fuse(g));
  fuse(right, held);
  return { root, body, head, hat, left, right, held, pips };
}

function mitten(side) {
  const g = new THREE.Group(), red = lam(0xe23b46, { emissive: 0x4a0a12 }), cuff = lam(0xfff8ec, { emissive: 0x333333 });
  add(g, ball(0.115), red).scale.set(0.95, 1.22, 0.6);
  add(g, ball(0.055, 14), red, -side * 0.115, -0.025).scale.set(0.9, 1.35, 0.8);
  add(g, new THREE.CylinderGeometry(0.085, 0.09, 0.085, 18), cuff, 0, -0.145);
  g.visible = false;
  return g;
}

export class Street {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.ratio = Math.min(devicePixelRatio || 1, 2);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera();
    this.scene.fog = new THREE.Fog(0xc596ac, 30, 105);
    this.scene.add(new THREE.HemisphereLight(0xc3ccff, 0x8793d0, 2.1));
    const sun = new THREE.DirectionalLight(0xffc59a, 1.7);
    sun.position.set(-5, 6, 4);
    this.scene.add(sun);
    this.glow = glowTexture();
    this.build();
    this.effects();
    this.resize();
  }

  build() {
    const s = this.scene, W = Math.PI / 2;
    this.sky = new THREE.Mesh(new THREE.CylinderGeometry(150, 150, 104, 32, 1, true), new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.renderOrder = -1;
    s.add(this.sky);

    // Everything beside and on the course is stamped from these ready-made pieces.
    const kit = this.kit = {};
    const stamp = (name, make) => { const g = new THREE.Group(); make(g); g.updateMatrixWorld(true); const list = []; g.traverse(o => o.isMesh && list.push(o)); kit[name] = join(list, o => o.matrixWorld); list.forEach(o => o.geometry.dispose()); };
    [0x7d93c9, 0xd98a76, 0xe3b773, 0x6f9c9e, 0xb87a96, 0x8f86c4].forEach((c, i) => stamp(`house${i}`, g => g.add(house(0, 0, 5.4, i % 3 === 1 ? 2.8 : 4.1, c, 0))));
    stamp('tree', g => g.add(tree(0, 0, 1)));
    stamp('lit', g => g.add(tree(0, 0, 1, 1)));
    [0xc94f4a, 0x4f86b8, 0xe0a63c].forEach((color, i) => stamp(`car${i}`, g => {
      add(g, box(1.75, 0.6, 3.9), lam(color), 0, 0.62);
      add(g, box(1.5, 0.52, 2.1), lam(0x2b3358), 0, 1.15, 0.1);
      add(g, box(1.62, 0.18, 2.2), SNOW, 0, 1.47, 0.1);
      add(g, box(1.8, 0.12, 1.1), SNOW, 0, 0.97, -1.45);
      for (const a of [-1, 1]) {
        add(g, ball(0.1, 8), flat(0xff5a55), a * 0.6, 0.66, 1.95);
        for (const b of [-1.2, 1.2]) add(g, new THREE.CylinderGeometry(0.33, 0.33, 0.2, 14), DARK, a * 0.82, 0.33, b).rotation.z = W;
      }
    }));
    stamp('wall', g => {
      for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) add(g, box(0.48, 0.28, 0.42), r === 2 ? SNOW : lam(0xe3e9ff), (i - 2 + (r % 2) * 0.12) * 0.5, 0.14 + r * 0.29);
    });
    stamp('lamp', g => {
      add(g, new THREE.CylinderGeometry(0.045, 0.07, 2.9, 10), DARK, 0, 1.45);
      add(g, box(0.27, 0.36, 0.27), WARM, 0, 3.05);
      add(g, new THREE.ConeGeometry(0.27, 0.22, 4), SNOW, 0, 3.33).rotation.y = Math.PI / 4;
    });
    stamp('bank', g => { add(g, ball(0.75, 12), SNOW).scale.set(1, 0.6, 2.6); });
    stamp('ramp', g => {
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(3, 0); shape.lineTo(3, 0.75); shape.closePath();
      const r = add(g, new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelEnabled: false }), lam(0x8fd0f5));
      r.rotation.y = W; r.position.set(-1.2, 0, 1.5);
      for (const a of [-0.6, 0.6]) { const m = add(g, box(0.25, 0.03, 2.6), flat(0xffd27a), a, 0.42, 0); m.rotation.x = 0.245; }
    });
    // Low beams with bunting: duck under them.
    stamp('beam', g => {
      for (const a of [-1, 1]) { add(g, box(0.35, 2.1, 0.35), WOOD, a * 4.6, 1.05); add(g, ball(0.26, 12), SNOW, a * 4.6, 2.2); }
      add(g, box(9.2, 0.34, 0.3), lam(0xd8343f), 0, 1.62);
      add(g, box(9.3, 0.12, 0.4), SNOW, 0, 1.85);
      for (let i = 0; i < 12; i++) add(g, box(0.36, 0.34, 0.32), lam(0xfff3df), -4.2 + i * 0.764, 1.62).scale.set(0.5, 1.01, 1.02);
      for (let i = 0; i < 22; i++) add(g, new THREE.ConeGeometry(0.05, 0.2 + 0.1 * (i % 3), 6), lam(0xd8ecff), -4.3 + i * 0.41, 1.36).rotation.x = Math.PI;
    });
    for (const [name, color] of [['signGold', 0xffc94d], ['signBlue', 0x58b7ff]]) stamp(name, g => {
      add(g, box(0.12, 2.2, 0.12), WOOD, 0, 1.1);
      add(g, box(1.7, 0.9, 0.1), flat(color), 0, 2.4);
      add(g, box(1.8, 0.12, 0.2), SNOW, 0, 2.9);
      if (name === 'signGold') { add(g, box(0.44, 0.4, 0.05), flat(0xd8343f), 0, 2.38, 0.07); add(g, box(0.1, 0.42, 0.06), flat(0xffffff), 0, 2.38, 0.08); add(g, box(0.46, 0.1, 0.06), flat(0xffffff), 0, 2.42, 0.08); }
      else for (const o of [-0.35, 0, 0.35]) for (const d of [-1, 1]) add(g, box(0.09, 0.34, 0.05), flat(0xffffff), o, 2.4 - d * 0.11, 0.08).rotation.z = d * 0.75;
    });
    stamp('boost', g => { for (let i = 0; i < 3; i++) for (const d of [-1, 1]) { const m = add(g, box(0.95, 0.04, 0.24), flat(0x58b7ff), d * 0.36, 0.06, 0.8 - i * 0.8); m.rotation.y = -d * 0.6; } });
    stamp('finish', g => {
      for (const a of [-1, 1]) { add(g, box(0.5, 4.2, 0.5), lam(0xd8343f), a * 5, 2.1); add(g, ball(0.45, 14), SNOW, a * 5, 4.5); }
      for (let r = 0; r < 2; r++) for (let i = 0; i < 20; i++) add(g, box(0.5, 0.5, 0.2), flat((i + r) % 2 ? 0xffffff : 0x1c1f33), -4.75 + i * 0.5, 3.4 + r * 0.5);
    });
    stamp('sled', g => {
      for (let i = -1; i <= 1; i++) add(g, box(0.24, 0.05, 1.7), lam(0xc4814e), i * 0.27, 0.2);
      for (const a of [-1, 1]) {
        add(g, box(0.06, 0.06, 1.9), lam(0xd8343f), a * 0.36, 0.08);
        for (let k = 0; k < 6; k++) { const t = k / 5 * 2.3; add(g, box(0.06, 0.06, 0.16), lam(0xd8343f), a * 0.36, 0.3 - Math.cos(t) * 0.22, -0.95 - Math.sin(t) * 0.22).rotation.x = -t; }
      }
    });
    kit.present = [0xd8343f, 0x2f8f6b, 0x4f7fd0].map((c, i) => { stamp(`p${i}`, g => {
      add(g, box(0.42, 0.36, 0.42), lam(c)); add(g, box(0.44, 0.38, 0.1), flat(0xfff3df)); add(g, box(0.1, 0.38, 0.44), flat(0xfff3df));
      for (const a of [-1, 1]) add(g, new THREE.TorusGeometry(0.09, 0.03, 6, 12), flat(0xfff3df), a * 0.08, 0.25).rotation.z = a * 0.5;
    }); return `p${i}`; });

    // The player: a rig that rides the course carrying the glass, the camera, the mittens and the sled.
    this.rig = new THREE.Group();
    this.rig.rotation.order = 'YXZ';
    this.pane = new THREE.Group();
    this.pane.position.z = -2.6;
    this.near = new THREE.Group(); // drawn close to the eye, so nothing covers the mittens
    this.sled = this.make('sled');
    this.sled.scale.setScalar(1.25);
    this.sled.position.set(0, 0.12, -2.75);
    this.rig.add(this.pane, this.sled);
    this.pane.add(this.camera, this.near);
    s.add(this.rig);
    this.hands = [mitten(-1), mitten(1)];
    this.hands.forEach(h => this.near.add(h));
  }

  make(name) { // a copy of a ready-made piece, sharing its geometry
    const g = new THREE.Group();
    for (const m of this.kit[name]) g.add(new THREE.Mesh(m.geometry, m.material));
    return g;
  }
  halo(size, color = 0xffd27a, opacity = 0.6) {
    const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    h.scale.setScalar(size);
    return h;
  }

  newSnowman() {
    const man = snowman();
    man.root.scale.setScalar(1.12);
    this.scene.add(man.root);
    man.shadow = add(this.scene, new THREE.CircleGeometry(0.72, 24), new THREE.MeshBasicMaterial({ color: 0x6a78b8, transparent: true, opacity: 0.4, depthWrite: false }));
    man.shadow.rotation.x = -Math.PI / 2;
    return man;
  }

  newChunk(i) { // a piece of a broken snowman; the last two are his hat and nose
    const r = i === 11 ? 0.2 : i === 12 ? 0.06 : 0.13 + (i * 7 % 5) * 0.045;
    const m = i === 11 ? add(this.scene, new THREE.CylinderGeometry(0.22, 0.24, 0.38, 20), DARK)
      : i === 12 ? add(this.scene, new THREE.ConeGeometry(0.06, 0.38, 10), lam(0xff8a34))
        : add(this.scene, new THREE.IcosahedronGeometry(r, 1), SNOW);
    m.userData.r = r;
    m.visible = false;
    return m;
  }

  effects() {
    const n = 700;
    this.flakes = Array.from({ length: n }, () => ({
      x: Math.random() * 20, y: Math.random() * 7, z: Math.random() * 20, v: 0.35 + Math.random() * 0.5, p: Math.random() * 7,
    }));
    this.flakeGeo = new THREE.BufferGeometry();
    this.flakeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const pts = new THREE.Points(this.flakeGeo, new THREE.PointsMaterial({ map: this.glow, size: 0.075, transparent: true, depthWrite: false, color: 0xffffff }));
    pts.frustumCulled = false;
    this.scene.add(pts);
    this.puffs = Array.from({ length: 110 }, () => {
      const m = add(this.scene, ball(1, 8), SNOW);
      m.visible = false;
      return { m, life: 0, v: new THREE.Vector3() };
    });
    this.splats = Array.from({ length: 26 }, () => {
      const m = add(this.near, ball(1, 16), new THREE.MeshBasicMaterial({ color: 0xf6f8ff, transparent: true, fog: false }));
      m.visible = false;
      return { m, life: 0, v: 0 };
    });
    this.nextPuff = 0;
  }

  newBall() {
    return add(this.scene, ball(0.14, 18), lam(0xffffff, { emissive: 0x555c78 }));
  }
  remove(m) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }

  puff(p, count, speed, size = 0.05) {
    for (let i = 0; i < count; i++) {
      const f = this.puffs[this.nextPuff++ % this.puffs.length];
      f.m.position.copy(p);
      f.v.set(Math.random() - 0.5, Math.random() - 0.25, Math.random() - 0.5).multiplyScalar(speed * 2);
      f.size = size * (0.6 + Math.random() * 0.8);
      f.life = f.full = 0.35 + Math.random() * 0.35;
      f.m.visible = true;
    }
  }

  splat(x, y) { // snow that sticks to the glass and slides down
    this.splats.forEach((s, i) => {
      const a = Math.random() * 7, r = i ? Math.sqrt(Math.random()) * 0.52 : 0, size = i ? 0.04 + Math.random() * 0.12 : 0.3;
      s.m.position.set(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.03 + Math.random() * 0.02);
      s.m.scale.set(size, size * (0.85 + Math.random() * 0.4), 0.012);
      s.life = 1.1 + Math.random() * 0.5;
      s.v = 0.1 + Math.random() * 0.35;
      s.m.visible = true;
    });
  }

  resize() {
    const w = innerWidth, h = innerHeight, aspect = w / h;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.winH = Math.min(2.6, Math.max(1.5, 1.3 / aspect));
    this.winW = this.winH * aspect;
    this.winY = this.winH > 2 ? 1.45 : 1.32;
  }

  // Aim the picture so the screen behaves like a pane of glass seen from the eye.
  look(e) {
    const n = 0.08, k = n / e.z, c = this.camera;
    c.position.set(e.x, e.y, e.z);
    c.projectionMatrix.makePerspective((-this.winW / 2 - e.x) * k, (this.winW / 2 - e.x) * k,
      (this.winY + this.winH / 2 - e.y) * k, (this.winY - this.winH / 2 - e.y) * k, n, 175);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.near.scale.setScalar(0.12);
    this.near.position.set(e.x, e.y, e.z).multiplyScalar(0.88);
    this.sky.position.set(this.rig.position.x, this.rig.position.y + 38, this.rig.position.z);
  }

  update(dt, time) {
    const p = this.flakeGeo.attributes.position;
    this.flakes.forEach((f, i) => {
      f.y -= f.v * dt;
      if (f.y < 0) f.y += 7;
      // The snow falls in a box that follows the player.
      const wrap = (v, c) => c - 10 + (((v - c) % 20) + 20) % 20;
      p.setXYZ(i, wrap(f.x, this.rig.position.x) + Math.sin(time * 0.7 + f.p) * 0.2, f.y + this.rig.position.y - 0.5, wrap(f.z, this.rig.position.z));
    });
    p.needsUpdate = true;
    for (const f of this.puffs) if (f.life > 0) {
      f.life -= dt;
      f.v.y -= 5 * dt;
      f.m.position.addScaledVector(f.v, dt);
      f.m.scale.setScalar(Math.max(0.001, f.size * f.life / f.full));
      f.m.visible = f.life > 0;
    }
    for (const s of this.splats) if (s.life > 0) {
      s.life -= dt;
      s.m.position.y -= s.v * dt;
      s.m.material.opacity = Math.min(1, s.life / 0.5);
      s.m.visible = s.life > 0;
    }
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
export { THREE };
