// World: comic-book shader, a small box/cylinder modeller, and every model in the game.
// Models are built from simple parts, merged into one geometry, and drawn twice: colour, then ink outline.
if (window.THREE) THREE.ColorManagement.enabled = false;

const LANE = 2.3, ROOF = 3;
const U = {
  uBend: { value: new THREE.Vector2(0, 0.0011) },
  uFog: { value: new THREE.Color('#fff1c9') },
  uTint: { value: new THREE.Color('#ffffff') },
  uShade: { value: new THREE.Color('#8f83c9') },
  uDot: { value: 5 },
  uMap: { value: null }
};

const BEND = `
uniform vec2 uBend; varying float vDepth;
vec4 bend(vec4 w){ float z=min(0.,w.z); vDepth=-w.z; w.x+=z*z*uBend.x; w.y-=z*z*uBend.y; return w; }
mat4 model(){
#ifdef USE_INSTANCING
  return modelMatrix*instanceMatrix;
#else
  return modelMatrix;
#endif
}`;

// Three flat tones; the middle one is printed as halftone dots.
const toon = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: `attribute vec3 aCol; varying vec3 vCol,vN; ${BEND}
    void main(){ mat4 m=model(); vCol=aCol; vN=normalize(mat3(m)*normal); gl_Position=projectionMatrix*viewMatrix*bend(m*vec4(position,1.)); }`,
  fragmentShader: `varying vec3 vCol,vN; varying float vDepth; uniform vec3 uFog,uTint,uShade; uniform float uDot;
    void main(){
      vec3 c=vCol;
      if(c.r>=2.){ c-=2.; }
      else {
        float l=dot(normalize(vN),normalize(vec3(-.45,.8,.5)));
        vec2 p=mat2(.707,-.707,.707,.707)*gl_FragCoord.xy/uDot; p=fract(p)-.5;
        float dots=step(length(p),mix(.12,.62,smoothstep(.5,-.05,l)));
        float s=l>.42?0.:(l<-.1?1.:dots*.8);
        c=mix(c,c*uShade*1.12,s)*uTint;
      }
      gl_FragColor=vec4(mix(c,uFog,smoothstep(58.,125.,vDepth)),1.);
    }`
});
const inkMat = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.BackSide,
  vertexShader: `attribute vec3 aOut; ${BEND}
    void main(){ mat4 m=model(); vec4 w=m*vec4(position,1.); float d=distance(cameraPosition,w.xyz);
      w.xyz+=mat3(m)*aOut*clamp(d*.0036,.016,.13); gl_Position=projectionMatrix*viewMatrix*bend(w); }`,
  fragmentShader: `varying float vDepth; uniform vec3 uFog;
    void main(){ gl_FragColor=vec4(mix(vec3(.105,.07,.2),uFog,smoothstep(45.,115.,vDepth)),1.); }`
});
const signMat = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vUv; ${BEND} void main(){ vUv=uv; gl_Position=projectionMatrix*viewMatrix*bend(model()*vec4(position,1.)); }`,
  fragmentShader: `varying vec2 vUv; varying float vDepth; uniform sampler2D uMap; uniform vec3 uFog;
    void main(){ gl_FragColor=vec4(mix(texture2D(uMap,vUv).rgb,uFog,smoothstep(58.,125.,vDepth)),1.); }`
});

// Painted signs, one texture for all of them.
const SIGNS = [
  ['KOPI', '#ef3b2f', '#fff'], ['DURIAN', '#7fc43a', '#1b1233'], ['PRATA', '#ffc928', '#1b1233'], ['LAKSA', '#ff7a1f', '#fff'],
  ['SATAY', '#7a2fd0', '#fff'], ['CHENDOL', '#0f9e7b', '#fff'], ['BLK 88', '#fffaf0', '#ef3b2f'], ['BLK 23', '#fffaf0', '#1577c9'],
  ['MAMA SHOP', '#1577c9', '#fff'], ['88 LEPAK', '#1b1233', '#ffc928'], ['LOW CLEARANCE', '#ffc928', '#1b1233'], ['KUEH', '#ff5b8d', '#fff'],
  ['Kampong Kueh', '#0b7a4b', '#fff'], ['Lepak Heights', '#0b7a4b', '#fff'], ['Glow Garden', '#0b7a4b', '#fff'], ['Shiok Street', '#0b7a4b', '#fff']
];
const signCanvas = document.createElement('canvas');
signCanvas.width = 1024; signCanvas.height = 512;
function paintSigns() {
  const g = signCanvas.getContext('2d');
  SIGNS.forEach(([t, bg, fg], i) => {
    const x = (i % 4) * 256, y = (i >> 2) * 128;
    g.fillStyle = bg; g.fillRect(x, y, 256, 128);
    g.strokeStyle = fg; g.lineWidth = 7; g.strokeRect(x + 11, y + 11, 234, 106);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let s = 74; do { g.font = `${s}px "Dela Gothic One","Arial Black",sans-serif`; s -= 2; } while (g.measureText(t).width > 208 && s > 12);
    g.fillText(t, x + 128, y + 68);
  });
  if (U.uMap.value) U.uMap.value.needsUpdate = true;
}
U.uMap.value = new THREE.CanvasTexture(signCanvas);
U.uMap.value.anisotropy = 4;
paintSigns();
if (document.fonts) document.fonts.load('40px "Dela Gothic One"').then(paintSigns, () => {});

// The modeller. o: {rx,ry,rz, ink:false = no outline, glow:true = ignores light}
class Model {
  constructor() { this.p = []; this.n = []; this.c = []; this.o = []; this.i = []; this.k = []; this.sp = []; this.su = []; this.si = []; }
  add(geo, x, y, z, col, o = {}) {
    if (o.rx || o.ry || o.rz) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)));
    geo.translate(x, y, z);
    const P = geo.attributes.position, N = geo.attributes.normal, base = this.p.length / 3, sum = {}, keys = [];
    const c = new THREE.Color(col), g = o.glow ? 2 : 0;
    for (let i = 0; i < P.count; i++) {
      const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 500)).join(); keys.push(k);
      const s = sum[k] || (sum[k] = new THREE.Vector3()); s.x += N.getX(i); s.y += N.getY(i); s.z += N.getZ(i);
      this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.c.push(c.r + g, c.g + g, c.b + g);
    }
    for (const k of keys) { const s = sum[k]; if (s.lengthSq() > 1e-6 && !s.done) { s.normalize(); s.done = 1; } this.o.push(s.x, s.y, s.z); }
    const ix = geo.index ? geo.index.array : [...Array(P.count).keys()];
    for (const v of ix) { this.i.push(v + base); if (o.ink !== false) this.k.push(v + base); }
    return this;
  }
  box(w, h, d, x, y, z, col, o) { return this.add(new THREE.BoxGeometry(w, h, d), x, y, z, col, o); }
  cyl(a, b, h, x, y, z, col, o = {}) { return this.add(new THREE.CylinderGeometry(a, b, h, o.seg || 10), x, y, z, col, o); }
  ball(r, x, y, z, col, o = {}) { const g = new THREE.SphereGeometry(r, o.seg || 10, o.seg2 || 7); if (o.s) g.scale(...o.s); return this.add(g, x, y, z, col, o); }
  ring(r, t, arc, x, y, z, col, o) { return this.add(new THREE.TorusGeometry(r, t, 7, 14, arc), x, y, z, col, o); }
  // A wedge rising away from the camera: the lorry ramp.
  wedge(w, h, len, col) {
    const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(len, 0); s.lineTo(len, h); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(-w / 2, 0, 0);
    return this.add(g, 0, 0, 0, col);
  }
  sign(i, w, h, x, y, z, ry = 0) {
    const g = new THREE.PlaneGeometry(w, h); g.rotateY(ry); g.translate(x, y, z);
    const b = this.sp.length / 3, u = (i % 4) / 4, v = 1 - (i >> 2) / 4;
    this.sp.push(...g.attributes.position.array); this.su.push(u, v, u + .25, v, u, v - .25, u + .25, v - .25);
    this.si.push(b, b + 2, b + 1, b + 2, b + 3, b + 1); return this;
  }
  done() {
    const f = (a, n) => new THREE.Float32BufferAttribute(a, n), at = { position: f(this.p, 3), normal: f(this.n, 3), aCol: f(this.c, 3), aOut: f(this.o, 3) };
    const mk = ix => { const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(ix); return g; };
    const r = { fill: mk(this.i), ink: this.k.length ? mk(this.k) : null, sign: null };
    if (this.si.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', f(this.sp, 3)); g.setAttribute('uv', f(this.su, 2)); g.setIndex(this.si); r.sign = g; }
    return r;
  }
}
function meshOf(m) {
  const g = new THREE.Group(), add = (geo, mat) => { if (geo) { const o = new THREE.Mesh(geo, mat); o.frustumCulled = false; g.add(o); } };
  add(m.fill, toon); add(m.ink, inkMat); add(m.sign, signMat); return g;
}

const MAKE = {}, BUILT = {}, POOL = {};
function spawn(name) {
  const p = POOL[name] || (POOL[name] = []); let g = p.pop();
  if (!g) { g = meshOf(BUILT[name] || (BUILT[name] = MAKE[name](new Model()).done())); g.userData.name = name; }
  g.visible = true; g.rotation.set(0, 0, 0); g.scale.setScalar(1); return g;
}
function release(g) { if (g.parent) g.parent.remove(g); POOL[g.userData.name].push(g); }

// ---------- street ----------
MAKE.road = m => {
  for (let i = 0; i < 5; i++) {
    const z = -2 - i * 4;
    m.box(7.3, .2, 4, 0, -.1, z, i % 2 ? '#6d6791' : '#69638d', { ink: false });
    for (const s of [-1, 1]) {
      m.box(.1, .02, 4, s * 3.25, .01, z, '#ffd23a', { ink: false }).box(.1, .02, 4, s * 3.42, .01, z, '#ffd23a', { ink: false });
      m.box(.1, .02, 1.7, s * 1.15, .01, z, '#fff7e6', { ink: false });
      m.box(.3, .34, 2, s * 3.8, .02, z - 1, '#2b2147', { ink: false }).box(.3, .34, 2, s * 3.8, .02, z + 1, '#fffaf0', { ink: false });
      m.box(4.6, .3, 3.95, s * 6.25, .02, z, i % 2 ? '#f3b791' : '#eba883', { ink: false });
      m.box(34, .2, 4, s * 23, -.1, z, '#86c95b', { ink: false });
    }
  }
  return m;
};
MAKE.bridge = m => {
  for (const s of [-1, 1]) {
    m.box(.7, 8.7, .9, s * 5.3, 1.7, 0, '#e8e2d4').box(1.5, .3, 2.6, s * 5.3, 6.1, 0, '#c9c2b2');
    for (let i = 0; i < 6; i++) m.ball(.42, s * (1 + i * .9), 6.35, 1.25, i % 2 ? '#ff4f9a' : '#5db63c', { ink: i % 2 > 0, seg: 6, seg2: 5 });
  }
  m.box(14, .9, 2.2, 0, 5.75, 0, '#f4efe2').box(14.4, .25, 2.9, 0, 8.3, 0, '#2aa67d');
  for (let i = -3; i <= 3; i++) m.box(.14, 2, .14, i * 2, 7.2, 1, '#fffaf0');
  return m;
};
for (let i = 0; i < 4; i++) MAKE['bridge' + i] = m => MAKE.bridge(m).sign(12 + i, 4.6, 1.7, 0, 5.75, 1.5);

// ---------- buildings: front faces +x, sits at x<0, centred on z ----------
const SHOP = [['#ff8fa3', '#0f8f8a', 0], ['#ffd45e', '#1577c9', 2], ['#7fdcd0', '#ef3b2f', 8], ['#b9a2f2', '#0f8f5a', 5], ['#fff1d6', '#d6357a', 11], ['#ff9d5c', '#33409e', 1]];
SHOP.forEach(([wall, trim, sg], v) => MAKE['shop' + v] = m => {
  m.box(6, 3.2, 7, -4.8, 1.6, 0, '#5b4a78').box(1.8, .5, 7, -.9, 3.35, 0, wall);
  for (const z of [-3.2, 0, 3.2]) m.box(.55, 3.2, .55, -.3, 1.6, z, '#fffaf0').box(.7, .4, .7, -.3, .2, z, trim, { ink: false }).box(.7, .28, .7, -.3, 3, z, trim, { ink: false });
  m.box(1, .9, 2.2, -1.5, .5, -1.6, '#ef8b3a').box(1, .8, 2.1, -1.5, .45, 1.6, trim);
  for (let i = 0; i < 6; i++) m.ball(.2, -1.2, 1.02, -2.3 + i * .29 + (i > 2 ? 2.3 : 0), ['#ffd23a', '#7fc43a', '#ef3b2f'][i % 3], { seg: 6, seg2: 4, ink: false });
  m.box(7.6, 4, 7, -3.8, 5.6, 0, wall).box(.35, .35, 7.2, .1, 3.75, 0, '#fffaf0').box(.45, .4, 7.2, .1, 7.5, 0, '#fffaf0');
  for (const z of [-2.15, 0, 2.15]) {
    m.box(.14, 2.4, 1.35, .06, 5.4, z, '#fffaf0').box(.16, 2, .95, .1, 5.35, z, '#4a3f78', { ink: false });
    m.box(.2, 2, .42, .16, 5.35, z - .42, trim).box(.2, 2, .42, .16, 5.35, z + .42, trim);
    m.cyl(.68, .68, .16, .06, 6.6, z, '#fffaf0', { rz: Math.PI / 2, seg: 12 }).cyl(.4, .4, .2, .1, 6.6, z, trim, { rz: Math.PI / 2, seg: 10, ink: false });
  }
  for (let i = 0; i < 5; i++) m.box(.1, .22, .5, .1, 4.1, -2.8 + i * 1.4, i % 2 ? trim : '#ffd23a', { ink: false });
  m.box(4.8, .3, 7.1, -1.9, 8.7, 0, '#e2603c', { rz: -.5 }).box(4.8, .3, 7.1, -5.9, 8.7, 0, '#e2603c', { rz: .5 }).box(5, 1.8, 6.6, -3.9, 8.2, 0, wall);
  m.box(1.5, .95, .16, .95, 4.6, 0, trim).sign(sg, 1.4, .85, .95, 4.6, .1).sign(sg, 1.4, .85, .95, 4.6, -.1, Math.PI);
  return m;
});
const HDB = [['#fff4df', '#ef3b2f', '#ffc928', 6], ['#eafaf7', '#1577c9', '#7fc43a', 7], ['#ffe6ea', '#7a2fd0', '#ff8a1f', 6]];
HDB.forEach(([wall, a, b, sg], v) => MAKE['hdb' + v] = m => {
  const L = 15, F = 9;
  m.box(6, 3, L - 3, -4.5, 1.5, 0, '#8d80b5');
  for (let i = 0; i < 5; i++) m.box(.8, 3, .8, -.6, 1.5, -6.6 + i * 3.3, i % 2 ? a : '#fffaf0');
  m.box(8, F * 2.5, L, -4, 3 + F * 1.25, 0, wall);
  for (let f = 0; f < F; f++) {
    const y = 3.2 + f * 2.5;
    m.box(.5, .95, L - 2.8, .2, y + .45, -1.2, f % 3 ? '#fffaf0' : b, { ink: f < 5 });
    m.box(.1, 1.2, L - 3, .03, y + 1.5, -1.2, '#5a5187', { ink: false });
    for (let k = 0; k < 4; k++) m.box(.12, 1.2, .8, .06, y + 1.5, -6.3 + k * 3 + (f % 2), k % 2 ? '#ffe28a' : '#7fd7e6', { ink: false });
    if (f && f < 6) { const z = -5 + (f * 5 + v * 3) % 9; m.box(2.2, .08, .08, 1.3, y + 1.1, z, '#c98d3f', { ink: false }); for (let k = 0; k < 3; k++) m.box(.5, .85, .06, .75 + k * .62, y + .68, z, ['#ff5b8d', '#28bfd6', '#ffc928', '#fff', '#7fc43a'][(f + k) % 5]); }
  }
  m.box(.3, F * 2.5, 1.7, .1, 3 + F * 1.25, 6.6, a).box(8.4, .7, L + .5, -4, 3.3 + F * 2.5, 0, a);
  for (const e of [-1, 1]) {
    m.box(5, 2.6, .2, -3.4, 9, e * (L / 2 + .06), a).sign(sg, 4.7, 2.35, -3.4, 9, e * (L / 2 + .2), e < 0 ? Math.PI : 0);
    for (let f = 0; f < 5; f++) m.box(7, .3, .1, -4, 13 + f * 2.2, e * (L / 2 + .02), f % 2 ? a : b, { ink: false });
  }
  return m;
});
['#c13bd6', '#ef3b7f', '#3f6df0'].forEach((c, v) => MAKE['tower' + v] = m => {
  const H = 13 + v * 2.5, x = -3.4;
  m.cyl(.75, 1.7, H, x, H / 2, 0, '#5a2f86', { seg: 9 });
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; m.box(.16, H, .16, x + Math.cos(a) * 1.25, H / 2, Math.sin(a) * 1.25, c, { ink: false, glow: true, rz: Math.cos(a) * .075, rx: -Math.sin(a) * .075 }); }
  for (let i = 0; i < 5; i++) m.ball(.9, x + Math.cos(i * 2) * 1.1, 1.6 + i * 1.9, Math.sin(i * 2) * 1.1, i % 2 ? '#38b86a' : '#1f9a78', { seg: 7, seg2: 5 });
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; m.box(4.8, .17, .17, x + Math.cos(a) * 2.4, H + 1.1, Math.sin(a) * 2.4, i % 2 ? c : '#ffd23a', { ink: false, glow: true, rz: .42, ry: -a }); }
  m.ring(4.4, .15, 6.284, x, H + 2.05, 0, c, { rx: Math.PI / 2, glow: true }).ring(2.6, .13, 6.284, x, H + 1.25, 0, '#ffd23a', { rx: Math.PI / 2, glow: true });
  return m;
});
[['#ef3b2f', 3, '#ffc928'], ['#0f9e7b', 4, '#ff5b8d'], ['#ffc928', 0, '#28bfd6']].forEach(([c, sg, u], v) => MAKE['hawk' + v] = m => {
  m.box(4, 3.4, 8, -4.4, 1.7, 0, '#fff1d6').box(1.2, 1.1, 7.4, -1.9, .55, 0, c).box(1.4, .14, 7.6, -1.9, 1.15, 0, '#fffaf0');
  for (let i = 0; i < 8; i++) m.box(2.6, .16, 1.02, -1.5, 3.5, -3.58 + i * 1.02, i % 2 ? '#fffaf0' : c, { rz: -.22 });
  m.box(4.4, 1.4, 8.2, -4.6, 4.2, 0, c).box(.12, .9, 7.4, -2.38, 2.4, 0, '#ffe9a8', { ink: false, glow: true });
  for (let i = 0; i < 4; i++) m.cyl(.3, .24, .4, -1.8, 1.42, -2.7 + i * 1.8, '#b8b4cf', { seg: 8 }).ball(.26, -1.8, 1.66, -2.7 + i * 1.8, ['#ff8a1f', '#7fc43a', '#ef3b2f', '#ffd23a'][i], { seg: 7, seg2: 4, ink: false });
  m.box(2.6, 1.3, .16, .1, 5, 0, c).sign(sg, 2.5, 1.2, .1, 5, .1).sign(sg, 2.5, 1.2, .1, 5, -.1, Math.PI);
  m.cyl(.07, .07, 2.6, .2, 1.3, 1, '#fffaf0', { seg: 6 }).cyl(.06, 1.5, .6, .2, 2.7, 1, u, { seg: 8 }).cyl(.75, .75, .1, .2, .95, 1, '#fffaf0', { seg: 10 });
  for (const [a, b] of [[-.3, 2.1], [1, .2], [-.4, -.2]]) m.cyl(.24, .32, .55, a, .3, b, '#ef3b2f', { seg: 7 });
  return m;
});

// ---------- pavement props ----------
MAKE.tree = m => { m.cyl(.16, .3, 4.2, 0, 2.1, 0, '#8a5a3c', { seg: 7 }); for (const [x, y, z, r, c] of [[0, 5, 0, 1.7, '#3fae52'], [1.1, 4.7, .5, 1.1, '#58c45a'], [-1.2, 4.6, -.3, 1.2, '#2f9a55']]) m.ball(r, x, y, z, c, { seg: 8, seg2: 6, s: [1, .62, 1] }); return m; };
MAKE.lamp = m => m.cyl(.07, .12, 5.4, 0, 2.7, 0, '#2f7f78', { seg: 6 }).box(1.5, .12, .12, .7, 5.4, 0, '#2f7f78').box(.7, .16, .34, 1.4, 5.3, 0, '#fff2a8', { glow: true });
MAKE.palm = m => { m.cyl(.13, .22, 4.6, 0, 2.3, 0, '#b07a4a', { seg: 7 }); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; m.box(1.9, .1, .42, Math.cos(a) * .85, 4.55, Math.sin(a) * .85, i % 2 ? '#2f9a55' : '#58c45a', { rz: -.35, ry: -a }); } return m; };
MAKE.pots = m => { for (let i = 0; i < 3; i++) m.cyl(.3, .22, .5, 0, .4, -1 + i, ['#e2603c', '#1577c9', '#ffc928'][i], { seg: 8 }).ball(.42, 0, .95, -1 + i, '#3fae52', { seg: 7, seg2: 5 }).ball(.17, .2, 1.25, -.9 + i, '#ff4f9a', { seg: 6, seg2: 4, ink: false }); return m; };
MAKE.lantern = m => { m.cyl(.06, .08, 4, 0, 2, 0, '#5a2f86', { seg: 6 }).box(1.1, .08, .08, .5, 3.95, 0, '#5a2f86'); return m.ball(.42, .95, 3.35, 0, '#ff5a3c', { glow: true, s: [1, .8, 1] }).cyl(.16, .16, .1, .95, 3.02, 0, '#ffc928', { seg: 8 }); };

// ---------- obstacles: front at z=0, body runs to -z ----------
const shadow = (m, w, d) => m.box(w, .02, d, .22, .02, -d / 2 - .05, '#443b6b', { ink: false });
MAKE.barrier = m => {
  shadow(m, 2, .7);
  for (const s of [-1, 1]) m.box(.14, 1, .5, s * .72, .5, -.3, '#fffaf0').ball(.16, s * .72, 1.12, -.3, '#ff8a1f', { seg: 7, seg2: 5, glow: true });
  for (let i = 0; i < 6; i++) m.box(.32, .36, .16, -.8 + i * .32, .72, -.2, i % 2 ? '#fffaf0' : '#ef3b2f', { ink: false });
  return m.box(1.94, .38, .12, 0, .72, -.24, '#ef3b2f').box(1.8, .16, .12, 0, .3, -.24, '#ff8a1f');
};
MAKE.crate = m => {
  shadow(m, 2.1, 1);
  m.box(1.9, .52, .9, 0, .28, -.5, '#d9964c');
  for (let i = 0; i < 2; i++) m.box(1.94, .1, .04, 0, .2 + i * .2, -.03, '#a5642e', { ink: false });
  for (let i = 0; i < 3; i++) { const x = -.6 + i * .6; m.ball(.34, x, .72, -.5, '#9dbb2f', { seg: 8, seg2: 6 }); for (let k = 0; k < 9; k++) { const a = k * 2.4, r = Math.sqrt(k / 9); m.add(new THREE.ConeGeometry(.08, .2, 4), x + Math.cos(a) * r * .3, .72 + Math.sqrt(1 - r * r) * .33 + .03, -.5 + Math.sin(a) * r * .3, '#6f8f1c', { ink: false }); } }
  return m;
};
MAKE.stools = m => { shadow(m, 2.1, .9); for (let i = 0; i < 3; i++) { const x = -.68 + i * .68, c = ['#ef3b2f', '#1577c9', '#ef3b2f'][i]; for (let k = 0; k < 2 - (i % 2); k++) m.cyl(.24, .31, .5, x, .27 + k * .3, -.45, c, { seg: 8 }); m.cyl(.29, .29, .1, x, .85 - (i % 2) * .3, -.45, c, { seg: 8 }); } return m; };
MAKE.laundry = m => {
  for (const s of [-1, 1]) m.cyl(.07, .09, 3.1, s * 1.02, 1.55, -.3, '#c98d3f', { seg: 6 }).cyl(.2, .26, .2, s * 1.02, .1, -.3, '#5a5187', { seg: 8 });
  m.cyl(.06, .06, 2.5, 0, 2.95, -.3, '#e2ab58', { rz: Math.PI / 2, seg: 6 });
  m.box(.72, 1.05, .1, -.52, 2.3, -.3, '#ff5b8d').box(1.1, .34, .1, -.52, 2.66, -.3, '#ff5b8d').box(.3, .3, .03, -.52, 2.35, -.23, '#fffaf0', { ink: false });
  m.box(.78, 1.5, .1, .52, 2.12, -.3, '#28bfd6');
  for (let i = 0; i < 3; i++) m.box(.78, .16, .03, .52, 1.6 + i * .42, -.23, '#fffaf0', { ink: false });
  return m;
};
MAKE.gantry = m => { for (const s of [-1, 1]) m.box(.16, 2.6, .16, s * 1.02, 1.3, -.3, '#2f7f78').box(.4, .16, .5, s * 1.02, .08, -.3, '#2f7f78'); return m.box(2.3, 1.1, .2, 0, 1.95, -.3, '#ffc928').sign(10, 2.1, .95, 0, 1.95, -.17); };
const wheels = (m, zs) => { for (const z of zs) for (const s of [-1, 1]) m.cyl(.44, .44, .3, s * .88, .44, z, '#2b2147', { rz: Math.PI / 2, seg: 12 }).cyl(.2, .2, .34, s * .88, .44, z, '#cfcbe0', { rz: Math.PI / 2, seg: 8, ink: false }); return m; };
[['#ef3b2f', '#fffaf0'], ['#0fa39a', '#ffc928'], ['#7a3fe0', '#ff9dbb']].forEach(([c, t], v) => MAKE['bus' + v] = m => {
  const L = 10; shadow(m, 2.2, L); wheels(m, [-1.9, -7.8]);
  m.box(2, 2.55, L, 0, 1.68, -L / 2, c).box(2.04, .3, L - .1, 0, 1.15, -L / 2, t, { ink: false });
  m.box(1.7, .1, L - .6, 0, 2.96, -L / 2, t).box(1.1, .1, 1.5, 0, 3, -6.5, '#fffaf0', { ink: false });
  m.box(1.74, 1.02, .08, 0, 1.95, .02, '#3c3a78').box(.3, 1.2, .03, -.4, 1.95, .08, '#8fe3f0', { ink: false, rz: -.3 });
  m.box(1.5, .4, .1, 0, 2.68, .02, '#1b1233').sign(9, 1.4, .36, 0, 2.68, .1);
  for (const s of [-1, 1]) { m.cyl(.19, .19, .1, s * .68, .92, .03, '#fff2a8', { rx: Math.PI / 2, seg: 10, glow: true }).box(.12, .4, .22, s * 1.12, 2.1, .1, '#1b1233'); for (let i = 0; i < 5; i++) m.box(.04, .85, 1.4, s * 1.01, 2, -1.5 - i * 1.75, '#3c3a78', { ink: false }); }
  return m.box(1.9, .22, .14, 0, .56, .04, '#2b2147').box(.7, .16, .04, 0, .92, .04, t, { ink: false });
});
[['#ffc928', '#1577c9'], ['#8fd04a', '#ef3b2f']].forEach(([c, t], v) => MAKE['lorry' + v] = m => {
  const L = 7; shadow(m, 2.2, L); wheels(m, [-1.4, -5.4]);
  m.box(1.98, 2.35, L, 0, 1.8, -L / 2, c).box(2, .28, L, 0, .6, -L / 2, '#4a4270');
  m.box(.88, 2, .07, -.47, 1.78, .02, '#fffaf0').box(.88, 2, .07, .47, 1.78, .02, '#fffaf0').box(.07, 1.7, .1, -.14, 1.78, .06, '#5a5187', { ink: false }).box(.07, 1.7, .1, .14, 1.78, .06, '#5a5187', { ink: false });
  for (const s of [-1, 1]) m.box(.3, .18, .08, s * .78, .6, .03, '#ff3b2f', { glow: true }).box(.04, .8, 5.4, s * 1.0, 1.9, -L / 2, t, { ink: false });
  for (let i = 0; i < 4; i++) m.box(1.7, .05, .2, 0, 3, -1 - i * 1.7, t, { ink: false });
  return m.sign(v ? 1 : 11, 1.5, .75, 0, 2.1, .08);
});
MAKE.ramp = m => { shadow(m, 2.2, 5); m.wedge(1.9, ROOF, 5, '#c9c4de'); const a = Math.atan2(ROOF, 5); for (let i = 0; i < 6; i++) { const t = (i + .5) / 6; for (const s of [-1, 1]) m.box(.85, .05, .2, s * .37, t * ROOF + .03, -t * 5, '#ff8a1f', { ink: false, rx: a, ry: 0 }); } return m; };

// ---------- pick-ups ----------
MAKE.kueh = m => { ['#7fc43a', '#fffaf0', '#ff5b8d', '#fffaf0', '#ff5b8d'].forEach((c, i) => m.box(.56, .13, .3, 0, -.26 + i * .13, 0, c, { ink: false })); return m.box(.55, .64, .29, 0, 0, 0, '#ff5b8d'); };
MAKE.magnet = m => { m.ring(.36, .15, Math.PI, 0, 0, 0, '#ef3b2f', { rz: Math.PI }); for (const s of [-1, 1]) m.cyl(.15, .15, .28, s * .36, .14, 0, '#ef3b2f', { seg: 8 }).cyl(.16, .16, .22, s * .36, .38, 0, '#fffaf0', { seg: 8 }); return m; };
MAKE.shield = m => { m.cyl(.34, .24, .75, 0, 0, 0, '#e8b98a').cyl(.4, .4, .12, 0, .42, 0, '#28bfd6').cyl(.05, .05, .5, .08, .68, 0, '#ff5b8d', { seg: 6, rz: -.2 }); for (let i = 0; i < 9; i++) m.ball(.07, Math.cos(i * .7) * .26, -.28 + (i % 3) * .11, Math.sin(i * .7) * .26, '#3a1f2e', { seg: 6, seg2: 4, ink: false }); return m; };
MAKE.jet = m => { m.ball(.38, 0, 0, 0, '#9dbb2f', { s: [1, 1.15, 1] }); for (let i = 0; i < 26; i++) { const y = 1 - (i + .5) / 13, r = Math.sqrt(1 - y * y), a = i * 2.4, v = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v)); m.add(new THREE.ConeGeometry(.085, .2, 4), v.x * .44, v.y * .5, v.z * .44, '#6f8f1c', { ink: false, rx: e.x, ry: e.y, rz: e.z }); } for (const s of [-1, 1]) m.cyl(.1, .16, .24, s * .22, -.5, 0, '#cfcbe0', { seg: 8 }); return m; };
MAKE.slow = m => m.ball(.38, .05, .08, 0, '#a071f0', { s: [1, 1, .6] }).ring(.2, .06, 5, .05, .1, .23, '#ffd23a', { ink: false }).box(1.05, .2, .34, -.05, -.3, 0, '#ffd9a0').ball(.2, -.55, -.08, 0, '#ffd9a0').box(.05, .3, .05, -.62, .2, .08, '#ffd9a0').box(.05, .3, .05, -.5, .2, -.08, '#ffd9a0');
MAKE.halo = m => { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; m.add(new THREE.ConeGeometry(.13, .42, 3), Math.cos(a) * .92, Math.sin(a) * .92, 0, i % 2 ? '#fffaf0' : '#ffc928', { rz: a - Math.PI / 2, glow: true }); } return m; };
MAKE.flame = m => m.add(new THREE.ConeGeometry(.17, .8, 7), 0, -.4, 0, '#ff8a1f', { rx: Math.PI, glow: true }).add(new THREE.ConeGeometry(.09, .5, 7), 0, -.25, .06, '#fff2a8', { rx: Math.PI, glow: true, ink: false });
MAKE.bit = m => m.box(.16, .16, .16, 0, 0, 0, '#fff2a8', { ink: false, glow: true });
MAKE.blob = m => m.cyl(.55, .55, .01, 0, 0, 0, '#443b6b', { ink: false, seg: 14 });
MAKE.puff = m => m.ball(.24, 0, 0, 0, '#f2a93b', { s: [1.25, .8, .6] }).ring(.25, .05, Math.PI, 0, -.02, 0, '#c9761d', { ink: false });

// ---------- runners ----------
const RUNNERS = [
  { name: 'Kit', c: '#ffc928', top: '#ffc928', trim: '#ef3b2f', leg: '#33409e', skin: '#f3c39a', hair: '#2a1c33', style: 'cap', bag: '#28bfd6' },
  { name: 'Devi', c: '#ff8fb5', top: '#ff4f8f', trim: '#ffc928', leg: '#2b2147', skin: '#a9693f', hair: '#1f1426', style: 'pony', bag: '#7fc43a' },
  { name: 'Aiman', c: '#7fe0d2', top: '#12b5a4', trim: '#fffaf0', leg: '#8a4b2a', skin: '#d59a66', hair: '#3a2418', style: 'curls', bag: '#ff8a1f' }
];
function makeRunner(r) {
  const part = (f, x, y, z, parent) => { const m = new Model(); f(m); const g = meshOf(m.done()); g.position.set(x, y, z); parent.add(g); return g; };
  const root = new THREE.Group(), hips = new THREE.Group(); root.add(hips); hips.position.y = .72;
  const body = part(m => {
    m.cyl(.25, .33, .62, 0, .3, 0, r.top).box(.5, .13, .4, 0, .03, 0, r.trim, { ink: false }).cyl(.2, .27, .16, 0, .6, .02, r.top);
    m.box(.44, .5, .24, 0, .36, .33, r.bag).box(.32, .2, .08, 0, .25, .48, r.trim).box(.46, .1, .26, 0, .6, .33, '#1b1233', { ink: false });
    m.box(.09, .5, .05, -.16, .36, -.27, r.bag, { ink: false }).box(.09, .5, .05, .16, .36, -.27, r.bag, { ink: false });
  }, 0, 0, 0, hips);
  const puff = spawn('puff'); puff.position.set(.08, .64, .46); puff.rotation.z = .5; puff.scale.setScalar(.8); body.add(puff);
  const head = part(m => {
    m.ball(.36, 0, .3, 0, r.skin, { seg: 14, seg2: 10, s: [1, .95, .95] });
    for (const s of [-1, 1]) m.ball(.075, s * .13, .29, -.325, '#1b1233', { ink: false, seg: 7, seg2: 5, s: [.8, 1.25, .4] }).ball(.025, s * .13 + .02, .33, -.355, '#ffffff', { ink: false, glow: true, seg: 5, seg2: 4 }).box(.14, .035, .03, s * .13, .43, -.335, r.hair, { ink: false, rz: s * -.18 }).ball(.07, s * .35, .27, 0, r.skin, { seg: 6, seg2: 5 });
    m.box(.17, .06, .03, .01, .13, -.33, '#ffffff', { ink: false, rz: .08 });
    if (r.style === 'cap') m.ball(.385, 0, .4, .02, r.trim, { seg: 14, seg2: 8, s: [1, .75, 1] }).box(.42, .06, .32, 0, .42, .45, r.trim).ball(.37, 0, .29, .07, r.hair, { ink: false, seg: 12, seg2: 8, s: [1, .8, .9] }).ball(.05, 0, .7, .02, '#fffaf0', { seg: 6, seg2: 4 });
    if (r.style === 'pony') m.ball(.39, 0, .38, .05, r.hair, { seg: 14, seg2: 9, s: [1, .88, .95] }).ball(.1, 0, .6, .38, r.trim, { seg: 7, seg2: 5 }).ball(.17, 0, .5, .54, r.hair, { s: [1, 1.2, 1] }).ball(.14, 0, .24, .6, r.hair, { s: [.9, 1.5, .9] });
    if (r.style === 'curls') { for (let i = 0; i < 13; i++) { const a = i * 2.4, q = Math.sqrt(i / 13); m.ball(.17, Math.cos(a) * q * .32, .47 + (1 - q) * .18, .05 + Math.sin(a) * q * .3, r.hair, { seg: 7, seg2: 5 }); } m.ring(.42, .05, Math.PI, 0, .3, 0, '#fffaf0'); for (const s of [-1, 1]) m.cyl(.13, .13, .12, s * .41, .28, 0, '#ef3b2f', { rz: Math.PI / 2 }); }
  }, 0, .66, 0, hips);
  const limb = (x, y, up, col, end, foot) => part(m => {
    m.cyl(.1, .1, up, 0, -up / 2, 0, col, { seg: 8 });
    if (foot) m.cyl(.075, .075, .3, 0, -up - .1, 0, r.skin, { seg: 7 }).box(.2, .17, .4, 0, -up - .28, -.06, end).box(.22, .07, .43, 0, -up - .36, -.06, '#fffaf0');
    else m.ball(.1, 0, -up - .06, 0, r.skin, { seg: 7, seg2: 5 });
  }, x, y, 0, hips);
  const aL = limb(-.34, .5, .42, r.top), aR = limb(.34, .5, .42, r.top), lL = limb(-.15, .02, .34, r.leg, r.trim, 1), lR = limb(.15, .02, .34, r.leg, r.trim, 1);
  const jet = spawn('jet'); jet.position.set(0, .35, .5); jet.scale.setScalar(1.15); jet.visible = false; body.add(jet);
  const fl = [-1, 1].map(s => { const f = spawn('flame'); f.position.set(s * .22, -.55, 0); jet.add(f); return f; });
  return { root, hips, body, head, aL, aR, lL, lR, jet, fl, puff };
}
function makeOtter(scale) {
  const g = new THREE.Group(), part = (f, x, y, z) => { const m = new Model(); f(m); const q = meshOf(m.done()); q.position.set(x, y, z); g.add(q); return q; }, fur = '#7a5645', pale = '#ecd9bd';
  part(m => m.ball(.3, 0, .34, .05, fur, { seg: 12, seg2: 8, s: [.88, .78, 2.5] }).ball(.24, 0, .42, -.5, fur, { ink: false, s: [.85, 1.1, 1.2] }).ball(.22, 0, .36, -.58, pale, { ink: false, s: [.85, 1.05, 1.1] }), 0, 0, 0);
  const head = part(m => {
    m.ball(.27, 0, 0, 0, fur, { seg: 12, seg2: 8, s: [1.12, .78, 1.2] }).ball(.2, 0, -.07, -.18, pale, { seg: 10, s: [1.25, .68, .85] }).ball(.075, 0, .035, -.36, '#1b1233', { ink: false, seg: 7, seg2: 5, s: [1.3, .8, .7] });
    for (const s of [-1, 1]) { m.ball(.05, s * .15, .09, -.235, '#1b1233', { ink: false, seg: 7, seg2: 5 }).ball(.018, s * .15 + .015, .11, -.28, '#ffffff', { ink: false, glow: true, seg: 5, seg2: 4 }).ball(.05, s * .27, .12, .08, fur, { seg: 6, seg2: 5 }); for (const k of [-1, 1]) m.box(.26, .012, .012, s * .32, -.05 + k * .03, -.26, '#1b1233', { ink: false, rz: s * k * .16 }); }
  }, 0, .7, -.8);
  const tail = part(m => m.cyl(.03, .17, 1.05, 0, 0, .5, fur, { rx: Math.PI / 2, seg: 8 }), 0, .32, .65);
  const legs = [[-.2, -.45], [.2, -.45], [-.2, .45], [.2, .45]].map(([x, z]) => part(m => m.cyl(.085, .07, .18, 0, -.08, 0, fur, { seg: 7 }).box(.17, .06, .25, 0, -.17, -.05, '#4e352b'), x, .2, z));
  g.scale.setScalar(scale); return { g, head, tail, legs };
}

// ---------- sky: gradient, slow sunburst, clouds and a paper-cut skyline ----------
const skyU = { a: { value: new THREE.Color('#1fb6dc') }, b: { value: new THREE.Color('#9fe6e4') }, f: U.uFog, far: { value: new THREE.Color('#bfe3d6') }, night: { value: 0 }, hz: { value: .2 }, asp: { value: 1 }, t: { value: 0 }, dot: U.uDot };
const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: skyU, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=vec4(position.xy,1.,1.); }',
  fragmentShader: `varying vec2 p; uniform vec3 a,b,f,far; uniform float night,hz,asp,t,dot;
    float h(float n){ return fract(sin(n*127.1)*43758.5453); }
    float puff(vec2 q,vec2 c,float s){ q=(q-c)/s; float d=min(length(q*vec2(1.,1.25))-.5,min(length(q-vec2(.52,-.1))-.36,length(q-vec2(-.55,-.12))-.33)); return max(d,-q.y-.28); }
    void main(){
      vec2 q=vec2(p.x*max(asp,.62),p.y-hz); float y=q.y;
      vec2 g=mat2(.707,-.707,.707,.707)*gl_FragCoord.xy/(dot*1.7); float dt=length(fract(g)-.5);
      float k=smoothstep(.0,.75,y); vec3 c=mix(b,a,step(dt,k*.8)*.55+k*.45);
      float r=step(.5,fract(atan(q.x,y+.12)*3.5+t*.02)); c=mix(c,mix(c,vec3(1.),.35-.25*night),r*.55*smoothstep(1.4,.1,length(q)));
      c=mix(c,f,smoothstep(.16,.0,y));
      if(night>.02){ vec2 s=floor(gl_FragCoord.xy/(dot*5.)); float n=h(s.x*3.1+s.y*57.3); c=mix(c,vec3(1.,.95,.7),night*step(.965,n)*step(length(fract(gl_FragCoord.xy/(dot*5.))-.5),.16)*step(.12,y)); }
      for(int i=0;i<4;i++){ float n=float(i); vec2 o=vec2(mod(n*.83+t*.008*(1.+n*.3),2.8)-1.4,.34+.17*h(n+3.)+n*.1); float d=puff(q,o,.2+.09*h(n)); if(d<.05) c=mix(vec3(.105,.07,.2),c,night*.7); if(d<.0) c=mix(mix(vec3(1.),b,step(dt,.42)*step(q.y,o.y)),a*1.5,night*.6); }
      float n1=floor(q.x*15.), b1=.05+.12*h(n1+9.)*step(.2,h(n1+2.)); if(y<b1) c=mix(far,f,.35);
      float n2=floor(q.x*10.+.4), b2=.02+.085*h(n2+31.); if(y<b2) c=far;
      c=mix(c,f,smoothstep(.05,-.03,y));
      gl_FragColor=vec4(c,1.);
    }`
}));
sky.frustumCulled = false; sky.renderOrder = -10;

const ZONES = [
  { name: 'Kampong Kueh', set: ['shop0', 'shop1', 'shop2', 'shop3', 'shop4', 'shop5'], len: 7, prop: ['pots', 'lamp', 'pots', 'tree'], a: '#12a9d6', b: '#8fe4ea', f: '#fff0c4', far: '#a5dccf', tint: '#ffffff', shade: '#8f83c9', night: 0 },
  { name: 'Lepak Heights', set: ['hdb0', 'hdb1', 'hdb2'], len: 16.5, prop: ['tree', 'lamp', 'tree', 'pots'], a: '#ff6b57', b: '#ffb04a', f: '#ffe59a', far: '#f79a6a', tint: '#fff0dc', shade: '#a56fb8', night: 0 },
  { name: 'Glow Garden', set: ['tower0', 'tower1', 'tower2'], len: 11, prop: ['palm', 'lantern', 'palm', 'lantern'], a: '#1d1560', b: '#6a2f9e', f: '#c2559f', far: '#7a3a94', tint: '#a9a4f0', shade: '#6d5ac0', night: 1 },
  { name: 'Shiok Street', set: ['hawk0', 'hawk1', 'hawk2'], len: 8.6, prop: ['palm', 'lantern', 'tree', 'lamp'], a: '#ff7fa6', b: '#ffc9a3', f: '#fff3d0', far: '#f5a7a0', tint: '#fff6ee', shade: '#9a7cc6', night: 0 }
];
