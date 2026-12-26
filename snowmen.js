// Each snowman's life: hide, get spotted, step out and throw, take three hits, crumble, come back.
import { THREE } from './scene.js?v=4';

const HITS = 3, BACK_AFTER = 15, GATHER = 1.3;
export const PILLAR = { z: -3, x: 1.35, half: 0.42 };

// Where they live. Positions depend on the window's width, so they are worked out when needed.
const edge = (street, z) => street.winW / 2 * (2.6 - z) / 2.6; // the window's edge at that depth, seen from the middle
export const PLACES = [
  { open: true, z: -7, home: () => 0 },
  ...[-1, 1].map(s => ({ z: -10, cover: s, home: () => s * 2.77, out: () => s * 1.4 })),
  ...[-1, 1].map(s => ({ z: -3.6, home: st => s * (edge(st, -3.6) + 0.75), out: st => s * (edge(st, -3.6) - 1.1) })),
];

export class Snowman {
  constructor(street, place) {
    this.street = street; this.place = place; this.z = place.z;
    this.look = street.newSnowman();
    if (place.z > -5) this.look.root.scale.setScalar(0.94); // so the dots over his hat stay in view
    this.chunks = Array.from({ length: 13 }, (_, i) => ({ m: street.newChunk(i), v: new THREE.Vector3(), at: new THREE.Vector3() }));
    this.reset();
  }

  reset() {
    this.x = this.to = this.place.home(this.street);
    this.hits = 0; this.spotted = 0; this.wind = 0; this.follow = 0; this.shake = 0; this.wait = 0.8;
    this.state = this.place.open ? 'awake' : 'hiding';
    this.chunks.forEach(c => { c.m.visible = false; });
    this.wear();
  }

  get awake() { return this.state === 'awake'; }

  wear() { // show the damage: the hat goes first, then an arm
    const l = this.look;
    l.root.visible = this.state !== 'down';
    l.hat.visible = this.hits < 1;
    l.left.visible = this.hits < 2;
    l.held.visible = this.wind > 0;
    l.pips.forEach((p, i) => { p.visible = this.awake && i < HITS - this.hits; });
  }

  // Can the player see past the pillar, or past the edge of the window?
  inSight(eye) {
    const at = z => eye.x + (this.x - eye.x) * (eye.z - z) / (eye.z - this.z);
    if (Math.abs(at(0)) > this.street.winW / 2 - 0.02) return false;
    return !this.place.cover || Math.abs(at(PILLAR.z) - this.place.cover * PILLAR.x) > PILLAR.half;
  }

  chest(out) { return out.set(this.x, 1.45, this.z + 0.4); }

  hit() { // returns true when this one destroys him
    this.hits++; this.shake = 0.7;
    if (this.hits < HITS) { this.wear(); return false; }
    this.state = 'down'; this.timer = BACK_AFTER; this.wind = 0;
    this.wear();
    this.chunks.forEach((c, i) => {
      c.m.visible = true;
      c.m.position.set(this.x + (Math.random() - 0.5) * 0.7, 0.3 + i / 12 * 1.9, this.z + (Math.random() - 0.5) * 0.5);
      c.v.set((Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.3) * 3);
      c.gathering = false;
    });
    return true;
  }

  update(dt, now, game) {
    const l = this.look;
    if (this.state === 'down') { if (game.playing) this.lieInPieces(dt); }
    else {
      if (this.state === 'hiding' && game.playing) {
        this.spotted = this.inSight(game.eye) ? this.spotted + dt : 0;
        if (this.spotted > 0.12) {
          this.state = 'awake'; this.to = this.place.out(this.street); this.wait = 0.1; this.fresh = true;
          this.wear(); game.spotted(this);
        }
      }
      if (this.awake && game.playing) this.fight(dt, game);
    }
    this.x += (this.to - this.x) * (1 - Math.exp(-dt * 4));
    const hop = Math.abs(this.to - this.x), hiding = this.state === 'hiding';
    l.root.position.set(this.x, hop > 0.05 ? Math.abs(Math.sin(now / 90)) * 0.16 : 0, this.z);
    l.shadow.position.set(this.x, 0.03, this.z);
    l.shadow.visible = l.root.visible;
    this.shake = Math.max(0, this.shake - dt);
    this.follow = Math.max(0, this.follow - dt);
    l.body.rotation.z = Math.sin(now / 40) * this.shake * 0.35 + Math.sin(now / 900 + this.z) * 0.025;
    l.head.rotation.y = Math.atan2(game.eye.x - this.x, game.eye.z - this.z);
    l.left.rotation.z = hiding ? 2.8 : 1.15 + Math.sin(now / 500) * 0.1;
    // Arm: rests out to the side, leans back to wind up, then whips forward.
    l.right.rotation.z = hiding ? -2.8 : this.wind > 0 ? -0.35 : -0.9;
    const goal = this.wind > 0 ? -1 : this.follow > 0 ? 1.5 : 0;
    l.right.rotation.x += (goal - l.right.rotation.x) * (1 - Math.exp(-dt * (this.follow > 0 ? 30 : 11)));
  }

  fight(dt, game) {
    if (this.wind > 0) {
      this.wind -= dt;
      if (this.wind <= 0) {
        game.throwBall(this);
        this.look.held.visible = false;
        this.follow = 0.3; this.fresh = false;
        this.wait = (this.place.open ? 1.1 : 1.7) - 0.5 * game.pace + Math.random() * 0.6;
        if (this.place.open && Math.random() < 0.55) this.to = (Math.random() - 0.5) * 1.1;
      }
      return;
    }
    this.wait -= dt;
    if (this.wait <= 0 && game.mayThrow(this)) { this.wind = 0.55; this.look.held.visible = true; }
  }

  lieInPieces(dt) {
    this.timer -= dt;
    const home = this.place.home(this.street);
    for (const [i, c] of this.chunks.entries()) {
      const p = c.m.position, r = c.m.userData.r;
      if (this.timer > GATHER) {
        c.v.y -= 9 * dt;
        p.addScaledVector(c.v, dt);
        if (p.y < r) { p.y = r; c.v.y *= -0.25; c.v.x *= 0.8; c.v.z *= 0.8; }
        c.m.rotation.x += c.v.z * dt * 3; c.m.rotation.z -= c.v.x * dt * 3;
      } else { // roll back to the hiding place and pile up again
        if (!c.gathering) { c.gathering = true; c.at.copy(p); }
        const t = Math.min(1, 1 - this.timer / GATHER), e = t * t * (3 - 2 * t);
        p.set(c.at.x + (home - c.at.x) * e, r + (0.3 + i / 12 * 1.7 - r) * t ** 4, c.at.z + (this.z - c.at.z) * e);
      }
    }
    if (this.timer <= 0) this.reset();
  }
}
