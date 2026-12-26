// The street, the snowman and everything drawn in 3D.
// Units are metres. The screen is a window in the plane z = 0; the street is at negative z
// and the player stands at positive z.
import * as THREE from './vendor/three.module.js';

export const HAND_Z = 0.2;

const lam = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
const flat = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });
const SNOW = lam(0xf3f6ff), WARM = flat(0xffcf73), WOOD = lam(0x6b4433), DARK = lam(0x232842), ICE = lam(0xd8ecff, { emissive: 0x3a4a70 });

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

function house(x, z, w, h, color) { // front faces +z before it is turned to the street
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
  g.rotation.y = x < 0 ? Math.PI / 2 - 0.12 : -Math.PI / 2 + 0.12;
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
    this.scene.fog = new THREE.Fog(0xa98bb0, 16, 60);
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
    const s = this.scene;
    add(s, new THREE.PlaneGeometry(190, 62), new THREE.MeshBasicMaterial({ map: skyTexture(), fog: false }), 0, 24, -70);
    const ground = add(s, new THREE.PlaneGeometry(120, 90), lam(0xdfe5fb), 0, 0, -40);
    ground.rotation.x = -Math.PI / 2;
    const road = add(s, new THREE.PlaneGeometry(4.6, 80), lam(0xb9c3e8), 0, 0.012, -39.5);
    road.rotation.x = -Math.PI / 2;
    for (const x of [-0.95, 0.95]) {
      const rut = add(s, new THREE.PlaneGeometry(0.3, 80), lam(0xa1add9), x, 0.02, -39.5);
      rut.rotation.x = -Math.PI / 2;
    }
    for (const x of [-2.75, 2.75]) for (let i = 0; i < 16; i++) {
      add(s, ball(0.6, 12), SNOW, x + Math.sin(i * 7) * 0.12, 0, -2.6 - i * 1.5).scale.set(1, 0.42 + 0.1 * Math.sin(i * 3), 1.7);
    }
    const hues = [0x7d93c9, 0xd98a76, 0xe3b773, 0x6f9c9e, 0xb87a96, 0x8f86c4, 0xd9a07a, 0x7596b8];
    [[-7.6, -7.5], [7.7, -9], [-7.8, -15], [7.8, -16.5], [-8, -23], [8, -24.5], [-8.2, -31], [8.2, -33]]
      .forEach(([x, z], i) => s.add(house(x, z, 5.4, i % 3 === 1 ? 2.7 : 4.1, hues[i])));
    [[-4.4, -11.2, 1.05, 1], [4.6, -12.7, 0.9], [-4.6, -19, 1], [4.7, -20.6, 1.15, 1], [-4.8, -27, 1.1], [4.9, -28.6, 1], [-3.9, -4.4, 0.6], [4.3, -5.2, 0.72, 1]]
      .forEach(a => s.add(tree(...a)));
    // The end of the street: hills and a little church.
    for (const [x, r] of [[-22, 17], [2, 14], [24, 18]]) add(s, ball(r, 28), lam(0x9da9da), x, -r * 0.55, -58);
    add(s, box(3, 3.6, 3), lam(0xcbb3c9), 0.6, 4.8, -46);
    add(s, box(1.5, 3.2, 1.5), lam(0xcbb3c9), 0.6, 7.6, -45.4);
    add(s, new THREE.ConeGeometry(1.3, 3.4, 4), SNOW, 0.6, 10.9, -45.4).rotation.y = Math.PI / 4;
    add(s, box(0.6, 1, 0.1), WARM, 0.6, 7.9, -44.6);
    // Street lamps.
    for (const [x, z] of [[-2.9, -5.2], [2.95, -12.2], [-2.95, -16], [2.95, -22]]) {
      add(s, new THREE.CylinderGeometry(0.045, 0.07, 2.9, 10), DARK, x, 1.45, z);
      add(s, box(0.27, 0.36, 0.27), WARM, x, 3.05, z);
      add(s, new THREE.ConeGeometry(0.27, 0.22, 4), SNOW, x, 3.33, z).rotation.y = Math.PI / 4;
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: 0xffbf66, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      halo.position.set(x, 3.05, z + 0.2);
      halo.scale.setScalar(2.6);
      s.add(halo);
      const pool = add(s, new THREE.PlaneGeometry(4.4, 4.4), new THREE.MeshBasicMaterial({ map: this.glow, color: 0xffb45c, transparent: true, opacity: 0.45, depthWrite: false }), x * 0.85, 0.035, z);
      pool.rotation.x = -Math.PI / 2;
    }
    // Picket fences close to the window make the change of view easy to feel.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const px = side * (1.9 + i * 0.3);
        add(s, box(0.13, 0.72, 0.05), lam(0xfff3df), px, 0.36, -1.7);
        add(s, ball(0.09, 8), SNOW, px, 0.74, -1.7).scale.y = 0.6;
      }
      add(s, box(2.8, 0.09, 0.04), lam(0xf0dfca), side * 3.1, 0.45, -1.74);
    }
    // The snowman's low wall.
    for (let r = 0; r < 2; r++) for (let i = 0; i < 6 - r; i++) {
      add(s, box(0.46, 0.27, 0.36), r ? SNOW : lam(0xe3e9ff), -1.18 + i * 0.48 + r * 0.24, 0.14 + r * 0.28, -5.95);
    }
    // Gate pillars: tall enough to hide a snowman further up the street.
    for (const x of [-1.35, 1.35]) {
      add(s, box(0.84, 1.86, 0.6), lam(0x8c5a52), x, 0.93, -3);
      for (let r = 0; r < 6; r++) add(s, box(0.86, 0.025, 0.62), lam(0xc9a596), x, 0.28 + r * 0.29, -3);
      add(s, box(0.98, 0.14, 0.74), SNOW, x, 1.92, -3);
      add(s, ball(0.2, 16), SNOW, x, 2.06, -3);
      add(s, new THREE.TorusGeometry(0.19, 0.06, 8, 18), lam(0x2f6b4a), x, 1.35, -2.68);
      add(s, ball(0.05, 8), lam(0xd8343f), x, 1.17, -2.62);
    }
    this.bake();
    this.hands = [mitten(-1), mitten(1)];
    this.hands.forEach(h => s.add(h));
    this.frame = new THREE.Group();
    s.add(this.frame);
  }

  // Joins everything that never moves into two meshes, which leaves the phone more time for tracking.
  bake() {
    this.scene.updateMatrixWorld(true);
    const lit = [], plain = [];
    this.scene.traverse(o => {
      if (!o.isMesh || o.material.transparent || o.material.map) return;
      (o.material.isMeshLambertMaterial ? lit : plain).push(o);
    });
    for (const [list, material] of [[lit, new THREE.MeshLambertMaterial({ vertexColors: true })], [plain, new THREE.MeshBasicMaterial({ vertexColors: true })]]) {
      const parts = list.map(o => {
        const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
        return { g, c: o.material.color, n: g.attributes.position.count };
      });
      const total = parts.reduce((a, p) => a + p.n, 0);
      const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
      let at = 0;
      for (const { g, c, n } of parts) {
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
      list.forEach(o => { o.removeFromParent(); o.geometry.dispose(); });
      this.scene.add(new THREE.Mesh(all, material));
    }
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
      x: (Math.random() - 0.5) * 16, y: Math.random() * 7, z: 1.2 - Math.random() ** 1.5 * 22, v: 0.35 + Math.random() * 0.5, p: Math.random() * 7,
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
      const m = add(this.scene, ball(1, 16), new THREE.MeshBasicMaterial({ color: 0xf6f8ff, transparent: true, fog: false }));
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
    // The window's own frame has depth, so its inner sides show and hide as the player moves.
    this.frame.children.forEach(c => c.geometry.dispose());
    this.frame.clear();
    const d = 0.16, t = 0.5, W = this.winW, H = this.winH, y = this.winY, wood = lam(0x9b5a42), light = lam(0xb87052);
    for (const s of [-1, 1]) add(this.frame, box(t, H + 1, d), wood, s * (W / 2 + t / 2 - 0.012), y, -d / 2);
    add(this.frame, box(W + 1, t, d), wood, 0, y + H / 2 + t / 2 - 0.012, -d / 2);
    add(this.frame, box(W + 1, t, d), light, 0, y - H / 2 - t / 2 + 0.012, -d / 2);
    // Icicles just behind the glass slide against the street as you move.
    for (let i = 0; i < 26; i++) {
      const len = 0.05 + 0.11 * Math.abs(Math.sin(i * 2.7)), ice = add(this.frame, new THREE.ConeGeometry(0.016, len, 6), ICE, (i / 25 - 0.5) * W * 1.1, y + H / 2 - 0.012 - len / 2, -0.3);
      ice.rotation.x = Math.PI;
    }
    add(this.frame, box(W * 1.2, 0.05, 0.12), SNOW, 0, y + H / 2, -0.3);
    for (let i = 0; i < 7; i++) {
      add(this.frame, ball(1, 14), SNOW, (i / 6 - 0.5) * W, y - H / 2 + 0.012, -0.1).scale.set(W / 9, 0.035 + 0.02 * Math.sin(i * 5), 0.07);
    }
  }

  // Aim the picture so the screen behaves like a pane of glass seen from the eye.
  look(e) {
    const n = 0.08, k = n / e.z, c = this.camera;
    c.position.set(e.x, e.y, e.z);
    c.projectionMatrix.makePerspective((-this.winW / 2 - e.x) * k, (this.winW / 2 - e.x) * k,
      (this.winY + this.winH / 2 - e.y) * k, (this.winY - this.winH / 2 - e.y) * k, n, 130);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }

  update(dt, time) {
    const p = this.flakeGeo.attributes.position;
    this.flakes.forEach((f, i) => {
      f.y -= f.v * dt;
      if (f.y < 0) f.y += 7;
      p.setXYZ(i, f.x + Math.sin(time * 0.7 + f.p) * 0.2, f.y, f.z);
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
