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
// canvas roundRect arrived in Safari 16; iPads that stay on iOS 15 draw the same shape with arcs
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
  r = min(+r || 0, abs(w) / 2, abs(h) / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
};
const FONT = "ui-rounded,'SF Pro Rounded','Arial Rounded MT Bold',Huninn,system-ui,sans-serif";

/* ---------- materials: soft vinyl with a light edge ---------- */
const mats = new Map();
// LOOK.value is the contrast of every soft material: 1 = as drawn, .9 = 10% softer (pulled toward middle grey, on screen colours)
const LOOK = { value: .9 };
function soft(m, rim) {
  m.onBeforeCompile = s => {
    s.uniforms.uRim = { value: rim }; s.uniforms.uCon = LOOK;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim;\nuniform float uCon;')
      .replace('#include <dithering_fragment>', 'gl_FragColor.rgb=mix(vec3(.5),gl_FragColor.rgb,uCon);\n#include <dithering_fragment>')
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

/* ---------- helpers for the bigger shop ----------
   o.col: the product's main colour (the biggest surface), chosen in the back office. Pictures printed on a product keep their colours. */
const col = (o, def, p = {}) => M(o.col || def, p);
// a surface with a colour gradient, or one plain colour when the back office picked one
function skin(par, o, geo, f, p = {}, x = 0, y = 0, z = 0) { return o.col ? mk(geo, M(o.col, p), x, y, z, par) : mk(paint(geo, f), M('#ffffff', { vertexColors: true, ...p }), x, y, z, par); }
const LEAF = shapeFrom(s => { s.moveTo(0, 0); s.quadraticCurveTo(.45, .36, 1, 0); s.quadraticCurveTo(.45, -.36, 0, 0); });
function leaf(par, x, y, z, s, rz = 0, ry = 0, c = '#58bb4f') { const m = mk(puff(LEAF, .03, .015), M(c, { roughness: .45 }), x, y, z, par); m.scale.set(s, s, 1); m.rotation.set(0, ry, rz); return m; }
// little bumps (seeds, sesame, rice grains) on chosen points of a surface, as one instanced mesh
function studs(par, geo, mat, r, f, sh = [1, 1.5, .6], at = [0, 0, 0]) {
  const P = geo.attributes.position, N = geo.attributes.normal, L = [], q = new T.Object3D();
  for (let i = 0; i < P.count; i++) { const p = V().fromBufferAttribute(P, i), n = V().fromBufferAttribute(N, i); if (f(i, p, n)) L.push([p, n]); }
  const geo2 = BALLS.clone(), box = new T.Box3(), m = new T.InstancedMesh(geo2, mat, L.length);
  L.forEach(([p, n], k) => { q.position.copy(p).addScaledVector(n, r * .25); q.lookAt(p.clone().add(n)); q.rotateZ(k * 2.4); q.scale.set(r * sh[0], r * sh[1], r * sh[2]); q.updateMatrix(); m.setMatrixAt(k, q.matrix); box.expandByPoint(q.position); });
  box.expandByScalar(r * 2); geo2.boundingBox = box; geo2.boundingSphere = box.getBoundingSphere(new T.Sphere());
  m.position.set(...at); m.castShadow = false; par.add(m); return m;
}
// a label printed all round a bottle or can; the picture's middle faces the front. px = pixels per unit
function wrapTex(r, h, draw) { const W = 1024, H = Math.max(32, Math.round(W * h / (2 * PI * r))); return tex(W, H, c => draw(c, W, H, W / (2 * PI * r))); }
// sits a little outside the bottle, whose smooth profile can bulge past r
function band(par, r, h, y, map, o = {}) { return mk(new T.CylinderGeometry(r + .008, r + .008, h, 48, 1, true, PI), tint(map, { roughness: .45, ...o }), 0, y, 0, par); }
// a flat picture on the front of a box
function sticker(par, w, h, x, y, z, draw) { const t = tex(256, Math.round(256 * h / w), (c) => draw(c, 256, Math.round(256 * h / w))); const m = mk(fitUV(new T.ShapeGeometry(rrect(w, h, min(w, h) * .14), 6), w, h), tint(t, { roughness: .5, rim: 0, transparent: true }), x, y, z, par); m.castShadow = false; return m; }
function tray(g, w = .98, d = .72) { mk(rbox(w, .09, d, .04), M('#f3f5f7', { roughness: .7 }), 0, .045, 0, g); mk(rbox(w * .88, .02, d * .86, .01), M('#e3e8ee', { roughness: .7 }), 0, .09, 0, g); }
function drumstick(par, m, x, y, z, rz, s = 1) {
  const b = new T.Group(); par.add(b); b.position.set(x, y, z); b.rotation.z = rz; b.scale.setScalar(s);
  mk(lathe([[0, -.36], [.16, -.31], [.23, -.12], [.2, .08], [.11, .2], [.06, .26], [0, .27]], 30, 24), m, 0, 0, 0, b);
  mk(new T.CylinderGeometry(.045, .05, .2, 12), M('#fff6e6', { roughness: .5 }), 0, .34, 0, b);
  egg(b, M('#fff6e6', { roughness: .5 }), -.04, .45, 0, .055); egg(b, M('#fff6e6', { roughness: .5 }), .04, .45, 0, .055);
  return b;
}
const bowl = (r, h, lip = .02) => lathe([[0, 0], [r * .42, 0], [r * .45, .03], [r * .8, h * .3], [r, h * .9], [r, h], [r - lip, h], [r * .96, h * .9], [r * .76, h * .33], [r * .4, h * .12], [0, h * .1]], 44, 40, true);
function bottle(par, o, def, p, prof) { return mk(lathe(prof, 44, 44), col(o, def, p), 0, 0, 0, par); }


/* ---------- groceries: base at y=0, about .95 tall, facing +z ---------- */
const GOODS = {
  milk(g, o) {
    const t = tex(256, 256, (c) => {
      c.fillStyle = o.col || '#fff'; c.fillRect(0, 0, 256, 256);
      c.fillStyle = '#4aa8f5'; c.beginPath(); c.moveTo(0, 256); c.lineTo(0, 176); for (let x = 0; x <= 256; x += 4) c.lineTo(x, 176 + sin(x / 256 * PI * 4) * 11); c.lineTo(256, 256); c.fill();
      c.fillStyle = '#8fd0ff'; c.beginPath(); c.moveTo(0, 256); for (let x = 0; x <= 256; x += 4) c.lineTo(x, 206 + sin(x / 256 * PI * 4 + 1.6) * 8); c.lineTo(256, 256); c.fill();
    });
    mk(rbox(.6, .64, .5, .05), tint(t, { roughness: .45 }), 0, .32, 0, g);
    const blue = M('#3d9bee', { roughness: .45 });
    mk(puff(shapeFrom(s => { s.moveTo(-.225, 0); s.lineTo(.225, 0); s.lineTo(.02, .22); s.lineTo(-.02, .22); s.closePath(); }), .55, .022).rotateY(PI / 2), blue, 0, .63, 0, g);
    mk(rbox(.59, .14, .07, .03), WHITE, 0, .9, 0, g);
    face(g, 0, .42, .252, 1.05);
  },
  apple(g, o) {
    const geo = paint(lathe([[0, .05], [.13, .0], [.32, .07], [.45, .33], [.43, .56], [.3, .73], [.14, .74], [0, .64]], 44, 40), (x, y, z, c) => c.set('#f2382f').lerp(new T.Color('#ffb73d'), step(.6, .78, y) * .55 + step(.16, 0, y) * .35).lerp(new T.Color('#ff6a4d'), .25 * step(-.1, .4, x + y * .3)));
    warp(geo, v => { const a = Math.atan2(v.z, v.x), k = 1 + .025 * cos(a * 5) * step(.35, 0, v.y); v.x *= k; v.z *= k; });
    mk(geo, o.col ? M(o.col, { roughness: .28 }) : M('#ffffff', { vertexColors: true, roughness: .28 }), 0, 0, 0, g);
    wire([[0, .64, 0], [.02, .78, 0], [.07, .9, .01]], .022, M('#7a4a25'), g);
    const l = egg(g, M('#58bb4f', { roughness: .45 }), .2, .87, .02, .15, .035, .08); l.rotation.set(.3, .3, .35);
    face(g, 0, .38, .45, 1.15, .52);
  },
  bread(g, o) {
    const s = k => shapeFrom(p => { const w = .36 * k, b = .02 + (1 - k) * .4, t = .58; p.moveTo(-w + .06, b); p.lineTo(w - .06, b); p.quadraticCurveTo(w, b, w, b + .06); p.lineTo(w, t - .04); p.bezierCurveTo(w + .13 * k, t + .03, w + .1 * k, t + .27 * k, w - .1 * k, t + .27 * k); p.quadraticCurveTo(0, t + .34 * k, -w + .1 * k, t + .27 * k); p.bezierCurveTo(-w - .1 * k, t + .27 * k, -w - .13 * k, t + .03, -w, t - .04); p.lineTo(-w, b + .06); p.quadraticCurveTo(-w, b, -w + .06, b); });
    mk(puff(s(1), .3, .05), col(o, '#d88a3e', { roughness: .7 }), 0, .03, 0, g);
    mk(puff(s(.88), .02, .025), M('#ffe9bd', { roughness: .85 }), 0, .035, .192, g);
    face(g, 0, .42, .232, 1.2);
  },
  banana(g, o) {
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
      return mk(e, o.col ? M(o.col, { roughness: .5, side: T.DoubleSide }) : M('#ffffff', { vertexColors: true, roughness: .5, side: T.DoubleSide }), 0, 0, 0, par);
    };
    const a = new T.Group(), b = new T.Group(); g.add(a, b); one(a); one(b);
    b.position.set(.17, .02, -.14); b.rotation.set(0, -.35, -.16); a.position.x = -.02; a.rotation.z = .02;
    face(a, -.135, .5, .155, .82, .2);
    g.children.forEach(c => { c.position.x += .05; });
  },
  cookie(g, o) {
    const w = new T.Group(); g.add(w); w.position.y = .46; w.rotation.x = -.1;
    const geo = warp(lathe([[0, -.1], [.3, -.1], [.43, -.06], [.46, .02], [.4, .1], [.2, .13], [0, .13]], 56, 36).rotateX(PI / 2), v => { const a = Math.atan2(v.y, v.x), r = Math.hypot(v.x, v.y), k = 1 + .02 * sin(a * 7) * r; v.x *= k; v.y *= k; v.z += .012 * sin(v.x * 21) * cos(v.y * 19); });
    mk(geo, col(o, '#dd9a50', { roughness: .85 }), 0, 0, 0, w);
    const ch = M('#5a3220', { roughness: .35 });
    for (const [x, y, s] of [[-.24, .24, .06], [.02, .31, .055], [.27, .2, .065], [-.33, -.02, .045], [.34, -.06, .045], [-.2, -.24, .06], [.06, -.3, .06], [.25, -.22, .045], [.1, .2, .035], [-.1, .16, .03]]) { const r = Math.hypot(x, y); egg(w, ch, x, y, r > .3 ? .105 : .128, s, s * .85, .04, true); }
    face(w, 0, -.02, .142, 1.15);
  },
  juice(g, o) {
    mk(lathe([[0, 0], [.2, 0], [.27, .03], [.285, .12], [.275, .4], [.28, .56], [.2, .7], [.12, .76], [.115, .82], [0, .82]], 40, 48), col(o, '#ff9c22', { roughness: .16, rim: .5 }), 0, 0, 0, g);
    const t = tex(512, 128, (c) => { c.fillStyle = '#fffdf6'; c.fillRect(0, 0, 512, 128); c.fillStyle = '#6cc24a'; c.fillRect(0, 0, 512, 12); c.fillRect(0, 116, 512, 12); });
    mk(new T.CylinderGeometry(.292, .292, .34, 40, 1, true), tint(t, { roughness: .5 }), 0, .34, 0, g);
    mk(new T.CylinderGeometry(.135, .135, .13, 28), M('#4fb25a', { roughness: .4 }), 0, .865, 0, g);
    egg(g, M('#4fb25a', { roughness: .4 }), 0, .93, 0, .135, .03, .135);
    const fr = new T.Group(); g.add(fr); fr.position.set(.3, .14, .16);
    egg(fr, M('#ffa72e', { roughness: .5 }), 0, 0, 0, .15); const l = egg(fr, M('#58bb4f'), .03, .16, .02, .07, .02, .04, true); l.rotation.z = .4;
    face(g, 0, .35, .294, .95, .3);
  },
  egg(g, o) {
    mk(rbox(1, .2, .56, .09), col(o, '#b9a6e8', { roughness: .8 }), 0, .13, 0, g);
    mk(rbox(1.04, .06, .6, .03), col(o, '#cbbcf2', { roughness: .65 }), 0, .23, 0, g);
    const e = lathe([[0, 0], [.1, .015], [.17, .12], [.165, .24], [.1, .39], [0, .43]], 28, 26), cs = ['#fff4e4', '#f3cfa6', '#fff4e4'];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) { const m = mk(e, M(cs[(i + r) % 3], { roughness: .45 }), (i - 1) * .315, .17 + r * .02, r ? -.14 : .13, g); m.rotation.z = (i - 1) * -.06; }
    for (let i = 0; i < 3; i++) face(g, (i - 1) * .315 + (i - 1) * .012, .37, .302, .52, .3);
  },
  pudding(g, o) {
    mk(lathe([[0, 0], [.28, 0], [.46, .05], [.5, .085], [.46, .075], [.28, .035], [0, .035]], 44, 40), M('#8ad1f0', { roughness: .25 }), 0, 0, 0, g);
    const w = new T.Group(); g.add(w); w.position.y = .05; g.jelly = w;
    mk(lathe([[0, 0], [.33, 0], [.385, .04], [.36, .2], [.3, .42], [.26, .5], [.2, .53], [0, .53]], 44, 44), col(o, '#ffce52', { roughness: .22, rim: .5 }), 0, 0, 0, w);
    const cap = lathe([[0, .575], [.2, .57], [.275, .53], [.305, .46], [.325, .39], [.3, .375]], 60, 24);
    mk(warp(cap, v => { if (v.y < .47) { const a = Math.atan2(v.z, v.x), d = (.47 - v.y) / .1 * .075 * (sin(a * 6 + 1) * .7 + sin(a * 3) * .3); v.y -= d; const k = 1 + d * .35; v.x *= k; v.z *= k; } }), M('#9a4f1e', { roughness: .14, side: T.DoubleSide }), 0, 0, 0, w);
    egg(w, M('#ea2f3f', { roughness: .15 }), 0, .67, 0, .1); wire([[0, .75, 0], [.03, .85, 0], [.1, .92, 0]], .012, M('#6b8f3a'), w, 10);
    face(w, 0, .22, .365, 1.05, .4);
  },
  book(g, o) {
    const c = col(o, '#5b8def', { roughness: .5 });
    mk(rbox(.72, .92, .05, .025), c, 0, .46, .1, g); mk(rbox(.72, .92, .05, .025), c, 0, .46, -.1, g); mk(rbox(.06, .92, .24, .028), c, -.34, .46, 0, g);
    mk(rbox(.66, .84, .16, .02), M('#fffaf0', { roughness: .9 }), .01, .46, 0, g);
    mk(puff(star(.2, .55), .01, .02), M('#ffd23f', { roughness: .4 }), .03, .62, .135, g);
    mk(rbox(.4, .06, .02, .01), WHITE, .03, .3, .13, g); mk(rbox(.28, .05, .02, .01), WHITE, .03, .2, .13, g);
  },
  /* ---------- fruit ---------- */
  orange(g, o) {
    const geo = warp(ball(1, 48, 36), v => { const k = 1 + .012 * sin(v.x * 40) * sin(v.y * 40) * sin(v.z * 40); v.multiplyScalar(.43 * k); v.y *= .93; });
    mk(geo, col(o, '#ff981d', { roughness: .55 }), 0, .4, 0, g);
    mk(new T.CylinderGeometry(.025, .03, .08, 10), M('#6b8f3a'), 0, .8, 0, g);
    leaf(g, .02, .8, .02, .26, .5, -.3);
    face(g, 0, .4, .43, 1.1, .43);
  },
  kiwi(g, o) {
    const fur = col(o, '#9a7445', { roughness: 1 });
    const w = egg(g, fur, -.22, .3, -.16, .26, .29, .34); w.rotation.y = .7;
    const t = tex(256, 256, c => {
      const r = c.createRadialGradient(128, 128, 8, 128, 128, 128); r.addColorStop(0, '#fffbe0'); r.addColorStop(.26, '#f2f5b8'); r.addColorStop(.34, '#a6d548'); r.addColorStop(.86, '#7cc23a'); r.addColorStop(.93, '#a8d86a'); r.addColorStop(1, '#a8d86a'); c.fillStyle = r; c.fillRect(0, 0, 256, 256);
      c.fillStyle = '#2a1a10'; for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2, d = 52 + (i % 2) * 9; c.beginPath(); c.ellipse(128 + cos(a) * d, 128 + sin(a) * d, 3.5, 7, a + PI / 2, 0, 7); c.fill(); }
    });
    const h = new T.Group(); g.add(h); h.position.set(.12, .36, .06);
    const d = mk(new T.SphereGeometry(1, 36, 18, 0, PI * 2, 0, PI / 2).rotateX(-PI / 2), fur, 0, 0, 0, h); d.scale.set(.3, .35, .22);
    const cut = mk(fitUV(new T.CircleGeometry(1, 48), 2, 2), tint(t, { roughness: .35 }), 0, 0, .002, h); cut.scale.set(.3, .35, 1); cut.castShadow = false;
    face(h, 0, -.02, .006, .78);
  },
  strawberry(g, o) {
    const geo = lathe([[0, .02], [.1, .06], [.26, .25], [.37, .5], [.36, .66], [.27, .76], [.12, .8], [0, .8]], 44, 40);
    mk(geo, col(o, '#f2304a', { roughness: .3 }), 0, 0, 0, g);
    studs(g, geo, M('#ffe36b', { roughness: .4 }), .02, (i, p) => { const a = i / 41 | 0, j = i % 41; return a < 44 && a % 3 === 0 && j % 4 === (a / 3 % 2) * 2 && p.y > .1 && p.y < .7 && !(p.z > .2 && abs(p.x) < .26 && p.y > .3 && p.y < .58); });
    mk(puff(star(.3, .42, 6), .02, .02).rotateX(-PI / 2), M('#4fae46', { roughness: .5 }), 0, .79, 0, g);
    wire([[0, .8, 0], [.02, .92, 0], [.07, .98, 0]], .025, M('#4f9a3a'), g, 8);
    face(g, 0, .45, .37, 1, .37);
  },
  mango(g, o) {
    const geo = warp(ball(1, 44, 32), v => { const x = v.x; v.x *= .47; v.y = v.y * .33 + .06 * x * x - .05 * x; v.z *= .3; });
    const b = skin(g, o, geo, (x, y, z, c) => c.set('#ffbd2e').lerp(new T.Color('#ff6a3d'), step(-.15, .45, x * .8 + y) * .75).lerp(new T.Color('#9ac646'), step(-.2, -.45, x) * .5), { roughness: .35 }, 0, .36, 0);
    b.rotation.z = .15;
    wire([[-.36, .5, 0], [-.42, .6, 0]], .025, M('#6b8f3a'), g, 6);
    leaf(g, -.42, .6, 0, .3, 2.6, .2);
    face(g, .02, .36, .3, 1, .4);
  },
  guava(g, o) {
    const geo = warp(lathe([[0, .02], [.18, .03], [.36, .18], [.42, .38], [.38, .58], [.26, .72], [.12, .79], [0, .8]], 44, 40), v => { const k = 1 + .035 * sin(v.x * 21 + v.y * 9) * sin(v.z * 19 + v.y * 5); v.x *= k; v.z *= k; });
    skin(g, o, geo, (x, y, z, c) => c.set('#93d455').lerp(new T.Color('#dcf2a0'), step(.25, .8, y) * .55), { roughness: .55 });
    mk(new T.CylinderGeometry(.03, .035, .07, 10), M('#7a5a2a'), 0, .82, 0, g);
    leaf(g, 0, .83, 0, .32, 2.7, .3, '#4fa64a');
    face(g, 0, .4, .42, 1.1, .42);
  },
  grapes(g, o) {
    const m = col(o, '#7d43c4', { roughness: .2 });
    [[4, .78], [4, .63], [3, .48], [2, .33], [1, .18]].forEach(([n, y], r) => { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * .2 + (r === 1 ? .03 : 0); egg(g, m, x, y, .06, .12); if (r < 4) egg(g, m, x + .08, y + .05, -.1, .12); } });
    wire([[0, .86, 0], [.02, .96, 0], [-.04, 1.04, 0]], .025, M('#7a5a2a'), g, 8);
    leaf(g, .02, .93, -.02, .36, .5, -.2);
    face(g, 0, .56, .19, .72, .2);
  },
  lemon(g, o) {
    const geo = lathe([[0, -.48], [.04, -.45], [.12, -.38], [.27, -.2], [.31, 0], [.27, .2], [.12, .38], [.04, .45], [0, .48]], 40, 40).rotateZ(PI / 2);
    mk(geo, col(o, '#ffd92e', { roughness: .45 }), 0, .32, 0, g);
    leaf(g, .38, .38, .02, .28, .6, -.2);
    face(g, 0, .32, .31, 1, .31);
  },
  /* ---------- vegetables ---------- */
  broccoli(g, o) {
    mk(lathe([[0, 0], [.13, 0], [.12, .2], [.15, .36], [.22, .46], [0, .46]], 24, 20), M('#a9d873', { roughness: .6 }), 0, 0, 0, g);
    const hd = col(o, '#3f9b45', { roughness: .85 }), lt = M('#56b04f', { roughness: .85 });
    egg(g, hd, 0, .66, -.02, .26, .2, .24);
    for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + .3; egg(g, i % 2 ? hd : lt, cos(a) * .24, .56 + (i % 3) * .03, sin(a) * .2, .17); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + 1; egg(g, lt, cos(a) * .12, .8, sin(a) * .1, .12); }
    face(g, 0, .6, .37, .9, .4);
  },
  spinach(g, o) {
    const lf = col(o, '#2f8f3a', { roughness: .55 }), stem = M('#a3d977', { roughness: .6 });
    const SP = shapeFrom(p => { p.moveTo(0, 0); p.bezierCurveTo(.15, .16, .55, .32, .85, .2); p.quadraticCurveTo(1.02, .02, .85, -.16); p.bezierCurveTo(.55, -.3, .15, -.14, 0, 0); });
    for (const [rz, s, z] of [[-.62, .9, -.08], [.62, .9, -.08], [0, 1, -.06], [-.3, .92, .04], [.3, .92, .04]]) {
      const b = new T.Group(); b.position.set(0, .16, z); b.rotation.z = rz; g.add(b);
      wire([[0, 0, 0], [0, .36 * s, 0]], .024, stem, b, 6);
      const m = mk(puff(SP, .03, .018), lf, 0, .32 * s, 0, b); m.rotation.z = PI / 2; m.scale.set(.5 * s, .62 * s, 1);
    }
    egg(g, M('#e8607e', { roughness: .5 }), 0, .1, 0, .12, .08, .1);
    mk(new T.TorusGeometry(.085, .03, 10, 24).rotateX(PI / 2), M('#ff5a5a', { roughness: .4 }), 0, .22, 0, g);
    face(g, 0, .55, .075, .62);
  },
  peapod(g, o) {
    // the profile bulges five times, once for every pea inside
    const P = []; for (let i = 0; i <= 60; i++) { const t = i / 60; P.push([.17 * Math.pow(sin(PI * t), .55) * (1 + .15 * abs(sin(t * PI * 5))), -.5 + t]); }
    const sh = warp(lathe(P, 36, 0, true).rotateZ(PI / 2), v => { const t = v.x / .5; v.z *= .82; v.y += .16 * t * t; });
    mk(sh, col(o, '#6cc24a', { roughness: .4 }), 0, .24, 0, g);
    wire([[-.5, .4, 0], [-.56, .5, 0], [-.5, .58, 0]], .02, M('#4f9a3a'), g, 8);
    face(g, 0, .25, .165, .62, .2);
  },
  tomato(g, o) {
    const geo = warp(ball(1, 48, 36), v => { const a = Math.atan2(v.z, v.x), k = 1 + .045 * cos(a * 5) * (1 - abs(v.y)); v.x *= .44 * k; v.z *= .44 * k; v.y *= .36; });
    mk(geo, col(o, '#f2362c', { roughness: .2 }), 0, .37, 0, g);
    mk(puff(star(.22, .38, 5), .02, .015).rotateX(-PI / 2), M('#3e9a3b', { roughness: .5 }), 0, .72, 0, g);
    wire([[0, .72, 0], [0, .8, 0], [.04, .86, 0]], .025, M('#3e9a3b'), g, 8);
    face(g, 0, .36, .44, 1.1, .44);
  },
  carrot(g, o) {
    const b = new T.Group(); g.add(b); b.position.set(-.26, .06, 0); b.rotation.z = -.55;
    const geo = warp(lathe([[0, 0], [.05, .08], [.11, .3], [.16, .58], [.18, .76], [.13, .84], [0, .86]], 36, 36), v => { const k = 1 + .04 * sin(v.y * 46); v.x *= k; v.z *= k; });
    mk(geo, col(o, '#ff8a1e', { roughness: .5 }), 0, 0, 0, b);
    const gr = M('#4fae46', { roughness: .5 });
    for (const [a, l] of [[-.35, .32], [0, .38], [.35, .3]]) { const t = new T.Group(); t.position.set(0, .84, 0); t.rotation.z = a; b.add(t); wire([[0, 0, 0], [0, l * .5, 0]], .02, gr, t, 6); leaf(t, 0, l * .45, 0, l * .7, PI / 2); }
    face(b, 0, .58, .16, .7, .16);
  },
  corn(g, o) {
    const b = new T.Group(); g.add(b); b.position.set(.02, .04, 0); b.rotation.z = -.32;
    const k = tex(256, 256, c => { c.fillStyle = '#d9c78a'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#ffffff'; for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { c.beginPath(); c.roundRect(i * 16 + 1.5 + (j % 2) * 8, j * 16 + 1.5, 13, 13, 5); c.fill(); } });
    k.wrapS = k.wrapT = T.RepeatWrapping; k.repeat.set(2, 3);
    mk(lathe([[0, 0], [.12, .02], [.19, .15], [.2, .5], [.17, .78], [.08, .9], [0, .91]], 36, 36), tint(k, { color: o.col || '#ffd23a', roughness: .35 }), 0, 0, 0, b);
    const hk = M('#7cc04a', { roughness: .6, side: T.DoubleSide });
    for (const ry of [1.5, -1.5, PI]) { const h = new T.Group(); h.rotation.y = ry; b.add(h); const m = mk(puff(LEAF, .01, .008), hk, 0, -.02, .19, h); m.rotation.set(-.12, 0, PI / 2); m.scale.set(.62, .9, 1); }
    face(b, 0, .55, .2, .8, .2);
  },
  potato(g, o) {
    const geo = warp(ball(1, 40, 30), v => { const n = sin(v.x * 4.1 + 1) * sin(v.y * 3.3) * sin(v.z * 3.7 + .5); v.x *= .46 * (1 + .08 * n); v.y *= .31 * (1 + .1 * n); v.z *= .35 * (1 + .08 * n); });
    mk(geo, col(o, '#d4a25f', { roughness: .85 }), 0, .31, 0, g);
    const dk = M('#9a6a35', { roughness: .9 });
    for (const [x, y, z] of [[-.33, .4, .18], [.35, .24, .2], [.12, .56, .16], [-.18, .14, .27], [.28, .48, .14]]) egg(g, dk, x, y, z, .025, .02, .012, true);
    face(g, 0, .33, .35, 1, .35);
  },
  /* ---------- meat and seafood ---------- */
  chicken(g, o) {
    tray(g);
    const m = col(o, '#f7bc98', { roughness: .5 });
    const b = drumstick(g, m, -.06, .3, .05, -1.15, 1.05); b.rotation.x = .3;
    face(g, -.12, .3, .27, .8, .3);
  },
  beef(g, o) {
    tray(g);
    const s = shapeFrom(p => { p.moveTo(-.36, -.04); p.bezierCurveTo(-.42, .2, -.16, .3, .04, .24); p.bezierCurveTo(.24, .32, .43, .16, .37, -.06); p.bezierCurveTo(.3, -.26, -.3, -.28, -.36, -.04); });
    const st = new T.Group(); g.add(st); st.position.set(0, .2, .02); st.rotation.x = -.5;
    mk(puff(s, .06, .03), M('#fff1e0', { roughness: .6 }), 0, 0, -.025, st).scale.set(1.06, 1.08, 1);
    mk(puff(s, .07, .03), col(o, '#cf3b3f', { roughness: .55 }), 0, 0, .01, st);
    const fat = M('#ffe9e4', { roughness: .6 });
    for (const L of [[[.12, .14, .085], [.2, .06, .085], [.3, .08, .085]], [[.06, -.14, .085], [.18, -.1, .085], [.28, -.16, .085]]]) wire(L, .014, fat, st, 12);
    face(st, -.12, .04, .09, .8);
  },
  pork(g, o) {
    tray(g);
    const b = new T.Group(); g.add(b); b.position.set(0, .1, 0); b.rotation.set(-.2, -.3, 0);
    const pk = col(o, '#f59aa3', { roughness: .55 }), wh = M('#fff3ec', { roughness: .6 });
    [[pk, .09], [wh, .04], [pk, .08], [wh, .04], [pk, .07], [M('#ffd9c9', { roughness: .6 }), .03]].reduce((y, [m, h]) => { mk(rbox(.72, h, .42, min(.02, h / 2)), m, 0, y + h / 2, 0, b); return y + h; }, 0);
    face(b, 0, .2, .215, .8);
  },
  shrimp(g, o) {
    const m = col(o, '#ff7a45', { roughness: .38 }), lt = M('#ffc8a8', { roughness: .4 });
    const n = 8; for (let i = 0; i < n; i++) { const a = 1.0 + i / (n - 1) * 3.5, r = .2 - i * .018; egg(g, i % 2 ? m : m, cos(a) * .27, .44 + sin(a) * .27, 0, r * 1.05, r, r * .9); if (i > 0 && i < n - 1) { const s = egg(g, lt, cos(a) * .27, .44 + sin(a) * .27, 0, r * .25, r * 1.02, r * .92); s.rotation.z = a; } }
    const tail = new T.Group(); tail.position.set(cos(4.5) * .27 + .05, .44 + sin(4.5) * .27, 0); g.add(tail);
    for (const q of [-1, 1]) { const f = egg(tail, m, .07, q * .05, 0, .1, .045, .03); f.rotation.z = q * .5; }
    for (const q of [-1, 1]) wire([[cos(1) * .27 + .1, .44 + sin(1) * .27 + .1, q * .04], [.3, .92, q * .1], [.05, 1.02, q * .14]], .008, M('#e8552a'), g, 12);
    face(g, cos(1) * .27 + .02, .44 + sin(1) * .27, .17, .6, .2);
  },
  fish(g, o) {
    const s = shapeFrom(p => { p.moveTo(.46, 0); p.bezierCurveTo(.42, .2, .12, .28, -.1, .17); p.quadraticCurveTo(-.22, .1, -.3, .04); p.lineTo(-.48, .2); p.quadraticCurveTo(-.4, 0, -.48, -.2); p.lineTo(-.3, -.04); p.quadraticCurveTo(-.22, -.1, -.1, -.17); p.bezierCurveTo(.12, -.26, .42, -.2, .46, 0); });
    const m = col(o, '#4f9ee6', { roughness: .3 });
    mk(puff(s, .14, .08), m, 0, .36, 0, g);
    const fin = shapeFrom(p => { p.moveTo(-.12, .16); p.quadraticCurveTo(0, .36, .16, .22); p.quadraticCurveTo(.02, .2, -.12, .16); });
    mk(puff(fin, .03, .02), M('#2f78c4', { roughness: .4 }), 0, .36, 0, g);
    mk(puff(shapeFrom(p => { p.moveTo(.38, -.02); p.bezierCurveTo(.3, -.16, .02, -.2, -.14, -.12); p.bezierCurveTo(.04, -.1, .26, -.08, .38, -.02); }), .02, .012), M('#dff1ff', { roughness: .4 }), 0, .36, .145, g);
    wire([[.12, .52, .148], [.08, .36, .152], [.12, .22, .148]], .012, M('#2f78c4'), g, 10);
    face(g, .26, .4, .155, .62);
  },
  crab(g, o) {
    const m = col(o, '#f2553a', { roughness: .4 }), dk = M('#d23d26', { roughness: .4 });
    egg(g, m, 0, .3, 0, .4, .22, .3);
    for (const q of [-1, 1]) {
      wire([[q * .3, .3, .12], [q * .42, .42, .18], [q * .45, .52, .18]], .045, m, g, 10);
      const c = new T.Group(); c.position.set(q * .46, .62, .18); c.rotation.z = q * -.3; g.add(c);
      egg(c, m, 0, 0, 0, .14, .12, .1); const t = egg(c, dk, q * -.03, .12, 0, .05, .1, .06); t.rotation.z = q * .3; egg(c, dk, q * .06, .11, 0, .045, .08, .055);
      for (let i = 0; i < 3; i++) wire([[q * .3, .24, -.08 + i * .1], [q * .5, .24, -.1 + i * .12], [q * .58, .04, -.12 + i * .13]], .03, dk, g, 10);
    }
    face(g, 0, .3, .3, 1.05, .4);
  },
  clam(g, o) {
    const t = tex(64, 256, c => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, 64, 256); c.fillStyle = 'rgba(120,80,50,.28)'; for (let i = 0; i < 9; i++) c.fillRect(0, 20 + i * 26, 64, 9); });
    const geo = warp(ball(1, 48, 32), v => { const x = v.x, y = v.y, a = Math.atan2(x, -y); v.x = x * .45 * (1 - .32 * max(0, y) ** 2); v.y = y * .34 + .05 * max(0, y) ** 4; v.z = v.z * .17 * (1 + .05 * cos(a * 16)); });
    mk(geo, tint(t, { color: o.col || '#e9c59a', roughness: .45 }), 0, .36, 0, g);
    mk(new T.TorusGeometry(.43, .014, 8, 60), M('#a06a3a', { roughness: .5 }), 0, .36, 0, g).scale.set(1, .8, 1);
    face(g, 0, .32, .175, .95, .6);
  },
  /* ---------- bakery and ready food ---------- */
  burger(g, o) {
    mk(lathe([[0, 0], [.36, 0], [.42, .04], [.43, .11], [0, .12]], 40, 16, true), M('#e3a356', { roughness: .6 }), 0, 0, 0, g);
    mk(lathe([[0, .12], [.43, .12], [.46, .16], [.44, .21], [0, .21]], 40, 16, true), M('#6e3b22', { roughness: .85 }), 0, 0, 0, g);
    const ch = mk(rbox(.66, .025, .66, .01), M('#ffc531', { roughness: .4 }), 0, .225, 0, g); ch.rotation.y = PI / 4;
    mk(warp(new T.CylinderGeometry(.48, .48, .03, 60, 1), v => { const a = Math.atan2(v.z, v.x); v.y += .02 * sin(a * 12); }), M('#7ccf4b', { roughness: .5 }), 0, .255, 0, g);
    mk(new T.CylinderGeometry(.36, .36, .04, 36), M('#ef4b3c', { roughness: .4 }), 0, .29, 0, g);
    const top = lathe([[0, .64], [.2, .63], [.36, .56], [.45, .44], [.46, .35], [.41, .31], [0, .31]], 44, 40);
    mk(top, col(o, '#eaa14a', { roughness: .5 }), 0, 0, 0, g);
    studs(g, top, M('#fff7e0', { roughness: .5 }), .02, (i, p) => { const a = i / 41 | 0, j = i % 41; return a < 44 && p.y > .48 && (a * 7 + j * 3) % 11 === 0 && !(p.z > .25 && abs(p.x) < .25 && p.y < .58); }, [.8, 1.6, .5]);
    face(g, 0, .45, .41, 1, .45);
  },
  roast(g, o) {
    mk(lathe([[0, 0], [.4, 0], [.5, .05], [.52, .07], [.48, .07], [.38, .035], [0, .035]], 44, 20, true), M('#ffffff', { roughness: .3 }), 0, 0, 0, g);
    const m = col(o, '#d9842e', { roughness: .3 });
    egg(g, m, 0, .3, 0, .42, .26, .32);
    for (const q of [-1, 1]) { const d = drumstick(g, m, q * .3, .32, .2, q * -.7, .62); d.rotation.x = -.5; egg(g, M('#ffffff', { roughness: .6 }), q * .46, .52, .32, .05, .03, .05); }
    face(g, 0, .34, .32, 1, .4);
  },
  boule(g, o) {
    const geo = warp(ball(1, 48, 32), v => { v.x *= .44; v.z *= .4; v.y = v.y > 0 ? v.y * .36 : v.y * .08; });
    skin(g, o, geo, (x, y, z, c) => c.set('#b8692e').lerp(new T.Color('#f1ddc0'), step(.22, .36, y) * .7), { roughness: .8 }, 0, .08, 0);
    const cr = M('#f6dfb0', { roughness: .8 });
    for (const x of [-.14, 0, .14]) wire([[x - .1, .4, -.18], [x, .45, 0], [x + .1, .41, .16]], .022, cr, g, 10);
    face(g, 0, .22, .4, 1, .42);
  },
  sandwich(g, o) {
    const tri = k => shapeFrom(p => { const r = .06 * k; p.moveTo(-.4 * k + r, -.02); p.lineTo(.4 * k - r, -.02); p.quadraticCurveTo(.4 * k, -.02, .38 * k, .04); p.lineTo(.04, .6 * k); p.quadraticCurveTo(0, .64 * k, -.04, .6 * k); p.lineTo(-.38 * k, .04); p.quadraticCurveTo(-.4 * k, -.02, -.4 * k + r, -.02); });
    const b = new T.Group(); g.add(b); b.position.y = .06; b.rotation.y = -.35;
    const br = col(o, '#fff1d6', { roughness: .75 }), cr = M('#d9a05b', { roughness: .7 });
    for (const z of [.11, -.11]) { mk(puff(tri(1.04), .03, .02), cr, 0, -.01, z - Math.sign(z) * .012, b); mk(puff(tri(1), .03, .02), br, 0, 0, z, b); }
    mk(puff(tri(.98), .07, .02), M('#ffd84a', { roughness: .6 }), 0, 0, .0, b);
    mk(warp(puff(tri(1.05), .01, .01), v => { v.z += .015 * sin(v.x * 40 + v.y * 30); }), M('#7ccf4b', { roughness: .5 }), 0, -.01, .05, b);
    mk(puff(tri(1.02), .015, .01), M('#ff9fa8', { roughness: .5 }), 0, -.005, -.05, b);
    face(b, 0, .22, .155, .85);
  },
  bao(g, o) {
    mk(rbox(.82, .01, .82, .005), M('#f3dfb8', { roughness: .9 }), 0, .005, 0, g);
    const geo = warp(lathe([[0, .02], [.3, .02], [.42, .12], [.44, .24], [.37, .4], [.22, .52], [.08, .59], [0, .6]], 48, 40), v => { const a = Math.atan2(v.z, v.x), t = step(.3, .58, v.y), k = 1 + .06 * t * sin(a * 12 + v.y * 18); v.x *= k; v.z *= k; });
    mk(geo, col(o, '#fff8ec', { roughness: .75 }), 0, 0, 0, g);
    egg(g, M('#fff8ec', { roughness: .75 }), 0, .6, 0, .07, .05, .07);
    face(g, 0, .26, .43, 1.05, .45);
  },
  /* ---------- rice, noodles and grains ---------- */
  rice(g, o) {
    mk(bowl(.44, .42), col(o, '#f4f7fb', { roughness: .25, side: T.DoubleSide }), 0, 0, 0, g);
    mk(new T.TorusGeometry(.43, .018, 8, 60).rotateX(PI / 2), M('#4f8fd6', { roughness: .3 }), 0, .4, 0, g);
    mk(new T.CylinderGeometry(.35, .37, .04, 40, 1, true), M('#4f8fd6', { roughness: .3 }), 0, .2, 0, g);
    const r = lathe([[0, .56], [.2, .54], [.36, .46], [.42, .38], [0, .38]], 44, 30);
    mk(r, M('#ffffff', { roughness: .9 }), 0, 0, 0, g);
    studs(g, r, M('#ffffff', { roughness: .6 }), .028, (i, p) => { const a = i / 31 | 0, j = i % 31; return a < 44 && (a * 5 + j * 3) % 4 === 0 && p.y > .39; }, [.7, 1.6, .7]);
    face(g, 0, .22, .4, .95, .42);
  },
  noodles(g, o) {
    mk(bowl(.46, .4), col(o, '#e8553f', { roughness: .3, side: T.DoubleSide }), 0, 0, 0, g);
    mk(new T.TorusGeometry(.45, .02, 8, 60).rotateX(PI / 2), M('#ffffff', { roughness: .3 }), 0, .39, 0, g);
    mk(new T.CircleGeometry(.43, 40).rotateX(-PI / 2), M('#e7a45a', { roughness: .3 }), 0, .34, 0, g);
    const nd = M('#ffd77a', { roughness: .45 });
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) * .05; wire([[x - .2, .35, .15 - i * .05], [x - .05, .36, .05], [x + .15, .35, -.1 + i * .03]], .018, nd, g, 10); }
    for (let i = 0; i < 4; i++) { const x = .02 + i * .035; wire([[x, .35, .02], [x + .03, .55, .04], [x + .1, .78, .06]], .016, nd, g, 10); }
    const wd = M('#c98d4e', { roughness: .5 });
    for (const q of [0, 1]) { const c = mk(new T.CylinderGeometry(.014, .02, .8, 8), wd, .24 + q * .06, .82, .04 + q * .03, g); c.rotation.z = -.95 + q * .08; }
    egg(g, M('#ffffff', { roughness: .4 }), -.22, .36, -.05, .12, .05, .09); egg(g, M('#ffb52e', { roughness: .3 }), -.22, .39, -.05, .06, .03, .05);
    for (const [x, z] of [[-.05, .2], [.15, -.18], [-.25, .14]]) egg(g, M('#6cc24a'), x, .36, z, .03, .015, .03, true);
    face(g, 0, .2, .41, .95, .44);
  },
  pasta(g, o) {
    mk(lathe([[0, 0], [.3, 0], [.34, .03], [.48, .08], [.5, .1], [.47, .105], [.33, .065], [0, .055]], 44, 20, true), col(o, '#ffffff', { roughness: .25 }), 0, 0, 0, g);
    const nd = M('#f5c86a', { roughness: .45 });
    for (const [s, y, r] of [[1, .17, 0], [.8, .25, 1.3], [.62, .32, 2.2]]) { const k = mk(new T.TorusKnotGeometry(.18 * s, .03, 140, 8, 3, 7), nd, 0, y, 0, g); k.scale.set(1.25, .45, 1.25); k.rotation.y = r; }
    egg(g, M('#d9352b', { roughness: .35 }), 0, .38, .02, .2, .06, .18);
    egg(g, M('#7a3f22', { roughness: .7 }), -.08, .43, .04, .07); egg(g, M('#7a3f22', { roughness: .7 }), .1, .42, -.02, .07);
    leaf(g, .02, .47, .06, .16, .3, -.2, '#3a9a3a');
    face(g, 0, .22, .3, .85, .35);
  },
  cereal(g, o) {
    mk(rbox(.64, .88, .26, .04), col(o, '#ff8a2a', { roughness: .45 }), 0, .44, 0, g);
    sticker(g, .52, .44, 0, .34, .132, (c, w, h) => {
      c.fillStyle = '#fff8e6'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd43b'; c.beginPath(); c.arc(w * .82, h * .2, 22, 0, 7); c.fill();
      c.fillStyle = '#4f9ae6'; c.beginPath(); c.moveTo(30, 105); c.quadraticCurveTo(128, 250, 226, 105); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(128, 105, 98, 20, 0, 0, 7); c.fill();
      c.strokeStyle = '#e8902a'; c.lineWidth = 9; for (const [x, y] of [[80, 92], [112, 84], [150, 90], [178, 98], [100, 104], [136, 104], [160, 82], [64, 104]]) { c.beginPath(); c.arc(x, y, 9, 0, 7); c.stroke(); }
    });
    face(g, 0, .72, .132, .8);
  },
  flour(g, o) {
    const geo = warp(rbox(.62, .78, .38, .12), v => { const t = step(.18, .39, v.y); v.x *= 1 - .12 * t; v.z *= 1 - .55 * t; });
    mk(geo, col(o, '#f3e6cc', { roughness: .9 }), 0, .39, 0, g);
    mk(rbox(.56, .06, .1, .03), M('#e2cfa8', { roughness: .9 }), 0, .79, 0, g);
    sticker(g, .4, .4, 0, .36, .192, (c, w, h) => {
      c.fillStyle = 'rgba(255,255,255,0)'; c.clearRect(0, 0, w, h); c.strokeStyle = '#c98a2e'; c.lineWidth = 7; c.lineCap = 'round';
      c.beginPath(); c.moveTo(128, 236); c.lineTo(128, 40); c.stroke(); c.fillStyle = '#e8b04a';
      for (let i = 0; i < 6; i++) for (const q of [-1, 1]) { c.save(); c.translate(128 + q * 16, 60 + i * 26); c.rotate(q * .5); c.beginPath(); c.ellipse(0, 0, 11, 20, 0, 0, 7); c.fill(); c.restore(); }
      c.beginPath(); c.ellipse(128, 34, 10, 18, 0, 0, 7); c.fill();
    });
    face(g, 0, .17, .19, .75);
  },
  /* ---------- drinks ---------- */
  coffee(g, o) {
    mk(lathe([[0, 0], [.21, 0], [.23, .02], [.3, .7], [0, .7]], 40, 20, true), col(o, '#ffffff', { roughness: .4 }), 0, 0, 0, g);
    mk(new T.CylinderGeometry(.285, .25, .28, 40, 1, true), M('#b5773e', { roughness: .7 }), 0, .34, 0, g);
    mk(lathe([[0, .82], [.2, .82], [.27, .79], [.32, .75], [.32, .69], [0, .69]], 40, 20), M('#5a3a2a', { roughness: .4 }), 0, 0, 0, g);
    egg(g, M('#2a1a14'), .14, .82, .06, .04, .012, .02, true);
    face(g, 0, .34, .272, .85, .27);
  },
  soymilk(g, o) {
    bottle(g, o, '#f4e8cb', { roughness: .22 }, [[0, 0], [.22, 0], [.25, .03], [.26, .5], [.2, .62], [.12, .7], [.12, .76], [0, .76]]);
    mk(new T.CylinderGeometry(.13, .13, .1, 28), M('#55b25a', { roughness: .4 }), 0, .8, 0, g);
    band(g, .262, .26, .3, wrapTex(.262, .26, (c, W, H) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H); c.fillStyle = '#6cc24a'; c.fillRect(0, 0, W, 8); c.fillRect(0, H - 8, W, 8); const x = W / 2; c.fillStyle = '#7cc04a'; c.beginPath(); c.ellipse(x, H / 2, 70, 24, -.3, 0, 7); c.fill(); c.fillStyle = '#ffe08a'; for (const d of [-36, 0, 36]) { c.beginPath(); c.arc(x + d, H / 2 - d * .3, 15, 0, 7); c.fill(); } }));
    face(g, 0, .38, .273, .75, .26);
  },
  greenjuice(g, o) {
    mk(lathe([[0, 0], [.2, 0], [.22, .02], [.29, .64], [0, .64]], 40, 20, true), col(o, '#7cc943', { roughness: .15 }), 0, 0, 0, g);
    const d = egg(g, M('#ffffff', { roughness: .05, transparent: true, opacity: .45 }), 0, .64, 0, .3, .17, .3); d.material.depthWrite = false;
    mk(new T.TorusGeometry(.295, .02, 8, 40).rotateX(PI / 2), M('#ffffff', { roughness: .3 }), 0, .645, 0, g);
    wire([[.04, .7, 0], [.08, .9, 0], [.16, 1.02, .02]], .028, M('#ff6a7a', { roughness: .4 }), g, 8);
    leaf(g, -.2, .52, .26, .22, .9, .3);
    face(g, 0, .32, .26, .85, .26);
  },
  uht(g, o) {
    mk(rbox(.46, .72, .3, .04), col(o, '#ffe08a', { roughness: .45 }), 0, .36, 0, g);
    sticker(g, .38, .36, 0, .3, .152, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); c.fillStyle = '#2e2a30'; for (const [x, y, r] of [[40, 40, 26], [210, 70, 30], [80, 200, 22], [200, 210, 18], [130, 120, 12]]) { c.beginPath(); c.ellipse(x, y, r * 1.3, r, .4, 0, 7); c.fill(); } });
    wire([[.12, .72, 0], [.13, .86, 0], [.2, .92, 0]], .018, M('#ffffff', { roughness: .4 }), g, 8);
    face(g, 0, .3, .156, .8);
  },
  greentea(g, o) {
    const geo = warp(lathe([[0, 0], [.18, 0], [.2, .03], [.2, .52], [.17, .6], [.09, .72], [.09, .8], [0, .8]], 40, 40), v => { if (v.y < .16) { const k = 1 - .04 * (1 + sin(v.y * 90)) * .5; v.x *= k; v.z *= k; } });
    mk(geo, col(o, '#d6e57d', { roughness: .1 }), 0, 0, 0, g);
    mk(new T.CylinderGeometry(.1, .1, .09, 28), M('#3f9a4a', { roughness: .4 }), 0, .84, 0, g);
    band(g, .203, .28, .33, wrapTex(.203, .28, (c, W, H) => { c.fillStyle = '#3f9a4a'; c.fillRect(0, 0, W, H); c.fillStyle = '#e9f6d0'; c.beginPath(); c.ellipse(W / 2, H / 2, 46, 70, 0, 0, 7); c.fill(); c.fillStyle = '#5bb85a'; c.beginPath(); c.ellipse(W / 2, H / 2, 22, 44, .5, 0, 7); c.fill(); }));
    face(g, 0, .36, .214, .7, .2);
  },
  water(g, o) {
    const geo = warp(lathe([[0, 0], [.19, 0], [.21, .03], [.21, .58], [.17, .66], [.08, .78], [.08, .86], [0, .86]], 40, 44), v => { const k = 1 - .03 * (1 + sin(v.y * 60)) * .5 * step(.5, .45, v.y); v.x *= k; v.z *= k; });
    mk(geo, col(o, '#a9dcff', { roughness: .05 }), 0, 0, 0, g);
    mk(new T.CylinderGeometry(.09, .09, .08, 28), M('#2f7de1', { roughness: .4 }), 0, .9, 0, g);
    band(g, .212, .22, .3, wrapTex(.212, .22, (c, W, H) => { c.fillStyle = '#2f7de1'; c.fillRect(0, 0, W, H); c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(W / 2, 10); c.bezierCurveTo(W / 2 + 40, 60, W / 2 + 30, H - 12, W / 2, H - 12); c.bezierCurveTo(W / 2 - 30, H - 12, W / 2 - 40, 60, W / 2, 10); c.fill(); }));
    face(g, 0, .3, .223, .7, .21);
  },
  /* ---------- dairy and snacks ---------- */
  yogurt(g, o) {
    mk(lathe([[0, 0], [.24, 0], [.26, .02], [.32, .5], [.34, .52], [0, .52]], 40, 20, true), col(o, '#ffffff', { roughness: .35 }), 0, 0, 0, g);
    mk(new T.CylinderGeometry(.33, .27, .22, 40, 1, true, PI), tint(wrapTex(.3, .22, (c, W, H) => { c.fillStyle = '#ff9fbf'; c.fillRect(0, 0, W, H); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(W / 2, H / 2, 46, 0, 7); c.fill(); c.fillStyle = '#f2304a'; c.beginPath(); c.moveTo(W / 2, H / 2 + 34); c.quadraticCurveTo(W / 2 - 34, H / 2 - 4, W / 2 - 14, H / 2 - 24); c.quadraticCurveTo(W / 2, H / 2 - 30, W / 2 + 14, H / 2 - 24); c.quadraticCurveTo(W / 2 + 34, H / 2 - 4, W / 2, H / 2 + 34); c.fill(); c.fillStyle = '#4fae46'; c.fillRect(W / 2 - 14, H / 2 - 34, 28, 10); }), { roughness: .45 }), 0, .27, 0, g);
    mk(new T.CylinderGeometry(.35, .35, .02, 40), M('#e6edf4', { metalness: .5, roughness: .3 }), 0, .53, 0, g);
    face(g, 0, .25, .31, .85, .3);
  },
  cookiebox(g, o) {
    mk(rbox(.88, .5, .5, .06), col(o, '#e8553f', { roughness: .35 }), 0, .25, 0, g);
    mk(rbox(.92, .12, .54, .05), col(o, '#e8553f', { roughness: .35 }), 0, .52, 0, g);
    mk(rbox(.93, .02, .55, .01), M('#ffd45a', { metalness: .3, roughness: .3 }), 0, .46, 0, g);
    const c = good('cookie'); c.scale.setScalar(.52); c.position.set(0, .02, .27); g.add(c);
  },
  /* ---------- sauces, salt and tins ---------- */
  soysauce(g, o) {
    bottle(g, o, '#3a1f14', { roughness: .08 }, [[0, 0], [.18, 0], [.2, .03], [.2, .45], [.16, .56], [.08, .66], [.07, .78], [0, .78]]);
    mk(lathe([[0, .9], [.03, .9], [.05, .86], [.09, .84], [.09, .76], [0, .76]], 24, 12, true), M('#e23b2e', { roughness: .35 }), 0, 0, 0, g);
    band(g, .203, .24, .26, wrapTex(.203, .24, (c, W, H) => { c.fillStyle = '#fff6e0'; c.fillRect(0, 0, W, H); c.fillStyle = '#e23b2e'; c.beginPath(); c.arc(W / 2, H / 2, 34, 0, 7); c.fill(); c.fillStyle = '#5a2e1a'; c.beginPath(); c.moveTo(W / 2, H / 2 - 22); c.bezierCurveTo(W / 2 + 18, H / 2, W / 2 + 14, H / 2 + 18, W / 2, H / 2 + 18); c.bezierCurveTo(W / 2 - 14, H / 2 + 18, W / 2 - 18, H / 2, W / 2, H / 2 - 22); c.fill(); }));
    face(g, 0, .26, .214, .7, .2);
  },
  ketchup(g, o) {
    bottle(g, o, '#e8302a', { roughness: .18 }, [[0, 0], [.2, 0], [.25, .06], [.27, .5], [.23, .68], [.1, .78], [0, .78]]);
    mk(lathe([[0, .92], [.05, .92], [.12, .86], [.13, .76], [0, .76]], 30, 12, true), M('#ffffff', { roughness: .35 }), 0, 0, 0, g);
    band(g, .272, .24, .32, wrapTex(.272, .24, (c, W, H) => { c.fillStyle = 'rgba(0,0,0,0)'; c.clearRect(0, 0, W, H); c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(W / 2, H / 2, 62, H / 2 - 6, 0, 0, 7); c.fill(); c.fillStyle = '#f2362c'; c.beginPath(); c.arc(W / 2, H / 2 + 4, 26, 0, 7); c.fill(); c.fillStyle = '#3e9a3b'; c.beginPath(); c.ellipse(W / 2, H / 2 - 22, 16, 6, 0, 0, 7); c.fill(); }), { transparent: true });
    face(g, 0, .3, .283, .8, .27);
  },
  salt(g, o) {
    bottle(g, o, '#f5f7fa', { roughness: .3 }, [[0, 0], [.22, 0], [.24, .03], [.24, .5], [.22, .55], [0, .55]]);
    const cap = lathe([[0, .75], [.12, .74], [.22, .68], [.25, .6], [.25, .54], [0, .54]], 40, 24);
    mk(cap, M('#3a8de0', { roughness: .35 }), 0, 0, 0, g);
    studs(g, cap, M('#1f3f66'), .018, (i, p) => { const a = i / 25 | 0, j = i % 25; return a < 40 && p.y > .72 && (a % 8 === 0) && j % 6 === 3; }, [1, 1, .4]);
    for (const [x, z] of [[.3, .14], [.36, .02], [-.32, .12]]) mk(rbox(.05, .05, .05, .012), M('#ffffff', { roughness: .2 }), x, .025, z, g).rotation.y = x * 3;
    face(g, 0, .28, .245, .85, .24);
  },
  // the salt shaker's twin: same bottle and holed cap (dark), and a label with a heap of black pepper on it
  pepper(g, o) {
    bottle(g, o, '#f5f7fa', { roughness: .3 }, [[0, 0], [.22, 0], [.24, .03], [.24, .5], [.22, .55], [0, .55]]);
    const cap = lathe([[0, .75], [.12, .74], [.22, .68], [.25, .6], [.25, .54], [0, .54]], 40, 24);
    mk(cap, M('#3d3a3a', { roughness: .4 }), 0, 0, 0, g);
    studs(g, cap, M('#d9d4cc'), .018, (i, p) => { const a = i / 25 | 0, j = i % 25; return a < 40 && p.y > .72 && (a % 8 === 0) && j % 6 === 3; }, [1, 1, .4]);
    band(g, .24, .19, .155, wrapTex(.24, .19, (c, W, H, u) => {
      c.fillStyle = '#fff1d6'; c.fillRect(0, 0, W, H); c.fillStyle = '#c0392b'; c.fillRect(0, 0, W, 9); c.fillRect(0, H - 9, W, 9);
      // the heap: peppercorns piled into a mound at the front (the middle of the picture), a few rolled away
      const x0 = W / 2, base = H - 16, hw = .1 * u, hh = H - 38; let r = 7, n = 0; const R = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
      const corn = (x, y) => { c.fillStyle = ['#1c1512', '#2c211c', '#3a2b23'][(R() * 3) | 0]; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.arc(x - r * .35, y - r * .35, r * .32, 0, 7); c.fill(); };
      for (let y = base; y > base - hh; y -= r * 1.45) { const k = (base - y) / hh, w = hw * Math.sqrt(Math.max(0, 1 - k * k)) * (1 - k * .15); for (let x = -w; x <= w; x += r * 1.7) corn(x0 + x + (R() - .5) * 4, y + (R() - .5) * 3); }
      for (const [dx, dy] of [[-1.35, 0], [1.4, -2], [-1.6, -3], [1.65, 1]]) corn(x0 + dx * hw, base + dy);
    }));
    for (const [x, z] of [[.3, .14], [.36, .02], [-.32, .12]]) egg(g, M('#2a201b', { roughness: .6 }), x, .022, z, .021);
    face(g, 0, .36, .245, .85, .22);
  },
  can(g, o) {
    const sv = M('#c9d1da', { metalness: .6, roughness: .28 });
    mk(new T.CylinderGeometry(.3, .3, .58, 44), sv, 0, .29, 0, g);
    mk(new T.CylinderGeometry(.305, .305, .42, 44, 1, true), col(o, '#e8453c', { roughness: .45 }), 0, .29, 0, g);
    for (const y of [.02, .56]) mk(new T.TorusGeometry(.295, .022, 8, 44).rotateX(PI / 2), sv, 0, y, 0, g);
    mk(new T.TorusGeometry(.07, .015, 8, 20).rotateX(PI / 2), sv, .1, .59, .05, g);
    sticker(g, .26, .2, 0, .4, .31, (c, w, h) => { c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(w / 2, h / 2, w / 2 - 4, h / 2 - 4, 0, 0, 7); c.fill(); c.fillStyle = '#ffb02e'; c.beginPath(); c.ellipse(w / 2 - 10, h / 2, 64, 36, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(w / 2 + 46, h / 2); c.lineTo(w / 2 + 86, h / 2 - 30); c.lineTo(w / 2 + 86, h / 2 + 30); c.fill(); c.fillStyle = '#2a1a16'; c.beginPath(); c.arc(w / 2 - 44, h / 2 - 6, 6, 0, 7); c.fill(); });
    face(g, 0, .2, .31, .8, .31);
  },
  /* ---------- household ---------- */
  showergel(g, o) {
    bottle(g, o, '#ff8fbf', { roughness: .22 }, [[0, 0], [.2, 0], [.26, .04], [.28, .5], [.22, .62], [.1, .66], [0, .66]]);
    const w = M('#ffffff', { roughness: .35 });
    mk(new T.CylinderGeometry(.08, .09, .1, 20), w, 0, .7, 0, g); mk(new T.CylinderGeometry(.03, .03, .1, 12), w, 0, .8, 0, g);
    mk(rbox(.14, .08, .14, .03), w, 0, .87, 0, g); mk(new T.CylinderGeometry(.022, .022, .16, 10).rotateZ(PI / 2), w, .12, .88, 0, g);
    const bub = M('#e8f6ff', { roughness: .05, transparent: true, opacity: .55 });
    for (const [x, y, z, r] of [[.36, .62, .1, .07], [.42, .76, 0, .05], [-.34, .5, .12, .06]]) egg(g, bub, x, y, z, r).material.depthWrite = false;
    face(g, 0, .32, .28, .9, .28);
  },
  medicine(g, o) {
    bottle(g, o, '#ffffff', { roughness: .3 }, [[0, 0], [.2, 0], [.22, .03], [.22, .5], [.17, .56], [.13, .6], [0, .6]]);
    mk(warp(new T.CylinderGeometry(.15, .15, .16, 40), v => { const a = Math.atan2(v.z, v.x), k = 1 + .03 * (cos(a * 24) > 0 ? 1 : 0); v.x *= k; v.z *= k; }), M('#ff9a3c', { roughness: .4 }), 0, .66, 0, g);
    band(g, .222, .22, .27, wrapTex(.222, .22, (c, W, H) => { c.fillStyle = '#eaf6ff'; c.fillRect(0, 0, W, H); c.fillStyle = '#3cb371'; const x = W / 2, y = H / 2, s = 15; c.fillRect(x - s, y - s * 2.6, s * 2, s * 5.2); c.fillRect(x - s * 2.6, y - s, s * 5.2, s * 2); }));
    face(g, 0, .38, .233, .65, .22);
  },
  /* ---------- added in v15: more fruit, vegetables, pantry, sweets ---------- */
  // a slice of watermelon: rind at the bottom, seeds on the red
  watermelon(g, o) {
    const half = (r) => shapeFrom(p => { p.moveTo(-r, 0); p.absarc(0, 0, r, PI, 2 * PI, false); p.lineTo(-r, 0); });
    const b = new T.Group(); g.add(b); b.position.y = .5; b.rotation.z = -.12;
    mk(puff(half(.56), .18, .04), M('#3f8f3a', { roughness: .45 }), 0, 0, -.006, b);
    mk(puff(half(.5), .19, .04), M('#f6f7e3', { roughness: .5 }), 0, 0, 0, b);
    mk(puff(half(.45), .2, .04), col(o, '#f2505a', { roughness: .35 }), 0, .004, .006, b);
    const sd = M('#2a1a16', GLOSS);
    for (const [x, y] of [[-.3, -.12], [-.16, -.26], [.02, -.32], [.2, -.24], [.32, -.1], [-.06, -.18], [.12, -.12]]) { const s = egg(b, sd, x, y, .145, .022, .034, .012, true); s.rotation.z = x * 1.2; }
    face(b, 0, -.06, .148, 1.05);
  },
  onion(g, o) {
    const geo = warp(lathe([[0, 0], [.08, .02], [.3, .12], [.42, .32], [.36, .55], [.16, .74], [.06, .84], [0, .86]], 44, 44), v => { const a = Math.atan2(v.z, v.x), k = 1 + .02 * sin(a * 9); v.x *= k; v.z *= k; });
    skin(g, o, geo, (x, y, z, c) => { const a = Math.atan2(z, x); c.set('#d89a52').lerp(new T.Color('#f3cf8f'), .5 + .5 * sin(a * 9)).lerp(new T.Color('#a86a32'), step(.7, .86, y) * .6); }, { roughness: .4 });
    const st = M('#d2a35e', { roughness: .6 });
    wire([[0, .84, 0], [.02, .95, 0], [.07, 1.02, .01]], .03, st, g, 8);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; wire([[0, .02, 0], [cos(a) * .07, -.02, sin(a) * .07]], .008, M('#efe0c0'), g, 4); }
    face(g, 0, .34, .4, 1.05, .42);
  },
  cucumber(g, o) {
    const b = new T.Group(); g.add(b); b.position.set(-.05, .2, 0); b.rotation.z = -.5;
    const P = []; for (let i = 0; i <= 40; i++) { const t = i / 40; P.push([.15 * Math.pow(sin(PI * t), .35), -.48 + t * .96]); }
    const geo = warp(lathe(P, 36, 0, true), v => { v.x += .06 * (1 - (v.y / .48) ** 2); });
    const m = skin(b, o, geo, (x, y, z, c) => c.set('#3f8f3a').lerp(new T.Color('#9ccf5a'), step(.25, .5, y) * .5 + .15 * sin(Math.atan2(z, x) * 10)), { roughness: .4 });
    studs(b, m.geometry, M('#e6f2b0', { roughness: .5 }), .013, (i, p) => i % 23 === 0 && abs(p.y) < .42, [1, 1, .6]);
    egg(b, M('#ffd84a', { roughness: .5 }), .02, .5, 0, .05, .03, .05);
    face(b, .07, .02, .165, .75, .16);
  },
  radish(g, o) {
    const b = new T.Group(); g.add(b); b.position.set(-.02, .02, 0); b.rotation.z = -.35;
    const geo = lathe([[0, 0], [.04, .06], [.12, .3], [.17, .56], [.18, .66], [.12, .7], [0, .7]], 36, 40);
    skin(b, o, geo, (x, y, z, c) => c.set('#fbfaf2').lerp(new T.Color('#cfe8a6'), step(.5, .68, y)), { roughness: .4 });
    const lf = M('#4fae46', { roughness: .5 });
    for (const [a, l] of [[-.4, .3], [0, .36], [.4, .3]]) { const t = new T.Group(); t.position.set(0, .68, 0); t.rotation.z = a; b.add(t); wire([[0, 0, 0], [0, l * .5, 0]], .022, M('#7cc04a'), t, 6); leaf(t, 0, l * .45, 0, l * .75, PI / 2, 0, '#4fae46'); }
    face(b, 0, .42, .175, .8, .18);
  },
  // dried beans in an open sack; red beans and mung beans share it
  redbean(g, o) { GOODS.beans(g, o, '#9b2335', '#c94a5a'); },
  mungbean(g, o) { GOODS.beans(g, o, '#5f9e3a', '#8cc65a'); },
  beans(g, o, c1, c2) {
    const sk = warp(lathe([[0, 0], [.3, 0], [.38, .06], [.42, .3], [.38, .52], [.32, .6], [.36, .66], [.33, .7]], 44, 40), v => { const a = Math.atan2(v.z, v.x), k = 1 + .03 * sin(a * 7) * step(.5, .7, v.y); v.x *= k; v.z *= k; });
    mk(sk, col(o, '#e3c48f', { roughness: .9, side: T.DoubleSide }), 0, 0, 0, g);
    const top = mk(new T.CircleGeometry(.32, 40).rotateX(-PI / 2), M(c1, { roughness: .4 }), 0, .66, 0, g);
    const bean = M(c1, { roughness: .25 }), hi = M(c2, { roughness: .25 });
    for (let i = 0; i < 40; i++) { const r = .3 * sqrt(i / 40), a = i * 2.4; const e = egg(g, i % 3 ? bean : hi, cos(a) * r, .68 + .04 * (1 - r / .3), sin(a) * r, .05, .035, .035, true); e.rotation.y = a; }
    for (const [x, z] of [[.42, .22], [.5, .1], [-.44, .2]]) egg(g, bean, x, .035, z, .05, .035, .035, true).rotation.y = x * 4;
    mk(new T.TorusGeometry(.33, .025, 8, 40).rotateX(PI / 2), M('#c0392b', { roughness: .6 }), 0, .6, 0, g);
    face(g, 0, .5, .41, .9, .42);
  },
  cupnoodle(g, o) {
    mk(lathe([[0, 0], [.24, 0], [.26, .02], [.33, .66], [.35, .68], [0, .68]], 44, 20, true), col(o, '#ffffff', { roughness: .4 }), 0, 0, 0, g);
    mk(new T.CylinderGeometry(.33, .275, .24, 44, 1, true, PI), tint(wrapTex(.3, .24, (c, W, H) => { c.fillStyle = '#e8453c'; c.fillRect(0, 0, W, H); c.fillStyle = '#ffd23f'; c.fillRect(0, H - 16, W, 8); c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(W / 2, H / 2 - 4, 58, 34, 0, 0, 7); c.fill(); c.strokeStyle = '#f5b84a'; c.lineWidth = 6; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(W / 2 - 40, H / 2 - 14 + i * 7); for (let x = -40; x <= 40; x += 8) c.lineTo(W / 2 + x, H / 2 - 14 + i * 7 + (x / 8 % 2 ? 4 : -4)); c.stroke(); } }), { roughness: .45 }), 0, .45, 0, g);
    mk(new T.CircleGeometry(.31, 40).rotateX(-PI / 2), M('#f1c46a', { roughness: .5 }), 0, .67, 0, g);
    const nd = M('#ffd77a', { roughness: .45 });
    for (let i = 0; i < 5; i++) wire([[-.2, .68, .12 - i * .06], [-.05, .7, .15 - i * .07], [.1, .68, .1 - i * .05], [.22, .69, .14 - i * .06]], .018, nd, g, 12);
    egg(g, M('#f06b5a'), .12, .7, .12, .05, .015, .05, true); egg(g, M('#6cc24a'), -.1, .7, .16, .035, .012, .035, true);
    face(g, 0, .26, .3, .85, .3);
  },
  barleytea(g, o) {
    const geo = lathe([[0, 0], [.18, 0], [.2, .03], [.2, .52], [.17, .6], [.09, .72], [.09, .8], [0, .8]], 40, 40);
    mk(geo, col(o, '#c47a2c', { roughness: .1 }), 0, 0, 0, g);
    mk(new T.CylinderGeometry(.1, .1, .09, 28), M('#7a4a25', { roughness: .4 }), 0, .84, 0, g);
    band(g, .203, .28, .33, wrapTex(.203, .28, (c, W, H) => { c.fillStyle = '#fff3d6'; c.fillRect(0, 0, W, H); c.fillStyle = '#c47a2c'; c.fillRect(0, 0, W, 10); c.fillRect(0, H - 10, W, 10); c.strokeStyle = '#d99a3c'; c.lineWidth = 5; c.beginPath(); c.moveTo(W / 2, H - 18); c.lineTo(W / 2, 22); c.stroke(); c.fillStyle = '#e0a640'; for (let i = 0; i < 5; i++) for (const q of [-1, 1]) { c.beginPath(); c.ellipse(W / 2 + q * 11, 32 + i * 15, 9, 6, q * .6, 0, 7); c.fill(); } }));
    face(g, 0, .36, .214, .7, .2);
  },
  // a round strawberry shortcake
  cake(g, o) {
    mk(lathe([[0, 0], [.4, 0], [.44, .02], [.44, .38], [.42, .42], [0, .42]], 48, 24, true), M('#f3f4f8', { roughness: .4 }), 0, 0, 0, g);
    mk(lathe([[0, .0], [.47, .0], [.5, .02], [.5, .05], [0, .05]], 48, 10, true), M('#bfe3f2', { roughness: .35 }), 0, -.02, 0, g);
    mk(new T.CylinderGeometry(.442, .442, .1, 48, 1, true), col(o, '#ffb3c6', { roughness: .45 }), 0, .14, 0, g);
    const cr = M('#fffdf7', { roughness: .35 }), sb = M('#f2304a', { roughness: .2 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + .2, x = cos(a) * .34, z = sin(a) * .34; egg(g, cr, x, .45, z, .07, .05, .07); const s = new T.Group(); s.position.set(x, .5, z); g.add(s); mk(lathe([[0, 0], [.04, .01], [.06, .06], [.04, .11], [0, .12]], 18, 12), sb, 0, 0, 0, s); }
    const top = new T.Group(); top.position.set(0, .42, 0); g.add(top); mk(lathe([[0, 0], [.08, .01], [.13, .1], [.1, .2], [0, .23]], 24, 16), sb, 0, 0, 0, top);
    leaf(top, 0, .22, 0, .1, .3, 0); leaf(top, 0, .22, 0, .1, 2.8, 0);
    face(g, 0, .24, .442, .9, .44);
  },
  tuna(g, o) {
    const sv = M('#c9d1da', { metalness: .6, roughness: .28 });
    mk(new T.CylinderGeometry(.4, .4, .3, 48), sv, 0, .15, 0, g);
    mk(new T.CylinderGeometry(.405, .405, .2, 48, 1, true, PI), tint(wrapTex(.405, .2, (c, W, H) => { c.fillStyle = '#2f7de1'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.fillRect(0, H - 8, W, 4); c.fillStyle = '#9fc6ea'; c.beginPath(); c.ellipse(W / 2 - 6, H / 2, 54, 22, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(W / 2 + 40, H / 2); c.lineTo(W / 2 + 70, H / 2 - 18); c.lineTo(W / 2 + 70, H / 2 + 18); c.fill(); }), { roughness: .45 }), 0, .15, 0, g);
    for (const y of [.01, .29]) mk(new T.TorusGeometry(.395, .02, 8, 48).rotateX(PI / 2), sv, 0, y, 0, g);
    mk(new T.TorusGeometry(.09, .018, 8, 24).rotateX(PI / 2), sv, .12, .31, .1, g); mk(rbox(.08, .01, .12, .004), sv, .12, .31, .02, g);
    face(g, 0, .14, .405, .75, .4);
  },
  icecream(g, o) {
    const wf = tex(128, 128, c => { c.fillStyle = '#e8a95a'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#c98a3e'; c.lineWidth = 6; for (let i = -128; i < 256; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 128, 128); c.stroke(); c.beginPath(); c.moveTo(i + 128, 0); c.lineTo(i, 128); c.stroke(); } });
    wf.wrapS = wf.wrapT = T.RepeatWrapping; wf.repeat.set(4, 2);
    mk(lathe([[0, 0], [.03, .02], [.2, .5], [.22, .54], [0, .54]], 36, 12, true), tint(wf, { roughness: .6 }), 0, 0, 0, g);
    const sc = (c, y, r, x = 0) => { const geo = warp(ball(1, 40, 28), v => { const k = 1 + .05 * sin(Math.atan2(v.z, v.x) * 7) * step(.1, -.4, v.y); v.x *= r * k; v.z *= r * k; v.y *= r * .86; }); return mk(geo, M(c, { roughness: .45 }), x, y, 0, g); };
    sc(o.col || '#ffb3c6', .62, .24); sc('#fff4dc', .88, .2, .02);
    egg(g, M('#e23b4a', GLOSS), .03, 1.08, 0, .06);
    face(g, 0, .6, .24, .7, .24);
  },
  // dried apple rings in front of their bag
  applechips(g, o) {
    const geo = s => warp(new T.PlaneGeometry(.66, .86, 18, 24), v => { const x = abs(v.x / .33), y = abs(v.y / .43); v.z = s * (.16 * sqrt(max(0, (1 - x ** 3) * (1 - min(1, y / .88) ** 4))) + .01); });
    const t = tex(256, 320, c => { c.fillStyle = o.col || '#d9a95f'; c.fillRect(0, 0, 256, 320); c.fillStyle = '#fff6e2'; c.beginPath(); c.roundRect(40, 70, 176, 176, 40); c.fill(); c.fillStyle = '#e5342f'; c.beginPath(); c.arc(128, 164, 54, 0, 7); c.fill(); c.fillStyle = '#ffe29a'; c.beginPath(); c.arc(128, 164, 42, 0, 7); c.fill(); c.fillStyle = '#fff6e2'; c.beginPath(); c.arc(128, 164, 12, 0, 7); c.fill(); });
    const mt = tint(t, { roughness: .35, side: T.DoubleSide }); mk(geo(1), mt, 0, .43, -.1, g); mk(geo(-1), mt, 0, .43, -.1, g);
    const ring = warp(new T.TorusGeometry(.12, .06, 12, 30), v => { v.z *= .35; const a = Math.atan2(v.y, v.x); v.x *= 1 + .06 * sin(a * 5); v.y *= 1 + .06 * sin(a * 5); });
    for (const [x, y, rz] of [[-.18, .14, .3], [.16, .12, -.2]]) { const r = new T.Group(); r.position.set(x, y, .16); r.rotation.set(-.2, 0, rz); g.add(r); mk(ring, M('#f6d68a', { roughness: .6 }), 0, 0, 0, r); mk(new T.TorusGeometry(.18, .012, 8, 30), M('#d9473a', { roughness: .5 }), 0, 0, 0, r).scale.z = .5; }
    face(g, 0, .56, .07, .85);
  },
  // two glazed rice crackers
  ricecracker(g, o) {
    const ck = (par, x, y, z, rz) => { const b = new T.Group(); b.position.set(x, y, z); b.rotation.set(-.15, 0, rz); par.add(b); const m = mk(warp(rbox(.5, .62, .12, .06, 6), v => { v.z += .015 * sin(v.x * 30) * cos(v.y * 24); }), col(o, '#f0c27a', { roughness: .55 }), 0, 0, 0, b); studs(b, m.geometry, M('#fff3d0', { roughness: .2 }), .016, (i, p, n) => n.z > .8 && i % 7 === 0, [1, 1, .4]); return b; };
    ck(g, .14, .36, -.1, -.18); const f = ck(g, -.1, .34, .04, .14);
    face(f, 0, .02, .07, .9);
  },
  /* ---------- home ---------- */
  tissue(g, o) {
    const w = col(o, '#ffffff', { roughness: .75 });
    const r = new T.Group(); g.add(r); r.position.y = .3;
    mk(lathe([[.34, -.3], [.36, -.28], [.36, .28], [.34, .3], [.12, .3], [.11, .29], [.11, -.29], [.12, -.3], [.34, -.3]], 48, 20, true), w, 0, 0, 0, r);
    mk(new T.CylinderGeometry(.115, .115, .58, 32, 1, true), M('#c9a578', { roughness: .8, side: T.DoubleSide }), 0, 0, 0, r);
    const sh = mk(warp(new T.CylinderGeometry(.368, .368, .4, 40, 6, true, -.55, 1.1), v => { if (v.y < -.05) v.z += (-.05 - v.y) * .5; }), M('#fbfbf7', { roughness: .75, side: T.DoubleSide }), 0, -.12, 0, r);
    for (const a of [-.3, 0, .3]) egg(r, M('#bfe3f2', { roughness: .5 }), sin(a) * .375, -.26, cos(a) * .375 + .07, .022, .022, .006, true);
    face(g, 0, .44, .36, .95, .36);
  },
  diaper(g, o) {
    const s = shapeFrom(p => { p.moveTo(-.42, .42); p.lineTo(.42, .42); p.quadraticCurveTo(.46, .42, .45, .36); p.lineTo(.4, .08); p.quadraticCurveTo(.2, -.02, .14, -.36); p.quadraticCurveTo(0, -.42, -.14, -.36); p.quadraticCurveTo(-.2, -.02, -.4, .08); p.lineTo(-.45, .36); p.quadraticCurveTo(-.46, .42, -.42, .42); });
    const b = new T.Group(); g.add(b); b.position.y = .45;
    mk(warp(puff(s, .14, .07), v => { v.z += .06 * (1 - (v.x / .45) ** 2); }), col(o, '#ffffff', { roughness: .7 }), 0, 0, 0, b);
    mk(warp(rbox(.84, .09, .2, .04), v => { v.z += .06 * (1 - (v.x / .45) ** 2); }), M('#8fd0f2', { roughness: .6 }), 0, .4, .02, b);
    for (const q of [-1, 1]) mk(rbox(.14, .12, .05, .03), M('#ffd23f', { roughness: .5 }), q * .38, .28, .14, b);
    for (const [x, y] of [[-.2, .1], [.22, .16], [.05, -.2]]) { const m = mk(puff(star(.05, .5), .008, .008), M('#ffb3c6', { roughness: .5 }), x, y, .18, b); m.rotation.z = x * 2; }
    face(b, 0, .08, .2, .95);
  },
  rag(g, o) {
    const t = tex(128, 128, c => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, 128, 128); c.fillStyle = (o.col || '#5aa6e8') + 'aa'; for (let i = 0; i < 8; i += 2) { c.fillRect(i * 16, 0, 16, 128); c.fillRect(0, i * 16, 128, 16); } });
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(2, 2);
    const m = tint(t, { roughness: .9 });
    for (let i = 0; i < 3; i++) { const p = mk(warp(rbox(.84, .1, .6, .04, 6), v => { v.y += .02 * sin(v.x * 9 + i) * cos(v.z * 8); }), m, 0, .05 + i * .1, 0, g); p.rotation.y = (i - 1) * .08; }
    const top = mk(warp(new T.PlaneGeometry(.5, .3, 10, 10), v => { v.z = .05 * sin(v.x * 8); }), m, .1, .33, .05, g); top.rotation.x = -PI / 2 + .5;
    face(g, 0, .2, .31, .9);
  },
  // a child's water bottle: flip straw lid and a carry loop
  kettle(g, o) {
    mk(lathe([[0, 0], [.2, 0], [.23, .04], [.24, .5], [.22, .6], [0, .6]], 40, 30), col(o, '#7cc8f2', { roughness: .2 }), 0, 0, 0, g);
    mk(lathe([[0, .58], [.22, .58], [.22, .74], [.18, .8], [0, .8]], 40, 16, true), M('#ffffff', { roughness: .35 }), 0, 0, 0, g);
    wire([[0, .8, .06], [0, .9, .08], [.02, .96, .04]], .03, M('#ffd23f', { roughness: .4 }), g, 8);
    wire([[-.2, .7, 0], [-.3, .86, 0], [-.18, .98, 0], [0, 1.0, 0], [.18, .98, 0], [.3, .86, 0], [.2, .7, 0]], .025, M('#ff8a5c', { roughness: .5 }), g, 30);
    band(g, .24, .18, .3, wrapTex(.24, .18, (c, W, H) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H); c.fillStyle = '#ffb3c6'; for (const x of [-60, 0, 60]) { c.beginPath(); c.arc(W / 2 + x, H / 2, 16, 0, 7); c.fill(); } }));
    face(g, 0, .3, .245, .75, .24);
  },
  babybottle(g, o) {
    mk(lathe([[0, 0], [.18, 0], [.2, .03], [.21, .5], [.19, .58], [0, .58]], 40, 30), M('#eef6ff', { roughness: .05, transparent: true, opacity: .55 }), 0, 0, 0, g).material.depthWrite = false;
    mk(lathe([[0, .02], [.17, .02], [.185, .05], [.19, .38], [0, .38]], 40, 16, true), M('#fffdf6', { roughness: .4 }), 0, 0, 0, g);
    mk(lathe([[0, .56], [.2, .56], [.205, .66], [.18, .68], [0, .68]], 40, 12, true), col(o, '#ff9fbf', { roughness: .35 }), 0, 0, 0, g);
    mk(lathe([[0, .68], [.12, .68], [.07, .74], [.05, .82], [.055, .88], [0, .92]], 30, 20), M('#ffd9a8', { roughness: .3 }), 0, 0, 0, g);
    for (let i = 1; i < 5; i++) mk(rbox(.05, .012, .01, .004), M('#7ab0e0'), -.1, i * .09, .2, g);
    face(g, .04, .26, .205, .62, .2);
  },
  // a kitchen sponge: soft yellow under a green scrub layer
  sponge(g, o) {
    const s = mk(warp(rbox(.84, .3, .52, .1, 6), v => { v.y += .01 * sin(v.x * 40) * sin(v.z * 40); }), col(o, '#ffd84a', { roughness: .95 }), 0, .15, 0, g);
    mk(rbox(.86, .12, .54, .05, 4), M('#3f9a4a', { roughness: 1 }), 0, .34, 0, g);
    studs(g, s.geometry, M('#e9b92a', { roughness: 1 }), .02, (i, p, n) => i % 11 === 0 && n.z > .7, [1, 1, .4], [0, .15, 0]);
    face(g, 0, .17, .265, .9);
  },
  dishsoap(g, o) {
    const geo = warp(lathe([[0, 0], [.2, 0], [.24, .04], [.24, .56], [.2, .66], [.1, .72], [0, .72]], 40, 30), v => { v.z *= .62; });
    mk(geo, col(o, '#8fd14f', { roughness: .15 }), 0, 0, 0, g);
    mk(lathe([[0, .7], [.1, .7], [.1, .8], [.05, .88], [0, .9]], 28, 12, true), M('#ffffff', { roughness: .35 }), 0, 0, 0, g);
    sticker(g, .3, .26, 0, .32, .15, (c, w, h) => { c.fillStyle = '#fffbe8'; c.beginPath(); c.ellipse(w / 2, h / 2, w / 2 - 4, h / 2 - 4, 0, 0, 7); c.fill(); c.fillStyle = '#ffd23f'; c.beginPath(); c.ellipse(w / 2, h / 2, 60, 44, 0, 0, 7); c.fill(); c.fillStyle = '#6cc24a'; c.beginPath(); c.ellipse(w / 2 + 50, h / 2 - 40, 26, 12, -.6, 0, 7); c.fill(); });
    const bub = M('#e8f6ff', { roughness: .05, transparent: true, opacity: .55 });
    for (const [x, y, z, r] of [[.33, .66, .05, .07], [.4, .82, 0, .05], [-.32, .5, .06, .06]]) egg(g, bub, x, y, z, r).material.depthWrite = false;
    face(g, 0, .55, .14, .7);
  },
  handsoap(g, o) {
    bottle(g, o, '#8fd6c0', { roughness: .2 }, [[0, 0], [.22, 0], [.28, .05], [.3, .32], [.26, .46], [.12, .52], [0, .52]]);
    const w = M('#ffffff', { roughness: .35 });
    mk(new T.CylinderGeometry(.09, .1, .1, 20), w, 0, .55, 0, g); mk(new T.CylinderGeometry(.03, .03, .14, 12), w, 0, .66, 0, g);
    mk(rbox(.16, .08, .16, .03), w, 0, .75, 0, g); mk(new T.CylinderGeometry(.022, .022, .2, 10).rotateX(PI / 2), w, 0, .76, .12, g);
    // no label: it covered the eyes
    face(g, 0, .21, .3, .8, .3);
  },
  toothpaste(g, o) {
    const b = new T.Group(); g.add(b); b.position.set(0, .16, 0); b.rotation.z = .35;
    const geo = warp(new T.CylinderGeometry(.17, .17, .9, 32, 20).rotateZ(PI / 2), v => { const t = (v.x + .45) / .9; const f = step(.2, 0, t); v.z *= 1 - .85 * f; v.y *= 1 + .25 * f; });
    mk(geo, col(o, '#ffffff', { roughness: .35 }), 0, 0, 0, b);
    mk(new T.CylinderGeometry(.165, .165, .2, 32, 1, true).rotateZ(PI / 2), M('#2f7de1', { roughness: .4 }), .05, 0, 0, b);
    mk(new T.CylinderGeometry(.08, .1, .1, 24).rotateZ(-PI / 2), M('#2f7de1', { roughness: .35 }), .5, 0, 0, b);
    mk(new T.CylinderGeometry(.11, .11, .14, 24).rotateZ(-PI / 2), M('#e8453c', { roughness: .35 }), .6, 0, 0, b);
    face(b, -.1, .01, .172, .9);
  },
  // a toothbrush in its cup
  toothbrush(g, o) {
    mk(lathe([[0, 0], [.2, 0], [.22, .02], [.25, .46], [.23, .48], [.21, .46], [.19, .04], [0, .04]], 40, 24, true), M('#bfe3f2', { roughness: .3 }), 0, 0, 0, g);
    const b = new T.Group(); g.add(b); b.position.set(.04, .1, -.04); b.rotation.z = -.22;
    mk(rbox(.07, .8, .05, .025), col(o, '#ff8a5c', { roughness: .35 }), 0, .4, 0, b);
    mk(rbox(.08, .2, .06, .03), col(o, '#ff8a5c', { roughness: .35 }), 0, .86, 0, b);
    for (let i = 0; i < 4; i++) for (const x of [-.022, .022]) mk(rbox(.028, .04, .1, .012), i % 2 ? M('#5aa6e8', { roughness: .6 }) : M('#ffffff', { roughness: .6 }), x, .8 + i * .045, .06, b);
    face(g, 0, .24, .24, .8, .24);
  },
  socks(g, o) {
    const s = shapeFrom(p => { p.moveTo(-.12, .5); p.lineTo(.12, .5); p.lineTo(.12, .02); p.quadraticCurveTo(.14, -.08, .26, -.08); p.lineTo(.36, -.08); p.quadraticCurveTo(.46, -.08, .46, -.18); p.quadraticCurveTo(.46, -.28, .36, -.28); p.lineTo(.0, -.28); p.quadraticCurveTo(-.12, -.28, -.12, -.12); p.lineTo(-.12, .5); });
    const one = (c1, c2, x, z, rz) => { const t = tex(64, 256, c => { c.fillStyle = c1; c.fillRect(0, 0, 64, 256); c.fillStyle = c2; for (let i = 0; i < 6; i++) c.fillRect(0, 8 + i * 28, 64, 12); }); const geo = fitUV(puff(s, .08, .05), .6, .8); const m = mk(geo, tint(t, { roughness: .9 }), x, .3, z, g); m.rotation.z = rz; mk(rbox(.3, .08, .16, .04), M('#ffffff', { roughness: .9 }), 0, .5, 0, m); return m; };
    one(o.col || '#ff8fa8', '#ffe2ea', -.14, -.06, .12); const f = one('#7cc8f2', '#e4f4ff', .1, .06, -.12);
    face(f, 0, .3, .1, .7);
  },
  // a pair of blue-and-white slippers
  slippers(g, o) {
    const sole = shapeFrom(p => { p.moveTo(0, -.42); p.bezierCurveTo(.16, -.42, .17, -.2, .15, 0); p.bezierCurveTo(.14, .2, .2, .42, 0, .44); p.bezierCurveTo(-.2, .42, -.14, .2, -.15, 0); p.bezierCurveTo(-.17, -.2, -.16, -.42, 0, -.42); });
    const one = (x, ry) => { const b = new T.Group(); b.position.set(x, .36, 0); b.rotation.set(.8, ry, 0); g.add(b);
      mk(puff(sole, .04, .02).rotateX(PI / 2), col(o, '#2f6fd6', { roughness: .6 }), 0, .03, 0, b);
      mk(puff(sole, .04, .02).rotateX(PI / 2), M('#fbfaf5', { roughness: .7 }), 0, .09, 0, b);
      const st = mk(warp(new T.CylinderGeometry(.19, .19, .2, 28, 4, true, -PI / 2 - 1.1, 2.2), v => { v.z *= .9; }), M('#2f6fd6', { roughness: .5, side: T.DoubleSide }), 0, .14, .16, b); st.scale.set(1, 1, 1);
      return b; };
    one(-.2, .25); const f = one(.2, -.2);
    face(f, 0, .12, -.08, .7).rotation.x = -PI / 2;
  },
  // any barcode that is not registered: a snack bag whose colour follows the number
  box(g, o) {
    const h = ((o.seed || 7) * 47) % 360, c1 = o.col || `hsl(${h},85%,62%)`, c2 = o.col ? 'rgba(255,255,255,.28)' : `hsl(${(h + 40) % 360},95%,70%)`;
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
/* ---------- Taiwanese money, drawn by hand as toy money ----------
   Same colours, pictures, numbers and relative sizes as the real notes and coins, in cartoon form. */
const HAN = "'PingFang TC','Heiti TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
const TWD = {
  1000: { w: 160, c: ['#c9e8fb', '#9fd0f3', '#5b9bdc'], ink: '#233f86', gold: '#b57c28', han: '壹仟圓', coat: '#4d76b8' },
  500: { w: 155, c: ['#e6ddf0', '#f4e6d2', '#c08f6c'], ink: '#5b3524', gold: '#b57c28', han: '伍佰圓', coat: '#8a5a42' },
  100: { w: 145, c: ['#ffd9dc', '#f7a3ab', '#e0505f'], ink: '#8e1f36', gold: '#8a4f9c', han: '壹佰圓', coat: '#c73b4c' },
  50: { mm: 28, c: '#efbb3f', hi: '#fff3c0', lo: '#8a5a10', mid: '#b47d1c' },
  10: { mm: 26, c: '#c9d6e6', hi: '#ffffff', lo: '#56657a', mid: '#7f8fa6' },
  5: { mm: 22, c: '#c9d6e6', hi: '#ffffff', lo: '#56657a', mid: '#7f8fa6' },
  1: { mm: 20, c: '#d98552', hi: '#ffdcc0', lo: '#6e3014', mid: '#97481f' }
};
const isBill = d => d >= 100, COINS = { 1: '壹', 5: '伍', 10: '拾', 50: '五十' };
function person(c, x, y, s, o) {
  c.save(); c.translate(x, y); c.scale(s, s); c.lineCap = c.lineJoin = 'round';
  if (o.up) { c.strokeStyle = o.coat; c.lineWidth = 20; for (const q of [-1, 1]) { c.beginPath(); c.moveTo(q * 24, 62); c.lineTo(q * 52, 4 - (q > 0 ? 16 : 0)); c.stroke(); c.fillStyle = '#ffe2c8'; c.beginPath(); c.arc(q * 54, -6 - (q > 0 ? 16 : 0), 11, 0, 7); c.fill(); } }
  c.fillStyle = o.coat; c.beginPath(); c.moveTo(-40, 150); c.quadraticCurveTo(-44, 42, 0, 42); c.quadraticCurveTo(44, 42, 40, 150); c.fill();
  if (o.line) { c.strokeStyle = o.line; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 48); c.lineTo(0, 150); c.stroke(); }
  c.fillStyle = '#ffe2c8'; c.beginPath(); c.arc(0, 0, 44, 0, 7); c.fill();
  c.fillStyle = o.hair; c.beginPath(); if (o.girl) { c.arc(0, -4, 48, PI * .86, PI * 2.14); c.quadraticCurveTo(20, -30, -8, -24); c.quadraticCurveTo(-34, -18, -44, 18); } else { c.arc(0, -3, 46, PI * 1.02, PI * 1.98); c.quadraticCurveTo(0, -34, -46, -2); } c.fill();
  if (o.girl) for (const q of [-1, 1]) { c.beginPath(); c.ellipse(q * 50, 14, 14, 24, q * -.2, 0, 7); c.fill(); }
  const lx = (o.look || 0) * 9; c.fillStyle = o.hair; for (const q of [-1, 1]) { c.beginPath(); c.arc(q * 16 + lx, 4, 5.5, 0, 7); c.fill(); }
  c.fillStyle = 'rgba(255,120,110,.4)'; for (const q of [-1, 1]) { c.beginPath(); c.arc(q * 28 + lx * .6, 17, 8, 0, 7); c.fill(); }
  c.strokeStyle = o.hair; c.lineWidth = 4.5; c.beginPath(); c.arc(lx, 13, 10, .3, PI - .3); c.stroke(); c.restore();
}
const PIC = {
  // Dr. Sun Yat-sen in his jacket
  100(c, W, H, q) {
    const x = W * .665, y = H * .37, hair = '#5a2230'; c.lineCap = c.lineJoin = 'round';
    c.fillStyle = q.coat; c.beginPath(); c.moveTo(x - 190, H); c.bezierCurveTo(x - 180, y + 120, x - 90, y + 98, x, y + 84); c.bezierCurveTo(x + 90, y + 98, x + 180, y + 120, x + 190, H); c.fill();
    c.strokeStyle = '#9c2436'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y + 96); c.lineTo(x, H); c.stroke(); for (const s of [-1, 1]) { c.strokeRect(x + s * 78 - 30, y + 160, 60, 44); c.beginPath(); c.moveTo(x, y + 112); c.lineTo(x + s * 46, y + 124); c.lineTo(x + s * 40, y + 82); c.stroke(); }
    c.fillStyle = '#ffd9b8'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(x, y + 134 + i * 38, 6, 0, 7); c.fill(); }
    c.fillStyle = '#ffe3cd'; c.beginPath(); c.ellipse(x, y + 4, 72, 82, 0, 0, 7); c.fill(); for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * 72, y + 8, 12, 19, 0, 0, 7); c.fill(); }
    c.fillStyle = hair; c.beginPath(); c.moveTo(x - 75, y - 8); c.bezierCurveTo(x - 82, y - 100, x + 82, y - 100, x + 75, y - 8); c.bezierCurveTo(x + 62, y - 52, x + 30, y - 50, x + 4, y - 46); c.bezierCurveTo(x - 34, y - 50, x - 62, y - 50, x - 75, y - 8); c.fill();
    for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * 27, y + 4, 7.5, 0, 7); c.fill(); c.strokeStyle = hair; c.lineWidth = 7; c.beginPath(); c.moveTo(x + s * 15, y - 19); c.quadraticCurveTo(x + s * 29, y - 26, x + s * 42, y - 16); c.stroke(); }
    c.beginPath(); c.moveTo(x, y + 30); c.quadraticCurveTo(x - 30, y + 28, x - 37, y + 45); c.quadraticCurveTo(x - 16, y + 46, x, y + 39); c.quadraticCurveTo(x + 16, y + 46, x + 37, y + 45); c.quadraticCurveTo(x + 30, y + 28, x, y + 30); c.fill();
    c.strokeStyle = '#c2575c'; c.lineWidth = 5; c.beginPath(); c.arc(x, y + 44, 17, .35, PI - .35); c.stroke(); c.strokeStyle = '#e0a98c'; c.beginPath(); c.arc(x, y + 16, 8, .3, PI - .3); c.stroke();
    c.fillStyle = 'rgba(255,110,110,.35)'; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * 48, y + 32, 14, 0, 7); c.fill(); }
  },
  // the little league team throwing their caps
  500(c, W, H, q) {
    const x = W * .57, y = H * .62; c.fillStyle = '#ffe2a6'; c.beginPath(); c.ellipse(x, y - 4, 222, 150, 0, 0, 7); c.fill(); c.save(); c.clip();
    [[-150, 40, .84], [150, 40, .84], [-76, 14, .9], [78, 14, .9], [0, 34, 1.04]].forEach(([a, b, s], i) => person(c, x + a, y + b, s, { hair: '#4b2c20', coat: i % 2 ? '#ffffff' : '#fffaf2', line: q.coat, up: 1 })); c.restore();
    c.fillStyle = q.coat; for (const [a, b, r] of [[-168, -92, -.5], [-84, -128, .3], [4, -116, -.2], [96, -126, .5], [178, -84, -.3]]) { c.save(); c.translate(x + a, y + b); c.rotate(r); c.beginPath(); c.arc(0, 0, 19, PI, 0); c.lineTo(34, 3); c.lineTo(34, 8); c.lineTo(-19, 8); c.fill(); c.restore(); }
  },
  // schoolchildren around a globe
  1000(c, W, H, q) {
    const x = W * .41, y = H * .6, hair = '#26335f'; c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(W * .56, H * .62, 250, 140, 0, 0, 7); c.fill();
    person(c, x + 96, y - 34, .86, { hair, coat: '#7fa6df', look: -1, girl: 1 }); person(c, x + 250, y - 40, .95, { hair, coat: q.coat, look: -1 });
    c.strokeStyle = q.gold; c.lineWidth = 9; c.beginPath(); c.arc(x, y, 84, -1.9, 1.5); c.stroke(); c.fillStyle = q.gold; c.beginPath(); c.roundRect ? c.roundRect(x - 46, H - 42, 92, 22, 10) : c.rect(x - 46, H - 42, 92, 22); c.fill(); c.fillRect(x - 6, y + 70, 12, 40);
    c.save(); c.beginPath(); c.arc(x, y, 74, 0, 7); c.fillStyle = '#f2fbff'; c.fill(); c.clip(); c.fillStyle = '#62b96f'; for (const [a, b, r, s] of [[-30, -34, 40, 24], [34, -10, 26, 38], [-22, 34, 22, 30], [40, 48, 26, 16]]) { c.beginPath(); c.ellipse(x + a, y + b, r, s, .5, 0, 7); c.fill(); } c.restore(); c.strokeStyle = q.ink; c.lineWidth = 5; c.beginPath(); c.arc(x, y, 74, 0, 7); c.stroke();
    person(c, x + 128, y + 44, .9, { hair, coat: '#ffffff', look: -1 }); person(c, x + 218, y + 56, .86, { hair, coat: '#ff9fb0', look: -1, girl: 1 });
  }
};
const memo = f => { const m = {}; return k => m[k] || (m[k] = f(k)); };
const billMap = memo(d => tex(800, Math.round(56000 / TWD[d].w), (c, W, H) => {
  const q = TWD[d], g = c.createLinearGradient(0, 0, W, H * .4); q.c.forEach((k, i) => g.addColorStop(i / 2, k)); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.lineWidth = 2; for (let i = -2; i < 24; i++) { c.strokeStyle = i % 2 ? 'rgba(255,255,255,.4)' : q.ink + '22'; c.beginPath(); for (let x = 0; x <= W; x += 10) c.lineTo(x, i * H / 20 + sin(x / 70 + i * .35) * 14); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,.42)'; c.fillRect(0, H * .42, W * .3, H * .58);
  PIC[d](c, W, H, q);
  // plum blossom, seals, strip
  c.save(); c.translate(W * .245, H * .56); c.fillStyle = q.coat; for (let i = 0; i < 5; i++) { c.rotate(PI * .4); c.beginPath(); c.arc(0, -15, 11, 0, 7); c.fill(); } c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 8, 0, 7); c.fill(); c.restore();
  if (d > 100) { const s = c.createLinearGradient(0, 0, 0, H); ['#63d6c8', '#f7d774', '#ff9ac0', '#8fa4ff', '#63d6c8', '#f7d774'].forEach((k, i) => s.addColorStop(i / 5, k)); c.globalAlpha = .85; c.fillStyle = s; c.fillRect(W * .925, 0, W * .05, H); c.globalAlpha = 1; c.fillStyle = q.ink; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(W * .95, (i + .5) * H / 7, 8, 0, 7); c.fill(); } }
  else { c.fillStyle = q.ink; for (let i = 0; i < 6; i++) c.fillRect(W * .318, i * H / 5.5 + 8, 9, H / 9); }
  const say = (s, x, y, z, col, al = 'left', f = FONT, o = 10) => { c.font = `900 ${z}px ` + f; c.textAlign = al; c.textBaseline = 'middle'; c.lineJoin = 'round'; if (o) { c.lineWidth = o; c.strokeStyle = 'rgba(255,255,255,.92)'; c.strokeText(s, x, y); } c.fillStyle = col; c.fillText(s, x, y); };
  say('中華民國', W * (d === 1000 ? .565 : d === 500 ? .57 : .5), H * .115, 40, q.ink, 'center', HAN, 8); if (d === 100) say('玩具鈔', W * .9, H * .12, 30, q.ink, 'center', HAN, 6); else say('玩具鈔', W * .835, H * .12, 30, q.coat, 'center', HAN, 6);
  say(d, 24, H * .24, d > 999 ? 132 : 152, q.ink, 'left', FONT, 14); say(d, 28, H * .86, 66, q.gold, 'left', FONT, 8);
  say(q.han, W * (d > 100 ? .91 : .975), H * .85, 66, q.ink, 'right', HAN, 11);
}));
const coinMap = memo(d => tex(320, 320, c => {
  const q = TWD[d], g = c.createLinearGradient(40, 20, 280, 300); g.addColorStop(0, q.hi); g.addColorStop(.35, q.c); g.addColorStop(.75, q.c); g.addColorStop(1, q.mid); c.fillStyle = g; c.fillRect(0, 0, 320, 320); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineCap = 'round';
  const em = f => { for (const [o, k] of [[4, q.hi], [-2, q.lo], [0, q.mid]]) { c.save(); c.translate(160 + o * .7, 160 + o); c.fillStyle = c.strokeStyle = k; f(); c.restore(); } };
  em(() => { // the ring of each coin: lattice, scrolls, plum blossom, rice
    if (d === 1) { c.lineWidth = 5; for (let i = 0; i < 36; i++) { c.rotate(PI / 18); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(-s * 9, -145); c.lineTo(s * 9, -116); c.stroke(); } } c.beginPath(); c.arc(0, 0, 112, 0, 7); c.stroke(); }
    if (d === 5) { c.lineWidth = 7; for (let i = 0; i < 12; i++) { c.rotate(PI / 6); c.beginPath(); c.arc(0, -130, 12, i % 2 ? 0 : PI, i % 2 ? 4.4 : PI + 4.4); c.stroke(); c.beginPath(); c.arc(33, -126, 5, 0, 7); c.fill(); } }
    if (d === 10) for (let i = 0; i < 10; i++) { c.rotate(PI / 5); if (i === 4 || i === 8 || i === 0) continue; c.save(); c.translate(0, -130); if (i % 2) for (let k = 0; k < 5; k++) { c.rotate(PI * .4); c.beginPath(); c.arc(0, -8, 6.5, 0, 7); c.fill(); } else { c.beginPath(); c.ellipse(0, 0, 18, 7, .3, 0, 7); c.fill(); } c.restore(); }
    if (d === 50) for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const a = PI / 2 + s * (.35 + i * .27); c.save(); c.translate(cos(a) * 130, sin(a) * 130); c.rotate(a + s * .5); c.beginPath(); c.ellipse(0, 0, 8, 15, 0, 0, 7); c.fill(); c.restore(); }
  });
  em(() => { c.font = `900 ${d > 9 ? 148 : 150}px ` + FONT; c.lineWidth = 8; c.strokeText(d, 0, d === 50 ? 12 : 38); c.fillText(d, 0, d === 50 ? 12 : 38); c.font = `900 ${d === 50 ? 40 : d === 10 ? 58 : 48}px ` + HAN; if (d === 50) c.fillText('五十圓', 0, -92); else { const k = d > 9 ? 44 : 34, y = d > 9 ? -74 : -66; c.fillText('圓', -k, y); c.fillText(COINS[d], k, y); } });
}));
const BILLH = d => 70 / TWD[d].w;
// a note 1 wide (the 1000 is the widest); n > 1 makes a tied bundle
function bill(d, n = 1, bend = .035) {
  const g = new T.Group(), w = TWD[d].w / 160, h = 70 / 160, mp = billMap(d), p = new T.PlaneGeometry(w, h, 20, 1); if (n < 2) warp(p, v => { v.z = bend * sin(v.x * 4.4 + .6); });
  const m = tint(mp, { side: T.DoubleSide, roughness: .85, rim: 0, emissive: '#ffffff', emissiveMap: mp, emissiveIntensity: .34 });
  if (n > 1) { mk(rbox(w, h, .1, .012, 1), M('#f4efe6', { roughness: .9 }), 0, 0, 0, g); mk(p, m, 0, 0, .053, g).castShadow = false; mk(rbox(.13, h + .012, .114, .01, 1), M('#ff6a57'), 0, 0, 0, g); }
  else mk(p, m, 0, 0, 0, g);
  return g;
}
// a coin facing +z; the 50 is 1 across
function coinBig(d) {
  const g = new T.Group(), q = TWD[d], r = q.mm / 56, m = M(q.c, { metalness: .4, roughness: .3 });
  mk(lathe([[0, -.05], [.46, -.05], [.5, -.025], [.5, .035], [.47, .055], [.43, .05], [.425, .032], [0, .032]], 44, 0, true).rotateX(PI / 2), m, 0, 0, 0, g);
  const f = new T.Mesh(new T.CircleGeometry(.426, 40), tint(coinMap(d), { metalness: .25, roughness: .34, rim: .1 })); f.position.z = .036; f.receiveShadow = true; g.add(f); g.scale.setScalar(r * 2); const o = new T.Group(); o.add(g); return o;
}
const money = (d, n) => isBill(d) ? bill(d, n, .018) : coinBig(d);
function note(bend = .12) { const g = bill(100, 1, bend * .6); g.scale.setScalar(1.22); const o = new T.Group(); o.add(g); return o; }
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
  { k: 'pig', c: '#ffb5bf', m: '#ff9aa9', in: '#ff8d9f', cloth: () => dots('#8bd06a', '#f4ffdf', 8, 18), sleeve: '#8bd06a' },
  // added in v15. d = markings (stripes, spots, mane), b = belly when it differs from the muzzle
  { k: 'giraffe', c: '#f5c451', d: '#c9822f', m: '#fbe6b0', in: '#f3a77f', cloth: () => dots('#7cc8f2', '#ffffff'), sleeve: '#7cc8f2' },
  { k: 'monkey', c: '#a8693a', m: '#f6cfa4', in: '#f2b48e', cloth: () => stripes('#ffd04f', '#ff9f43', 16), sleeve: '#ff9f43' },
  { k: 'lion', c: '#f2b04f', d: '#c46a2a', m: '#fbe2b8', in: '#f3a77f', cloth: () => stripes('#5cc97a', '#7ad694', 20), sleeve: '#5cc97a' },
  { k: 'tiger', c: '#f5933a', d: '#3d2b26', m: '#ffffff', in: '#ffb9a8', cloth: () => dots('#ff8fa8', '#ffffff'), sleeve: '#ff8fa8' },
  { k: 'zebra', c: '#faf8f3', d: '#35313b', m: '#8a8592', b: '#ffffff', in: '#c9c4cc', cloth: () => stripes('#ff6a57', '#ff8a7a', 16), sleeve: '#ff6a57' },
  { k: 'sheep', c: '#f7e9d4', d: '#ffffff', m: '#fff7ec', in: '#ffc2c8', cloth: () => dots('#9b6be0', '#f3eaff'), sleeve: '#9b6be0' },
  { k: 'dolphin', c: '#86b8e8', m: '#e8f3fb', in: '#86b8e8', cloth: () => stripes('#ffffff', '#2f7de1', 14), sleeve: '#2f7de1' },
  { k: 'seal', c: '#b9c3ce', m: '#e6ebf0', in: '#b9c3ce', cloth: () => dots('#ffd23f', '#ffffff'), sleeve: '#ffd23f' },
  { k: 'penguin', c: '#3f4656', m: '#ffffff', p: '#ffae3a', in: '#3f4656', cloth: () => stripes('#e8453c', '#ff6a5c', 22), sleeve: '#e8453c' }
];
// the dog only dances
const DOG = { k: 'dog', c: '#fdf6ec', d: '#c98a55', m: '#ffffff', in: '#c98a55' };
// cats: ginger, grey and calico. As customers they wear clothes; with kit they are the small shop cats that stand, dance and have a tail
const CATS = [
  { k: 'cat', id: 'cat0', c: '#f8a94f', d: '#dd7526', m: '#fffaf2', in: '#ffb9a8', cloth: () => stripes('#ffffff', '#4f93ea', 14), sleeve: '#4f93ea' },
  { k: 'cat', id: 'cat1', c: '#aab4c4', d: '#717c91', m: '#ffffff', in: '#ffb7c0', cloth: () => dots('#ffcf4a', '#fffbe8'), sleeve: '#ffcf4a' },
  { k: 'cat', id: 'cat2', c: '#fffaf3', d: '#f29a4c', e: '#4d4753', m: '#ffffff', in: '#ffb7c0', cloth: () => stripes('#ff8fa8', '#ffa9bc', 18), sleeve: '#ff8fa8' }
];
// fur markings wrapped around the head (front = middle of the picture) and the body
const catHead = w => tex(1024, 512, (c) => {
  c.fillStyle = w.c; c.fillRect(0, 0, 1024, 512); c.lineCap = 'round'; const blob = (x, y, a, b, col, r = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, a, b, r, 0, 7); c.fill(); };
  if (w.e) { blob(330, 110, 135, 125, w.d, .3); blob(735, 80, 150, 120, w.e, -.3); blob(60, 260, 130, 110, w.d); blob(960, 250, 120, 120, w.e); }
  else {
    c.strokeStyle = w.d; c.lineWidth = 30; for (const [x, a, b] of [[512, 60, 158], [446, 78, 140], [578, 78, 140]]) { c.beginPath(); c.moveTo(x, a); c.lineTo(512 + (x - 512) * .72, b); c.stroke(); }
    c.lineWidth = 24; for (const q of [-1, 1]) for (const [x, y, l] of [[232, 262, 58], [222, 314, 48]]) { c.beginPath(); c.moveTo(512 + q * x, y); c.quadraticCurveTo(512 + q * (x + l / 2), y - 6, 512 + q * (x + l), y + 12); c.stroke(); }
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-80, 110 + i * 60); c.lineTo(80, 110 + i * 60); c.moveTo(944, 110 + i * 60); c.lineTo(1104, 110 + i * 60); c.stroke(); }
    blob(512, 352, 120, 84, w.m);
  }
});
const catBody = w => tex(512, 256, (c) => {
  c.fillStyle = w.c; c.fillRect(0, 0, 512, 256); c.lineCap = 'round';
  if (w.e) { c.fillStyle = w.d; c.beginPath(); c.ellipse(120, 120, 70, 80, 0, 0, 7); c.fill(); c.fillStyle = w.e; c.beginPath(); c.ellipse(420, 170, 70, 60, 0, 0, 7); c.fill(); }
  else { c.strokeStyle = w.d; c.lineWidth = 20; for (let i = 0; i < 3; i++) for (const q of [-1, 1]) { c.beginPath(); c.moveTo(256 + q * 112, 70 + i * 56); c.lineTo(256 + q * 260, 62 + i * 56); c.stroke(); } }
  c.fillStyle = w.m; c.beginPath(); c.ellipse(256, 150, 62, 92, 0, 0, 7); c.fill();
});
// heads with markings: a picture wrapped round the head, front in the middle (x = 512), top of the head at y = 0
const spotsAt = (c, col, list) => { c.fillStyle = col; for (const [x, y, r, k] of list) { c.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + k, q = r * (.82 + .18 * sin(a * 3 + k)); c[i ? 'lineTo' : 'moveTo'](x + cos(a) * q, y + sin(a) * q * .85); } c.closePath(); c.fill(); } };
const HEADS = {
  tiger: w => tex(1024, 512, c => {
    c.fillStyle = w.c; c.fillRect(0, 0, 1024, 512); c.fillStyle = w.d;
    const wedge = (x, y, l, t, dir) => { c.beginPath(); c.moveTo(x, y - t); c.quadraticCurveTo(x + dir * l * .6, y - t * .4, x + dir * l, y); c.quadraticCurveTo(x + dir * l * .6, y + t * .4, x, y + t); c.fill(); };
    for (const [x, l] of [[512, 110], [452, 80], [572, 80]]) { c.beginPath(); c.moveTo(x - 16, 40); c.lineTo(x + 16, 40); c.lineTo(x, 40 + l); c.fill(); }
    for (const q of [-1, 1]) for (const [y, l] of [[170, 90], [225, 110], [300, 90]]) wedge(512 + q * 330, y, l, 16, -q);
    for (const x of [0, 1024]) for (const y of [120, 200, 280]) wedge(x, y, 110, 18, x ? -1 : 1);
    c.fillStyle = w.m; c.beginPath(); c.ellipse(512, 372, 190, 96, 0, 0, 7); c.fill();
    for (const q of [-1, 1]) { c.beginPath(); c.ellipse(512 + q * 66, 210, 30, 22, 0, 0, 7); c.fill(); }
  }),
  zebra: w => tex(1024, 512, c => {
    c.fillStyle = w.c; c.fillRect(0, 0, 1024, 512); c.fillStyle = w.d;
    for (let x = -40; x < 1080; x += 74) { if (abs(x - 512) < 30) continue; c.beginPath(); c.moveTo(x - 18, 0); c.quadraticCurveTo(x + 30, 160, x - 10, 340); c.lineTo(x + 14, 340); c.quadraticCurveTo(x + 54, 160, x + 18, 0); c.fill(); }
    c.beginPath(); c.moveTo(496, 0); c.lineTo(528, 0); c.lineTo(520, 150); c.lineTo(504, 150); c.fill();
    c.fillStyle = w.c; for (const q of [-1, 1]) { c.beginPath(); c.ellipse(512 + q * 66, 248, 48, 44, 0, 0, 7); c.fill(); }
  }),
  giraffe: w => tex(1024, 512, c => {
    c.fillStyle = w.c; c.fillRect(0, 0, 1024, 512);
    spotsAt(c, w.d, [[512, 70, 40, 1], [420, 120, 34, 2], [604, 118, 34, 3], [330, 230, 40, 4], [694, 228, 40, 5], [250, 120, 44, 6], [774, 122, 44, 7], [140, 220, 50, 8], [884, 220, 50, 9], [40, 120, 46, 1], [984, 120, 46, 2], [200, 330, 40, 3], [824, 330, 40, 4], [80, 340, 40, 5], [944, 340, 40, 6]]);
  })
};
// faces coloured straight onto the head: where the lighter skin, mask or patch is
const PAINT = {
  monkey: (w, x, y, z) => step(.3, .18, min(Math.hypot(abs(x) - .3, y - .04), Math.hypot(x * .8, y + .32))) * step(-.1, .25, z),
  penguin: (w, x, y, z) => step(.36, .26, min(Math.hypot(abs(x) - .3, y - .02), Math.hypot(x * .9, y + .3) + .02)) * step(-.05, .3, z),
  dolphin: (w, x, y, z) => step(-.28, -.42, y) * step(-.2, .2, z),
  dog: (w, x, y, z) => step(.3, .22, Math.hypot(x + .33, y - .06)) * step(0, .3, z)
};
// bodies of the dancers that are not cats: stripes, spots or a plain coat, and the belly
const BODIES = {
  zebra: w => tex(512, 256, c => { c.fillStyle = w.c; c.fillRect(0, 0, 512, 256); c.fillStyle = w.d; for (let x = 0; x < 512; x += 46) { c.beginPath(); c.moveTo(x - 10, 0); c.quadraticCurveTo(x + 22, 128, x - 6, 256); c.lineTo(x + 10, 256); c.quadraticCurveTo(x + 38, 128, x + 10, 0); c.fill(); } c.fillStyle = w.b; c.beginPath(); c.ellipse(256, 150, 62, 92, 0, 0, 7); c.fill(); }),
  giraffe: w => tex(512, 256, c => { c.fillStyle = w.c; c.fillRect(0, 0, 512, 256); spotsAt(c, w.d, [[60, 60, 30, 1], [160, 120, 34, 2], [90, 190, 30, 3], [420, 70, 32, 4], [350, 140, 30, 5], [440, 200, 30, 6], [256, 30, 26, 7], [10, 130, 28, 8], [502, 130, 28, 9]]); c.fillStyle = w.m; c.beginPath(); c.ellipse(256, 150, 58, 88, 0, 0, 7); c.fill(); }),
  penguin: w => tex(512, 256, c => { c.fillStyle = w.c; c.fillRect(0, 0, 512, 256); c.fillStyle = w.m; c.beginPath(); c.ellipse(256, 150, 120, 120, 0, 0, 7); c.fill(); }),
  plain: w => tex(512, 256, c => { c.fillStyle = w.c; c.fillRect(0, 0, 512, 256); if (w.k === 'dog') { c.fillStyle = w.d; c.beginPath(); c.ellipse(430, 90, 70, 56, 0, 0, 7); c.fill(); } c.fillStyle = w.b || w.m; c.beginPath(); c.ellipse(256, 150, 62, 92, 0, 0, 7); c.fill(); })
};
// who dances: the three cats first (they also play in the shop), then the rest
const DANCERS = [...CATS, ...['giraffe', 'lion', 'tiger', 'zebra', 'penguin', 'sheep'].map(k => WHO.find(w => w.k === k)), DOG];
// the order customers come in (a cat comes every third time): old friends and new ones take turns
const LINE = ['bear', 'giraffe', 'bunny', 'lion', 'fox', 'penguin', 'panda', 'monkey', 'pig', 'tiger', 'zebra', 'dolphin', 'sheep', 'seal'].map(k => WHO.find(w => w.k === k));
// each dance takes the next three from a shuffled deck, so every dancer gets a turn
let deck = [];
function nextDancers() {
  const out = [];
  while (out.length < 3) {
    if (!deck.length) { deck = [...DANCERS.keys()]; for (let i = deck.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; } }
    const j = deck.shift(); if (!out.includes(j)) out.push(j);
  }
  return out;
}
const ray = new T.Raycaster(), kits = [];
const kitty = i => kits[i] || (kits[i] = animal({ ...DANCERS[i], kit: true }));
function animal(w) {
  const root = new T.Group(), body = new T.Group(), head = new T.Group(), fur = M(w.c, { roughness: .78, rim: .42 }), dark = M('#3d3942', { roughness: .75, rim: .4 }), A = { w, root, body, head, ears: [], eyes: [], sway: 0 };
  root.scale.setScalar(1.1); root.add(body); body.add(head); head.position.y = w.kit ? 1.66 : 1.4;
  // body and clothes
  if (w.kit) kitBody(A, fur); else mk(lathe([[0, -1.3], [.6, -1.28], [.86, -.9], [.84, -.3], [.7, .25], [.5, .62], [.36, .8], [0, .84]], 44, 44), tint(w.cloth(), { roughness: .85, rim: .25 }), 0, 0, 0, body);
  if (w.k === 'bear') {
    const d = M('#4b86e0', { roughness: .8 }), bib = mk(warp(rbox(.86, .62, .1, .05, 8), v => { v.z -= v.x * v.x * .6; }), d, 0, .12, .8, body); bib.rotation.x = -.34;
    for (const q of [-1, 1]) { wire([[q * .34, .3, .66], [q * .4, .56, .46], [q * .36, .78, .12]], .06, d, body); egg(body, M('#ffd23f', { roughness: .3 }), q * .31, .28, .74, .06, .06, .04, true); }
    mk(warp(puff(heart(.2), .02, .02), v => v), M('#ff6b5e'), 0, .12, .87, body).rotation.x = -.34;
  }
  if (w.k === 'cat') { const y = w.kit ? .98 : .7; mk(new T.TorusGeometry(w.kit ? .34 : .4, .07, 14, 40).rotateX(PI / 2 - .1), M(w.id === 'cat2' ? '#38b6a8' : '#ff5a4f', { roughness: .5 }), 0, y, .03, body); const z = w.kit ? .41 : .48; egg(body, M('#ffc93a', { metalness: .35, roughness: .25 }), 0, y - .12, z, .12); egg(body, M('#8a5a10'), 0, y - .17, z + .09, .03, .03, .03, true); }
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
  if (w.k === 'cat') fm = tint(catHead(w), { roughness: .78, rim: .42 });
  if (HEADS[w.k]) fm = tint(HEADS[w.k](w), { roughness: .78, rim: .42 });
  if (PAINT[w.k]) { const lt = new T.Color(w.k === 'dog' ? w.d : w.m); paint(geo, (x, y, z, c) => c.set(w.c).lerp(lt, PAINT[w.k](w, x, y, z))); fm = M('#ffffff', { vertexColors: true, roughness: .78, rim: .42 }); }
  // the giraffe's long neck lifts its head
  if (w.k === 'giraffe') { const up = w.kit ? .3 : .38; head.position.y += up; mk(new T.CylinderGeometry(.26, .34, up + .5, 28), tint(BODIES.giraffe(w), { roughness: .8, rim: .4 }), 0, head.position.y - .55 - up / 2 + .15, -.05, body); }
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
  const MZ = M(w.m, { roughness: .8, rim: .3 });
  if (w.k === 'giraffe' || w.k === 'zebra') {      // a long horse-like nose
    egg(mz, MZ, 0, -.28, .66, .4, .3, .44);
    for (const q of [-1, 1]) egg(mz, M(w.k === 'zebra' ? '#2a2630' : '#8a5a2a', { roughness: .5 }), q * .13, -.2, 1.07, .045, .06, .03, true);
    mouthY = -.44; mouthZ = 1.0;
  } else if (w.k === 'dolphin') {                  // a snout, no nose
    egg(mz, M(w.c, { roughness: .4, rim: .3 }), 0, -.26, .78, .24, .19, .4); egg(mz, MZ, 0, -.31, .8, .21, .13, .37);
    mouthY = -.32; mouthZ = 1.15;
  } else if (w.k === 'penguin') {                  // a beak
    const bk = new T.Group(); bk.position.set(0, -.12, .8); mz.add(bk); mk(lathe([[0, 0], [.13, .02], [.12, .1], [.05, .26], [0, .3]], 24, 16).rotateX(PI / 2), M(w.p, { roughness: .35 }), 0, 0, 0, bk).scale.y = .7;
    mouthY = -.32; mouthZ = .86;
  } else if (w.k === 'monkey') {
    egg(mz, MZ, 0, -.26, .66, .42, .28, .32); for (const q of [-1, 1]) egg(mz, M('#6b3a24'), q * .05, -.14, .96, .026, .02, .02, true);
    mouthY = -.32; mouthZ = .975;
  } else if (w.k === 'sheep') {
    egg(mz, MZ, 0, -.24, .7, .3, .22, .26); egg(mz, M('#ff9fb0', { roughness: .3 }), 0, -.13, .93, .075, .05, .05, true);
    mouthY = -.27; mouthZ = .955;
  } else if (w.k === 'seal' || w.k === 'tiger') {  // round whisker pads
    for (const q of [-1, 1]) { egg(mz, MZ, q * .125, -.245, .755, .19, .155, .19); studs(mz, BALLS, M(w.k === 'seal' ? '#6f7883' : '#8a6350'), .02, (i, p) => i % 5 === 0 && p.z > .5 && p.y > -.3, [1, 1, 1], [q * .17, -.25, .86]).scale.setScalar(.14); }
    for (const q of [-1, 1]) for (let i = 0; i < (w.k === 'seal' ? 3 : 2); i++) wire([[q * .27, -.2 - i * .06, .83], [q * .5, -.17 - i * .08, .86], [q * .8, -.12 - i * .13, .74]], .0115, M(w.k === 'seal' ? '#ffffff' : '#5a4038'), mz, 8).children.forEach(h => { h.castShadow = false; });
    egg(mz, w.k === 'seal' ? BLACK : M('#ff7f93', { roughness: .3 }), 0, -.135, .95, .085, .06, .06, true);
    mouthY = -.285; mouthZ = .95;
  } else if (w.k === 'pig') {
    const s = mk(new T.CylinderGeometry(.2, .22, .22, 36).rotateX(PI / 2), M(w.m, { roughness: .6 }), 0, -.15, .86, mz); s.scale.x = 1.2;
    const f = egg(mz, M(w.m, { roughness: .6 }), 0, -.15, .965, .24, .2, .045); f.castShadow = false;
    for (const q of [-1, 1]) egg(mz, M('#c65a70'), q * .085, -.15, 1.003, .036, .058, .018, true);
    mouthY = -.43; mouthZ = .81;
  } else {
    const fx = w.k === 'fox', ct = w.k === 'cat'; if (ct) for (const q of [-1, 1]) { egg(mz, M(w.m, { roughness: .8, rim: .3 }), q * .125, -.245, .755, .19, .155, .19); for (let i = 0; i < 3; i++) wire([[q * .27, -.2 - i * .055, .83], [q * .5, -.17 - i * .075, .86], [q * .84, -.1 - i * .13, .74]], .0115, M(w.id === 'cat1' ? '#ffffff' : '#8a6350'), mz, 8).children.forEach(h => { h.castShadow = false; }); }
    else egg(mz, M(w.m, { roughness: .8, rim: .3 }), 0, -.24, fx ? .74 : .72, fx ? .27 : .33, fx ? .2 : .235, fx ? .36 : .26);
    const pk = w.k === 'bunny' || ct, nc = pk ? M(ct ? '#ff7f93' : '#ff8fa3', { roughness: .3 }) : w.k === 'lion' ? M('#7a3f2a', GLOSS) : BLACK; egg(mz, nc, 0, fx ? -.12 : ct ? -.135 : -.11, fx ? 1.07 : .935, pk ? .07 : .095, pk ? .05 : .066, .06, true);
    mouthY = ct ? -.285 : -.27; mouthZ = fx ? 1.083 : ct ? .95 : .972;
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
    if (w.k === 'cat') ear(q, .53, .47, -.02, (p) => { p.rotation.z = q * -.4; mk(lathe([[.33, -.08], [.32, .06], [.22, .28], [.07, .47], [0, .5]], 30, 26), w.e ? M(q < 0 ? w.d : w.e, { roughness: .78, rim: .42 }) : fur, 0, 0, 0, p).scale.z = .52; mk(lathe([[.2, .0], [.19, .08], [.12, .24], [0, .38]], 24, 20), M(w.in, { roughness: .8 }), 0, 0, .105, p).scale.z = .45; });
    if (w.k === 'lion' || w.k === 'tiger') ear(q, .58, .58, -.05, (p) => { p.rotation.z = q * -.6; egg(p, fur, 0, .1, 0, .22, .2, .13); egg(p, M(w.k === 'tiger' ? '#ffffff' : w.in, { roughness: .8 }), 0, .1, .075, .13, .12, .07); if (w.k === 'tiger') egg(p, M(w.d), 0, .1, -.06, .16, .15, .08); });
    if (w.k === 'monkey') ear(q, .86, .06, -.08, (p) => { p.rotation.y = q * .6; egg(p, fur, 0, 0, 0, .26, .27, .12); egg(p, M(w.m, { roughness: .8 }), 0, 0, .07, .17, .18, .07); });
    if (w.k === 'dog') ear(q, .8, .42, -.02, (p) => { p.rotation.set(0, q * .35, q * .3); egg(p, M(w.d, { roughness: .8, rim: .4 }), 0, -.32, 0, .22, .42, .12); });
    if (w.k === 'giraffe' || w.k === 'sheep') ear(q, .78, w.k === 'sheep' ? .2 : .42, -.12, (p) => { p.rotation.z = q * (w.k === 'sheep' ? .5 : -.25); egg(p, w.k === 'sheep' ? M(w.c, { roughness: .8 }) : fur, q * .16, 0, 0, .27, .11, .09); egg(p, M(w.in, { roughness: .8 }), q * .17, 0, .05, .18, .06, .05); });
    if (w.k === 'zebra') ear(q, .42, .62, -.05, (p) => { p.rotation.z = q * -.3; const g2 = paint(lathe([[.17, -.04], [.17, .1], [.12, .34], [.05, .5], [0, .54]], 26, 22), (x, y, z, c) => c.set(w.c).lerp(new T.Color(w.d), step(.36, .44, y))); mk(g2, M('#ffffff', { vertexColors: true, roughness: .78, rim: .42 }), 0, 0, 0, p).scale.z = .55; mk(lathe([[.1, .04], [.1, .1], [.06, .26], [0, .36]], 20, 16), M(w.in, { roughness: .85 }), 0, 0, .06, p).scale.z = .5; });
    if (w.k === 'pig') ear(q, .46, .62, .06, (p) => { p.rotation.set(.35, 0, q * -.5); mk(lathe([[.19, -.06], [.19, .08], [.12, .28], [0, .4]], 28, 24), fur, 0, 0, 0, p).scale.z = .45; mk(lathe([[.11, .02], [.11, .09], [.06, .22], [0, .3]], 22, 18), M(w.in), 0, 0, .06, p).scale.z = .4; });
  }
  if (w.k === 'lion') {                            // the mane, in two tones, round the back of the head
    const a = M(w.d, { roughness: .85, rim: .4 }), b2 = M('#e08a3a', { roughness: .85, rim: .4 });
    for (let i = 0; i < 16; i++) { const t = i / 16 * PI * 2; egg(head, i % 2 ? a : b2, cos(t) * .86, sin(t) * .74 + .02, -.22, .3, .3, .22); }
    for (let i = 0; i < 3; i++) egg(head, a, (i - 1) * .16, .78, .12, .12, .1, .1);
  }
  if (w.k === 'giraffe') for (const q of [-1, 1]) { const o = new T.Group(); o.position.set(q * .26, .66, -.1); o.rotation.z = q * -.18; head.add(o); mk(new T.CylinderGeometry(.05, .065, .3, 14), fur, 0, .15, 0, o); egg(o, M('#a8632a', { roughness: .6 }), 0, .32, 0, .085); }
  if (w.k === 'zebra') for (let i = 0; i < 6; i++) { const t = .15 + i * .19; egg(head, M(i % 2 ? w.d : '#5a5560', { roughness: .85 }), 0, cos(t) * .86 + .04, sin(t) * -.8 + .5, .07, .13, .1); }
  if (w.k === 'sheep') { const wl = M(w.d, { roughness: .95, rim: .5 }); for (let i = 0; i < 11; i++) { const t = i / 11 * PI * 2; egg(head, wl, cos(t) * .42, .68 + sin(t) * .1, sin(t) * .34 - .05, .22, .2, .22); } egg(head, wl, 0, .82, 0, .26, .2, .26); for (const q of [-1, 1]) egg(head, wl, q * .74, .4, -.1, .22, .22, .2); }
  if (w.k === 'monkey') for (let i = 0; i < 3; i++) { const c3 = wire([[(i - 1) * .08, .74, .1], [(i - 1) * .1, .9, .1], [(i - 1) * .14 + .05, .96, .08]], .035, fur, head, 8); }
  if (w.k === 'dolphin') { mk(puff(shapeFrom(p => { p.moveTo(-.22, 0); p.quadraticCurveTo(.0, .1, .12, .42); p.quadraticCurveTo(.16, .14, .26, 0); p.closePath(); }), .1, .06), fur, -.06, .66, -.3, head).rotation.y = PI / 2 - .75; egg(head, M('#4d7fb0'), 0, .8, .15, .05, .02, .05, true); }
  if (w.k === 'bunny') { const c = M('#ff5f6d', { roughness: .4 }), b = new T.Group(); b.position.set(.42, .66, .2); b.rotation.z = -.35; b.scale.setScalar(1.35); head.add(b); for (const q of [-1, 1]) { const e = egg(b, c, q * .12, 0, 0, .12, .09, .05); e.rotation.z = q * .3; } egg(b, c, 0, 0, .02, .05); }
  if (w.k === 'pig') { const f = new T.Group(); f.position.set(-.4, .64, .36); f.rotation.set(-.35, -.3, .3); head.add(f); for (let i = 0; i < 5; i++) egg(f, WHITE, cos(i * PI * .4) * .1, sin(i * PI * .4) * .1, 0, .07, .07, .035, true); egg(f, M('#ffc93a'), 0, 0, .03, .058, .058, .04, true); }
  if (w.k === 'bear') { const h = new T.Group(); h.position.set(.0, .76, .06); h.rotation.z = -.1; head.add(h); mk(lathe([[0, .26], [.2, .24], [.33, .1], [.36, 0], [.34, -.03]], 40, 30), M('#ff5f52', { roughness: .75 }), 0, 0, 0, h); const v = mk(lathe([[0, .04], [.3, .03], [.42, 0], [.3, -.015], [0, -.01]], 36, 24), M('#e84b40', { roughness: .75 }), 0, .0, .24, h); v.scale.x = .85; egg(h, M('#ffd23f'), 0, .28, 0, .06, .05, .06, true); }
  // arms: hinge at the shoulder, paw at the end
  const arm = (q) => { const p = new T.Group(), k = new T.Group(); body.add(p); p.add(k); if (w.kit) { p.position.set(q * .32, .84, .1); mk(lathe([[0, .12], [.12, .08], [.135, -.2], [.15, -.42]], 24, 20), fur, 0, 0, 0, k); egg(k, M(w.m, { roughness: .8, rim: .3 }), 0, -.47, 0, .165, .16, .165); return p; } p.position.set(q * .56, .5, .1); mk(lathe([[0, .14], [.13, .1], [.185, -.1], [.2, -.4], [.17, -.47], [0, -.46]], 28, 28), M(w.sleeve, { roughness: .85 }), 0, 0, 0, k); mk(lathe([[0, -.38], [.13, -.4], [.155, -.6], [.17, -.74], [.1, -.87], [0, -.9]], 26, 26), w.k === 'panda' ? dark : fur, 0, 0, 0, k); return p; };
  A.aL = arm(-1); A.aR = arm(1);
  return A;
}

// tails: cat (long, striped), tuft (thin with a dark tip), short (dog), puff (sheep), none (penguin)
const TAILS = { cat: 7, tiger: 7, lion: 6, giraffe: 6, zebra: 6, dog: 4, sheep: 2, penguin: 0 };
function kitBody(A, fur) {
  const b = A.body, w = A.w, k = w.k, paw = M(k === 'penguin' ? w.p : k === 'zebra' || k === 'giraffe' ? '#5a4a40' : k === 'sheep' ? '#8a6a5a' : w.m, { roughness: .8, rim: .3 }); A.legs = []; A.tail = [];
  const coat = k === 'cat' || k === 'tiger' ? catBody(w) : (BODIES[k] || BODIES.plain)(w);
  mk(lathe([[0, .16], [.28, .18], [.43, .36], [.42, .62], [.32, .9], [.2, 1.08], [0, 1.12]], 40, 36), tint(coat, { roughness: .8, rim: .4 }), 0, 0, 0, b);
  if (k === 'sheep') { const wl = M(w.d, { roughness: .95, rim: .5 }); for (let i = 0; i < 14; i++) { const t = i / 7 * PI, y = .36 + (i % 7) * .1; egg(b, wl, cos(t) * .36, y, sin(t) * .34 - .04, .17, .16, .17); } }
  for (const q of [-1, 1]) { const l = new T.Group(); l.position.set(q * .23, .34, .06); b.add(l); mk(lathe([[0, .12], [.15, .08], [.17, -.12], [.16, -.24], [0, -.24]], 24, 20), k === 'sheep' ? M(w.c) : fur, 0, 0, 0, l); egg(l, paw, 0, -.22, .07, .19, .12, .24); A.legs.push(l); }
  const n = TAILS[k] ?? 7, thin = k === 'lion' || k === 'giraffe' || k === 'zebra';
  let p = b; for (let i = 0; i < n; i++) {
    const s = new T.Group(); s.position.set(0, i ? .19 : .34, i ? 0 : -.34); p.add(s); A.tail.push(s); p = s;
    const tip = thin && i === n - 1, m = tip ? M(k === 'giraffe' ? '#7a4a25' : w.d, { roughness: .9, rim: .4 }) : k === 'sheep' ? M(w.d, { roughness: .95 }) : i > 4 && !thin ? paw : i % 2 && !w.e && (k === 'cat' || k === 'tiger') ? M(w.d, { roughness: .8, rim: .4 }) : fur;
    const r = tip ? .1 : thin ? .05 : k === 'sheep' ? .14 : .115 - i * .004; egg(s, m, 0, .09, 0, r, tip ? .16 : .175, r, true);
  }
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
  // its own materials (not the shared ones from M) so each customer can get a new colour
  const m = soft(new T.MeshStandardMaterial({ color: BAGS[0][0], roughness: .75, side: T.DoubleSide }), .4), hm = soft(new T.MeshStandardMaterial({ color: BAGS[0][1], roughness: .7 }), .32); mk(geo, m, 0, 0, 0, b); mk(rbox(1.1, .05, .62, .02), m, 0, .03, 0, b);
  for (const q of [1, -1]) wire([[-.3, .82, q * .4], [-.3, 1.1, q * .4], [-.2, 1.36, q * .34], [0, 1.44, q * .31], [.2, 1.36, q * .34], [.3, 1.1, q * .4], [.3, .82, q * .4]], .045, hm, b, 36);
  const h = mk(puff(heart(.46), .02, .02), WHITE, 0, .52, .385, b); h.rotation.x = .04;
  const inn = new T.Group(); b.add(inn);
  return { g, b, inn, m, hm, k: 0 };
}
// bag colours (body, handles): every customer gets a different one from the last
const BAGS = [['#45a9f2', '#2b86d1'], ['#ff8fb1', '#e8648f'], ['#5cc97a', '#36a356'], ['#ffc93f', '#e0a01c'], ['#a98bf0', '#8466d8'], ['#ff9a4a', '#e5742a'], ['#ff6b6b', '#d94848'], ['#36c2c2', '#1f9c9c']];
function bagTint() { let k; do k = random() * BAGS.length | 0; while (k === bag.k); bag.k = k; bag.m.color.set(BAGS[k][0]); bag.hm.color.set(BAGS[k][1]); }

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
const cb = { beep() {}, pop() {}, land() {}, coin() {}, bag() {}, cat() {} };
const photos = new Map(), live = new Set(), cast = {};
function photo(u) { let t = photos.get(u); if (!t) { t = new T.TextureLoader().load(u, () => { }, undefined, () => { photos.delete(u); }); t.encoding = T.sRGBEncoding; t.anisotropy = 4; photos.set(u, t); if (photos.size > 60) { const [k, v] = photos.entries().next().value; photos.delete(k); v.dispose(); } } return t; }
const seed = s => { let h = 7; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };
const RIMS = ['#ff7d66', '#4fb8f0', '#ffc53d', '#6fcf7a', '#b08cf0'];
const proto = new Map();
// a picture of one grocery (in the colour chosen in the back office) for the flat screens; drawn once per picture and colour
let snapR = null; const snaps = new Map();
function snap(kind, colr) {
  const id = kind + '|' + (colr || ''); if (snaps.has(id)) return snaps.get(id);
  let url = '';
  try {
    if (!snapR) { snapR = makeRenderer({ alpha: true, preserveDrawingBuffer: true }); snapR.shadowMap.enabled = false; snapR.setPixelRatio(1); snapR.setSize(256, 256, false); snapR.setClearColor(0, 0); snapR.sc = new T.Scene(); snapR.sc.environment = room(snapR); lights(snapR.sc, .9); }
    const g = good(kind, { col: colr || '', seed: 3 }); g.rotation.y = kind === 'book' ? .3 : -.2; snapR.sc.add(g);
    const bb = new T.Box3().setFromObject(g), c = bb.getCenter(V()), z = bb.getSize(V()), cam = new T.PerspectiveCamera(16, 1, .3, 40), dist = Math.max(z.x, z.y, z.z) * .62 / Math.tan(8 * PI / 180);
    cam.position.copy(c).addScaledVector(V(0, .22, 1).normalize(), dist); cam.lookAt(c);
    snapR.clear(); snapR.render(snapR.sc, cam); url = snapR.domElement.toDataURL('image/png'); snapR.sc.remove(g);
  } catch (e) { url = ''; }
  snaps.set(id, url); return url;
}
function model(it) {
  if (it.img) return good('pack', { map: photo(it.img), rim: RIMS[seed(it.code) % 5] });
  const k = it.icon || it.kind || 'box', id = k === 'box' && !it.colr ? k + seed(it.code) % 12 : k + (it.colr || '');
  if (!proto.has(id)) proto.set(id, good(k, { seed: seed(it.code) % 12, col: it.colr || '' }));
  return proto.get(id).clone();
}

function build() {
  sc = new T.Scene(); sc.environment = room(R3); cam = new T.PerspectiveCamera(26, 1, 1, 60);
  const k = lights(sc); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); k.shadow.radius = 5; k.shadow.bias = -.0006; k.shadow.normalBias = .03;
  Object.assign(k.shadow.camera, { left: -5.5, right: 5.5, top: 4.5, bottom: -3.5, near: 2, far: 24 });
  const back = new T.Mesh(new T.PlaneGeometry(60, 12.5), flat({ color: '#d9e5f0' })); back.position.set(0, 3.4, -5.2); sc.add(back);
  new T.TextureLoader().load('bg.webp?v=2', t => { t.encoding = T.sRGBEncoding; t.wrapS = T.MirroredRepeatWrapping; t.repeat.x = 3; t.offset.x = -1; back.material.dispose(); back.material = flat({ map: t }); });
  // counter
  // sand top, grass-green front (the colours of the reference picture the parent chose)
  const top = M('#efd8aa', { roughness: .5, rim: .05 }), front = M('#8cc25a', { roughness: .55, rim: .05 });
  mk(rbox(40, .24, 2.3, .11), top, 0, -.12, 0, sc); mk(rbox(40, 12, 2.06, .06), front, 0, -6.2, 0, sc).receiveShadow = false;
  const st = M('#97ca66', { roughness: .55, rim: .05 }); for (let i = -22; i <= 22; i++) { const m = mk(rbox(.36, 12, .05, .02, 1), st, i * .86, -6.24, 1.03, sc); m.castShadow = m.receiveShadow = false; }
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
  add('star', puff(star(.1, .52), .02, .012), flat({ color: '#ffffff' }), 50); add('heart', puff(heart(.2), .02, .016), flat({ color: '#ffffff' }), 40);
  for (const k of ['conf', 'star', 'heart']) for (let i = 0; i < inst[k].n; i++) inst[k].m.setColorAt(i, new T.Color('#fff'));
}
const PARTY = ['#ff6a57', '#ffc93a', '#4fb8f0', '#6fcf7a', '#b08cf0', '#ff9fc0'].map(c => new T.Color(c));
function emit(k, n, x, y, z, vx, vy, life, o = {}) {
  for (let i = 0; i < n; i++) { const a = random() * PI * 2, s = .35 + random() * .65; P.push({ k, t: -(o.gap || 0) * i, life, x, y, z, vx: cos(a) * vx * s + (o.dx || 0), vy: vy * (.7 + random() * .5), vz: sin(a) * vx * s * .6 + (o.dz || 0), r: V(random() * 6, random() * 6, random() * 6), w: V(random() * 10 - 5, random() * 10 - 5, random() * 10 - 5), g: o.g ?? 9, c: o.c || PARTY[Math.floor(random() * 6)], s: (o.s || 1) * (.75 + random() * .5), drag: o.drag || 0 }); }
}
const dm = new T.Object3D();
function stepParts(dt) {
  const n = { coin: 0, conf: 0, star: 0, heart: 0 };
  P = P.filter(p => {
    p.t += dt; if (p.t < 0) return true; const s = dt / 1000;
    p.vy -= p.g * s; if (p.drag) { const d = exp(-p.drag * s); p.vx *= d; p.vz *= d; p.vy *= d; }
    p.x += p.vx * s; p.y += p.vy * s; p.z += p.vz * s; p.r.addScaledVector(p.w, s);
    if (p.k === 'coin' && p.y < .06 && p.vy < 0 && abs(p.z) < 1.15) { p.y = .06; p.vy *= -.48; p.vx *= .7; p.vz *= .7; p.w.multiplyScalar(.5); if (!p.hit) { p.hit = 1; cb.coin(); } }
    const q = inst[p.k]; if (n[p.k] < q.n) { const i = n[p.k]++, e = min(1, (p.life - p.t) / 260, p.t / 60 + .2); dm.position.set(p.x, p.y, p.z); const fl = p.k === 'star' || p.k === 'heart'; dm.rotation.set(fl ? 0 : p.r.x, fl ? 0 : p.r.y, p.k === 'heart' ? .35 * sin(p.r.z + p.t / 220) : p.r.z); dm.scale.setScalar(max(.001, p.s * e)); dm.updateMatrix(); q.m.setMatrixAt(i, dm.matrix); if (q.m.instanceColor) q.m.setColorAt(i, p.c); }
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
function actor(dt) { if (who) act(who, dt); for (const k of kits) if (k && k.root.parent) act(k, dt); }
function act(w, dt) {
  const s = dt / 1000, t = clock / 1000, d = (a, b, k) => lerp(a, b, 1 - exp(-k * s));
  w.body.scale.set(1 + .008 * sin(t * 2.4), 1 + .014 * sin(t * 2.4 + 1.5), 1 + .008 * sin(t * 2.4));
  // where to look: a moving product, a finger, or around the shop
  let lx = .12 * sin(t * .7), ly = .05 * sin(t * .9); const f = focus || (ptr && ptr.t > clock ? ptr : null);
  if (f) { lx = max(-.75, min(.75, (f.x - w.root.position.x) * .3)); ly = max(-.2, min(.42, (1.25 - f.y) * .3)); }
  w.ry = d(w.ry || 0, lx, 7); w.rx = d(w.rx || 0, ly, 7);
  const vr = (w.ry - (w.py || 0)) / max(s, .001), vy = (w.root.position.y - (w.ph || 0)) / max(s, .001); w.py = w.ry; w.ph = w.root.position.y;
  // the happy head-shake fades in and out instead of switching on, so the head never jumps
  w.hs = d(w.hs || 0, w.happy ? .09 : 0, 9); w.head.rotation.set(w.rx, w.ry, .04 * sin(t * 1.1) + w.hs * sin(t * 11));
  // floppy ears
  const K = w.w.k === 'bunny' ? 1 : .35; w.ev = (w.ev || 0) + (-(w.ea || 0) * 160 - (w.ev || 0) * 9 - vr * 9 - w.sway * 260) * s; w.ea = (w.ea || 0) + w.ev * s; w.eb = d(w.eb || 0, max(-.5, min(.5, vy * -.13)), 14);
  for (const e of w.ears) { const r = e.userData.r; e.rotation.set(r.x + w.eb * K + .03 * sin(t * 2 + e.userData.q), r.y, r.z + max(-.5, min(.5, w.ea)) * K + e.userData.q * w.eb * -.3 * K); }
  // blink, smile
  w.bl = (w.bl ?? 1500) - dt; if (w.bl < -130) w.bl = 1600 + random() * 2600; const lid = w.bl < 0 ? .08 : 1; w.eyes.forEach((e, i) => { e.visible = !w.happy; e.scale.y = lid; w.joy[i].visible = !!w.happy; });
  w.talkT = (w.talkT || 0) - dt; const mo = w.sing ?? (w.happy ? 1.15 : w.talkT > 0 ? .45 + .5 * abs(sin(t * 13)) : 0); w.mo = d(w.mo || 0, mo, 22); w.open.scale.set(max(.001, w.mo), max(.001, w.mo), max(.001, w.mo)); w.smile.visible = w.mo < .2;
  // the tail's swing keeps its own phase, so it speeds up when the cat is happy without snapping to a new place
  if (w.tail) { w.tp = (w.tp || 0) + s * (w.happy ? 7 : 2.6); w.ta = d(w.ta || .13, w.happy ? .2 : .13, 6); w.tail.forEach((q, i) => { q.rotation.set(i ? .2 : -1.15, 0, (i ? .13 : .75) + sin(w.tp - i * .55) * w.ta); }); }
  const p = w.pose || POSE.rest, W2 = p === POSE.wave ? .32 * sin(t * 14) : p === POSE.cheer ? .22 * sin(t * 16) : 0;
  [[w.aL, p[0], -1], [w.aR, p[1], 1]].forEach(([a, q, g]) => { a.rx = d(a.rx ?? REST[0], q[0], 12); a.rz = d(a.rz ?? REST[1], q[1], 12); a.rotation.set(a.rx, 0, g * (a.rz + W2 * (g > 0 || p === POSE.cheer ? 1 : 0))); });
  // a dancing cat: the party sets body, head, arms and tail
  const z = w.pz; if (z) { const q = 1 + z.sq, r = 1 / Math.sqrt(q); w.body.scale.set(r, q, r); w.head.rotation.set(z.hx, z.hy, z.hz); [[w.aL, z.aL, -1], [w.aR, z.aR, 1]].forEach(([a, v, g]) => { a.rx = v[0]; a.rz = v[1]; a.rotation.set(v[0], 0, g * v[1]); }); w.tail.forEach((e, i) => e.rotation.set(i ? .2 : -1.15, 0, (i ? .13 : .75) + sin(z.tw - i * .6) * z.ta)); }
}
function walk(to, d, grp, end) {
  const w = who, x0 = w.root.position.x, n = max(2, Math.round(abs(to - x0) / .62)), dir = Math.sign(to - x0);
  run(d, (_, k) => { const e = k < .12 ? k * k / .24 : k > .88 ? 1 - (1 - k) * (1 - k) / .24 : (k - .06) / .88, p = e * n * PI; w.root.position.set(lerp(x0, to, e), abs(sin(p)) * .17, CZ); w.sway = .07 * cos(p) * (1 - k * k * k); w.root.rotation.set(0, dir * .3 * sin(k * PI), w.sway); }, { grp, end: () => { w.root.rotation.set(0, 0, 0); w.sway = 0; w.root.position.y = 0; squash(w.body, .07, 400, grp); end && end(); } });
}
function jump(n = 2, h = .28) { const w = who; if (!w) return; stop('jump'); run(n * 330, (_, k) => { w.root.position.y = abs(sin(k * n * PI)) * h * (1 - k * .35); }, { grp: 'jump', end: () => { w.root.position.y = 0; } }); }
function enter(i) {
  clear(); const pick = i => i % 3 ? LINE[(i - Math.ceil(i / 3)) % LINE.length] : CATS[i / 3 % 3], get = w => cast[w.id || w.k] || (cast[w.id || w.k] = animal(w)); if (who) sc.remove(who.root);
  who = get(pick(i)); bagTint(); stop('next'); wait(3000, () => get(pick(i + 1)), 'next'); wait(4200, () => kitty(i % 3), 'next'); who.sway = 0; who.happy = false; who.pose = POSE.rest; who.root.position.set(-halfW - 1.6, 0, CZ); who.root.rotation.set(0, 0, 0); sc.add(who.root);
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
  if (pet && pet.kind === 'ride') catOff();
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
  if (C) cardClose(); catOff();
  for (const g of ['item', 'show', 'arm', 'tag', 'jump', 'beam', 'drawer']) stop(g); for (const g of [...live]) { sc.remove(g); } live.clear(); nextAt = 0; focus = null; sack = []; bag.inn.clear();
  tag.m.visible = slip.visible = false; beam.material.opacity = line.material.opacity = 0; reg.g.scale.setScalar(1);
  if (reg.open) drawer(false); else reg.drawer.position.z = 0;
  const far = bag.g.position.distanceTo(V(BX, 0, BZ)) > .05; bag.g.position.set(BX, 0, BZ); bag.g.rotation.set(0, 0, 0); bag.b.scale.setScalar(1); bag.sh.visible = true;
  if (far) run(420, k => bag.b.scale.setScalar(max(.01, k)), { ease: E.back });
}
// where on the page a tapped product should land: in front of the customer
function spot() { const r = el.getBoundingClientRect(), p = V(CX - .05, 1.05, IZ).project(cam), s = r.height / (2 * Math.tan(cam.fov * PI / 360) * cam.position.length()) * .62; return { left: r.left + (p.x + 1) / 2 * r.width - s / 2, top: r.top + (1 - p.y) / 2 * r.height - s / 2, width: s, height: s }; }
function setBag(list) { sack = list.slice(-3); refill(); }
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
  // the hand from the picture sheet (cell 15: column 0, row 3). The sheet grows as products are added, so the row size comes from the picture itself
  const hm = new T.TextureLoader().load('art.webp?v=10', t => { const rows = Math.round(t.image.height / (t.image.width / 5)); t.repeat.set(1 / 5, 1 / rows); t.offset.set(0, 1 - 4 / rows); }); /* same ?v= as in index.html */ hm.encoding = T.sRGBEncoding; const hg = new T.PlaneGeometry(1, 1);
  hero.point = new T.Mesh(hg, flat({ map: hm, transparent: true, depthTest: false, depthWrite: false, opacity: 0 })); hero.point.renderOrder = 8;
  hero.rd.g.traverse(m => { m.castShadow = false; }); hero.g.add(hero.rd.g, hero.card, hero.point); sc.add(hero.g);
}
function feed(k) { const P = hero.sheet.geometry.attributes.position, out = k * PL; for (let i = 0; i < P.count; i++) { const u = max(0, out - Math.floor(i / 2) / 26 * PL), a = u * .7; P.setXYZ(i, (i % 2 - .5) * PW, sin(a) / .7, (1 - cos(a)) / .7); } P.needsUpdate = true; hero.sheet.geometry.computeVertexNormals(); }
// the close-up: where the camera ends, and where reader and card sit on the screen
function closeUp(w, h) {
  const a = w / h, up = a < 1, t = Math.tan(cam.fov * PI / 360), vh = up ? max(6.4, 2.7 / a) : 4.5, d = vh / 2 / t, cx = up ? CX : CX + (.5 - .24) * vh * a, cy = up ? 1.5 - .22 * vh : .95;
  const e = .24, dir = V(0, sin(e), cos(e)), D = d - 3.6; return { a, up, d, cx, cy, e, pos: V(cx, cy, 0).addScaledVector(dir, d), D, s: 2 * D * t, rk: (up ? min(.385, a * .9) : .53) / 1.72, rx: up ? 0 : .2 * a, ry: up ? -.055 : -.19, hx: up ? -.02 : -.2 * a, hy: up ? -.325 : -.2, kw: up ? min(.93 * a, .46) : min(.5 * a, .6), kx: up ? 0 : .22 * a };
}
function placeHero() {
  const w = el.clientWidth, h = el.clientHeight, f = C.f = closeUp(w, h), m = new T.Matrix4().lookAt(f.pos, V(f.cx, f.cy, 0), V(0, 1, 0)), g = hero.g;
  g.quaternion.setFromRotationMatrix(m); g.position.copy(f.pos).add(V(0, 0, -f.D).applyQuaternion(g.quaternion)); g.scale.setScalar(f.s);
  if (C.kind === 'cash') { hero.cg.scale.setScalar(f.kw); hero.cg.position.set(f.kx, f.up ? .13 - .6 * f.kw : -.09 * f.kw, 0); } if (C.kind === 'party') layParty();
  g.updateMatrixWorld(true);
}
const heroAt = (x, y, z) => hero.g.worldToLocal(V(x, y, z));
const home = () => V(C.f.hx, C.f.hy, .05), spotR = () => V(C.f.rx, C.f.ry + .22 * C.f.rk, .5 * C.f.rk);
// slide the camera between the shop and the close-up without a cut
function aim() {
  const w = el.clientWidth, h = el.clientHeight, f = C.f, b = C.base, z = C.z, p = b.pos.clone().lerp(f.pos, z), q = b.q.clone().slerp(hero.g.quaternion, z), fw = lerp(b.w, w, z), fh = lerp(b.h, h, z);
  cam.position.copy(p); cam.quaternion.copy(q); cam.aspect = fw / fh; cam.setViewOffset(fw, fh, 0, 0, w, h);
}
function openHero(kind, o) {
  if (!hero) makeHero(); catOff(); if (C) cardClose();
  // the page has just made the canvas fill the screen; W and HH still hold the size of the stage
  C = { ...o, kind, st: 'in', t: 0, z: 0, base: { pos: cam.position.clone(), q: cam.quaternion.clone(), w: W, h: HH }, p: V(), v: V(), pull: 0, says: 0 };
  hero.g.visible = true; hero.rd.g.visible = hero.card.visible = kind === 'card'; hero.pap.visible = false; hero.point.material.opacity = 0; if (hero.cg) hero.cg.visible = false; if (hero.pg) hero.pg.visible = hero.ps.sun.visible = false;
}
function cardOpen(o) {
  openHero('card', o); hero.pap.removeFromParent(); hero.rd.g.add(hero.pap); hero.pap.position.set(0, .885, .085); hero.pap.rotation.set(0, 0, 0); hero.pap.scale.setScalar(1); hero.pap.visible = hero.stub.visible = false; hero.point.material.opacity = 0; hero.hand.visible = true;
  hero.map.dispose(); hero.map.image = o.slip; hero.map.needsUpdate = true; placeHero(); fit(); readerScreen('wait', o.total); term.g.visible = false;
  const f = C.f, a = heroAt(0, .4, -.5), c = heroAt(CX + .5, .9, -.6), R = hero.rd.g, K = hero.card; pose('hold'); wait(500, () => pose('rest'), 'card');
  run(700, e => { if (C) { C.z = e; aim(); } }, { ease: E.io, grp: 'card' });
  run(720, (e, k) => { R.position.lerpVectors(a, V(f.rx, f.ry, 0), e); R.scale.setScalar(lerp(.07, f.rk, e)); R.rotation.set(-.5 * (1 - k), .5 * (1 - k), 0); }, { ease: E.back, grp: 'card' });
  K.position.copy(c); K.scale.setScalar(.001); run(620, (e, k) => { C.p.lerpVectors(c, home(), e); K.position.copy(C.p); K.scale.setScalar(max(.001, lerp(.1, f.rk * CARD, e))); K.rotation.z = .5 * (1 - k); }, { delay: 260, ease: E.out, grp: 'card', end: () => { C.st = 'wait'; C.t = 0; } });
  hero.hand.visible = false; run(340, e => { hero.hand.visible = true; hero.hand.position.y = -1.3 * (1 - e); }, { delay: 640, ease: E.out, grp: 'card' });
}
function cardClose() {
  stop('card'); if (C && C.kind === 'party') { shopShow(true); for (const k of C.cats) { k.pz = k.sing = null; k.sway = 0; k.legs.forEach(l => l.rotation.set(0, 0, 0)); } } for (const k of kits) if (k && !(pet && pet.k === k)) k.root.removeFromParent(); C = null; if (hero) { hero.g.visible = false; hero.hand.visible = true; } term.g.visible = true; focus = null; cam.clearViewOffset(); W = 0;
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
  if (!C) return; if (C.kind === 'cash') { cashTouch(type, x, y); return; } if (C.kind === 'party') { partyTouch(type, x); return; } const w = el.clientWidth, h = el.clientHeight;
  if (type === 'down') { C.from = [x, y]; C.far = 0; C.auto = false; } else if (C.from) C.far = max(C.far, Math.hypot(x - C.from[0], y - C.from[1]));
  if (type === 'up') { const tap = C.from && C.far < 16; C.fin = C.from = null; if (C.st === 'wait' && tap) C.auto = true; else if (C.st === 'tear') { if (tap) rip(); } else if (C.st === 'held') give(); C.t = 0; return; }
  if (!C.from) return; C.fin = V((x / w - .5) * w / h, .5 - y / h, 0); C.t = 0;
  if (C.st === 'tear') { C.side = x < C.from[0] ? 1 : -1; C.pull = min(1, C.far / 80); if (C.pull >= 1) rip(); }
}
function cardTick(dt) {
  if (!C) return; if (C.kind === 'cash') { C.t += dt; cashTick(dt); return; } if (C.kind === 'party') { partyTick(dt); return; } const s = dt / 1000, k = C.f.rk, K = hero.card, d = (a, b, q) => lerp(a, b, 1 - exp(-q * s)); C.t += dt;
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

/* ---------- paying cash: the child takes notes and coins out of the wallet and puts them on the tray ----------
   Lives in hero.cg, measured in tray widths. The tray shows a pale picture of every note and coin that is needed. */
const HEARTS = ['#ff5f7a', '#ff8fa8', '#ff3f62'].map(c => new T.Color(c));
const hearts = (n, x, y, z, s = 1) => { for (let i = 0; i < n; i++) emit('heart', 1, x, y, z, 1.3, 2.7, 1100, { g: 2.6, s, drag: 1, c: HEARTS[i % 3] }); };
function makeCash() {
  const g = hero.cg = new T.Group(), o = hero.cs = { gh: new T.Group() }; hero.g.add(g);
  const t = o.tray = new T.Group(); g.add(t);
  const rim = rrect(1, .54, .09); rim.holes.push(rrect(.93, .47, .06)); mk(puff(rim, .06, .012), M('#2f9fd8', { roughness: .45 }), 0, 0, .03, t); mk(puff(rrect(.97, .51, .08), .01, .004), M('#2f9fd8', { roughness: .45 }), 0, 0, -.004, t);
  const nub = tex(512, 260, (c, w, h) => { c.fillStyle = '#7cc9f2'; c.fillRect(0, 0, w, h); for (let y = 0; y < 9; y++) for (let x = 0; x < 17; x++) { const a = 16 + x * 30, b = 14 + y * 29; c.fillStyle = '#62b6e4'; c.beginPath(); c.arc(a + 1.5, b + 2, 6.5, 0, 7); c.fill(); c.fillStyle = '#98d9fa'; c.beginPath(); c.arc(a, b, 6, 0, 7); c.fill(); } });
  mk(fitUV(new T.ShapeGeometry(rrect(.95, .49, .07), 6), .95, .49), tint(nub, { roughness: .8, rim: 0 }), 0, 0, .006, t).castShadow = false; t.add(o.gh);
  // price sign
  const l = new T.Group(); l.position.set(-.26, .34, .06); t.add(l); mk(rbox(.44, .18, .07, .05), M(RED, { roughness: .42 }), 0, 0, 0, l); o.cv = cnv(384, 144, () => { }); o.map = new T.CanvasTexture(o.cv); o.map.encoding = T.sRGBEncoding; const p = new T.Mesh(new T.PlaneGeometry(.38, .1425), flat({ map: o.map })); p.position.z = .037; l.add(p); o.sign = l;
  // wallet
  const w = o.wal = new T.Group(), lea = M('#c4713d', { roughness: .62 }), dk = M('#8a4724', { roughness: .8 }), gold = M('#ffc93a', { metalness: .35, roughness: .28 }); g.add(w);
  mk(puff(rrect(.94, .42, .09), .015, .015), dk, 0, -.01, -.05, w);
  const f = o.flap = new T.Group(); w.add(f); mk(puff(rrect(.92, .33, .09), .015, .014), lea, 0, .14, 0, f); mk(new T.ShapeGeometry(rrect(.86, .27, .07), 6), M('#f6ddb4', { roughness: .9, rim: 0 }), 0, .14, .0225, f).castShadow = false;
  const pw = new T.Group(); pw.position.set(0, .15, -.024); f.add(pw); egg(pw, gold, 0, .022, 0, .062, .052, .016); for (const [x, y, r] of [[-.075, -.02, .026], [-.028, -.058, .028], [.028, -.058, .028], [.075, -.02, .026]]) egg(pw, gold, x, y, 0, r, r * 1.15, .013, true);
  const st = tex(752, 288, (c, W, H) => { c.fillStyle = '#c4713d'; c.fillRect(0, 0, W, H); c.strokeStyle = '#f3c08a'; c.lineWidth = 7; c.setLineDash([20, 13]); c.beginPath(); c.roundRect ? c.roundRect(22, 22, W - 44, H - 44, 54) : c.rect(22, 22, W - 44, H - 44); c.stroke(); });
  mk(puff(rrect(.94, .36, .09), .03, .018), lea, 0, -.06, .07, w); mk(fitUV(new T.ShapeGeometry(rrect(.94, .36, .09), 8), .94, .36), tint(st, { roughness: .62, rim: .1 }), 0, -.06, .1035, w).castShadow = false;
  const ring = rrect(.84, .25, .11); ring.holes.push(rrect(.81, .22, .1)); mk(puff(ring, .012, .006), gold, 0, -.06, .112, w); mk(new T.ShapeGeometry(rrect(.82, .23, .1), 8), M('#6b3419', { roughness: .95, rim: 0 }), 0, -.06, .106, w).castShadow = false;
  // the shop cat's paw that comes for the money
  const q = o.paw = new T.Group(); g.add(q); q.visible = false; g.traverse(m => { m.castShadow = false; });
}
function catPaw(i) { const q = hero.cs.paw, w = CATS[i]; q.clear(); q.arm = mk(lathe([[0, 1], [.04, .97], [.052, .85], [.054, .2], [.06, .02], [0, 0]], 24, 24), M(w.c, { roughness: .78, rim: .42 }), 0, 0, 0, q); egg(q, M(w.m, { roughness: .8, rim: .3 }), 0, .02, .012, .082, .07, .06); for (const x of [-.045, 0, .045]) egg(q, M(w.m, { roughness: .8, rim: .3 }), x, -.034 - (x ? 0 : .01), .028, .03, .032, .03, true); return q; }
function sign(v, ok) {
  const c = hero.cs.cv.getContext('2d'), s = '$' + v; c.fillStyle = ok ? '#27c36a' : '#16263a'; c.fillRect(0, 0, 384, 144); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ok ? '#fff' : '#8dffb0'; c.font = `800 ${s.length > 5 ? 84 : 112}px ` + FONT; c.fillText(s, 192, 77); hero.cs.map.needsUpdate = true;
}
// one row of notes above one row of coins; every place is {x, y, s, d, n}
function rows(list, w, one) {
  const B = list.filter(p => isBill(p.d)), K = list.filter(p => !isBill(p.d)), out = [], bw = B.length ? min(one && !K.length ? .62 : .48, (w - .02 * (B.length - 1)) / B.length) : 0;
  B.forEach((p, i) => out.push({ ...p, x: (i - (B.length - 1) / 2) * (bw + .02), y: K.length ? .1 : 0, s: bw }));
  const z = K.map(p => TWD[p.d].mm / 28 * .2), f = min(one && !B.length ? 1.3 : 1, (w - .02 * (K.length - 1)) / z.reduce((a, b) => a + b, 1e-6)); let x = -(z.reduce((a, b) => a + b * f + .02, -.02)) / 2;
  K.forEach((p, i) => { out.push({ ...p, x: x + z[i] * f / 2, y: B.length ? -.125 : 0, s: .2 * f }); x += z[i] * f + .02; }); return out;
}
// TZ: money put on the tray lies above its blue rim (which reaches z .072), so the rim never hides it.
// WB: notes in the wallet lie above the wallet's front (z .12); coins (z .21) on top of them
const TY = .33, WY = -.33, TZ = .1, WB = .131, cgAt = (x, y, z) => hero.cg.worldToLocal(V(x, y, z));
// money flying to or from the drawer stays in front of the tray's rim while any of it is over the tray;
// only once it is off the tray may it sink back (into the drawer). Before, a note going to the drawer slid under the rim.
// a note tipping back (rotation.x) dips its top edge by sin(tilt) of its half height, so that is added on top.
const overTray = (m, b) => { const p = m.position, s = m.scale.x, hw = .5 * s, hh = (b ? .22 : .5) * s, o = Math.hypot(max(0, abs(p.x) - .52 - hw), max(0, abs(p.y - TY) - .29 - hh)); p.z = max(p.z, TZ + abs(sin(m.rotation.x)) * hh - o * 3); };
function ghost(p) {
  const g = new T.Group(), b = isBill(p.d), w = TWD[p.d].w / 160, geo = b ? new T.PlaneGeometry(w, .4375) : new T.CircleGeometry(TWD[p.d].mm / 56, 40);
  const a = new T.Mesh(geo, flat({ color: '#ffffff', transparent: true, opacity: .75, depthWrite: false })), c = new T.Mesh(geo, flat({ map: b ? billMap(p.d) : coinMap(p.d), transparent: true, opacity: .4, depthWrite: false })); a.scale.setScalar(b ? 1.05 : 1.1); c.position.z = .001; a.renderOrder = 1; c.renderOrder = 2;
  g.add(a, c); g.a = a; g.c = c; g.position.set(p.x, p.y, .012); g.scale.setScalar(p.s); return g;
}
function cashOpen(o) {
  openHero('cash', o); if (!hero.cg) makeCash(); const cs = hero.cs, g = hero.cg; g.visible = true;
  for (const p of cs.all || []) g.remove(p.m); cs.gh.clear(); cs.paw.visible = false; cs.sign.scale.setScalar(1); placeHero(); fit(); sign(o.total);
  C.slots = rows(o.pay, .88, true).map(p => { const m = ghost(p); cs.gh.add(m); return { ...p, m, y: p.y + TY }; });
  const B = rows(o.pay, .76).filter(p => isBill(p.d)), K = rows(o.pay.filter(p => !isBill(p.d)), .74); B.forEach((p, i) => { const q = i - (B.length - 1) / 2; p.s = .56; p.x = q * min(.2, .5 / B.length); p.y = WY + .215 - abs(q) * .012; p.z = WB + i * .01; p.r = -q * .06; });
  K.forEach((p, i) => { p.y = WY - .06 + (i % 2 ? .012 : -.008); p.z = .21; p.r = (i % 3 - 1) * .3; });
  C.ps = [...B, ...K].map(h => { const m = money(h.d, h.n); m.traverse(q => { if (q.isMesh) q.castShadow = true; }); m.visible = false; g.add(m); return { d: h.d, n: h.n, h, m, st: 'in', p: V(h.x, h.y, h.z) }; }); cs.all = [...C.ps];
  const a = cgAt(CX + .5, .9, -.6), w = cs.wal, t = cs.tray; pose('hold'); wait(500, () => pose('rest'), 'card');
  run(700, e => { if (C) { C.z = e; aim(); } }, { ease: E.io, grp: 'card' });
  run(560, e => { t.position.set(0, lerp(-1.2, TY, e), 0); t.rotation.x = -.6 * (1 - e); }, { delay: 120, ease: E.back, grp: 'card' }); t.position.y = -2;
  flap(0); w.scale.setScalar(.001); run(640, (e, k) => { w.position.lerpVectors(a, V(0, WY, 0), e); w.scale.setScalar(lerp(.1, 1, e)); w.rotation.z = .6 * (1 - k); }, { delay: 260, ease: E.out, grp: 'card', end: () => C.on('open') });
  run(380, flap, { delay: 960, ease: E.io, grp: 'card' });
  C.ps.forEach((p, i) => { const b = isBill(p.d), h = p.h; run(b ? 340 : 260, e => { p.m.visible = true; p.m.position.set(h.x, b ? lerp(h.y - .24, h.y, e) : h.y + .12 * (1 - e), h.z); p.m.rotation.z = h.r; p.m.scale.setScalar(b ? h.s : max(.001, h.s * e)); }, { delay: 1260 + i * 90, ease: b ? E.out : E.back, grp: 'card', end: () => { C.on(b ? 'paper' : 'tink'); } }); });
  wait(1640 + C.ps.length * 90, () => { C.st = 'wait'; C.t = 0; }, 'card');
}
function flap(k) { const f = hero.cs.flap; f.rotation.x = PI * (1 - k) * .985; f.position.set(0, .175, lerp(.135, -.06, k)); }
const slotFor = p => C.slots.filter(s => !s.by && s.d === p.d && s.n === p.n).sort((a, b) => Math.hypot(a.x - p.p.x, a.y - p.p.y) - Math.hypot(b.x - p.p.x, b.y - p.p.y))[0];
function put(p) {
  const s = slotFor(p), a = p.m.position.clone(), s0 = p.m.scale.x, r0 = p.m.rotation.z, b = V(s.x, s.y, TZ); s.by = p; p.st = 'fly'; C.hold = null; const far = min(1, a.distanceTo(b) / .5);
  run(130 + 240 * far, (e, k) => { p.m.position.lerpVectors(a, b, e); p.m.position.z += .16 * far * sin(k * PI); p.m.scale.setScalar(lerp(s0, s.s, e)); p.m.rotation.z = r0 * (1 - e); }, { ease: E.io, grp: 'card', end: () => {
    p.st = 'on'; p.slot = s; s.m.visible = false; C.t = 0; C.on('drop', p.d * p.n, isBill(p.d)); const w = hero.cg.localToWorld(b.clone()); emit('star', 9, w.x, w.y, w.z + .2, 1.5, 1.9, 600, { g: 5, s: .8 });
    run(260, (_, k) => { p.m.scale.setScalar(s.s * (1 + .12 * sin(k * PI))); }, { grp: 'card' }); happy(true, 600);   // the tray itself stays still
    if (C.slots.every(q => q.by && q.by.st === 'on')) { C.st = 'full'; hero.point.material.opacity = 0; C.on('full'); wait(1050, () => C.egg == null ? sum() : steal(sum), 'card'); }
  } });
}
// surprise: the cat looks over the tray, pulls the money away, and gives it back
function steal(then) {
  const k = kitty(C.egg), R = k.root, p = [...C.ps].reverse()[0], q = catPaw(C.egg), at = p.m.position.clone(), X = at.x > 0 ? -.24 : .26, yUp = TY + .135, top = V(X * .55 + at.x * .45, TY + .16, .2); C.pet = k; hero.cs.sign.scale.setScalar(X < 0 ? .001 : 1);
  R.removeFromParent(); hero.cg.add(R); R.scale.setScalar(.15); R.rotation.set(0, 0, 0); k.pose = POSE.rest; k.happy = false; const dy = e => { R.position.set(X, lerp(TY - .25, yUp, e), -.16); }; dy(0);
  const paw = (x, y) => { const dx = X * .72 - x, dy = TY + .285 - y; q.position.set(x, y + .02, .16); q.rotation.z = Math.atan2(-dx, dy); q.arm.scale.y = max(.08, Math.hypot(dx, dy)); };
  run(420, dy, { ease: E.back, grp: 'card', end: () => { C.on('cat', C.egg); k.talkT = 500; } });
  run(360, e => { q.visible = true; paw(lerp(X * .72, at.x, e), lerp(TY + .22, at.y, e)); }, { delay: 820, ease: E.io, grp: 'card' });
  run(480, e => { p.m.position.lerpVectors(at, top, e); p.m.rotation.z = .25 * e; paw(p.m.position.x, p.m.position.y); }, { delay: 1300, ease: E.io, grp: 'card', end: () => { k.happy = true; C.on('cat', C.egg); const w = hero.cg.localToWorld(V(X, TY + .45, 0)); hearts(6, w.x, w.y, w.z, 1.1); } });
  run(800, (_, t) => { p.m.rotation.z = .25 + .12 * sin(t * 22); }, { delay: 1800, grp: 'card' });
  run(420, e => { p.m.position.lerpVectors(top, at, e); p.m.rotation.z = .25 * (1 - e); paw(p.m.position.x, p.m.position.y); }, { delay: 2650, ease: E.io, grp: 'card', end: () => C.on('tink') });
  run(300, e => { paw(lerp(at.x, X * .72, e), lerp(at.y, TY + .22, e)); }, { delay: 3150, ease: E.in, grp: 'card', end: () => { q.visible = false; } });
  run(320, e => dy(1 - e), { delay: 3300, ease: E.in, grp: 'card', end: () => { k.happy = false; R.removeFromParent(); C.pet = null; hero.cs.sign.scale.setScalar(1); then(); } });
}
// all there: the money goes into the drawer, change comes back, the wallet closes
function sum() {
  C.st = 'sum'; sign(C.pays, true); C.on('sum'); happy(true, 1600);
  wait(C.change.length ? 1900 : 1700, () => { drawer(true); C.on('drawer'); const L = C.ps; L.forEach((p, i) => bank(p, i * 110)); if (!C.change.length) { out(); return; } wait(700 + L.length * 110, back, 'card'); }, 'card');
}
function bank(p, delay) {
  const a = p.m.position.clone(), b = cgAt(1.16, .42, .42), s = p.m.scale.x;
  run(520, (e, k) => { p.m.position.lerpVectors(a, b, e); p.m.position.y += .16 * sin(k * PI); p.m.position.z += .2 * sin(k * PI); p.m.rotation.x = -1.1 * e; p.m.scale.setScalar(s * lerp(1, isBill(p.d) ? .55 : .6, e)); overTray(p.m, isBill(p.d)); }, { delay, ease: E.io, grp: 'card', end: () => { p.m.visible = false; C.on('tink'); } });
}
function back() {
  const L = rows(C.change, .88, true), a = cgAt(1.16, .42, .42); C.on('change', C.pays - C.total); sign(C.pays - C.total);
  L.forEach((h, i) => {
    const m = money(h.d, h.n), b = V(h.x, h.y + TY, TZ), w = isBill(h.d) ? V(0, WY - .05, .01) : V(h.x * .8, WY - .06, .15); m.visible = false; hero.cg.add(m); hero.cs.all.push({ m }); m.traverse(q => { if (q.isMesh) q.castShadow = true; });
    run(460, (e, k) => { m.visible = true; m.position.lerpVectors(a, b, e); m.position.y += .14 * sin(k * PI); m.position.z += .12 * sin(k * PI); m.scale.setScalar(lerp(h.s * .5, h.s, e)); overTray(m, isBill(h.d)); }, { delay: 300 + i * 260, ease: E.io, grp: 'card', end: () => C.on(isBill(h.d) ? 'paper' : 'tink') });
    run(420, (e, k) => { m.position.lerpVectors(b, w, e); m.position.z += .16 * sin(k * PI); m.scale.setScalar(lerp(h.s, min(h.s, isBill(h.d) ? .5 : .16), e)); overTray(m, isBill(h.d)); }, { delay: 2300 + L.length * 260 + i * 160, ease: E.io, grp: 'card', end: () => C.on(isBill(h.d) ? 'paper' : 'tink') });
  });
  wait(2800 + L.length * 420, out, 'card');
}
function out() {
  C.st = 'out'; const cs = hero.cs, w = cs.wal, t = cs.tray, a = V(0, WY, 0), b = cgAt(CX + .35, .85, -.55), L = cs.all.slice(C.ps.length);
  run(320, e => flap(1 - e), { ease: E.io, grp: 'card', end: () => { L.forEach(p => { p.m.visible = false; }); C.on('shut'); } }); pose('hug');
  run(560, (e, k) => { w.position.lerpVectors(a, b, e); w.position.y += .12 * sin(k * PI); w.scale.setScalar(max(.001, lerp(1, .12, e))); }, { delay: 380, ease: E.io, grp: 'card', end: () => { w.scale.setScalar(.001); happy(true, 1500); } });
  run(460, e => { t.position.y = lerp(TY, -1.5, e); }, { delay: 320, ease: E.in, grp: 'card' });
  run(760, e => { C.z = 1 - e; aim(); }, { delay: 520, ease: E.io, grp: 'card', end: () => { const on = C.on; cardClose(); coins(14); lamp(); on('back'); } });
}
// which piece is under the finger: forgiving, because small fingers are not exact
function pickCash(x, y) {
  const L = C.ps.filter(p => p.st === 'in'); if (!L.length) return null;
  if (y > .08) { const s = C.slots.filter(q => !q.by).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]; return s && L.find(p => p.d === s.d && p.n === s.n); }
  const far = p => { const b = isBill(p.d), m = p.m.position; return b ? Math.hypot(max(0, abs(x - m.x) - p.h.s * .16), max(0, m.y - .06 - y, y - m.y - .14)) - (p.h.z - WB) * .5 : Math.hypot(x - m.x, y - m.y) - .05; };
  return L.sort((a, b) => far(a) - far(b))[0];
}
function cashTouch(type, x, y) {
  const g = hero.cg, w = el.clientWidth, h = el.clientHeight, X = ((x / w - .5) * w / h - g.position.x) / g.scale.x, Y = (.5 - y / h - g.position.y) / g.scale.x, p = C.hold;
  if (type === 'down') {
    if (C.pet && abs(X - C.pet.root.position.x) < .2 && Y > TY + .1) { C.on('cat', C.egg); C.pet.happy = true; return; }
    if (C.st !== 'wait') return; if (p) { p.st = 'in'; C.hold = null; } C.far = 0; C.from = [x, y]; C.fin = V(X, Y); C.t = 0; const q = pickCash(X, Y); if (q) { q.st = 'drag'; C.hold = q; C.on('grab'); q.tap = Y > .08; } return;
  }
  if (!p || !C.from) { C.from = C.fin = null; return; } C.far = max(C.far, Math.hypot(x - C.from[0], y - C.from[1])); C.t = 0;
  if (type === 'move') { C.fin = V(X, Y); return; }
  C.from = C.fin = null; if (C.far < 16 || p.tap || Y > -.06 || p.m.position.y > p.h.y + .14) put(p); else { p.st = 'in'; C.hold = null; }
}
function cashTick(dt) {
  const s = dt / 1000, d = (a, b, q) => lerp(a, b, 1 - exp(-q * s)), H = hero.point, p = C.hold; if (C.st !== 'wait') { H.material.opacity = 0; return; }
  let show = null;
  for (const q of C.ps) if (q.st === 'in' || q.st === 'drag') {
    const h = q.h, m = q.m, up = q.st === 'drag' && C.fin && !q.tap, idle = q.st === 'in' && C.t > 1600, gx = up ? C.fin.x : h.x, gy = up ? C.fin.y + .07 : h.y, ox = m.position.x; if (idle && !show) show = q;
    m.position.set(d(ox, gx, up ? 22 : 10), d(m.position.y, gy + (q === show ? .03 * max(0, sin(C.t / 180)) : 0), up ? 22 : 10), d(m.position.z, up ? .3 : h.z, up ? 26 : 9)); q.p.copy(m.position);
    m.rotation.z = d(m.rotation.z, up ? max(-.4, min(.4, (ox - m.position.x) / max(s, .004) * .3)) : h.r, 10); m.scale.setScalar(d(m.scale.x, h.s * (up ? 1.12 : 1), 12));
    if (up) { const z = slotFor(q); if (z && C.far > 16 && Math.hypot(m.position.x - z.x, m.position.y - z.y) < .17) put(q); }
  }
  for (const z of C.slots) { const on = p && !z.by && z.d === p.d && z.n === p.n; z.m.a.material.opacity = z.by ? .3 : on ? .92 : .66; z.m.c.material.opacity = on ? .55 : .4; z.m.scale.setScalar(z.s); }   // the places on the tray stay still
  if (show && !p) {
    const z = slotFor(show), q = ((C.t - 1600) % 2400) / 2400, e = E.io(min(1, q * 1.5)), y0 = isBill(show.d) ? show.h.y + .06 : show.h.y, b = hero.cg; H.material.opacity = sin(min(1, q * 1.08) * PI) ** .6; H.scale.setScalar(.24 * b.scale.x); H.position.set(b.position.x + lerp(show.h.x, z.x, e) * b.scale.x + .03 * b.scale.x, b.position.y + (lerp(y0, z.y, e) - .1) * b.scale.x, .25);
    if (C.t > 8000 * (C.says + 1) && C.says < 3) { C.says++; C.on('hint'); }
  } else H.material.opacity = 0;
  const w = hero.cg.localToWorld((p ? p.m.position : V(0, TY, 0)).clone()); focus = { x: w.x, y: w.y };
}

/* ---------- cats: three that dance, and one that turns up in the shop ---------- */
let pet = null;
function catOff() { stop('pet'); if (pet) { pet.k.root.removeFromParent(); pet = null; focus = null; } }
function catIn(kind, i, s) { const k = kitty(i), R = k.root; R.removeFromParent(); R.scale.setScalar(s); R.rotation.set(0, 0, 0); k.pose = POSE.rest; k.happy = false; k.sway = 0; k.talkT = 0; k.legs.forEach(l => l.rotation.set(0, 0, 0)); sc.add(R); pet = { k, kind, i }; return k; }
function catJoy(k, ms = 1200) { k.happy = true; const id = k.hid = (k.hid || 0) + 1; wait(ms, () => { if (k.hid === id) k.happy = false; }); }
// 'peek': looks out from behind the register. 'ride': hops along the belt and gets scanned
function cat(kind, i = 0) {
  if (C || pet || !who) return false; i = ((i % 3) + 3) % 3;
  if (kind === 'peek') {
    const k = catIn(kind, i, .56), R = k.root, at = e => R.position.set(1.16, lerp(.15, 1.4, e), -1.16); at(0);
    run(520, at, { ease: E.back, grp: 'pet', end: () => { cb.cat('peek', i); k.talkT = 600; focus = { x: 1.16, y: 2 }; } });
    run(3600, (_, t) => { R.rotation.z = .1 * sin(t * 18); }, { delay: 1100, grp: 'pet' }); run(380, e => at(1 - e), { delay: 5200, ease: E.in, grp: 'pet', end: catOff }); return true;
  }
  const k = catIn(kind, i, .5), R = k.root, f = focus = { x: -3, y: .6 }, hop = (a, b, z0, z1, n, d, delay, end) => run(d, (_, t) => { const p = abs(sin(t * n * PI)); R.position.set(lerp(a, b, t), .08 + p * .3, lerp(z0, z1, t)); R.rotation.set(0, .9 * (t < .9 ? 1 : (1 - t) * 10), .08 * cos(t * n * PI)); k.legs.forEach((l, q) => { l.rotation.x = (q ? 1 : -1) * p * .7; }); f.x = R.position.x; }, { delay, grp: 'pet', end });
  const x0 = -halfW - .7; R.position.set(x0, 0, IZ);
  hop(x0, SX, IZ, IZ, 6, 1500, 0, () => {
    cb.cat('ride', i); burst('♥', SX - .05, 2.35, IZ + .3); hearts(7, SX, 1, IZ + .4); k.pose = POSE.cheer; catJoy(k, 2300); happy(true, 2000);
    run(420, (_, t) => { beam.material.opacity = sin(t * PI) * .9; line.material.opacity = min(1, sin(t * PI) * 2); line.position.y = 1.05 - abs(t * 2 - 1) * .9 + .05; glow.emissiveIntensity = .55 + sin(t * PI) * 1.4; }, { grp: 'beam', end: () => { beam.material.opacity = line.material.opacity = 0; glow.emissiveIntensity = .55; } });
    run(1500, (_, t) => { R.position.y = .08 + abs(sin(t * 3 * PI)) * .34 * (1 - t * .3); R.rotation.y = t > .34 && t < .67 ? (t - .34) / .33 * PI * 2 : 0; }, { delay: 250, grp: 'pet' });
  });
  wait(3700, () => { k.pose = POSE.rest; hop(SX, halfW + .9, IZ, 1.0, 5, 1300, 0, catOff); }, 'pet'); return true;
}
function petHit() { const { k } = pet, R = k.root, y = R.position.y; catJoy(k); hearts(8, R.position.x, y + 1.2, R.position.z + .5); k.body.position.y = 0; run(520, (_, t) => { k.body.position.y = abs(sin(t * 2 * PI)) * .5 * (1 - t * .4); }, { end: () => { k.body.position.y = 0; } }); return pet.i; }

function makeParty() {
  const g = hero.pg = new T.Group(), o = hero.ps = { lamps: [] }; hero.g.add(g);
  const sun = tex(1024, 1024, (c) => { c.translate(512, 512); for (let i = 0; i < 24; i++) { c.fillStyle = i % 2 ? '#c4dbf2' : '#d9e7f6'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 760, i * PI / 12, (i + 1.02) * PI / 12); c.fill(); } const r = c.createRadialGradient(0, 0, 0, 0, 0, 330); r.addColorStop(0, 'rgba(246,250,253,1)'); r.addColorStop(1, 'rgba(240,246,252,0)'); c.fillStyle = r; c.fillRect(-512, -512, 1024, 1024); });
  o.sun = new T.Mesh(new T.CircleGeometry(2, 64), flat({ map: sun })); o.sun.position.z = -.36; hero.g.add(o.sun);
  const f = o.floor = new T.Group(); g.add(f); mk(lathe([[0, 0], [.5, 0], [.53, -.02], [.53, -.07], [.5, -.09], [0, -.09]], 64, 0, true), M('#a99bf0', { roughness: .4 }), 0, 0, 0, f); mk(new T.CircleGeometry(.47, 64).rotateX(-PI / 2), M('#9fd07a', { roughness: .35, rim: 0 }), 0, .002, 0, f); mk(new T.CircleGeometry(.3, 64).rotateX(-PI / 2), M('#efdcb2', { roughness: .35, rim: 0 }), 0, .004, 0, f);
  for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2, m = new T.Mesh(BALLS, flat({ color: '#ffffff' })); m.scale.setScalar(.018); m.position.set(cos(a) * .532, -.045, sin(a) * .532); f.add(m); o.lamps.push(m); }
  o.sh = [0, 1, 2].map(() => shade(f, .3, .2, .008)); f.traverse(m => { m.castShadow = false; });
}
// where the three cats stand: [x, y, z, size]. On a phone the side cats stand well apart, so the front cat never hides their faces
function layParty() { const a = C.f.a, up = C.f.up, k = up ? min(1.45, a / .46) : 1, o = hero.ps; hero.pg.position.set(0, up ? -.22 : -.33, 0); hero.pg.rotation.x = up ? .3 : .24; hero.pg.scale.setScalar(1); o.floor.scale.set(up ? .46 * k : 1, up ? .6 : .8, up ? .44 : .5); C.spot = up ? [[0, 0, .1, .086 * k], [-.14 * k, 0, -.05, .08 * k], [.14 * k, 0, -.05, .08 * k]] : [[0, 0, .1, .175], [-.36, 0, -.04, .158], [.36, 0, -.04, .158]]; }
/* the dance. Every part of it is a smooth function of the beat, so nothing jumps, and one move fades into the next over a beat.
   The song is 32 beats of 400 ms: 0–8 step side to side, 8–16 lucky-cat paws, 16–24 twirls in turn, 24–32 jumps and a ta-da, then they wave bye-bye */
const BEAT = 400, BEATS = 34;
// the notes of 兩隻老虎 as sing() in index.html plays them: [first beat, beats, bar]. The ginger and the grey cat take turns bar by bar; the calico joins for the last two
const NOTES = (() => { const L = [1, 1, 1, 1], S = [1, 1, 2], N = [.5, .5, .5, .5, 1, 1], o = []; let b = 0; [L, L, S, S, N, N, S, S].forEach((bar, i) => bar.forEach(q => { o.push([b, q, i]); b += q; })); return o; })();
const singers = bar => bar < 0 || bar > 7 ? [] : bar > 5 ? [bar % 2, 2] : [bar % 2];
const fr = x => x - Math.floor(x), sstep = x => { x = min(1, max(0, x)); return x * x * (3 - 2 * x); };
const swing = b => { const f = fr(b); return -cos(PI * (Math.floor(b) + lerp(f, f * f * (3 - 2 * f), .7))); };   // -1 on even beats, 1 on odd ones: lingers a little at each end so a move lands on the beat
const thud = b => exp(-(((fr(b + .5) - .5) / .09) ** 2));             // 1 right on a beat, 0 in between
const hopY = (b, h) => { const f = fr(b); return 4 * f * (1 - f) * h; }; // up in the air between beats, feet down on each beat
const mixA = (a, b, w) => [lerp(a[0], b[0], w), lerp(a[1], b[1], w)];
const A_UP = [-2.75, .7], A_DN = [-.9, .25], A_OUT = [-1.3, 1.35], A_YAY = [-2.85, 1.1], A_TUM = [-1.35, -.25], LAMP_W = new T.Color(1, 1, 1);
// a pose, in the cat's own size: x, y = step and hop; yaw, roll, lean = body turn and tilt; sq = squash (-) or stretch (+); hx, hy, hz = head nod, turn, tilt; lL, lR = legs; aL, aR = arms (left and right on the screen); ta = tail swing; joy = happy eyes
const P0 = () => ({ x: 0, y: 0, yaw: 0, roll: 0, lean: 0, sq: 0, hx: 0, hy: 0, hz: 0, lL: 0, lR: 0, ta: .22, joy: 0, aL: REST, aR: REST });
const flip = o => { o.x = -o.x; o.yaw = -o.yaw; o.roll = -o.roll; o.hy = -o.hy; o.hz = -o.hz; [o.aL, o.aR] = [o.aR, o.aL]; [o.lL, o.lR] = [o.lR, o.lL]; return o; };
const inward = i => i === 1 ? .22 : i === 2 ? -.22 : 0;              // the side cats turn a little toward the middle
function blendP(a, b, w) { if (w <= 0) return a; if (w >= 1) return b; const o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? mixA(a[k], b[k], w) : lerp(a[k], b[k], w); return o; }
// before the music: a little bob on the count-in
function mvReady(b, i) { const o = P0(), sw = .1 * sin(2 * PI * b); o.sq = -.07 * thud(b); o.hx = .08 * thud(b - .1); o.aL = o.aR = [-1.3 + sw, .2]; o.yaw = inward(i); return o; }
// all three step side to side together, hopping across on each beat; the paw on the side they step to goes up
function mvStep(b, i) {
  const o = P0(), s = swing(b), u = (s + 1) / 2, f = fr(b), r = sin(PI * b);
  o.x = .25 * s; o.roll = -.13 * s; o.y = hopY(b, .2); o.sq = .05 * sin(PI * f) ** 2 - .11 * thud(b); o.yaw = inward(i) + .12 * s;
  o.aR = mixA(A_DN, A_UP, u); o.aL = mixA(A_DN, A_UP, 1 - u); o.hz = -.1 * swing(b - .18); o.hx = .07 * thud(b - .1);
  o.lL = -.55 * max(0, r); o.lR = -.55 * max(0, -r); o.ta = .3; return o;
}
// lucky cats: one paw up by the face, curling down on every beat, the other on the tummy. The side cats use the outer paw; the front cat swaps paws halfway
function mvLucky(b, i) {
  const L = () => { const o = P0(), dn = ((1 + cos(2 * PI * (b - .05))) / 2) ** 2; o.aL = [-2.7 + .75 * dn, .3 + .1 * dn]; o.aR = A_TUM; o.roll = .09; o.hz = .2 + .04 * sin(PI * b); o.hx = .06 * thud(b - .1); o.sq = -.08 * thud(b); o.lL = -.3 * (1 - cos(2 * PI * b)) / 2; o.yaw = .12; o.ta = .32; return o; };
  const o = i === 1 ? L() : i === 2 ? flip(L()) : blendP(flip(L()), L(), sstep(b - 11.5)); o.yaw += inward(i); return o;
}
// twirls in turn (front, left, right, and again). Between twirls they run on the spot, two little steps a beat
function mvTwirl(b, i) {
  const o = P0(), r = sin(2 * PI * b), st = 16 + i + (b >= 20 + i ? 4 : 0), t = (b - st) / 1.5;
  o.y = hopY(2 * b, .09); o.sq = -.06 * thud(2 * b); o.lL = -.5 * max(0, r); o.lR = -.5 * max(0, -r); o.roll = .05 * r;
  o.aL = [-1.55 + .5 * r, .12]; o.aR = [-1.55 - .5 * r, .12]; o.hx = .05 * thud(2 * b - .2); o.yaw = inward(i); o.ta = .3;
  if (t > 0 && t < 1) {
    const e = sstep(t / .3) * sstep((1 - t) / .25), a = (t - .15) / .75, air = a > 0 && a < 1 ? 4 * a * (1 - a) : 0, sp = sstep((t - .1) / .85);
    o.yaw += 2 * PI * sp - (t < .25 ? .4 * sin(PI * t / .25) : 0);   // a little wind-up the other way first
    o.y = lerp(o.y, .45 * air, e); o.sq = lerp(o.sq, .07 * air - (t < .15 ? .13 * sin(PI * t / .15) : 0) - .1 * exp(-(((t - .9) / .05) ** 2)), e);
    o.aL = mixA(o.aL, A_OUT, e); o.aR = mixA(o.aR, A_OUT, e); o.lL = lerp(o.lL, -.35, e); o.lR = lerp(o.lR, -.35, e); o.roll *= 1 - e;
    o.hy = -.6 * sin(PI * sp); o.joy = 1;                              // the head turns late, like a dancer's
  }
  return o;
}
// a wave of big jumps (front, left, right…), two jumps all together, then ta-da on the last long note
function mvYay(b, i) {
  const o = P0(), n = Math.floor(b), f = fr(b), H = m => m < 24 ? 0 : m < 28 ? ((m - 24) % 3 === i ? .8 : .14) : m < 30 ? .6 : 0, h = H(n), wig = .2 * sin(4 * PI * b), td = sstep((b - 29.5) / .5);
  o.y = hopY(b, h); o.sq = (h > .3 ? .08 * sin(PI * f) ** 2 : 0) - .15 * thud(b) * min(1, H(Math.round(b) - 1) / .6 + .25);
  o.lL = o.lR = h > .3 ? -.5 * sin(PI * f) : 0; o.aL = mixA([-2.6, .85 + wig], A_YAY, td); o.aR = mixA([-2.6, .85 + wig], A_YAY, td);
  o.hx = .08 * thud(b - .1) - .14 * o.y / .8 - .12 * td; o.roll = .06 * sin(PI * b) * (1 - td) + td * (i === 1 ? .1 : i === 2 ? -.1 : 0);
  o.hz = td * (i === 2 ? -.15 : .15); o.lean = -.1 * td; o.yaw = inward(i) * (1 + .4 * td); o.joy = 1; o.ta = .38; return o;
}
// after the song: wave bye-bye with the outer paw
function mvBye(b, i) { const o = P0(), w = sin(2 * PI * b); o.aR = [-2.65, .8 + .4 * w]; o.aL = [-1.25, .12]; o.roll = -.05 * w; o.hz = -.14; o.hx = .05 * thud(b); o.sq = -.05 * thud(b); o.joy = 1; o.ta = .3; if (i === 1) flip(o); o.yaw = inward(i); return o; }
const MOVES = [[-99, mvReady], [0, mvStep], [8, mvLucky], [16, mvTwirl], [24, mvYay], [32, mvBye]];
function dancePose(b, i) { let k = 0; while (k + 1 < MOVES.length && b >= MOVES[k + 1][0] - .5) k++; const cur = MOVES[k][1](b, i); return k ? blendP(MOVES[k - 1][1](b, i), cur, sstep(b - MOVES[k][0] + .5)) : cur; }
// a tapped cat jumps and spins once (u: 0 → 1): crouch, up, spin, land
function hopOn(o, u) {
  const e = sstep(u / .25) * sstep((1 - u) / .3), a = (u - .14) / .74, air = a > 0 && a < 1 ? 4 * a * (1 - a) : 0;
  o.y += 1.05 * air; o.sq += .09 * air - (u < .14 ? .14 * sin(PI * u / .14) : 0) - .12 * exp(-(((u - .88) / .05) ** 2));
  o.yaw += 2 * PI * sstep(a); o.aL = mixA(o.aL, A_YAY, e); o.aR = mixA(o.aR, A_YAY, e); o.lL = lerp(o.lL, -.45, e * air); o.lR = lerp(o.lR, -.45, e * air); o.hx = lerp(o.hx, -.15, e); o.joy = 1;
}
function partyOpen(o) {
  openHero('party', o); if (!hero.pg) makeParty(); const p = hero.ps; hero.pg.visible = p.sun.visible = true; placeHero(); fit(); C.hop = [0, 0, 0]; C.more = [0, 0, 0]; C.cats = nextDancers().map(i => kitty(i));
  // the dance clock: beat 0 is when the song starts (plus a little for the sound to come out). If the song starts late, the clock eases over to it
  const t = performance.now(); C.open = t; C.t0 = C.tq = t + 760; C.hb = -1;
  C.cats.forEach(k => { const R = k.root; R.removeFromParent(); hero.pg.add(R); R.rotation.set(0, 0, 0); R.scale.setScalar(.001); R.position.set(0, -9, 0); k.happy = false; k.pz = null; k.lk = 0; });
  p.sun.scale.setScalar(.001); hero.pg.scale.setScalar(.001); run(520, e => { p.sun.scale.setScalar(max(.001, e)); }, { ease: E.out, grp: 'card', end: () => { shopShow(false); } }); run(480, e => hero.pg.scale.setScalar(max(.001, e)), { delay: 260, ease: E.back, grp: 'card' });
  run(500, e => { C.z = e; aim(); }, { grp: 'card' }); wait(700, () => { C.st = 'dance'; C.tq = performance.now() + 60; C.on('music'); }, 'card');
}
function shopShow(b) { for (const o of [reg.g, bag.g, term.g, who && who.root]) if (o) o.visible = b; }
function partyTick(dt) {
  const s = dt / 1000, o = hero.ps, t = performance.now(); C.t += dt; C.t0 = lerp(C.t0, C.tq, 1 - exp(-6 * s));
  const b = (t - C.t0) / BEAT, sing = b < 32 ? singers(Math.floor(b / 4)) : [], nt = NOTES.find(q => b >= q[0] && b < q[0] + q[1]), xs = sing.length ? sing.reduce((a, j) => a + C.spot[j][0], 0) / sing.length : 0;
  o.sun.rotation.z -= s * .22;
  C.cats.forEach((k, i) => {
    const [x, y, z, c] = C.spot[i], R = k.root, p = dancePose(b, i), me = sing.includes(i);
    let h = C.hop[i]; if (h > 0) { h = C.hop[i] = max(0, h - s / .62); if (!h && C.more[i]) { C.more[i] = 0; h = C.hop[i] = 1; } hopOn(p, 1 - h); }
    // the others look at whoever is singing
    k.lk = lerp(k.lk, me || !sing.length ? 0 : max(-.45, min(.45, (xs - x) * 3)), 1 - exp(-5 * s)); p.hy += k.lk * (1 - .5 * p.joy); if (me) p.hx -= .05; p.tw = PI * b - i * .8;
    const ap = E.back(min(1, max(0, (t - C.open - 300 - i * 110) / 380)));   // they pop onto the stage one after another
    R.scale.setScalar(c * max(.001, ap)); R.position.set(x + p.x * c, y + p.y * c, z); R.rotation.set(p.lean, p.yaw, p.roll);
    k.legs[0].rotation.x = p.lL; k.legs[1].rotation.x = p.lR; k.pz = p; k.sway = .6 * p.roll; k.happy = p.joy > .5 || me;
    // singing: the mouth opens on each note and closes just before the next; the others smile with the mouth shut
    if (nt && me) { const q = (b - nt[0]) / nt[1]; k.sing = .15 + .95 * (q < .8 ? 1 - .5 * q : 3 * (1 - q)); } else k.sing = b < 32 ? .05 : null;
    const m = o.sh[i], q = (1 - .35 * min(1, p.y)) * max(.001, ap); m.position.set((x + p.x * c) / o.floor.scale.x, .008 + i * .0005, z / o.floor.scale.z); m.scale.set(2 * c / o.floor.scale.x * q, 1.5 * c / o.floor.scale.z * q, 1);
  });
  // a light runs round the stage once every bar, and they all flash on the beat
  o.lamps.forEach((m, i) => { const ch = max(0, cos(2 * PI * (i / 20 - b / 4))) ** 6; m.material.color.copy(PARTY[i % 6]).multiplyScalar(.55 + .35 * ch + .25 * thud(b)).lerp(LAMP_W, .45 * ch); });
  if (C.st === 'dance') { const hb = Math.floor(b * 2); if (hb > C.hb) { C.hb = hb; partyFx(hb / 2); } if (b > BEATS) partyOut(); }
}
// sparkles that go with the dance: confetti at the start of each part, a heart from whoever sings, stars where a twirl lands, everything at the ta-da
function partyFx(nb) {
  const side = n => { for (const q of [-1, 1]) { const c = hero.g.localToWorld(V(q * C.f.a * .45, .05, 0)); emit('conf', n, c.x, c.y, c.z, 1.6, 4.2, 2400, { g: 4, dx: -q * .8, drag: 1, s: .8 }); } }, head = i => C.cats[i].head.getWorldPosition(V());
  if (nb % 8 === 0 && nb < 30) side(22);
  if (nb === 30) { side(34); for (let i = 0; i < 3; i++) { const v = head(i); emit('star', 5, v.x, v.y, v.z + .2, 1.4, 2.4, 900, { g: 4, s: 1.2 }); } }
  if (nb < 30 && nb % 2 === 0 && nb % 8) for (const i of singers(Math.floor(nb / 4))) { const v = head(i); hearts(1, v.x, v.y + .35, v.z + .3, 1.2); }
  for (let i = 0; i < 3; i++) if (nb === 17.5 + i || nb === 21.5 + i) { const v = C.cats[i].root.getWorldPosition(V()); emit('star', 6, v.x, v.y + .05, v.z + .2, 1.6, 2.2, 800, { g: 4, s: 1.1 }); }
}
function partyOut() { if (C.st === 'out') return; C.st = 'out'; shopShow(true); const o = hero.ps; run(420, e => { o.sun.scale.setScalar(max(.001, 1 - e)); hero.pg.scale.setScalar(max(.001, 1 - e)); }, { ease: E.in, grp: 'card' }); run(480, e => { C.z = 1 - e; aim(); }, { delay: 120, ease: E.io, grp: 'card', end: () => { const on = C.on; cardClose(); on('back'); } }); }
// a tap makes the nearest cat jump; taps while it is in the air give it one more jump straight after
function partyTouch(type, x) { if (type !== 'down' || C.st === 'out') return; const w = el.clientWidth, X = (x / w - .5) * w / el.clientHeight, L = C.spot.map((p, i) => [abs(p[0] - X) * (i ? 1 : 1.25), i]).sort((a, b) => a[0] - b[0]), i = L[0][1]; if (C.hop[i] > 0) C.more[i] = 1; else C.hop[i] = 1; const v = C.cats[i].head.getWorldPosition(V()); hearts(6, v.x, v.y + .3, v.z + .6, 1.4); C.on('cat', i); }

/* ---------- touch on the stage ---------- */
function poke(px, py) {
  const r = el.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((px - r.left) / r.width * 2 - 1, 1 - (py - r.top) / r.height * 2), cam);
  const hit = o => ray.intersectObject(o, true)[0], L = [['cat', pet && pet.k.root], ['bag', bag.g], ['reg', reg.g], ['cust', who && who.root]].map(([k, o]) => [k, o && hit(o)]).filter(a => a[1]).sort((a, b) => a[1].distance - b[1].distance)[0];
  const p = L ? L[1].point : ray.ray.at(13, V()); ptr = { x: p.x, y: p.y, t: clock + 1400 }; emit('star', 7, p.x, p.y, p.z + .3, 1.7, 1.9, 560, { g: 5 });
  if (L && L[0] === 'bag') squash(bag.b, .24);
  return L ? L[0] : '';
}

/* ---------- frame loop ---------- */
function size(w, h) { W = w; HH = h; R3.setPixelRatio(min(pr, sqrt(2.6e6 / (w * h)))); R3.setSize(w, h, false); }
function fit() {
  const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
  if (C) { size(w, h); placeHero(); aim(); if (C.kind === 'card') if (C.st === 'wait' || C.st === 'tear') { hero.rd.g.position.set(C.f.rx, C.f.ry, 0); hero.rd.g.scale.setScalar(C.f.rk); } draw(); return; }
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
  power, enter, item, receipt, cheer, leave, clear, setBag, hello, poke, screen, talk, drawer, coins, fit, spot, cardOpen, cashOpen, partyOpen, partyOut, dancerKind: i => C && C.cats && C.cats[i] ? C.cats[i].w.k : 'cat', cardTouch, cardClose, cat, petHit, isCat: () => !!who && who.w.k === 'cat', whoId: () => who ? who.w.id || who.w.k : '',
  // for tests: where the bag, the customer's head or the register is on screen
  at: k => { const o = k === 'bag' ? bag.b : k === 'cust' ? who && who.head : reg.g; if (!o) return null; const r = el.getBoundingClientRect(), p = o.getWorldPosition(V()).add(V(0, k === 'bag' ? .55 : 0, 0)).project(cam); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height }; }, cardState: () => C && C.st, snap,
  // where the loose money and its places are on the page, for tests
  cashAt: () => { const g = hero.cg, h = el.clientHeight, w = el.clientWidth, f = (x, y) => ({ x: w / 2 + (g.position.x + x * g.scale.x) * h, y: h / 2 - (g.position.y + y * g.scale.x) * h }); return { in: C.ps.filter(p => p.st === 'in').map(p => ({ d: p.d, ...f(p.h.x, p.h.y + (isBill(p.d) ? .08 : 0)), to: f(slotFor(p).x, slotFor(p).y) })) }; }, slipReady: () => { if (hero) hero.map.needsUpdate = true; },
  isOpen: () => !!reg.open,
  info: () => ({ ...R3.info.render, pr, slow, programs: R3.info.programs.length }),
  step(ms) { for (let i = 0; i < ms; i += 16) advance(16); draw(); },
  kit: { LOOK, T, M, mk, rbox, lathe, egg, wire, puff, star, heart, shapeFrom, rrect, tex, cnv, flat, tint, face, good, note, card, coinMesh, animal, WHO, CATS, DANCERS, kitty, register, room, lights, makeRenderer, GOODS, WHITE, BLACK, V, warp, paint, step, FONT, soft, eye, cheek, tote, bill, coinBig, billMap, coinMap, money, TWD }
};
})();
