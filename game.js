import { Street, THREE, HAND_Z } from './scene.js?v=6';
import { Rival } from './snowmen.js?v=6';
import { Course, LENGTH } from './course.js?v=6';
import { Tracker } from './tracker.js?v=6';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const STAND = 2.6, EYE = 1.5;     // metres from the glass; eye height
const SWAT_REACH = 0.32, SWAT_DEPTH = 1.1;    // forgiving on purpose: fast hands blur
const DELAYS = [0, 100, 180, 260, 340];       // ms the TV picture may lag behind the phone
const HEAD_R = 0.3, CHEST_R = 0.32;
const STEP = 0.5;                               // metres of leaning or stepping that reach the road's edge
const SWING = 1.9;                              // metres a second: a hand moving faster than this throws

const street = new Street($('view'));
const course = new Course(street);
const foes = [95, 380, 640].map(from => new Rival(street, course, from));
const tracker = new Tracker($('video'));
const eye = { x: 0, y: EYE, z: STAND };
const chest = { x: 0, y: EYE - 0.38 };
const hands = [0, 1].map(() => ({ x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, on: false, high: -1e9, threw: -1e9 }));
// me is the player's sled: s metres down the run, u to the right of the middle, v its speed, air its height in a jump.
const me = { s: 0, u: 0, v: 0, du: 0, air: 0, vy: 0, boost: 0, safe: 0, shake: 0, low: -1e9, head: new THREE.Vector3(), chest: new THREE.Vector3() };
const body = { side: 0, up: 0 }, stick = { on: false, duck: false, x: 0 }, keys = {};
const finger = { x: 0.35, y: 1.2, vx: 0, vy: 0, t: 0, down: false };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let phase = 'intro', input = 'none', balls = [], held = 0, last = performance.now(), slow = 0;
let round, tv = false, lag = 0, toolsUntil = 0;

// ---------- sound ----------
let audio;
function unlockSound() {
  try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { audio = null; }
}
function noise(freq, length, volume, slide = 1) {
  if (!audio || audio.state !== 'running') return;
  const t = audio.currentTime, n = Math.floor(audio.sampleRate * length);
  const buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.Q.value = 0.8;
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(freq * slide, t + length);
  g.gain.value = volume;
  src.connect(f).connect(g).connect(audio.destination);
  src.start();
}
function note(freq, length, at = 0) {
  if (!audio || audio.state !== 'running') return;
  const t = audio.currentTime + at, o = audio.createOscillator(), g = audio.createGain();
  o.type = 'triangle'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.25, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + length);
  o.connect(g).connect(audio.destination);
  o.start(t); o.stop(t + length);
}

let rush; // the sound of the wind, louder the faster you go
function wind(v) {
  if (!audio || audio.state !== 'running') return;
  if (!rush) {
    const n = audio.sampleRate * 2, buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0), src = audio.createBufferSource();
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    rush = { f: audio.createBiquadFilter(), g: audio.createGain() };
    src.buffer = buf; src.loop = true; rush.f.type = 'bandpass'; rush.f.Q.value = 0.6; rush.g.gain.value = 0;
    src.connect(rush.f).connect(rush.g).connect(audio.destination);
    src.start();
  }
  rush.g.gain.setTargetAtTime(phase === 'play' ? Math.min(0.16, v * 0.008) : 0, audio.currentTime, 0.15);
  rush.f.frequency.setTargetAtTime(250 + v * 45, audio.currentTime, 0.15);
}

// ---------- screens ----------
function show(name) {
  phase = name;
  for (const id of ['intro', 'install', 'pick', 'mirror', 'place', 'loading', 'setup', 'problem', 'results']) $(id).hidden = id !== name;
  $('hud').hidden = name !== 'play';
  $('cam').classList.toggle('away', name !== 'setup');
  toolsUntil = 0;
  held = 0;
}
let callTimer;
function call(text, ms = 700) {
  $('call').textContent = text;
  $('call').classList.add('on');
  clearTimeout(callTimer);
  callTimer = setTimeout(() => $('call').classList.remove('on'), ms);
}
function problem(title, text) { $('ptitle').textContent = title; $('ptext').textContent = text; show('problem'); }

// ---------- getting the picture onto the TV ----------
// A web page cannot start screen mirroring or tell whether it is on, so it explains and then waits.
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 14H4.5A1.5 1.5 0 0 1 3 12.5v-7A1.5 1.5 0 0 1 4.5 4h10A1.5 1.5 0 0 1 16 5.5V8"/><rect x="8" y="9" width="13" height="10" rx="1.5"/></svg>';
const OPEN = 'On this iPhone, swipe down from the top right corner to open Control Center. On an iPhone with a Home button, swipe up from the bottom.';
const TAP = name => `Tap <b>Screen Mirroring</b> ${ICON} and choose ${name}. If the TV shows a code, type it into the phone.`;
const CLOSE = 'Swipe Control Center away. This page should now be on your TV.';
const WIFI = 'Check that the phone and the TV device are on the same Wi-Fi network, then restart both.';
const CABLE = 'Or connect the phone to the TV with a USB-C or Lightning to HDMI adapter.';
const DEVICES = {
  apple: { name: 'Apple TV', steps: ['Turn on the TV and switch it to your Apple TV.', OPEN, TAP('your Apple TV'), CLOSE],
    help: `${WIFI} On the Apple TV, open Settings, General, AirPlay and make sure AirPlay is on.` },
  smart: { name: 'LG, Sony or other smart TV', steps: ['Turn on the TV. It needs AirPlay, which many recent smart TVs have.', OPEN, TAP('your TV'), CLOSE],
    help: `${WIFI} Look for AirPlay in the TV's settings and turn it on. If the TV has no AirPlay setting, it can't show an iPhone by itself. ${CABLE}` },
  roku: { name: 'Roku', steps: ['On the Roku, open Settings, then Apple AirPlay and HomeKit, and make sure AirPlay is on.', OPEN, TAP('your Roku'), CLOSE],
    help: `${WIFI} Some older Rokus don't have AirPlay. ${CABLE}` },
  fire: { name: 'Fire TV Stick', steps: ["A Fire TV Stick can't show an iPhone by itself. If your TV has AirPlay built in, tap Different device and choose the smart TV option.", 'Otherwise, install an AirPlay receiver app such as AirScreen on the Fire TV Stick and open it.', OPEN, TAP('the name the app shows'), CLOSE],
    help: `${WIFI} ${CABLE}` },
  google: { name: 'Chromecast or Google TV', steps: ["A Chromecast can't show an iPhone by itself. If your TV has AirPlay built in, as many Sony TVs do, you can use that.", OPEN, TAP('your TV'), CLOSE],
    help: `${WIFI} If your TV isn't in the list, it may not have AirPlay. ${CABLE}` },
};
let device = null;
try { device = DEVICES[localStorage.getItem('tv-device')] || null; } catch { /* storage is off */ }
for (const [id, d] of Object.entries(DEVICES)) {
  const b = document.createElement('button');
  b.textContent = d.name;
  b.id = `tv-${id}`;
  b.onclick = () => {
    device = d;
    try { localStorage.setItem('tv-device', id); } catch { /* storage is off */ }
    showMirror();
  };
  $('devices').append(b);
}
function showMirror() {
  $('mtitle').textContent = `Put this on your TV with ${device === DEVICES.smart || device === DEVICES.google ? 'AirPlay' : device.name}`;
  $('msteps').innerHTML = device.steps.map(s => `<li>${s}</li>`).join('');
  $('help').textContent = device.help;
  $('help').hidden = true;
  show('mirror');
  $('mirror').scrollTop = 0;
}
$('pickback').onclick = () => show('intro');
$('other').onclick = () => show('pick');
$('ontv').onclick = () => show('place');
$('placeback').onclick = () => showMirror();
$('nohelp').onclick = () => { $('help').hidden = false; $('help').scrollIntoView({ block: 'nearest' }); };

function setLag(ms) { lag = ms / 1000; $('delay').textContent = `TV delay ${ms} ms`; }

async function startCamera(onTv) {
  unlockSound();
  tv = onTv;
  document.body.classList.toggle('tv', tv);
  setLag(tv ? 180 : 0);
  // Hides Safari's bars where the phone allows it.
  try { document.documentElement.requestFullscreen?.().catch(() => {}); } catch { /* not offered */ }
  const starters = ['go', 'startphone', 'retry'].map($);
  starters.forEach(b => { b.disabled = true; });
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotAllowedError');
    if (!tracker.stream?.active) await tracker.openCamera();
  } catch (e) {
    console.warn('camera', e.name, e.message);
    if (e.name === 'NotFoundError' && !/iPhone|iPad/.test(navigator.userAgent)) problem('No camera found', 'This device does not seem to have a camera I can use.');
    else if (e.name === 'NotReadableError') problem('The camera is busy', 'Close any other app or call that is using it, then try again.');
    else problem('The camera is blocked here', 'Open this page in Safari, tap the page button in the address bar, open Website Settings and set Camera to Allow. Then try again.');
    return;
  } finally { starters.forEach(b => { b.disabled = false; }); }
  input = 'camera';
  show('loading');
  try {
    await tracker.load(p => {
      document.querySelector('#bar i').style.width = `${p * 100}%`;
      if (p > 0.98) $('loadtext').textContent = 'Warming up';
    });
  } catch (e) {
    console.error('tracking', e);
    problem('Tracking did not load', `Check your connection and try again. Detail: ${String(e?.message || e).slice(0, 160)}`);
    return;
  }
  keepAwake();
  show('setup');
}
async function keepAwake() { try { await navigator.wakeLock?.request('screen'); } catch { /* not allowed here */ } }

function startTouch() { unlockSound(); input = 'touch'; tv = false; document.body.classList.remove('tv'); setLag(0); startRound(); }

function startRound() {
  balls.forEach(b => street.remove(b.mesh));
  balls = [];
  round = { time: 0, ready: 3.2, score: 0, dodged: 0, swatted: 0, smashed: 0, presents: 0, thrown: 0, hit: 0, crashes: 0, jumps: 0, row: 0, home: 0, beep: 4 };
  Object.assign(me, { s: 0, u: 0, v: 0, du: 0, air: 0, vy: 0, boost: 0, safe: 0, shake: 0, low: -1e9 });
  course.build(); // a new run every time
  foes.forEach(f => f.reset());
  field.quiet = 0;
  $('score').textContent = '0';
  $('clock').textContent = '0';
  show('play');
}

function endRound() {
  const r = round;
  $('rtitle').textContent = `${r.score} points`;
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  $('rtext').textContent = `You reached the bottom in ${Math.round(r.home)} seconds, with ${n(r.presents, 'present', 'presents')} and ${n(r.smashed, 'smashed snowman', 'smashed snowmen')}. You crashed ${n(r.crashes, 'time', 'times')} and they got you ${n(r.hit, 'time', 'times')}.`;
  $('rstats').textContent = input === 'camera'
    ? `Tracking: ${Math.round(tracker.rate)} times a second, ${Math.round(tracker.cost)} ms each (${tracker.mode}). Allowed for ${Math.round(lag * 1000)} ms of TV delay.` : 'Played with a finger, no tracking.';
  $('again').hidden = input !== 'camera';
  show('results');
  [523, 659, 784].forEach((f, i) => note(f, 0.4, i * 0.12));
}

// ---------- reading the player ----------
// body is how far the player has moved from the middle, in metres: side is to the right, up is above standing height.
function readTouch(dt, now) {
  const k = keys, on = stick.on ? stick.x : (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
  body.side += (on * STEP - body.side) * (1 - Math.exp(-dt * 9));
  body.up += ((stick.duck || k.ArrowDown || k.KeyS ? -0.5 : 0) - body.up) * (1 - Math.exp(-dt * 12));
  if (now - finger.t > 80) finger.vx = finger.vy = 0;
  const h = hands[1];
  h.px = h.x; h.py = h.y; h.x = finger.x; h.y = finger.y; h.vx = finger.vx; h.vy = finger.vy;
  h.on = now - finger.t < 700;
  hands[0].on = false;
}

function follow(dt, now) {
  let tz = STAND;
  if (input === 'camera') {
    tracker.poll(now);
    const z = tracker.zero;
    if (!z) return;
    const seen = tracker.visible(now);
    if (seen) {
      body.side = tracker.head.x - z.x; body.up = tracker.head.y - z.y;
      tz = STAND + clamp(STAND * z.scale / tracker.scale - STAND, -0.4, 0.4);
      chest.x = tracker.chest.x - tracker.head.x; chest.y = tracker.chest.y - tracker.head.y;
    }
    hands.forEach((h, i) => {
      const s = tracker.hands[i];
      h.on = seen && now - s.seen < 300;
      // Look slightly ahead to hide some of the camera's delay, and a little of the TV's.
      const ahead = 0.035 + Math.min(0.06, lag * 0.3);
      // Hands are kept relative to the head, because the sled already carries the body sideways.
      const gx = eye.x + s.p.x - tracker.head.x + s.vx * ahead, gy = eye.y + s.p.y - tracker.head.y + s.vy * ahead;
      h.px = h.x; h.py = h.y;
      const k = 1 - Math.exp(-dt * 38);
      h.x += (gx - h.x) * k; h.y += (gy - h.y) * k;
      h.vx = s.vx - tracker.head.vx; h.vy = s.vy - tracker.head.vy;
    });
  } else if (input === 'touch') readTouch(dt, now);
  else if (!calm) body.side = Math.sin(now / 1900) * 0.25;
  const k = 1 - Math.exp(-dt * 20);
  eye.x += (clamp(body.side * 0.7, -0.5, 0.5) - eye.x) * k;
  eye.y += (EYE + clamp(body.up * 1.2, -0.75, 0.4) - eye.y) * k;
  eye.z += (tz - eye.z) * k;
}

function ride(dt) {
  const going = phase === 'play' && round.ready <= 0 && $('turn').hidden && tracked(last), done = round && me.s > LENGTH;
  const top = !going ? 0 : done ? 0 : 10.5 + 4 * field.pace + (me.boost > 0 ? 5.5 : 0);
  // The hill pulls you back up to speed after a crash; stopping is quicker.
  me.v += clamp(top - me.v, -16 * dt, (me.boost > 0 ? 14 : 5) * dt);
  me.boost = Math.max(0, me.boost - dt); me.safe = Math.max(0, me.safe - dt);
  if (phase === 'play') me.s += me.v * dt;
  // Where you stand is where the sled goes: one step to the side reaches the edge of the road.
  const half = course.half(me.s), want = clamp(body.side / STEP, -1, 1) * half, was = me.u;
  if (going || done) me.u += clamp((want - me.u) * (1 - Math.exp(-dt * 8)), -11 * dt, 11 * dt);
  me.du += ((me.u - was) / dt - me.du) * (1 - Math.exp(-dt * 9));
  if (me.air > 0 || me.vy > 0) {
    me.vy -= 9.5 * dt; me.air += me.vy * dt;
    if (me.air <= 0) { me.air = me.vy = 0; noise(300, 0.25, 0.6, 0.5); street.puff(me.head.clone().setY(me.head.y - 1.2), 18, 2.5, 0.09); }
  }
  const p = course.at(me.s), rig = street.rig;
  course.world(me.s, me.u, me.air, rig.position);
  rig.rotation.set(Math.atan(p.slope) * 0.8 + me.vy * 0.02, -p.dir - clamp(me.du * 0.012, -0.1, 0.1), clamp(-me.du * 0.022, -0.16, 0.16) + Math.sin(last / 45) * me.shake * 0.05);
  me.shake = Math.max(0, me.shake - dt * 2);
  street.sled.rotation.set(0, -clamp(me.du * 0.05, -0.35, 0.35), 0);
  rig.updateMatrixWorld(true);
  street.pane.localToWorld(me.head.set(eye.x, eye.y, eye.z));
  street.pane.localToWorld(me.chest.set(eye.x + chest.x, eye.y + chest.y, eye.z));
  course.show(me.s);
  if (phase === 'play' && me.v > 4 && Math.random() < dt * 30 && !me.air) { // spray from the runners
    course.world(me.s + 3.2, me.u + (Math.random() < 0.5 ? -0.55 : 0.55), 0.15, spray); street.puff(spray, 1, 0.8, 0.05);
  }
  wind(me.v);
}

function drawHands() {
  hands.forEach((h, i) => {
    const m = street.hands[i];
    m.visible = h.on && (phase === 'play' || phase === 'results');
    m.position.set(h.x, h.y, HAND_Z);
    m.rotation.z = clamp(-h.vx * 0.12, -0.7, 0.7);
  });
}

function setupStep(dt, now) {
  const c = $('dots');
  if (tracker.width && c.width !== tracker.width) c.width = tracker.width;
  if (tracker.height && c.height !== tracker.height) c.height = tracker.height;
  const g = c.getContext('2d');
  if (tracker.width) g.drawImage(tracker.video, 0, 0, c.width, c.height);
  const seen = tracker.visible(now), both = tracker.handsVisible(now) === 2;
  if (seen && tracker.marks) {
    for (const [list, color, r] of [[[0, 11, 12, 13, 14], '#ffd27a', 7], [[19, 20], '#ff5a66', 15]]) {
      g.fillStyle = color;
      for (const i of list) {
        const m = tracker.marks[i];
        if (i > 12 && (m.visibility ?? 1) < 0.35) continue;
        g.beginPath(); g.arc(m.x * c.width, m.y * c.height, r, 0, 7); g.fill();
      }
    }
  }
  // Shoulders wider than 45% of the picture means too close to swing.
  const close = seen && tracker.scale * 0.36 > tracker.width * 0.45;
  const far = seen && tracker.scale * 0.36 < tracker.width * 0.05;
  const good = seen && both && !close && !far;
  held = good ? held + dt : Math.max(0, held - dt * 2);
  $('setuptext').textContent = !seen ? 'Step back until I can see you' : close ? 'A little further back' : far ? 'Come a little closer' : !both ? 'Hold up both hands' : 'Got you. Hold still';
  $('setupsub').textContent = good ? 'This spot becomes the middle.' : 'Your head, shoulders and hands should fit in the picture.';
  if (held > 1.4) { tracker.center(); hands.forEach(h => { h.x = 0; h.y = 1; }); startRound(); }
}

// ---------- what the sled meets ----------
function meet() {
  // The player steers by the picture on the TV, so judge them where they can see they are.
  const s = me.s - me.v * lag;
  me.low = eye.y < EYE - 0.17 ? last : me.low;
  for (const t of course.things) {
    if (t.met || s < t.s - t.len - 0.3) continue;
    const across = Math.abs(t.u - me.u);
    if (s > t.s + t.len + 0.6) { t.met = true; if (t.kind === 'beam' && !t.bonk) { points(3); call('Nice duck!'); note(660, 0.15); } continue; }
    if (t.kind === 'present') {
      if (across < t.w + 0.35 && Math.abs(me.air + 0.75 - t.y) < 1) {
        t.met = true; t.mesh.visible = false; round.presents++; round.row++; points(2);
        note(523 * 2 ** ([0, 2, 4, 7, 9][round.row % 5] / 12), 0.18);
        course.world(t.s + 1.5, t.u, t.y, spray); street.puff(spray, 8, 1.6, 0.05);
      } else if (across > t.w + 0.35) round.row = 0;
    } else if (t.kind === 'boost') {
      if (across < t.w && !me.air) { t.met = true; me.boost = 1.5; points(3); call('Boost!'); noise(400, 0.6, 0.6, 5); }
    } else if (t.kind === 'ramp') {
      if (across < t.w + 0.2 && !me.air && s > t.s) { t.met = true; me.vy = 4.4; me.air = 0.3; round.jumps++; points(5); call('Jump!'); note(440, 0.12); note(660, 0.2, 0.08); }
    } else if (t.kind === 'beam') {
      if (last - me.low > 380 && s > t.s && !t.bonk) { t.bonk = true; crash('Duck!'); }
    } else if (across < t.w + 0.3 && me.air < t.h - 0.3 && me.safe <= 0) { t.met = true; crash('Crash!'); }
  }
}
function crash(text) {
  round.crashes++; round.row = 0;
  me.v = Math.min(me.v, 4); me.boost = 0; me.safe = 1.3; me.shake = 1; field.quiet = -1;
  street.splat(clamp(eye.x, -0.5, 0.5), eye.y - 0.1);
  call(text, 900);
  noise(160, 0.5, 1, 0.5);
}

// ---------- the fight ----------
// Snowballs fly in the run's own terms: ahead is metres in front of the player, u is across the road, y is height.
function throwBall(foe) {
  const mesh = street.newBall(), y = 1.95;
  // He aims at where you are now: change your line and he misses.
  balls.push({ foe, mesh, ahead: foe.gap, u: foe.u, y, u1: me.u + eye.x * 0.6, y1: EYE + me.air - (Math.random() < 0.3 ? 0.3 : 0), t: 0, time: clamp(foe.gap / 9, 0.95, 1.6), arc: 0.4 + Math.random() * 0.4, close: 9, state: 'in' });
  noise(700, 0.25, 0.35, 2.4);
}

function throwMine(h) {
  if (last - h.threw < 450) return;
  h.threw = last;
  const mesh = street.newBall();
  // It flies straight ahead, so line up behind a snowman to hit him.
  const foe = foes.filter(f => f.up && f.gap < 34 && Math.abs(f.u - me.u) < 1.7).sort((a, b) => a.gap - b.gap)[0];
  const ahead = foe ? foe.gap : 26;
  balls.push({ foe, mesh, ahead: 0.7, u: me.u + (h.x - eye.x) * 0.4, y: h.y + me.air, u1: foe ? foe.u : me.u, y1: foe ? 1.4 : 0.2, far: ahead, t: 0, time: clamp(ahead / 26, 0.25, 1), arc: 0.4, state: 'mine' });
  round.thrown++;
  noise(900, 0.2, 0.5, 2.2);
}

function watchThrows() { // any quick swing throws, whichever way it goes
  if (input !== 'camera') return;
  for (const h of hands) if (h.on && Math.hypot(h.vx, h.vy) > SWING && balls.every(b => b.state !== 'in' || b.t * b.time < b.time - 0.45)) throwMine(h);
}

function place(b, t, out) { // where an incoming ball is; t passes 1 as it flies on behind the player
  const y = b.y + (b.y1 - b.y) * t + (t < 1 ? 6.75 * t * (1 - t) ** 2 * b.arc : 0);
  return course.world(me.s + b.ahead * (1 - t), b.u + (b.u1 - b.u) * t, y, out);
}
function onScreen(p) { // where the ball appears to be, measured at the mittens' distance
  const k = (eye.z - HAND_Z) / Math.max(0.2, eye.z - p.z);
  return [eye.x + (p.x - eye.x) * k, eye.y + (p.y - eye.y) * k];
}
function gap(px, py, h) { // distance to the path the hand swept since the last frame
  const dx = h.x - h.px, dy = h.y - h.py, l = dx * dx + dy * dy;
  const t = l ? clamp(((px - h.px) * dx + (py - h.py) * dy) / l, 0, 1) : 1;
  return Math.hypot(px - h.px - dx * t, py - h.py - dy * t);
}
function points(n) { round.score += n; $('score').textContent = round.score; }

const shown = new THREE.Vector3(), local = new THREE.Vector3(), spray = new THREE.Vector3();
function moveBalls(dt) {
  for (const b of balls) {
    const p = b.mesh.position;
    if (b.state === 'in') {
      b.t += dt / b.time;
      place(b, b.t, p);
      const late = b.t - lag / b.time; // again, the ball as the TV shows it
      place(b, Math.max(0, late), shown);
      if (b.t < 1 && Math.random() < dt * 25) street.puff(p, 1, 0.2, 0.03);
      street.pane.worldToLocal(local.copy(shown));
      if (Math.abs(local.z - HAND_Z) < SWAT_DEPTH) {
        const [sx, sy] = onScreen(local), h = hands.find(h => h.on && gap(sx, sy, h) < SWAT_REACH);
        if (h) { swat(b, h, Math.max(0, late)); continue; }
      }
      const near = Math.min(shown.distanceTo(me.head) - HEAD_R, shown.distanceTo(me.chest) - CHEST_R);
      b.close = Math.min(b.close, near);
      if (near < 0) {
        b.state = 'done';
        round.hit++; round.row = 0; field.quiet = -1; me.v *= 0.7;
        street.splat(clamp(eye.x, -street.winW * 0.3, street.winW * 0.3), clamp(eye.y, street.winY - street.winH * 0.25, street.winY + street.winH * 0.25));
        call('Splat!');
        noise(380, 0.4, 0.9, 0.4);
      } else if (late > 1.25) {
        b.state = 'done';
        if (b.close < 2.5) { round.dodged++; points(1); call('Dodged!'); note(660, 0.15); }
      }
    } else if (b.state === 'mine') {
      b.t += dt / b.time;
      if (b.foe?.up) { b.far = b.foe.gap; b.u1 = b.foe.u; }
      const t = Math.min(1, b.t);
      course.world(me.s + b.ahead + (b.far - b.ahead) * t, b.u + (b.u1 - b.u) * t, b.y + (b.y1 - b.y) * t + Math.sin(t * Math.PI) * b.arc, p);
      if (b.t >= 1) {
        b.state = 'done';
        street.puff(p, 22, 2, 0.08);
        noise(500, 0.3, 0.8, 0.5);
        if (b.foe?.up) land(b.foe, p);
      }
    } else if (b.state === 'fall') {
      b.v.y -= 7 * dt;
      p.addScaledVector(b.v, dt);
      if ((b.t += dt) > 0.5) b.state = 'done';
    }
  }
  balls = balls.filter(b => b.state !== 'done' || street.remove(b.mesh));
}

function land(foe, p) {
  points(3); note(523, 0.15);
  if (!foe.hit()) { call(foe.hits === 1 ? 'Hit! Two more' : 'Hit! One more', 800); return; }
  round.smashed++; points(15);
  street.puff(p, 40, 3.5, 0.12);
  call('Smashed!', 1100);
  noise(220, 0.7, 1, 0.4); note(784, 0.2, 0.1); note(1047, 0.35, 0.2);
}

function swat(b, h, t) {
  round.swatted++; points(2);
  place(b, t, b.mesh.position);
  street.puff(b.mesh.position, 14, 1.6, 0.05);
  noise(1100, 0.16, 1, 0.5);
  h.threw = last; // this swing was a swat, not a throw
  if (Math.hypot(h.vx, h.vy) > 1 && b.foe.up) { // a real swing sends it home
    Object.assign(b, { state: 'mine', u: b.u + (b.u1 - b.u) * t, y: h.y + me.air, ahead: b.ahead * (1 - t), far: b.foe.gap, u1: b.foe.u, y1: 1.4, t: 0, time: 0.5, arc: 0.5 });
  } else {
    b.state = 'fall'; b.t = 0;
    b.v = new THREE.Vector3((Math.random() - 0.5) * 3, 1.5, (Math.random() - 0.5) * 3);
    call('Blocked!');
  }
}

const field = { // what the snowmen need to know about the game
  me, length: LENGTH, throwBall(foe) { throwBall(foe); this.quiet = 0; }, playing: false, pace: 0, quiet: 0,
  mayThrow() { // one at a time, and never while you are busy with a beam
    if (me.s > LENGTH - 40 || foes.some(f => f.wind > 0) || balls.some(b => b.state === 'in')) return false;
    if (course.things.some(t => t.kind === 'beam' && t.s > me.s && t.s < me.s + 34)) return false;
    return this.quiet > 0.9 - 0.4 * this.pace;
  },
  spotted() { call(round.thrown ? 'Look out!' : 'Swing a hand to throw!', round.thrown ? 700 : 2200); note(330, 0.12); note(247, 0.2, 0.1); },
};
function moveFoes(dt, now) {
  field.playing = phase === 'play' && round.ready <= 0 && !!tracked(now) && $('turn').hidden;
  field.pace = clamp(me.s / LENGTH, 0, 1);
  if (field.playing) field.quiet += dt;
  foes.forEach(f => f.update(dt, now, field));
}

function hints() { // teach each move just before it is first needed
  const s = me.s, next = course.things.find(t => t.kind === 'beam' && t.s > s);
  if (!round.told && s > 3) { round.told = 1; call(input === 'touch' ? 'Slide left and right to steer' : 'Lean or step sideways to steer', 2200); }
  if (next && !next.warned && next.s - s < me.v * (1.5 + lag)) { next.warned = true; call('Duck!', 1100); note(392, 0.15); note(392, 0.15, 0.2); }
  const fork = course.forks.find(f => f.s > s);
  if (fork && !fork.warned && fork.s - s < 40) { fork.warned = true; call(fork.gold < 0 ? '← Presents or speed →' : '← Speed or presents →', 1900); }
}

const tracked = now => input !== 'camera' || (tracker.visible(now) && tracker.zero);

// The page cannot turn itself when rotation lock is on, so it waits for the phone to be turned.
const handheld = matchMedia('(pointer: coarse)').matches;
function needsTurn() {
  const on = handheld && innerHeight > innerWidth && (phase === 'place' || (input === 'camera' && ['loading', 'setup', 'play', 'results'].includes(phase)));
  $('turn').hidden = !on;
  return on;
}

function playStep(dt, now) {
  if (input === 'camera') {
    if (!tracker.zero) { show('setup'); return; } // the phone was turned: centre again
    $('rate').textContent = now < toolsUntil ? `Tracking ${Math.round(tracker.rate)}/s, ${Math.round(tracker.cost)} ms (${tracker.mode})` : '';
    if (!tracked(now)) { call('Step back into view', 300); return; }
  }
  if (round.ready > 0) {
    round.ready -= dt;
    const n = Math.ceil(round.ready);
    if (n < round.beep) { round.beep = n; call(n > 0 ? n : 'Go!', 800); note(n > 0 ? 440 : 880, 0.2); }
    return;
  }
  watchThrows();
  round.time += dt;
  $('clock').textContent = Math.floor(round.time);
  $('done').style.width = `${clamp(me.s / LENGTH, 0, 1) * 100}%`;
  hints();
  if (me.s < LENGTH) meet();
  moveBalls(dt);
  if (me.s > LENGTH && !round.home) { round.home = round.time; points(Math.max(0, Math.round((130 - round.time) / 2))); call('Finish!', 1800); [523, 659, 784, 1047].forEach((f, i) => note(f, 0.4, i * 0.12)); }
  if (round.home && round.time > round.home + 2.4) endRound();
}

function resultsStep(dt, now) {
  if (input !== 'camera' || !tracker.visible(now)) return;
  const up = hands.every(h => h.on && h.y > eye.y + 0.12);
  held = up ? held + dt : 0;
  if (held > 0.9) startRound();
}

// ---------- main loop ----------
function step(now) {
  const dt = clamp((now - last) / 1000, 0.001, 0.05);
  slow = slow * 0.98 + (now - last) * 0.02;
  last = now;
  if (slow > 30 && street.ratio > 1.25 && phase === 'play') { street.ratio = 1.25; street.resize(); }
  follow(dt, now);
  if (needsTurn()) held = 0;
  else if (phase === 'setup') setupStep(dt, now);
  else if (phase === 'play') playStep(dt, now);
  else if (phase === 'results') resultsStep(dt, now);
  $('tools').hidden = !(input === 'camera' && (phase === 'play' || phase === 'setup') && now < toolsUntil);
  ride(dt);
  moveFoes(dt, now);
  drawHands();
  street.update(dt, now / 1000);
  street.look(eye);
  street.render();
}
(function loop() { requestAnimationFrame(loop); step(performance.now()); })();

// Opened from its Home Screen icon there is no address bar, so only a browser tab needs that step.
const isApp = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
const toTv = () => (device ? showMirror() : show('pick'));
$('start').onclick = () => { unlockSound(); !isApp && 'standalone' in navigator ? show('install') : toTv(); };
$('skip').onclick = toTv;
$('installback').onclick = () => show('intro');
$('go').onclick = () => startCamera(true);
$('startphone').onclick = () => startCamera(false);
$('retry').onclick = () => startCamera(tv);
$('delay').onclick = () => { setLag(DELAYS[(DELAYS.indexOf(Math.round(lag * 1000)) + 1) % DELAYS.length]); toolsUntil = performance.now() + 6000; };
$('touch').onclick = $('touch2').onclick = startTouch;
$('replay').onclick = startRound;
$('recenter').onclick = () => { tracker.zero = null; show('setup'); };
$('engine').onclick = async e => {
  const b = e.currentTarget;
  b.disabled = true;
  try { await tracker.switchMode(); } catch (err) { console.warn(err); await tracker.create('CPU').catch(() => {}); }
  b.disabled = false;
};
const point = e => {
  const x = (e.clientX / innerWidth - 0.5) * street.winW, y = street.winY + (0.5 - e.clientY / innerHeight) * street.winH;
  const now = performance.now(), dt = Math.max(8, now - finger.t) / 1000;
  if (dt < 0.1) { finger.vx = (x - finger.x) / dt; finger.vy = (y - finger.y) / dt; }
  finger.x = x; finger.y = y; finger.t = now;
};
// Tapping the picture brings up the tuning buttons for a few seconds; the TV stays clear otherwise.
addEventListener('pointerdown', e => { if (!e.target.closest('button')) toolsUntil = performance.now() + 6000; });
// Playing with fingers: hold the lower part and slide to steer, all the way down to duck. Tap higher up to throw.
let stickId = null;
const slide = e => { stick.x = clamp((e.clientX / innerWidth - 0.5) * 2.6, -1, 1); stick.duck = e.clientY > innerHeight * 0.9; };
$('view').addEventListener('pointerdown', e => {
  if (input === 'touch' && e.clientY > innerHeight * 0.5 && stickId === null) { stickId = e.pointerId; stick.on = true; slide(e); return; }
  point(e);
  if (input === 'touch' && phase === 'play' && round.ready <= 0) throwMine(hands[1]);
});
$('view').addEventListener('pointermove', e => { if (e.pointerId === stickId) slide(e); else point(e); });
for (const end of ['pointerup', 'pointercancel']) addEventListener(end, e => { if (e.pointerId === stickId) { stickId = null; stick.on = stick.duck = false; } });
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space' && input === 'touch' && phase === 'play' && round.ready <= 0) { e.preventDefault(); finger.t = performance.now(); throwMine(hands[1]); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('resize', () => street.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden || input !== 'camera') return;
  keepAwake();
  tracker.video.play().catch(() => {});
  audio?.resume();
});
// iOS ends the camera when a call or another app takes it.
tracker.video.addEventListener('playing', () => {
  const track = tracker.stream?.getVideoTracks()[0];
  if (track) track.onended = () => problem('The camera stopped', 'Another app may have taken it. Try again to pick up where you were.');
});

// For checking the game from the browser console.
window.snowball = { tracker, eye, hands, street, step, setLag, foes, me, body, course, throwMine, get round() { return round; }, get phase() { return phase; }, get balls() { return balls; } };
