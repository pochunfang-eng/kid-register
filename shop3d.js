/* 小小收銀機: the 3D shop. Load three.min.js (r149) first.
   Models are built from code; the blurred shop behind them is bg.webp. */
(() => {
'use strict';
const T = window.THREE;
if (!T) return;
T.ColorManagement.legacyMode = false;          // colours below are ordinary sRGB
const PI = Math.PI, { sin, cos, min, max, abs, sqrt, exp, random } = Math;
const lerp = (a, b, k) => a + (b - a) * k;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const FONT = "ui-rounded,'SF Pro Rounded','Arial Rounded MT Bold',Huninn,system-ui,sans-serif";

/* ---------- materials: soft vinyl with a light edge ---------- */
const mats = new Map();
function soft(m, rim) {
  m.onBeforeCompile = s => {
    s.uniforms.uRim = { value: rim };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim;')
      .replace('#include <output_fragment>', 'float rimF=1.-clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.);outgoingLight+=(diffuseColor.rgb*.75+.25)*uRim*rimF*rimF*(.65+.35*normal.y);\n#include <output_fragment>');
  };
  return m;
}
function M(color, o = {}) {
  const key = color + JSON.stringify(o);
  let m = mats.get(key);
  if (!m) { const { rim = .32, ...p } = o; m = soft(new T.MeshStandardMaterial({ color, roughness: .6, ...p }), rim); mats.set(key, m); }
  return m;
}
const tint = (map, o = {}) => { const { rim = .2, ...p } = o; return soft(new T.MeshStandardMaterial({ map, roughness: .6, ...p }), rim); };
const flat = (o) => new T.MeshBasicMaterial({ toneMapped: false, ...o });
const GLOSS = { roughness: .12, rim: .1 };

/* ---------- geometry ---------- */
function mk(geo, mat, x = 0, y = 0, z = 0, par) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  if (par) par.add(m);
  return m;
}
function rbox(w, h, d, r, s = 4) {
  r = min(r, w / 2, h / 2, d / 2);
  const n = s * 2 + 1, g = new T.BoxGeometry(1, 1, 1, n, n, n), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
  const b = [w / 2 - r, h / 2 - r, d / 2 - r], hs = .5 / n, per = (n + 1) ** 2, v = V();
  for (let i = 0; i < P.count; i++) {
    const p = [P.getX(i), P.getY(i), P.getZ(i)], sg = p.map(Math.sign);
    v.set(p[0] - sg[0] * hs, p[1] - sg[1] * hs, p[2] - sg[2] * hs).normalize();
    const x = b[0] * sg[0] + v.x * r, y = b[1] * sg[1] + v.y * r, z = b[2] * sg[2] + v.z * r, f = Math.floor(i / per);
    P.setXYZ(i, x, y, z); N.setXYZ(i, v.x, v.y, v.z);
    const ux = x / w + .5, uy = y / h + .5, uz = z / d + .5;
    U.setXY(i, f === 0 ? 1 - uz : f === 1 ? uz : f === 5 ? 1 - ux : ux, f === 2 ? 1 - uz : f === 3 ? uz : uy);
  }
  return g;
}
const curve2 = p => new T.SplineCurve(p.map(a => new T.Vector2(a[0], a[1])));
// profile points may run up or down; faces always point outwards
const lathe = (p, seg = 40, n = 40, straight) => (p = p[0][1] > p[p.length - 1][1] ? [...p].reverse() : p, new T.LatheGeometry(straight ? p.map(a => new T.Vector2(a[0], a[1])) : curve2(p).getPoints(n).map(q => (q.x = max(0, q.x), q)), seg, PI));
const ball = (r = 1, w = 36, h = 26) => new T.SphereGeometry(r, w, h).rotateY(-PI / 2);
const BALL = ball(1), BALLS = ball(1, 18, 14);
function egg(par, mat, x, y, z, sx, sy = sx, sz = sx, small) { const m = mk(small ? BALLS : BALL, mat, x, y, z, par); m.scale.set(sx, sy, sz); return m; }
function wire(pts, r, mat, par, seg = 24) {
  const c = new T.CatmullRomCurve3(pts.map(p => V(...p))), g = new T.Group();
  mk(new T.TubeGeometry(c, seg, r, 10), mat, 0, 0, 0, g);
  for (const p of [pts[0], pts[pts.length - 1]]) egg(g, mat, ...p, r, r, r, true);
  if (par) par.add(g);
  return g;
}
function warp(g, f) { const P = g.attributes.position, v = V(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); f(v); P.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; }
function paint(g, f) { const P = g.attributes.position, a = [], c = new T.Color(); for (let i = 0; i < P.count; i++) { f(P.getX(i), P.getY(i), P.getZ(i), c); a.push(c.r, c.g, c.b); } g.setAttribute('color', new T.Float32BufferAttribute(a, 3)); return g; }
const step = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function shapeFrom(f) { const s = new T.Shape(); f(s); return s; }
const rrect = (w, h, r) => shapeFrom(s => { const x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); });
const heart = (k) => shapeFrom(s => { s.moveTo(0, -.5 * k); s.bezierCurveTo(-.75 * k, 0, -.55 * k, .55 * k, -.26 * k, .5 * k); s.bezierCurveTo(-.1 * k, .48 * k, 0, .36 * k, 0, .26 * k); s.bezierCurveTo(0, .36 * k, .1 * k, .48 * k, .26 * k, .5 * k); s.bezierCurveTo(.55 * k, .55 * k, .75 * k, 0, 0, -.5 * k); });
const star = (R, r = .5, n = 5) => shapeFrom(s => { for (let i = 0; i <= n * 2; i++) { const a = PI / 2 + i * PI / n, q = R * (i % 2 ? r : 1); s[i ? 'lineTo' : 'moveTo'](cos(a) * q, sin(a) * q); } });
const puff = (s, d, b = .03) => new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 18 }).translate(0, 0, -d / 2);
function fitUV(g, w, h) { const P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / w + .5, P.getY(i) / h + .5); return g; }
function cnv(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }
function tex(w, h, f) { const t = new T.CanvasTexture(cnv(w, h, f)); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }
const once = f => { let v; return () => v || (v = f()); };
const radial = (stops) => tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(([o, c]) => r.addColorStop(o, c)); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
const CHEEK = once(() => flat({ map: radial([[0, 'rgba(255,120,120,.75)'], [.45, 'rgba(255,125,125,.5)'], [1, 'rgba(255,140,140,0)']]), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
const SHADE = once(() => flat({ map: radial([[0, 'rgba(60,30,20,.5)'], [.5, 'rgba(60,30,20,.26)'], [1, 'rgba(60,30,20,0)']]), transparent: true, depthWrite: false }));
const PLANE = new T.PlaneGeometry(1, 1);
function cheek(s) { const m = new T.Mesh(PLANE, CHEEK()); m.scale.set(s * 1.25, s, 1); m.renderOrder = 2; return m; }
function shade(par, w, d, y = .012) { const m = new T.Mesh(PLANE, SHADE()); m.rotation.x = -PI / 2; m.position.y = y; m.scale.set(w, d, 1); m.renderOrder = 1; par.add(m); return m; }

const BLACK = M('#2a1a16', GLOSS), WHITE = M('#ffffff', { roughness: .4 }), MOUTH = M('#4a2620', { roughness: .5 });
const GLINT = flat({ color: '#ffffff' });
function eye(w, h) {
  const g = new T.Group(), e = new T.Group(); g.add(e);
  egg(e, BLACK, 0, 0, 0, w, h, w * .55, true).castShadow = false;
  egg(e, GLINT, w * .32, h * .42, w * .42, w * .3, w * .32, w * .12, true).castShadow = false;
  egg(e, GLINT, -w * .3, -h * .4, w * .42, w * .14, w * .14, w * .08, true).castShadow = false;
  g.ball = e; return g;
}
// small friendly face for the groceries; R = radius of the surface it sits on
function face(par, x, y, z, s = 1, R = 1e3) {
  const g = new T.Group(), dz = (a) => R - sqrt(max(0, R * R - a * a)); par.add(g); g.position.set(x, y, z); g.scale.setScalar(s);
  for (const q of [-1, 1]) {
    const e = eye(.042, .055); e.position.set(q * .135, .03, -dz(.135)); g.add(e);
    const c = cheek(.13); c.position.set(q * .215, -.035, .012 - dz(.215)); c.rotation.y = q * (.215 / R); g.add(c);
  }
  const m = wire([[-.05, -.005, 0], [-.028, -.036, .004], [0, -.046, .006], [.028, -.036, .004], [.05, -.005, 0]], .011, MOUTH, g, 14);
  m.children.forEach(k => { k.castShadow = false; });
  return g;
}

/* ---------- groceries: base at y=0, about .95 tall, facing +z ---------- */
const GOODS = {
  milk(g) {
    const t = tex(256, 256, (c) => {
      c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 256);
      c.fillStyle = '#4aa8f5'; c.beginPath(); c.moveTo(0, 256); c.lineTo(0, 176); for (let x = 0; x <= 256; x += 4) c.lineTo(x, 176 + sin(x / 256 * PI * 4) * 11); c.lineTo(256, 256); c.fill();
      c.fillStyle = '#8fd0ff'; c.beginPath(); c.moveTo(0, 256); for (let x = 0; x <= 256; x += 4) c.lineTo(x, 206 + sin(x / 256 * PI * 4 + 1.6) * 8); c.lineTo(256, 256); c.fill();
    });
    mk(rbox(.6, .64, .5, .05), tint(t, { roughness: .45 }), 0, .32, 0, g);
    const blue = M('#3d9bee', { roughness: .45 });
    mk(puff(shapeFrom(s => { s.moveTo(-.225, 0); s.lineTo(.225, 0); s.lineTo(.02, .22); s.lineTo(-.02, .22); s.closePath(); }), .55, .022).rotateY(PI / 2), blue, 0, .63, 0, g);
    mk(rbox(.59, .14, .07, .03), WHITE, 0, .9, 0, g);
    face(g, 0, .42, .252, 1.05);
  },
  apple(g) {
    const geo = paint(lathe([[0, .05], [.13, .0], [.32, .07], [.45, .33], [.43, .56], [.3, .73], [.14, .74], [0, .64]], 44, 40), (x, y, z, c) => c.set('#f2382f').lerp(new T.Color('#ffb73d'), step(.6, .78, y) * .55 + step(.16, 0, y) * .35).lerp(new T.Color('#ff6a4d'), .25 * step(-.1, .4, x + y * .3)));
    warp(geo, v => { const a = Math.atan2(v.z, v.x), k = 1 + .025 * cos(a * 5) * step(.35, 0, v.y); v.x *= k; v.z *= k; });
    mk(geo, M('#ffffff', { vertexColors: true, roughness: .28 }), 0, 0, 0, g);
    wire([[0, .64, 0], [.02, .78, 0], [.07, .9, .01]], .022, M('#7a4a25'), g);
    const l = egg(g, M('#58bb4f', { roughness: .45 }), .2, .87, .02, .15, .035, .08); l.rotation.set(.3, .3, .35);
    face(g, 0, .38, .45, 1.15, .52);
  },
  bread(g) {
    const s = k => shapeFrom(p => { const w = .36 * k, b = .02 + (1 - k) * .4, t = .58; p.moveTo(-w + .06, b); p.lineTo(w - .06, b); p.quadraticCurveTo(w, b, w, b + .06); p.lineTo(w, t - .04); p.bezierCurveTo(w + .13 * k, t + .03, w + .1 * k, t + .27 * k, w - .1 * k, t + .27 * k); p.quadraticCurveTo(0, t + .34 * k, -w + .1 * k, t + .27 * k); p.bezierCurveTo(-w - .1 * k, t + .27 * k, -w - .13 * k, t + .03, -w, t - .04); p.lineTo(-w, b + .06); p.quadraticCurveTo(-w, b, -w + .06, b); });
    mk(puff(s(1), .3, .05), M('#d88a3e', { roughness: .7 }), 0, .03, 0, g);
    mk(puff(s(.88), .02, .025), M('#ffe9bd', { roughness: .85 }), 0, .035, .192, g);
    face(g, 0, .42, .232, 1.2);
  },
  banana(g) {
    const one = (par) => {
      const n = 34, m = 14, R = .62, P = [], I = [], C = [], c = new T.Color();
      for (let i = 0; i <= n; i++) {
        const t = i / n, a = lerp(-1.02, 1.0, t), px = -cos(a) * R + R * .78, py = sin(a) * R + .52;
        const r = .155 * Math.pow(sin(min(1, .07 + t * .93) * PI), .5) * (t > .93 ? .42 : t > .86 ? lerp(1, .42, (t - .86) / .07) : 1) + (t > .97 ? .03 : 0) + .004;
        for (let j = 0; j <= m; j++) {
          const b = j / m * PI * 2, k = r * (1 + .05 * cos(b * 5)), nx = -cos(a) * cos(b), ny = sin(a) * cos(b);
          P.push(px + nx * k, py + ny * k, sin(b) * k);
          c.set('#ffd532').lerp(new T.Color('#b9cf45'), step(.8, .95, t) * .8).lerp(new T.Color('#7a5a2a'), max(step(.04, 0, t), step(.965, .985, t)));
          C.push(c.r, c.g, c.b);
          if (i < n && j < m) { const q = i * (m + 1) + j; I.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1); }
        }
      }
      const e = new T.BufferGeometry(); e.setIndex(I); e.setAttribute('position', new T.Float32BufferAttribute(P, 3)); e.setAttribute('color', new T.Float32BufferAttribute(C, 3)); e.computeVertexNormals();
      return mk(e, M('#ffffff', { vertexColors: true, roughness: .5, side: T.DoubleSide }), 0, 0, 0, par);
    };
    const a = new T.Group(), b = new T.Group(); g.add(a, b); one(a); one(b);
    b.position.set(.17, .02, -.14); b.rotation.set(0, -.35, -.16); a.position.x = -.02; a.rotation.z = .02;
    face(a, -.135, .5, .155, .82, .2);
    g.children.forEach(c => { c.position.x += .05; });
  },
  cookie(g) {
    const w = new T.Group(); g.add(w); w.position.y = .46; w.rotation.x = -.1;
    const geo = warp(lathe([[0, -.1], [.3, -.1], [.43, -.06], [.46, .02], [.4, .1], [.2, .13], [0, .13]], 56, 36).rotateX(PI / 2), v => { const a = Math.atan2(v.y, v.x), r = Math.hypot(v.x, v.y), k = 1 + .02 * sin(a * 7) * r; v.x *= k; v.y *= k; v.z += .012 * sin(v.x * 21) * cos(v.y * 19); });
    mk(geo, M('#dd9a50', { roughness: .85 }), 0, 0, 0, w);
    const ch = M('#5a3220', { roughness: .35 });
    for (const [x, y, s] of [[-.24, .24, .06], [.02, .31, .055], [.27, .2, .065], [-.33, -.02, .045], [.34, -.06, .045], [-.2, -.24, .06], [.06, -.3, .06], [.25, -.22, .045], [.1, .2, .035], [-.1, .16, .03]]) { const r = Math.hypot(x, y); egg(w, ch, x, y, r > .3 ? .105 : .128, s, s * .85, .04, true); }
    face(w, 0, -.02, .142, 1.15);
  },
  juice(g) {
    mk(lathe([[0, 0], [.2, 0], [.27, .03], [.285, .12], [.275, .4], [.28, .56], [.2, .7], [.12, .76], [.115, .82], [0, .82]], 40, 48), M('#ff9c22', { roughness: .16, rim: .5 }), 0, 0, 0, g);
    const t = tex(512, 128, (c) => { c.fillStyle = '#fffdf6'; c.fillRect(0, 0, 512, 128); c.fillStyle = '#6cc24a'; c.fillRect(0, 0, 512, 12); c.fillRect(0, 116, 512, 12); });
    mk(new T.CylinderGeometry(.292, .292, .34, 40, 1, true), tint(t, { roughness: .5 }), 0, .34, 0, g);
    mk(new T.CylinderGeometry(.135, .135, .13, 28), M('#4fb25a', { roughness: .4 }), 0, .865, 0, g);
    egg(g, M('#4fb25a', { roughness: .4 }), 0, .93, 0, .135, .03, .135);
    const o = new T.Group(); g.add(o); o.position.set(.3, .14, .16);
    egg(o, M('#ffa72e', { roughness: .5 }), 0, 0, 0, .15); const l = egg(o, M('#58bb4f'), .03, .16, .02, .07, .02, .04, true); l.rotation.z = .4;
    face(g, 0, .35, .294, .95, .3);
  },
  egg(g) {
    mk(rbox(1, .2, .56, .09), M('#b9a6e8', { roughness: .8 }), 0, .13, 0, g);
    mk(rbox(1.04, .06, .6, .03), M('#cbbcf2', { roughness: .8 }), 0, .23, 0, g);
    const e = lathe([[0, 0], [.1, .015], [.17, .12], [.165, .24], [.1, .39], [0, .43]], 28, 26), cs = ['#fff4e4', '#f3cfa6', '#fff4e4'];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) { const m = mk(e, M(cs[(i + r) % 3], { roughness: .45 }), (i - 1) * .315, .17 + r * .02, r ? -.14 : .13, g); m.rotation.z = (i - 1) * -.06; }
    for (let i = 0; i < 3; i++) face(g, (i - 1) * .315 + (i - 1) * .012, .37, .302, .52, .3);
  },
  pudding(g) {
    mk(lathe([[0, 0], [.28, 0], [.46, .05], [.5, .085], [.46, .075], [.28, .035], [0, .035]], 44, 40), M('#8ad1f0', { roughness: .25 }), 0, 0, 0, g);
    const w = new T.Group(); g.add(w); w.position.y = .05; g.jelly = w;
    mk(lathe([[0, 0], [.33, 0], [.385, .04], [.36, .2], [.3, .42], [.26, .5], [.2, .53], [0, .53]], 44, 44), M('#ffce52', { roughness: .22, rim: .5 }), 0, 0, 0, w);
    const cap = lathe([[0, .575], [.2, .57], [.275, .53], [.305, .46], [.325, .39], [.3, .375]], 60, 24);
    mk(warp(cap, v => { if (v.y < .47) { const a = Math.atan2(v.z, v.x), d = (.47 - v.y) / .1 * .075 * (sin(a * 6 + 1) * .7 + sin(a * 3) * .3); v.y -= d; const k = 1 + d * .35; v.x *= k; v.z *= k; } }), M('#9a4f1e', { roughness: .14, side: T.DoubleSide }), 0, 0, 0, w);
    egg(w, M('#ea2f3f', { roughness: .15 }), 0, .67, 0, .1); wire([[0, .75, 0], [.03, .85, 0], [.1, .92, 0]], .012, M('#6b8f3a'), w, 10);
    face(w, 0, .22, .365, 1.05, .4);
  },
  book(g) {
    const c = M('#5b8def', { roughness: .5 });
    mk(rbox(.72, .92, .05, .025), c, 0, .46, .1, g); mk(rbox(.72, .92, .05, .025), c, 0, .46, -.1, g); mk(rbox(.06, .92, .24, .028), c, -.34, .46, 0, g);
    mk(rbox(.66, .84, .16, .02), M('#fffaf0', { roughness: .9 }), .01, .46, 0, g);
    mk(puff(star(.2, .55), .01, .02), M('#ffd23f', { roughness: .4 }), .03, .62, .135, g);
    mk(rbox(.4, .06, .02, .01), WHITE, .03, .3, .13, g); mk(rbox(.28, .05, .02, .01), WHITE, .03, .2, .13, g);
  },
  // any barcode that is not registered: a snack bag whose colour follows the number
  box(g, o) {
    const h = ((o.seed || 7) * 47) % 360, c1 = `hsl(${h},85%,62%)`, c2 = `hsl(${(h + 40) % 360},95%,70%)`;
    const t = tex(256, 320, (c) => {
      c.fillStyle = c1; c.fillRect(0, 0, 256, 320); c.translate(128, 178);
      c.fillStyle = c2; for (let i = 0; i < 12; i++) { c.rotate(PI / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(-30, -260); c.lineTo(30, -260); c.fill(); }
      c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 100, 0, 7); c.fill();
    });
    const geo = s => warp(new T.PlaneGeometry(.78, .98, 22, 30), v => { const x = abs(v.x / .39), y = abs(v.y / .49); const b = (1 - x ** 3) * (1 - min(1, y / .86) ** 4); v.z = s * (.21 * sqrt(max(0, b)) + .012) + (y > .86 ? .008 * sin(v.x * 70) : 0); v.x *= 1 - .07 * (1 - y * y); });
    const mt = tint(t, { roughness: .25, side: T.DoubleSide, rim: .4 });
    mk(geo(1), mt, 0, .49, 0, g); mk(geo(-1), mt, 0, .49, 0, g);
    face(g, 0, .44, .236, 1.12);
  },
  // a registered product: its own photo on a chunky pack
  pack(g, o) {
    mk(rbox(.94, .94, .3, .09), M(o.rim || '#ff7d66', { roughness: .4 }), 0, .47, 0, g);
    const m = o.map ? tint(o.map, { roughness: .5, rim: 0 }) : WHITE, f = fitUV(new T.ShapeGeometry(rrect(.82, .82, .07), 6), .82, .82);
    mk(f, m, 0, .47, .153, g).castShadow = false;
    const b = mk(f, m, 0, .47, -.153, g); b.rotation.y = PI; b.castShadow = false;
  },
  coin(g) { const c = coinMesh(); c.rotation.x = PI / 2; c.position.y = .4; c.scale.setScalar(2.6); g.add(c); }
};
function coinMesh() {
  const g = new T.Group(), gold = M('#ffc42e', { metalness: .35, roughness: .28 });
  mk(lathe([[0, -.02], [.1, -.02], [.1, -.028], [.145, -.03], [.155, 0], [.145, .03], [.1, .028], [.1, .02], [0, .02]], 32, 0, true), gold, 0, 0, 0, g);
  const s = mk(puff(heart(.1), .006, .006).rotateX(-PI / 2), M('#fff0a8', { metalness: .2, roughness: .3 }), 0, .022, 0, g); s.rotation.y = 0;
  return g;
}
const NOTE = once(() => tex(512, 256, (c) => {
  const g = c.createLinearGradient(0, 0, 512, 256); g.addColorStop(0, '#ff8d86'); g.addColorStop(1, '#e8474f'); c.fillStyle = g; c.fillRect(0, 0, 512, 256);
  c.strokeStyle = '#ffe1dc'; c.lineWidth = 10; c.strokeRect(20, 20, 472, 216);
  c.fillStyle = '#fff3ea'; c.beginPath(); c.ellipse(350, 128, 84, 84, 0, 0, 7); c.fill();
  c.fillStyle = '#e8474f'; c.beginPath(); c.arc(322, 112, 10, 0, 7); c.arc(378, 112, 10, 0, 7); c.fill(); c.strokeStyle = '#e8474f'; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.arc(350, 126, 36, .35, PI - .35); c.stroke();
  c.fillStyle = '#fff'; c.font = '800 104px ' + FONT; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText('100', 152, 134);
}));
function note(bend = .12) {
  const g = new T.Group(), p = warp(new T.PlaneGeometry(1.1, .55, 24, 4), v => { v.z = bend * sin(v.x * 4.2); });
  mk(p, tint(NOTE(), { side: T.DoubleSide, roughness: .7 }), 0, 0, 0, g); return g;
}
function card() {
  const g = new T.Group(); mk(puff(rrect(.86, .54, .08), .015, .012), M('#6a6cf0', { roughness: .25 }), 0, 0, 0, g);
  mk(rbox(.17, .13, .02, .02), M('#ffd767', { metalness: .4, roughness: .3 }), -.24, .03, .025, g);
  mk(rbox(.3, .045, .012, .006), WHITE, -.18, -.15, .024, g);
  for (const r of [.07, .13, .19]) { const a = []; for (let i = -4; i <= 4; i++) a.push([.13 + cos(i * .2) * r, .06 + sin(i * .2) * r, .03]); wire(a, .012, WHITE, g, 12); }
  return g;
}
function good(kind, o = {}) { const g = new T.Group(); (GOODS[kind] || GOODS.box)(g, o); return g; }

/* ---------- the customers ---------- */
const dots = (bg, fg, n = 10, r = 15) => tex(512, 512, (c) => { c.fillStyle = bg; c.fillRect(0, 0, 512, 512); c.fillStyle = fg; const s = 512 / n; for (let y = 0; y < n; y++) for (let x = -1; x <= n; x++) { c.beginPath(); c.ellipse((x + (y % 2 ? .75 : .25)) * s, (y + .5) * s, r * .62, r, 0, 0, 7); c.fill(); } });
const stripes = (a, b, n = 12) => tex(8, 512, (c) => { for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? a : b; c.fillRect(0, i * 512 / n, 8, 512 / n + 1); } });
const WHO = [
  { k: 'bear', c: '#c98a55', m: '#f8e0c2', in: '#f0b78c', cloth: () => stripes('#ffffff', '#ffd04f', 18), sleeve: '#ffd04f' },
  { k: 'bunny', c: '#fff6ee', m: '#ffffff', in: '#ffb3c1', cloth: () => dots('#ff8fa8', '#ffffff'), sleeve: '#ff8fa8' },
  { k: 'fox', c: '#f7883a', m: '#fffaf2', in: '#fff0dd', cloth: () => stripes('#22a99a', '#27b8a8', 30), sleeve: '#22a99a' },
  { k: 'panda', c: '#ffffff', m: '#ffffff', in: '#5a5560', cloth: () => stripes('#5b9df0', '#67a8f8', 24), sleeve: '#5b9df0' },
  { k: 'pig', c: '#ffb5bf', m: '#ff9aa9', in: '#ff8d9f', cloth: () => dots('#8bd06a', '#f4ffdf', 8, 18), sleeve: '#8bd06a' }
];
const ray = new T.Raycaster();
function animal(w) {
  const root = new T.Group(), body = new T.Group(), head = new T.Group(), fur = M(w.c, { roughness: .78, rim: .42 }), dark = M('#3d3942', { roughness: .75, rim: .4 }), A = { w, root, body, head, ears: [], eyes: [] };
  root.scale.setScalar(1.1); root.add(body); body.add(head); head.position.y = 1.4;
  // body and clothes
  mk(lathe([[0, -1.3], [.6, -1.28], [.86, -.9], [.84, -.3], [.7, .25], [.5, .62], [.36, .8], [0, .84]], 44, 44), tint(w.cloth(), { roughness: .85, rim: .25 }), 0, 0, 0, body);
  if (w.k === 'bear') {
    const d = M('#4b86e0', { roughness: .8 }), bib = mk(warp(rbox(.86, .62, .1, .05, 8), v => { v.z -= v.x * v.x * .6; }), d, 0, .12, .8, body); bib.rotation.x = -.34;
    for (const q of [-1, 1]) { wire([[q * .34, .3, .66], [q * .4, .56, .46], [q * .36, .78, .12]], .06, d, body); egg(body, M('#ffd23f', { roughness: .3 }), q * .31, .28, .74, .06, .06, .04, true); }
    mk(warp(puff(heart(.2), .02, .02), v => v), M('#ff6b5e'), 0, .12, .87, body).rotation.x = -.34;
  }
  if (w.k === 'bunny') for (const q of [-1, 1]) { const c = egg(body, WHITE, q * .2, .62, .44, .24, .07, .14); c.rotation.set(.75, 0, q * -.35); }
  if (w.k === 'bunny' || w.k === 'pig') { const c = M(w.k === 'pig' ? '#ffd23f' : '#ff5f6d', { roughness: .45 }); for (const q of [-1, 1]) { const b = egg(body, c, q * .13, .5, .6, .13, .09, .06); b.rotation.z = q * .35; } egg(body, c, 0, .5, .63, .055); }
  if (w.k === 'fox') mk(new T.TorusGeometry(.42, .13, 16, 40).rotateX(PI / 2), M('#1d9a8c', { roughness: .85 }), 0, .72, .02, body);
  if (w.k === 'panda') { const r = M('#ff5a4f', { roughness: .85 }); const s = mk(new T.TorusGeometry(.43, .14, 16, 40).rotateX(PI / 2 - .12), r, 0, .7, .03, body); s.scale.y = 1.05; const e = mk(rbox(.24, .52, .1, .05), r, .26, .36, .62, body); e.rotation.set(-.35, .2, .12); }
  // head
  const R = .84, geo = warp(ball(R, 56, 42), v => { const t = v.y / R; v.x *= 1.1 + .1 * step(.35, -.5, t); v.y *= t < 0 ? .86 : .94; v.z *= .95; });
  let fm = fur;
  if (w.k === 'fox') {
    paint(geo, (x, y, z, c) => c.set(w.c).lerp(new T.Color(w.m), step(-.02, -.13, y - abs(x) * .34 + .05) * step(-.15, .15, z)));
    fm = M('#ffffff', { vertexColors: true, roughness: .78, rim: .42 });
  }
  const skull = mk(geo, fm, 0, 0, 0, head); skull.updateMatrixWorld(true);
  const on = (x, y) => { ray.set(V(x, y, 3), V(0, 0, -1)); const h = ray.intersectObject(skull, false)[0]; return h ? { p: h.point, n: h.face.normal.clone() } : { p: V(x, y, R), n: V(0, 0, 1) }; };
  const stick = (o, x, y, off = 0) => { const h = on(x, y); o.position.copy(h.p).addScaledVector(h.n, off); o.quaternion.setFromUnitVectors(V(0, 0, 1), h.n); head.add(o); return o; };
  const EX = w.k === 'pig' ? .36 : .33, EY = .02;
  if (w.k === 'panda') for (const q of [-1, 1]) { const p = new T.Group(), b = egg(p, dark, 0, 0, 0, .2, .255, .05); stick(p, q * .35, -.01, -.012); b.rotation.z = q * -.5; b.castShadow = false; }
  const joy = M('#2a1a16', { roughness: .4 });
  for (const q of [-1, 1]) {
    const e = eye(.1, .135), h = new T.Group(), a = []; stick(e, q * EX, EY, w.k === 'panda' ? .042 : .012); A.eyes.push(e.ball);
    for (let i = 0; i <= 8; i++) { const t = PI * i / 8; a.push([-cos(t) * .115, sin(t) * .1 - .05, .02]); }
    wire(a, .026, w.k === 'panda' ? WHITE : joy, h, 16); h.visible = false; e.add(h); (A.joy = A.joy || []).push(h);
    stick(cheek(.34), q * .58, -.2, .02);
  }
  // muzzle, nose, mouth
  const mz = new T.Group(); head.add(mz); A.mz = mz;
  let mouthY = -.36, mouthZ = .995;
  if (w.k === 'pig') {
    const s = mk(new T.CylinderGeometry(.2, .22, .22, 36).rotateX(PI / 2), M(w.m, { roughness: .6 }), 0, -.15, .86, mz); s.scale.x = 1.2;
    const f = egg(mz, M(w.m, { roughness: .6 }), 0, -.15, .965, .24, .2, .045); f.castShadow = false;
    for (const q of [-1, 1]) egg(mz, M('#c65a70'), q * .085, -.15, 1.003, .036, .058, .018, true);
    mouthY = -.43; mouthZ = .81;
  } else {
    const fx = w.k === 'fox', m = egg(mz, M(w.m, { roughness: .8, rim: .3 }), 0, -.24, fx ? .74 : .72, fx ? .27 : .33, fx ? .2 : .235, fx ? .36 : .26);
    const nc = w.k === 'bunny' ? M('#ff8fa3', { roughness: .3 }) : BLACK; egg(mz, nc, 0, fx ? -.12 : -.11, fx ? 1.07 : .935, w.k === 'bunny' ? .07 : .095, w.k === 'bunny' ? .05 : .066, .06, true);
    mouthY = -.27; mouthZ = fx ? 1.083 : .972;
  }
  const sm = new T.Group(), mz2 = w.k === 'pig' ? [[-.1, .03, -.005], [-.05, -.015, 0], [0, -.03, .004], [.05, -.015, 0], [.1, .03, -.005]] : null;
  if (mz2) wire(mz2, .016, MOUTH, sm); else for (const q of [-1, 1]) wire([[0, .07, -.02], [q * .008, .0, .006], [q * .05, -.032, 0], [q * .1, -.02, -.018], [q * .13, .015, -.04]], .015, MOUTH, sm, 18);
  sm.position.set(0, mouthY, mouthZ); mz.add(sm);
  const op = new T.Group(), D = k => shapeFrom(s => { s.moveTo(-.15 * k, .05 * k); s.quadraticCurveTo(0, .09 * k, .15 * k, .05 * k); s.bezierCurveTo(.15 * k, -.2 * k, -.15 * k, -.2 * k, -.15 * k, .05 * k); });
  mk(puff(D(1), .01, .014), M('#8e2b33', { roughness: .5 }), 0, 0, 0, op).castShadow = false;
  const tg = egg(op, M('#ff8d93', { roughness: .4 }), 0, -.085, .016, .075, .045, .012, true); tg.castShadow = false;
  op.position.set(0, mouthY - .015, mouthZ - (w.k === 'pig' ? .02 : .012)); op.rotation.x = .18; op.scale.setScalar(.001); mz.add(op);
  A.smile = sm; A.open = op;
  // ears
  const ear = (q, x, y, z, f) => { const p = new T.Group(); p.position.set(q * x, y, z); head.add(p); f(p, q); p.userData.q = q; p.userData.r = p.rotation.clone(); A.ears.push(p); };
  for (const q of [-1, 1]) {
    if (w.k === 'bear' || w.k === 'panda') ear(q, .62, .58, -.02, (p) => { p.rotation.z = q * -.7; egg(p, w.k === 'panda' ? dark : fur, 0, .13, 0, .27, .26, .15); egg(p, M(w.in, { roughness: .8 }), 0, .14, .085, .165, .16, .09); });
    if (w.k === 'bunny') ear(q, .3, .66, -.05, (p) => { p.rotation.z = q * -.16; mk(lathe([[0, 0], [.13, .04], [.2, .45], [.16, .85], [0, 1.02]], 30, 30), fur, 0, 0, 0, p).scale.z = .55; mk(lathe([[0, .1], [.07, .14], [.115, .45], [.08, .76], [0, .86]], 24, 24), M(w.in, { roughness: .8 }), 0, 0, .075, p).scale.z = .45; });
    if (w.k === 'fox') ear(q, .5, .5, -.02, (p) => { p.rotation.z = q * -.42; const g2 = paint(lathe([[.3, -.06], [.29, .08], [.2, .34], [.08, .58], [0, .64]], 30, 26), (x, y, z, c) => c.set(w.c).lerp(new T.Color('#5a3427'), step(.36, .46, y))); mk(g2, M('#ffffff', { vertexColors: true, roughness: .78, rim: .42 }), 0, 0, 0, p).scale.z = .55; mk(lathe([[.16, .04], [.16, .1], [.11, .28], [0, .42]], 24, 20), M(w.in, { roughness: .85 }), 0, 0, .1, p).scale.z = .5; });
    if (w.k === 'pig') ear(q, .46, .62, .06, (p) => { p.rotation.set(.35, 0, q * -.5); mk(lathe([[.19, -.06], [.19, .08], [.12, .28], [0, .4]], 28, 24), fur, 0, 0, 0, p).scale.z = .45; mk(lathe([[.11, .02], [.11, .09], [.06, .22], [0, .3]], 22, 18), M(w.in), 0, 0, .06, p).scale.z = .4; });
  }
  if (w.k === 'bunny') { const c = M('#ff5f6d', { roughness: .4 }), b = new T.Group(); b.position.set(.42, .66, .2); b.rotation.z = -.35; b.scale.setScalar(1.35); head.add(b); for (const q of [-1, 1]) { const e = egg(b, c, q * .12, 0, 0, .12, .09, .05); e.rotation.z = q * .3; } egg(b, c, 0, 0, .02, .05); }
  if (w.k === 'pig') { const f = new T.Group(); f.position.set(-.4, .64, .36); f.rotation.set(-.35, -.3, .3); head.add(f); for (let i = 0; i < 5; i++) egg(f, WHITE, cos(i * PI * .4) * .1, sin(i * PI * .4) * .1, 0, .07, .07, .035, true); egg(f, M('#ffc93a'), 0, 0, .03, .058, .058, .04, true); }
  if (w.k === 'bear') { const h = new T.Group(); h.position.set(.0, .76, .06); h.rotation.z = -.1; head.add(h); mk(lathe([[0, .26], [.2, .24], [.33, .1], [.36, 0], [.34, -.03]], 40, 30), M('#ff5f52', { roughness: .75 }), 0, 0, 0, h); const v = mk(lathe([[0, .04], [.3, .03], [.42, 0], [.3, -.015], [0, -.01]], 36, 24), M('#e84b40', { roughness: .75 }), 0, .0, .24, h); v.scale.x = .85; egg(h, M('#ffd23f'), 0, .28, 0, .06, .05, .06, true); }
  // arms: hinge at the shoulder, paw at the end
  const arm = (q) => { const p = new T.Group(), k = new T.Group(); p.position.set(q * .56, .5, .1); body.add(p); p.add(k); mk(lathe([[0, .14], [.13, .1], [.185, -.1], [.2, -.4], [.17, -.47], [0, -.46]], 28, 28), M(w.sleeve, { roughness: .85 }), 0, 0, 0, k); mk(lathe([[0, -.38], [.13, -.4], [.155, -.6], [.17, -.74], [.1, -.87], [0, -.9]], 26, 26), w.k === 'panda' ? dark : fur, 0, 0, 0, k); return p; };
  A.aL = arm(-1); A.aR = arm(1);
  return A;
}

/* ---------- register, scanner, bag ---------- */
const RED = '#ff6a57';
function register() {
  const g = new T.Group(), red = M(RED, { roughness: .42 }), deep = M('#e14f40', { roughness: .45 }), cream = M('#fff4dd', { roughness: .5 }), o = { g };
  mk(rbox(1.66, .34, 1.1, .1), deep, 0, .18, 0, g);
  mk(rbox(1.5, .2, .9, .02), M('#5b2a24'), 0, .185, .12, g);
  const d = o.drawer = new T.Group(); g.add(d); d.position.set(0, .185, 0);
  mk(rbox(1.54, .25, .1, .05), red, 0, 0, .57, d); mk(rbox(.36, .07, .08, .035), cream, 0, 0, .64, d);
  mk(rbox(1.42, .04, .9, .01), M('#8a4a3c'), 0, -.08, .1, d);
  for (let i = 0; i < 9; i++) { const c = coinMesh(); c.position.set(-.55 + (i % 5) * .27, -.02 + (i > 4) * .03, .34 - (i > 4) * .2); c.rotation.set(.3 * sin(i * 7), i, .25 * cos(i * 5)); d.add(c); }
  // console with keys
  mk(rbox(1.5, .34, .95, .14), red, 0, .5, -.06, g);
  const k = new T.Group(); k.position.set(0, .63, .12); k.rotation.x = .52; g.add(k);
  mk(rbox(1.34, .14, .62, .07), cream, 0, 0, 0, k);
  const cs = ['#ffffff', '#ffffff', '#ffffff', '#ffd23f', '#5bc8c0']; o.keys = [];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) o.keys.push(mk(rbox(.19, .09, .14, .04, 3), M(cs[i], { roughness: .35 }), (i - 2) * .24, .09, (r - 1) * .18, k));
  // screen
  mk(rbox(.3, .5, .2, .08), deep, 0, .9, -.3, g);
  const s = o.screen = new T.Group(); s.position.set(0, 1.4, -.22); s.rotation.x = -.12; g.add(s);
  mk(rbox(1.72, .82, .3, .15), red, 0, 0, 0, s); mk(rbox(1.52, .62, .08, .04), M('#1e2c3d', { roughness: .2 }), 0, 0, .13, s);
  o.cv = cnv(512, 208, () => {}); o.map = new T.CanvasTexture(o.cv); o.map.encoding = T.sRGBEncoding;
  const p = new T.Mesh(new T.PlaneGeometry(1.46, .58), flat({ map: o.map })); p.position.z = .172; s.add(p);
  mk(rbox(.62, .06, .1, .03), M('#7c2c24'), 0, .41, 0, s);
  o.lamp = soft(new T.MeshStandardMaterial({ color: '#ffe08a', roughness: .3, emissive: '#ffb400', emissiveIntensity: 0 }), .3); egg(s, o.lamp, .66, .44, 0, .1);
  return o;
}
function terminal() {
  const g = new T.Group(), b = new T.Group(); g.add(b); b.rotation.x = -.5; b.position.y = .16;
  mk(rbox(.5, .72, .14, .07), M('#4a5568', { roughness: .4 }), 0, .2, 0, b);
  const m = soft(new T.MeshStandardMaterial({ color: '#8fe3ff', emissive: '#2fb6e8', emissiveIntensity: .35, roughness: .3 }), 0); mk(rbox(.38, .24, .04, .02), m, 0, .38, .06, b);
  for (let i = 0; i < 9; i++) mk(rbox(.09, .06, .04, .02, 2), WHITE, (i % 3 - 1) * .125, .15 - Math.floor(i / 3) * .09, .07, b);
  return { g, m };
}
function tote() {
  const g = new T.Group(), b = new T.Group(); g.add(b); const W = .62, D = .36, H = 1.02;
  const geo = warp(new T.CylinderGeometry(1, 1, H, 56, 16, true), v => {
    const a = Math.atan2(v.z, v.x), t = v.y / H + .5, e = .42, cx = Math.sign(cos(a)) * abs(cos(a)) ** e, cz = Math.sign(sin(a)) * abs(sin(a)) ** e, k = .9 + .12 * t + .02 * sin(t * 9 + a * 2);
    v.x = cx * W * k; v.z = cz * D * (k + .04 * sin(a * 4) * t); if (t > .98) v.y += .012 * sin(a * 3); v.y += H / 2;
  });
  const m = M('#45a9f2', { roughness: .75, side: T.DoubleSide, rim: .4 }); mk(geo, m, 0, 0, 0, b); mk(rbox(1.1, .05, .62, .02), m, 0, .03, 0, b);
  for (const q of [1, -1]) wire([[-.3, .82, q * .4], [-.3, 1.1, q * .4], [-.2, 1.36, q * .34], [0, 1.44, q * .31], [.2, 1.36, q * .34], [.3, 1.1, q * .4], [.3, .82, q * .4]], .045, M('#2b86d1', { roughness: .7 }), b, 36);
  const h = mk(puff(heart(.46), .02, .02), WHITE, 0, .52, .385, b); h.rotation.x = .04;
  const inn = new T.Group(); b.add(inn);
  return { g, b, inn };
}

/* ---------- light ---------- */
function room(ren) {
  const s = new T.Scene(), box = (c, i, x, y, z, w, h, d) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); s.add(m); };
  const r = new T.Mesh(new T.BoxGeometry(20, 20, 20), new T.MeshBasicMaterial({ color: new T.Color('#f3e6d6')  .multiplyScalar(.36), side: T.BackSide })); s.add(r);
  box('#fffaf0', 4.6, 0, 9.5, 3, 9, .2, 6); box('#eaf6ff', 2.6, -9.5, 4, 3, .2, 8, 6); box('#fff0e0', 2, 9.5, 3, 0, .2, 6, 5); box('#ffd9b0', .3, 0, -9.5, 0, 20, .2, 20);
  const p = new T.PMREMGenerator(ren), e = p.fromScene(s, .04).texture; p.dispose(); return e;
}
function lights(sc, key = .78) {
  sc.add(new T.HemisphereLight('#fff8ef', '#e8a878', .2));
  const k = new T.DirectionalLight('#fff3e0', key); k.position.set(-4.5, 9, 8); k.target.position.set(0, .3, 0); sc.add(k, k.target);
  const b = new T.DirectionalLight('#cfeaff', .3); b.position.set(5, 5, -6); sc.add(b);
  return k;
}
function makeRenderer(o) {
  const r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', ...o });
  r.outputEncoding = T.sRGBEncoding; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; return r;
}

/* ---------- animation clock ---------- */
const E = { lin: t => t, out: t => 1 - (1 - t) ** 3, in: t => t * t, io: t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, back: t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2, spring: t => 1 - exp(-6 * t) * cos(t * 15) };
let jobs = [], now = [];
// run f(0..1) for d ms after a delay; grp lets a whole show be cancelled
function run(d, f, { delay = 0, ease = E.lin, end, grp = 'x' } = {}) { const j = { t: -delay, d, f, ease, end, grp }; jobs.push(j); return j; }
const wait = (ms, f, grp) => run(1, () => {}, { delay: ms, end: f, grp });
function tick(dt) {
  const L = now = jobs; jobs = [];
  for (const j of L) { j.t += dt; if (j.dead) continue; if (j.t < 0) { jobs.push(j); continue; } const k = min(1, j.t / j.d); j.f(j.ease(k), k); if (k < 1) jobs.push(j); else if (j.end) j.end(); }
}
const stop = grp => { for (const j of [...jobs, ...now]) if (j.grp === grp) j.dead = true; jobs = jobs.filter(j => !j.dead); };
function squash(o, a = .3, d = 520, grp) { const b = o.userData.s || 1; run(d, (_, k) => { const s = a * exp(-4.5 * k) * cos(k * 15) * (1 - k); o.scale.set(b * (1 + s * .6), b * (1 - s), b * (1 + s * .6)); }, { grp }); }

/* ---------- the shop ---------- */
let R3, sc, cam, el, W = 1, HH = 1, reg, term, bag, beltTex, beam, line, glow, who = null, tag, slip, on = false, last = 0, acc = 0, clock = 0, pr = 1, slow = 0, halfW = 3.2, nextAt = 0, focus = null, ptr = null;
const CX = -1.4, CZ = -1.62, SX = .18, BX = 2.42, BZ = .18, IZ = .42;
const cb = { beep() {}, pop() {}, land() {}, coin() {}, bag() {} };
const photos = new Map(), live = new Set(), cast = {};
function photo(u) { let t = photos.get(u); if (!t) { t = new T.TextureLoader().load(u, () => { }, undefined, () => { photos.delete(u); }); t.encoding = T.sRGBEncoding; t.anisotropy = 4; photos.set(u, t); if (photos.size > 60) { const [k, v] = photos.entries().next().value; photos.delete(k); v.dispose(); } } return t; }
const seed = s => { let h = 7; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };
const RIMS = ['#ff7d66', '#4fb8f0', '#ffc53d', '#6fcf7a', '#b08cf0'];
const proto = new Map();
function model(it) {
  if (it.img) return good('pack', { map: photo(it.img), rim: RIMS[seed(it.code) % 5] });
  const k = it.icon || it.kind || 'box', id = k === 'box' ? k + seed(it.code) % 12 : k;
  if (!proto.has(id)) proto.set(id, good(k, { seed: seed(it.code) % 12 }));
  return proto.get(id).clone();
}

function build() {
  sc = new T.Scene(); sc.environment = room(R3); cam = new T.PerspectiveCamera(26, 1, 1, 60);
  const k = lights(sc); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); k.shadow.radius = 5; k.shadow.bias = -.0006; k.shadow.normalBias = .03;
  Object.assign(k.shadow.camera, { left: -5.5, right: 5.5, top: 4.5, bottom: -3.5, near: 2, far: 24 });
  const back = new T.Mesh(new T.PlaneGeometry(60, 12.5), flat({ color: '#cdeee6' })); back.position.set(0, 3.4, -5.2); sc.add(back);
  new T.TextureLoader().load('bg.webp', t => { t.encoding = T.sRGBEncoding; t.wrapS = T.MirroredRepeatWrapping; t.repeat.x = 3; t.offset.x = -1; back.material.dispose(); back.material = flat({ map: t }); });
  // counter
  const top = M('#f6dfbd', { roughness: .5, rim: .05 }), front = M('#ffc247', { roughness: .55, rim: .05 });
  mk(rbox(40, .24, 2.3, .11), top, 0, -.12, 0, sc); mk(rbox(40, 12, 2.06, .06), front, 0, -6.2, 0, sc).receiveShadow = false;
  const st = M('#ffd67a', { roughness: .55, rim: .05 }); for (let i = -22; i <= 22; i++) { const m = mk(rbox(.36, 12, .05, .02, 1), st, i * .86, -6.24, 1.03, sc); m.castShadow = m.receiveShadow = false; }
  // belt
  mk(rbox(9.2, .1, 1.34, .05), M('#d7dde6', { roughness: .35, metalness: .2 }), -5.02, .02, IZ, sc);
  beltTex = tex(64, 64, (c) => { c.fillStyle = '#56627a'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#4a556b'; c.fillRect(0, 0, 9, 64); c.fillStyle = '#62708a'; c.fillRect(9, 0, 4, 64); }); beltTex.wrapS = beltTex.wrapT = T.RepeatWrapping; beltTex.repeat.set(34, 1);
  const bl = new T.Mesh(new T.PlaneGeometry(8.9, 1.12).rotateX(-PI / 2), tint(beltTex, { roughness: .8, rim: 0 })); bl.position.set(-4.95, .076, IZ); bl.receiveShadow = true; sc.add(bl);
  // scanner
  mk(rbox(1.0, .1, 1.34, .05), M('#eef2f6', { roughness: .3, metalness: .15 }), SX, .02, IZ, sc);
  const gt = tex(256, 256, (c) => { const q = c.createLinearGradient(0, 0, 256, 256); q.addColorStop(0, '#26384f'); q.addColorStop(1, '#122032'); c.fillStyle = q; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#ff4a4a'; c.lineWidth = 7; c.lineCap = 'round'; c.shadowColor = '#ff2020'; c.shadowBlur = 16; c.translate(128, 128); for (let i = 0; i < 3; i++) { c.rotate(PI / 3); c.beginPath(); c.moveTo(-88, 0); c.lineTo(88, 0); c.stroke(); } });
  const gl = new T.Mesh(new T.PlaneGeometry(.8, 1.02).rotateX(-PI / 2), tint(gt, { roughness: .08, rim: .1, emissive: '#ffffff', emissiveMap: gt, emissiveIntensity: .55 })); gl.position.set(SX, .078, IZ); gl.receiveShadow = true; sc.add(gl); glow = gl.material;
  const bt = tex(64, 128, (c) => { const q = c.createLinearGradient(0, 128, 0, 0); q.addColorStop(0, 'rgba(255,60,60,.85)'); q.addColorStop(1, 'rgba(255,60,60,0)'); c.fillStyle = q; c.beginPath(); c.moveTo(14, 128); c.lineTo(50, 128); c.lineTo(64, 0); c.lineTo(0, 0); c.fill(); });
  beam = new T.Mesh(PLANE, flat({ map: bt, transparent: true, depthWrite: false, opacity: 0, side: T.DoubleSide })); beam.scale.set(1.15, 1.25, 1); beam.position.set(SX, .7, IZ); sc.add(beam);
  line = new T.Mesh(PLANE, flat({ map: radial([[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,70,70,.95)'], [1, 'rgba(255,40,40,0)']]), transparent: true, depthWrite: false, depthTest: false, opacity: 0 })); line.scale.set(1.5, .13, 1); line.position.set(SX, .4, IZ + .5); line.renderOrder = 6; sc.add(line);
  reg = register(); reg.g.position.set(1.16, 0, -.52); reg.g.userData.s = 1; sc.add(reg.g); shade(sc, 2.5, 1.9).position.set(1.16, .012, -.45);
  term = terminal(); term.g.position.set(.0, 0, -.62); term.g.rotation.y = .15; sc.add(term.g); shade(sc, .8, .6).position.set(0, .012, -.6);
  bag = tote(); bag.g.position.set(BX, 0, BZ); sc.add(bag.g); bag.sh = shade(sc, 1.9, 1.3); bag.sh.position.set(BX, .013, BZ);
  // price burst
  tag = { cv: cnv(256, 256, () => {}) }; tag.map = new T.CanvasTexture(tag.cv); tag.map.encoding = T.sRGBEncoding; tag.m = new T.Mesh(PLANE, flat({ map: tag.map, transparent: true, depthTest: false, depthWrite: false })); tag.m.renderOrder = 9; tag.m.visible = false; sc.add(tag.m);
  // receipt
  const rt = tex(128, 256, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 256); c.fillStyle = '#b9c4cf'; for (let i = 0; i < 9; i++) c.fillRect(16, 60 + i * 20, 50 + (i * 37) % 44, 7); c.fillStyle = '#ff7d8c'; c.font = '46px sans-serif'; c.textAlign = 'center'; c.fillText('♥', 64, 44); });
  slip = new T.Mesh(new T.PlaneGeometry(.52, 1.05, 1, 18), tint(rt, { side: T.DoubleSide, roughness: .9, rim: 0 })); slip.castShadow = true; slip.visible = false; sc.add(slip);
  parts(); screen(0);
}
function curl(k) { const P = slip.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const r = Math.floor(i / 2), t = 1 - r / 18, l = t * 1.05 * k, a = l * 1.15; P.setXYZ(i, (i % 2 - .5) * .52, sin(a) / 1.15, (1 - cos(a)) / 1.15 * .75); } P.needsUpdate = true; slip.geometry.computeVertexNormals(); }

/* ---------- confetti, coins, stars ---------- */
let P = [], inst = {};
function parts() {
  const add = (k, geo, mat, n) => { const m = new T.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; m.castShadow = k === 'coin'; sc.add(m); inst[k] = { m, n }; };
  add('coin', lathe([[0, -.026], [.15, -.026], [.17, 0], [.15, .026], [0, .026]], 26, 0, true), M('#ffc42e', { metalness: .35, roughness: .25 }), 40);
  add('conf', rbox(.13, .13, .012, .004, 1), soft(new T.MeshStandardMaterial({ color: '#ffffff', roughness: .5 }), .2), 90);
  add('star', puff(star(.1, .52), .02, .012), flat({ color: '#ffffff' }), 50);
  for (const k of ['conf', 'star']) for (let i = 0; i < inst[k].n; i++) inst[k].m.setColorAt(i, new T.Color('#fff'));
}
const PARTY = ['#ff6a57', '#ffc93a', '#4fb8f0', '#6fcf7a', '#b08cf0', '#ff9fc0'].map(c => new T.Color(c));
function emit(k, n, x, y, z, vx, vy, life, o = {}) {
  for (let i = 0; i < n; i++) { const a = random() * PI * 2, s = .35 + random() * .65; P.push({ k, t: -(o.gap || 0) * i, life, x, y, z, vx: cos(a) * vx * s + (o.dx || 0), vy: vy * (.7 + random() * .5), vz: sin(a) * vx * s * .6 + (o.dz || 0), r: V(random() * 6, random() * 6, random() * 6), w: V(random() * 10 - 5, random() * 10 - 5, random() * 10 - 5), g: o.g ?? 9, c: o.c || PARTY[Math.floor(random() * 6)], s: (o.s || 1) * (.75 + random() * .5), drag: o.drag || 0 }); }
}
const dm = new T.Object3D();
function stepParts(dt) {
  const n = { coin: 0, conf: 0, star: 0 };
  P = P.filter(p => {
    p.t += dt; if (p.t < 0) return true; const s = dt / 1000;
    p.vy -= p.g * s; if (p.drag) { const d = exp(-p.drag * s); p.vx *= d; p.vz *= d; p.vy *= d; }
    p.x += p.vx * s; p.y += p.vy * s; p.z += p.vz * s; p.r.addScaledVector(p.w, s);
    if (p.k === 'coin' && p.y < .06 && p.vy < 0 && abs(p.z) < 1.15) { p.y = .06; p.vy *= -.48; p.vx *= .7; p.vz *= .7; p.w.multiplyScalar(.5); if (!p.hit) { p.hit = 1; cb.coin(); } }
    const q = inst[p.k]; if (n[p.k] < q.n) { const i = n[p.k]++, e = min(1, (p.life - p.t) / 260, p.t / 60 + .2); dm.position.set(p.x, p.y, p.z); dm.rotation.set(p.k === 'star' ? 0 : p.r.x, p.k === 'star' ? 0 : p.r.y, p.r.z); dm.scale.setScalar(max(.001, p.s * e)); dm.updateMatrix(); q.m.setMatrixAt(i, dm.matrix); if (q.m.instanceColor) q.m.setColorAt(i, p.c); }
    return p.t < p.life;
  });
  for (const k in inst) { const m = inst[k].m; m.count = n[k]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}

/* ---------- showing numbers ---------- */
function screen(v) {
  const c = reg.cv.getContext('2d'), s = String(v); c.fillStyle = '#16263a'; c.fillRect(0, 0, 512, 208);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#8dffb0'; c.shadowColor = '#3dff88'; c.shadowBlur = 22; c.font = `800 ${s.length > 4 ? 120 : 168}px ` + FONT; c.fillText(s, 256, 112); c.shadowBlur = 0; reg.map.needsUpdate = true;
}
function burst(v, x, y, z, s = 1.25) {
  const c = tag.cv.getContext('2d'), t = String(v); c.clearRect(0, 0, 256, 256); c.save(); c.translate(128, 128);
  for (const [r, col] of [[122, '#ffffff'], [110, '#ffcf33']]) { c.fillStyle = col; c.beginPath(); for (let i = 0; i <= 160; i++) { const a = i / 160 * PI * 2, q = r * (.93 + .07 * cos(a * 12)); c.lineTo(cos(a) * q, sin(a) * q); } c.fill(); }
  c.fillStyle = '#d93a2b'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${t.length > 4 ? 64 : t.length > 3 ? 84 : t.length > 2 ? 106 : 138}px ` + FONT; c.fillText(t, 0, 8); c.restore(); tag.map.needsUpdate = true;
  const m = tag.m; stop('tag'); m.visible = true; m.quaternion.copy(cam.quaternion);
  run(1300, (_, k) => { const a = k < .25 ? E.back(k / .25) : k > .85 ? 1 - (k - .85) / .15 : 1; m.scale.setScalar(max(.001, s * a)); m.position.set(x, y + E.out(k) * .22, z); m.rotation.z = .12 * sin(k * 9) * (1 - k); }, { grp: 'tag', end: () => { m.visible = false; } });
}

/* ---------- customer acting ---------- */
const REST = [-1.12, .1], POSE = { rest: [REST, REST], give: [REST, [-1.5, -.05]], wave: [REST, [-2.7, .95]], cheer: [[-2.7, .95], [-2.7, .95]], hug: [[-1.42, -.28], [-1.42, -.28]], hold: [REST, [-1.95, .05]] };
function pose(n) { if (who) who.pose = POSE[n]; }
function happy(b, ms) { const w = who; if (!w) return; w.happy = b; if (b && ms) { const id = w.hid = (w.hid || 0) + 1; wait(ms, () => { if (w.hid === id) w.happy = false; }); } }
function talk(ms = 900) { if (who) who.talkT = ms; }
function actor(dt) {
  const w = who; if (!w) return; const s = dt / 1000, t = clock / 1000, d = (a, b, k) => lerp(a, b, 1 - exp(-k * s));
  w.body.scale.set(1 + .008 * sin(t * 2.4), 1 + .014 * sin(t * 2.4 + 1.5), 1 + .008 * sin(t * 2.4));
  // where to look: a moving product, a finger, or around the shop
  let lx = .12 * sin(t * .7), ly = .05 * sin(t * .9); const f = focus || (ptr && ptr.t > clock ? ptr : null);
  if (f) { lx = max(-.75, min(.75, (f.x - w.root.position.x) * .3)); ly = max(-.2, min(.42, (1.25 - f.y) * .3)); }
  w.ry = d(w.ry || 0, lx, 7); w.rx = d(w.rx || 0, ly, 7);
  const vr = (w.ry - (w.py || 0)) / max(s, .001), vy = (w.root.position.y - (w.ph || 0)) / max(s, .001); w.py = w.ry; w.ph = w.root.position.y;
  w.head.rotation.set(w.rx, w.ry, .04 * sin(t * 1.1) + (w.happy ? .09 * sin(t * 11) : 0));
  // floppy ears
  const K = w.w.k === 'bunny' ? 1 : .35; w.ev = (w.ev || 0) + (-(w.ea || 0) * 160 - (w.ev || 0) * 9 - vr * 9 - w.sway * 260) * s; w.ea = (w.ea || 0) + w.ev * s; w.eb = d(w.eb || 0, max(-.5, min(.5, vy * -.13)), 14);
  for (const e of w.ears) { const r = e.userData.r; e.rotation.set(r.x + w.eb * K + .03 * sin(t * 2 + e.userData.q), r.y, r.z + max(-.5, min(.5, w.ea)) * K + e.userData.q * w.eb * -.3 * K); }
  // blink, smile
  w.bl = (w.bl ?? 1500) - dt; if (w.bl < -130) w.bl = 1600 + random() * 2600; const lid = w.bl < 0 ? .08 : 1; w.eyes.forEach((e, i) => { e.visible = !w.happy; e.scale.y = lid; w.joy[i].visible = !!w.happy; });
  w.talkT = (w.talkT || 0) - dt; const mo = w.happy ? 1.15 : w.talkT > 0 ? .45 + .5 * abs(sin(t * 13)) : 0; w.mo = d(w.mo || 0, mo, 22); w.open.scale.set(max(.001, w.mo), max(.001, w.mo), max(.001, w.mo)); w.smile.visible = w.mo < .2;
  const p = w.pose || POSE.rest, W2 = p === POSE.wave ? .32 * sin(t * 14) : p === POSE.cheer ? .22 * sin(t * 16) : 0;
  [[w.aL, p[0], -1], [w.aR, p[1], 1]].forEach(([a, q, g]) => { a.rx = d(a.rx ?? REST[0], q[0], 12); a.rz = d(a.rz ?? REST[1], q[1], 12); a.rotation.set(a.rx, 0, g * (a.rz + W2 * (g > 0 || p === POSE.cheer ? 1 : 0))); });
}
function walk(to, d, grp, end) {
  const w = who, x0 = w.root.position.x, n = max(2, Math.round(abs(to - x0) / .62)), dir = Math.sign(to - x0);
  run(d, (_, k) => { const e = k < .12 ? k * k / .24 : k > .88 ? 1 - (1 - k) * (1 - k) / .24 : (k - .06) / .88, p = e * n * PI; w.root.position.set(lerp(x0, to, e), abs(sin(p)) * .17, CZ); w.sway = .07 * cos(p) * (1 - k * k * k); w.root.rotation.set(0, dir * .3 * sin(k * PI), w.sway); }, { grp, end: () => { w.root.rotation.set(0, 0, 0); w.sway = 0; w.root.position.y = 0; squash(w.body, .07, 400, grp); end && end(); } });
}
function jump(n = 2, h = .28) { const w = who; if (!w) return; stop('jump'); run(n * 330, (_, k) => { w.root.position.y = abs(sin(k * n * PI)) * h * (1 - k * .35); }, { grp: 'jump', end: () => { w.root.position.y = 0; } }); }
function enter(i) {
  clear(); const w = WHO[((i % WHO.length) + WHO.length) % WHO.length]; if (who) sc.remove(who.root);
  who = cast[w.k] || (cast[w.k] = animal(w)); const nx = WHO[(WHO.indexOf(w) + 1) % WHO.length]; stop('next'); if (!cast[nx.k]) wait(3000, () => { cast[nx.k] = animal(nx); }, 'next'); who.sway = 0; who.happy = false; who.pose = POSE.rest; who.root.position.set(-halfW - 1.6, 0, CZ); who.root.rotation.set(0, 0, 0); sc.add(who.root);
  walk(CX, 1250, 'show', () => { pose('wave'); happy(true, 900); talk(700); wait(1000, () => pose('rest'), 'show'); });
}

/* ---------- things that happen ---------- */
function spawn(m, s = 1) { const g = new T.Group(), b = new T.Group(); g.add(b); b.add(m); b.userData.s = s; b.scale.setScalar(s); g.sh = shade(g, 1.15, .75, .085); sc.add(g); live.add(g); g.b = b; return g; }
const kill = g => { sc.remove(g); live.delete(g); if (focus === g.f) focus = null; };
function toBag(g, it, delay) {
  const f = g.f;
  wait(delay, () => {
    const x0 = g.position.x, z0 = g.position.z;
    run(520, (_, k) => { const y = .08 + 4 * 1.55 * k * (1 - k) + k * .55; g.position.x = lerp(x0, BX, k); g.position.z = lerp(z0, BZ, k); g.b.position.y = y; g.b.rotation.z = -k * 1.1; g.b.rotation.y = k * PI * 2; g.sh.visible = false; f.x = g.position.x; f.y = y; g.b.scale.setScalar(lerp(g.b.userData.s, .78, k)); }, { grp: 'item', end: () => { kill(g); stow(it); squash(bag.b, .26); emit('star', 5, BX, 1.1, BZ, 1.3, 2.4, 520, { s: .8 }); cb.bag(); } });
  }, 'item');
}
const tidy = () => { stop('num'); for (const g of [...live]) if (g.num) kill(g); };   // put the counting apples away
let sack = [];
function stow(it) { sack.push(it); if (sack.length > 3) sack.shift(); refill(); }
function refill() { bag.inn.clear(); sack.forEach((it, i) => { const m = model(it), n = sack.length, q = i - (n - 1) / 2; m.position.set(q * .33, .68 + (i % 2) * .1, i % 2 ? -.09 : .03); m.rotation.z = -q * .22; m.scale.setScalar(.62); bag.inn.add(m); }); }
function scanAt(g, it, go) {
  const f = g.f; cb.beep(); go && go(); if (it.p != null) burst(it.p, SX - .05, 1.95, IZ + .3); squash(g.b, .22); emit('star', 10, SX, .6, IZ + .3, 2.4, 2.6, 620);
  run(420, (_, k) => { beam.material.opacity = sin(k * PI) * .9; line.material.opacity = min(1, sin(k * PI) * 2); line.position.y = .95 - abs(k * 2 - 1) * .8 + .05; glow.emissiveIntensity = .55 + sin(k * PI) * 1.4; }, { grp: 'beam', end: () => { beam.material.opacity = line.material.opacity = 0; glow.emissiveIntensity = .55; } });
  run(430, (_, k) => { g.b.position.y = .08 + sin(k * PI) * .34; f.y = .5 + sin(k * PI) * .34; }, { grp: 'item', delay: 60 });
  happy(true, 700);
}
// one product. tap: it rides the belt from the customer; otherwise it was really scanned, so it beeps at once
function item(it, tap, go) {
  tidy();
  const at = max(clock, nextAt), d = at - clock; nextAt = at + (d > 1800 ? 260 : tap ? 620 : 320);
  wait(d, () => {
    const g = spawn(model(it)), f = g.f = { x: SX, y: .5 }; focus = f; g.b.rotation.y = -.12;
    if (!tap) { g.position.set(SX, 0, IZ); scanAt(g, it, go); run(200, k => { g.b.children[0].scale.setScalar(.3 + .7 * k); }, { ease: E.back, grp: 'item' }); toBag(g, it, 820); return; }
    const x0 = CX - .05; pose('give'); wait(420, () => pose('rest'), 'arm'); g.position.set(x0, 0, IZ); f.x = x0;
    run(230, (_, k) => { g.b.position.y = .08 + (1 - k * k) * .75; g.b.children[0].scale.setScalar(.45 + .55 * k); g.sh.scale.set(1.15 * k, .75 * k, 1); }, { grp: 'item', end: () => { squash(g.b, .3); cb.land(); } });
    run(520, (e, k) => { g.position.x = f.x = lerp(x0, SX, e); g.b.rotation.z = -.07 * sin(k * PI); beltTex.offset.x = belt0 - (SX - x0) * e * 34 / 8.9; }, { delay: 270, ease: E.io, grp: 'item', end: () => { belt0 = beltTex.offset.x % 1; beltTex.offset.x = belt0; scanAt(g, it, go); toBag(g, it, 560); } });
  }, 'item');
}
let belt0 = 0;
function drawer(open) { stop('drawer'); const z0 = reg.drawer.position.z; run(open ? 520 : 200, k => { reg.drawer.position.z = lerp(z0, open ? .5 : 0, k); }, { ease: open ? E.spring : E.in, grp: 'drawer' }); reg.open = open; squash(reg.g, open ? .1 : .05, 450, 'drawer'); }
function coins(n = 16) { emit('coin', n, 1.16, .5, .35, 1.5, 4.9, 1700, { gap: 22, dz: .35 }); emit('star', 8, 1.16, .7, .4, 2, 3.2, 700); }
function lamp(ms = 900) { run(ms, (_, k) => { reg.lamp.emissiveIntensity = sin(k * PI) * 1.6 * (.6 + .4 * sin(k * 30)); }, { grp: 'lamp', end: () => { reg.lamp.emissiveIntensity = 0; } }); }
function pay() {
  tidy(); stop('arm'); pose('hold'); const g = spawn(note()); g.sh.visible = false; const f = g.f = { x: CX, y: 1 }; focus = f;
  const a = V(CX + .55, 1.0, -.62), b = V(1.16, .5, .42); g.position.copy(a); g.b.position.y = 0;
  run(240, k => g.b.scale.setScalar(max(.01, k)), { ease: E.back, grp: 'show' });
  run(420, (e, k) => { g.position.lerpVectors(a, b, e); g.position.y += sin(k * PI) * .85; g.rotation.z = sin(k * PI) * -.3; g.rotation.x = -k * 1.2; f.x = g.position.x; f.y = g.position.y; }, { delay: 260, ease: E.io, grp: 'show', end: () => { pose('rest'); kill(g); drawer(true); coins(18); lamp(); } });
}
function receipt() {
  if (reg.open) drawer(false); slip.visible = true; slip.position.set(1.16, 1.8, -.2); slip.rotation.set(-.1, 0, 0); slip.scale.setScalar(1);
  run(560, (_, k) => curl(max(.02, Math.ceil(k * 9) / 9)), { grp: 'show', end: () => {
    const a = slip.position.clone(), b = V(CX + .4, .9, -.7); run(480, (e, k) => { slip.position.lerpVectors(a, b, e); slip.position.y += sin(k * PI) * .5; slip.rotation.z = sin(k * 7) * .4; slip.scale.setScalar(1 - .55 * k); }, { delay: 120, ease: E.io, grp: 'show', end: () => { slip.visible = false; } });
  } });
}
function cheer() { happy(true); pose('cheer'); jump(4, .32); for (const q of [-1, 1]) emit('conf', 34, q * halfW * .8, 1.6, .6, 2.2, 5.6, 2600, { g: 5.2, dx: -q * 1.1, drag: 1.1 }); }
function leave() {
  const w = who; if (!w) return; pose('rest'); focus = { x: BX, y: .8 };
  walk(BX, 900, 'show', () => {
    pose('hug'); const a = bag.g.position.clone(), b = V(BX, .28, CZ + .86);
    run(330, (e, k) => { bag.g.position.lerpVectors(a, b, e); bag.g.position.y += sin(k * PI) * .65; bag.sh.visible = false; }, { ease: E.io, grp: 'show', end: () => { focus = null; const x0 = w.root.position.x; walk(halfW + 2.4, 900, 'show'); run(950, () => { bag.g.position.x = b.x + w.root.position.x - x0; bag.g.position.y = b.y + w.root.position.y; bag.g.rotation.z = w.sway; }, { grp: 'show' }); } });
  });
}
function clear() {
  if (C) cardClose();
  for (const g of ['num', 'item', 'show', 'arm', 'tag', 'jump', 'beam', 'drawer']) stop(g); for (const g of [...live]) { sc.remove(g); } live.clear(); nextAt = 0; focus = null; sack = []; bag.inn.clear();
  tag.m.visible = slip.visible = false; beam.material.opacity = line.material.opacity = 0; reg.g.scale.setScalar(1);
  if (reg.open) drawer(false); else reg.drawer.position.z = 0;
  const far = bag.g.position.distanceTo(V(BX, 0, BZ)) > .05; bag.g.position.set(BX, 0, BZ); bag.g.rotation.set(0, 0, 0); bag.b.scale.setScalar(1); bag.sh.visible = true;
  if (far) run(420, k => bag.b.scale.setScalar(max(.01, k)), { ease: E.back });
}
// where on the page a tapped product should land: in front of the customer
function spot() { const r = el.getBoundingClientRect(), p = V(CX - .05, 1.05, IZ).project(cam), s = r.height / (2 * Math.tan(cam.fov * PI / 360) * cam.position.length()) * .62; return { left: r.left + (p.x + 1) / 2 * r.width - s / 2, top: r.top + (1 - p.y) / 2 * r.height - s / 2, width: s, height: s }; }
function setBag(list) { sack = list.slice(-3); refill(); }
// number game: that many apples drop one by one into a single row, easy to count
function apples(n) {
  tidy(); tag.m.visible = false;
  for (let i = 0; i < n; i++) wait(i * 150, () => {
    const gap = min(.86, 5.6 / n), z = min(.72, gap * .95), g = spawn(model({ icon: 'apple' }), z); g.num = true;
    g.position.set((i - (n - 1) / 2) * gap - (n < 6 ? .5 : 0), 0, .78); g.b.rotation.y = random() * .5 - .25; g.f = { x: g.position.x, y: .4 }; focus = g.f;
    run(230, (_, k) => { g.b.position.y = .08 + (1 - k * k) * 1.9; g.sh.scale.set(.8 * k, .5 * k, 1); }, { grp: 'num', end: () => { squash(g.b, .34, 460, 'num'); cb.pop(i); } });
    wait(3600 + n * 110 - i * 60, () => run(220, (_, k) => g.b.scale.setScalar(max(.01, z * (1 - k))), { grp: 'num', end: () => kill(g) }), 'num');
  }, 'num');
  burst(n, 1.16, 2.35, .5, 1.5); happy(true, 900);
}
function hello() { if (!who) return; stop('arm'); pose('wave'); happy(true, 1000); jump(2, .24); wait(1100, () => pose('rest'), 'arm'); }

/* ---------- paying by card: the child moves the card to the reader, then tears off the receipt ----------
   Everything here lives in "hero", a group in front of the camera measured in screen heights. */
let C = null, hero = null;
const PW = .66, PL = .95, CARD = 1.2;          // receipt size and card scale, in reader units (the reader is 1.72 tall)
const CARDMAP = once(() => tex(688, 432, (c) => {
  const g = c.createLinearGradient(0, 0, 688, 432); g.addColorStop(0, '#8f7bff'); g.addColorStop(.55, '#5f7cf6'); g.addColorStop(1, '#36b5e8'); c.fillStyle = g; c.fillRect(0, 0, 688, 432);
  c.fillStyle = 'rgba(255,255,255,.13)'; for (const [x, y, r] of [[600, 60, 190], [520, 400, 150], [60, 420, 120]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  c.fillStyle = '#ffd86b'; c.beginPath(); c.roundRect ? c.roundRect(58, 128, 112, 86, 16) : c.rect(58, 128, 112, 86); c.fill(); c.strokeStyle = '#c99a2c'; c.lineWidth = 4; c.beginPath(); c.moveTo(58, 171); c.lineTo(100, 171); c.moveTo(128, 171); c.lineTo(170, 171); c.moveTo(100, 128); c.lineTo(100, 214); c.moveTo(128, 128); c.lineTo(128, 214); c.stroke();
  c.strokeStyle = '#fff'; c.lineWidth = 11; c.lineCap = 'round'; for (const r of [24, 46, 68]) { c.beginPath(); c.arc(196, 171, r, -.75, .75); c.stroke(); }
  c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.font = '700 50px ' + FONT; c.fillText('1234  5678  8888', 58, 296); c.font = '700 32px ' + FONT; c.fillText('★ ★ ★ ★ ★', 58, 368);
  // a little bear
  c.translate(560, 336); c.fillStyle = '#ffe3bd'; for (const x of [-38, 38]) { c.beginPath(); c.arc(x, -38, 20, 0, 7); c.fill(); } c.beginPath(); c.ellipse(0, 0, 60, 52, 0, 0, 7); c.fill(); c.fillStyle = '#4a2f24'; for (const x of [-23, 23]) { c.beginPath(); c.arc(x, -4, 7, 0, 7); c.fill(); } c.beginPath(); c.ellipse(0, 10, 8, 6, 0, 0, 7); c.fill(); c.strokeStyle = '#4a2f24'; c.lineWidth = 5; c.beginPath(); c.arc(0, 15, 13, .3, PI - .3); c.stroke();
}));
function bigCard() {
  const g = new T.Group(), s = rrect(.86, .54, .06); mk(puff(s, .004, .008), M('#5a66d8', { roughness: .3 }), 0, 0, 0, g);
  const f = mk(fitUV(new T.ShapeGeometry(rrect(.868, .548, .064), 8), .868, .548), tint(CARDMAP(), { roughness: .22, rim: .1 }), 0, 0, .0105, g); f.castShadow = false; return g;
}
// a hand that pinches the card from below
function cardHand() {
  const g = new T.Group(), k = M('#ffcfa6', { roughness: .62, rim: .3 }), cap = (x, y, z, r, l, rz, rx = 0) => { const m = mk(new T.CapsuleGeometry(r, l, 8, 20), k, x, y, z, g); m.rotation.set(rx, 0, rz); return m; };
  mk(rbox(.44, .34, .3, .14, 6), k, .13, -.47, -.07, g);
  for (let i = 0; i < 3; i++) cap(.02 + i * .01, -.38 - i * .105, .09, .062, .17, PI / 2 - .12);
  cap(-.06, -.33, -.09, .07, .3, .12); cap(.17, -.24, .085, .076, .2, .38); egg(g, M('#ffe6d2', { roughness: .35 }), .118, -.128, .145, .042, .052, .018, true);
  const w = new T.Group(); w.position.set(.2, -.6, -.07); w.rotation.z = .16; g.add(w);
  mk(new T.CylinderGeometry(.135, .14, .24, 28), k, 0, -.08, 0, w); mk(rbox(.4, .14, .36, .07), WHITE, 0, -.22, 0, w); mk(new T.CylinderGeometry(.18, .23, 1.5, 32), M('#ff7d66', { roughness: .8 }), 0, -1.02, 0, w);
  return g;
}
function bigReader() {
  const g = new T.Group(), o = { g }, dk = M('#455168', { roughness: .42 }), red = M(RED, { roughness: .42 });
  mk(rbox(1.1, 1.78, .22, .11), red, 0, 0, -.07, g); mk(rbox(1, 1.7, .26, .12), dk, 0, 0, .02, g);
  mk(rbox(1.02, .36, .4, .13), M('#56637d', { roughness: .4 }), 0, .7, .05, g); mk(rbox(PW + .12, .05, .12, .024), M('#1c2433', { roughness: .5 }), 0, .872, .08, g);
  for (const r of [.05, .1, .15]) { const a = []; for (let i = -4; i <= 4; i++) a.push([-.05 + cos(i * .19) * r, .69 + sin(i * .19) * r, .256]); wire(a, .011, WHITE, g, 12); }
  mk(rbox(.84, .56, .06, .03), M('#1b2534', { roughness: .25 }), 0, .2, .14, g);
  o.cv = cnv(512, 328, () => { }); o.map = new T.CanvasTexture(o.cv); o.map.encoding = T.sRGBEncoding; const p = new T.Mesh(new T.PlaneGeometry(.77, .49), flat({ map: o.map })); p.position.set(0, .2, .172); g.add(p);
  const ky = M('#eef2f8', { roughness: .35 }); for (let i = 0; i < 9; i++) mk(rbox(.22, .12, .06, .035, 3), ky, (i % 3 - 1) * .28, -.2 - Math.floor(i / 3) * .155, .16, g);
  ['#ff6a57', '#ffc93a', '#43c871'].forEach((c, i) => mk(rbox(.22, .13, .07, .035, 3), M(c, { roughness: .35 }), (i - 1) * .28, -.68, .16, g));
  return o;
}
// what the reader shows: the price and a card that swings in, then a big tick
function readerScreen(mode, total, t = 0) {
  const c = hero.rd.cv.getContext('2d'), ok = mode === 'ok'; c.fillStyle = ok ? '#27c36a' : '#dff3ff'; c.fillRect(0, 0, 512, 328); c.textAlign = 'center'; c.textBaseline = 'middle';
  if (ok) { const k = min(1, t / 260); c.strokeStyle = '#fff'; c.lineWidth = 44; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(166, 168); c.lineTo(166 + 62 * min(1, k * 2.4), 168 + 62 * min(1, k * 2.4)); if (k > .42) { const q = (k - .42) / .58; c.lineTo(228 + 124 * q, 230 - 132 * q); } c.stroke(); }
  else {
    c.fillStyle = '#1d3b57'; c.font = `800 ${String(total).length > 4 ? 92 : 118}px ` + FONT; c.fillText('$' + total, 256, 86); const s = (t % 1500) / 1500, x = 256 - 70 * E.out(min(1, s * 2)) + 70;
    c.save(); c.translate(x - 60, 232); c.rotate(-.12); c.fillStyle = '#6f78f2'; c.beginPath(); c.rect(-66, -42, 132, 84); c.fill(); c.fillStyle = '#ffd86b'; c.fillRect(-48, -12, 32, 26); c.restore();
    c.strokeStyle = '#2f9be8'; c.lineWidth = 13; c.lineCap = 'round'; for (let i = 0; i < 3; i++) { c.globalAlpha = s * 3 > i ? 1 : .2; c.beginPath(); c.arc(292, 232, 32 + i * 27, -.7, .7); c.stroke(); } c.globalAlpha = 1;
  }
  hero.rd.map.needsUpdate = true;
}
function makeHero() {
  hero = { g: new T.Group() }; hero.rd = bigReader(); hero.card = new T.Group(); hero.card.add(bigCard()); hero.hand = cardHand(); hero.card.add(hero.hand);
  hero.rings = [0, 1, 2].map(() => { const m = new T.Mesh(new T.TorusGeometry(.5, .03, 8, 44), flat({ color: '#37e07f', transparent: true, opacity: 0, depthWrite: false })); m.position.set(0, .25, .55); hero.rd.g.add(m); return m; });
  hero.pad = new T.Mesh(PLANE, flat({ map: radial([[0, 'rgba(120,230,255,0)'], [.55, 'rgba(120,230,255,.0)'], [.75, 'rgba(90,215,255,.75)'], [1, 'rgba(120,230,255,0)']]), transparent: true, depthWrite: false })); hero.pad.position.set(0, .2, .3); hero.rd.g.add(hero.pad);
  // receipt: a strip that grows out of the slot, and the stub that stays behind
  hero.pap = new T.Group(); hero.map = new T.CanvasTexture(cnv(4, 4, () => { })); hero.map.encoding = T.sRGBEncoding; hero.map.anisotropy = 4;
  hero.sheet = new T.Mesh(new T.PlaneGeometry(PW, PL, 1, 26), tint(hero.map, { side: T.DoubleSide, roughness: .9, rim: 0, alphaTest: .5, emissive: '#ffffff', emissiveMap: hero.map, emissiveIntensity: .42 })); hero.sheet.castShadow = hero.sheet.receiveShadow = true; hero.sheet.frustumCulled = false; hero.pap.add(hero.sheet);
  const z = shapeFrom(s => { s.moveTo(-PW / 2, -.03); s.lineTo(PW / 2, -.03); for (let i = 0; i <= 22; i++) s.lineTo(PW / 2 - i * PW / 22, i % 2 ? .035 : .012); }); hero.stub = mk(new T.ShapeGeometry(z), WHITE, 0, .895, .09, hero.rd.g); hero.stub.visible = false;
  const hm = new T.TextureLoader().load('art.webp'); hm.encoding = T.sRGBEncoding; const hg = new T.PlaneGeometry(1, 1), U = hg.attributes.uv; for (let i = 0; i < 4; i++) U.setXY(i, U.getX(i) / 5, U.getY(i) / 4);
  hero.point = new T.Mesh(hg, flat({ map: hm, transparent: true, depthTest: false, depthWrite: false, opacity: 0 })); hero.point.renderOrder = 8;
  hero.rd.g.traverse(m => { m.castShadow = false; }); hero.g.add(hero.rd.g, hero.card, hero.point); sc.add(hero.g);
}
function feed(k) { const P = hero.sheet.geometry.attributes.position, out = k * PL; for (let i = 0; i < P.count; i++) { const u = max(0, out - Math.floor(i / 2) / 26 * PL), a = u * .7; P.setXYZ(i, (i % 2 - .5) * PW, sin(a) / .7, (1 - cos(a)) / .7); } P.needsUpdate = true; hero.sheet.geometry.computeVertexNormals(); }
// the close-up: where the camera ends, and where reader and card sit on the screen
function closeUp(w, h) {
  const a = w / h, up = a < 1, t = Math.tan(cam.fov * PI / 360), vh = up ? max(6.4, 2.7 / a) : 4.5, d = vh / 2 / t, cx = up ? CX : CX + (.5 - .24) * vh * a, cy = up ? 1.5 - .22 * vh : .95;
  const e = .24, dir = V(0, sin(e), cos(e)), D = d - 3.6; return { a, up, d, cx, cy, e, pos: V(cx, cy, 0).addScaledVector(dir, d), D, s: 2 * D * t, rk: (up ? min(.385, a * .9) : .53) / 1.72, rx: up ? 0 : .2 * a, ry: up ? -.055 : -.19, hx: up ? -.02 : -.2 * a, hy: up ? -.325 : -.2 };
}
function placeHero() {
  const w = el.clientWidth, h = el.clientHeight, f = C.f = closeUp(w, h), m = new T.Matrix4().lookAt(f.pos, V(f.cx, f.cy, 0), V(0, 1, 0)), g = hero.g;
  g.quaternion.setFromRotationMatrix(m); g.position.copy(f.pos).add(V(0, 0, -f.D).applyQuaternion(g.quaternion)); g.scale.setScalar(f.s); g.updateMatrixWorld(true);
}
const heroAt = (x, y, z) => hero.g.worldToLocal(V(x, y, z));
const home = () => V(C.f.hx, C.f.hy, .05), spotR = () => V(C.f.rx, C.f.ry + .22 * C.f.rk, .5 * C.f.rk);
// slide the camera between the shop and the close-up without a cut
function aim() {
  const w = el.clientWidth, h = el.clientHeight, f = C.f, b = C.base, z = C.z, p = b.pos.clone().lerp(f.pos, z), q = b.q.clone().slerp(hero.g.quaternion, z), fw = lerp(b.w, w, z), fh = lerp(b.h, h, z);
  cam.position.copy(p); cam.quaternion.copy(q); cam.aspect = fw / fh; cam.setViewOffset(fw, fh, 0, 0, w, h);
}
function cardOpen(o) {
  if (!hero) makeHero(); tidy(); if (C) cardClose();
  // the page has just made the canvas fill the screen; W and HH still hold the size of the stage
  C = { ...o, st: 'in', t: 0, z: 0, base: { pos: cam.position.clone(), q: cam.quaternion.clone(), w: W, h: HH }, p: V(), v: V(), pull: 0, says: 0 };
  hero.g.visible = true; hero.pap.removeFromParent(); hero.rd.g.add(hero.pap); hero.pap.position.set(0, .885, .085); hero.pap.rotation.set(0, 0, 0); hero.pap.scale.setScalar(1); hero.pap.visible = hero.stub.visible = false; hero.point.material.opacity = 0; hero.hand.visible = true;
  hero.map.dispose(); hero.map.image = o.slip; hero.map.needsUpdate = true; placeHero(); fit(); readerScreen('wait', o.total); term.g.visible = false;
  const f = C.f, a = heroAt(0, .4, -.5), c = heroAt(CX + .5, .9, -.6), R = hero.rd.g, K = hero.card; pose('hold'); wait(500, () => pose('rest'), 'card');
  run(700, e => { if (C) { C.z = e; aim(); } }, { ease: E.io, grp: 'card' });
  run(720, (e, k) => { R.position.lerpVectors(a, V(f.rx, f.ry, 0), e); R.scale.setScalar(lerp(.07, f.rk, e)); R.rotation.set(-.5 * (1 - k), .5 * (1 - k), 0); }, { ease: E.back, grp: 'card' });
  K.position.copy(c); K.scale.setScalar(.001); run(620, (e, k) => { C.p.lerpVectors(c, home(), e); K.position.copy(C.p); K.scale.setScalar(max(.001, lerp(.1, f.rk * CARD, e))); K.rotation.z = .5 * (1 - k); }, { delay: 260, ease: E.out, grp: 'card', end: () => { C.st = 'wait'; C.t = 0; } });
  hero.hand.visible = false; run(340, e => { hero.hand.visible = true; hero.hand.position.y = -1.3 * (1 - e); }, { delay: 640, ease: E.out, grp: 'card' });
}
function cardClose() {
  stop('card'); C = null; if (hero) { hero.g.visible = false; hero.hand.visible = true; } term.g.visible = true; focus = null; cam.clearViewOffset(); W = 0;
}
function cardRead() {
  const K = hero.card, R = hero.rd.g, a = C.p.clone(), b = spotR(), s = C.f.rk; C.st = 'read'; C.t = 0; hero.point.material.opacity = 0;
  run(130, e => { K.position.lerpVectors(a, b, e); K.rotation.set(-.08, 0, .03); }, { ease: E.out, grp: 'card', end: () => {
    C.on('read'); happy(true, 1600); lamp(); const t0 = clock; run(420, () => readerScreen('ok', C.total, clock - t0), { grp: 'card' });
    run(260, (_, k) => { R.scale.setScalar(s * (1 + .05 * sin(k * PI))); }, { grp: 'card' });
    hero.rings.forEach((r, i) => run(700, (_, k) => { r.scale.setScalar(.5 + k * 1.9); r.material.opacity = (1 - k) * .95; }, { delay: i * 130, grp: 'card', end: () => { r.material.opacity = 0; } }));
    const p = hero.g.localToWorld(b.clone()); emit('star', 16, p.x, p.y, p.z + .4, 2.6, 3, 800, { g: 5, s: 1.1 });
    wait(330, () => C.on('ok'), 'card');
    // the hand takes the card away again
    const out = V(C.f.hx + (C.f.up ? .25 : -.1), -1, .1); run(620, e => { K.position.lerpVectors(b, out, e); K.rotation.z = -.3 * e; }, { delay: 560, ease: E.in, grp: 'card' });
    wait(1500, print, 'card');
  } });
}
function print() {
  C.st = 'print'; C.on('print'); hero.pap.visible = true; const s = C.f.rk;
  run(1700, (_, k) => { const n = k * 11, f = n % 1; feed(max(.03, min(1, (Math.floor(n) + min(1, f * 1.7)) / 11))); hero.rd.g.position.x = C.f.rx + (k < 1 ? .0016 * sin(clock * .09) : 0); hero.rd.g.scale.setScalar(s); }, { grp: 'card', end: () => { C.st = 'tear'; C.t = 0; C.pull = 0; squash(hero.sheet, .05, 400, 'card'); } });
}
function rip() {
  if (C.st !== 'tear') return; C.st = 'held'; C.t = 0; C.on('rip'); hero.point.material.opacity = 0; hero.stub.visible = true; hero.g.attach(hero.pap); C.v.set(0, .5, 0); happy(true, 1200);
  const p = hero.rd.g.localToWorld(V(0, .95, .2)); emit('conf', 12, p.x, p.y, p.z, 1, 1.6, 900, { g: 5, s: .45, c: new T.Color('#ffffff') });
}
// the paper goes to the customer, the reader back to the counter, the camera back to the shop
function give() {
  C.st = 'out'; const P = hero.pap, a = P.position.clone(), b = heroAt(CX + .25, .95, -.55), s = P.scale.x, r = P.rotation.z, R = hero.rd.g, f = C.f, e0 = heroAt(0, .4, -.5); pose('hug');
  run(620, (e, k) => { P.position.lerpVectors(a, b, e); P.position.y += .07 * sin(k * PI); P.rotation.z = lerp(r, 0, k) + .5 * sin(k * 9) * (1 - k); P.scale.setScalar(s * lerp(1, .32, e)); }, { ease: E.io, grp: 'card', end: () => { P.visible = false; happy(true, 1500); emit('star', 10, CX + .25, 1, -.4, 2, 2.6, 700); } });
  run(560, e => { R.position.lerpVectors(V(f.rx, f.ry, 0), e0, e); R.scale.setScalar(lerp(f.rk, .07, e)); R.rotation.x = -.5 * e; }, { delay: 620, ease: E.io, grp: 'card' });
  run(700, e => { C.z = 1 - e; aim(); }, { delay: 620, ease: E.io, grp: 'card', end: () => { const on = C.on; cardClose(); on('back'); } });
}
// finger: 'down', 'move' or 'up'. A tap works too: the card, or the tear, then finishes by itself
function cardTouch(type, x, y) {
  if (!C) return; const w = el.clientWidth, h = el.clientHeight;
  if (type === 'down') { C.from = [x, y]; C.far = 0; C.auto = false; } else if (C.from) C.far = max(C.far, Math.hypot(x - C.from[0], y - C.from[1]));
  if (type === 'up') { const tap = C.from && C.far < 16; C.fin = C.from = null; if (C.st === 'wait' && tap) C.auto = true; else if (C.st === 'tear') { if (tap) rip(); } else if (C.st === 'held') give(); C.t = 0; return; }
  if (!C.from) return; C.fin = V((x / w - .5) * w / h, .5 - y / h, 0); C.t = 0;
  if (C.st === 'tear') { C.side = x < C.from[0] ? 1 : -1; C.pull = min(1, C.far / 80); if (C.pull >= 1) rip(); }
}
function cardTick(dt) {
  if (!C) return; const s = dt / 1000, k = C.f.rk, K = hero.card, d = (a, b, q) => lerp(a, b, 1 - exp(-q * s)); C.t += dt;
  if (C.st === 'wait') {
    readerScreen('wait', C.total, clock); const goal = home(), to = spotR();
    if (C.auto) goal.copy(to); else if (C.fin) goal.set(C.fin.x, C.fin.y + .22 * k, lerp(.05, to.z, .8));
    else if (C.t > 1500) { const q = ((C.t - 1500) % 2600) / 2600, g = q < .7 ? sin(q / .7 * PI) : 0; goal.lerp(to, g * .5); if (C.t > 8000 * (C.says + 1) && C.says < 3) { C.says++; C.on('hint'); } }
    const ox = C.p.x; C.p.set(d(C.p.x, goal.x, C.fin ? 20 : 7), d(C.p.y, goal.y, C.fin ? 20 : 7), d(C.p.z, goal.z, 10)); K.position.copy(C.p); K.rotation.z = d(K.rotation.z, max(-.35, min(.35, (ox - C.p.x) / max(s, .004) * .5)), 9); K.rotation.x = d(K.rotation.x, -.1, 6); K.scale.setScalar(k * CARD);
    const g = .5 + .5 * sin(clock / 260); hero.pad.scale.setScalar(1.15 + .18 * g); hero.pad.material.opacity = .35 + .6 * g;
    const p = hero.g.localToWorld(C.p.clone()); focus = { x: p.x, y: p.y };
    if ((C.fin || C.auto) && abs(C.p.x - to.x) < .7 * k && abs(C.p.y - to.y) < .72 * k) cardRead();
  } else hero.pad.material.opacity = 0;
  if (C.st === 'tear') {
    const P = hero.pap, idle = !C.fin && C.t > 700, w = idle ? max(0, sin((C.t - 700) / 420)) : 0; if (!C.fin) { C.pull = d(C.pull, 0, 10); C.side = C.side || -1; }
    P.rotation.z = d(P.rotation.z, (C.pull * .4 + w * .07) * C.side, 22); P.position.x = -C.side * (PW / 2) * (1 - cos(P.rotation.z)) ; P.position.y = .885 + abs(sin(P.rotation.z)) * PW / 2;
    const q = ((C.t - 700) % 1500) / 1500, H = hero.point; H.material.opacity = idle ? sin(min(1, q * 1.15) * PI) : 0; H.scale.setScalar(.62 * k); H.position.set(C.f.rx + (.22 + .42 * E.io(q)) * k, C.f.ry + (1.12 + .3 * E.io(q)) * k, .6 * k);
    if (C.t > 5000 * (C.says2 || 0) + 900 && (C.says2 || 0) < 3) { C.says2 = (C.says2 || 0) + 1; C.on('tear'); }
  }
  if (C.st === 'held') {
    const P = hero.pap, t = C.fin ? V(C.fin.x, C.fin.y - .3 * k, .25) : V(C.f.rx * .6, C.f.ry + .75 * k, .25), ox = P.position.x; P.position.set(d(P.position.x, t.x, 14), d(P.position.y, t.y, 14), d(P.position.z, t.z, 8)); P.rotation.z = d(P.rotation.z, max(-.6, min(.6, (ox - P.position.x) / max(s, .004) * .7)) + .06 * sin(clock / 160), 10);
    if (C.t > (C.fin ? 6000 : 1100)) give();
  }
}

/* ---------- touch on the stage ---------- */
function poke(px, py) {
  const r = el.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((px - r.left) / r.width * 2 - 1, 1 - (py - r.top) / r.height * 2), cam);
  const hit = o => ray.intersectObject(o, true)[0], L = [['bag', bag.g], ['reg', reg.g], ['cust', who && who.root]].map(([k, o]) => [k, o && hit(o)]).filter(a => a[1]).sort((a, b) => a[1].distance - b[1].distance)[0];
  const p = L ? L[1].point : ray.ray.at(13, V()); ptr = { x: p.x, y: p.y, t: clock + 1400 }; emit('star', 7, p.x, p.y, p.z + .3, 1.7, 1.9, 560, { g: 5 });
  if (L && L[0] === 'bag') squash(bag.b, .24);
  return L ? L[0] : '';
}

/* ---------- frame loop ---------- */
function size(w, h) { W = w; HH = h; R3.setPixelRatio(min(pr, sqrt(2.6e6 / (w * h)))); R3.setSize(w, h, false); }
function fit() {
  const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
  if (C) { size(w, h); placeHero(); aim(); if (C.st === 'wait' || C.st === 'tear') { hero.rd.g.position.set(C.f.rx, C.f.ry, 0); hero.rd.g.scale.setScalar(C.f.rk); } draw(); return; }
  const a = w / h, t = Math.tan(cam.fov * PI / 360), vw = 6.3, vh = 4.6, d = max(vw / 2 / t / a, vh / 2 / t), hh = d * t; halfW = hh * a;
  const low = -.72, cy = low + hh, el2 = .3; cam.aspect = a; cam.position.set(0, cy + sin(el2) * d, cos(el2) * d); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix(); size(w, h); draw();
}
function draw() { R3.render(sc, cam); }
function advance(dt) { clock += dt; tick(dt); cardTick(dt); actor(dt); stepParts(dt); }
function frame(t) {
  if (!on) return; requestAnimationFrame(frame);
  const dt = min(60, t - last), busy = C || jobs.length || P.length; if (!busy && t - last < 30) return; last = t; if (dt <= 0) return;
  if (el.clientWidth !== W || el.clientHeight !== HH) fit();
  advance(dt); draw();
  // an old iPad that cannot keep up gets fewer pixels
  if (busy && dt < 59) { slow = lerp(slow, dt, .04); if (slow > 27 && pr > 1) { pr = max(1, pr - .5); slow = 16; fit(); } }
}
function power(b) { if (b === on) return; on = b; if (b) { last = performance.now(); slow = 16; requestAnimationFrame(frame); } }

window.Shop3D = {
  init(box, hooks) {
    try {
      el = box; R3 = makeRenderer({}); pr = min(window.devicePixelRatio || 1, 2); Object.assign(cb, hooks); build(); fit();
      const c = R3.domElement; c.addEventListener('webglcontextrestored', () => { sc.environment = room(R3); }); box.prepend(c); return true;
    } catch (e) { console.warn('3D off', e); return false; }
  },
  power, enter, item, pay, receipt, cheer, leave, clear, setBag, apples, hello, poke, screen, talk, drawer, coins, fit, spot, cardOpen, cardTouch, cardClose, cardState: () => C && C.st, slipReady: () => { if (hero) hero.map.needsUpdate = true; },
  isOpen: () => !!reg.open,
  info: () => ({ ...R3.info.render, pr, slow, programs: R3.info.programs.length }),
  step(ms) { for (let i = 0; i < ms; i += 16) advance(16); draw(); },
  kit: { T, M, mk, rbox, lathe, egg, wire, puff, star, heart, shapeFrom, rrect, tex, cnv, flat, tint, face, good, note, card, coinMesh, animal, WHO, register, room, lights, makeRenderer, GOODS, WHITE, BLACK, V, warp, paint, step, FONT, soft, eye, cheek, tote }
};
})();
