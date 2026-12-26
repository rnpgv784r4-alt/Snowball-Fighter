// The gang: snowmen on sleds who race down ahead of you, throwing back.
// Three hits crumble one; fifteen seconds later he slides back in.
import { THREE } from './scene.js?v=6';

const HITS = 3, BACK_AFTER = 15;

export class Rival {
  constructor(street, course, from) {
    this.street = street; this.course = course; this.from = from; // from: how far down the run he joins
    this.look = street.newSnowman();
    this.sled = street.make('sled');
    this.look.root.add(this.sled);
    this.look.body.position.y = 0.16;
    this.chunks = Array.from({ length: 13 }, (_, i) => ({ m: street.newChunk(i), v: new THREE.Vector3() }));
    this.reset();
  }

  reset() {
    this.state = 'away'; this.timer = 0; this.hits = 0; this.s = 0; this.u = 0; this.gap = 60;
    this.wind = 0; this.follow = 0; this.shake = 0; this.wait = 1; this.tilt = 0;
    this.chunks.forEach(c => { c.m.visible = false; });
    this.wear();
  }
  get up() { return this.state === 'riding'; }

  wear() { // show the damage: the hat goes first, then an arm
    const l = this.look;
    l.root.visible = this.up;
    l.hat.visible = this.hits < 1;
    l.left.visible = this.hits < 2;
    l.held.visible = this.wind > 0;
    l.pips.forEach((p, i) => { p.visible = i < HITS - this.hits; });
    if (!this.up) l.shadow.visible = false;
  }

  join(me) {
    this.state = 'riding'; this.hits = 0; this.gap = 62; this.want = 9 + Math.random() * 4;
    this.u = this.goal = (Math.random() - 0.5) * 4; this.think = 0; this.wait = 0.4; this.s = me.s + this.gap;
    this.wear();
  }

  hit() {
    this.hits++; this.shake = 0.7; this.want = Math.min(17, this.want + 2);
    if (this.hits < HITS) { this.wear(); return false; }
    this.state = 'away'; this.timer = BACK_AFTER; this.wind = 0;
    const at = this.look.root.position, d = this.course.at(this.s).dir;
    this.floor = at.y;
    this.chunks.forEach((c, i) => {
      c.m.visible = true;
      c.m.position.set(at.x + (Math.random() - 0.5) * 0.8, at.y + 0.3 + i / 12 * 1.9, at.z + (Math.random() - 0.5) * 0.6);
      const on = 3 + Math.random() * 6; // the pieces tumble on down the hill
      c.v.set(Math.sin(d) * on + (Math.random() - 0.5) * 5, 1.5 + Math.random() * 3.5, -Math.cos(d) * on + (Math.random() - 0.5) * 3);
    });
    this.wear();
    return true;
  }

  update(dt, now, game) {
    const me = game.me, l = this.look;
    this.tumble(dt);
    if (!this.up) {
      if (!game.playing) return;
      this.timer -= dt;
      if (this.timer <= 0 && me.s > this.from && me.s < game.length - 140) { this.join(me); game.spotted(this); }
      return;
    }
    if (game.playing) this.ride(dt, game, me);
    const p = this.course.world(this.s, this.u, 0, l.root.position), here = this.course.at(this.s);
    l.root.rotation.set(0, -here.dir, 0);
    l.root.rotation.z = this.tilt;
    l.root.visible = this.gap < 95;
    l.shadow.position.copy(p).setY(p.y + 0.05);
    l.shadow.visible = l.root.visible;
    // He crouches under the beams.
    const low = this.course.things.some(t => t.kind === 'beam' && Math.abs(t.s - this.s) < 2.4) ? 0.58 : 1;
    l.body.scale.y += (low - l.body.scale.y) * (1 - Math.exp(-dt * 12));
    l.pips.forEach(q => { q.position.y = 2.6 * l.body.scale.y; });
    this.shake = Math.max(0, this.shake - dt);
    this.follow = Math.max(0, this.follow - dt);
    l.body.rotation.z = Math.sin(now / 40) * this.shake * 0.35 + Math.sin(now / 300 + this.from) * 0.05;
    l.head.rotation.y = Math.max(-0.6, Math.min(0.6, (me.u - this.u) * 0.12));
    l.left.rotation.z = 1.15 + Math.sin(now / 200) * 0.18;
    // Arm: rests out to the side, leans back to wind up, then whips forward.
    l.right.rotation.z = this.wind > 0 ? -0.35 : -0.9;
    const goal = this.wind > 0 ? -1 : this.follow > 0 ? 1.5 : 0;
    l.right.rotation.x += (goal - l.right.rotation.x) * (1 - Math.exp(-dt * (this.follow > 0 ? 30 : 11)));
  }

  ride(dt, game, me) {
    // Keep a set distance ahead, easing in from further down the hill.
    this.gap += Math.max(-14, Math.min(8, (this.want - this.gap) * 1.2)) * dt;
    this.s = me.s + this.gap;
    this.think -= dt;
    if (this.think <= 0) { // drift across to line up with you, or cut away
      this.think = 0.9 + Math.random() * 1.3;
      const w = this.course.half(this.s) - 0.5;
      this.goal = Math.random() < 0.55 ? me.u + (Math.random() - 0.5) * 1.6 : (Math.random() * 2 - 1) * w;
    }
    const go = this.course.free(this.s - 1, this.s + 13, this.goal), step = Math.max(-5, Math.min(5, (go - this.u) * 3.2));
    this.u += step * dt;
    this.tilt += (-step * 0.05 - this.tilt) * (1 - Math.exp(-dt * 8));
    if (this.wind > 0) {
      this.wind -= dt;
      if (this.wind <= 0) {
        game.throwBall(this);
        this.look.held.visible = false;
        this.follow = 0.3;
        this.wait = 1.7 - 0.6 * game.pace + Math.random() * 0.9;
      }
      return;
    }
    this.wait -= dt;
    if (this.wait <= 0 && this.gap < 22 && game.mayThrow(this)) { this.wind = 0.5; this.look.held.visible = true; }
  }

  tumble(dt) {
    for (const c of this.chunks) if (c.m.visible) {
      const p = c.m.position, r = c.m.userData.r;
      c.v.y -= 9 * dt;
      p.addScaledVector(c.v, dt);
      if (p.y < this.floor - 1.5 + r) c.m.visible = false;
      else if (p.y < this.floor + r && c.v.y < 0) { c.v.y *= -0.35; c.v.x *= 0.8; c.v.z *= 0.8; }
      c.m.rotation.x += dt * 6; c.m.rotation.z += dt * 4;
    }
    if (this.timer < BACK_AFTER - 2.5) this.chunks.forEach(c => { c.m.visible = false; });
  }
}
