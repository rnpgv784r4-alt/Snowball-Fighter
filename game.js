import { Street, THREE, HAND_Z } from './scene.js?v=4';
import { Snowman, PLACES } from './snowmen.js?v=4';
import { Tracker } from './tracker.js?v=3';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ROUND = 90, STAND = 2.6, EYE = 1.5;     // seconds; metres from the glass; eye height
const SWAT_REACH = 0.32, SWAT_DEPTH = 1.1;    // forgiving on purpose: fast hands blur
const DELAYS = [0, 100, 180, 260, 340];       // ms the TV picture may lag behind the phone
const HEAD_R = 0.3, CHEST_R = 0.32;
// A step in the room moves you further in the street, so the change of view is easy to notice.
const SHIFT_X = 1.9, SHIFT_Y = 1.4, SHIFT_Z = 1.4;

const street = new Street($('view'));
const foes = PLACES.map(p => new Snowman(street, p));
const tracker = new Tracker($('video'));
const eye = { x: 0, y: EYE, z: STAND };
const moved = { x: 0, y: 0 }; // the extra shift, which the whole body shares
const chest = { x: 0, y: EYE - 0.38 };
const hands = [0, 1].map(() => ({ x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, on: false }));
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
  round = { left: ROUND, ready: 3.2, score: 0, dodged: 0, swatted: 0, returned: 0, smashed: 0, hit: 0, beep: 4 };
  foes.forEach(f => f.reset());
  field.quiet = 0;
  $('score').textContent = '0';
  $('clock').textContent = ROUND;
  show('play');
}

function endRound() {
  const r = round;
  $('rtitle').textContent = `${r.score} points`;
  $('rtext').textContent = `You dodged ${r.dodged}, swatted ${r.swatted} and smashed ${r.smashed} ${r.smashed === 1 ? 'snowman' : 'snowmen'}. They got you ${r.hit} ${r.hit === 1 ? 'time' : 'times'}.`;
  $('rstats').textContent = input === 'camera'
    ? `Tracking: ${Math.round(tracker.rate)} times a second, ${Math.round(tracker.cost)} ms each (${tracker.mode}). Allowed for ${Math.round(lag * 1000)} ms of TV delay.` : 'Played with a finger, no tracking.';
  $('again').hidden = input !== 'camera';
  show('results');
  [523, 659, 784].forEach((f, i) => note(f, 0.4, i * 0.12));
}

// ---------- reading the player ----------
function follow(dt, now) {
  let tx = 0, ty = EYE, tz = STAND;
  if (input === 'camera') {
    tracker.poll(now);
    const z = tracker.zero;
    if (!z) return;
    const seen = tracker.visible(now);
    if (seen) {
      moved.x = (tracker.head.x - z.x) * (SHIFT_X - 1);
      moved.y = (tracker.head.y - z.y) * (SHIFT_Y - 1);
      tx = tracker.head.x - z.x + moved.x; ty = EYE + tracker.head.y - z.y + moved.y;
      tz = STAND + (STAND * z.scale / tracker.scale - STAND) * SHIFT_Z;
      chest.x = tracker.chest.x - z.x + moved.x; chest.y = EYE + tracker.chest.y - z.y + moved.y;
    } else { tx = eye.x; ty = eye.y; tz = eye.z; }
    hands.forEach((h, i) => {
      const s = tracker.hands[i];
      h.on = seen && now - s.seen < 300;
      // Look slightly ahead to hide some of the camera's delay, and a little of the TV's.
      const ahead = 0.035 + Math.min(0.06, lag * 0.3);
      const gx = s.p.x - z.x + moved.x + s.vx * ahead, gy = EYE + s.p.y - z.y + moved.y + s.vy * ahead;
      h.px = h.x; h.py = h.y;
      const k = 1 - Math.exp(-dt * 38);
      h.x += (gx - h.x) * k; h.y += (gy - h.y) * k;
      h.vx = s.vx; h.vy = s.vy;
    });
  } else if (input === 'touch') {
    tx = finger.x / (street.winW / 2) * 0.95;
    chest.x = tx; chest.y = EYE - 0.38;
    if (now - finger.t > 80) finger.vx = finger.vy = 0;
    const h = hands[1];
    h.px = h.x; h.py = h.y; h.x = finger.x; h.y = finger.y; h.vx = finger.vx; h.vy = finger.vy; h.on = true;
    hands[0].on = false;
  } else if (!calm) {
    tx = Math.sin(now / 2300) * 0.45; ty = EYE + Math.sin(now / 3100) * 0.1;
  }
  const k = 1 - Math.exp(-dt * 24);
  eye.x += (clamp(tx, -2, 2) - eye.x) * k;
  eye.y += (clamp(ty, 0.45, 2.3) - eye.y) * k;
  eye.z += (clamp(tz, 1.2, 4.2) - eye.z) * k;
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

// ---------- the fight ----------
function throwBall(foe) {
  const mesh = street.newBall(), from = new THREE.Vector3();
  foe.look.held.getWorldPosition(from);
  const side = Math.random() < 0.5 ? -1 : 1, pick = Math.random();
  const aim = pick < 0.55 ? [eye.x, eye.y] : pick < 0.8 ? [chest.x + side * 0.2, chest.y + 0.12] : [chest.x, chest.y];
  const time = 1.55 - 0.5 * (1 - round.left / ROUND);
  // Never aimed low, so ducking always works, even if he throws while you are crouched.
  const to = new THREE.Vector3(aim[0], Math.max(aim[1], EYE - 0.2), eye.z - 0.5);
  mesh.position.copy(from);
  balls.push({ foe, mesh, from, to, t: 0, time, arc: 0.45 + Math.random() * 0.3, state: 'in' });
  noise(700, 0.25, 0.35, 2.4);
}

function place(b, t, out) { // where an incoming ball is, t running from 0 to 1
  out.lerpVectors(b.from, b.to, t);
  out.y += 6.75 * t * (1 - t) ** 2 * b.arc; // peaks early, so it is level by the time you can swat it
  return out;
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

const shown = new THREE.Vector3();
function moveBalls(dt) {
  for (const b of balls) {
    const p = b.mesh.position;
    if (b.state === 'in') {
      b.t += dt / b.time;
      place(b, Math.min(1, b.t), p);
      if (b.t >= 1) b.mesh.visible = false;
      // The player reacts to the picture on the TV, so judge them against the ball they can see.
      const late = b.t - lag / b.time;
      place(b, clamp(late, 0, 1), shown);
      b.mesh.rotation.x += dt * 8;
      if (b.t < 1 && Math.random() < dt * 25) street.puff(p, 1, 0.2, 0.03);
      if (Math.abs(shown.z - HAND_Z) < SWAT_DEPTH) {
        const [sx, sy] = onScreen(shown);
        const h = hands.find(h => h.on && gap(sx, sy, h) < SWAT_REACH);
        if (h) { b.mesh.visible = true; p.copy(shown); swat(b, h); continue; }
      }
      if (late >= 1) {
        const hit = Math.hypot(p.x - eye.x, p.y - eye.y) < HEAD_R || Math.hypot(p.x - chest.x, p.y - chest.y) < CHEST_R;
        b.state = 'done';
        if (hit) {
          round.hit++;
          street.splat(clamp(eye.x, -street.winW * 0.3, street.winW * 0.3), clamp(eye.y, street.winY - street.winH * 0.25, street.winY + street.winH * 0.25));
          call('Splat!');
          noise(380, 0.4, 0.9, 0.4);
        } else { round.dodged++; points(1); call('Dodged!'); note(660, 0.15); }
      }
    } else if (b.state === 'back') {
      b.t += dt / 0.55;
      b.foe.chest(b.to);
      p.lerpVectors(b.from, b.to, b.t);
      p.y += Math.sin(Math.min(1, b.t) * Math.PI) * 0.5;
      if (b.t >= 1) {
        b.state = 'done';
        street.puff(p, 26, 2.2, 0.09);
        noise(500, 0.3, 0.8, 0.5);
        if (!b.foe.awake) continue;
        round.returned++; points(3); note(523, 0.15);
        if (b.foe.hit()) {
          round.smashed++; points(10);
          street.puff(p, 40, 3.5, 0.12);
          call('Smashed!', 1000);
          noise(220, 0.7, 1, 0.4); note(784, 0.2, 0.1); note(1047, 0.35, 0.2);
        } else call(b.foe.hits === 1 ? 'Hit! Two more' : 'Hit! One more', 800);
      }
    } else if (b.state === 'fall') {
      b.v.y -= 7 * dt;
      p.addScaledVector(b.v, dt);
      if (p.y < 0.1) { street.puff(p, 8, 1); b.state = 'done'; }
    }
  }
  balls = balls.filter(b => b.state !== 'done' || street.remove(b.mesh));
}

function swat(b, h) {
  const p = b.mesh.position, speed = Math.hypot(h.vx, h.vy);
  round.swatted++; points(2);
  street.puff(p, 14, 1.6, 0.05);
  noise(1100, 0.16, 1, 0.5);
  if (speed > 1.1) { // a real swing sends it home
    b.state = 'back'; b.t = 0; b.from = p.clone();
    if (!b.foe.awake) b.foe = foes.filter(f => f.awake).sort((m, n) => Math.abs(m.x - p.x) - Math.abs(n.x - p.x))[0] || b.foe;
    b.to = b.foe.chest(new THREE.Vector3());
  } else {
    b.state = 'fall';
    b.v = new THREE.Vector3(h.vx * 0.8 + (Math.random() - 0.5), 1.2, -2.2);
    call('Blocked!');
  }
}

const field = { // what the snowmen need to know about the game
  eye, playing: false, pace: 0, quiet: 0,
  // One throw at a time keeps it fair when several of them are awake.
  mayThrow(foe) {
    const coming = balls.filter(b => b.state === 'in').length;
    if (round.left < 1.6 || coming > 1 || foes.some(f => f.wind > 0)) return false;
    return this.quiet > (foe.fresh ? 0.45 : 0.95 - 0.3 * this.pace);
  },
  throwBall(foe) { throwBall(foe); this.quiet = 0; },
  spotted() { call('Look out!'); note(330, 0.12); note(247, 0.2, 0.1); },
};
function moveFoes(dt, now) {
  field.playing = phase === 'play' && round.ready <= 0 && !!tracked(now) && $('turn').hidden;
  field.pace = round ? 1 - Math.max(0, round.left) / ROUND : 0;
  if (field.playing) field.quiet += dt;
  foes.forEach(f => f.update(dt, now, field));
  // With nobody left to fight, point the player at the ones still hiding.
  if (field.playing && field.quiet > 2.5 && !foes.some(f => f.awake) && foes.some(f => f.state === 'hiding')) { field.quiet = 0; call('Lean to find more', 1600); }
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
    if (n < round.beep) { round.beep = n; call(n > 0 ? n : 'Fight!', 800); note(n > 0 ? 440 : 880, 0.2); }
    return;
  }
  round.left -= dt;
  $('clock').textContent = Math.max(0, Math.ceil(round.left));
  moveBalls(dt);
  if (round.left <= 0 && !balls.length) endRound();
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
$('view').addEventListener('pointermove', point);
$('view').addEventListener('pointerdown', point);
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
window.snowball = { tracker, eye, hands, street, step, setLag, foes, get round() { return round; }, get phase() { return phase; }, get balls() { return balls; } };
