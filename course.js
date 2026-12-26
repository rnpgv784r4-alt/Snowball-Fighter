// The sled run: a winding downhill road, what stands on it, and which way it goes at the forks.
// Places on it are given as s (metres along) and u (metres to the right of the middle).
import { THREE } from './scene.js?v=6';

export const LENGTH = 1150;
const WIDE = 3.6, FORK = 5.4, CHUNK = 30, VIEW = 125;
const snow = new THREE.MeshLambertMaterial({ vertexColors: true });

export class Course {
  constructor(street) {
    this.street = street;
    this.group = new THREE.Group();
    street.scene.add(this.group);
    this.build();
  }

  build() {
    this.group.clear();
    this.strips?.forEach(m => m.geometry.dispose());
    this.strips = [];
    const a = Math.random() * 6, b = Math.random() * 6;
    this.pts = [];
    let x = 0, z = 0;
    for (let s = -20; s <= LENGTH + 160; s++) {
      const ease = Math.min(1, Math.max(0, (s - 20) / 80));
      const dir = ease * (0.55 * Math.sin(s / 72 + a) + 0.24 * Math.sin(s / 37 + b));
      const y = -0.075 * s + ease * 1.1 * Math.sin(s / 19 + b);
      this.pts.push({ x, y, z, dir });
      x += Math.sin(dir); z -= Math.cos(dir);
    }
    this.forks = []; this.things = [];
    this.chunks = [];
    for (let s = -20; s < LENGTH + 130; s += CHUNK) { const g = new THREE.Group(); this.group.add(g); this.chunks.push({ s, g }); }
    this.fill();
    this.chunks.forEach(c => this.ground(c));
    this.scenery();
  }

  at(s, out = {}) {
    const f = Math.max(0, Math.min(this.pts.length - 1.001, s + 20)), i = Math.floor(f), t = f - i, p = this.pts[i], q = this.pts[i + 1];
    out.x = p.x + (q.x - p.x) * t; out.y = p.y + (q.y - p.y) * t; out.z = p.z + (q.z - p.z) * t;
    out.dir = p.dir + (q.dir - p.dir) * t; out.slope = q.y - p.y;
    return out;
  }
  world(s, u, y, out) {
    const p = this.at(s, this.tmp ??= {});
    return out.set(p.x + Math.cos(p.dir) * u, p.y + y, p.z + Math.sin(p.dir) * u);
  }
  half(s) { // how far each way the player can go; the road opens out around a fork
    for (const f of this.forks) {
      const t = Math.min((s - f.s + 14) / 14, (f.s + f.len + 14 - s) / 14);
      if (t > 0) return WIDE + (FORK - WIDE) * Math.min(1, t);
    }
    return WIDE;
  }

  put(name, s, u, y = 0, turn = 0, size = 1) {
    const m = typeof name === 'string' ? this.street.make(name) : name, p = this.at(s);
    this.world(s, u, y, m.position);
    m.rotation.y = -p.dir + turn;
    m.scale.setScalar(size);
    this.chunks[Math.max(0, Math.min(this.chunks.length - 1, Math.floor((s + 20) / CHUNK)))].g.add(m);
    return m;
  }
  // w is half its width, len half its length, h how high it stands
  add(kind, name, s, u, o = {}) {
    const t = { kind, s, u, w: 0.5, len: 0.4, h: 9, ...o };
    t.mesh = this.put(name, s, u, o.y || 0, o.turn || 0, o.size || 1);
    this.things.push(t);
    return t;
  }

  present(s, u, y = 0.75) {
    const t = this.add('present', this.street.kit.present[Math.floor(Math.random() * 3)], s, u, { y, w: 0.75 });
    t.y = y;
    t.mesh.add(this.street.halo(1.15));
  }
  trail(s, from, to, n = 5, gap = 3.2, lift) {
    for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0; this.present(s + i * gap, from + (to - from) * t * t * (3 - 2 * t), 0.75 + (lift ? lift * Math.sin(Math.PI * t) : 0)); }
  }
  block(s, u) { // something solid to steer around
    const r = Math.random();
    if (r < 0.45) this.add('solid', Math.random() < 0.4 ? 'lit' : 'tree', s, u, { w: 0.55, size: 0.85 });
    else if (r < 0.72) this.add('solid', 'wall', s, u, { w: 1.2, h: 0.85 });
    else this.add('solid', `car${Math.floor(Math.random() * 3)}`, s, u, { w: 0.9, len: 1.9, h: 1.5 });
  }

  fill() {
    const pick = (...a) => a[Math.floor(Math.random() * a.length)], side = () => pick(-1, 1);
    // The opening: a gentle trail that teaches steering.
    this.trail(24, 0, -2.4, 5); this.trail(42, -2.4, 2.4, 7);
    this.block(48, 1.8); this.block(62, -1.8);
    this.beam(88);
    let s = 112, last = '', plan = [];
    while (s < LENGTH - 60) {
      if (!plan.length) plan = ['gate', 'slalom', 'beam', 'fork', 'ramp', 'gate', 'slalom', 'ramp', 'beam'].sort(() => Math.random() - 0.5);
      let i = plan.findIndex(p => p !== last);
      if (i < 0) i = 0;
      const [kind] = plan.splice(i, 1);
      last = kind;
      if (kind === 'gate') { // one gap, marked with presents
        const gap = pick(-2.4, 0, 2.4);
        for (const u of [-2.6, 0, 2.6]) if (Math.abs(u - gap) > 1.5) this.block(s + Math.random(), u);
        this.trail(s - 6, gap, gap, 4);
        s += 24;
      } else if (kind === 'slalom') {
        const d = side();
        for (let i = 0; i < 3; i++) { this.block(s + i * 15, d * (i % 2 ? -1 : 1) * 1.7); this.trail(s - 3 + i * 15, d * (i % 2 ? 1 : -1) * 1.9, d * (i % 2 ? 1 : -1) * 1.9, 3, 2.6); }
        s += 52;
      } else if (kind === 'beam') { this.beam(s); this.trail(s + 5, pick(-2, 0, 2), pick(-2, 0, 2), 4); s += 30; }
      else if (kind === 'ramp') {
        const u = pick(-1.9, 0, 1.9);
        this.add('ramp', 'ramp', s, u, { w: 1.25, len: 1.5 });
        this.trail(s + 4, u, u, 4, 2.7, 0.9);
        if (Math.random() < 0.6) this.add('solid', 'wall', s + 7, u, { w: 1.2, h: 0.85 });
        s += 32;
      } else { this.fork(s + 14); s += 92; }
    }
    this.put('finish', LENGTH, 0);
  }

  beam(s) { this.add('beam', 'beam', s, 0, { w: 9, len: 0.2, h: 1.5 }); }

  // The road splits around a row of trees. Gold is full of presents, and guarded; blue is fast.
  fork(s) {
    const gold = Math.random() < 0.5 ? -1 : 1, len = 58;
    this.forks.push({ s, len, gold });
    this.put('signGold', s - 2, gold * 3.3, 0.9); this.put('signBlue', s - 2, -gold * 3.3, 0.9);
    for (let i = 0; i <= 8; i++) this.add('solid', i % 2 ? 'bank' : i % 4 ? 'tree' : 'lit', s + 1 + i * len / 8, 0, { w: i % 2 ? 0.8 : 0.7, len: i % 2 ? 1.8 : 0.5, size: i % 2 ? 1 : 1.15 });
    for (let i = 0; i < 3; i++) this.trail(s + 6 + i * 17, gold * (i % 2 ? 4.4 : 2), gold * (i % 2 ? 2 : 4.4), 6, 2.6);
    this.block(s + 23, gold * 2); this.block(s + 41, gold * 4.3);
    for (let i = 0; i < 3; i++) this.add('boost', 'boost', s + 8 + i * 17, -gold * (i % 2 ? 4.3 : 2.1), { w: 1.1, len: 1 });
    this.add('ramp', 'ramp', s + 34, -gold * 2.1, { w: 1.25, len: 1.5 });
  }

  ground(c) {
    const road = [0.73, 0.78, 0.93], edge = [0.93, 0.95, 1], land = [0.86, 0.89, 0.98], rows = 11, pos = [], col = [], idx = [], v = new THREE.Vector3();
    for (let r = 0; r < rows; r++) {
      const s = c.s + r * CHUNK / (rows - 1), w = this.half(s) + 0.7;
      // columns: out in the gardens, the banks, then the road
      for (const [u, y, k] of [[-52, 2.2, land], [-14, 0.5, land], [-w - 1.6, 0.42, edge], [-w, 0, edge], [-w + 0.02, 0, road], [w - 0.02, 0, road], [w, 0, edge], [w + 1.6, 0.42, edge], [14, 0.5, land], [52, 2.2, land]]) {
        this.world(s, u, y, v); pos.push(v.x, v.y, v.z); col.push(...k.map(q => q * q));
      }
    }
    for (let r = 0; r < rows - 1; r++) for (let i = 0; i < 9; i++) { const p = r * 10 + i; idx.push(p, p + 1, p + 10, p + 1, p + 11, p + 10); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, snow);
    this.strips.push(m);
    c.g.add(m);
  }

  scenery() {
    let n = 0;
    for (const side of [-1, 1]) {
      for (let s = -12 + (side > 0 ? 6 : 0); s < LENGTH + 120; s += 12.5) {
        const w = this.half(s), r = Math.random();
        if (r < 0.62) this.put(`house${n++ % 6}`, s, side * (w + 7.2), 0.42, -side * Math.PI / 2, 1);
        else for (let i = 0; i < 3; i++) this.put(Math.random() < 0.3 ? 'lit' : 'tree', s + i * 3.6 - 3.6, side * (w + 4.4 + Math.random() * 5), 0.4, 0, 0.9 + Math.random() * 0.7);
        this.put('tree', s + 6, side * (w + 14 + Math.random() * 8), 0.6, 0, 1.4 + Math.random());
      }
      for (let s = 4 + (side > 0 ? 11 : 0); s < LENGTH + 100; s += 22) {
        const lamp = this.put('lamp', s, side * (this.half(s) + 1.7), 0.3), h = this.street.halo(2.6, 0xffbf66, 0.7);
        h.position.y = 3.05; lamp.add(h);
      }
    }
  }

  show(s) { for (const c of this.chunks) c.g.visible = c.s + CHUNK > s - 12 && c.s < s + VIEW; }

  // A sideways place near u that is free of anything solid between a and b.
  free(a, b, u) {
    const w = this.half((a + b) / 2) - 0.3, inWay = this.things.filter(t => t.kind === 'solid' && t.s + t.len > a && t.s - t.len < b);
    let best = u, cost = 99;
    for (let x = -w; x <= w; x += 0.4) {
      const c = Math.abs(x - u) + (inWay.some(t => Math.abs(t.u - x) < t.w + 0.75) ? 50 : 0);
      if (c < cost) { cost = c; best = x; }
    }
    return best;
  }
}
