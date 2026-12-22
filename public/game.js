// Game: running, dodging, power-ups, screens and input.
(() => {
const $ = id => document.getElementById(id), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
if (!window.THREE) { $('play').textContent = 'Could not load. Refresh to retry'; return; }
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(pointer:coarse)').matches;

const POWER = {
  shield: { name: 'Bubble tea', does: 'Survive a crash', time: 20, cost: 40, say: 'Bubble tea! One free crash' },
  magnet: { name: 'Magnet', does: 'Pulls in kueh', time: 9, cost: 30, say: 'Kueh magnet!' },
  jet: { name: 'Durian jet', does: 'Fly over it all', time: 5.5, cost: 60, say: 'Durian jet! Smell you later' },
  slow: { name: 'Lepak snail', does: 'Slows the street', time: 6, cost: 30, say: 'Lepak mode. Take it slow' }
};

// ---------- saved progress ----------
let save = { best: 0, kueh: 60, runner: 0, sound: true, taught: false };
const load = d => { if (d && typeof d === 'object') for (const k in save) if (typeof d[k] === typeof save[k]) save[k] = d[k]; save.runner = clamp(save.runner | 0, 0, RUNNERS.length - 1); };
try { load(JSON.parse(localStorage.getItem('siam-ah') || 'null')); } catch (e) {}
const store = () => { try { localStorage.setItem('siam-ah', JSON.stringify(save)); } catch (e) {} };

// ---------- stage ----------
let R; try { R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('play').textContent = 'This browser cannot show 3D'; return; }
R.outputColorSpace = THREE.LinearSRGBColorSpace; R.autoClear = true;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .1, 260), street = new THREE.Group(); scene.add(sky, street);
let ratio = Math.min(devicePixelRatio || 1, 2), W = 1, H = 1;
function resize() {
  W = innerWidth || 1; H = innerHeight || 1; R.setPixelRatio(ratio); R.setSize(W, H, false);
  cam.aspect = W / H; cam.fov = clamp(2 * Math.atan(.36 / cam.aspect) * 57.3, 52, 76); cam.updateProjectionMatrix();
  U.uDot.value = Math.max(3.2, 4.2 * ratio); skyU.asp.value = cam.aspect;
}
addEventListener('resize', resize); resize();
$('view').addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); }); // phones drop the 3D view in the background; three.js rebuilds it

let hero; function dress() { if (hero) { scene.remove(hero.root); } hero = makeRunner(RUNNERS[save.runner]); scene.add(hero.root); }
dress();
const otters = [[-.75, 1, .3], [.2, 1.15, 0], [1, .9, .5]].map(([x, s, z]) => { const o = makeOtter(s); o.x = x; o.z = z; scene.add(o.g); return o; });
const blob = spawn('blob'), halo = spawn('halo'); scene.add(blob);
const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.15, 20, 14), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 n; void main(){ n=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 n; void main(){ float r=1.-abs(n.z); float h=step(.972,dot(n,normalize(vec3(-.5,.6,.55)))); gl_FragColor=vec4(mix(vec3(.45,.9,1.),vec3(1.),max(h,step(.8,r))),max(h*.9,smoothstep(.35,1.,r)*.9)+.1); }' }));
bubble.visible = false; scene.add(bubble);

function crowd(name, n) { const m = MAKE[name](new Model()).done(), a = [m.fill && new THREE.InstancedMesh(m.fill, toon, n), m.ink && new THREE.InstancedMesh(m.ink, inkMat, n)].filter(Boolean); a.forEach(q => { q.frustumCulled = false; q.count = 0; scene.add(q); }); return { n, set(i, mx) { a.forEach(q => q.setMatrixAt(i, mx)); }, count(c) { a.forEach(q => { q.count = c; q.instanceMatrix.needsUpdate = true; }); } }; }
const kuehs = crowd('kueh', 140), bits = crowd('bit', 70);

// ---------- run state ----------
let mode = 'title', t = 0, S, obs = [], coins = [], items = [], deco = [], dust = [], gen, packed = null, shake = 0, camP = new THREE.Vector3(), camL = new THREE.Vector3(), zoneShown = 0, pal = null;
const ZLEN = 420, zoneAt = d => ZONES[Math.floor(Math.max(0, d) / ZLEN) % ZONES.length];
function reset() {
  for (const a of [obs, items, deco]) { a.forEach(o => release(o.m)); a.length = 0; } coins.length = 0; dust.length = 0;
  S = { d: 0, speed: 13, lane: 0, from: 0, x: 0, y: 0, vy: 0, ground: true, slide: 0, wantJump: 0, wantSlide: false, kueh: 0, score: 0, pw: {}, grace: 0, stumble: 0, near: 2.6, bump: 0, dead: 0, chain: 0, chainT: 0, land: 0, mile: 1, why: '', spin: 0, crashY: 0 };
  gen = { path: [], d: save.taught ? 34 : 30, safe: 0, busy: [0, 0, 0], clear: [0, 0, 0], power: 130, lastPw: '', teach: save.taught ? 3 : 0, side: [-14, -14], prop: [-6, -2], road: -20, bridge: ZLEN, runs: 0 };
  zoneShown = 0; pal = null; fill();
}
const put = (list, name, x, d, extra) => { const m = spawn(name); street.add(m); const o = { m, x, d, y: 0, len: 0, ...extra }; list.push(o); return o; };

// ---------- building the street ahead ----------
const TYPES = { barrier: ['low', .6], crate: ['low', 1], stools: ['low', .9], laundry: ['high', .6], gantry: ['high', .6], bus0: ['solid', 10], bus1: ['solid', 10], bus2: ['solid', 10], lorry0: ['solid', 7], lorry1: ['solid', 7], ramp: ['ramp', 5] };
const place = (name, l, d, mv) => put(obs, name, (l - 1) * LANE, d, { kind: TYPES[name][0], len: TYPES[name][1] / (mv ? 1.5 : 1), mv, hit: false });
const coin = (x, d, y) => coins.push({ x, d, y, got: false });
function line(l, a, b, y = .85) { for (let d = a; d <= b; d += 1.9) coin((l - 1) * LANE, d, y); }
function fill() {
  const far = S.d + 128;
  while (gen.road < far) { put(deco, 'road', 0, gen.road, { len: 20 }); gen.road += 20; }
  for (const s of [0, 1]) {
    while (gen.side[s] < far) { const z = zoneAt(gen.side[s]), L = z.len, o = put(deco, pick(z.set.filter(n => n !== gen['last' + s])), s ? 6.35 : -6.35, gen.side[s] + L / 2, { len: L / 2 }); gen['last' + s] = o.m.userData.name; if (s) o.m.rotation.y = Math.PI; gen.side[s] += L; }
    while (gen.prop[s] < far) { const o = put(deco, pick(zoneAt(gen.prop[s]).prop), s ? 5.2 : -5.2, gen.prop[s], { len: 1 }); if (s) o.m.rotation.y = Math.PI; gen.prop[s] += rnd(8, 13); }
  }
  while (gen.bridge < far) { put(deco, 'bridge' + Math.floor(gen.bridge / ZLEN) % 4, 0, gen.bridge, { len: 2, y: 2.6 }); gen.bridge += ZLEN; }
  while (gen.d < far - 6) row();
}

// One row of the course. gen.safe is a lane that is never blocked, and it only ever moves one lane at a time.
function row() {
  const d = gen.d, sp = speedAt(d), hard = clamp(d / 2400, 0, 1), gap = Math.max(17, sp * lerp(1.32, 1.02, hard)), s = gen.safe;
  if (gen.teach < 3) {
    const k = gen.teach++;
    if (k === 0) { place('bus0', 1, d); line(0, d - 2, d + 9); line(2, d - 2, d + 9); gen.safe = 1; }
    if (k === 1) for (const l of [0, 1, 2]) place('crate', l, d);
    if (k === 2) for (const l of [0, 1, 2]) place('laundry', l, d);
    gen.busy = [d + 11, d + 11, d + 11]; gen.d += k ? 27 : 32; gen.safe = 1; return;
  }
  if (gen.runs++ === 0 && save.taught) gen.safe = 1;
  const opts = [s - 1, s, s, s + 1].filter(l => l >= 0 && l < 3 && gen.busy[l] < d + gap * .3), next = opts.length ? pick(opts) : s;
  let roofed = false;
  for (let l = 0; l < 3; l++) {
    if (l === s || gen.busy[l] > d - 2 || gen.clear[l] > d) continue;
    const q = Math.random();
    if (l === next) { if (q < .3) { place(pick(['lorry0', 'lorry1']), l, d); gen.busy[l] = d + 7; } else if (q < .72) place(pick(['barrier', 'crate', 'stools', 'laundry', 'gantry']), l, d); }
    else if (q < .16 + .14 * hard && d > 160) { place('bus' + (Math.random() * 3 | 0), l, d, true); gen.busy[l] = d + 8; gen.clear[l] = d + 62; }
    else if (q < .42 && !roofed) { roofed = true; place('ramp', l, d); const n = 1 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) place(pick(['lorry0', 'lorry1']), l, d + 5 + i * 7.15); gen.busy[l] = d + 6 + n * 7.15; for (let i = 0; i < 3; i++) coin((l - 1) * LANE, d + 1.2 + i * 1.5, .85 + (1.2 + i * 1.5) * .6); line(l, d + 6, d + 4 + n * 7.15, ROOF + .85); }
    else if (q < .66 + .15 * hard) { const n = pick(['bus0', 'bus1', 'bus2', 'lorry0', 'lorry1']); place(n, l, d); gen.busy[l] = d + TYPES[n][1]; }
    else if (q < .9) place(pick(['barrier', 'crate', 'stools', 'laundry', 'gantry']), l, d);
  }
  let low = false;
  if (Math.random() < .24 + .42 * hard && gen.clear[s] <= d) { const n = pick(['barrier', 'crate', 'stools', 'laundry', 'gantry']); low = TYPES[n][0] === 'low'; place(n, s, d); }
  if (Math.random() < .72) {
    if (low) { const T = .62 * sp; for (let i = 0; i <= 6; i++) { const u = i / 6; coin((s - 1) * LANE, d + .4 + (u - .5) * T, .85 + 2.1 * 4 * u * (1 - u)); } }
    else line(s, d - gap * .28, d + gap * .28, .85);
    if (next !== s) line(next, d + gap * .62, d + gap * .8);
  }
  if (d > gen.power) {
    const n = pick(Object.keys(POWER).filter(k => k !== gen.lastPw)); gen.lastPw = n; gen.power = d + rnd(150, 230);
    put(items, n, (next - 1) * LANE, d + gap * .7, { kind: n, y: 1.15 });
    coins = coins.filter(c => !(Math.abs(c.d - d - gap * .7) < 1.6 && c.x === (next - 1) * LANE));
  }
  gen.path.push([d, s]); gen.safe = next; gen.d += gap;
}
const speedAt = d => 13 + 15 * (1 - Math.exp(-d / 2300));

// ---------- moves ----------
function move(dir) { if (mode !== 'run') return; const l = clamp(S.lane + dir, -1, 1); if (l === S.lane) return; S.from = S.lane; S.lane = l; S.spin = dir; Sound.lane(); }
function jump() { if (mode === 'run' && !S.pw.jet) S.wantJump = .16; }
function duck() { if (mode !== 'run' || S.pw.jet) return; if (S.ground) { S.slide = .66; Sound.slide(); } else { S.vy = Math.min(S.vy, -27); S.wantSlide = true; } }

function give(n) {
  S.pw[n] = POWER[n].time; Sound.power(); say(POWER[n].say); drawPowers();
  if (n === 'jet') { S.slide = 0; S.wantSlide = false; const v = S.speed, from = S.d + 16, end = S.d + v * (POWER.jet.time - .6); let l = S.lane; for (let d = from; d < end; d += 1.9) { if (Math.random() < .13) l = clamp(l + pick([-1, 1]), -1, 1); coin(l * LANE, d, 12.45); } }
}
function end(n) { delete S.pw[n]; drawPowers(); if (n === 'jet') { S.grace = 1.5; S.vy = 0; S.ground = false; } }

function knock(o) {
  o.hit = true;
  if (o.kind === 'solid' || o.kind === 'ramp') { S.y = ROOF + .05; S.vy = 7; S.ground = false; }
  else { o.fly = { x: rnd(-7, 7), y: rnd(9, 13), r: rnd(-9, 9) }; }
  pop(pick(['Boing!', 'Bam!', 'Pow!']), '#28bfd6', 50, 50); Sound.burst(); shake = .3;
}
function hitBy(o, side) {
  if (o.hit && o.kind !== 'solid' && o.kind !== 'ramp') return;
  if (S.grace > 0) return knock(o);
  if (S.pw.shield) { end('shield'); S.grace = 1.3; return knock(o); }
  if (side) {
    if (S.bump > 0) return;
    S.bump = .4; [S.lane, S.from] = [S.from, S.lane]; Sound.bump(); shake = .25; buzz(40);
    if (S.stumble > 0) return crash('The otters caught you. They have your curry puff.', 'Kena caught!');
    S.stumble = 5; pop('Oi!', '#ffc928', 50, 46); if (o.kind === 'low' || o.kind === 'high') { o.hit = true; o.fly = { x: S.x > o.x ? -6 : 6, y: 8, r: 6 }; } return;
  }
  crash({ low: 'You ran straight into that. Swipe up to jump.', high: 'Too tall for that one. Swipe down to slide.', solid: o.mv ? 'That bus did not stop for you.' : 'You ran into a parked vehicle.', ramp: 'You clipped the ramp.' }[touch || o.kind === 'solid' || o.kind === 'ramp' ? o.kind : o.kind + 'k'] || { lowk: 'You ran straight into that. Press up to jump.', highk: 'Too tall for that one. Press down to slide.' }[o.kind + 'k'], 'Alamak!');
}
const buzz = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };
function crash(why, head) {
  if (mode !== 'run') return; mode = 'crash'; S.dead = 0; S.why = why; S.head = head; S.vy = 6; S.crashY = S.y; shake = .8; buzz([70, 40, 120]);
  Sound.stop(); Sound.crash(); pop('Pow!', '#ef3b2f', 50, 48, true); $('fx').className = ''; $('tip').hidden = true;
}

// ---------- one step of the run ----------
function step(rt) {
  const slow = S.pw.slow ? .56 : 1, dt = rt * slow;
  S.speed = speedAt(S.d) * (S.pw.jet ? 1.25 : 1); const go = S.speed * dt; S.d += go; S.score += go * 5;
  for (const k in S.pw) if ((S.pw[k] -= rt) <= 0) end(k);
  for (const k of ['grace', 'stumble', 'bump', 'wantJump', 'chainT']) S[k] = Math.max(0, S[k] - rt);
  if (!S.chainT) S.chain = 0;
  const tx = S.lane * LANE, dx = clamp(tx - S.x, -19 * rt, 19 * rt); S.x += dx; if (Math.abs(tx - S.x) < .01) S.from = S.lane;

  // what is under and in front of us
  let floor = 0;
  if (!S.pw.jet) for (const o of obs) {
    const u = S.d - o.d, off = Math.abs(S.x - o.x);
    if (u < -.3 || u > o.len + .25) continue;
    const sliding = Math.abs(tx - S.x) > .25 && Math.abs(o.x - tx) < Math.abs(o.x - S.from * LANE);
    if (o.kind === 'solid' || o.kind === 'ramp') {
      if (off > 1.3) continue;
      const h = o.kind === 'ramp' ? ROOF * clamp(u / o.len, 0, 1) : ROOF;
      if (S.y >= h - (o.kind === 'ramp' ? 1.3 : .75)) floor = Math.max(floor, h);
      else if (S.bump > 0 && sliding === false && u > 1) continue;
      else { hitBy(o, sliding && u > .7); if (mode !== 'run') return; if (S.y > 2.9) floor = ROOF; }
    } else if (!o.hit && off < 1.35) {
      if (o.kind === 'low' ? S.y < .62 : (S.slide <= 0 || S.y > .5) && S.y < 2.85 && S.y > -.1) { hitBy(o, sliding && off > .75); if (mode !== 'run') return; }
    }
  }
  if (S.pw.jet) { S.y = lerp(S.y, 11.6, 1 - Math.exp(-5 * rt)); S.ground = false; }
  else {
    if (S.ground && floor < S.y - .25) S.ground = false;
    if (S.ground) S.y = floor;
    if (S.ground && S.wantJump > 0) { S.vy = 13.6; S.ground = false; S.slide = 0; S.wantJump = 0; Sound.jump(); puffs(4); }
    if (!S.ground) {
      S.vy -= (S.vy < 0 && S.y > 5 ? 26 : 44) * dt; S.y += S.vy * dt;
      if (S.y <= floor && S.vy <= 0) { S.y = floor; S.vy = 0; S.ground = true; S.land = .16; puffs(3); if (S.wantSlide) { S.slide = .6; S.wantSlide = false; Sound.slide(); } }
    }
  }
  S.slide = Math.max(0, S.slide - dt); S.land = Math.max(0, S.land - dt);

  // kueh and power-ups
  for (const c of coins) {
    if (c.got) continue; const u = c.d - S.d;
    if (S.pw.magnet && u < 17 && u > -3) { const k = 1 - Math.exp(-9 * rt); c.x += (S.x - c.x) * k; c.y += (S.y + .9 - c.y) * k; c.d += (S.d - c.d) * k * .6; }
    if (Math.abs(c.d - S.d) < .95 && Math.abs(c.x - S.x) < .95 && Math.abs(c.y - S.y - .85) < 1.15) {
      c.got = true; S.kueh++; S.score += 25; S.chainT = .8; Sound.kueh(S.chain++); for (let i = 0; i < 3; i++) bit(c.x, c.y, rnd(-4, 4), rnd(1, 6), rnd(-3, 1), .35);
      if (S.chain === 16) { pop('Shiok!', '#ff5b8d', 50, 22); }
    }
  }
  for (const o of items) if (!o.hit && Math.abs(o.d - S.d) < 1.1 && Math.abs(o.x - S.x) < 1.1 && Math.abs(o.y - S.y - .8) < 1.7) { o.hit = true; o.m.visible = false; give(o.kind); for (let i = 0; i < 12; i++) bit(o.x, o.y, rnd(-7, 7), rnd(0, 9), rnd(-4, 4), .6); }
  if (S.d > S.mile * 1000) { pop(S.mile * 1000 + ' m!', '#7fc43a', 50, 20); S.mile++; }
  const z = Math.floor(S.d / ZLEN); if (z !== zoneShown) { zoneShown = z; say('Meanwhile, at ' + ZONES[z % 4].name + '…'); }
  teach();
  const keep = o => { if (o.d + o.len > S.d - 13) return true; release(o.m); return false; };
  obs = obs.filter(keep); items = items.filter(keep); deco = deco.filter(keep); coins = coins.filter(c => !c.got && c.d > S.d - 6); fill();
}
function bit(x, y, vx, vy, vz, life) { if (dust.length < 70) dust.push({ x, y, z: 0, vx, vy, vz, life, max: life }); }
function puffs(n) { for (let i = 0; i < n; i++) bit(S.x + rnd(-.3, .3), S.y + .1, rnd(-2, 2), rnd(1, 3), rnd(2, 5), .35); }

let taughtStep = -1;
function teach() {
  if (save.taught) return; const d = S.d, k = d < 6 ? -1 : d < 30 ? 0 : d < 41 ? -1 : d < 62 ? 1 : d < 67 ? -1 : d < 89 ? 2 : d < 93 ? -1 : 9;
  if (k === taughtStep) return; taughtStep = k; const e = $('tip');
  if (k === 9) { save.taught = true; store(); say('Steady. The otters are on their own time now'); }
  e.hidden = k < 0 || k === 9; if (!e.hidden) e.textContent = (touch ? ['Swipe left or right', 'Swipe up to jump', 'Swipe down to slide'] : ['Left or right arrow to dodge', 'Up arrow to jump', 'Down arrow to slide'])[k];
}

// ---------- drawing ----------
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), K = new THREE.Vector3(), tmp = new THREE.Color();
function colours() {
  const z = ZONES[Math.floor(S.d / ZLEN) % 4], first = !pal; if (first) pal = {}; const k = first ? 1 : .018;
  for (const [key, c] of [['a', skyU.a.value], ['b', skyU.b.value], ['f', U.uFog.value], ['far', skyU.far.value], ['tint', U.uTint.value], ['shade', U.uShade.value]]) c.lerp(tmp.set(z[key]), k);
  skyU.night.value = lerp(skyU.night.value, z.night, k);
}
function pose(rt) {
  const h = hero, run = mode === 'run' || mode === 'count', ph = S.d * .62, s = Math.sin(ph), k = 1 - Math.exp(-18 * rt), set = (o, a, v) => { o.rotation[a] = lerp(o.rotation[a], v, k); };
  h.root.position.set(S.x, S.y, 0); h.jet.visible = !!S.pw.jet; h.puff.visible = mode !== 'crash' && mode !== 'over';
  let y = .72, a = [0, 0, 0, 0], lean = 0, yaw = 0, roll = 0, tilt = 0;
  if (mode === 'title') { y = .72 + Math.sin(t * 3) * .02; a = [.15, -2.5 + Math.sin(t * 9) * .12, .06, -.06]; yaw = Math.PI - .35 + Math.sin(t * .8) * .15; tilt = Math.sin(t * 1.5) * .08; h.aR.rotation.z = lerp(h.aR.rotation.z, .5 + Math.sin(t * 9) * .3, k); }
  else if (mode === 'crash' || mode === 'over') { lean = 1.25; y = .38; a = [-2.6, -2.4, -.5, -.2]; }
  else {
    h.aR.rotation.z = lerp(h.aR.rotation.z, 0, k); roll = clamp((S.x - S.lane * LANE) * .22, -.45, .45); yaw = (S.x - S.lane * LANE) * .28;
    if (S.pw.jet) { lean = -.95; y = .8; a = [-.5 + s * .1, -.5 - s * .1, .25 + Math.sin(t * 7) * .15, .1 - Math.sin(t * 7) * .15]; h.fl.forEach((f, i) => f.scale.set(1, .8 + Math.random() * .6, 1)); }
    else if (S.slide > 0) { lean = 1.12; y = .3; a = [-2.3, .7, 1.5, 1.15]; tilt = -.7; }
    else if (!S.ground) { lean = -.12; y = .78; a = [-2.3, 1.1, 1.35, -.7]; }
    else { lean = -.2; y = .7 + Math.abs(Math.cos(ph)) * .1 - S.land * .9; a = [s * 1.15, -s * 1.15, -s * 1.1, s * 1.1]; }
  }
  h.hips.position.y = lerp(h.hips.position.y, y, k); set(h.hips, 'x', lean); set(h.hips, 'z', roll); set(h.aL, 'x', a[0]); set(h.aR, 'x', a[1]); set(h.lL, 'x', a[2]); set(h.lR, 'x', a[3]); set(h.head, 'x', tilt); h.root.rotation.y = lerp(h.root.rotation.y, yaw, 1 - Math.exp(-9 * rt));
  h.root.visible = !(S.grace > 0 && run && Math.floor(t * 14) % 2);
  bubble.visible = !!S.pw.shield && (S.pw.shield > 3 || Math.floor(t * 8) % 2 === 0); bubble.position.set(S.x, S.y + .85, 0); bubble.scale.setScalar(1 + Math.sin(t * 5) * .03);
  let fl = 0; if (run) for (const o of obs) if ((o.kind === 'solid' || o.kind === 'ramp') && S.d > o.d && S.d < o.d + o.len && Math.abs(S.x - o.x) < 1.2 && S.y > 1) fl = Math.max(fl, o.kind === 'ramp' ? ROOF * (S.d - o.d) / o.len : ROOF);
  blob.position.set(S.x, fl + .035, 0); blob.scale.setScalar(clamp(1.1 - (S.y - fl) * .1, .4, 1.1)); blob.visible = S.y - fl > -.1;
  // otters
  const want = mode === 'title' ? 1.5 : mode === 'crash' || mode === 'over' ? 1 : S.stumble > 0 ? 2.2 : S.d < 45 ? 2.5 : 9.5; S.near = lerp(S.near, want, 1 - Math.exp(-(want < S.near ? 4 : 1.3) * rt));
  otters.forEach((o, i) => {
    const p = t * 15 + i * 2, title = mode === 'title', down = mode === 'crash' || mode === 'over';
    if (title) { o.g.position.set([-1.5, 1.45, 2.3][i], 0, [-.7, -.4, -1.3][i]); o.g.rotation.y = Math.PI + [-.35, .4, .5][i]; o.head.rotation.x = Math.sin(t * 2 + i) * .12; o.head.rotation.z = Math.sin(t * 1.3 + i * 2) * .2; o.legs.forEach(l => l.rotation.x = 0); }
    else if (down) { const a = i * 2.1 + .5; o.g.position.set(S.x + Math.cos(a) * 1.25, Math.abs(Math.sin(t * 7 + i)) * .35, S.near - 1 + Math.sin(a) * 1.15 + .3); o.g.rotation.y = Math.atan2(Math.cos(a), Math.sin(a)); o.legs.forEach((l, j) => l.rotation.x = Math.sin(p + j) * .5); }
    else { o.g.position.set(lerp(o.g.position.x, S.x * .8 + o.x * .95, 1 - Math.exp(-5 * rt)), Math.abs(Math.sin(p * .5)) * .22, S.near + o.z); o.g.rotation.y = 0; o.head.rotation.x = Math.sin(p) * .1; o.head.rotation.z = 0; o.legs.forEach((l, j) => l.rotation.x = Math.sin(p + (j % 3 ? Math.PI : 0)) * .9); }
    o.tail.rotation.y = Math.sin(t * 6 + i) * .35; o.g.visible = o.g.position.z < 7.2;
  });
}
function draw(rt) {
  t += rt; colours(); pose(rt); skyU.t.value = calm ? 0 : t; U.uBend.value.x = calm ? 0 : Math.sin(S.d * .0042) * .0011;
  for (const o of deco) o.m.position.set(o.x, o.y, S.d - o.d);
  for (const o of obs) {
    const ahead = o.d - S.d, z = -(ahead + (o.mv ? .5 * Math.min(90, ahead) : 0));
    if (o.fly && mode !== 'pause') { o.fly.y -= 30 * rt; o.m.position.x += o.fly.x * rt; o.m.position.y = Math.max(-3, o.m.position.y + o.fly.y * rt); o.m.position.z = z - 2; o.m.rotation.z += o.fly.r * rt; }
    else if (o.kind === 'high' && ahead < -1.4) o.m.visible = false; // passed: keep it out of the camera's way
    else o.m.position.set(o.x, o.mv ? Math.abs(Math.sin(t * 20)) * .03 : 0, z);
  }
  let near = null; for (const o of items) { o.m.position.set(o.x, o.y + Math.sin(t * 4) * .12, S.d - o.d); o.m.rotation.y = Math.sin(t * 2) * .5; o.m.scale.setScalar(1.35); if (!o.hit && (!near || o.d < near.d)) near = o; }
  if (near) { if (!halo.parent) scene.add(halo); halo.visible = true; halo.position.copy(near.m.position); halo.position.z -= .3; halo.rotation.z = t * 1.4; } else halo.visible = false;
  let n = 0; for (const c of coins) { if (c.got || n >= 140 || c.d - S.d > 105) continue; E.set(0, t * 3 + c.d * .25, .12); M.compose(P.set(c.x, c.y + Math.sin(t * 4 + c.d) * .05, S.d - c.d), Q.setFromEuler(E), K.setScalar(1.15)); kuehs.set(n++, M); } kuehs.count(n);
  n = 0; const go = mode === 'run' ? S.speed * .5 : 0; dust = dust.filter(b => (b.life -= rt) > 0);
  for (const b of dust) { b.vy -= 12 * rt; b.x += b.vx * rt; b.y += b.vy * rt; b.z += (b.vz + go) * rt; E.set(b.life * 9, b.life * 7, 0); M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E), K.setScalar(.35 + b.life / b.max)); bits.set(n++, M); } bits.count(n);

  // camera
  const wide = cam.aspect > 1.1, short = wide && H < 481, k = 1 - Math.exp(-(mode === 'title' ? 5 : 6) * rt);
  let px, py, pz, lx, ly, lz;
  if (mode === 'title') { const s = wide && !short ? -1.7 : 0, back = wide ? 5 : 6.2; px = s + .1; py = wide ? 1.9 : 1.6; pz = back; lx = s; ly = wide ? 1.3 : .75; lz = 0; }
  else if (mode === 'crash' || mode === 'over') { px = S.x * .8 + .8; py = 3 + S.y * .8; pz = 6.6; lx = S.x; ly = S.y + (mode === 'over' && !wide ? -1 : .8); lz = -1; }
  else { const jet = S.pw.jet ? .7 : 0; px = S.x * .72; py = (wide ? 4.3 : 5) + S.y * .72 + jet; pz = wide ? 6.4 : 7.4; lx = S.x * .62; ly = 1.1 + S.y * .72; lz = -6.5; }
  if (camP.lengthSq() === 0 || rt > .5) { camP.set(px, py, pz); camL.set(lx, ly, lz); }
  camP.lerp(P.set(px, py, pz), k); camP.x = lerp(camP.x, px, .1); camL.lerp(P.set(lx, ly, lz), k);
  shake = Math.max(0, shake - rt * 1.6); const j = calm ? 0 : shake * shake * .5; cam.position.set(camP.x + rnd(-j, j), camP.y + rnd(-j, j), camP.z); cam.lookAt(camL);
  P.set(cam.position.x, cam.position.y - 9, cam.position.z - 100).project(cam); skyU.hz.value = P.y;
  if (!R.getContext().isContextLost()) R.render(scene, cam);
}

// ---------- comic pop-ups and HUD ----------
function pop(txt, col, x, y, big) {
  const e = document.createElement('div'); e.className = 'pop' + (big ? ' big' : ''); e.style.left = x + '%'; e.style.top = y + '%'; let p = '';
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, r = i % 2 ? .68 + (i % 3) * .05 : .94 + (i % 5) * .015; p += `${(105 + Math.cos(a) * 104 * r).toFixed(1)},${(75 + Math.sin(a) * 74 * r).toFixed(1)} `; }
  e.innerHTML = `<svg viewBox="0 0 210 150" width="100%" height="100%" style="overflow:visible"><polygon points="${p}" fill="#1b1233" transform="translate(6 7)"/><polygon points="${p}" fill="${col}" stroke="#1b1233" stroke-width="5" stroke-linejoin="round"/><text x="105" y="90" text-anchor="middle" font-family="'Dela Gothic One','Arial Black',sans-serif" font-size="${Math.min(42, 230 / txt.length)}" fill="#fffaf0" stroke="#1b1233" stroke-width="9" stroke-linejoin="round" paint-order="stroke">${txt}</text></svg>`;
  $('fx').append(e); setTimeout(() => e.remove(), big ? 1500 : 760);
}
let sayT; function say(s) { const e = $('say'); e.textContent = s; e.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => e.hidden = true, 2300); }
function drawPowers() { $('pw').innerHTML = Object.keys(S.pw).map(k => `<div><svg><use href="#${k}"/></svg><span><b>${POWER[k].name}</b><i id="b-${k}"></i></span></div>`).join(''); $('fx').className = S.pw.slow ? 'slow' : ''; Sound.rate(S.pw.slow ? .7 : 1); }
let lastS = -1, lastK = -1;
function hud() { const s = Math.floor(S.score); if (s !== lastS) $('score').textContent = (lastS = s).toLocaleString('en-GB'); if (S.kueh !== lastK) $('hkn').textContent = lastK = S.kueh; for (const k in S.pw) { const e = $('b-' + k); if (e) e.style.transform = `scaleX(${clamp(S.pw[k] / POWER[k].time, 0, 1)})`; } }

// ---------- screens ----------
const show = id => { for (const k of ['title', 'over', 'paused']) $(k).hidden = k !== id; $('hud').hidden = id === 'title' || id === 'over'; };
function menus() {
  $('runners').innerHTML = RUNNERS.map((r, i) => `<button data-r="${i}" style="--c:${r.c}" aria-pressed="${i === save.runner}">${r.name}</button>`).join('');
  if (packed && save.kueh < POWER[packed].cost) packed = null;
  document.querySelectorAll('.snack').forEach(e => e.innerHTML = Object.entries(POWER).map(([k, p]) => `<button data-p="${k}" aria-pressed="${packed === k}" ${save.kueh < p.cost ? 'disabled' : ''} aria-label="${p.name}: ${p.does}. Costs ${p.cost} kueh" title="${p.does}"><svg><use href="#${k}"/></svg>${p.name.split(' ').pop().replace(/^./, c => c.toUpperCase())}<small>${p.cost}</small></button>`).join(''));
  document.querySelectorAll('.bank').forEach(e => e.textContent = save.kueh);
}
document.addEventListener('click', e => {
  const r = e.target.closest('[data-r]'), p = e.target.closest('[data-p]');
  if (r) { save.runner = +r.dataset.r; store(); dress(); hero.root.rotation.y = 0; menus(); $('runners').children[save.runner].focus({ preventScroll: true }); }
  if (p && !p.disabled) { packed = packed === p.dataset.p ? null : p.dataset.p; menus(); }
});
function begin() {
  Sound.init(); reset(); taughtStep = -1; lastS = lastK = -1; $('tip').hidden = true; $('say').hidden = true; $('fx').innerHTML = ''; show('run'); mode = 'run'; Sound.start(); Sound.rate(1); drawPowers();
  if (packed) { save.kueh -= POWER[packed].cost; store(); const n = packed; packed = null; give(n); } else say('Meanwhile, at Kampong Kueh…');
  if (document.activeElement) document.activeElement.blur();
}
function finish() {
  mode = 'over'; const s = Math.floor(S.score), best = s > save.best; save.kueh += S.kueh; if (best) save.best = s; store(); menus();
  $('oh').textContent = S.head; $('why').textContent = S.why; $('tot').textContent = s.toLocaleString('en-GB'); $('newb').hidden = !best; $('fd').textContent = Math.floor(S.d).toLocaleString('en-GB'); $('fk').textContent = S.kueh; $('fb').textContent = save.best.toLocaleString('en-GB'); show('over');
}
function pause() { if (mode !== 'run' && mode !== 'count') return; mode = 'pause'; clearInterval(cnt); $('count').hidden = true; Sound.hold(); show('paused'); $('bpause').blur(); }
let cnt; function resume() {
  if (mode !== 'pause') return; mode = 'count'; show('run'); let n = 3; const e = $('count'); e.hidden = false; e.textContent = n; Sound.init(); Sound.beep();
  cnt = setInterval(() => { if (--n) { e.textContent = n; Sound.beep(); } else { clearInterval(cnt); e.hidden = true; mode = 'run'; Sound.beep(1); Sound.start(); } }, 600);
}
function home() { mode = 'title'; reset(); show('title'); menus(); camP.set(0, 0, 0); hero.root.rotation.y = Math.PI; $('fx').className = ''; }
const sound = () => { Sound.set(save.sound); $('waves').style.display = save.sound ? '' : 'none'; $('bsound').setAttribute('aria-label', save.sound ? 'Turn sound off' : 'Turn sound on'); };
$('play').onclick = $('again').onclick = begin; $('home').onclick = home; $('bpause').onclick = pause; $('resume').onclick = resume; $('quit').onclick = () => { S.head = 'Run ended'; S.why = 'Your kueh is safely banked.'; Sound.stop(); finish(); };
$('bsound').onclick = () => { save.sound = !save.sound; store(); sound(); $('bsound').blur(); };

// ---------- input: a swipe counts as soon as it is clear, and one touch can hold several ----------
let from = null; const view = $('view');
view.addEventListener('pointerdown', e => { from = { x: e.clientX, y: e.clientY, id: e.pointerId, last: '' }; try { view.setPointerCapture(e.pointerId); } catch (x) {} });
view.addEventListener('pointermove', e => {
  if (!from || e.pointerId !== from.id) return; const dx = e.clientX - from.x, dy = e.clientY - from.y, need = clamp(Math.min(W, H) * .06, 20, 34);
  if (Math.max(Math.abs(dx), Math.abs(dy)) < need) return;
  const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'); from.x = e.clientX; from.y = e.clientY;
  if (dir === from.last && e.timeStamp - from.t < 130) { from.t = e.timeStamp; return; } from.last = dir; from.t = e.timeStamp;
  ({ R: () => move(1), L: () => move(-1), U: jump, D: duck })[dir]();
});
for (const n of ['pointerup', 'pointercancel']) view.addEventListener(n, () => from = null);
document.addEventListener('touchmove', e => { if (!e.target.closest('.sheet')) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(), f = { arrowleft: () => move(-1), a: () => move(-1), arrowright: () => move(1), d: () => move(1), arrowup: jump, w: jump, ' ': jump, arrowdown: duck, s: duck, p: pause, escape: pause }[k];
  if (mode === 'run' && f) { e.preventDefault(); if (!e.repeat) f(); }
  else if (mode === 'pause' && (k === 'p' || k === 'escape')) resume();
  else if (k === 'enter' && e.target === document.body && !e.repeat) { if (mode === 'title' || mode === 'over') begin(); else if (mode === 'pause') resume(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); addEventListener('blur', () => { if (mode === 'run') pause(); });

// ---------- clock ----------
function tick(rt) {
  if (mode === 'run') { const n = Math.ceil(rt / .0125); for (let i = 0; i < n && mode === 'run'; i++) step(rt / n); hud(); }
  else if (mode === 'crash') { S.dead += rt; S.vy -= 24 * rt; S.y = Math.max(S.crashY > 2.5 ? ROOF : 0, S.y + S.vy * rt); if (S.dead > 1.45) finish(); }
}
let last = 0, slowN = 0, frames = 0, live = true;
function frame(now) {
  if (!live) return; requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; const rt = clamp(raw, 0, .05); tick(rt); draw(mode === 'pause' ? 0 : rt);
  if (mode === 'run' && raw < .2 && ++frames) { slowN += raw > .023; if (frames >= 90) { if (slowN > 45 && ratio > .9) { ratio = Math.max(.85, ratio * .78); resize(); } frames = slowN = 0; } }
}
function boot() { reset(); menus(); sound(); show('title'); hero.root.rotation.y = Math.PI; $('play').disabled = false; $('play').textContent = 'Run!'; requestAnimationFrame(frame); }
boot();
// A handle for testing: stop the clock, step it by hand, look inside.
window.siam = { stop() { live = false; }, tick(rt, d = true) { tick(rt); if (d) draw(rt); }, draw, begin, give, move, jump, duck, get S() { return S; }, get obs() { return obs; }, get items() { return items; }, get mode() { return mode; }, get path() { return gen.path; }, dbg() { return [camP.toArray(), camL.toArray(), skyU.hz.value, hero.root.position.toArray()]; }, save, R };
})();
