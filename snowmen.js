// Each snowman's life: hide, get spotted, chase and throw, take three hits, crumble, come back.
import { THREE } from './scene.js?v=5';

const HITS = 3, BACK_AFTER = 15, GATHER = 1.3;
export const HOMES = [
  { x: 0, z: -17, open: true }, { x: -7.9, z: -8 }, { x: 7.9, z: -8 }, { x: 11.5, z: -14 }, { x: -22, z: -18.3 }, { x: 24, z: -26.2 },
  { x: -7.9, z: -37 }, { x: 7.9, z: -45 }, { x: 1.5, z: -48 }, { x: -50.8, z: -20 }, { x: 47, z: -30.5 },
];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class Snowman {
  constructor(street, home) {
    this.street = street; this.home = home;
    this.look = street.newSnowman();
    this.chunks = Array.from({ length: 13 }, (_, i) => ({ m: street.newChunk(i), v: new THREE.Vector3(), at: new THREE.Vector3() }));
    this.eyes = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.x = this.home.x; this.z = this.home.z;
    this.yaw = 0; // the way he faces: 0 looks south, along +z
    this.hits = 0; this.spotted = 0; this.wind = 0; this.busy = 0; this.follow = 0; this.shake = 0; this.wait = 0.8; this.hop = 0; this.side = Math.random() < 0.5 ? -1 : 1;
    this.state = 'hiding';
    this.chunks.forEach(c => { c.m.visible = false; });
    this.wear();
  }

  get awake() { return this.state === 'awake'; }
  get up() { return this.state !== 'down'; }

  wear() { // show the damage: the hat goes first, then an arm
    const l = this.look;
    l.hat.visible = this.hits < 1;
    l.left.visible = this.hits < 2;
    l.held.visible = this.wind > 0;
    l.pips.forEach((p, i) => { p.visible = this.awake && i < HITS - this.hits; });
  }

  chest(out) { return out.set(this.x, 1.45, this.z); }
  sees(me) { return this.street.clear(this.eyes.set(this.x, 1.8, this.z), me.head); }

  wake(game, called) {
    this.state = 'awake'; this.wait = 0.3; this.fresh = true;
    this.wear();
    if (called) game.spotted(this);
  }

  // me is where the snowball came from. Returns 'hit', 'smashed' or 'back' for a hit from behind.
  hit(me) {
    const from = Math.atan2(me.x - this.x, me.z - this.z), behind = this.awake && Math.abs(wrap(from - this.yaw)) > 1.6;
    this.hits = behind ? HITS : this.hits + 1;
    this.shake = 0.7;
    if (this.hits < HITS) { if (!this.awake) this.state = 'awake'; this.wear(); return 'hit'; }
    this.state = 'down'; this.timer = BACK_AFTER; this.wind = 0;
    this.chunks.forEach((c, i) => {
      c.m.visible = true;
      c.m.position.set(this.x + (Math.random() - 0.5) * 0.7, 0.3 + i / 12 * 1.9, this.z + (Math.random() - 0.5) * 0.5);
      c.v.set((Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4);
      c.gathering = false;
    });
    return behind ? 'back' : 'smashed';
  }

  update(dt, now, game) {
    const l = this.look, me = game.me, dx = me.x - this.x, dz = me.z - this.z, far = Math.hypot(dx, dz);
    this.far = far;
    if (!this.up) { if (game.playing) this.lieInPieces(dt); }
    else if (game.playing) {
      if (!this.awake) {
        const seen = far < 24 && Math.abs(game.bearing(this)) < 0.55 && this.sees(me);
        this.spotted = seen ? this.spotted + dt : 0;
        if (this.spotted > 0.15 || far < 3) this.wake(game, true);
      } else this.fight(dt, game, dx, dz, far);
    }
    const hiding = this.state === 'hiding', shown = this.up && far < 45;
    l.root.visible = l.shadow.visible = shown;
    if (!shown) return;
    this.hop = Math.max(0, this.hop - dt * 4);
    l.root.position.set(this.x, this.hop ? Math.abs(Math.sin(now / 105)) * 0.17 : 0, this.z);
    l.root.rotation.y = this.yaw;
    l.shadow.position.set(this.x, 0.04, this.z);
    this.shake = Math.max(0, this.shake - dt);
    this.follow = Math.max(0, this.follow - dt);
    l.body.rotation.z = Math.sin(now / 40) * this.shake * 0.35 + Math.sin(now / 900 + this.z) * 0.025;
    // His head turns ahead of his body, which warns you he has noticed you.
    l.head.rotation.y = hiding ? 0 : Math.max(-0.9, Math.min(0.9, wrap(Math.atan2(dx, dz) - this.yaw)));
    l.left.rotation.z = hiding ? 2.8 : 1.15 + Math.sin(now / 500) * 0.1;
    // Arm: rests out to the side, leans back to wind up, then whips forward.
    l.right.rotation.z = hiding ? -2.8 : this.wind > 0 ? -0.35 : -0.9;
    const goal = this.wind > 0 ? -1 : this.follow > 0 ? 1.5 : 0;
    l.right.rotation.x += (goal - l.right.rotation.x) * (1 - Math.exp(-dt * (this.follow > 0 ? 30 : 11)));
  }

  fight(dt, game, dx, dz, far) {
    // He turns slowly, and not at all while he throws and packs the next snowball.
    // Run around him then and you can catch him from behind.
    const off = wrap(Math.atan2(dx, dz) - this.yaw), turn = (this.wind > 0 || this.busy > 0 ? 0 : 0.55) * dt;
    this.busy = Math.max(0, this.busy - dt);
    this.yaw = wrap(this.yaw + Math.max(-turn, Math.min(turn, off)));
    if (this.wind > 0) {
      this.wind -= dt;
      if (this.wind <= 0) {
        game.throwBall(this);
        this.look.held.visible = false;
        this.follow = 0.3; this.fresh = false; this.busy = 0.9;
        this.wait = 1.5 - 0.5 * game.pace + Math.random() * 0.8;
        if (Math.random() < 0.4) this.side *= -1;
      }
      return;
    }
    // Hop closer, or sideways once he is near enough to throw.
    const speed = far > 9 ? 1.7 : far < 4 ? -1.1 : 0, across = far <= 11 && Math.abs(off) < 0.8 ? 0.7 * this.side : 0;
    const ux = dx / (far || 1), uz = dz / (far || 1);
    if (speed || across) {
      const went = this.street.slide(this, (ux * speed + uz * across) * dt, (uz * speed - ux * across) * dt, 0.6);
      if (went > 0.2 * dt) this.hop = 1; else this.side *= -1;
    }
    this.wait -= dt;
    if (this.wait <= 0 && far < 17 && Math.abs(off) < 0.35 && game.mayThrow(this) && this.sees(game.me)) { this.wind = 0.6; this.look.held.visible = true; }
  }

  lieInPieces(dt) {
    this.timer -= dt;
    for (const [i, c] of this.chunks.entries()) {
      const p = c.m.position, r = c.m.userData.r;
      if (this.timer > GATHER) {
        c.v.y -= 9 * dt;
        p.addScaledVector(c.v, dt);
        if (p.y < r) { p.y = r; c.v.y *= -0.25; c.v.x *= 0.8; c.v.z *= 0.8; }
        c.m.rotation.x += c.v.z * dt * 3; c.m.rotation.z -= c.v.x * dt * 3;
      } else { // the pieces roll back into a pile and he stands up where he fell
        if (!c.gathering) { c.gathering = true; c.at.copy(p); }
        const t = Math.min(1, 1 - this.timer / GATHER), e = t * t * (3 - 2 * t);
        p.set(c.at.x + (this.x - c.at.x) * e, r + (0.3 + i / 12 * 1.7 - r) * t ** 4, c.at.z + (this.z - c.at.z) * e);
      }
    }
    if (this.timer <= 0) {
      const { x, z } = this;
      this.reset();
      this.x = x; this.z = z;
    }
  }
}
