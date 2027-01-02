/* ================= Bola 8 · la mesa, las bolas y el salón en 3D =================
   Solo lo que se ve: billar.js lleva las reglas, la física y los controles, y usa estas piezas.
   La luz se calcula a mano en los materiales (sin modelos ni texturas de otros juegos): una lámpara rectangular sobre la mesa
   alumbra el paño, da la sombra suave de cada bola y se refleja en las bolas, el metal, el piso y el taco, igual que el anuncio
   de las paredes. Las bolas también se reflejan unas a otras. Usa three.js (three.min.js, licencia MIT). */
window.S80Salon = (() => {
  'use strict';
  let T = null;
  const L = 2.54, W = 1.27, HL = L / 2, HW = W / 2, R = 0.028575, CW = 0.085, SW = 0.068, D = 0.09;
  const PISO = -0.78, AN = 9, FO = 7, AL = 3.4, A = 0.135, EX = HL + D, EY = HW + D, LX = EX + A, LY = EY + A, ALTO = 0.05;
  const LAM = [0.98, 0.33, 1.14, 0.032];                         // lámpara: medio largo, medio ancho, altura sobre el paño y medio grosor de la luz
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mez = (a, b, t) => a + (b - a) * t;
  const lin = c => new T.Color(c).convertSRGBToLinear();
  const azar = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const suerte = azar(4242);                                     // propio, para no mover la suerte del juego
  const f2 = x => { const s = String(+x.toFixed(6)); return /[.e]/.test(s) ? s : s + '.'; };

  /* ---------- lo que comparten los materiales ---------- */
  let U = null;
  const LUZ = () => `
#define RB ${f2(R)}
uniform vec3 uLuz, uPano, uParedC, uPisoC, uAmb;
uniform vec4 uB[16];
const vec4 LAM = vec4(${LAM.map(f2).join(',')});
float caja(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 foco(int i){ float k = float(i); return vec3((mod(k, 4.) - 1.5) * .5 * LAM.x, LAM.z, (k < 3.5 ? -1. : 1.) * LAM.y); }
// luz de la lámpara que llega a un punto (ocho partes de sus dos lados largos)
float irr(vec3 P, vec3 N){ float e = 0.; for (int i = 0; i < 8; i++) { vec3 S = foco(i) - P; float d = dot(S, S); S *= inversesqrt(d); e += max(dot(N, S), 0.) * max(S.y, 0.) / d; } return e * .125; }
float tono(float e){ return pow(e * 2.06, .62); }
// lo que se ve desde un punto en una dirección: paredes con su anuncio, piso, techo y la lámpara (s = qué tan borroso)
vec3 cuarto(vec3 P, vec3 D, float s){
  vec3 d = D + vec3(1.3e-5, 1.7e-5, 1.1e-5);
  float tx = ((d.x > 0. ? 4.5 : -4.5) - P.x) / d.x, tz = ((d.z > 0. ? 3.5 : -3.5) - P.z) / d.z, ty = ((d.y > 0. ? 2.62 : -.78) - P.y) / d.y, tw = min(tx, tz);
  vec3 c;
  if (ty < tw) c = d.y > 0. ? vec3(.012, .012, .015) : uPisoC * .5;
  else { vec3 Q = P + d * tw; float u = tx < tz ? Q.z : Q.x, y = Q.y - .72, w = s * tw + .012, b = caja(vec2(u, y), vec2(.58), .09);
    c = uParedC * (.30 + .5 * smoothstep(-1.2, 1.9, y)) + vec3(1., .62, .2) * .10 * exp(-max(b, 0.) * 2.2);
    c += vec3(1., .66, .17) * 2.4 * (.02 / (.02 + w)) * (1. - smoothstep(.016, .03 + w, abs(b + .03))) + vec3(.16, .15, .10) * (1. - smoothstep(-w, w, b)); }
  if (d.y > 0.) { float tl = (LAM.z - P.y) / d.y; if (tl > 0.) { vec2 q = P.xz + d.xz * tl; float r = abs(caja(q, LAM.xy, .1)), w = s * tl + .0015;
    c = mix(c, vec3(.012), 1. - smoothstep(.052 - w, .052 + w, r));
    c += uLuz * 15. * (LAM.w / (LAM.w + w)) * (1. - smoothstep(LAM.w - min(w, LAM.w), LAM.w + w, r)) + uLuz * .05 * exp(-r * 5.); } }
  return c; }
// igual, pero contando la mesa: hacia abajo se ve el paño (con la sombra de la propia bola) o el marco
vec3 mundo(vec3 P, vec3 D, float s){
  if (D.y < 0.) { float t = -P.y / D.y; vec3 Q = P + D * t; vec2 a = abs(Q.xz) - vec2(${f2(HL)}, ${f2(HW)}); float o = max(a.x, a.y);
    if (o < .22) { float e = .62 + .38 * exp(-dot(Q.xz, Q.xz) * .55); vec2 h = Q.xz - P.xz; float so = 1. - .85 * pow(RB * RB / (dot(h, h) + RB * RB), 1.5);
      return o < .03 ? uPano * uLuz * e * .95 * so : o < .09 ? uPano * .35 : vec3(.07); } }
  return cuarto(P, D, s); }
`;
  const VERT = `
varying vec3 vP, vN; varying vec2 vU;
#ifdef TINTE
attribute vec3 tinte; varying vec3 vC;
#endif
#ifdef LUZV
varying float vE;
#endif
void main(){ vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vN = mat3(modelMatrix) * normal; vU = uv;
#ifdef TINTE
vC = tinte;
#endif
#ifdef LUZV
vE = tono(irr(p.xyz, normalize(vN)));
#endif
gl_Position = projectionMatrix * viewMatrix * p; }`;
  const FIN = `
#include <tonemapping_fragment>
#include <encodings_fragment>
`;
  const comp = o => ({ uLuz: U.uLuz, uPano: U.uPano, uParedC: U.uParedC, uPisoC: U.uPisoC, uAmb: U.uAmb, uB: U.uB, ...o });
  function sombreado(frag, unif = {}, def = {}, mas = {}) {
    return new T.ShaderMaterial(Object.assign({ uniforms: comp(unif), defines: def, vertexShader: LUZ() + VERT, fragmentShader: LUZ() + 'varying vec3 vP, vN; varying vec2 vU;\n' + frag, extensions: { derivatives: true } }, mas));
  }

  /* ---------- material general: madera, metal, piel, plástico… con el reflejo de la lámpara y del salón ----------
     color, f0 (reflejo de frente), rug (qué tan mate), cepillo ('x' | 'z' | 'marco': metal cepillado), mapa (textura), tinte (color por vértice), sombra (0 a 1: qué tanto la tapa la mesa) */
  function material(o = {}) {
    const d = {}; if (o.mapa) d.MAPA = 1; if (o.tinte) d.TINTE = 1; if (o.cepillo) d.CEPILLO = { x: 1, z: 2, marco: 3 }[o.cepillo]; if (o.doble) d.DOBLE = 1; if (o.bajo) d.BAJO = 1; if (o.propio) d.PROPIO = 1;
    const f0 = o.f0 == null ? .04 : o.f0;
    return sombreado(`
uniform vec3 uCo, uF0, uPropio; uniform float uRug, uK;
#ifdef MAPA
uniform sampler2D uMap;
#endif
#ifdef TINTE
varying vec3 vC;
#endif
#ifdef CEPILLO
uniform sampler2D uTela;
#endif
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
#ifdef DOBLE
  if (!gl_FrontFacing) N = -N;
#endif
  vec3 alb = uCo, F0 = uF0;
#ifdef MAPA
  vec4 mp = texture2D(uMap, vU); alb *= pow(mp.rgb, vec3(2.2));
#endif
#ifdef TINTE
  alb *= vC;
#endif
  vec3 Rf = reflect(-V, N), rf; float fp = length(fwidth(Rf)) * .5, nv = max(dot(N, V), 0.);
#ifdef CEPILLO
  vec3 B = vec3(1., 0., 0.); vec2 m = vec2(vP.x, vP.z);
#if CEPILLO == 2
  B = vec3(0., 0., 1.); m = m.yx;
#elif CEPILLO == 3
  if (abs(vP.x) - ${f2(EX)} > abs(vP.z) - ${f2(EY)}) { B = vec3(0., 0., 1.); m = m.yx; }
#endif
  vec3 Tg = normalize(cross(N, B) + 1e-4); rf = vec3(0.); float ra = texture2D(uTela, vec2(m.x * .9, m.y * 21. + vP.y * 23.)).b - .5, rb = texture2D(uTela, vec2(m.x * .37, m.y * 7.3 + vP.y * 9.)).b - .5;
  for (int k = -2; k <= 2; k++) rf += cuarto(vP, normalize(Rf + Tg * (float(k) * .085 + ra * .12)), uRug + fp); rf *= .2 * (1. + ra * .7 + rb * .5); alb *= 1. + ra * .5 + rb * .35;
#else
  rf = mundo(vP, Rf, uRug + fp);
#endif
  vec3 F = F0 + (1. - F0) * pow(1. - nv, 5.) * (1. - min(uRug * 1.6, .85));
  float e = tono(irr(vP, N));
#ifdef BAJO
  e *= .25; rf *= .55;      // partes que quedan debajo de la orilla de la mesa
#endif
  vec3 c = alb * (uLuz * e * uK + uAmb * (.55 + .45 * N.y)) + F * rf;
#ifdef PROPIO
  c += uPropio;
#endif
  gl_FragColor = vec4(c, 1.);${FIN}}`, { uCo: { value: lin(o.color || '#ffffff') }, uF0: { value: Array.isArray(f0) ? new T.Color(...f0) : typeof f0 === 'string' ? lin(f0) : new T.Color(f0, f0, f0) }, uRug: { value: o.rug == null ? .08 : o.rug }, uK: { value: o.k == null ? 1 : o.k }, uMap: { value: o.mapa || null }, uTela: U.uTela, uPropio: { value: lin(o.propio || '#000') } }, d, { side: o.doble ? T.DoubleSide : T.FrontSide });
  }

  /* ---------- texturas ---------- */
  function texTela() {   // R: hilos del paño · G: manchas muy suaves · B: rayitas del metal cepillado (todo se repite sin que se note la unión)
    const n = 512, az = azar(81), c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true });
    const capa = f => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#808080'; g.fillRect(0, 0, n, n); f(); return g.getImageData(0, 0, n, n).data; };
    const rep = (x, y, r, f) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const X = x + i * n, Y = y + j * n; if (X > -r && X < n + r && Y > -r && Y < n + r) f(X, Y); } };
    const hilos = capa(() => { g.lineCap = 'round'; for (let i = 0; i < 15000; i++) { const x = az() * n, y = az() * n, a = (az() - .5) * 1.1 + (az() < .5 ? 0 : Math.PI / 2), l = 5 + az() * 13, v = az() < .5 ? 255 : 0; g.strokeStyle = `rgba(${v},${v},${v},${.07 + az() * .12})`; g.lineWidth = .8 + az() * 1.1; rep(x, y, l, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); g.stroke(); }); } });
    const manchas = capa(() => { for (let i = 0; i < 90; i++) { const r = 40 + az() * 110, v = az() < .5 ? 255 : 0; rep(az() * n, az() * n, r, (X, Y) => { const q = g.createRadialGradient(X, Y, 0, X, Y, r); q.addColorStop(0, `rgba(${v},${v},${v},.13)`); q.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = q; g.fillRect(X - r, Y - r, 2 * r, 2 * r); }); } });
    const rayas = capa(() => { for (let i = 0; i < 5200; i++) { const y = az() * n, l = 60 + az() * 420, x = az() * n, v = az() < .5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${.05 + az() * .13})`; rep(x, y, l, (X, Y) => g.fillRect(X, Y, l, .7 + az() * .9)); } });
    const im = g.createImageData(n, n), d = im.data; for (let i = 0; i < d.length; i += 4) { d[i] = hilos[i]; d[i + 1] = manchas[i]; d[i + 2] = rayas[i]; d[i + 3] = 255; } g.putImageData(im, 0, 0);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
  }
  function texNumeros() {   // los 15 números, para el círculo blanco de cada bola
    const n = 1024, k = n / 4, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (let i = 1; i < 16; i++) { const x = (i % 4 + .5) * k, y = (Math.floor(i / 4) + .5) * k; g.font = `800 ${i > 9 ? k * .56 : k * .66}px Arial, Helvetica, sans-serif`; g.fillText(String(i), x - (i > 9 ? k * .012 : 0), y + k * .225); if (i === 6 || i === 9) g.fillRect(x - k * .16, y + k * .27, k * .32, k * .05); }
    const t = new T.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; return t;
  }
  let bajando = [];
  const imagen = (src, listo) => { let fin; bajando.push(new Promise(ok => { fin = ok; })); const t = new T.TextureLoader().load(src, () => { if (listo) listo(); fin(); }, undefined, () => fin()); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };

  /* ---------- figuras ---------- */
  function juntar(lista) {   // varias figuras en una sola (una sola llamada de dibujo); cada una con su color y su lugar
    const P = [], N = [], V = [], C = []; const nm = new T.Matrix3(), v = new T.Vector3(), c = new T.Color();
    lista.forEach(({ g, m, t, u }) => { const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, nn = q.attributes.normal, uv = q.attributes.uv; if (m) nm.getNormalMatrix(m); if (t) c.copy(lin(t)); else c.setRGB(1, 1, 1);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(nn, i); if (m) v.applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); if (u) V.push(u[0], u[1]); else V.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0); C.push(c.r, c.g, c.b); } });
    const o = new T.BufferGeometry(); [['position', P, 3], ['normal', N, 3], ['uv', V, 2], ['tinte', C, 3]].forEach(([k, a, n]) => o.setAttribute(k, new T.Float32BufferAttribute(a, n))); return o;
  }
  const mat = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
  function suaves(g, ang = .6) {   // junta los vértices iguales y suaviza solo entre caras que casi siguen derecho
    g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = p.count, F = [], M = new Map(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); b.sub(a); c.sub(a); const f = b.clone().cross(c); f.ar = f.length(); if (f.ar) f.divideScalar(f.ar); F.push(f); for (let k = 0; k < 3; k++) { const q = Math.round(p.getX(i + k) * 2e4) + '|' + Math.round(p.getY(i + k) * 2e4) + '|' + Math.round(p.getZ(i + k) * 2e4); if (!M.has(q)) M.set(q, []); M.get(q).push(i + k); } }
    const N = new Float32Array(n * 3), lim = Math.cos(ang);
    M.forEach(l => l.forEach(i => { const f = F[i / 3 | 0]; a.set(0, 0, 0); l.forEach(j => { const h = F[j / 3 | 0]; if (h.dot(f) > lim) a.addScaledVector(h, h.ar); }); if (!a.lengthSq()) a.copy(f); a.normalize(); N.set([a.x, a.y, a.z], i * 3); }));
    g.setAttribute('normal', new T.BufferAttribute(N, 3)); return g;
  }
  // figura plana (x, y de la física) con grosor y orillas redondeadas, acostada sobre la mesa a la altura y0
  function losa(sh, alto, y0, bis = .006, seg = 3) { const g = new T.ExtrudeGeometry(sh, { depth: alto - 2 * bis, bevelEnabled: bis > 0, bevelThickness: bis, bevelSize: bis, bevelOffset: -bis, bevelSegments: seg, curveSegments: 20 }); g.translate(0, 0, bis); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return suaves(g); }
  const forma = pts => { const s = new T.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s; };
  const caja = (w, h, d, r = .01, s = 2) => { r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4); const x = w / 2 - r, y = h / 2 - r, a = new T.Shape(); a.moveTo(-x, -h / 2 + r); [[x, -y], [x, y], [-x, y], [-x, -y]].forEach(([p, q]) => a.lineTo(p, q)); const g = new T.ExtrudeGeometry(a, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: s }); g.translate(0, 0, -(d - 2 * r) / 2); return suaves(g, .9); };
  const rect = (x, y, r) => { const s = new T.Shape(); s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };
  const cilindro = (r0, r1, h, n = 20, ab = false) => new T.CylinderGeometry(r0, r1, h, n, 1, ab);
  // textura redonda que se apaga hacia la orilla (resplandores)
  const TX = {};
  const resplandor = (k = 2) => { if (TX[k]) return TX[k]; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), im = g.createImageData(128, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const r = Math.min(1, Math.hypot(i - 63.5, j - 63.5) / 63.5), v = Math.pow(1 - r, k) * 255; im.data.set([255, 255, 255, v], (j * 128 + i) * 4); } g.putImageData(im, 0, 0); return TX[k] = new T.CanvasTexture(c); };
  const brillo = (w, h, color, op, k = 2) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: resplandor(k), color: lin(color), transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false })); m.renderOrder = 6; return m; };

  /* ---------- buchacas: boca un poco más ancha de lado a lado, como las de torneo ---------- */
  const BOCAS = [[1, 1], [-1, 1], [1, -1], [-1, -1], [0, 1], [0, -1]].map(([sx, sy]) => {
    const esq = sx !== 0, x = sx * (HL + .025), y = sy * (HW + (esq ? .025 : .045)), r = esq ? .06 : .056, l = Math.hypot(sx, sy), dx = sx / l, dy = sy / l;
    return { esq, sx, sy, x, y, r, dx, dy, px: -dy, py: dx, k: esq ? 1.17 : 1.2, fi: esq ? 1.42 : 1.0,
      punto(a, mas = 0) { const u = Math.cos(a) * (this.r + mas), v = Math.sin(a) * (this.r + mas) * this.k; return [this.x + this.dx * u + this.px * v, this.y + this.dy * u + this.py * v]; },
      arco(mas, a0, a1, n = 18) { const p = []; for (let i = 0; i <= n; i++) p.push(this.punto(a0 + (a1 - a0) * i / n, mas)); return p; } };
  });

  /* =============== PAÑO =============== */
  function matPano(cama) {
    return sombreado(`
varying float vE; uniform sampler2D uTela, uLogo; uniform float uHayLogo;
#ifdef CAMA
${BOCAS.map((b, i) => `float boca${i}(vec2 p){ vec2 q = p - vec2(${f2(b.x)}, ${f2(-b.y)}); return length(vec2(dot(q, vec2(${f2(b.dx)}, ${f2(-b.dy)})), dot(q, vec2(${f2(b.px)}, ${f2(-b.py)})) / ${f2(b.k)})) - ${f2(b.r)}; }`).join('\n')}
#endif
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); float nv = max(dot(N, V), 0.);
  vec3 alb = uPano; vec2 f = vP.xz;
#ifndef CAMA
  f += vec2(vP.y * .7, -vP.y);
#endif
  vec3 t1 = texture2D(uTela, f * 5.3).rgb, t2 = texture2D(uTela, f.yx * 1.9 + .37).rgb, t3 = texture2D(uTela, f * .43).rgb;
  float hilo = (t1.r - .5) * .9 + (t2.r - .5) * .55, e = vE;
#ifdef CAMA
  e = pow(e, 1.75) * 1.06;
#endif
 
  alb *= (1. + hilo * .85) * (.93 + .28 * (t3.g - .5) + .07);
#ifdef CAMA
  float hoyo = min(min(min(boca0(f), boca1(f)), min(boca2(f), boca3(f))), min(boca4(f), boca5(f)));
  if (hoyo < 0.) discard;
  // logo de Bola 8 impreso: se lee de frente desde la cabecera
  float rl = length(f) / .27, w = fwidth(rl); vec2 ul = vec2(f.y, f.x) / .54 + .5;
  vec3 lg = pow(texture2D(uLogo, ul).rgb, vec3(2.2)); float lm = (1. - smoothstep(1. - w, 1. + w, rl)) * uHayLogo; alb = mix(alb, lg * (1. + hilo * .4) * .9, lm * .74);
  alb = mix(alb, vec3(.72, .47, .09), (1. - smoothstep(.006, .006 + w * 1.5, abs(rl - 1.012))) * .55 * uHayLogo);
  // línea de cabecera y los dos puntos
  float wl = fwidth(f.x) * .8 + .0004; alb = mix(alb, vec3(.8), (1. - smoothstep(.0011, .0011 + wl, abs(f.x + ${f2(L / 4)}))) * .30);
  float dp = min(length(f - vec2(${f2(L / 4)}, 0.)), length(f + vec2(${f2(L / 4)}, 0.))), wp = fwidth(dp); alb = mix(alb, vec3(.02), (1. - smoothstep(.0062 - wp, .0062 + wp, dp)) * .75);
  // sombra junto a las bandas y orilla de las buchacas
  vec2 o = vec2(${f2(HL)}, ${f2(HW)}) - abs(f); float or = min(o.x, o.y); e *= mix(.30, 1., smoothstep(-.012, .034, or)) * (.9 + .1 * smoothstep(.0, .16, or)); e *= mix(.22, 1., smoothstep(0., .013, hoyo));
#else
  // sombra de las bolas sobre la banda
  float so = 1.; for (int j = 0; j < 16; j++) if (uB[j].w > .5) { vec3 c = uB[j].xyz - vP; float d2 = dot(c, c); if (d2 < .02) so *= 1. - clamp(dot(N, c) / sqrt(d2), 0., 1.) * RB * RB / d2; } e *= mix(.35, 1., so);
#endif
  float pelusa = pow(1. - nv, 3.5);
  vec3 c = alb * (uLuz * e * 1.12 + uAmb * .9) + (uPano * .55 + .035) * uLuz * e * pelusa * (.45 + t1.r * .5);
  gl_FragColor = vec4(c, 1.);${FIN}}`, { uTela: U.uTela, uLogo: U.uLogo, uHayLogo: U.uHayLogo }, cama ? { LUZV: 1, CAMA: 1 } : { LUZV: 1 });
  }
  function geoBandas(POLIS) {   // hule de la banda con su nariz redonda; cada poli: [nariz a, nariz b, fondo b, fondo a]
    const Pf = [[.017, 0], [.008, .016], [.0026, .0305], [.0006, .0338], [0, .0368], [.0013, .0396], [.0046, .0418], [.016, .0433], [.05, .0455], [D + .002, .0468]], P = [], N = [], V = [];
    POLIS.forEach(([a, b, c, d]) => {
      const ln = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / ln, ty = (b[1] - a[1]) / ln; let nx = -ty, ny = tx; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (nx * mx + ny * my > 0) { nx = -nx; ny = -ny; }   // hacia el centro de la mesa
      const pt = (s, u) => { const k = s / D, x0 = a[0] + (d[0] - a[0]) * k, y0 = a[1] + (d[1] - a[1]) * k, x1 = b[0] + (c[0] - b[0]) * k, y1 = b[1] + (c[1] - b[1]) * k; return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u]; };
      const nor = Pf.map((p, i) => { const q0 = Pf[Math.max(0, i - 1)], q1 = Pf[Math.min(Pf.length - 1, i + 1)], ds = q1[0] - q0[0], dh = q1[1] - q0[1], l = Math.hypot(ds, dh); return [dh / l, -ds / l]; });   // (hacia el centro, hacia arriba) del perfil que sube y se va al fondo
      const S = Math.max(2, Math.round(ln / .09)), giro = tx * ny - ty * nx;   // orden de los triángulos según el lado
      const pon = (s, h, u, n) => { const [x, y] = pt(s, u); P.push(x, h, -y); N.push(nx * n[0], Math.abs(n[1]) * (n[1] < 0 ? 1 : -1), -(ny * n[0])); V.push(u, h); };
      for (let i = 0; i < Pf.length - 1; i++) for (let j = 0; j < S; j++) {
        const u0 = j / S, u1 = (j + 1) / S, A0 = [Pf[i][0], Pf[i][1], u0, nor[i]], B0 = [Pf[i][0], Pf[i][1], u1, nor[i]], A1 = [Pf[i + 1][0], Pf[i + 1][1], u0, nor[i + 1]], B1 = [Pf[i + 1][0], Pf[i + 1][1], u1, nor[i + 1]];
        (giro > 0 ? [A0, B1, B0, A0, A1, B1] : [A0, B0, B1, A0, B1, A1]).forEach(q => pon(...q));
      }
      [0, 1].forEach(u => {   // quijadas hacia la buchaca
        const [x0, y0] = pt(0, u), [x1, y1] = pt(D, u), l = Math.hypot(x1 - x0, y1 - y0); let qx = -(y1 - y0) / l, qy = (x1 - x0) / l; const s = u ? 1 : -1; if ((qx * tx + qy * ty) * s < 0) { qx = -qx; qy = -qy; }
        const cen = pt(.05, u); for (let i = 0; i < Pf.length; i++) { const p = Pf[i], q = Pf[(i + 1) % Pf.length], t = [[cen[0], .02, cen[1]], [...pt(p[0], u)].reduce((z, v, k) => k ? [z[0], p[1], v] : [v], []), [...pt(q[0], u)].reduce((z, v, k) => k ? [z[0], q[1], v] : [v], [])];
          const tri = t.map(z => [z[0], z[1], -z[2]]), e1 = [0, 1, 2].map(k => tri[1][k] - tri[0][k]), e2 = [0, 1, 2].map(k => tri[2][k] - tri[0][k]), cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], dir = cr[0] * qx + cr[2] * -qy;
          (dir > 0 ? tri : [tri[0], tri[2], tri[1]]).forEach(z => { P.push(...z); N.push(qx, .12, -qy); V.push(0, z[1]); }); }
      });
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); return g;
  }

  /* =============== MESA =============== */
  function mesa(M, POLIS) {
    const G = new T.Group(); G.name = 'mesa'; const pon = (g, m, y = 0) => { const x = new T.Mesh(g, m); x.position.y = y; G.add(x); return x; };
    const cama = new T.PlaneGeometry(2 * EX, 2 * EY, 56, 28); cama.rotateX(-Math.PI / 2); pon(cama, matPano(true)); pon(geoBandas(POLIS), matPano(false));
    // marco: barandas de metal cepillado gris oxford y una pieza plateada en cada buchaca
    const xa = HL - CW + .07, xs = SW + .012, lados = [], piezas = [], cortes = [];
    const curvo = (b, mas, n) => b.arco(mas, -b.fi, b.fi, n);
    BOCAS.filter(b => b.esq).forEach(b => {
      const { sx, sy } = b, X = v => sx * v, Y = v => sy * v, r = .085, P = [[X(xa), Y(EY)], [X(xa), Y(LY)]];
      for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 * (1 - i / 10); P.push([X(LX - r + Math.cos(a) * r), Y(LY - r + Math.sin(a) * r)]); }
      P.push([X(LX), Y(HW - CW + .07)], [X(EX), Y(HW - CW + .07)]);
      let c = curvo(b, .004, 16); const d0 = Math.hypot(c[0][0] - P[P.length - 1][0], c[0][1] - P[P.length - 1][1]), d1 = Math.hypot(c[16][0] - P[P.length - 1][0], c[16][1] - P[P.length - 1][1]); if (d1 < d0) c = c.reverse(); piezas.push(P.concat(c)); cortes.push([b, [P[P.length - 1], ...c, P[0]]]);
    });
    BOCAS.filter(b => !b.esq).forEach(b => { const Y = v => b.sy * v, c = curvo(b, .004, 14), P = [[xs + .026, Y(EY)], [xs + .026, Y(LY)], [-xs - .026, Y(LY)], [-xs - .026, Y(EY)], [-xs, Y(EY)]]; const inv = c[0][0] > c[c.length - 1][0] ? c.slice().reverse() : c; piezas.push(P.concat(inv, [[xs, Y(EY)]])); cortes.push([b, [[-xs, Y(EY)], ...inv, [xs, Y(EY)]]]); });
    [1, -1].forEach(sy => [1, -1].forEach(sx => lados.push([[sx * (xs + .0275), sy * EY], [sx * (xa - .0015), sy * EY], [sx * (xa - .0015), sy * LY], [sx * (xs + .0275), sy * LY]])));
    [1, -1].forEach(sx => { const y = HW - CW + .0685; lados.push([[sx * EX, -y], [sx * LX, -y], [sx * LX, y], [sx * EX, y]]); });
    const orden = p => { let s = 0; p.forEach((q, i) => { const r = p[(i + 1) % p.length]; s += q[0] * r[1] - r[0] * q[1]; }); return s < 0 ? p.slice().reverse() : p; };
    const oxford = material({ color: '#5d626b', f0: '#aab0ba', rug: .11, cepillo: 'marco' }), plata = material({ color: '#7d828b', f0: '#c4c9d1', rug: .09, cepillo: 'marco' });
    pon(juntar(lados.map(p => ({ g: losa(forma(orden(p)), ALTO + .004, 0, .006) }))), oxford); pon(juntar(piezas.map(p => ({ g: losa(forma(orden(p)), ALTO + .008, 0, .006) }))), plata);
    // mirillas (rombos de concha nácar) a cada octavo de la mesa
    const rombo = new T.CylinderGeometry(.0105, .0105, .0016, 4); rombo.rotateY(0); const MI = []; [1, -1].forEach(s => { [1, 2, 3, 5, 6, 7].forEach(k => MI.push([-HL + k * L / 8, s * (EY + A * .5), 0])); [1, 2, 3].forEach(k => MI.push([s * (EX + A * .5), -HW + k * W / 4, 1])); });
    pon(juntar(MI.map(([x, y, g]) => ({ g: rombo, m: mat(x, ALTO + .0042, -y, 0, 0, 0, g ? .62 : 1, 1, g ? 1 : .62) }))), material({ color: '#f3ecdc', f0: .06, rug: .03, k: 1.15 }));
    // boca de cada buchaca: labio de piel negra, aro cromado y el fondo oscuro
    const tubo = (pts, y, r, n = 40) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(([a, b]) => new T.Vector3(a, y, -b))), n, r, 10, false);
    pon(juntar(BOCAS.flatMap(b => [{ g: tubo(b.arco(.0035, -b.fi - .05, b.fi + .05), ALTO + .004, .0088) }])), material({ color: '#16130f', f0: .045, rug: .05 }));
    pon(juntar(BOCAS.flatMap(b => [{ g: tubo(b.arco(.0165, -b.fi - .02, b.fi + .02), ALTO + .0085, .0042) }])), material({ color: '#3b3e43', f0: '#e8ebf0', rug: .012 }));
    const copa = BOCAS.map(b => { const P = [], N = [], V = [], n = 36, H = [[.004, .002], [0, -.006], [-.003, -.03], [-.008, -.09], [-.016, -.15]]; for (let j = 0; j < H.length - 1; j++) for (let i = 0; i < n; i++) { const a0 = i / n * 2 * Math.PI, a1 = (i + 1) / n * 2 * Math.PI, q = (k, a) => { const [x, y] = b.punto(a, H[k][0]); return [x, H[k][1], -y]; }; [q(j, a0), q(j + 1, a0), q(j + 1, a1), q(j, a0), q(j + 1, a1), q(j, a1)].forEach(v => { P.push(...v); N.push(0, 1, 0); V.push(a0 * 6, -v[1] / .15); }); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); return { g }; });
    cortes.forEach(([b, q]) => { const P = [], N = [], V = [], m = q.map(([x, y]) => { const dx = b.x - x, dy = b.y - y, l = Math.hypot(dx, dy); return [x + dx / l * .0012, y + dy / l * .0012]; }); for (let i = 0; i < m.length - 1; i++) [[m[i], -.01], [m[i + 1], -.01], [m[i + 1], ALTO + .0065], [m[i], -.01], [m[i + 1], ALTO + .0065], [m[i], ALTO + .0065]].forEach(([p, h]) => { P.push(p[0], h, -p[1]); N.push(0, 1, 0); V.push(i * .3, .30 - h * 3.2); });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); copa.push({ g }); });
    pon(juntar(copa), new T.ShaderMaterial({ side: T.DoubleSide, uniforms: {}, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 vU; void main(){ float h = clamp(vU.y, 0., 1.); gl_FragColor = vec4(vec3(.060, .046, .034) * pow(1. - h, 3.) * (.8 + .2 * sin(vU.x * 9.)), 1.);${FIN}}` }));
    { const s = new T.Mesh(new T.PlaneGeometry(2 * EX, 2 * EY), new T.MeshBasicMaterial({ color: '#020202' })); s.rotation.x = -Math.PI / 2; s.position.y = -.15; G.add(s); }
    // cuerpo: filo plateado, faldón recto y la base en V que se angosta hasta el piso (estilo moderno)
    const aro = (m, h, y, b) => { const s = rect(LX + m, LY + m, .085 + m), q = rect(LX - .03, LY - .03, .06); s.holes.push(q); return { g: losa(s, h, y, b) }; };
    const filo = material({ color: '#6e727a', f0: '#e6e9ee', rug: .02 }); pon(juntar([aro(.004, .016, .010, .004), aro(.003, .010, -.036, .003)]), filo);
    { const s = rect(LX - .004, LY - .004, .082); s.holes.push(rect(LX - .034, LY - .034, .056)); U.gFaldon = losa(s, .17, -.162, .008); }
    pon(juntar([{ g: U.gFaldon }]), material({ color: '#4a4e56', f0: '#8d929b', rug: .12, cepillo: 'marco', bajo: 1 }));
    const alto = -PISO - .165 - .03, g = new T.BoxGeometry(2, alto, 2, 1, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const ab = p.getY(i) < 0; p.setX(i, p.getX(i) * (ab ? LX * .62 : LX * .97)); p.setZ(i, p.getZ(i) * (ab ? LY * .2 : LY * .95)); } g.translate(0, -.162 - alto / 2, 0);
    pon(suaves(g, .2), material({ color: '#23262b', f0: '#3c4047', rug: .14, cepillo: 'x', bajo: 1 }));
    { const yA = -.182, yB = -.162 - alto * .86, t = .86, za = LY * .95 * .80, V = []; [-1, 1].forEach(sx => { const xa = sx * (LX * (.97 - .35 * .02 / alto) + .003), xb = sx * (LX * (.97 - .35 * t) + .003); V.push(xa, yA, -za, xa, yA, za, xb, yB, 0); }); const gt = new T.BufferGeometry(); gt.setAttribute('position', new T.Float32BufferAttribute(V, 3)); pon(gt, new T.MeshBasicMaterial({ color: lin('#090a0c'), side: T.DoubleSide })); }
    pon(juntar([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ({ g: cilindro(.032, .037, .03, 20), m: mat(a * LX * .56, PISO + .016, b * LY * .15) }))), filo);
    // tira de luz bajo el faldón y su resplandor en la alfombra
    const luz = rect(LX - .012, LY - .012, .075); luz.holes.push(rect(LX - .02, LY - .02, .068)); const gl = new T.ShapeGeometry(luz, 12); gl.rotateX(Math.PI / 2); gl.translate(0, -.1635, 0); G.add(new T.Mesh(gl, new T.MeshBasicMaterial({ color: lin(M.luz).multiplyScalar(1.3), side: T.DoubleSide, toneMapped: false })));
    return G;
  }

  /* =============== BOLAS =============== */
  let geoBola = null;
  function bolas(COLOR, cal) {
    geoBola = geoBola || new T.SphereGeometry(R, 48, 32); const r = {}, colores = new Float32Array(48);
    for (let n = 0; n <= 15; n++) { const c = lin(n ? COLOR[n > 8 ? n - 8 : n] : '#F2EEE0'); if (n > 8) c.lerp(lin('#F2EEE0'), .45); colores.set([c.r, c.g, c.b], n * 3); }
    U.uC.value = colores;
    for (let n = 0; n <= 15; n++) {
      const c = lin(n ? COLOR[n > 8 ? n - 8 : n] : '#F4F0E2'); if (n === 8) c.setRGB(.006, .006, .007);
      const m = new T.Mesh(geoBola, new T.ShaderMaterial({ extensions: { derivatives: true }, defines: Object.assign({ TIPO: n === 0 ? 0 : n > 8 ? 2 : 1 }, cal > 0 ? { ENTRE: 1 } : {}, cal > 1 ? { SOMBRAS: 1 } : {}), uniforms: comp({ uC: U.uC, uCo: { value: c }, uN: { value: n }, uNum: U.uNum, uCam: U.uCam }),
        vertexShader: 'varying vec3 vP, vO, vCen; void main(){ vO = position / ' + f2(R) + '; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vCen = modelMatrix[3].xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
        fragmentShader: LUZ() + `
varying vec3 vP, vO, vCen; uniform vec3 uC[16], uCo; uniform float uN; uniform sampler2D uNum;
void main(){
  vec3 N = normalize(vP - vCen), V = normalize(cameraPosition - vP), o = normalize(vO), marfil = vec3(.80, .755, .62), c;
#if TIPO == 0
  float mx = max(abs(o.x), max(abs(o.y), abs(o.z))), wm = fwidth(mx) + .0004; c = mix(vec3(.84, .81, .72), vec3(.50, .012, .016), smoothstep(.9925 - wm, .9925 + wm, mx));
#else
#if TIPO == 2
  float ay = abs(o.y), wy = fwidth(o.y) * .8 + .002; c = mix(uCo, marfil, smoothstep(.56 - wy, .56 + wy, ay));
#else
  c = uCo;
#endif
  vec2 q = vec2(o.z > 0. ? o.x : -o.x, o.y) / .43; float r = length(q), wr = min(fwidth(r), .2) * .8 + .004, dis = (1. - smoothstep(1. - wr, 1. + wr, r)) * step(.2, abs(o.z));
  c = mix(c, marfil, dis); vec2 tq = clamp(q * .5 / .80 + .5, 0., 1.); tq.y = 1. - tq.y; vec2 cel = vec2(mod(uN, 4.), floor(uN / 4.));
  c = mix(c, vec3(.006), texture2D(uNum, (cel + tq) * .25).a * dis);
#endif
  // luz de la lámpara con la sombra de las demás bolas
  int yo = int(uN + .5); float e = 0., oc = 1.;
  for (int i = 0; i < 4; i++) { float k = float(i); vec3 S = vec3((mod(k, 2.) - .5) * 1.1 * LAM.x, LAM.z, (k < 1.5 ? -1. : 1.) * LAM.y) - vP; float d = dot(S, S), v = 1.; S *= inversesqrt(d); float nl = dot(N, S) * .92 + .08;
#ifdef SOMBRAS
    for (int j = 0; j < 16; j++) if (j != yo && uB[j].w > .5) { vec3 a = uB[j].xyz - vP; float t = dot(a, S); if (t > 0.) { float p = sqrt(max(dot(a, a) - t * t, 0.)); v *= mix(.12, 1., smoothstep(-1., 1., (p - RB) / (.22 * t + .003))); } }
#endif
    e += max(nl, 0.) * max(S.y, 0.) / d * v; }
  e = pow(e * .25 * 2.06, .75);
  for (int j = 0; j < 16; j++) if (j != yo && uB[j].w > .5) { vec3 a = uB[j].xyz - vP; float d2 = dot(a, a); oc *= 1. - clamp(dot(N, a) / sqrt(d2), 0., 1.) * min(RB * RB / d2, 1.) * .9; }
  float ab = .5 - .5 * N.y; vec3 reb = uPano * uLuz * .55 * smoothstep(0., .62, ab) * (1. - .8 * smoothstep(.72, 1., ab));
  vec3 dif = c * (uLuz * e * 1.2 + uAmb * (1. - .5 * ab) + reb * 1.05) * oc;
  // reflejo: otras bolas, el paño, la lámpara y el salón
  vec3 D = reflect(-V, N), rf; float fp = length(fwidth(D)) * .45, nv = max(dot(N, V), 0.), F = .045 + .955 * pow(1. - nv, 5.);
  rf = mundo(vP, D, .004 + fp);
#ifdef ENTRE
  float best = 1e6; vec3 cb = vec3(0.), ce = vec3(0.);
  for (int j = 0; j < 16; j++) if (j != yo && uB[j].w > .5) { vec3 a = uB[j].xyz - vP; float b = dot(a, D), h = b * b - dot(a, a) + RB * RB; if (b > 0. && h > 0.) { float t = b - sqrt(h); if (t < best) { best = t; cb = uC[j]; ce = uB[j].xyz; } } }
  if (best < 1e5) { vec3 Q = vP + D * best, n = (Q - ce) / RB, r2 = reflect(D, n); rf = cb * uLuz * (.14 + .8 * max(n.y, 0.)) + cuarto(Q, r2, .05) * .06; }
#endif
  float lab = F * (1. - .35 * ab);
  gl_FragColor = vec4(dif * (1. - lab) + rf * lab, 1.);${FIN}}` }));
      m.name = 'bola' + n; r[n] = m;
    }
    return r;
  }
  // sombras suaves de las bolas sobre el paño (una figura con 16 cuadros; cada uno calcula solo la de su bola)
  function sombras() {
    const P = [], K = [], I = []; for (let n = 0; n < 16; n++) { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => { P.push(a, 0, b); K.push(n); }); const i = n * 4; I.push(i, i + 2, i + 1, i, i + 3, i + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('cual', new T.Float32BufferAttribute(K, 1)); g.setIndex(I);
    const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: comp({}), transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor,
      vertexShader: LUZ() + 'attribute float cual; varying vec3 vP; varying vec4 vB; void main(){ vec4 b = uB[int(cual + .5)]; vB = b; vec2 e = position.xz * (b.w > .5 ? .115 + b.y * .9 : 0.); vec2 q = b.xz + e; q = clamp(q, -vec2(' + f2(HL + .03) + ', ' + f2(HW + .03) + '), vec2(' + f2(HL + .03) + ', ' + f2(HW + .03) + ')); vP = vec3(q.x, .0012, q.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
      fragmentShader: LUZ() + `varying vec3 vP; varying vec4 vB;
void main(){ vec3 c = vB.xyz - vP; float v = 0., w = 0., d2 = dot(c, c);
  for (int i = 0; i < 8; i++) { vec3 S = foco(i) - vP; float d = dot(S, S); S *= inversesqrt(d); float l = S.y * S.y / d, t = dot(c, S), p = sqrt(max(d2 - t * t, 0.)); v += l * (t > 0. ? smoothstep(-1., 1., (p - RB) / (.21 * t + .002)) : 1.); w += l; }
  float oc = 1. - min(c.y / sqrt(d2) * RB * RB / d2, 1.), m = .8 * v / w + .2 * oc; vec2 r = abs(vP.xz - vB.xz) / (.115 + vB.y * .9); m = mix(m, 1., smoothstep(.75, 1., max(r.x, r.y)));
  gl_FragColor = vec4(vec3(pow(clamp(m, 0., 1.), .62)), 1.); }` }));
    m.frustumCulled = false; m.renderOrder = 1; return m;
  }

  /* =============== TACO =============== */
  const LT = 1.47;
  function taco(Tc) {
    const G = new T.Group(), cuerpo = new T.Group(); G.add(cuerpo); G.cuerpo = cuerpo;
    const w = 2048, h = 64, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), X = m => m / LT * w, az = azar(7);
    const tramo = (a, b, col) => { g.fillStyle = col; g.fillRect(X(a), 0, X(b) - X(a) + 1, h); }, veta = (a, b, n, al) => { for (let i = 0; i < n; i++) { const y = az() * h, x = X(a) + az() * (X(b) - X(a)), l = 60 + az() * 260, o = az() < .5; g.fillStyle = o ? `rgba(0,0,0,${al * az()})` : `rgba(255,240,210,${al * az()})`; g.fillRect(x, y, Math.min(l, X(b) - x), .6 + az() * 1.6); } };
    tramo(0, .009, '#2f66b4'); tramo(.009, .034, '#F6F3EA'); tramo(.034, .712, Tc.vara); if (!/3A3D42/i.test(Tc.vara)) veta(.034, .712, 420, .16); else veta(.034, .712, 500, .1);
    tramo(.712, .7155, '#111'); tramo(.7155, .724, Tc.anillo); tramo(.724, .7275, '#111'); tramo(.7275, 1.082, Tc.mango); veta(.7275, 1.082, 380, .2);
    // puntas incrustadas del mango
    for (let k = 0; k < 4; k++) { const y = (k + .5) * h / 4, x0 = X(1.07), x1 = X(k % 2 ? .80 : .86); [[1, Tc.anillo], [.68, Tc.vara], [.42, Tc.mango]].forEach(([e, col]) => { g.fillStyle = col; g.beginPath(); g.moveTo(x0, y - h * .115 * e); g.lineTo(x1 + (1 - e) * X(.05), y); g.lineTo(x0, y + h * .115 * e); g.fill(); }); }
    tramo(1.076, 1.082, Tc.anillo); tramo(1.082, 1.352, Tc.puno); for (let x = X(1.082); x < X(1.352); x += 3) { g.fillStyle = `rgba(255,255,255,${.05 + .07 * az()})`; g.fillRect(x, 0, 1.2, h); }
    tramo(1.352, 1.358, Tc.anillo); tramo(1.358, 1.44, Tc.mango); veta(1.358, 1.44, 90, .2); tramo(1.44, 1.446, Tc.anillo); tramo(1.446, LT, '#0d0d0d');
    const tx = new T.CanvasTexture(c); tx.anisotropy = 8; tx.wrapT = T.RepeatWrapping;
    const perfil = [[0, 0], [.0034, 0], [.0052, .0012], [.0060, .0035], [.0062, .009], [.0063, .034], [.0066, .2], [.0076, .45], [.0094, .712], [.0099, .72], [.0100, .728], [.0126, 1.082], [.0135, 1.352], [.0142, 1.44], [.0143, 1.446], [.0140, 1.462], [.0118, 1.469], [0, LT]];
    const gt = new T.LatheGeometry(perfil.map(([r, x]) => new T.Vector2(Math.max(r, 1e-5), x)), 28), uv = gt.attributes.uv, po = gt.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, po.getY(i) / LT, uv.getX(i)); gt.rotateZ(Math.PI / 2); gt.computeVertexNormals();
    // la vuelta cierra sin costura: las normales de la primera y la última fila son iguales
    const no = gt.attributes.normal, F = perfil.length; for (let j = 0; j < F; j++) { const a = j, b = 28 * F + j, v = [0, 1, 2].map(k => no.array[a * 3 + k] + no.array[b * 3 + k]), l = Math.hypot(...v) || 1; v.forEach((q, k) => { no.array[a * 3 + k] = no.array[b * 3 + k] = q / l; }); }
    const m = new T.Mesh(gt, material({ mapa: tx, f0: .05, rug: .02 })); cuerpo.add(m);
    G.tira = () => { gt.dispose(); tx.dispose(); m.material.dispose(); };
    return G;
  }
  function sombraTaco() {   // se hace más ancha y más clara donde el taco va más alto
    const g = new T.PlaneGeometry(1, 1, 24, 1); g.rotateX(-Math.PI / 2);
    const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor, uniforms: { uPunta: { value: new T.Vector3() }, uDir: { value: new T.Vector3(1, 0, 0) }, uFin: { value: 1 } },
      vertexShader: `uniform vec3 uPunta, uDir; uniform float uFin; varying float vH, vY, vX; void main(){ float s = position.x + .5; s *= uFin; vec3 a = uPunta + uDir * s; vH = max(a.y, .004); vX = s; vec2 n = normalize(vec2(-uDir.z, uDir.x)); float w = .012 + vH * .75; vY = position.z * 2. * w; vec3 p = vec3(a.x + n.x * vY, .0016, a.z + n.y * vY); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `varying float vH, vY, vX; void main(){ float r = .0075, w = r + vH * .30, a = min(1., r * 1.25 / (r + vH * .22)); float k = exp(-pow(abs(vY) / w, 2.) * 1.6) * a * .72 * smoothstep(0., .01, vX); gl_FragColor = vec4(vec3(1. - k), 1.); }` }));
    m.frustumCulled = false; m.renderOrder = 1; return m;
  }

  /* =============== SALÓN =============== */
  // cada pared: [x, z, giro, ancho]. Anuncio de Bola 8 al centro, escudo de la Sección 80 a un lado y el cuadro en memoria al otro
  const PAREDES = [[0, -FO / 2, 0, AN], [0, FO / 2, Math.PI, AN], [-AN / 2, 0, Math.PI / 2, FO], [AN / 2, 0, -Math.PI / 2, FO]];
  const escX = w => w > 8 ? 1.42 : -1.38, memX = w => w > 8 ? -1.6 : 1.45, luzX = w => w > 8 ? 3.3 : 2.6, CY = PISO + 1.5;
  function salon(M) {
    const G = new T.Group(); G.name = 'salon'; const pon = (g, m, y = 0) => { const x = new T.Mesh(g, m); x.position.y = y; G.add(x); return x; };
    // paredes: piel acolchada con botones arriba, lambrín de madera abajo y la luz de cada cosa colgada
    const gp = juntar(PAREDES.map(([x, z, r, w]) => { const g = new T.PlaneGeometry(w, AL); const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), PISO + AL / 2 + p.getY(i)); return { g, m: mat(x, PISO + AL / 2, z, 0, r, 0) }; }));
    { const t = gp.attributes.tinte; for (let i = 0; i < t.count; i++) { const w = i < 12 ? AN : FO; t.setXYZ(i, escX(w), memX(w), luzX(w)); } }
    const madera = `
vec3 tablero(vec2 p, out vec3 n, out float b){ float an = .9; float x = mod(p.x + an * .5, an) - an * .5; vec2 q = vec2(abs(x) - ${f2(.45 - .075)}, abs(p.y - ${f2(PISO + .53)}) - .30); float d = max(q.x, q.y); vec2 s = q.x > q.y ? vec2(sign(x), 0.) : vec2(0., sign(p.y - ${f2(PISO + .53)}));
  float m = smoothstep(0., .012, d + .03) * (1. - smoothstep(.012, .03, d + .03)) - smoothstep(-.014, 0., d + .03) * (1. - smoothstep(0., .01, d + .03)); n = normalize(vec3(s * m * .9, 1.)); float v = sin(p.y * 90. + sin(p.x * 3.1 + p.y * 7.) * 2.2) * .5 + sin(p.y * 31. + p.x * 1.7) * .5; b = smoothstep(.0, .004, abs(d + .03)); return vec3(.052, .024, .013) * (1. + .22 * v); }`;
    U.paredes = pon(gp, sombreado(`
varying vec3 vC; uniform vec3 uSco;
${madera}
vec3 uno(vec3 n, vec3 v, vec2 p, vec2 l, float alto, vec3 col, float caida, float esp){ vec3 a = vec3(l - p, alto); float d = length(a); a /= d; float h = max(dot(n, normalize(a + v)), 0.); return col * (max(dot(n, a), 0.) + esp * pow(h, 26.)) / (1. + d * d * caida); }
void main(){
  vec3 Nw = normalize(vN), V = normalize(cameraPosition - vP), Tx = normalize(cross(vec3(0., 1., 0.), Nw)); vec3 v = vec3(dot(V, Tx), V.y, dot(V, Nw)), n = vec3(0., 0., 1.), alb; vec2 p = vU; float esp = .55, oc = 1.;
  float fw = max(fwidth(p.x), fwidth(p.y)), yz = ${f2(PISO + .98)};
  if (p.y > yz) {
    vec2 q = vec2(p.x / .25 + p.y / .31, p.x / .25 - p.y / .31), f = fract(q) - .5; float a = 1. - 4. * f.x * f.x, b = 1. - 4. * f.y * f.y, ab = a * b; float k = .55 * pow(ab + .05, -.45); vec2 dq = vec2(-8. * f.x * b, -8. * f.y * a) * k; vec2 g = vec2((dq.x + dq.y) / .25, (dq.x - dq.y) / .31);
    vec2 e = .5 - abs(f); float bo = length(vec2((e.x * sign(f.x) + e.y * sign(f.y)) * .125, (e.x * sign(f.x) - e.y * sign(f.y)) * .155)), fade = 1. - smoothstep(.05, .16, fw * 4.);
    n = normalize(vec3(-g * .021 * fade, 1.)); oc = mix(.72, mix(.34, 1., smoothstep(0., .42, pow(ab, .6))), fade); alb = uParedC;
    if (bo < .0125) { vec2 dd = vec2((e.x * sign(f.x) + e.y * sign(f.y)) * .125, (e.x * sign(f.x) - e.y * sign(f.y)) * .155) / .0125; n = normalize(vec3(-dd * 1.1, 1.)); oc = mix(.8, 1., fade); alb = uParedC * 1.35; esp = 1.1; }
  } else if (p.y > yz - .075) { float h = (p.y - yz + .0375) / .0375; n = normalize(vec3(0., h * .9, 1.)); alb = vec3(.06, .028, .015); esp = .9; if (abs(h) < .17) { alb = vec3(.55, .34, .10); esp = 2.2; } }
  else { float b; alb = tablero(p, n, b); oc = mix(.45, 1., b) * (.55 + .45 * smoothstep(${f2(PISO)}, ${f2(PISO + .3)}, p.y)); esp = .8; if (p.y < ${f2(PISO + .12)}) { float h = (p.y - ${f2(PISO + .06)}) / .06; n = normalize(vec3(0., max(h - .6, 0.) * 1.6, 1.)); alb = vec3(.035, .017, .010); oc = 1.; } }
  float cy = ${f2(CY)}; vec3 c = vec3(0.);
  // anuncio (la orilla más cercana), escudo, lámpara del cuadro, luces cuadradas, luz de la mesa y la cenefa del techo
  vec2 an = clamp(p - vec2(0., cy), vec2(-.56), vec2(.56)); float fu = step(.6, max(abs(p.x), abs(p.y - cy)));
  c += uno(n, v, p, an + vec2(0., cy), .09, vec3(1., .60, .18) * .62, 9., esp) * fu;
  vec2 es = p - vec2(vC.x, cy); vec2 eb = clamp(es, vec2(-.34, -.42), vec2(.34, .46)); c += uno(n, v, p, eb + vec2(vC.x, cy), .10, vec3(1., .86, .62) * .38, 12., esp);
  c += uno(n, v, p, vec2(vC.y, cy + .66), .17, vec3(1., .74, .42) * .55, 9., esp);
  c += uno(n, v, p, vec2(vC.z, ${f2(PISO + 2.38)}), .16, uSco * .62, 4.5, esp) + uno(n, v, p, vec2(-vC.z, ${f2(PISO + 2.38)}), .16, uSco * .62, 4.5, esp);
  c += uno(n, v, p, vec2(clamp(p.x, -1.3, 1.3), 1.05), 2.6, uLuz * 1.35, .55, esp * .7) * smoothstep(1.9, .7, p.y);
  c += uno(n, v, p, vec2(p.x, 2.5), .13, mix(uSco, vec3(1., .8, .55), .5) * .5, 7., esp * .6);
  vec3 col = alb * (c * 1.15 + uAmb * .55) * oc; float esq = min(${f2(AN / 2)} * step(3.6, abs(vC.z * 1.1)) + ${f2(FO / 2)} * step(abs(vC.z * 1.1), 3.6) - abs(p.x), 1.); col *= .55 + .45 * smoothstep(0., .55, esq);
  gl_FragColor = vec4(col, 1.);${FIN}}`, { uSco: U.uSco }, { TINTE: 1 }));
    // piso de duela en espiga, barnizado: refleja los anuncios y la lámpara
    const gpi = new T.PlaneGeometry(AN, FO); gpi.rotateX(-Math.PI / 2); pon(gpi, sombreado(`
uniform sampler2D uTela;
// sombra de la mesa: qué parte de la lámpara tapa
float tapa(vec3 P){ float s = 0.; for (int i = 0; i < 8; i++) { vec3 S = foco(i) - P; vec3 Q = P + S * ((.04 - P.y) / S.y); s += smoothstep(-.10, .10, caja(Q.xz, vec2(${f2(LX)}, ${f2(LY)}), .08)); } return s * .125; }
void main(){
  vec2 p = vP.xz; float an = .085, la = .51; vec2 q = mat2(.7071, -.7071, .7071, .7071) * p; float fila = floor(q.y / an), col; vec2 h;
  // espiga: bloques que se alternan a lo largo y a lo ancho
  float cx = floor(q.x / an), cy = floor(q.y / an), m = mod(cx - cy, 12.); vec2 id; if (m < 6.) { h = vec2(q.x - (cx - m) * an, q.y - cy * an); id = vec2(cx - m, cy); } else { h = vec2(q.y - (cy + m - 11.) * an, q.x - cx * an); h.x = q.y - (cy - (11. - m)) * an; id = vec2(cx, cy - (11. - m)) + 77.; }
  float r = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453), fw = fwidth(q.x) + fwidth(q.y); vec2 b = min(h, vec2(la, an) - h); float ju = mix(smoothstep(0., .0035, min(b.x, b.y)), 1., smoothstep(.02, .06, fw));
  float ve = texture2D(uTela, vec2(h.x * .7 + r * 7., h.y * 6. + r * 3.)).b - .5; vec3 alb = mix(vec3(.052, .026, .014), vec3(.125, .066, .034), r * .8 + ve * .9) * uPisoC * (.35 + .65 * ju);
  vec3 N = normalize(vec3((r - .5) * .012, 1., (fract(r * 7.3) - .5) * .012)), V = normalize(cameraPosition - vP), Rf = reflect(-V, N); float nv = max(dot(N, V), 0.), F = .04 + .7 * pow(1. - nv, 5.);
  float s = tapa(vP), e = irr(vP, N); vec2 d = abs(p) - vec2(${f2(AN / 2)}, ${f2(FO / 2)}); float ori = -max(d.x, d.y);
  vec3 c = alb * (uLuz * tono(e) * s * 2.3 + uAmb * 1.1 * (.35 + .65 * s) + vec3(1., .72, .36) * .22 * exp(-ori * 1.4)) * (.4 + .6 * smoothstep(0., .35, ori)) + cuarto(vP, Rf, .045) * F * ju * (.45 + .55 * s);
  gl_FragColor = vec4(c, 1.);${FIN}}`, { uTela: U.uTela }), PISO);
    // alfombra bajo la mesa
    const gal = new T.PlaneGeometry(5.6, 4); gal.rotateX(-Math.PI / 2); U.alfombra = pon(gal, sombreado(`
uniform sampler2D uMap, uTela; uniform vec3 uTira;
float tapa(vec3 P){ float s = 0.; for (int i = 0; i < 8; i++) { vec3 S = foco(i) - P; vec3 Q = P + S * ((.04 - P.y) / S.y); s += smoothstep(-.10, .10, caja(Q.xz, vec2(${f2(LX)}, ${f2(LY)}), .08)); } return s * .125; }
void main(){ vec3 alb = pow(texture2D(uMap, vU).rgb, vec3(2.2)); float h = texture2D(uTela, vP.xz * 3.1).r + texture2D(uTela, vP.zx * 7.7).r - 1.; alb *= 1. + h * .8; vec3 V = normalize(cameraPosition - vP);
  float s = tapa(vP), e = irr(vP, vec3(0., 1., 0.)), d = caja(vP.xz, vec2(${f2(LX)}, ${f2(LY)}), .08);
  vec3 c = alb * (uLuz * tono(e) * s * 4.2 + uAmb * 7. * (.35 + .65 * s) + uTira * 1.3 * exp(-abs(d) * 3.)) + alb * uLuz * .5 * s * pow(1. - max(V.y, 0.), 3.);
  gl_FragColor = vec4(c, 1.);${FIN}}`, { uMap: { value: texAlfombra(M.alfombra) }, uTela: U.uTela, uTira: U.uSco }), PISO + .006);
    // techo con cenefa de luz escondida
    { const t = new T.Mesh(new T.PlaneGeometry(AN, FO), new T.MeshBasicMaterial({ color: lin('#0a0b0f') })); t.rotation.x = Math.PI / 2; t.position.y = PISO + AL; G.add(t); }
    pon(juntar(PAREDES.map(([x, z, r, w]) => ({ g: new T.BoxGeometry(w, .07, .12), m: mat(x, PISO + AL - .13, z, 0, r, 0).multiply(mat(0, 0, .06)) }))), material({ color: '#141518', f0: .05, rug: .12 }));
    PAREDES.forEach(([x, z, r, w]) => { const t = new T.Mesh(new T.PlaneGeometry(w, .018), new T.MeshBasicMaterial({ color: lin('#ffdba8').multiplyScalar(1.1), toneMapped: false })); t.position.set(x, PISO + AL - .175, z); t.rotation.y = r; t.translateZ(.118); G.add(t); });

    const logo = imagen('billar_logo.webp'), escudo = imagen('billar_escudo.webp'), memoria = imagen('billar_memorial.webp'); memoria.anisotropy = 16;
    const negro = material({ color: '#0e0f12', f0: '#3a3d44', rug: .06 }), laton = material({ color: '#4a3210', f0: '#d9a24a', rug: .05 }), marcoSom = [];
    const neon = new T.MeshBasicMaterial({ color: new T.Color(1.25, .74, .10), toneMapped: false });
    const aroN = (x, y, r, t, n = 96) => { const q = rect(x, y, r).getSpacedPoints(n).slice(0, -1).map(p => new T.Vector3(p.x, p.y, 0)); return new T.TubeGeometry(new T.CatmullRomCurve3(q, true), n * 2, t, 10, true); };
    const gNeon = aroN(.545, .545, .085, .011), gCaja = caja(1.24, 1.24, .07, .018, 3), mLogo = new T.MeshBasicMaterial({ map: logo, toneMapped: false }), gLogo = new T.PlaneGeometry(1.04, 1.04);
    { const s = rect(.52, .52, .07), sg = new T.ShapeGeometry(s, 10), uv = sg.attributes.uv, p = sg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 1.04 + .5, p.getY(i) / 1.04 + .5); gLogo.dispose(); U.gLogo = sg; }
    const mEsc = new T.MeshBasicMaterial({ map: escudo, transparent: true, alphaTest: .04, toneMapped: false }), mMem = new T.MeshBasicMaterial({ map: memoria, toneMapped: false }), foco = new T.MeshBasicMaterial({ color: new T.Color(1.6, 1.6, 1.6), toneMapped: false });
    const oscuros = [], dorados = [], neones = [], focos = [];
    PAREDES.forEach(([x, z, r, w]) => {
      const B = mat(x, CY, z, 0, r, 0), en = (...a) => B.clone().multiply(mat(...a)), cuelga = (o, ...a) => { o.applyMatrix4(en(...a)); G.add(o); return o; };
      // anuncio luminoso con el logo de Bola 8 y su tubo de neón
      oscuros.push({ g: gCaja, m: en(0, 0, .04) }); neones.push({ g: gNeon, m: en(0, 0, .092) }); cuelga(new T.Mesh(U.gLogo, mLogo), 0, 0, .0765);
      cuelga(brillo(2.5, 2.5, '#ffb648', .22, 1.6), 0, 0, .10);
      // escudo luminoso de la Sección 80
      const ew = .82, eh = .82 * 1051 / 800; cuelga(brillo(ew * 1.9, eh * 1.6, '#ffe9c4', .50, 1.5), escX(w), 0, .02); cuelga(new T.Mesh(new T.PlaneGeometry(ew, eh), mEsc), escX(w), 0, .055);
      // cuadro en memoria de José Luis Molina García: la imagen tal cual, con sus proporciones, y su lámpara de latón
      const hm = .8 * 1536 / 1021; oscuros.push({ g: caja(.84, hm + .04, .05, .012), m: en(memX(w), 0, .03) }); cuelga(new T.Mesh(new T.PlaneGeometry(.8, hm), mMem), memX(w), 0, .0565);
      dorados.push({ g: cilindro(.008, .008, .16, 12), m: en(memX(w), .68, .10, Math.PI / 2) }, { g: cilindro(.03, .03, .42, 24), m: en(memX(w), .68, .18, 0, 0, Math.PI / 2) }); focos.push({ g: new T.BoxGeometry(.38, .006, .022), m: en(memX(w), .649, .18) });
      cuelga(brillo(1.6, 1.3, '#ffc477', .20, 1.8), memX(w), .42, .03);
      // luces cuadradas de la pared
      [-1, 1].forEach(s => { const X = s * luzX(w), Y = PISO + 2.38 - CY; oscuros.push({ g: caja(.42, .42, .06, .014), m: en(X, Y, .03) }); const q = new T.Shape(); q.moveTo(-.15, -.15); q.lineTo(.15, -.15); q.lineTo(.15, .15); q.lineTo(-.15, .15); const h = new T.Path(); h.moveTo(-.1, -.1); h.lineTo(-.1, .1); h.lineTo(.1, .1); h.lineTo(.1, -.1); q.holes.push(h); focos.push({ g: new T.ShapeGeometry(q), m: en(X, Y, .0615) }); const b = brillo(1.25, 1.25, M.luz, .42, 1.8); cuelga(b, X, Y, .07); (U.brillos = U.brillos || []).push(b); });
    });
    muebles(oscuros, dorados);
    pon(juntar(oscuros), negro); pon(juntar(dorados), laton); pon(juntar(neones), neon); pon(juntar(focos), foco); void marcoSom;
    lampara(G);
    return G;
  }
  function muebles(oscuros, dorados) {   // taqueras, mesas altas y bancos: van en las esquinas, lejos de los anuncios
    const TAB = [], MET = [], PIEL = [], az = azar(5), L0 = [];
    const taquera = (x, z, r) => { const B = mat(x, PISO, z, 0, r, 0), en = (...a) => B.clone().multiply(mat(...a)); TAB.push({ g: caja(.78, .10, .16, .015), m: en(0, .55, .10), t: '#3a1a0c' }, { g: caja(.78, .07, .11, .015), m: en(0, 1.42, .08), t: '#3a1a0c' }, { g: caja(.84, 1.16, .03, .01), m: en(0, .99, .018), t: '#220e07' });
      for (let k = 0; k < 6; k++) { const X = -.31 + k * .124, c = ['#CFA874', '#C9A36E', '#3A3D42', '#CFA874', '#d8b98a', '#C9A36E'][k], m = ['#5A2E14', '#121212', '#B3121F', '#12355f', '#3b1a0d', '#0f4a2c'][k]; MET.push({ g: cilindro(.0066, .0100, .74, 12), m: en(X, 1.33, .115), t: c }, { g: cilindro(.0100, .0142, .40, 12), m: en(X, .78, .115), t: m }, { g: cilindro(.0064, .0066, .03, 10), m: en(X, 1.713, .115), t: '#F4F1E8' }); dorados.push({ g: cilindro(.0104, .0104, .012, 12), m: en(X, .965, .115) }); } };
    const alta = (x, z) => { const B = mat(x, PISO, z), en = (...a) => B.clone().multiply(mat(...a)); TAB.push({ g: cilindro(.31, .31, .035, 40), m: en(0, 1.05, 0), t: '#4a2412' }); dorados.push({ g: new T.TorusGeometry(.311, .008, 8, 48), m: en(0, 1.05, 0, Math.PI / 2) }); MET.push({ g: cilindro(.028, .028, 1.02, 16), m: en(0, .52, 0), t: '#2a2c30' }, { g: cilindro(.21, .225, .03, 32), m: en(0, .016, 0), t: '#2a2c30' }); L0.push([x, z, .34]); };
    const banco = (x, z) => { const B = mat(x, PISO, z), en = (...a) => B.clone().multiply(mat(...a)); PIEL.push({ g: new T.SphereGeometry(.175, 28, 14, 0, 2 * Math.PI, 0, Math.PI / 2), m: en(0, .755, 0, 0, 0, 0, 1, .42, 1), t: '#4a0f16' }, { g: cilindro(.176, .168, .05, 32), m: en(0, .732, 0), t: '#36090f' }); dorados.push({ g: new T.TorusGeometry(.176, .007, 8, 40), m: en(0, .757, 0, Math.PI / 2) }, { g: new T.TorusGeometry(.15, .009, 8, 40), m: en(0, .26, 0, Math.PI / 2) }); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + .785; MET.push({ g: cilindro(.012, .012, .745, 10), m: en(Math.cos(a) * .135, .36, Math.sin(a) * .135, Math.sin(a) * .085, 0, -Math.cos(a) * -.085), t: '#1d1f23' }); } L0.push([x, z, .2]); };
    taquera(-3.3, -FO / 2, 0); taquera(3.3, FO / 2, Math.PI);
    [[3.72, -2.72], [-3.72, 2.72]].forEach(([x, z]) => { alta(x, z); banco(x - Math.sign(x) * .52, z + Math.sign(z) * .18); banco(x + Math.sign(x) * .1, z - Math.sign(z) * .55); }); banco(3.35, 2.45); banco(-3.35, -2.45);
    const g = (l, o) => { const m = new T.Mesh(juntar(l), material(o)); U.grupo.add(m); return m; };
    U.grupo = U.grupo || new T.Group(); g(TAB, { tinte: 1, f0: .05, rug: .03, k: 1.7 }); g(MET, { tinte: 1, f0: .09, rug: .04, k: 1.8 }); g(PIEL, { tinte: 1, f0: .045, rug: .09, k: 2 });
    { // bolas de adorno sobre la mesa alta y sombras redondas en el piso
      const s = L0.map(([x, z, r]) => { const q = new T.PlaneGeometry(r * 2.9, r * 2.9); q.rotateX(-Math.PI / 2); return { g: q, m: mat(x, PISO + .003, z) }; }); const m = new T.Mesh(juntar(s), new T.MeshBasicMaterial({ map: resplandor(1.1), color: '#000', transparent: true, opacity: .75, depthWrite: false })); m.renderOrder = 1; U.grupo.add(m); void az; void oscuros; }
  }
  function lampara(G) {   // lámpara de torneo: marco rectangular con luz por abajo, colgada del techo
    const L0 = new T.Group(); L0.name = 'lampara'; const s = rect(LAM[0] + .052, LAM[1] + .052, .152); s.holes.push(rect(LAM[0] - .052, LAM[1] - .052, .048));
    const g = losa(s, .05, LAM[2] + .004, .006); L0.add(new T.Mesh(g, material({ color: '#17181b', f0: '#6f747d', rug: .09, cepillo: 'x' })));
    const l = rect(LAM[0] + LAM[3], LAM[1] + LAM[3], .1 + LAM[3]); l.holes.push(rect(LAM[0] - LAM[3], LAM[1] - LAM[3], .1 - LAM[3])); const gl = new T.ShapeGeometry(l, 14); gl.rotateX(Math.PI / 2); gl.translate(0, LAM[2] + .0035, 0);
    const mLuz = new T.MeshBasicMaterial({ color: new T.Color(3, 2.95, 2.85), side: T.DoubleSide, toneMapped: false }); L0.add(new T.Mesh(gl, mLuz));
    const cab = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => { const y0 = LAM[2] + .05, y1 = PISO + AL, x0 = a * LAM[0] * .9, z0 = b * LAM[1], x1 = a * LAM[0] * .8, z1 = 0, v = new T.Vector3(x1 - x0, y1 - y0, z1 - z0), h = v.length(); const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.clone().normalize()); return { g: cilindro(.0035, .0035, h, 6), m: new T.Matrix4().compose(new T.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), q, new T.Vector3(1, 1, 1)) }; });
    L0.add(new T.Mesh(juntar(cab), new T.MeshBasicMaterial({ color: '#17181b' })));
    const h = [-1, 1].map(b => { const m = brillo(2.9, .9, '#fff3dc', .30, 2.2); m.position.set(0, LAM[2], b * LAM[1]); L0.add(m); return m; }); L0.halos = h;
    L0.partes = []; L0.traverse(o => { if (o.material) { L0.partes.push([o.material, o.material.transparent, o.material.opacity]); } });
    G.add(L0); U.lampara = L0;
  }
  function texAlfombra(fondo) {   // orilla dorada con grecas, que se distingue desde la vista de arriba
    const c = document.createElement('canvas'); c.width = 1400; c.height = 1000; const g = c.getContext('2d'); g.fillStyle = fondo; g.fillRect(0, 0, 1400, 1000);
    const banda = (m, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.strokeRect(m, m, 1400 - 2 * m, 1000 - 2 * m); }, rombo = (x, y, r) => { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill(); };
    g.fillStyle = '#121214'; g.fillRect(40, 40, 1320, 920); g.fillStyle = fondo; g.fillRect(110, 110, 1180, 780); banda(14, 5, '#8c6a2c'); banda(40, 6, '#c9a14a'); banda(108, 5, '#c9a14a'); banda(124, 2, '#e5c77a');
    g.fillStyle = '#c9a14a'; for (let x = 74; x < 1340; x += 44) [75, 925].forEach(y => { rombo(x, y, 13); }); for (let y = 118; y < 900; y += 44) [75, 1325].forEach(x => { rombo(x, y, 13); });
    g.fillStyle = '#121214'; for (let x = 74; x < 1340; x += 44) [75, 925].forEach(y => { rombo(x, y, 5); }); for (let y = 118; y < 900; y += 44) [75, 1325].forEach(x => { rombo(x, y, 5); });
    g.strokeStyle = 'rgba(214,170,90,.42)'; g.lineWidth = 3; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(700, 500, 120 + i * 70, 80 + i * 50, 0, 0, 7); g.stroke(); }
    [[200, 200], [1200, 200], [200, 800], [1200, 800]].forEach(([x, y]) => { g.fillStyle = 'rgba(214,170,90,.55)'; rombo(x, y, 50); g.fillStyle = fondo; rombo(x, y, 34); g.fillStyle = 'rgba(214,170,90,.7)'; rombo(x, y, 18); });
    const t = new T.CanvasTexture(c); t.anisotropy = 8; return t;
  }

  /* =============== PARTÍCULAS (tiza, destello de la buchaca y confeti) =============== */
  function particulas() {
    const N = 260, g = new T.BufferGeometry(), P = new Float32Array(N * 3), C = new Float32Array(N * 3), S = new Float32Array(N), O = new Float32Array(N), V = []; P.fill(-99);
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('tinte', new T.BufferAttribute(C, 3)); g.setAttribute('tam', new T.BufferAttribute(S, 1)); g.setAttribute('op', new T.BufferAttribute(O, 1));
    const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uAlto: U.uAlto }, vertexShader: 'attribute vec3 tinte; attribute float tam, op; uniform float uAlto; varying vec3 vC; varying float vO; void main(){ vC = tinte; vO = op; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = op > 0. ? min(tam * uAlto * projectionMatrix[1][1] / -p.z, 90.) : 0.; }', fragmentShader: 'varying vec3 vC; varying float vO; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC, vO * (1. - smoothstep(.35, 1., r))); }' }));
    m.frustumCulled = false; m.renderOrder = 8; let sig = 0, vivas = 0;
    const suelta = (x, y, z, o) => { const i = sig; sig = (sig + 1) % N; const c = new T.Color(o.c); V[i] = { x: o.vx, y: o.vy, z: o.vz, t: 0, d: o.d, o: o.o, g: o.g, f: o.f || 0, s: o.s, s1: o.s1 == null ? o.s : o.s1 }; P.set([x, y, z], i * 3); C.set([c.r, c.g, c.b], i * 3); S[i] = o.s; O[i] = o.o; vivas = Math.max(vivas, 1); };
    return { m, suelta, paso(dt) { if (!vivas) return; vivas = 0; for (let i = 0; i < N; i++) { const v = V[i]; if (!v) continue; v.t += dt; if (v.t >= v.d) { V[i] = null; O[i] = 0; P[i * 3 + 1] = -99; continue; } vivas++; const fr = Math.exp(-v.f * dt); v.x *= fr; v.z *= fr; v.y = v.y * fr - v.g * dt; P[i * 3] += v.x * dt; P[i * 3 + 1] += v.y * dt; P[i * 3 + 2] += v.z * dt; const k = v.t / v.d; O[i] = v.o * (1 - k * k); S[i] = mez(v.s, v.s1, k); } ['position', 'tinte', 'tam', 'op'].forEach(a => { g.attributes[a].needsUpdate = true; }); } };
  }

  /* =============== BOLA EN MANO: aro dorado con flechas alrededor de la blanca y, en el saque, la zona donde se puede poner =============== */
  function mano() {
    const g = new T.Group(), t = { value: 0 }, op = { value: 0 }, zo = { value: 0 }, sh = (v, f, mas) => new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uT: t, uOp: op, uZo: zo }, vertexShader: 'varying vec2 vU; void main(){ vU = ' + v + '; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vU; uniform float uT, uOp, uZo; void main(){ vec3 c = vec3(1., .78, .26); float a = 0.; ' + f + ' gl_FragColor = vec4(c, a); }', ...mas });
    const aro = new T.Mesh(new T.PlaneGeometry(.26, .26).rotateX(-Math.PI / 2), sh('uv * 2. - 1.', `float r = length(vU), k = .5 + .5 * sin(uT * 4.2), R1 = .40 + .035 * k; a = 1. - smoothstep(.026, .05, abs(r - R1)); a = max(a, .34 * (1. - smoothstep(.0, .2, abs(r - R1))));
      vec2 q = abs(vU); if (q.y > q.x) q = q.yx; float x0 = .58 + .05 * k, f2 = min(smoothstep(x0 - .012, x0 + .012, q.x), 1. - smoothstep(-.012, .012, q.y - (x0 + .2 - q.x) * .78)); a = max(a, f2); a *= uOp;`)); aro.renderOrder = 3; aro.position.y = .0022;
    const zx0 = -HL + .004, zx1 = -L / 4, zona = new T.Mesh(new T.PlaneGeometry(zx1 - zx0, W - .008).rotateX(-Math.PI / 2), sh('(uv - vec2(1., .5)) * vec2(' + f2(zx1 - zx0) + ', ' + f2(W - .008) + ')', `float raya = smoothstep(.42, .5, abs(fract((vU.x + vU.y) * 9. - uT * .35) - .5) * 1.0), or = max(1. - smoothstep(.004, .008, -vU.x), 1. - smoothstep(.003, .007, min(-vU.x < ${f2((zx1 - zx0) - .0)} ? ${f2(zx1 - zx0)} + vU.x : 0., ${f2((W - .008) / 2)} - abs(vU.y)))); a = (.10 + .07 * raya + .6 * or) * uZo;`)); zona.renderOrder = 2; zona.position.set((zx0 + zx1) / 2, .0018, 0);
    g.add(aro, zona); g.visible = false;
    return { g, paso(dt, x, y, ver, cocina, sueltala) { t.value += dt; op.value += ((ver ? sueltala ? .5 : 1 : 0) - op.value) * Math.min(1, dt * 9); zo.value += ((ver && cocina ? 1 : 0) - zo.value) * Math.min(1, dt * 6); g.visible = op.value > .01 || zo.value > .01; aro.visible = op.value > .01; zona.visible = zo.value > .01; aro.position.x = x; aro.position.z = -y; } };
  }

  /* =============== TODO JUNTO =============== */
  function crear({ THREE, esc, cal = 2, M, COLOR, POLIS }) {
    T = THREE; for (const k in TX) delete TX[k]; geoBola = null; bajando = [];
    const v3 = c => ({ value: new T.Vector3(c.r, c.g, c.b) });
    U = { uLuz: { value: new T.Color(1, 1, 1) }, uPano: { value: new T.Color() }, uParedC: { value: new T.Color() }, uPisoC: { value: new T.Color(1, 1, 1) }, uAmb: { value: new T.Color() }, uSco: { value: new T.Color() }, uB: { value: new Float32Array(64) }, uC: { value: new Float32Array(48) }, uTela: { value: texTela() }, uNum: { value: texNumeros() }, uLogo: { value: null }, uHayLogo: { value: 0 }, uAlto: { value: 800 }, uCam: { value: 0 } }; void v3;
    U.uLogo.value = imagen('billar_logo.webp', () => { U.uHayLogo.value = 1; });
    U.grupo = new T.Group(); esc.add(U.grupo);
    const colores = m => { const l = lin(m.luz).lerp(new T.Color(1, .95, .86), .62); U.uLuz.value.copy(l); U.uPano.value.copy(lin(m.pano)).lerp(new T.Color(1, 1, 1), .035).multiplyScalar(1.32); U.uParedC.value.copy(lin(m.pared)).multiplyScalar(1.9); U.uPisoC.value.copy(new T.Color(1, 1, 1)); U.uAmb.value.copy(lin(m.luz)).multiplyScalar(.085); U.uSco.value.copy(lin(m.luz)); };
    colores(M); const S = salon(M); esc.add(S);
    let me = mesa(M, POLIS); esc.add(me); const B = bolas(COLOR, cal); Object.values(B).forEach(b => esc.add(b)); const so = sombras(); esc.add(so); const sT = sombraTaco(); sT.visible = false; esc.add(sT); const pa = particulas(); esc.add(pa.m); const ma = mano(); esc.add(ma.g);
    // destello que se abre en la buchaca cuando cae una bola
    const aros = BOCAS.map(b => { const r = new T.Mesh(new T.RingGeometry(.82, 1, 48), new T.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, side: T.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.set(b.x, ALTO + .02, -b.y); r.visible = false; r.renderOrder = 7; r.t = 9; esc.add(r); return r; });
    const tirar = g => { esc.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); };
    const dir = new T.Vector3(), pun = new T.Vector3();
    return {
      listas: Promise.all(bajando), bolas: B, U, BOCAS, PAREDES, escX, memX, CY, LAM, part: pa,
      mesa(m) { colores(m); tirar(me); me = mesa(m, POLIS); esc.add(me); U.alfombra.material.uniforms.uMap.value.dispose(); U.alfombra.material.uniforms.uMap.value = texAlfombra(m.alfombra); (U.brillos || []).forEach(b => b.material.color.copy(lin(m.luz))); },
      taco(t) { return taco(t); }, mano: ma.paso,
      calidad(c) { Object.values(B).forEach(b => { const d = b.material.defines; if (c < 2) delete d.SOMBRAS; if (c < 1) delete d.ENTRE; b.material.needsUpdate = true; }); },
      destello(k, color) { const r = aros[k]; r.t = 0; r.visible = true; r.material.color.copy(lin(color || '#ffc42e')); const b = BOCAS[k]; for (let i = 0; i < 14; i++) { const a = suerte() * 6.283, v = .12 + suerte() * .3; pa.suelta(b.x, ALTO + .01, -b.y, { vx: Math.cos(a) * v, vy: .25 + suerte() * .5, vz: Math.sin(a) * v, c: i % 3 ? '#ffd84a' : '#ffffff', s: .010, s1: .002, d: .5 + suerte() * .35, o: .95, g: 1.1, f: 1.5 }); } },
      tiza(p, a, f) { for (let i = 0; i < 16; i++) { const g = a + (suerte() - .5) * 2.2, v = (.05 + suerte() * .25) * (.5 + f); pa.suelta(p.x - Math.cos(a) * R, p.y + (suerte() - .2) * .01, p.z + Math.sin(a) * R, { vx: -Math.cos(g) * v * .6, vy: .04 + suerte() * .14, vz: Math.sin(g) * v * .6, c: '#7fb2ea', s: .006, s1: .03 + suerte() * .02, d: .55 + suerte() * .4, o: .34, g: -.02, f: 3.2 }); } },
      confeti() { const col = ['#ffd84a', '#ff5a5f', '#4ecbff', '#7CFF6B', '#ff9df0', '#ffffff']; for (let i = 0; i < 150; i++) pa.suelta((suerte() - .5) * 2.4, 1 + suerte() * .6, (suerte() - .5) * 1.3, { vx: (suerte() - .5) * .5, vy: .2 + suerte() * .5, vz: (suerte() - .5) * .5, c: col[i % 6], s: .013 + suerte() * .008, d: 2.4 + suerte() * 1.2, o: 1, g: .55, f: .9 }); },
      // por cuadro: lugar de las bolas para sombras y reflejos, sombra del taco, lámpara que se esfuma vista desde arriba
      paso(dt, cam, tc, alto) {
        const u = U.uB.value; for (let n = 0; n < 16; n++) { const b = B[n], p = b.position; u[n * 4] = p.x; u[n * 4 + 1] = p.y; u[n * 4 + 2] = p.z; u[n * 4 + 3] = b.visible && p.y > .012 ? 1 : 0; }
        U.uAlto.value = alto; const la = U.lampara, k = clamp((LAM[2] + .22 - cam.position.y) / .18, 0, 1); la.visible = k > .01; la.partes.forEach(([m, tr, op]) => { if (m.type === 'ShaderMaterial') return; m.transparent = tr || k < 1; m.opacity = op * k; }); la.children[0].visible = k > .6; la.halos.forEach(h => h.lookAt(cam.position));
        sT.visible = !!(tc && tc.visible); if (sT.visible) { tc.updateMatrixWorld(true); pun.setFromMatrixPosition(tc.matrixWorld); dir.set(-1, 0, 0).transformDirection(tc.matrixWorld); const q = sT.material.uniforms; q.uPunta.value.copy(pun); q.uDir.value.copy(dir); const lx = dir.x > 0 ? (HL + .01 - pun.x) / dir.x : dir.x < 0 ? (-HL - .01 - pun.x) / dir.x : 9, lz = dir.z > 0 ? (HW + .01 - pun.z) / dir.z : dir.z < 0 ? (-HW - .01 - pun.z) / dir.z : 9; q.uFin.value = clamp(Math.min(lx, lz), .01, LT); }
        aros.forEach(r => { if (!r.visible) return; r.t += dt; const k2 = r.t / .7; if (k2 >= 1) { r.visible = false; return; } r.scale.setScalar(.055 + .12 * (1 - Math.pow(1 - k2, 3))); r.material.opacity = .9 * (1 - k2); }); pa.paso(dt);
      }
    };
  }
  return { crear };
})();

/* ================= Bola 8 · billar en 3D de la Sección 80 =================
   Hecho aquí desde cero: mesa, bolas, tacos, física, reglas de Bola 8, sonidos y música (sin archivos de otros juegos).
   Usa three.js (three.min.js, licencia MIT). Medidas reales de una mesa de 9 pies: 2.54 × 1.27 m, bolas de 57.15 mm.
   Física: cada bola se desliza o rueda sobre el paño (fricción de deslizamiento y de rodamiento), con efecto arriba/abajo
   (corrido y retroceso) y efecto de lado; choques entre bolas y contra bandas con pérdida de energía.
   Partidas en línea: se pasan los tiros por la hoja de la Sección 80 (pestaña «Billar (app)»), sin datos personales. */
(() => {
  'use strict';
  const ALM = 's80_billar';
  const L = 2.54, W = 1.27, HL = L / 2, HW = W / 2, R = 0.028575;
  const GR = 9.81, MU_S = 0.2, MU_R = 0.011, E_B = 0.95, E_C = 0.78, DT = 1 / 900;
  const CW = 0.085, SW = 0.068, D = 0.09;            // boca de buchaca de esquina (sobre cada banda), media boca de la de en medio, ancho de banda
  const BUCH = [[HL + 0.025, HW + 0.025, 0.06], [-HL - 0.025, HW + 0.025, 0.06], [HL + 0.025, -HW - 0.025, 0.06], [-HL - 0.025, -HW - 0.025, 0.06], [0, HW + 0.045, 0.056], [0, -HW - 0.045, 0.056]];
  const NOMBRE_BUCH = ['esquina de arriba a la derecha', 'esquina de arriba a la izquierda', 'esquina de abajo a la derecha', 'esquina de abajo a la izquierda', 'en medio de arriba', 'en medio de abajo'];
  const COLOR = { 1: '#F4C20D', 2: '#1747C6', 3: '#D3211F', 4: '#5A2A8C', 5: '#F07A12', 6: '#12823E', 7: '#7B1C1C', 8: '#141414' };
  const TACOS = [
    { id: 'clasico', nombre: 'Clásico', vara: '#CFA874', mango: '#5A2E14', anillo: '#EFEFEF', puno: '#1E1E1E' },
    { id: 'ebano', nombre: 'Ébano y oro', vara: '#C9A36E', mango: '#121212', anillo: '#D9A520', puno: '#2A2A2A' },
    { id: 'carbono', nombre: 'Carbono rojo', vara: '#3A3D42', mango: '#B3121F', anillo: '#C9CCD1', puno: '#111111' }];
  const MESAS = [
    { id: 'azul', nombre: 'Azul torneo', pano: '#1F5FA6', madera: '#1B1B1F', piso: '#0d1016', pared: '#2b303b', luz: '#cfe0ff', alfombra: '#1b2236' },
    { id: 'verde', nombre: 'Verde clásico', pano: '#1E7C3C', madera: '#5B3216', piso: '#120c08', pared: '#2d322c', luz: '#fff0d0', alfombra: '#1f2a1f' },
    { id: 'vino', nombre: 'Vino', pano: '#7A1F2E', madera: '#A0703C', piso: '#140a08', pared: '#362b2c', luz: '#ffe6cc', alfombra: '#3a1418' }];
  const RIVAL = 'El Jaguar';   // nombre de la máquina en Solitario
  const esLisa = n => n >= 1 && n <= 7, esRayada = n => n >= 9 && n <= 15;
  const deGrupo = (n, g) => g === 'lisas' ? esLisa(n) : g === 'rayadas' ? esRayada(n) : false;
  const NG = { lisas: 'lisas (1 a 7)', rayadas: 'rayadas (9 a 15)' };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const leer = () => { try { return JSON.parse(localStorage.getItem(ALM) || '{}') || {}; } catch (e) { return {}; } };
  const guardar = o => { try { localStorage.setItem(ALM, JSON.stringify(o)); } catch (e) {} };

  /* ---------- bandas: cada una es un trapecio (orilla de juego, dos quijadas hacia la buchaca y el fondo) ---------- */
  function bandas() {
    const P = [];
    [1, -1].forEach(sy => {   // largas (arriba y abajo), dos por lado
      const y0 = sy * HW, y1 = sy * (HW + D);
      P.push([[SW, y0], [HL - CW, y0], [HL - CW + 0.07, y1], [SW + 0.012, y1]]);
      P.push([[-SW, y0], [-HL + CW, y0], [-HL + CW - 0.07, y1], [-SW - 0.012, y1]]);
    });
    [1, -1].forEach(sx => {   // cortas (cabecera y pie)
      const x0 = sx * HL, x1 = sx * (HL + D);
      P.push([[x0, -HW + CW], [x0, HW - CW], [x1, HW - CW + 0.07], [x1, -HW + CW - 0.07]]);
    });
    return P;
  }
  const POLIS = bandas();
  const SEGS = POLIS.flatMap(p => [[p[0], p[1]], [p[0], p[3]], [p[1], p[2]]]);

  /* ---------- estado de una partida ---------- */
  function acomodar() {   // triángulo en el punto de pie, la 8 al centro, una lisa y una rayada en las esquinas de atrás
    const lis = [1, 2, 3, 4, 5, 6, 7], ray = [9, 10, 11, 12, 13, 14, 15];
    const mezclar = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    mezclar(lis); mezclar(ray);
    const cA = lis.pop(), cB = ray.pop(), resto = mezclar([...lis, ...ray]);
    const B = [{ n: 0, x: -L / 4, y: 0 }];
    const dx = 2 * R * Math.cos(Math.PI / 6) + 0.0002;
    for (let k = 0; k < 5; k++) for (let i = 0; i <= k; i++) {
      let n;
      if (k === 2 && i === 1) n = 8; else if (k === 4 && i === 0) n = Math.random() < .5 ? cA : cB; else if (k === 4 && i === 4) n = B.some(b => b.n === cA) ? cB : (B.some(b => b.n === cB) ? cA : cB); else n = resto.pop();
      B.push({ n, x: L / 4 + k * dx + (Math.random() - .5) * 0.0003, y: (i - k / 2) * (2 * R + 0.0002) + (Math.random() - .5) * 0.0003 });
    }
    // revisa que no falte ni sobre ninguna (por las esquinas)
    const tiene = new Set(B.map(b => b.n)); [cA, cB].forEach(n => { if (!tiene.has(n)) { const b = B.find(x => x.n !== 0 && x.n !== 8 && B.filter(y => y.n === x.n).length > 1); if (b) b.n = n; } });
    return B.map(b => ({ ...b, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, fuera: false }));
  }
  function nuevoEstado(nombres) {
    return { bolas: acomodar(), turno: 0, grupos: [null, null], abierta: true, saque: true, enMano: 'cocina', fin: null, nombres, llamada: null, n: 0, msg: `${nombres[0]} abre la mesa. Coloca la bola blanca detrás de la línea y tira.` };
  }

  /* =============== FÍSICA =============== */
  const bolaN = (S, n) => S.bolas.find(b => b.n === n);
  function pasoFisica(S, log, son) {
    const B = S.bolas, vivas = B.filter(b => !b.fuera);
    for (const b of vivas) {
      if (b.z > 0 || b.vz) {   // en el aire (salto): gravedad y bote en el paño, sin fricción
        b.vz -= GR * DT; b.z = (b.z || 0) + b.vz * DT;
        if (b.z <= 0) { b.z = 0; if (b.vz < -0.3) { son && son('bote', -b.vz); b.vz = -b.vz * 0.42; b.vx *= 0.92; b.vy *= 0.92; } else b.vz = 0; }
        b.x += b.vx * DT; b.y += b.vy * DT; continue;
      }
      const ux = b.vx - R * b.wy, uy = b.vy + R * b.wx, u = Math.hypot(ux, uy);
      if (u > 0.008) {   // se desliza: la fricción frena el deslizamiento y cambia el giro
        const fx = -MU_S * GR * ux / u, fy = -MU_S * GR * uy / u, k = 5 / (2 * R);
        b.vx += fx * DT; b.vy += fy * DT; b.wx += k * fy * DT; b.wy -= k * fx * DT;
        const ux2 = b.vx - R * b.wy, uy2 = b.vy + R * b.wx;
        if (ux2 * ux + uy2 * uy < 0) { b.wy = b.vx / R; b.wx = -b.vy / R; }
      } else {   // rueda
        const s = Math.hypot(b.vx, b.vy);
        if (s > 0) { const s2 = Math.max(0, s - MU_R * GR * DT); b.vx *= s2 / s; b.vy *= s2 / s; }
        b.wy = b.vx / R; b.wx = -b.vy / R;
      }
      if (b.wz) { const d = 9 * DT; b.wz = Math.abs(b.wz) <= d ? 0 : b.wz - Math.sign(b.wz) * d; }
      if (Math.hypot(b.vx, b.vy) < 0.004 && Math.abs(R * b.wx) + Math.abs(R * b.wy) < 0.006) { b.vx = b.vy = b.wx = b.wy = 0; }
      b.x += b.vx * DT; b.y += b.vy * DT;
    }
    // choques entre bolas
    for (let i = 0; i < vivas.length; i++) for (let j = i + 1; j < vivas.length; j++) {
      const a = vivas[i], c = vivas[j], dx = c.x - a.x, dy = c.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 >= 4 * R * R || d2 === 0) continue;
      if (Math.abs((a.z || 0) - (c.z || 0)) > 1.7 * R) continue;   // una pasa por encima de la otra (salto)
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = (2 * R - d) / 2;
      a.x -= nx * ov; a.y -= ny * ov; c.x += nx * ov; c.y += ny * ov;
      const rel = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
      if (rel <= 0) continue;
      const J = (1 + E_B) / 2 * rel;
      a.vx -= J * nx; a.vy -= J * ny; c.vx += J * nx; c.vy += J * ny;
      if (log) { if (a.n === 0 && log.primera == null) log.primera = c.n; else if (c.n === 0 && log.primera == null) log.primera = a.n; }
      son && son('choque', rel);
    }
    // bandas y quijadas
    for (const b of vivas) {
      for (const [p, q] of SEGS) {
        const ex = q[0] - p[0], ey = q[1] - p[1], t = clamp(((b.x - p[0]) * ex + (b.y - p[1]) * ey) / (ex * ex + ey * ey), 0, 1);
        const cx = p[0] + ex * t, cy = p[1] + ey * t, dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
        if (d >= R || d === 0) continue;
        const nx = dx / d, ny = dy / d; b.x = cx + nx * R; b.y = cy + ny * R;
        const vn = b.vx * nx + b.vy * ny;
        if (vn >= 0) continue;
        b.vx -= (1 + E_C) * vn * nx; b.vy -= (1 + E_C) * vn * ny;
        const tx = -ny, ty = nx; b.vx += tx * b.wz * R * 0.22; b.vy += ty * b.wz * R * 0.22; b.wz *= 0.5;   // efecto de lado al pegar en la banda
        b.wx *= 0.6; b.wy *= 0.6;
        if (log && log.primera != null) log.banda = true;
        son && son('banda', -vn);
      }
      // buchacas
      for (let k = 0; k < BUCH.length; k++) {
        const [px, py, pr] = BUCH[k];
        if ((b.z || 0) < R && Math.hypot(b.x - px, b.y - py) < pr || Math.abs(b.x) > HL + 0.12 || Math.abs(b.y) > HW + 0.12) {
          const kk = Math.abs(b.x) > HL + 0.12 || Math.abs(b.y) > HW + 0.12 ? cercana(b) : k;
          b.fuera = true; b.cae = { k: kk, t: 0, x0: b.x, y0: b.y }; b.vx = b.vy = b.wx = b.wy = b.wz = 0;
          if (log) log.metidas.push({ n: b.n, k: kk });
          son && son('buchaca', 1);
          break;
        }
      }
    }
  }
  const cercana = b => BUCH.reduce((m, p, k) => Math.hypot(b.x - p[0], b.y - p[1]) < Math.hypot(b.x - BUCH[m][0], b.y - BUCH[m][1]) ? k : m, 0);
  const enMovimiento = S => S.bolas.some(b => !b.fuera && (b.vx || b.vy || b.z > 0 || b.vz || Math.abs(b.wx) > 0.05 || Math.abs(b.wy) > 0.05));

  // golpe del taco: velocidad en la dirección del tiro; a (lado) y bb (arriba/abajo) en fracción del radio
  // golpe del taco con inclinación (e, en radianes): con el taco levantado la blanca SALTA, y con efecto de lado hace CURVA (massé)
  function golpear(S, ang, pot, a, bb, e = 0) {
    const c = bolaN(S, 0), V = 0.35 + Math.pow(pot, 1.2) * 8.6, dx = Math.cos(ang), dy = Math.sin(ang);
    const ka = a * 0.5 * R, kb = bb * 0.5 * R, k = 5 * V / (2 * R * R), ce = Math.cos(e), se = Math.sin(e);
    const Vh = e > 0.2 ? V * ce * 0.85 : V;
    c.vx = Vh * dx; c.vy = Vh * dy; c.z = 0; c.vz = e > 0.2 ? V * se * 0.17 : 0;   // el taco empuja la bola contra el paño y rebota hacia arriba
    c.wx = -dy * k * kb; c.wy = dx * k * kb; c.wz = -k * ka * ce;
    const wpar = k * ka * se * 1.4; c.wx += dx * wpar; c.wy += dy * wpar;   // giro inclinado: la fricción la va curveando hacia el lado del efecto
    return V;
  }

  /* =============== REGLAS DE BOLA 8 =============== */
  const quedan = (S, g) => S.bolas.filter(b => !b.fuera && deGrupo(b.n, g)).length;
  const vaPorLa8 = (S, j) => !!S.grupos[j] && quedan(S, S.grupos[j]) === 0;
  function evaluar(S, log) {
    const p = S.turno, o = 1 - p, N = S.nombres, g = S.grupos[p], ocho0 = log.ocho0, abierta0 = S.abierta, saque = S.saque;
    const met = log.metidas.map(m => m.n), blanca = met.includes(0), ocho = log.metidas.find(m => m.n === 8);
    let falta = null;
    if (blanca) falta = 'metió la bola blanca';
    else if (log.primera == null) falta = 'no tocó ninguna bola';
    else if (!abierta0 && !ocho0 && !deGrupo(log.primera, g)) falta = log.primera === 8 ? 'tocó primero la bola 8' : 'tocó primero una bola del contrario';
    else if (!abierta0 && ocho0 && log.primera !== 8) falta = 'debía tocar primero la bola 8';
    else if (abierta0 && !saque && log.primera === 8) falta = 'con la mesa abierta tocó primero la bola 8';
    else if (!met.length && !log.banda) falta = 'ninguna bola tocó banda después del golpe';
    S.llamada = null;
    if (ocho) {
      if (saque) {   // la 8 en el saque: se vuelve a poner en el punto de pie
        const b8 = bolaN(S, 8); b8.fuera = false; b8.cae = null; ponerLibre(S, b8, L / 4, 0);
        S.msg = `La 8 entró en el saque y regresa a la mesa. `;
      } else {
        const bien = ocho0 && !falta && log.llamada === ocho.k;
        S.fin = bien ? { gana: p, motivo: `${N[p]} metió la bola 8 en la buchaca que pidió.` }
          : { gana: o, motivo: !ocho0 ? `${N[p]} metió la bola 8 antes de terminar sus bolas.` : falta ? `${N[p]} metió la 8 pero ${falta}.` : `${N[p]} metió la 8 en otra buchaca.` };
        S.saque = false; S.enMano = null; S.msg = S.fin.motivo; return S;
      }
    } else S.msg = '';
    // asignación de grupos: la primera bola que mete con la mesa abierta (después del saque)
    let asignado = null;
    if (abierta0 && !saque && !falta) { const m = log.metidas.find(m => esLisa(m.n) || esRayada(m.n)); if (m) { asignado = esLisa(m.n) ? 'lisas' : 'rayadas'; S.grupos[p] = asignado; S.grupos[o] = asignado === 'lisas' ? 'rayadas' : 'lisas'; S.abierta = false; } }
    const propias = log.metidas.filter(m => m.n !== 0 && m.n !== 8 && (abierta0 || deGrupo(m.n, g) || asignado));
    S.saque = false;
    if (falta) {
      if (blanca) { const c = bolaN(S, 0); c.fuera = false; c.cae = null; ponerLibre(S, c, -L / 4, 0); }
      S.turno = o; S.enMano = saque && blanca ? 'cocina' : 'mesa';
      S.msg += `Falta: ${N[p]} ${falta}. Bola en mano para ${N[o]}.`;
    } else if (propias.length) {
      S.enMano = null;
      S.msg += asignado ? `${N[p]} juega con ${NG[asignado]}. Sigue tirando.` : `${N[p]} metió ${propias.length === 1 ? 'la ' + propias[0].n : propias.length + ' bolas'}. Sigue tirando.`;
    } else { S.turno = o; S.enMano = null; S.msg += `Turno de ${N[o]}.`; }
    if (!S.fin && vaPorLa8(S, S.turno)) S.msg += ` ${N[S.turno]} va por la bola 8: elige la buchaca.`;
    return S;
  }
  function ponerLibre(S, b, x, y) {   // pone la bola en ese lugar o el más cercano hacia atrás que esté libre
    for (let i = 0; i < 200; i++) { const xx = x - i * 0.005; if (!S.bolas.some(o => o !== b && !o.fuera && Math.hypot(o.x - xx, o.y - y) < 2 * R + 0.001)) { b.x = xx; b.y = y; return; } }
    b.x = x; b.y = y;
  }
  const libre = (S, x, y, b) => Math.abs(x) <= HL - R && Math.abs(y) <= HW - R && !S.bolas.some(o => o !== b && !o.fuera && Math.hypot(o.x - x, o.y - y) < 2 * R + 0.0005);

  /* =============== SONIDO Y MÚSICA (sintetizados aquí) =============== */
  const Audio = (() => {
    let ctx = null, sal = null, musG = null, ruido = null, prog = null, sig = 0, paso = 0;
    const act = () => { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); sal = ctx.createGain(); sal.gain.value = 0.9; sal.connect(ctx.destination); musG = ctx.createGain(); musG.gain.value = 0; musG.connect(sal); const n = ctx.sampleRate; ruido = ctx.createBuffer(1, n, n); const d = ruido.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } catch (e) { ctx = null; } } if (ctx && ctx.state === 'suspended') ctx.resume(); return ctx; };
    const tono = (f, t, dur, vol, tipo = 'sine', dest = sal, ataque = 0.002) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = tipo; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02); return o; };
    const sopla = (t, dur, vol, fc, q = 1, tipo = 'bandpass', dest = sal) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = ruido; f.type = tipo; f.frequency.value = fc; f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02); };
    let ult = {};
    function efecto(k, fuerza) {
      if (!ctx || !Audio.son) return; const t = ctx.currentTime; if (ult[k] && t - ult[k] < 0.018) return; ult[k] = t;
      const v = clamp(fuerza / 4, 0.03, 1);
      if (k === 'choque') { tono(2600 + Math.random() * 500, t, 0.05, 0.35 * v); tono(1350, t, 0.035, 0.18 * v, 'triangle'); sopla(t, 0.03, 0.25 * v, 4000, 0.8); }
      else if (k === 'banda') { sopla(t, 0.09, 0.35 * v, 260, 0.7, 'lowpass'); tono(110, t, 0.08, 0.2 * v); }
      else if (k === 'bote') { tono(180, t, 0.07, 0.3 * v); sopla(t, 0.05, 0.25 * v, 900, 0.8, 'lowpass'); }
      else if (k === 'buchaca') { tono(140, t, 0.18, 0.4, 'sine'); sopla(t + 0.03, 0.22, 0.18, 900, 1.2); tono(95, t + 0.12, 0.25, 0.25); }
      else if (k === 'taco') { tono(1700, t, 0.03, 0.4 * v, 'triangle'); sopla(t, 0.035, 0.35 * v, 2500, 0.9); tono(420, t, 0.05, 0.15 * v); }
      else if (k === 'gana') { [523, 659, 784, 1046].forEach((f, i) => tono(f, t + i * 0.12, 0.5, 0.18, 'triangle')); }
      else if (k === 'falta') { tono(220, t, 0.25, 0.18, 'square'); tono(165, t + 0.18, 0.3, 0.16, 'square'); }
    }
    // música de fondo de Bola 8 (bola8_musica.mp3), suave y en bucle; pasa por el mezclador para que el volumen bajo también se respete en iPhone
    let pista = null, fuente = null;
    function musica(on) {
      if (!act()) return;
      if (!pista) { pista = new window.Audio('bola8_musica.mp3'); pista.loop = true; pista.preload = 'auto'; pista.setAttribute('playsinline', ''); try { fuente = ctx.createMediaElementSource(pista); fuente.connect(musG); } catch (e) { pista.volume = 0.2; } }
      if (on) { musG.gain.cancelScheduledValues(ctx.currentTime); musG.gain.setTargetAtTime(0.08, ctx.currentTime, 0.6); const p = pista.play(); if (p && p.catch) p.catch(() => {}); prog = 1; }
      else if (prog) { prog = null; musG.gain.setTargetAtTime(0, ctx.currentTime, 0.2); setTimeout(() => { if (!prog && pista) pista.pause(); }, 700); }
    }
    document.addEventListener('visibilitychange', () => { if (!pista) return; if (document.hidden) pista.pause(); else if (prog) { const p = pista.play(); if (p && p.catch) p.catch(() => {}); } });
    return { act, efecto, musica, son: true };
  })();

  /* =============== EN LÍNEA (por la hoja de la Sección 80) =============== */
  const Red = {
    api: null,
    async pedir(o) { if (!this.api) return null; const r = await this.api(o); return r && !r.error ? r : (r && r.error ? r : null); }
  };

  /* =============== EL JUEGO =============== */
  let vista = null, THREE = null, ren = null, esc = null, cam = null, cajaCanvas = null, reloj = 0, bucle = 0;
  let S = null, cfg = null, modo = 'menu', ang = 0, angObj = 0, pot = 0, efA = 0, efB = 0, efE = 0, camModo = 'tercera', log = null, acum = 0, tiroT = 0, tiroInfo = null;
  let malla = {}, taco = null, guia = null, aros = [], mesaG = null, online = null, encuesta = 0, opciones = null;
  const $ = s => vista.querySelector(s);

  const soltar3D = () => { cancelAnimationFrame(bucle); if (ren) { try { ren.dispose(); ren.forceContextLoss(); } catch (e) {} ren = null; } };
  async function abrir(caja, opts) {
    soltar3D(); opciones = opts || {}; const carga = opciones.carga || (async () => {}), listo = opciones.listo || (() => {}); Red.api = opciones.api || null; intro = null; camPos.p = null; S = null; online = null;
    vista = caja; THREE = window.THREE;
    cfg = Object.assign({ n1: opciones.nombre || 'Jugador 1', n2: 'Jugador 2', taco: 'clasico', mesa: 'azul', son: true, mus: true, gan: 0, jug: 0 }, leer().cfg || {});
    if (!cfg.azul) { cfg.azul = 1; cfg.mesa = 'azul'; }   // la mesa azul es la predeterminada (una vez, también para quien ya tenía otra)
    if (!MESAS.some(m => m.id === cfg.mesa)) cfg.mesa = 'azul';   // quien tenía el paño gris (ya no existe) pasa al azul
    Audio.son = cfg.son;
    if (!document.getElementById('bil-css') && window.S80BillarCss) { const e = document.createElement('style'); e.id = 'bil-css'; e.textContent = window.S80BillarCss; document.head.append(e); }
    caja.innerHTML = plantilla();
    cajaCanvas = $('.bil-lienzo');
    try { iniciar3D(); } catch (e) { console.error('billar', e && e.message, e && e.stack && e.stack.split('\n')[1]); caja.innerHTML = '<div class="bil-error"><div>Este teléfono no puede mostrar el billar en 3D.<br><br><button type="button" class="bil-grande"><span>Volver</span></button></div></div>'; caja.querySelector('button').addEventListener('click', () => opciones.cerrar && opciones.cerrar()); listo(); return; }
    enlazar();
    menu(); $('.bil-menu').hidden = true;
    if (cfg.mus) { Audio.act(); Audio.musica(true); vista.addEventListener('pointerdown', () => { if (cfg.mus) Audio.musica(true); }, { once: true }); }   // la música empieza con la entrada (o al primer toque)
    // antes de empezar se bajan las imágenes y se preparan los materiales, para que la entrada no se trabe
    await carga(0.7); await Promise.race([Promise.all([sal.listas, document.fonts && document.fonts.load ? document.fonts.load("400 20px 'Russo One'").catch(() => 0) : 0]), new Promise(ok => setTimeout(ok, 4000))]);   // con su letra, para que los botones no cambien de tamaño ya abiertos
    if (vista !== caja || !caja.isConnected || !ren) return;
    intro = opciones.unir ? null : { t: 0 }; camara(0); cam.updateMatrixWorld(); sal.paso(0, cam, taco, ren.domElement.height); ren.compile(esc, cam); ren.render(esc, cam);
    await carga(1); if (vista !== caja || !caja.isConnected || !ren) return;
    if (intro) {   // entrada con paneo; tocar la pantalla lo adelanta
      $('.bil-saltar').hidden = false; cajaCanvas.addEventListener('pointerdown', terminarIntro, { once: true });
    } else { $('.bil-menu').hidden = false; setTimeout(() => panelRed(), 300); }
    listo(); cancelAnimationFrame(bucle); reloj = performance.now(); bucle = requestAnimationFrame(cuadro);
  }

  /* ---------- dibujos de los botones ---------- */
  const svg = (d, t = 24, mas = '') => `<svg viewBox="0 0 24 24" width="${t}" height="${t}" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${mas}>${d}</svg>`;
  const IC = {
    pausa: svg('<path d="M8.5 6v12M15.5 6v12" stroke-width="3.6"/>', 24), atras: svg('<path d="M14.5 5 8 12l6.5 7" stroke-width="3"/>', 24),
    son: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'), sonNo: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5"/>'),
    mus: svg('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.6" fill="currentColor"/><circle cx="16.5" cy="16" r="2.6" fill="currentColor"/>'), musNo: svg('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.6"/><circle cx="16.5" cy="16" r="2.6"/><path d="M3.5 3.5l17 17"/>'),
    ayuda: svg('<path d="M8.6 9a3.5 3.5 0 1 1 5 3.1c-1.1.6-1.6 1.2-1.6 2.4" stroke-width="2.6"/><circle cx="12" cy="18.4" r="1.1" fill="currentColor"/>'),
    arriba: svg('<rect x="6.5" y="3.5" width="11" height="17" rx="2"/><path d="M6.5 12h1.6M15.9 12h1.6"/><circle cx="12" cy="9" r="1.5" fill="currentColor"/>', 23), tres: svg('<path d="M3.5 17.5 7.5 9h9l4 8.5z"/><path d="M12 9V4.5"/><circle cx="12" cy="13.6" r="1.4" fill="currentColor"/>', 23),
    izq: svg('<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4.2 3.6v4.2h4.3"/>', 23), der: svg('<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5"/><path d="M19.8 3.6v4.2h-4.3"/>', 23),
    copa: '<svg viewBox="0 0 96 96" aria-hidden="true"><defs><linearGradient id="bcO" x1="0" x2="1"><stop offset="0" stop-color="#B8740E"/><stop offset=".3" stop-color="#FFE490"/><stop offset=".62" stop-color="#F2B52F"/><stop offset="1" stop-color="#A4640A"/></linearGradient></defs><path d="M24 20C8 18 8 46 30 47M72 20c16-2 16 26-6 27" fill="none" stroke="url(#bcO)" stroke-width="7"/><path d="M22 12h52c0 26-6 44-26 46C28 56 22 38 22 12z" fill="url(#bcO)"/><path d="M42 56h12l2 16H40z" fill="#C98512"/><rect x="28" y="72" width="40" height="13" rx="4" fill="url(#bcO)"/><path d="M29 17c1 15 4 25 10 31" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="32" r="13" fill="#141414"/><circle cx="50" cy="32" r="7" fill="#F7F4EA"/><path d="M50 27.6a2.3 2.3 0 0 1 1.2 4.2 2.6 2.6 0 1 1-2.4 0A2.3 2.3 0 0 1 50 27.6z" fill="#141414"/></svg>',
    jaguar: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 15C5 6 12 4 17 9M40 15c3-9-4-11-9-6" fill="#D98B22"/><path d="M10 13c-1-4 2-5 5-2M38 13c1-4-2-5-5-2" fill="#3a1f0c"/><path d="M24 6c11 0 17 8 17 17 0 10-7 19-17 19S7 33 7 23C7 14 13 6 24 6z" fill="#F2AE3A"/><path d="M24 24c7 0 11 4 11 9 0 6-5 9-11 9s-11-3-11-9c0-5 4-9 11-9z" fill="#FFF0CF"/><g fill="#2b1608"><path d="M10.5 21.5c2-3.5 7-3.5 9.5.4-2.5 2.6-7.4 2.700-9.500-.4zM37.500 21.500c-2-3.500-7-3.500-9.500.4 2.500 2.600 7.400 2.700 9.500-.4z"/><path d="M20 29.500c0-2 8-2 8 0 0 2-2.500 3.700-4 4.200-1.500-.5-4-2.200-4-4.200z"/><ellipse cx="24" cy="10.500" rx="1.700" ry="2.400"/><ellipse cx="18" cy="12.500" rx="1.700" ry="2" transform="rotate(-25 18 12.500)"/><ellipse cx="30" cy="12.500" rx="1.700" ry="2" transform="rotate(25 30 12.500)"/><ellipse cx="24" cy="16" rx="1.300" ry="1.800"/><ellipse cx="10.500" cy="27.500" rx="1.300" ry="2"/><ellipse cx="37.500" cy="27.500" rx="1.300" ry="2"/><ellipse cx="12.500" cy="32.500" rx="1.100" ry="1.500"/><ellipse cx="35.500" cy="32.500" rx="1.100" ry="1.500"/></g><circle cx="15.400" cy="21.600" r="1.900" fill="#C8F04A"/><circle cx="32.600" cy="21.600" r="1.900" fill="#C8F04A"/><path d="M24 33.500v2.500m0 0c-1.500 2.200-4.500 2.200-5.800.6M24 36c1.500 2.200 4.500 2.200 5.800.6" fill="none" stroke="#2b1608" stroke-width="1.400" stroke-linecap="round"/></svg>'
  };
  function plantilla() {
    const sw = (lista, k, tipo) => lista.map(x => `<button type="button" class="bil-op${cfg[k] === x.id ? ' on' : ''}" data-${tipo}="${x.id}"><i style="background:${tipo === 'taco' ? `linear-gradient(90deg,#3f78c6 0 2%,#F6F2E6 2% 6%,${x.vara} 6% 55%,${x.anillo} 55% 58%,${x.mango} 58% 90%,${x.puno} 90%)` : `linear-gradient(90deg,#8a8f98 0 9%,${x.pano} 9% 91%,#8a8f98 91%)`}"></i><span>${x.nombre}</span></button>`).join('');
    const jug = j => `<div class="bil-jug" data-j="${j}"><i class="bil-cara"></i><b></b><div class="bil-mini"></div><span class="bil-gr"></span></div>`;
    return `<canvas class="bil-lienzo"></canvas><div class="bil-velo"></div><div class="bil-saltar" hidden>Toca la pantalla para entrar</div>
    <div class="bil-hud" hidden>
      <div class="bil-arriba"><button type="button" class="bil-btn bil-salir" aria-label="Pausa y menú">${IC.pausa}</button>${jug(0)}${jug(1)}</div>
      <div class="bil-msg" aria-live="polite"></div>
      <button type="button" class="bil-zoom" hidden></button>
      <div class="bil-cae" aria-live="polite"></div>
      <div class="bil-fuerza" aria-label="Fuerza del golpe: arrastra hacia abajo y suelta"><div class="bil-fz-txt">Fuerza</div><div class="bil-fz-barra"><i></i><div class="bil-fz-taco"></div></div></div>
      <div class="bil-der">
        <div class="bil-grados" hidden></div>
        <button type="button" class="bil-btn bil-efecto" aria-label="Efecto"><i></i></button>
        <button type="button" class="bil-btn bil-vista" aria-label="Cambiar vista"></button>
        <button type="button" class="bil-btn bil-fino" data-f="1" aria-label="Apuntar a la izquierda">${IC.izq}</button>
        <button type="button" class="bil-btn bil-fino" data-f="-1" aria-label="Apuntar a la derecha">${IC.der}</button>
      </div>
    </div>
    <div class="bil-capa bil-menu" hidden>
      <div class="bil-mtop"><button type="button" class="bil-btn bil-ic bil-x" aria-label="Salir del billar">${IC.atras}</button></div>
      <div class="bil-pmenu">
        <div class="bil-aviso-inv" hidden></div>
        <div class="bil-elige bil-el-m"><span>Mesa</span><div class="bil-ops">${sw(MESAS, 'mesa', 'mesa')}</div></div>
        <div class="bil-elige bil-el-t"><span>Taco</span><div class="bil-ops">${sw(TACOS, 'taco', 'taco')}</div></div>
        <div class="bil-campo"><span>Tú</span><input type="text" maxlength="14" class="bil-n1" aria-label="Tu nombre"><button type="button" class="bil-btn bil-ic bil-tog" data-t="son"></button><button type="button" class="bil-btn bil-ic bil-tog" data-t="mus"></button><button type="button" class="bil-btn bil-ic bil-ver-reglas" aria-label="Reglas">${IC.ayuda}</button></div>
        <div class="bil-botones">
          <button type="button" class="bil-grande verde bil-continuar" hidden><span>Continuar partida</span></button>
          <button type="button" class="bil-grande verde bil-volver-red" hidden></button>
          <button type="button" class="bil-grande" data-m="solo"><span>Jugar vs. El Jaguar</span></button>
          <button type="button" class="bil-grande azul" data-m="red"><span>Jugar con un compañero</span></button>
        </div>
        <p class="bil-rec"></p>
      </div>
    </div>
    <div class="bil-capa bil-reglas-capa" hidden><div class="bil-panel bil-reglas"><h3>Reglas de Bola 8</h3><ul>
          <li>Se abre con la blanca detrás de la línea de cabecera. Si en el saque entra la 8, regresa a su punto.</li>
          <li>La mesa está abierta hasta que alguien mete una bola después del saque: ese jugador se queda con las lisas (1-7) o las rayadas (9-15).</li>
          <li>Sigues tirando mientras metas bolas de tu grupo sin cometer falta.</li>
          <li>Falta: meter la blanca, no tocar ninguna bola, tocar primero una bola que no es tuya, o que ninguna bola toque banda ni entre. Tu rival tiene bola en mano en toda la mesa.</li>
          <li>Cuando terminas tus 7 bolas vas por la 8: debes elegir la buchaca. Gana quien la mete ahí sin falta.</li>
          <li>Pierdes si metes la 8 antes de tiempo, en otra buchaca o con falta.</li></ul>
          <button type="button" class="bil-grande bil-cerrar-reglas"><span>Entendido</span></button></div></div>
    <div class="bil-capa bil-sala" hidden><div class="bil-panel bil-red"><h3 class="bil-sala-t">Jugar en línea</h3>
      <div class="bil-retos"></div>
      <div class="bil-amigos"></div>
      <div class="bil-nuevo"><input class="bil-ibm-in" inputmode="numeric" maxlength="5" placeholder="Su número IBM" aria-label="IBM de tu compañero"><button type="button" class="bil-grande azul bil-retar"><span>Retar</span></button></div>
      <p class="bil-sala-m"></p>
      <div class="bil-botones"><button type="button" class="bil-grande gris bil-sala-no">Cerrar</button></div></div></div>
    <div class="bil-capa bil-pausa" hidden><div class="bil-panel"><h3>Pausa</h3><div class="bil-botones">
      <button type="button" class="bil-grande verde" data-p="seguir"><span>Seguir jugando</span></button>
      <div class="bil-fila bil-sonidos"><button type="button" class="bil-tog" data-t="son"></button><button type="button" class="bil-tog" data-t="mus"></button></div>
      <button type="button" class="bil-grande gris" data-p="menu"><span>Dejar la partida</span></button>
      <button type="button" class="bil-grande gris" data-p="salir"><span>Salir del billar</span></button></div></div></div>
    <div class="bil-capa bil-spin" hidden><div class="bil-panel"><h3>Efecto</h3><p class="bil-ayuda">Toca dónde le pega el taco a la blanca: arriba corre, abajo regresa, a los lados abre en la banda.</p><div class="bil-bola-grande"><i></i><div class="bil-lupa" hidden><div class="bil-lupa-in"><i></i></div><b></b></div></div><div class="bil-incl">Inclinación del taco: <b>0°</b><div class="bil-incl-barra" role="slider" aria-label="Inclinación del taco" aria-valuemin="0" aria-valuemax="60" aria-valuenow="0" tabindex="0"><i class="bil-incl-relleno"></i><i class="bil-incl-perilla"></i></div><small>Desliza para levantar el taco: la blanca salta; con efecto de lado hace curva.</small></div><div class="bil-fila" style="margin-top:14px"><button type="button" class="bil-grande b2 gris" data-s="centro"><span>Al centro</span></button><button type="button" class="bil-grande b2" data-s="listo"><span>Listo</span></button></div></div></div>
    <div class="bil-capa bil-fin" hidden><div class="bil-panel"><div class="bil-copa">${IC.copa}</div><h3 class="bil-fin-t"></h3><p class="bil-fin-m"></p><div class="bil-botones"><button type="button" class="bil-grande" data-f="otra"><span>Revancha</span></button><button type="button" class="bil-grande gris" data-f="menu"><span>Menú</span></button></div></div></div>`;
  }

  /* ---------- escena: la mesa, las bolas y el salón se arman en salon.js ---------- */
  const v3 = (x, y, h = R) => new THREE.Vector3(x, h, -y);   // física (x, y) → escena (x, altura, -y)
  const mesaElegida = () => MESAS.find(m => m.id === cfg.mesa) || MESAS[0];
  let sal = null, cal = 2;   // cal: 2 = todo, 1 = sin sombra de una bola sobre otra, 0 = sin reflejos entre bolas
  function iniciar3D() {
    malla = {}; taco = null; guia = null; aros = [];
    ren = new THREE.WebGLRenderer({ canvas: cajaCanvas, antialias: true, powerPreference: 'high-performance' });
    cal = adivinaCalidad(); pr = prTope(); ren.setPixelRatio(pr);   // resolución que se ajusta sola si el equipo se traba
    ren.outputEncoding = THREE.sRGBEncoding; ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1;
    esc = new THREE.Scene(); esc.background = new THREE.Color(FRANJA);
    cam = new THREE.PerspectiveCamera(50, 1, 0.03, 26); cam.position.set(-2.2, 1.4, 0); cam.lookAt(0, 0, 0);
    sal = window.S80Salon.crear({ THREE, esc, cal, M: mesaElegida(), COLOR, POLIS }); malla.bolas = sal.bolas;
    if (!cajaCanvas.__gl) { cajaCanvas.__gl = true;   // si el teléfono le quita la tarjeta gráfica a la app (pasa al volver de otra), la escena se arma de nuevo
      cajaCanvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(bucle); });
      cajaCanvas.addEventListener('webglcontextrestored', () => { if (!vista || !vista.isConnected || !ren) return; try { iniciar3D(); if (S) hud(); camPos.p = null; cancelAnimationFrame(bucle); reloj = performance.now(); bucle = requestAnimationFrame(cuadro); } catch (e) { console.error(e); } });
    }
    Object.values(malla.bolas).forEach(m => { m.rotation.set((Math.random() - .5) * 1.1, Math.random() * 6.28, (Math.random() - .5) * .5); });
    construirTaco();
    // guía de tiro
    guia = new THREE.Group();
    // guía gruesa (cintas planas sobre el paño, con sombra oscura para que se vea en cualquier color de mesa)
    const cinta = (color, op, ancho, map) => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, map: map || null, transparent: true, opacity: op, depthWrite: false, toneMapped: false })); m.ancho = ancho; m.renderOrder = 3; return m; };
    // franja translúcida con flechas que apuntan hacia donde va la bola
    const flechas = () => { const cd = document.createElement('canvas'); cd.width = 128; cd.height = 128; const gd = cd.getContext('2d');
      gd.fillStyle = 'rgba(255,255,255,.3)'; gd.fillRect(0, 0, 128, 128); gd.fillStyle = 'rgba(255,255,255,.95)';
      gd.beginPath(); gd.moveTo(84, 64); gd.lineTo(44, 24); gd.lineTo(44, 44); gd.lineTo(64, 64); gd.lineTo(44, 84); gd.lineTo(44, 104); gd.closePath(); gd.fill();
      const t = new THREE.CanvasTexture(cd); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
    const fl1 = flechas(), fl2 = flechas();
    guia.sombra = cinta('#000000', 0.18, 2 * R * 0.95); guia.linea = cinta('#ffffff', 0.9, 2 * R * 0.8, fl1); guia.linea.raya = fl1;
    guia.obj = cinta('#ffe066', 0.95, 2 * R * 0.8, fl2); guia.obj.raya = fl2; guia.blan = cinta('#38c8ff', 1, 0.011); guia.rebote = cinta('#ffffff', 1, 0.011);
    // orilla oscura bajo las líneas de seguimiento para que se distingan también en el paño gris
    const orilla = (m, k, op) => { const o = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: op, depthWrite: false, toneMapped: false })); o.scale.z = k; o.position.y = -0.0004; o.renderOrder = 2; m.add(o); };
    orilla(guia.blan, 2.4, 0.6); orilla(guia.rebote, 2.4, 0.6); orilla(guia.obj, 1.35, 0.45); orilla(guia.linea, 1.25, 0.3);
    guia.fant = new THREE.Mesh(new THREE.RingGeometry(R * 0.86, R * 1.06, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); guia.fant.rotation.x = -Math.PI / 2; guia.fant.renderOrder = 4;
    guia.punto = new THREE.Mesh(new THREE.CircleGeometry(R * 0.32, 24), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false })); guia.punto.rotation.x = -Math.PI / 2; guia.punto.renderOrder = 4;
    guia.add(guia.sombra, guia.linea, guia.obj, guia.blan, guia.rebote, guia.fant, guia.punto); esc.add(guia); colorGuia();
    // compás alrededor de la blanca: marcas cada 5° y números cada 45°, con la flecha del taco atrás de la bola
    { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), cx = 256, r0 = 196, r1 = 244;
      g.lineCap = 'round';
      for (let a = 0; a < 360; a += 5) { const t = a * Math.PI / 180, l = a % 45 === 0 ? 34 : a % 15 === 0 ? 22 : 12; g.strokeStyle = a % 45 === 0 ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.6)'; g.lineWidth = a % 45 === 0 ? 5 : 3; g.beginPath(); g.moveTo(cx + Math.cos(t) * r1, cx - Math.sin(t) * r1); g.lineTo(cx + Math.cos(t) * (r1 - l), cx - Math.sin(t) * (r1 - l)); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cx, r1, 0, 7); g.stroke();
      const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
      guia.compas = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.85 }));
      guia.compas.rotation.x = -Math.PI / 2; guia.compas.renderOrder = 2;
      const fl = new THREE.Shape(); fl.moveTo(0, 0); fl.lineTo(-0.028, 0.011); fl.lineTo(-0.028, -0.011); fl.closePath();
      guia.flecha = new THREE.Mesh(new THREE.ShapeGeometry(fl), new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, depthWrite: false, toneMapped: false })); guia.flecha.rotation.x = -Math.PI / 2; guia.flecha.renderOrder = 4;
      esc.add(guia.compas, guia.flecha); }
    // aros de las buchacas (para pedir la 8)
    BUCH.forEach((p, k) => { const a = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.068, 32), new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false })); a.rotation.x = -Math.PI / 2; a.position.copy(v3(p[0], p[1], 0.05)); a.renderOrder = 5; a.visible = false; esc.add(a); aros.push(a); });
    lineal(guia); lineal(guia.compas); lineal(guia.flecha); aros.forEach(lineal); colorGuia();
    medir();
  }
  function colorGuia() {   // en paño claro (gris) la guía va oscura; en paño oscuro va clara
    if (!guia) return; const c = new THREE.Color(mesaElegida().pano), claro = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b > 0.5;
    const col = (m, k) => m.material.color.set(k).convertSRGBToLinear(), pon = (m, k, borde, opB) => { col(m, k); m.children.forEach(o => { col(o, borde); if (opB != null) o.material.opacity = opB; }); };
    pon(guia.linea, claro ? '#10141a' : '#ffffff', '#000000', claro ? 0 : 0.3); pon(guia.obj, claro ? '#ff5a00' : '#ffe066', '#000000', claro ? 0.55 : 0.45); guia.linea.material.opacity = guia.obj.material.opacity = claro ? 1 : 0.95; guia.sombra.material.opacity = claro ? 0.08 : 0.18;
    pon(guia.blan, claro ? '#0b63ce' : '#38c8ff', claro ? '#ffffff' : '#000000'); pon(guia.rebote, claro ? '#1d2229' : '#ffffff', claro ? '#ffffff' : '#000000');
    guia.punto.material.color.set(claro ? '#1d2229' : '#ffffff'); guia.fantBase = claro ? '#1d2229' : '#ffffff'; guia.fant.material.color.set(guia.fantBase);
  }
  function construirMesa() { sal.mesa(mesaElegida()); colorGuia(); }   // cambia el paño y el salón combina con él
  function construirTaco() {
    if (taco) { esc.remove(taco); taco.tira(); }
    taco = sal.taco(TACOS.find(t => t.id === cfg.taco) || TACOS[0]); esc.add(taco);
  }
  // los colores escritos aquí son sRGB: se pasan a lineal una sola vez para que se vean como deben (no deslavados)
  function lineal(raiz) { raiz.traverse(o => { const m = o.material; if (!m || m.__lin) return; m.__lin = true; if (m.color && !m.map) m.color.convertSRGBToLinear(); }); }
  const medida = { w: 0, h: 0 }, FRANJA = '#05070b';   // color de la orilla de arriba: el mismo de la franja de la hora en iPhone
  let pr = 1, prT = 0, prN = 0, prMin = 1, lentos = 0, sonda = null, sondeo = -1e9;
  function adivinaCalidad() {   // con qué calidad empieza según el teléfono (la misma preferencia de los otros juegos en 3D)
    let g = '', c = 'auto', li = 0; try { const p = JSON.parse(localStorage.getItem('s80_j3d') || '{}'); c = p.cal || 'auto'; li = p.ligero || 0; } catch (e) {}
    if (c === 'alta') return 2; if (c === 'media') return 1; if (c === 'baja' || Date.now() - li < 2592e5) return 0;   // li: hace menos de 3 días el teléfono cerró la app al abrir un juego
    try { const x = ren.getContext(), e = x.getExtension('WEBGL_debug_renderer_info'); g = e ? String(x.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; } catch (e) {}
    const mem = navigator.deviceMemory || 8;
    if (/swiftshader|llvmpipe|software|mali-4|mali-t|adreno \(tm\) [34]|powervr sgx|vivante|videocore/i.test(g) || mem <= 2) return 0;
    return /adreno \(tm\) 5|adreno \(tm\) 6[01]|mali-g5|mali-g3|powervr/i.test(g) || mem <= 4 ? 1 : 2;
  }
  function prTope() { const w = innerWidth, h = innerHeight, tope = [1.1, 1.6, 2.5][cal], max = [7e5, 1.5e6, 3e6][cal]; return Math.max(0.8, Math.min(window.devicePixelRatio || 1, tope, Math.sqrt(max / (w * h)))); }
  /* cada ~1 s: si los cuadros tardan, baja la resolución; si aun así va lento, quita reflejos. Con el ahorro de batería el iPhone solo deja 30 cuadros por segundo
     (S80Ritmo): eso no es lentitud. Si aparece a media partida se comprueba dejando de pintar 9 cuadros: si siguen saliendo 30, el límite es del teléfono. */
  function ajustarCalidad(dt) {
    if (dt > 0.25) { prT = prN = 0; sonda = null; return; }   // volvió de otra app o se cargó algo: no cuenta
    if (sonda) { sonda.push(dt * 1000); if (sonda.length < 9) return; const s = sonda.slice(2).sort((a, b) => a - b)[3]; sonda = null; sondeo = performance.now(); if (s > 30.5 && s < 36.5) window.S80Ritmo = 33.3; }
    prT += dt; prN++; if (prT < 1) return;
    const ms = prT / prN * 1000; prT = prN = 0;
    if (!window.S80Ritmo && ms > 30 && ms < 37 && performance.now() - sondeo > 2e4) { sonda = []; return; }
    if (ms > (window.S80Ritmo ? 42 : 22)) { lentos++; if (pr > prMin) { pr = Math.max(prMin, pr * (ms > 32 ? 0.75 : 0.87)); ren.setPixelRatio(pr); medir(); } else if (lentos > 2 && cal > 0) { cal--; lentos = 0; sal.calidad(cal); } else if (prMin > 0.7 && lentos > 4) prMin = 0.7; }
    else lentos = Math.max(0, lentos - 1);
  }
  function medir() {
    if (!ren || !vista) return;
    const w = cajaCanvas.clientWidth || vista.clientWidth || innerWidth, h = cajaCanvas.clientHeight || vista.clientHeight || innerHeight; medida.w = cajaCanvas.clientWidth; medida.h = cajaCanvas.clientHeight;
    ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); ENC = {};
    if (intro) intro.curva = null;
  }

  /* ---------- predicción de la guía ---------- */
  function trazar(S, ox, oy, a) {
    const dx = Math.cos(a), dy = Math.sin(a); let best = { t: 4, tipo: null };
    S.bolas.forEach(b => { if (b.n === 0 || b.fuera) return; const fx = ox - b.x, fy = oy - b.y, B = fx * dx + fy * dy, C = fx * fx + fy * fy - 4 * R * R, dis = B * B - C; if (dis < 0) return; const t = -B - Math.sqrt(dis); if (t > 0 && t < best.t) best = { t, tipo: 'bola', b }; });
    SEGS.forEach(([p, q]) => {   // cápsula de radio R alrededor de cada orilla
      const ex = q[0] - p[0], ey = q[1] - p[1], le = Math.hypot(ex, ey), nx = -ey / le, ny = ex / le;
      [1, -1].forEach(s => { const ax = p[0] + nx * R * s, ay = p[1] + ny * R * s, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) return; const t = ((ax - ox) * ey - (ay - oy) * ex) / den, u = ((ax - ox) * dy - (ay - oy) * dx) / den; if (t > 0 && u >= 0 && u <= 1 && t < best.t) best = { t, tipo: 'banda', n: [nx * s, ny * s] }; });
      [p, q].forEach(c => { const fx = ox - c[0], fy = oy - c[1], B = fx * dx + fy * dy, C = fx * fx + fy * fy - R * R, dis = B * B - C; if (dis < 0) return; const t = -B - Math.sqrt(dis); if (t > 0 && t < best.t) best = { t, tipo: 'banda', n: [(ox + dx * t - c[0]) / R, (oy + dy * t - c[1]) / R] }; });
    });
    return best;
  }
  function tender(m, ax, ay, bx, by, h) {   // pone una cinta de A a B
    const l = Math.hypot(bx - ax, by - ay) || 0.001; m.position.copy(v3((ax + bx) / 2, (ay + by) / 2, h)); m.rotation.y = Math.atan2(by - ay, bx - ax); m.scale.set(l, 1, m.ancho);
  }
  function pintarGuia() {
    { const c0 = S && bolaN(S, 0), ver = modo === 'apuntar' && c0 && !c0.fuera && miTurno();   // compás y grados del tiro
      guia.compas.visible = guia.flecha.visible = !!ver;
      if (ver) { guia.compas.position.copy(v3(c0.x, c0.y, 0.003)); const bx = c0.x - Math.cos(ang) * 0.172, by = c0.y - Math.sin(ang) * 0.172; guia.flecha.position.copy(v3(bx, by, 0.004)); guia.flecha.rotation.set(-Math.PI / 2, 0, ang); }
      const gr = vista.querySelector('.bil-grados'); if (gr) { gr.hidden = !ver; if (ver) gr.textContent = (((ang * 180 / Math.PI) % 360 + 360) % 360).toFixed(1) + '°'; } }
    const c = S && bolaN(S, 0), ver = modo === 'apuntar' && c && !c.fuera && miTurno();
    guia.visible = !!ver; if (!ver) return;
    const tr = trazar(S, c.x, c.y, ang), dx = Math.cos(ang), dy = Math.sin(ang), hx = c.x + dx * tr.t, hy = c.y + dy * tr.t, h = 0.004;
    tender(guia.sombra, c.x + dx * R, c.y + dy * R, hx, hy, h * 0.8); tender(guia.linea, c.x + dx * R, c.y + dy * R, hx, hy, h);
    guia.linea.raya.repeat.x = Math.max(1, Math.hypot(hx - c.x, hy - c.y) / (2 * R * 0.8));
    guia.fant.position.copy(v3(hx, hy, h)); guia.fant.visible = true; guia.punto.position.copy(v3(hx, hy, h + 0.0005));
    if (tr.tipo === 'bola') {
      const b = tr.b, nx = (b.x - hx) / (2 * R), ny = (b.y - hy) / (2 * R), largo = 0.35;
      guia.obj.visible = true; tender(guia.obj, b.x + nx * R, b.y + ny * R, b.x + nx * largo, b.y + ny * largo, h); guia.obj.raya.repeat.x = Math.max(1, (largo - R) / (2 * R * 0.8));
      const dot = dx * nx + dy * ny, tx = dx - dot * nx, ty = dy - dot * ny, tl = Math.hypot(tx, ty) || 1;
      guia.blan.visible = tl > 0.05; tender(guia.blan, hx, hy, hx + tx / tl * 0.2, hy + ty / tl * 0.2, h);
      const ilegal = S.grupos[S.turno] && (vaPorLa8(S, S.turno) ? b.n !== 8 : !deGrupo(b.n, S.grupos[S.turno])) || (S.abierta && !S.saque && b.n === 8);
      guia.fant.material.color.set(ilegal ? '#ff5a5a' : (guia.fantBase || '#ffffff'));
    } else { guia.obj.visible = false; guia.blan.visible = false; guia.fant.material.color.set(guia.fantBase || '#ffffff'); }
    // si apunta a la banda: línea de continuación con el rebote (ángulo de salida igual al de entrada)
    guia.rebote.visible = false;
    if (tr.tipo === 'banda' && tr.n) {
      const [nx, ny] = tr.n, dot = dx * nx + dy * ny, rx = dx - 2 * dot * nx, ry = dy - 2 * dot * ny, ar = Math.atan2(ry, rx);
      const t2 = trazar(S, hx + rx * 0.0005, hy + ry * 0.0005, ar), l2 = Math.min(t2.t, 0.9);
      guia.rebote.visible = true; tender(guia.rebote, hx, hy, hx + rx * l2, hy + ry * l2, h);
    }
  }

  /* ---------- cámara ---------- */
  const camPos = { p: null, t: null, u: null, lado: null, tiro: null };
  // acerca la cámara en una dirección hasta que la mesa llena el hueco libre de la pantalla (x0, y0, x1, y1 en −1 a 1)
  let ENC = {}, camT = null;
  function encuadre(nombre, az, el, P, q) {
    if (ENC[nombre]) return ENC[nombre];
    const c = camT = camT || new THREE.PerspectiveCamera(); c.fov = cam.fov; c.aspect = cam.aspect; c.near = 0.03; c.far = 60; c.updateProjectionMatrix();
    const T = new THREE.Vector3(), v = new THREE.Vector3(), dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), der = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az)), ade = new THREE.Vector3(-Math.sin(az), 0, -Math.cos(az)), ta = Math.tan(cam.fov * Math.PI / 360); let d = 3;
    for (let i = 0; i < 24; i++) {
      c.position.copy(T).addScaledVector(dir, d); c.up.set(0, 1, 0); c.lookAt(T); c.updateMatrixWorld(true); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      P.forEach(p => { v.set(p[0], p[1], p[2]).project(c); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); });
      T.addScaledVector(ade, ((y0 + y1) - (q[1] + q[3])) / 2 * ta * d / Math.sin(el) * 0.8).addScaledVector(der, ((x0 + x1) - (q[0] + q[2])) / 2 * ta * c.aspect * d * 0.8);
      d *= 1 + (Math.max((x1 - x0) / (q[2] - q[0]), (y1 - y0) / (q[3] - q[1])) - 1) * 0.8;
    }
    return ENC[nombre] = [T.clone().addScaledVector(dir, d), T];
  }
  const ORILLA = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [a * (HL + D + 0.135), 0.05, b * (HW + D + 0.135)]);
  function libreHud() {   // hueco entre los nombres de arriba y los mensajes de abajo, en −1 a 1
    const r = cajaCanvas.getBoundingClientRect(), a = $('.bil-arriba').getBoundingClientRect(), vertical = cam.aspect < 1, s = getComputedStyle(vista), n = k => parseFloat(s.getPropertyValue(k)) || 0;
    const arr = a.height ? a.bottom - r.top + 8 : 74, ab = vertical ? r.height * 0.075 : 12; void n;
    return vertical ? [-0.985, -1 + 2 * ab / r.height, 0.985, 1 - 2 * arr / r.height] : [-1 + 2 * 76 / r.width, -1 + 2 * ab / r.height, 1 - 2 * 76 / r.width, 1 - 2 * Math.min(arr, r.height * 0.2) / r.height];
  }
  function aerea() {   // vista de arriba, un poco inclinada para que la mesa se vea en 3D y con el salón alrededor
    return cam.aspect < 1 ? encuadre('arriba', -Math.PI / 2, 1.2, ORILLA, libreHud()) : encuadre('arriba', 0, 1.13, ORILLA, libreHud());
  }
  let intro = null;
  // menú: la mesa vista desde una esquina, con el anuncio de neón al fondo; la cámara se mece despacio
  function heroe() {
    const v = cam.aspect < 1, t = performance.now() / 1000, a = Math.sin(t * 0.13) * 0.16, b = Math.sin(t * 0.09 + 1) * 0.05;
    return v ? [new THREE.Vector3(-3.05 + b, 1.02 + b * 0.6, 0.95 + a), new THREE.Vector3(0.56, -0.38, 0.13 + a * 0.45)] : [new THREE.Vector3(-2.5 + b, 1.0 + b, 1.75 + a), new THREE.Vector3(0.75, -0.05, -0.62)];
  }
  function introCam(dt) {   // un solo movimiento continuo (curva suave) por el escudo, el anuncio, el cuadro y la mesa
    intro.t += clamp(dt, 0, 0.034);   // si un cuadro tarda (al cargar), el paseo no se brinca partes
    if (!intro.curva) {
      // escudo de la Sección 80 → anuncio de Bola 8 → cuadro en memoria → la mesa. De cada uno se aleja lo justo para que quepa completo
      const ta = Math.tan(cam.fov * Math.PI / 360), X = 4.45, y = sal.CY, dis = (w, h, m) => clamp(Math.max(w / 2 / (ta * cam.aspect), h / 2 / ta) * m, 1.1, 3.1), V = (x, y, z) => new THREE.Vector3(x, y, z);
      const zE = sal.escX(7), zM = sal.memX(7), dE = dis(0.82, 1.077, 1.2), dA = dis(1.24, 1.24, 1.1), dM = dis(0.84, 1.245, 1.12), [ph, th] = heroe();
      const e8 = V(X, y, zE), an = V(X, y, 0), me = V(X, y, zM);
      intro.curva = new THREE.CatmullRomCurve3([V(X - dE * 1.28, y + 0.24, zE - 0.75), V(X - dE, y + 0.03, zE), V(X - dA, y + 0.03, 0), V(X - dM, y + 0.02, zM), V(0.9, 1.3, 2.25), ph], false, 'centripetal');
      intro.mira = new THREE.CatmullRomCurve3([e8.clone().add(V(0, 0.02, -0.06)), e8, an, me, V(0.9, -0.05, 0), th], false, 'centripetal');
    }
    if (!intro.tabla) {   // velocidad del paseo: arranca y llega despacio, y va más lento frente al cuadro en memoria
      const lento = (t, c, w, k) => 1 - k * Math.exp(-(((t - c) / w) ** 2));   // frena frente al escudo, el anuncio y (más) el cuadro
      const N = 400, vel = t => (0.18 + 0.82 * Math.sin(Math.PI * t)) * lento(t, 0.2, 0.06, 0.65) * lento(t, 0.4, 0.06, 0.65) * lento(t, 0.6, 0.075, 0.78), tab = [0];
      for (let i = 1; i <= N; i++) tab.push(tab[i - 1] + 1 / vel((i - 0.5) / N));
      intro.tabla = tab.map(v => v / tab[N]);
    }
    const DUR = 16, x = clamp(intro.t / DUR, 0, 1), tb = intro.tabla; let k = 0; while (k < tb.length - 2 && tb[k + 1] < x) k++;
    const e = Math.min(1, (k + (x - tb[k]) / Math.max(1e-6, tb[k + 1] - tb[k])) / (tb.length - 1));
    const r = [intro.curva.getPoint(e), intro.mira.getPoint(e)];
    if (x >= 1) terminarIntro();
    return r;
  }
  function terminarIntro() { if (!intro) return; intro = null; $('.bil-saltar').hidden = true; const m = $('.bil-menu'); if (m && modo === 'menu') m.hidden = false; }
  function camara(dt) {
    const c = S && bolaN(S, 0), asp = cam.aspect, k = 1 - Math.pow(0.0015, dt);
    let P, T, up = new THREE.Vector3(0, 1, 0);
    if (intro) {   // entrada: paneo por el escudo, el anuncio de Bola 8 y el cuadro en memoria, y luego a la vista aérea
      const r = introCam(dt); P = r[0]; T = r[1];
      cam.position.copy(P); cam.up.set(0, 1, 0); cam.lookAt(T); camPos.p = P.clone(); camPos.t = T.clone(); camPos.u = up.clone(); return;
    }
    let tb = null;
    if (modo === 'menu') { [P, T] = heroe(); }
    else if (camModo === 'arriba' || modo === 'colocar' || (S && S.saque && (modo === 'rodando' || modo === 'evaluando'))) {   // el saque al triángulo se ve desde arriba
      const [pa, ta] = aerea(); P = pa; T = ta;
    } else if (modo === 'rodando' && (tb = bolaSeguida(c))) {
      // cámara que sigue en 3D a la bola en juego: primero la blanca, luego la bola que golpeó; si esa cae, regresa a la blanca
      const sp = Math.hypot(tb.vx, tb.vy); if (sp > 0.06) { seguir.dx += (tb.vx / sp - seguir.dx) * Math.min(1, dt * 1.6); seguir.dy += (tb.vy / sp - seguir.dy) * Math.min(1, dt * 1.6); }   // gira despacio: al rebotar en la banda no da latigazos
      const l = Math.hypot(seguir.dx, seguir.dy) || 1, ux = seguir.dx / l, uy = seguir.dy / l, h = (tb.z || 0);
      P = v3(tb.x - ux * 0.75, tb.y - uy * 0.75, 0.42 + h); T = v3(tb.x + ux * 0.3, tb.y + uy * 0.3, h * 0.5);
    } else if (modo === 'rodando' || modo === 'evaluando' || modo === 'esperando' || !c || c.fuera) {
      // sigue a las bolas que se mueven: encuadra la blanca y las que golpeó, visto en diagonal desde el lado del tirador
      const a = tiroInfo ? tiroInfo.ang : ang, vertical = asp < 1, el = 1.0;
      const mov = S ? S.bolas.filter(b => !b.fuera && (Math.hypot(b.vx, b.vy) > 0.015 || (b.n === 0 && modo !== 'esperando'))) : [];
      let x0 = -HL, x1 = HL, y0 = -HW, y1 = HW;
      if (mov.length && modo !== 'esperando') { x0 = Math.min(...mov.map(b => b.x)); x1 = Math.max(...mov.map(b => b.x)); y0 = Math.min(...mov.map(b => b.y)); y1 = Math.max(...mov.map(b => b.y)); }
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, ta = Math.tan(cam.fov * Math.PI / 360);
      const largo = (vertical ? x1 - x0 : y1 - y0) / 2 + 0.28, ancho = (vertical ? y1 - y0 : x1 - x0) / 2 + 0.28;
      const dist = clamp(Math.max(largo * Math.sin(el) / ta, ancho / (ta * asp)), 0.9, 6);
      if (!camPos.lado || modo === 'rodando' && camPos.tiro !== tiroInfo) { camPos.tiro = tiroInfo; camPos.lado = vertical ? [Math.cos(a) >= 0 ? -1 : 1, 0] : [0, Math.sin(a) >= 0 ? -1 : 1]; }
      const [bx, by] = camPos.lado;
      P = v3(cx + bx * dist * Math.cos(el), cy + by * dist * Math.cos(el), dist * Math.sin(el)); T = v3(cx, cy, 0);
    } else {
      const dx = Math.cos(ang), dy = Math.sin(ang), dist = asp < 1 ? 0.95 : 0.8, alto = (modo === 'colocar' ? 0.9 : (asp < 1 ? 0.42 : 0.32)) + Math.max(0, elevSuave - 0.09) * 0.9;   // si el taco va levantado, la cámara sube con él
      P = v3(c.x - dx * dist, c.y - dy * dist, alto); T = v3(c.x + dx * (asp < 1 ? 0.55 : 0.4), c.y + dy * (asp < 1 ? 0.55 : 0.4), 0);
    }
    if (window.__bilCam) { const q = window.__bilCam; P = new THREE.Vector3(...q.p); T = new THREE.Vector3(...q.t); up = new THREE.Vector3(0, 1, 0); }   // solo para revisar el salón en pruebas
    if (!camPos.p) { camPos.p = P.clone(); camPos.t = T.clone(); camPos.u = up.clone(); }
    const ks = modo === 'rodando' ? 1 - Math.pow(0.02, dt) : k;   // al seguir las bolas se mueve suave
    if (orb.yaw || orb.pitch || orb.zoom !== 1) {   // cámara libre: gira, sube o baja y acerca alrededor del punto que mira
      const v = P.clone().sub(T), r = v.length() * orb.zoom, az = Math.atan2(v.x, v.z) + orb.yaw, el0 = Math.asin(clamp(v.y / (v.length() || 1), -1, 1)), el = clamp(el0 + orb.pitch, 0.12, 1.5);
      P = T.clone().add(new THREE.Vector3(Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r));
    }
    camPos.p.lerp(P, ks); camPos.t.lerp(T, ks); camPos.u.lerp(up, k).normalize();
    cam.position.copy(camPos.p); cam.up.copy(camPos.u); cam.lookAt(camPos.t);
    if (temb > 0.01) { temb *= Math.exp(-dt * 8); tembT += dt; const d = camPos.p.distanceTo(camPos.t) * 0.0036 * temb; cam.translateX(Math.sin(tembT * 71) * d); cam.translateY(Math.cos(tembT * 83) * d); }   // el saque fuerte sacude tantito la cámara
  }

  /* ---------- turnos, red y estado ---------- */
  const miTurno = () => online ? !!S && S.turno === online.yo : !(S && S.solo && S.turno === 1);
  function empezar(nombres, enLinea, solo) {
    online = enLinea || null;
    S = nuevoEstado(nombres); S.solo = !!solo; ang = 0; efA = efB = 0; pot = 0; log = null; tiroInfo = null;
    $('.bil-menu').hidden = true; $('.bil-fin').hidden = true; $('.bil-hud').hidden = false;
    camModo = 'tercera'; siguiente(); salvarPartida();
  }
  const orb = { yaw: 0, pitch: 0, zoom: 1 }, quedo = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let temb = 0, tembT = 0, alza = 0, pego = false;   // sacudida del saque, blanca levantada al agarrarla, ya pegó la blanca
  let seguir = null, seguirOn = true, caidas = new Set();   // seguir a la blanca al tirar (se cambia con «Toca para alejar»)
  function siguiente() {   // prepara el tiro del jugador en turno
    orb.yaw = orb.pitch = 0; orb.zoom = 1;
    if (S.fin) return terminar();
    const c = bolaN(S, 0);
    modo = S.enMano ? 'colocar' : 'apuntar';
    if (c && !S.enMano) { const b = S.bolas.filter(x => !x.fuera && x.n && (S.grupos[S.turno] ? (vaPorLa8(S, S.turno) ? x.n === 8 : deGrupo(x.n, S.grupos[S.turno])) : x.n !== 8)).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0]; if (b) ang = Math.atan2(b.y - c.y, b.x - c.x); }
    if (S.enMano === 'cocina' && c) { ang = 0; }
    if (online && !miTurno()) modo = 'esperando';
    if (S.solo && S.turno === 1) { modo = 'maquina'; hud(); return pensarMaquina(); }
    hud();
    if (online) escuchar();
  }
  function salvarPartida() { const o = leer(); o.cfg = cfg; o.partida = !online && S && !S.fin ? JSON.parse(JSON.stringify(S)) : null; guardar(o); }

  /* ---------- la máquina: busca la bola y la buchaca más fáciles (con un poco de error, como una persona) ---------- */
  function libreCamino(ax, ay, bx, by, sin) {   // ¿pasa una bola de A a B sin pegarle a otra?
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    return !S.bolas.some(o => { if (o.fuera || sin.includes(o.n)) return false; const t = clamp(((o.x - ax) * dx + (o.y - ay) * dy) / l2, 0, 1); return Math.hypot(ax + dx * t - o.x, ay + dy * t - o.y) < 2 * R + 0.002; });
  }
  function planMaquina(cx, cy, colocar) {
    const g = S.grupos[1], ocho = vaPorLa8(S, 1);
    const obj = S.bolas.filter(b => !b.fuera && b.n && (ocho ? b.n === 8 : g ? deGrupo(b.n, g) : b.n !== 8));
    let mejor = null;
    obj.forEach(b => BUCH.forEach((p, k) => {
      const px = p[0] * 0.985, py = p[1] * 0.985, dl = Math.hypot(px - b.x, py - b.y), ux = (px - b.x) / dl, uy = (py - b.y) / dl;
      const gx = b.x - ux * 2 * R, gy = b.y - uy * 2 * R;
      if (Math.abs(gx) > HL - R || Math.abs(gy) > HW - R) return;
      let x0 = cx, y0 = cy;
      if (colocar) { x0 = gx - ux * 0.3; y0 = gy - uy * 0.3; if (colocar === 'cocina' && x0 > -L / 4) return; if (!libre(S, x0, y0, bolaN(S, 0))) return; }
      const vx = gx - x0, vy = gy - y0, d1 = Math.hypot(vx, vy); if (d1 < 0.01) return;
      const cos = (vx * ux + vy * uy) / d1; if (cos < 0.3) return;
      if (!libreCamino(x0, y0, gx, gy, [0, b.n]) || !libreCamino(b.x, b.y, px, py, [b.n])) return;
      const nota = cos * cos / (0.4 + d1 + dl * 1.3);
      if (!mejor || nota > mejor.nota) mejor = { nota, ang: Math.atan2(vy, vx), pot: clamp(0.22 + (d1 + dl / Math.max(cos, 0.4)) * 0.2, 0.22, 0.85), k, x0, y0, n: b.n };
    }));
    if (!mejor && obj.length) {   // sin tiro claro: al menos pegarle bien a una bola suya
      const b = obj.sort((a, c) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(c.x - cx, c.y - cy))[0];
      mejor = { ang: Math.atan2(b.y - cy, b.x - cx), pot: 0.5, k: cercana(b), x0: cx, y0: cy, n: b.n };
    }
    return mejor;
  }
  function pensarMaquina() {
    setTimeout(() => {
      if (!S || modo !== 'maquina' || !vista.isConnected) return;
      const c = bolaN(S, 0); let plan;
      if (S.saque) { ang = (Math.random() - .5) * 0.01; plan = { ang, pot: 0.95 + Math.random() * 0.05, x0: c.x, y0: c.y }; }
      else {
        plan = planMaquina(c.x, c.y, S.enMano);
        if (!plan && S.enMano) plan = planMaquina(c.x, c.y, null);
        if (!plan) plan = { ang: Math.random() * 6.28, pot: 0.4, x0: c.x, y0: c.y };
        if (S.enMano && plan.x0 != null) { c.x = plan.x0; c.y = plan.y0; }
      }
      const err = (Math.random() + Math.random() - 1) * 0.012;   // pulso de la máquina
      const a0 = ang, a1 = plan.ang + err; let t = 0;
      const giro = setInterval(() => { t = Math.min(1, t + 0.06); let d = a1 - a0; d = Math.atan2(Math.sin(d), Math.cos(d)); ang = a0 + d * t; if (t >= 1) clearInterval(giro); }, 30);
      setTimeout(() => {
        if (!S || modo !== 'maquina') return;
        let p = 0; const jala = setInterval(() => { p = Math.min(plan.pot, p + 0.06); pot = p; if (p >= plan.pot) { clearInterval(jala);
          setTimeout(() => { if (!S || modo !== 'maquina') return; modo = 'apuntar'; lanzar({ ang: a1, pot: plan.pot, a: 0, b: plan.pot > 0.6 ? -0.1 : 0.15, cx: c.x, cy: c.y, llam: vaPorLa8(S, 1) ? plan.k : null }, true); }, 250); } }, 40);
      }, 1100);
    }, 900);
  }
  function tirar() {
    if (modo !== 'apuntar' || !miTurno() || pot < 0.02) return;
    if (vaPorLa8(S, S.turno) && S.llamada == null) { aviso('Primero toca la buchaca donde vas a meter la bola 8.'); return; }
    const c = bolaN(S, 0), tiro = { ang, pot, a: efA, b: efB, e: efE * Math.PI / 180, cx: c.x, cy: c.y, llam: S.llamada };
    lanzar(tiro, true);
  }
  function lanzar(tiro, mio) {
    const c = bolaN(S, 0); c.x = tiro.cx; c.y = tiro.cy; c.fuera = false; c.cae = null;
    S.llamada = tiro.llam; S.enMano = null; agarrada = false; $('.bil-msg').classList.remove('ver');
    log = { primera: null, banda: false, metidas: [], ocho0: vaPorLa8(S, S.turno), llamada: tiro.llam, mio };
    tiroInfo = tiro; tiroT = 0.18; modo = 'golpe'; pot = tiro.pot; ang = tiro.ang;
    const V = golpear(S, tiro.ang, tiro.pot, tiro.a, tiro.b, tiro.e || 0);
    // la blanca sale cuando el taco la alcanza (pequeña pausa de animación)
    const guardado = { vx: c.vx, vy: c.vy, vz: c.vz, wx: c.wx, wy: c.wy, wz: c.wz }; c.vx = c.vy = c.vz = c.wx = c.wy = c.wz = 0; tiroInfo.vel = guardado;
    setTimeout(() => { if (!S || modo !== 'golpe') return; Object.assign(c, guardado); Audio.efecto('taco', V); pego = false; if (mio && opciones.vibra) opciones.vibra(); sal.tiza(v3(c.x, c.y), tiro.ang, tiro.pot); modo = 'rodando'; acum = 0; aros.forEach(a => { a.visible = false; }); seguir = seguirOn ? { dx: Math.cos(tiro.ang), dy: Math.sin(tiro.ang) } : null; caidas = new Set(); botonVista(); hud(); }, 140);
  }
  function alParar() {
    const mio = log.mio, previo = JSON.stringify(S);
    evaluar(S, log); S.n++;
    const res = S;
    if (online && mio) Red.pedir({ tipo: 'billar_tiro', sala: online.sala, n: S.n, datos: JSON.stringify({ por: online.yo, tiro: tiroInfo, fin: res, de: { nombre: cfg.n1, clave: miClave } }) }).then(r => { if (!r || r.error) aviso('No se pudo mandar el tiro. Revisa tu internet.'); });
    if (online && !mio && online.finRemoto) { const f = online.finRemoto; online.finRemoto = null; Object.assign(S, f); }
    log = null; tiroInfo = null; pot = 0; efA = efB = 0; efE = 0; pintarEfecto();
    salvarPartida(); siguiente();
    if (S.msg && !S.fin) aviso(S.msg + (modo === 'colocar' ? ' Toca la blanca para agarrarla y luego toca donde la quieres.' : ''), /Falta/.test(S.msg));
    if (/Falta/.test(S.msg)) Audio.efecto('falta', 1);
    void previo;
  }
  function terminar() {
    modo = 'fin'; hud();
    const f = S.fin, gane = !online ? f.gana === 0 : f.gana === online.yo;
    const o = leer(); cfg.jug = (cfg.jug || 0) + 1; if (gane) cfg.gan = (cfg.gan || 0) + 1; o.cfg = cfg; o.partida = null; if (online) o.red = null; guardar(o);
    Audio.efecto('gana', 1);
    $('.bil-fin-t').textContent = gane ? '¡Ganaste!' : `Gana ${S.nombres[f.gana]}`; $('.bil-fin').classList.toggle('perdio', !gane); if (gane) sal.confeti(); $('.bil-fin-m').textContent = f.motivo;
    setTimeout(() => { if ($('.bil-fin')) $('.bil-fin').hidden = false; }, 900);
  }
  // en línea: revisa cada 2.5 s si el rival ya tiró
  function escuchar() {
    clearTimeout(encuesta);
    if (!online || !vista || !vista.isConnected) return;
    const mio = miTurno(); if (mio && S.fin) return;   // en tu turno solo revisa, más despacio, si el rival dejó la partida
    encuesta = setTimeout(async () => {
      if (!online || !vista.isConnected) return; if (mio && (!miTurno() || modo !== 'colocar' && modo !== 'apuntar')) return;
      const r = await Red.pedir({ tipo: 'billar_leer', sala: online.sala });
      if (r && r.n > S.n && r.datos) {
        let d = null; try { d = JSON.parse(r.datos); } catch (e) {}
        if (d && d.por !== online.yo) {
          if (d.de) guardarAmigo(d.de);
          if (d.fin && d.fin.fin && d.fin.fin.abandono) { Object.assign(S, d.fin); return terminar(); }
          if (!mio) { online.finRemoto = d.fin; lanzar(d.tiro, false); return; }
        }
      }
      escuchar();
    }, mio ? 7000 : 2500);
  }

  /* ---------- HUD ---------- */
  let avisoT = 0;
  function aviso(t, malo) { const m = $('.bil-msg'); if (!m) return; m.textContent = t; m.classList.toggle('malo', !!malo); m.classList.add('ver'); clearTimeout(avisoT); avisoT = setTimeout(() => m.classList.remove('ver'), 5200); }
  function hud() {
    if (!S) return;
    vista.querySelectorAll('.bil-jug').forEach(el => {
      const j = +el.dataset.j, g = S.grupos[j];
      el.querySelector('b').textContent = S.nombres[j] + (online && online.yo === j ? ' (tú)' : '');
      el.classList.toggle('on', S.turno === j && !S.fin);
      el.querySelector('.bil-gr').textContent = g ? (vaPorLa8(S, j) ? 'Va por la 8' : g === 'lisas' ? 'Lisas' : 'Rayadas') : (S.abierta ? 'Mesa abierta' : '');
      const cara = el.querySelector('.bil-cara'), fiera = !!S.solo && j === 1, k = fiera ? 'jaguar' : (S.nombres[j] || '?').trim().charAt(0).toUpperCase(); if (cara.dataset.k !== k) { cara.dataset.k = k; cara.classList.toggle('fiera', fiera); if (fiera) cara.innerHTML = IC.jaguar; else cara.textContent = k; }
      const ocho1 = !!g && vaPorLa8(S, j), mini = el.querySelector('.bil-mini'), bolita = b => `<i class="${b.fuera ? 'fuera' : ''}${b.n > 8 ? ' ray' : ''}" style="--c:${COLOR[b.n > 8 ? b.n - 8 : b.n]}">${b.n}</i>`; mini.classList.toggle('ocho', ocho1);
      mini.innerHTML = !g ? '' : ocho1 ? bolita(bolaN(S, 8)) + 'Va por la 8' : S.bolas.filter(b => deGrupo(b.n, g)).sort((a, b) => a.n - b.n).map(bolita).join('');
    });
    const ocho = modo === 'apuntar' && vaPorLa8(S, S.turno) && miTurno();
    aros.forEach((a, k) => { a.visible = ocho; a.material.color.set(S.llamada === k ? '#5aff7a' : '#ffd84a'); a.scale.setScalar(S.llamada === k ? 1.25 : 1); });
    $('.bil-fuerza').classList.toggle('off', modo !== 'apuntar' || !miTurno());
    $('.bil-der').classList.toggle('off', modo !== 'apuntar' && modo !== 'colocar');
    $('.bil-vista').innerHTML = camModo === 'arriba' ? IC.tres + '3D' : IC.arriba + 'Arriba';
    let t = '';
    if (modo === 'colocar') t = agarrada ? 'Toca donde quieres poner la blanca.' : `${S.nombres[S.turno]}: bola en mano. Toca la blanca para agarrarla y luego toca donde la quieres${S.enMano === 'cocina' ? ' (detrás de la línea)' : ''}.`;
    else if (modo === 'esperando') t = `Esperando el tiro de ${S.nombres[S.turno]}…`;
    else if (modo === 'maquina') t = `Tira ${RIVAL}…`;
    else if (ocho && S.llamada == null) t = 'Vas por la 8: toca la buchaca donde la meterás.';
    if (t) aviso(t);
  }
  function pintarEfecto() { if (vista) { const sl = vista.querySelector('.bil-incl-barra'), lb = vista.querySelector('.bil-incl b'); if (sl) { sl.style.setProperty('--p', efE / 60); sl.setAttribute('aria-valuenow', efE); } if (lb) lb.textContent = efE + '°' + (efE >= 12 ? ' · salto' : ''); const ef = vista.querySelector('.bil-efecto'); if (ef) ef.dataset.incl = efE ? efE + '°' : ''; } const i = vista && vista.querySelectorAll('.bil-efecto > i, .bil-bola-grande > i, .bil-lupa-in > i'); if (i) i.forEach(x => { x.style.left = 50 + efA * 38 + '%'; x.style.top = 50 - efB * 38 + '%'; }); }

  /* ---------- controles ---------- */
  function alPano(ev) {   // punto del paño (física) bajo el dedo
    const r = cajaCanvas.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * 2 - 1, y = -((ev.clientY - r.top) / r.height) * 2 + 1;
    const rc = new THREE.Raycaster(); rc.setFromCamera({ x, y }, cam);
    const t = (R - rc.ray.origin.y) / rc.ray.direction.y; if (!(t > 0)) return null;
    const p = rc.ray.origin.clone().addScaledVector(rc.ray.direction, t); return { x: p.x, y: -p.z };
  }
  let agarrada = false;
  function enPantalla(x, y) { const v = v3(x, y).project(cam), r = cajaCanvas.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }
  function moverBlanca(p) {
    const c = bolaN(S, 0), x = clamp(p.x, -HL + R, S.enMano === 'cocina' ? -L / 4 : HL - R), y = clamp(p.y, -HW + R, HW - R);
    if (libre(S, x, y, c)) { c.x = x; c.y = y; }
  }
  function enlazar() {
    let arr = null;
    // cámara libre: con dos dedos giras y acercas en cualquier momento; con uno, mientras ruedan las bolas. Doble toque: vuelve a la vista normal
    const dedos = new Map(); let gesto = null, ultToque = 0;
    const libreModo = () => ['rodando', 'evaluando', 'golpe', 'esperando', 'maquina', 'fin'].includes(modo);
    if (window.S80SinGestos) S80SinGestos(cajaCanvas, $('.bil-fuerza'), $('.bil-incl-barra'), $('.bil-bola-grande'), ...vista.querySelectorAll('.bil-fino'));
    cajaCanvas.addEventListener('pointerdown', ev => {
      if (ev.isPrimary) dedos.clear();   // un toque nuevo empieza de cero (por si quedó un dedo «colgado»)
      dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      const ahora = performance.now(); if (dedos.size === 1 && ahora - ultToque < 300 && libreModo()) { orb.yaw = orb.pitch = 0; orb.zoom = 1; } ultToque = ahora;
      if (dedos.size === 2) { arr = null; const [a, b] = [...dedos.values()]; gesto = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, yaw: orb.yaw, pitch: orb.pitch, zoom: orb.zoom }; }
      else if (dedos.size === 1 && libreModo()) gesto = { uno: true, cx: ev.clientX, cy: ev.clientY, yaw: orb.yaw, pitch: orb.pitch, zoom: orb.zoom };
    }, true);
    cajaCanvas.addEventListener('pointermove', ev => {
      if (!dedos.has(ev.pointerId)) return; dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); if (!gesto) return;
      const L0 = [...dedos.values()], a = L0[0], b = L0[1] || L0[0], cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      orb.yaw = gesto.yaw - (cx - gesto.cx) * 0.006; orb.pitch = clamp(gesto.pitch + (cy - gesto.cy) * 0.004, -1, 1);
      if (!gesto.uno && dedos.size === 2) orb.zoom = clamp(gesto.zoom * gesto.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), 0.35, 2.2);
    }, true);
    const sueltaDedo = ev => { dedos.delete(ev.pointerId); if (dedos.size < 2 && gesto && !gesto.uno) gesto = null; if (!dedos.size) gesto = null; };
    cajaCanvas.addEventListener('pointerup', sueltaDedo, true); cajaCanvas.addEventListener('pointercancel', sueltaDedo, true);
    cajaCanvas.addEventListener('pointerdown', ev => {
      Audio.act(); if (!S || (modo !== 'apuntar' && modo !== 'colocar') || !miTurno() || dedos.size > 1) return;
      const p = alPano(ev), c = bolaN(S, 0);
      if (modo === 'apuntar' && vaPorLa8(S, S.turno)) {   // pedir buchaca: basta tocar cerca (en pantalla o en la mesa)
        let k = -1, mejor = 1e9; BUCH.forEach((b, i) => { const sp = enPantalla(b[0], b[1]), d = Math.hypot(sp.x - ev.clientX, sp.y - ev.clientY); if (d < mejor) { mejor = d; k = i; } });
        const lejos = p ? Math.min(...BUCH.map(b => Math.hypot(b[0] - p.x, b[1] - p.y))) : 9;
        if (k >= 0 && (mejor < 90 || lejos < 0.28)) { S.llamada = k; aviso(`La 8 va a la buchaca ${NOMBRE_BUCH[k]}.`); hud(); return; }
      }
      const cerca = c && (p && Math.hypot(p.x - c.x, p.y - c.y) < 0.12 || (() => { const sp = enPantalla(c.x, c.y); return Math.hypot(sp.x - ev.clientX, sp.y - ev.clientY) < 60; })());
      if (S.enMano && c && (cerca || agarrada)) {   // bola en mano: un toque a la blanca la agarra; el siguiente toque la pone ahí
        arr = { tipo: 'blanca', toque: cerca && !agarrada, x: ev.clientX, y: ev.clientY, movio: false }; modo = 'colocar';
        if (!cerca && p) moverBlanca(p);
      }
      else arr = { tipo: 'apunta', x: ev.clientX, a0: ang, desdeArriba: modo === 'colocar' };
      cajaCanvas.setPointerCapture(ev.pointerId);
      if (arr.tipo === 'apunta' && (camModo === 'arriba' || modo === 'colocar') && p && c) ang = Math.atan2(p.y - c.y, p.x - c.x);
    });
    cajaCanvas.addEventListener('pointermove', ev => {
      if (!arr || dedos.size > 1) return; const c = bolaN(S, 0);
      if (arr.tipo === 'blanca') { if (Math.hypot(ev.clientX - arr.x, ev.clientY - arr.y) > 8) arr.movio = true; const p = alPano(ev); if (p && (arr.movio || !arr.toque)) moverBlanca(p); return; }
      if (camModo === 'arriba' || arr.desdeArriba) { const p = alPano(ev); if (p) ang = Math.atan2(p.y - c.y, p.x - c.x); }
      else ang = arr.a0 - (ev.clientX - arr.x) * 0.0042;
    });
    const fin = () => {
      if (arr && arr.tipo === 'blanca') {
        if (arr.toque && !arr.movio) { agarrada = true; aviso('Blanca agarrada: toca donde la quieres poner.'); }   // solo un toque: queda en la mano
        else { agarrada = false; modo = 'apuntar'; $('.bil-msg').classList.remove('ver'); hud(); }
      } else if (arr && modo === 'colocar') { agarrada = false; modo = 'apuntar'; hud(); }
      arr = null; };
    cajaCanvas.addEventListener('pointerup', fin); cajaCanvas.addEventListener('pointercancel', fin);
    // fuerza: se arrastra hacia abajo en la barra y se suelta para tirar
    const fz = $('.bil-fuerza'); let f0 = null;
    fz.addEventListener('pointerdown', ev => { Audio.act(); if (modo !== 'apuntar' || !miTurno()) return; const alto = window.innerHeight || 700; f0 = { y: ev.clientY, h: Math.max(60, Math.min(alto * 0.26, alto - ev.clientY - 24)) }; fz.setPointerCapture(ev.pointerId); pot = 0; });   // jalar hasta el fondo de la barra = fuerza máxima
    fz.addEventListener('pointermove', ev => { if (!f0) return; pot = clamp((ev.clientY - f0.y) / f0.h, 0, 1); });
    const suelta = () => { if (!f0) return; f0 = null; if (pot >= 0.02) tirar(); else pot = 0; };
    fz.addEventListener('pointerup', suelta); fz.addEventListener('pointercancel', () => { f0 = null; pot = 0; });
    // apuntar fino
    vista.querySelectorAll('.bil-fino').forEach(b => { let t = 0; const paso = () => { ang += +b.dataset.f * 0.0026; }; b.addEventListener('pointerdown', () => { paso(); t = setInterval(paso, 60); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(e => b.addEventListener(e, () => clearInterval(t))); });
    $('.bil-zoom').addEventListener('click', () => { const c = bolaN(S, 0); seguirOn = !seguir; seguir = seguirOn && c ? { dx: Math.cos(ang), dy: Math.sin(ang) } : null; if (seguir && c && Math.hypot(c.vx, c.vy) > 0.06) { seguir.dx = c.vx; seguir.dy = c.vy; } botonVista(); });
    $('.bil-vista').addEventListener('click', () => { camModo = camModo === 'arriba' ? 'tercera' : 'arriba'; hud(); });
    // efecto
    $('.bil-efecto').addEventListener('click', () => { $('.bil-spin').hidden = false; pintarEfecto(); });
    { // barra de inclinación: se desliza con el dedo (también responde a un toque)
      const br = $('.bil-incl-barra'); let id = null;
      const mover = ev => { const r = br.getBoundingClientRect(), v = Math.round(clamp((ev.clientX - r.left) / r.width, 0, 1) * 60); if (v !== efE) { efE = v; pintarEfecto(); } };
      br.addEventListener('pointerdown', ev => { id = ev.pointerId; try { br.setPointerCapture(id); } catch (e) {} br.classList.add('activa'); mover(ev); ev.preventDefault(); ev.stopPropagation(); });
      br.addEventListener('pointermove', ev => { if (ev.pointerId === id) { mover(ev); ev.preventDefault(); } });
      const soltar = ev => { if (ev.pointerId === id) { id = null; br.classList.remove('activa'); } };
      br.addEventListener('pointerup', soltar); br.addEventListener('pointercancel', soltar);
      br.addEventListener('keydown', ev => { const d = ev.key === 'ArrowRight' || ev.key === 'ArrowUp' ? 1 : ev.key === 'ArrowLeft' || ev.key === 'ArrowDown' ? -1 : 0; if (d) { efE = clamp(efE + d, 0, 60); pintarEfecto(); ev.preventDefault(); } });
    }
    const bg = $('.bil-bola-grande'); let sp = false;
    // lupa: mientras arrastras, arriba del dedo se ve ampliado el punto donde pegará el taco
    const lupa = bg.querySelector('.bil-lupa'), lupaIn = bg.querySelector('.bil-lupa-in'), ZOOM = 3;
    const ponerEf = ev => {
      const r = bg.getBoundingClientRect(); let a = ((ev.clientX - r.left) / r.width - 0.5) / 0.38, b = -((ev.clientY - r.top) / r.height - 0.5) / 0.38; const m = Math.hypot(a, b); if (m > 1) { a /= m; b /= m; } efA = a; efB = b; pintarEfecto();
      const px = (0.5 + efA * 0.38) * r.width, py = (0.5 - efB * 0.38) * r.height, L0 = lupa.offsetWidth || 110;
      lupa.style.left = px - L0 / 2 + 'px'; lupa.style.top = py - L0 - 46 + 'px';
      lupaIn.style.width = lupaIn.style.height = r.width * ZOOM + 'px'; lupaIn.style.left = L0 / 2 - px * ZOOM + 'px'; lupaIn.style.top = L0 / 2 - py * ZOOM + 'px';
    };
    bg.addEventListener('pointerdown', ev => { sp = true; bg.setPointerCapture(ev.pointerId); lupa.hidden = false; ponerEf(ev); }); bg.addEventListener('pointermove', ev => { if (sp) ponerEf(ev); });
    ['pointerup', 'pointercancel'].forEach(e => bg.addEventListener(e, () => { sp = false; lupa.hidden = true; }));
    $('.bil-spin').addEventListener('click', ev => { const s = ev.target.closest('[data-s]'); if (!s) return; if (s.dataset.s === 'centro') { efA = efB = 0; efE = 0; pintarEfecto(); } else $('.bil-spin').hidden = true; });
    // menú
    $('.bil-salir').addEventListener('click', () => { $('.bil-pausa').hidden = false; tog(); });
    $('.bil-x').addEventListener('click', () => opciones.cerrar && opciones.cerrar());
    $('.bil-pausa').addEventListener('click', ev => { const b = ev.target.closest('[data-p]'); if (!b) return; $('.bil-pausa').hidden = true;
      if (b.dataset.p === 'menu') { if (online) abandonar(); salvarPartida(); menu(); }
      if (b.dataset.p === 'salir') { if (online) abandonar(); salvarPartida(); opciones.cerrar && opciones.cerrar(); } });
    vista.querySelectorAll('.bil-tog[data-t]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.t; cfg[k] = !cfg[k]; Audio.son = cfg.son; Audio.act(); Audio.musica(cfg.mus); tog(); const o = leer(); o.cfg = cfg; guardar(o); }));
    $('.bil-menu').addEventListener('click', ev => {
      const t = ev.target.closest('[data-taco]'), m = ev.target.closest('[data-mesa]'), b = ev.target.closest('[data-m]');
      Audio.act(); if (cfg.mus) Audio.musica(true);
      if (t) { cfg.taco = t.dataset.taco; construirTaco(); vista.querySelectorAll('[data-taco]').forEach(x => x.classList.toggle('on', x === t)); }
      if (m) { cfg.mesa = m.dataset.mesa; construirMesa(); vista.querySelectorAll('[data-mesa]').forEach(x => x.classList.toggle('on', x === m)); }
      leerNombres();
      if (b && b.dataset.m === 'solo') empezar([cfg.n1, RIVAL], null, true);
      if (b && b.dataset.m === 'red') panelRed();
      const o = leer(); o.cfg = cfg; guardar(o);
    });
    $('.bil-continuar').addEventListener('click', () => { const p = leer().partida; if (!p) return; online = null; S = p; if (S.solo) S.nombres[1] = RIVAL; $('.bil-menu').hidden = true; $('.bil-hud').hidden = false; siguiente(); });
    $('.bil-fin').addEventListener('click', ev => { const b = ev.target.closest('[data-f]'); if (!b) return; $('.bil-fin').hidden = true;
      if (b.dataset.f === 'otra') { if (online) { menu(); aviso('Para la revancha, retalo otra vez desde «En línea»: ya está en tus amigos.'); } else empezar(S.solo ? [cfg.n1, RIVAL] : [S.nombres[1], S.nombres[0]], null, !!S.solo); } else { online = null; menu(); } });
    $('.bil-sala-no').addEventListener('click', () => { if (online && online.esperando) cancelarReto(); clearTimeout(encuesta); $('.bil-sala').hidden = true; });
    $('.bil-retar').addEventListener('click', () => retarIbm());
    $('.bil-volver-red').addEventListener('click', () => volverRed());
    vista.addEventListener('click', ev => {   // retos recibidos y amigos guardados
      const r = ev.target.closest('[data-reto]'), a = ev.target.closest('[data-amigo]');
      if (r) aceptar(r.dataset.reto, r.dataset.j1);
      if (a) { const f = amigos()[+a.dataset.amigo]; if (f) retar(f.clave, f.ibm, f.nombre); }
    });
    if (!window.__bilVis) { window.__bilVis = true; document.addEventListener('visibilitychange', () => { if (!document.hidden && vista && vista.isConnected && online) { if (online.esperando) esperarRival(); else escuchar(); } }); }
    $('.bil-ver-reglas').addEventListener('click', () => { $('.bil-reglas-capa').hidden = false; });
    $('.bil-cerrar-reglas').addEventListener('click', () => { $('.bil-reglas-capa').hidden = true; });
    if (!window.__bilResize) { window.__bilResize = true; addEventListener('resize', () => medir()); }
  }
  function bolaSeguida(c) {   // a quién sigue la cámara mientras ruedan las bolas
    if (!seguir || !S || S.saque) return null;
    const mueve = b => b && !b.fuera && (Math.hypot(b.vx, b.vy) > 0.06 || (b.z || 0) > 0);
    const o = log && log.primera != null ? bolaN(S, log.primera) : null;
    if (o && o.fuera) seguir.solto = true;   // la bola golpeada ya cayó: regresa con la blanca
    if (o && !seguir.solto && mueve(o)) return o;
    return mueve(c) ? c : null;
  }
  function avisarDe(b) {   // avisa la blanca, la 8 y las del grupo del que tira (con la mesa abierta, todas)
    if (b.n === 0 || b.n === 8) return true;
    const g = S && S.grupos[S.turno]; return !g || deGrupo(b.n, g);
  }
  function anunciarCaida(b) {
    const blanca = b.n === 0;
    const el = $('.bil-cae'); if (!el) return;
    const col = blanca ? '#f4f1e8' : COLOR[b.n > 8 ? b.n - 8 : b.n], tipo = blanca ? '' : b.n === 8 ? '' : esLisa(b.n) ? ' · lisa' : ' · rayada';
    const txt = blanca ? '¡Cayó la blanca!' : `Cayó la ${b.n}${tipo}`;
    const d = document.createElement('div'); d.className = 'bil-cae-i' + (blanca ? ' mala' : b.n === 8 ? ' ocho' : '');
    d.innerHTML = `<i class="${b.n > 8 ? 'ray' : ''}" style="--c:${col}">${blanca ? '' : b.n}</i><span>${txt}</span>`;
    el.appendChild(d); while (el.children.length > 3) el.firstChild.remove();
    setTimeout(() => d.classList.add('fuera'), 3600); setTimeout(() => d.remove(), 4000);
  }
  function botonVista() {   // «Toca para alejar» / «Seguir la blanca» mientras ruedan las bolas
    const b = $('.bil-zoom'); if (!b) return; b.hidden = modo !== 'rodando' || !!(S && S.saque);
    b.innerHTML = seguir ? '<b>⤢</b><span>Vista completa</span>' : '<b>◎</b><span>Seguir la blanca</span>';
  }
  function tog() { vista.querySelectorAll('.bil-tog[data-t]').forEach(b => { const on = cfg[b.dataset.t]; b.classList.toggle('on', on); if (b.classList.contains('bil-ic')) { b.classList.toggle('no', !on); b.innerHTML = IC[b.dataset.t + (on ? '' : 'No')]; b.setAttribute('aria-label', (b.dataset.t === 'son' ? 'Sonidos: ' : 'Música: ') + (on ? 'sí' : 'no')); return; } b.textContent = (b.dataset.t === 'son' ? 'Sonidos: ' : 'Música: ') + (on ? 'sí' : 'no'); }); }
  function leerNombres() { cfg.n1 = ($('.bil-n1').value || '').trim() || cfg.n1 || 'Jugador 1'; }
  function menu() {
    modo = 'menu'; online = null; clearTimeout(encuesta); S = S && !S.fin ? S : null;
    $('.bil-hud').hidden = true; $('.bil-menu').hidden = false;
    $('.bil-n1').value = cfg.n1; tog();
    const p = leer().partida; $('.bil-continuar').hidden = !p;
    $('.bil-rec').textContent = cfg.jug ? `Partidas jugadas: ${cfg.jug} · ganadas por ti: ${cfg.gan || 0}` : '';
    if (!S) { S = { bolas: acomodar(), turno: 0, grupos: [null, null], nombres: ['', ''] }; S.bolas[0].x = -L / 4; }
    revisarInvitaciones();
    guia.visible = false; aros.forEach(a => { a.visible = false; });
  }
  /* ---------- en línea: se reta con el IBM del compañero; los rivales quedan guardados como amigos (necesita internet) ---------- */
  async function clave(ibm) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('s80-billar:' + String(+ibm)))); return [...h].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40); }
  let miClave = '';
  const conRed = () => { if (!Red.api) { aviso('Entra con tu IBM y PIN para jugar en línea.'); return false; } if (!navigator.onLine) { aviso('Para jugar en línea necesitas conexión a internet.', true); return false; } return true; };
  const limpio = t => String(t || '').replace(/[<>&"]/g, '');
  const amigos = () => leer().amigos || [];
  function guardarAmigo(f) {   // amigo = nombre y clave (huella del IBM); el número solo si tú lo escribiste
    if (!f || !/^[0-9a-f]{40}$/.test(f.clave || '') || f.clave === miClave) return;
    const o = leer(), L = (o.amigos || []).filter(x => x.clave !== f.clave), viejo = (o.amigos || []).find(x => x.clave === f.clave) || {};
    L.unshift({ nombre: limpio(f.nombre || viejo.nombre || 'Compañero').slice(0, 14), clave: f.clave, ibm: f.ibm || viejo.ibm || '' }); o.amigos = L.slice(0, 12); guardar(o);
  }
  const red = () => { const r = leer().red; return r && Date.now() - r.desde < 86400000 ? r : null; };
  const ponerRed = r => { const o = leer(); o.red = r; guardar(o); };
  function modoPanel(esperando, msg) {
    ['.bil-retos', '.bil-amigos', '.bil-nuevo'].forEach(k => { $(k).hidden = esperando; });
    $('.bil-sala-no').textContent = esperando ? 'Cancelar el reto' : 'Cerrar'; $('.bil-sala-m').textContent = msg || '';
  }
  async function panelRed() {
    if (!conRed()) return;
    const r0 = red(); if (r0 && r0.esperando) return volverRed();
    $('.bil-sala').hidden = false; $('.bil-sala-t').textContent = 'Jugar en línea'; modoPanel(false, '');
    const A = amigos();
    $('.bil-amigos').innerHTML = A.length ? '<h4>Tus amigos</h4>' + A.map((f, k) => `<button type="button" class="bil-grande gris bil-amigo" data-amigo="${k}">🎱 Retar a ${limpio(f.nombre)}${f.ibm ? ` <small>· IBM ${limpio(f.ibm)}</small>` : ''}</button>`).join('') : '';
    $('.bil-ibm-in').value = '';
    $('.bil-retos').innerHTML = '<p class="bil-sala-m">Buscando retos para ti…</p>';
    const r = await Red.pedir({ tipo: 'billar_mias', yo: miClave || await clave(opciones.ibm) });
    const L = (r && r.salas) || [];
    $('.bil-retos').innerHTML = L.length ? '<h4>Te retaron</h4>' + L.map(x => `<button type="button" class="bil-grande verde" data-reto="${limpio(x.sala)}" data-j1="${limpio(x.j1)}">${limpio(x.j1)} te retó · Jugar</button>`).join('') : '';
    if (!r) $('.bil-sala-m').textContent = 'No hay conexión a internet. Intenta de nuevo.';
    else if (!A.length && !L.length) $('.bil-sala-m').textContent = 'Escribe el IBM del compañero con el que quieres jugar. Cuando él abra Bola 8 le aparecerá tu reto.';
  }
  async function retarIbm() {
    const ibm = ($('.bil-ibm-in').value || '').replace(/\D/g, '').replace(/^1(\d{4})$/, '$1');
    if (!ibm || ibm.length > 4) { $('.bil-sala-m').textContent = 'Escribe el IBM de tu compañero (hasta 4 números).'; return; }
    if (+ibm === +opciones.ibm) { $('.bil-sala-m').textContent = 'Ese es tu IBM. Escribe el de tu compañero.'; return; }
    retar(await clave(ibm), ibm, '');
  }
  async function retar(cl, ibm, nombre) {
    if (!conRed()) return;
    $('.bil-sala').hidden = false; modoPanel(true, 'Mandando el reto…');
    const r = await Red.pedir({ tipo: 'billar_crear', nombre: cfg.n1, yo: miClave || await clave(opciones.ibm), inv: cl });
    if (!r || !r.sala) { modoPanel(false, r && r.error ? 'La hoja de la Sección 80 todavía no tiene el billar en línea.' : 'No hay conexión a internet. Intenta de nuevo.'); return; }
    ponerRed({ sala: r.sala, yo: 0, esperando: true, desde: Date.now(), rival: { clave: cl, ibm, nombre } });
    online = { sala: r.sala, yo: 0, esperando: true };
    volverRed();
  }
  function volverRed() {   // regresa a la partida en línea (o a la espera del rival) aunque hayas salido de la app
    const r = red(); if (!r || !conRed()) return;
    online = { sala: r.sala, yo: r.yo, esperando: !!r.esperando };
    if (r.esperando) {
      const quien = r.rival && (r.rival.nombre || (r.rival.ibm ? 'el IBM ' + r.rival.ibm : 'tu compañero'));
      $('.bil-sala').hidden = false; $('.bil-sala-t').textContent = 'Reto enviado';
      modoPanel(true, `Esperando a que ${quien} abra Bola 8 y acepte tu reto… Puedes salir de la app: al volver seguirás aquí. El reto dura un día.`);
      return esperarRival();
    }
    reanudar(r);
  }
  async function esperarRival() {
    clearTimeout(encuesta);
    const r = red(); if (!online || !online.esperando || !r || !vista.isConnected) return;
    const x = await Red.pedir({ tipo: 'billar_leer', sala: r.sala });
    if (!online || !online.esperando) return;
    if (x && x.error === 'no existe') { ponerRed(null); online = null; modoPanel(false, 'El reto ya venció. Vuelve a retar a tu compañero.'); return; }
    if (x && x.j2) {
      guardarAmigo({ nombre: x.j2, clave: r.rival.clave, ibm: r.rival.ibm });
      const nombres = [cfg.n1, x.j2]; ponerRed({ ...r, esperando: false, nombres });
      online.esperando = false; $('.bil-sala').hidden = true; empezar(nombres, online); aviso(`${x.j2} aceptó tu reto. Tú abres la mesa.`); return;
    }
    encuesta = setTimeout(esperarRival, 2500);
  }
  function cancelarReto() { ponerRed(null); online = null; }
  async function aceptar(sala, j1) {
    if (!conRed()) return;
    $('.bil-sala-m').textContent = 'Entrando a la mesa…';
    const r = await Red.pedir({ tipo: 'billar_unir', sala, nombre: cfg.n1, yo: miClave || await clave(opciones.ibm) });
    if (!r || r.error || !r.j1) { $('.bil-sala-m').textContent = r && r.error === 'llena' ? 'Esa partida ya empezó.' : r && r.error === 'no invitado' ? 'Ese reto es para otro IBM.' : r && r.error === 'no existe' ? 'Ese reto ya venció.' : r && r.error ? 'La hoja de la Sección 80 todavía no tiene el billar en línea.' : 'No hay conexión a internet. Intenta de nuevo.'; return; }
    const nombres = [r.j1, cfg.n1]; ponerRed({ sala, yo: 1, esperando: false, desde: Date.now(), nombres });
    $('.bil-sala').hidden = true; empezar(nombres, { sala, yo: 1 });
    aviso(`Aceptaste el reto de ${r.j1}. Abre ${r.j1}.`);
  }
  async function reanudar(r) {   // arma la mesa como quedó en la hoja (último tiro)
    const x = await Red.pedir({ tipo: 'billar_leer', sala: r.sala });
    if (!x || x.error) { aviso(x && x.error === 'no existe' ? 'Esa partida ya terminó.' : 'No hay conexión a internet.', true); if (x && x.error) ponerRed(null); return; }
    let d = null; try { d = x.datos ? JSON.parse(x.datos) : null; } catch (e) {}
    online = { sala: r.sala, yo: r.yo };
    if (d && d.de) guardarAmigo(d.de);
    S = d && d.fin ? d.fin : nuevoEstado(r.nombres || [x.j1, x.j2]); S.n = x.n || 0;
    $('.bil-menu').hidden = true; $('.bil-sala').hidden = true; $('.bil-hud').hidden = false; camModo = 'tercera';
    if (S.fin) { ponerRed(null); return terminar(); }
    siguiente();
  }
  async function revisarInvitaciones() {   // aviso en el menú si alguien lo retó, y botón para volver a una partida en línea
    const a = $('.bil-aviso-inv'), v = $('.bil-volver-red'); a.hidden = true; const r = red();
    v.hidden = !r; if (r) v.textContent = r.esperando ? 'Ver mi reto enviado' : `Volver a la partida con ${limpio((r.nombres || [])[1 - r.yo] || 'tu compañero')}`;
    if (!Red.api || !navigator.onLine || !opciones.ibm) return;
    if (!miClave) miClave = await clave(opciones.ibm);
    const x = await Red.pedir({ tipo: 'billar_mias', yo: miClave });
    if (x && x.salas && x.salas.length && modo === 'menu') { a.hidden = false; a.innerHTML = `<button type="button" class="bil-grande verde" data-reto="${limpio(x.salas[0].sala)}" data-j1="${limpio(x.salas[0].j1)}">🎱 ${limpio(x.salas[0].j1)} te retó · Jugar</button>`; }
  }
  function abandonar() {
    if (!online || !S || S.fin) return;
    const f = JSON.parse(JSON.stringify(S)); f.fin = { gana: 1 - online.yo, motivo: `${S.nombres[online.yo]} dejó la partida.`, abandono: true };
    Red.pedir({ tipo: 'billar_tiro', sala: online.sala, n: S.n + 1, datos: JSON.stringify({ por: online.yo, tiro: null, fin: f, de: { nombre: cfg.n1, clave: miClave } }) });
    ponerRed(null); online = null;
  }

  /* ---------- cuadro por cuadro ---------- */
  const q = () => new THREE.Quaternion(), eje = () => new THREE.Vector3();
  let qa = null, ea = null;
  function cuadro(t) {
    if (!vista || !vista.isConnected) { Audio.musica(false); clearTimeout(encuesta); soltar3D(); return; }
    if (!ren) return;
    bucle = requestAnimationFrame(cuadro);
    const dt = clamp((t - reloj) / 1000, 0, 0.05); reloj = t;
    if (cajaCanvas.clientWidth !== medida.w || cajaCanvas.clientHeight !== medida.h) medir();
    if (!document.hidden) ajustarCalidad((t - (cuadro.ant || t)) / 1000); cuadro.ant = t;   // al girar la pantalla, sin bolas aplastadas
    if (!qa) { qa = q(); ea = eje(); }
    if (S && modo === 'rodando') {
      acum += dt; let pasos = 0;
      while (acum >= DT && pasos < 120) { pasoFisica(S, log, Audio.efecto); acum -= DT; pasos++; girar(DT); }
      if (!pego && log && log.primera != null) { pego = true; if (S.saque && !quedo) temb = clamp((tiroInfo ? tiroInfo.pot : 0) * 1.15 - 0.25, 0, 1); }
      if (!enMovimiento(S) && !S.bolas.some(b => b.cae && b.cae.t < 1)) { modo = 'evaluando'; botonVista(); setTimeout(alParar, 250); }
    }
    if (S) S.bolas.forEach(b => {   // bolas que caen a la buchaca
      const m = malla.bolas[b.n]; if (!m) return;
      if (b.fuera) {
        if (b.cae && b.cae.t < 1 && !caidas.has(b.n) && modo === 'rodando') { caidas.add(b.n); sal.destello(b.cae.k, b.n ? '#ffc42e' : '#ff4040'); if (opciones.vibra) opciones.vibra(); if (avisarDe(b)) anunciarCaida(b); }   // solo la que va cayendo en este tiro
        if (b.cae && b.cae.t < 1) { b.cae.t = Math.min(1, b.cae.t + dt / 0.35); const p = BUCH[b.cae.k], e = b.cae.t; m.visible = true; m.position.copy(v3(b.cae.x0 + (p[0] - b.cae.x0) * Math.min(1, e * 1.6), b.cae.y0 + (p[1] - b.cae.y0) * Math.min(1, e * 1.6), R - e * e * 0.15)); }
        else m.visible = false;
      } else { m.visible = true; m.position.copy(v3(b.x, b.y, R + (b.z || 0) + (b.n ? 0 : alza))); }
    });
    alza += ((agarrada && modo === 'colocar' ? 0.045 : 0) - alza) * Math.min(1, dt * 13); if (alza < 0.0004) alza = 0;   // la blanca se levanta mientras la traes en la mano
    { const c0 = S && bolaN(S, 0); sal.mano(dt, c0 ? c0.x : 0, c0 ? c0.y : 0, !!c0 && !c0.fuera && modo === 'colocar' && miTurno(), !!S && S.enMano === 'cocina', agarrada); }
    // taco
    const c = S && bolaN(S, 0), verTaco = c && !c.fuera && (modo === 'apuntar' || modo === 'golpe' || modo === 'maquina') && (miTurno() || modo === 'golpe' || modo === 'maquina');
    taco.visible = !!verTaco;
    if (verTaco) {
      let atras = 0.012 + pot * 0.24; if (modo === 'golpe') atras = Math.max(0, atras * (1 - (0.14 - Math.max(0, tiroT)) / 0.14)) - 0.004;
      if (modo === 'golpe') tiroT -= dt;
      const a = tiroInfo ? tiroInfo.ang : ang, dx = Math.cos(a), dy = Math.sin(a), ea0 = tiroInfo ? tiroInfo.a : efA, eb0 = tiroInfo ? tiroInfo.b : efB;
      const lado = ea0 * 0.5 * R, alto = eb0 * 0.5 * R;
      taco.position.copy(v3(c.x - dx * (R + atras) - dy * -lado, c.y - dy * (R + atras) + dx * -lado, R + alto));
      const el = Math.max(elevTaco(c, dx, dy, alto), tiroInfo ? (tiroInfo.e || 0) : efE * Math.PI / 180); elevSuave += (el - elevSuave) * Math.min(1, dt * 12);
      taco.rotation.set(0, Math.atan2(dy, dx), 0); taco.rotateZ(-elevSuave);   // el taco se levanta lo necesario para pasar sobre bolas y bandas
    }
    pintarGuia();
    // barra de fuerza
    const fz = vista.querySelector('.bil-fz-barra i'); if (fz && fz.__p !== pot) { fz.__p = pot; fz.closest('.bil-fuerza').style.setProperty('--p', pot.toFixed(3)); vista.querySelector('.bil-fz-txt').textContent = pot >= 0.02 ? Math.round(pot * 100) + '%' : 'Fuerza'; }
    camara(dt);
    cam.updateMatrixWorld(); sal.paso(dt, cam, taco, ren.domElement.height);
    if (!sonda) ren.render(esc, cam);
  }
  // inclinación del taco: como un jugador, lo levanta para no atravesar las bolas que estén detrás ni la banda de la mesa
  let elevSuave = 0.09;
  function elevTaco(c, dx, dy, alto) {
    let e = 0.09; const h0 = R + alto, LT = 1.5;
    S.bolas.forEach(b => {
      if (b.fuera || b.n === 0) return;
      const rx = b.x - c.x, ry = b.y - c.y, t = -(rx * dx + ry * dy); if (t <= 0 || t > LT) return;   // solo bolas detrás de la blanca
      const per = Math.abs(rx * dy - ry * dx); if (per > R + 0.016) return;
      const sobre = Math.sqrt(Math.max(0, (R + 0.016) ** 2 - per * per));   // altura de la bola en ese punto + grosor del taco
      e = Math.max(e, Math.atan2(R + sobre + 0.004 - h0, Math.max(0.01, t - sobre)));
    });
    // banda y marco: distancia por detrás hasta la orilla de la mesa
    const tx = dx > 0 ? (c.x + HL) / dx : dx < 0 ? (c.x - HL) / dx : 1e9, ty = dy > 0 ? (c.y + HW) / dy : dy < 0 ? (c.y - HW) / dy : 1e9;
    const dr = Math.max(0.01, Math.min(tx, ty));
    e = Math.max(e, Math.atan2(0.075 - h0, dr));
    return Math.min(e, 0.75);
  }
  function girar(dt) {   // giro visible de cada bola según su velocidad angular
    S.bolas.forEach(b => {
      if (b.fuera) return; const wx = b.wx, wy = b.wz, wz = -b.wy, w = Math.hypot(wx, wy, wz); if (w < 1e-6) return;
      ea.set(wx / w, wy / w, wz / w); qa.setFromAxisAngle(ea, w * dt); const m = malla.bolas[b.n]; m.quaternion.premultiply(qa);
    });
  }

  function atras() {   // botón de atrás del teléfono: primero cierra la ventana abierta; en la partida abre la pausa; en el menú sale
    if (!vista || !vista.isConnected) return false; if (intro) { terminarIntro(); return true; }
    const q = ['.bil-reglas-capa', '.bil-spin', '.bil-pausa', '.bil-sala'].find(k => $(k) && !$(k).hidden);
    if (q === '.bil-sala') { $('.bil-sala-no').click(); return true; } if (q) { $(q).hidden = true; return true; }
    if (modo === 'menu') return false; if (modo === 'fin') { $('.bil-fin').hidden = true; online = null; menu(); return true; }
    $('.bil-salir').click(); return true;
  }

  window.S80Billar = { abrir, atras, _fin: () => terminar(), _ren: () => ren, _sal: () => sal, _estado: () => ({ modo, S, malla, esc, intro }), _ang: v => { if (v != null) ang = v; return ang; }, _pant: (x, y) => enPantalla(x, y) };
})();
window.S80BillarCss = "/* ===== Bola 8: pantalla completa, controles y ventanas (armar.py lo mete en billar.js) ===== */\n@font-face{font-family:'Russo One';src:url(f_russoone.woff2) format('woff2');font-display:swap}\n.bil{position:fixed;left:0;top:0;width:100%;height:max(100%,min(100lvh,calc(100% + env(safe-area-inset-top,0px))));z-index:80;overflow:hidden;background:#05070b;color:#fff;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;font:600 14px/1.35 Inter,system-ui,-apple-system,sans-serif;--oro:#F6C453;--izq:env(safe-area-inset-left,0px);--der:env(safe-area-inset-right,0px);--tit:400 20px/1.15 'Russo One',Inter,system-ui,sans-serif;animation:bilEntra .3s ease-out}\n@keyframes bilEntra{from{opacity:0}}\n.bil,.bil *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}\n:where(.bil button){font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;touch-action:pan-x pan-y}\n:where(.bil h3,.bil h4,.bil p,.bil ul){margin:0}\n.bil [hidden]{display:none!important}\n.bil svg{display:block}\n.bil-lienzo{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}\n.bil-error{position:absolute;inset:0;display:grid;place-items:center;padding:40px 24px;text-align:center}\n/* la escena se une arriba con la franja de la hora */\n.bil-velo{position:absolute;left:0;right:0;top:0;height:calc(var(--sat,0px) + 96px);pointer-events:none;background:linear-gradient(#05070b,rgba(5,7,11,.8) 22%,rgba(5,7,11,.35) 62%,rgba(5,7,11,0))}\n.bil-saltar{position:absolute;left:0;right:0;bottom:calc(var(--sab,0px) + 26px);text-align:center;font-size:14px;letter-spacing:.3px;color:rgba(255,255,255,.86);text-shadow:0 1px 4px #000,0 0 14px #000;pointer-events:none;animation:bilPulso 2.4s ease-in-out 2s infinite both}\n@keyframes bilPulso{0%,100%{opacity:0}50%{opacity:1}}\n\n/* ---------- durante el juego ---------- */\n.bil-hud{position:absolute;inset:0;pointer-events:none}\n.bil-hud>*{pointer-events:auto}\n.bil-arriba{position:absolute;top:calc(var(--sat,0px) + 16px);left:calc(var(--izq) + 8px);right:calc(var(--der) + 8px);display:flex;gap:7px;align-items:stretch;max-width:620px;margin:0 auto}\n.bil-btn{position:relative;display:grid;place-items:center;align-content:center;gap:2px;min-width:50px;height:50px;border-radius:16px;background:linear-gradient(rgba(48,56,74,.9),rgba(10,13,20,.92));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.17),inset 0 1.5px 0 rgba(255,255,255,.22),0 5px 14px rgba(0,0,0,.5);font-size:11px;line-height:1;transition:transform .08s,filter .15s}\n.bil-btn:active{transform:scale(.93);filter:brightness(1.35)}\n.bil-salir{height:auto;min-width:46px}\n.bil-jug{position:relative;flex:1;min-width:0;height:58px;display:grid;grid-template-columns:38px minmax(0,1fr);column-gap:8px;align-content:center;padding:4px 9px 5px 6px;border-radius:17px;background:linear-gradient(rgba(44,52,70,.86),rgba(9,12,19,.92));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.15),inset 0 1.5px 0 rgba(255,255,255,.2),0 5px 14px rgba(0,0,0,.5);transition:background .25s,box-shadow .25s,opacity .25s;opacity:.84}\n.bil-jug.on{opacity:1;background:linear-gradient(rgba(122,88,16,.95),rgba(36,25,4,.95));box-shadow:inset 0 0 0 2px var(--oro),inset 0 2px 0 rgba(255,240,190,.5),0 0 20px rgba(246,196,83,.42),0 5px 14px rgba(0,0,0,.5)}\n.bil-cara{grid-row:1/3;align-self:center;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;overflow:hidden;font:400 19px/1 'Russo One',sans-serif;font-style:normal;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.5);background:radial-gradient(circle at 36% 28%,#8fd0ff,#2a7fd8 58%,#0e3f80);box-shadow:0 0 0 2px rgba(255,255,255,.32),0 2px 6px rgba(0,0,0,.5)}\n.bil-jug[data-j=\"1\"] .bil-cara{background:radial-gradient(circle at 36% 28%,#ffb7a8,#d23d33 58%,#7a0f16)}\n.bil-cara.fiera{background:radial-gradient(circle at 40% 28%,#2f5d3c,#0c2415)!important}\n.bil-cara svg{width:36px;height:36px}\n.bil-jug b{align-self:end;font:400 14px/1.2 'Russo One',Inter,sans-serif;letter-spacing:.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.bil-gr{grid-column:2;align-self:start;font-size:11.5px;line-height:1.3;opacity:.82;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.bil-mini{grid-column:2;display:grid;grid-template-columns:repeat(7,minmax(0,16px));gap:2px;margin-top:3px}\n.bil-mini:empty{display:none}\n.bil-mini:not(:empty)+.bil-gr{display:none}\n.bil-mini i{position:relative;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 34% 26%,rgba(255,255,255,.95),rgba(255,255,255,0) 30%),radial-gradient(circle,#F7F4EA 0 41%,rgba(247,244,234,0) 46%),var(--c);box-shadow:inset -1px -2px 3px rgba(0,0,0,.45);font:800 8px/1 Arial,sans-serif;font-style:normal;color:#111;display:grid;place-items:center;transition:opacity .3s}\n.bil-mini i.ray{background:radial-gradient(circle at 34% 26%,rgba(255,255,255,.95),rgba(255,255,255,0) 30%),radial-gradient(circle,#F7F4EA 0 41%,rgba(247,244,234,0) 46%),linear-gradient(#F7F4EA 0 20%,var(--c) 20% 80%,#F7F4EA 80%)}\n.bil-mini i.fuera{opacity:.2;filter:grayscale(.6)}\n.bil-mini.ocho{display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--oro)}.bil-mini.ocho i{width:17px}\n\n.bil-msg{position:absolute;left:12px;right:12px;bottom:calc(var(--sab,0px) + 14px);margin:0 auto;width:fit-content;max-width:min(520px,calc(100% - 24px));padding:10px 18px;border-radius:18px;background:linear-gradient(rgba(36,43,59,.94),rgba(9,12,19,.96));box-shadow:inset 0 0 0 1.5px rgba(246,196,83,.55),0 8px 22px rgba(0,0,0,.5);font-size:14px;text-align:center;opacity:0;transform:translateY(14px) scale(.96);transition:opacity .25s,transform .3s cubic-bezier(.2,1.4,.4,1);pointer-events:none!important}\n.bil-msg.ver{opacity:1;transform:none}\n.bil-msg.malo{background:linear-gradient(rgba(168,30,36,.96),rgba(92,9,16,.97));box-shadow:inset 0 0 0 1.5px rgba(255,170,160,.7),0 8px 22px rgba(0,0,0,.5)}\n\n/* fuerza: se jala el taco hacia abajo y se suelta */\n.bil-fuerza{position:absolute;left:calc(var(--izq) + 8px);top:calc(var(--sat,0px) + 96px);bottom:calc(var(--sab,0px) + 88px);width:54px;display:flex;flex-direction:column;align-items:center;gap:7px;touch-action:none;--p:0;transition:opacity .25s}\n.bil-fz-txt{min-width:54px;text-align:center;font:400 11.5px/1 'Russo One',sans-serif;text-shadow:0 1px 3px #000,0 0 6px #000;font-variant-numeric:tabular-nums}\n.bil-fz-barra{position:relative;flex:1;width:38px;border-radius:19px;overflow:hidden;background:linear-gradient(90deg,rgba(4,6,10,.86),rgba(34,40,54,.82) 50%,rgba(4,6,10,.86));box-shadow:inset 0 0 0 2px rgba(255,255,255,.28),inset 0 4px 10px rgba(0,0,0,.7),0 5px 14px rgba(0,0,0,.45)}\n.bil-fz-barra::after{content:'';position:absolute;inset:10px 3px;background:repeating-linear-gradient(rgba(255,255,255,.34) 0 1.5px,transparent 1.5px 10%);-webkit-mask:linear-gradient(90deg,#000 0 6px,transparent 6px calc(100% - 6px),#000 calc(100% - 6px));mask:linear-gradient(90deg,#000 0 6px,transparent 6px calc(100% - 6px),#000 calc(100% - 6px))}\n.bil-fz-barra i{position:absolute;inset:3px;border-radius:16px;background:linear-gradient(#37e07f,#e9d23c 48%,#ff8a2b 72%,#f0323c);clip-path:inset(0 0 calc(100% - var(--p)*100%) 0);box-shadow:inset 5px 0 6px rgba(255,255,255,.35)}\n.bil-fz-taco{position:absolute;left:50%;top:7px;width:13px;height:78%;margin-left:-6.5px;border-radius:4px 4px 7px 7px;transform:translateY(calc(var(--p)*26%));background:linear-gradient(90deg,rgba(0,0,0,.4),rgba(255,255,255,.3) 38%,rgba(0,0,0,.42)),linear-gradient(#3f78c6 0 1.6%,#F6F2E6 1.6% 6%,#dcb985 6% 52%,#d9dde3 52% 53.6%,#5a2e14 53.6% 74%,#1d1d1f 74% 92%,#5a2e14 92%);-webkit-clip-path:polygon(24% 0,76% 0,100% 100%,0 100%);clip-path:polygon(24% 0,76% 0,100% 100%,0 100%)}\n.bil-fuerza.off,.bil-der.off{opacity:.26;pointer-events:none}\n\n.bil-der{position:absolute;right:calc(var(--der) + 8px);bottom:calc(var(--sab,0px) + 88px);display:flex;flex-direction:column;align-items:center;gap:9px;transition:opacity .25s}\n.bil-grados{min-width:54px;padding:6px 7px;border-radius:12px;background:rgba(8,11,17,.82);box-shadow:inset 0 0 0 1.5px rgba(246,196,83,.5);color:#FFD966;font:400 12.5px/1 'Russo One',sans-serif;text-align:center;font-variant-numeric:tabular-nums}\n.bil-efecto{width:54px;height:54px;border-radius:50%;background:radial-gradient(circle at 36% 28%,#fff,#efeadd 46%,#a9a392 82%,#6e6a5e);box-shadow:0 0 0 3px rgba(246,196,83,.85),0 6px 16px rgba(0,0,0,.55)}\n.bil-efecto i,.bil-bola-grande i{position:absolute;width:11px;height:11px;margin:-5.5px 0 0 -5.5px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ff7b74,#d3211f 60%);left:50%;top:50%;box-shadow:0 1px 2px rgba(0,0,0,.4)}\n.bil-efecto[data-incl]:not([data-incl=\"\"])::after{content:attr(data-incl);position:absolute;left:50%;bottom:-8px;transform:translateX(-50%);background:var(--oro);color:#1d1400;font:400 10px/1 'Russo One',sans-serif;padding:3px 5px;border-radius:7px}\n\n.bil-zoom{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--sab,0px) + 72px);display:flex;align-items:center;gap:9px;border-radius:999px;padding:7px 18px 7px 7px;background:linear-gradient(rgba(44,52,70,.94),rgba(9,12,19,.95));box-shadow:inset 0 0 0 1.5px rgba(246,196,83,.6),0 8px 20px rgba(0,0,0,.5);font-size:14px;line-height:1;white-space:nowrap;animation:bilZoomIn .3s ease-out}\n.bil-zoom b{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:linear-gradient(#FFE08A,#DFA32A);color:#1a1405}\n.bil-zoom:active{transform:translateX(-50%) scale(.95)}\n@keyframes bilZoomIn{from{opacity:0;transform:translate(-50%,10px)}to{opacity:1;transform:translate(-50%,0)}}\n.bil-cae{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--sat,0px) + 90px);display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}\n.bil-cae-i{display:flex;align-items:center;gap:9px;padding:6px 16px 6px 6px;border-radius:999px;background:linear-gradient(rgba(44,52,70,.94),rgba(9,12,19,.95));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.2),0 6px 18px rgba(0,0,0,.5);font:400 15px/1 'Russo One',Inter,sans-serif;white-space:nowrap;animation:bilCae .42s cubic-bezier(.2,1.6,.4,1);transition:opacity .35s,transform .35s}\n.bil-cae-i.mala{background:linear-gradient(rgba(178,32,36,.96),rgba(96,9,16,.97));box-shadow:inset 0 0 0 1.5px rgba(255,170,160,.7),0 6px 18px rgba(0,0,0,.5)}\n.bil-cae-i.ocho{box-shadow:inset 0 0 0 2px var(--oro),0 0 20px rgba(246,196,83,.4)}\n.bil-cae-i.fuera{opacity:0;transform:translateY(-10px)}\n.bil-cae-i i{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;font:800 12px/1 Arial,sans-serif;font-style:normal;color:#111;background:radial-gradient(circle at 34% 26%,rgba(255,255,255,.9),rgba(255,255,255,0) 28%),radial-gradient(circle,#F7F4EA 0 42%,rgba(247,244,234,0) 46%),var(--c);box-shadow:inset -3px -3px 6px rgba(0,0,0,.4)}\n.bil-cae-i i:empty{background:radial-gradient(circle at 34% 26%,#fff,#eee9da 60%,#a8a290)}\n.bil-cae-i i.ray{background:radial-gradient(circle at 34% 26%,rgba(255,255,255,.9),rgba(255,255,255,0) 28%),radial-gradient(circle,#F7F4EA 0 42%,rgba(247,244,234,0) 46%),linear-gradient(#F7F4EA 0 20%,var(--c) 20% 80%,#F7F4EA 80%)}\n@keyframes bilCae{from{opacity:0;transform:translateY(-16px) scale(.7)}}\n\n/* ---------- menú: la mesa se ve arriba y las opciones abajo ---------- */\n.bil-capa{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:calc(var(--sat,0px) + 16px) 14px calc(var(--sab,0px) + 14px);background:rgba(4,6,10,.62);overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;animation:bilEntra .22s ease-out}\n.bil-menu{flex-direction:column;justify-content:flex-end;align-items:stretch;padding:0;background:none;animation:none;pointer-events:none}\n.bil-menu>*{pointer-events:auto}\n.bil-mtop{position:absolute;top:calc(var(--sat,0px) + 16px);left:calc(var(--izq) + 10px);right:calc(var(--der) + 10px);display:flex;gap:8px;pointer-events:none}\n.bil-mtop>*{pointer-events:auto}.bil-mtop span{flex:1;pointer-events:none}\n.bil-ic{width:46px;height:46px;min-width:46px;border-radius:50%}\n.bil-ic.no{opacity:.62}\n.bil-pmenu{position:relative;width:100%;max-height:100%;padding:70px max(16px,calc(50% - 264px)) calc(var(--sab,0px) + 14px);display:flex;flex-direction:column;gap:10px;background:linear-gradient(rgba(5,7,11,0),rgba(5,7,11,.72) 64px,rgba(5,7,11,.95) 150px,#05070b);animation:bilSube .5s cubic-bezier(.2,1.1,.4,1)}\n@keyframes bilSube{from{opacity:0;transform:translateY(60px)}}\n.bil-botones{display:flex;flex-direction:column;gap:10px}\n.bil-grande{position:relative;display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:54px;padding:8px 16px 11px;border-radius:17px;font:400 19px/1.1 'Russo One',Inter,sans-serif;letter-spacing:.2px;color:#2A1900;background:linear-gradient(#FFE38F,#F5BD38 52%,#DE9A17);box-shadow:inset 0 0 0 1.5px rgba(255,250,225,.6),inset 0 -4px 0 rgba(120,70,0,.24),0 5px 0 #8A5600,0 12px 20px rgba(0,0,0,.45);transition:transform .08s,box-shadow .08s}\n.bil-grande::before{content:'';position:absolute;left:10px;right:10px;top:4px;height:38%;border-radius:12px;background:linear-gradient(rgba(255,255,255,.62),rgba(255,255,255,.04));pointer-events:none}\n.bil-grande>*{position:relative}\n.bil-grande:active{transform:translateY(4px);box-shadow:inset 0 0 0 1.5px rgba(255,250,225,.5),0 1px 0 #8A5600,0 4px 8px rgba(0,0,0,.4)}\n.bil-grande.azul{color:#fff;text-shadow:0 1px 2px rgba(0,20,60,.5);background:linear-gradient(#5FB6FF,#2280E6 52%,#1561BE);box-shadow:inset 0 0 0 1.5px rgba(220,240,255,.45),inset 0 -4px 0 rgba(0,20,70,.25),0 5px 0 #0A3A78,0 12px 20px rgba(0,0,0,.45)}\n.bil-grande.verde{color:#fff;text-shadow:0 1px 2px rgba(0,50,10,.5);background:linear-gradient(#6FE08A,#27A84E 52%,#178038);box-shadow:inset 0 0 0 1.5px rgba(225,255,230,.45),inset 0 -4px 0 rgba(0,50,10,.25),0 5px 0 #0B5222,0 12px 20px rgba(0,0,0,.45)}\n.bil-grande.gris{color:#fff;background:linear-gradient(#4b566d,#2a3244 55%,#1f2634);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.2),0 5px 0 #0c1019,0 10px 18px rgba(0,0,0,.4)}\n.bil-grande.gris::before{opacity:.28}\n.bil-grande.b2{flex:1;font-size:16px;min-height:48px}\n.bil-dos{display:flex;gap:10px}.bil-dos .bil-grande{flex:1;padding-left:8px;padding-right:8px;font-size:16.5px}\n.bil-campo{display:flex;align-items:center;gap:10px;font-size:13px}\n.bil-campo input,.bil-ibm-in{flex:1;min-width:0;height:42px;padding:0 14px;border:0;border-radius:13px;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.2);color:#fff;font:600 16px/1 Inter,system-ui,sans-serif;outline:0;-webkit-user-select:text;user-select:text}\n.bil-campo .bil-ic{width:42px;height:42px;min-width:42px}.bil-campo .bil-ic svg{width:21px;height:21px}\n.bil-campo input:focus,.bil-ibm-in:focus{box-shadow:inset 0 0 0 2px var(--oro)}\n.bil-elige{display:flex;align-items:center;gap:10px}\n.bil-elige>span,.bil-campo>span{width:44px;flex:none;font:400 12.5px/1.1 'Russo One',sans-serif;color:#C9D2E2}\n.bil-ops{flex:1;display:flex;gap:8px;min-width:0}\n.bil-op{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;height:50px;padding:5px 5px 3px;border-radius:14px;background:rgba(255,255,255,.09);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.13);font-size:11.5px;line-height:1.35;transition:background .2s,box-shadow .2s}\n.bil-op span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}\n.bil-op i{display:block;width:100%;height:18px;border-radius:6px;box-shadow:inset 0 2px 2px rgba(255,255,255,.35),inset 0 -2px 3px rgba(0,0,0,.4)}\n.bil-op[data-taco] i{height:9px;border-radius:2px 5px 5px 2px;margin:4px 0 5px;-webkit-clip-path:polygon(0 30%,100% 0,100% 100%,0 70%);clip-path:polygon(0 30%,100% 0,100% 100%,0 70%)}\n.bil-op.on{background:rgba(246,196,83,.2);box-shadow:inset 0 0 0 2px var(--oro),0 0 14px rgba(246,196,83,.25)}\n.bil-rec{text-align:center;font-size:12.5px;color:#AEB8CA}.bil-rec:empty{display:none}\n\n/* ---------- ventanas ---------- */\n.bil-panel{position:relative;width:100%;max-width:372px;margin:auto;padding:22px 18px 18px;border-radius:26px;text-align:center;background:radial-gradient(120% 60% at 50% 0,#2b3550,#151b29 62%,#0d121c);box-shadow:inset 0 0 0 2px var(--oro),inset 0 3px 0 rgba(255,240,190,.35),0 0 34px rgba(246,196,83,.2),0 26px 60px rgba(0,0,0,.7);animation:bilVentana .36s cubic-bezier(.2,1.35,.4,1)}\n@keyframes bilVentana{from{opacity:0;transform:translateY(26px) scale(.88)}}\n.bil-panel h3{font:400 24px/1.15 'Russo One',Inter,sans-serif;margin-bottom:16px;color:#FFE08A;text-shadow:0 2px 0 rgba(0,0,0,.5)}\n.bil-panel h4{font:400 13px/1 'Russo One',sans-serif;color:#C9D2E2;text-align:left;margin:16px 2px 9px}\n.bil-fila{display:flex;gap:9px}\n.bil-tog:not(.bil-ic){flex:1;min-height:46px;padding:6px 10px;border-radius:14px;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.14);font-size:14px}\n.bil-tog.on:not(.bil-ic){background:rgba(61,220,132,.2);box-shadow:inset 0 0 0 1.5px rgba(90,235,150,.6)}\n.bil-reglas{text-align:left}.bil-reglas h3{text-align:center}\n.bil-reglas ul{padding-left:19px;margin-bottom:18px;font-weight:500;font-size:14px;line-height:1.45}.bil-reglas li{margin-bottom:8px}.bil-reglas li::marker{color:var(--oro)}\n.bil-retos,.bil-amigos{display:flex;flex-direction:column;gap:9px}\n.bil-amigo{justify-content:flex-start;font-size:15.5px}.bil-amigo small{font:600 12.5px/1 Inter,sans-serif;opacity:.75}\n.bil-nuevo{display:flex;gap:9px;margin:16px 0 12px}.bil-nuevo .bil-ibm-in{height:54px;text-align:center}.bil-nuevo .bil-retar{width:112px;flex:none}\n.bil-sala-m,.bil-ayuda,.bil-fin-m{font-weight:500;font-size:14px;line-height:1.45;color:#D5DCE8;margin:0 0 14px}\n.bil-sala-m:empty{display:none}\n.bil-incl{margin:12px 0 4px;font-size:13px;text-align:left}.bil-incl b{color:#FFD966}\n.bil-incl-barra{position:relative;height:40px;margin:2px 0;touch-action:none;cursor:pointer;--p:0}\n.bil-incl-barra::before{content:'';position:absolute;left:0;right:0;top:16px;height:8px;border-radius:4px;background:rgba(0,0,0,.45);box-shadow:inset 0 1px 3px rgba(0,0,0,.7),0 0 0 1px rgba(255,255,255,.14)}\n.bil-incl-relleno{position:absolute;left:0;top:16px;height:8px;border-radius:4px;width:calc(var(--p)*100%);background:linear-gradient(90deg,#F6C453,#FF8A3D)}\n.bil-incl-perilla{position:absolute;top:6px;left:calc(var(--p)*(100% - 28px));width:28px;height:28px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#e9e3d2 60%,#a49c86);box-shadow:0 3px 8px rgba(0,0,0,.5),0 0 0 3px var(--oro);transition:transform .12s}\n.bil-incl-barra.activa .bil-incl-perilla{transform:scale(1.16)}.bil-incl small{display:block;font-weight:500;opacity:.75;font-size:12px;line-height:1.35}\n.bil-bola-grande{position:relative;width:196px;height:196px;margin:16px auto 20px;border-radius:50%;background:radial-gradient(circle at 36% 28%,#fff,#f1ecdf 42%,#b9b3a2 82%,#7d786a);touch-action:none;box-shadow:0 14px 26px rgba(0,0,0,.5),0 0 0 4px rgba(246,196,83,.75)}\n.bil-bola-grande::before,.bil-bola-grande::after{content:'';position:absolute;background:rgba(0,0,0,.16)}\n.bil-bola-grande::before{left:50%;top:12%;bottom:12%;width:1.5px}.bil-bola-grande::after{top:50%;left:12%;right:12%;height:1.5px}\n.bil-bola-grande i{width:20px;height:20px;margin:-10px 0 0 -10px;box-shadow:0 0 0 4px rgba(211,33,31,.28),0 2px 4px rgba(0,0,0,.4)}\n.bil-lupa{position:absolute;width:110px;height:110px;border-radius:50%;overflow:hidden;box-shadow:0 0 0 3px var(--oro),0 8px 22px rgba(0,0,0,.6);background:#222;pointer-events:none;z-index:2}\n.bil-lupa-in{position:absolute;border-radius:50%;background:radial-gradient(circle at 36% 28%,#fff,#ece8dc 55%,#b9b4a6)}\n.bil-lupa-in::before{content:'';position:absolute;left:50%;top:12%;bottom:12%;width:1px;background:rgba(0,0,0,.18)}.bil-lupa-in::after{content:'';position:absolute;top:50%;left:12%;right:12%;height:1px;background:rgba(0,0,0,.18)}\n.bil-lupa-in i{width:30px;height:30px;margin:-15px 0 0 -15px;position:absolute;border-radius:50%;background:#d3211f;opacity:.9}\n.bil-lupa b{position:absolute;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:2px solid #111;box-shadow:0 0 0 1px #fff}\n.bil-copa{width:92px;height:92px;margin:-4px auto 8px;filter:drop-shadow(0 8px 12px rgba(0,0,0,.5));animation:bilCopa .7s cubic-bezier(.2,1.7,.4,1) .1s both}\n@keyframes bilCopa{from{opacity:0;transform:scale(.2) rotate(-25deg)}}\n.bil-fin h3{font-size:28px;margin-bottom:8px}\n.bil-fin.perdio .bil-copa{display:none}\n/* los controles quitan espacio en pantallas chicas */\n@media (max-width:379px){.bil-jug{grid-template-columns:minmax(0,1fr);padding-left:10px}.bil-cara{display:none}.bil-mini,.bil-gr{grid-column:1}.bil-btn{min-width:46px;height:46px}.bil-efecto{width:50px;height:50px}.bil-salir{min-width:42px;height:auto}.bil-op{font-size:11px}}\n@media (max-width:345px){.bil-elige>span,.bil-campo>span{width:33px;font-size:11.5px}.bil-elige,.bil-campo{gap:7px}.bil-ops{gap:5px}.bil-op{font-size:10.5px;padding-left:3px;padding-right:3px}.bil-campo input{padding:0 10px}.bil-campo .bil-ic{width:38px;height:38px;min-width:38px}.bil-nuevo .bil-retar{width:94px}.bil-nuevo .bil-ibm-in{padding:0 6px}.bil-nuevo .bil-ibm-in::placeholder{font-size:14px}}\n@media (orientation:portrait) and (max-height:700px){.bil-pmenu{gap:8px;padding-top:58px;padding-bottom:calc(var(--sab,0px) + 10px)}.bil-grande{min-height:48px;font-size:17px}.bil-op{height:46px}.bil-campo input{height:38px}.bil-der{gap:7px}}\n@media (orientation:landscape) and (max-height:620px){\n  .bil-velo{height:calc(var(--sat,0px) + 64px)}\n  .bil-arriba{top:calc(var(--sat,0px) + 8px);left:calc(var(--izq) + 76px);right:calc(var(--der) + 76px)}\n  .bil-jug{height:50px;grid-template-columns:34px minmax(0,1fr)}.bil-cara{width:34px;height:34px}.bil-cara svg{width:32px;height:32px}\n  .bil-fuerza{top:calc(var(--sat,0px) + 14px);bottom:calc(var(--sab,0px) + 12px)}\n  .bil-der{bottom:calc(var(--sab,0px) + 12px);gap:7px}.bil-btn{height:46px}.bil-efecto{width:48px;height:48px}.bil-salir{height:auto}\n  .bil-msg{bottom:calc(var(--sab,0px) + 9px);max-width:460px;padding:7px 16px;font-size:13px}\n  .bil-zoom{bottom:calc(var(--sab,0px) + 52px)}.bil-cae{top:calc(var(--sat,0px) + 64px)}\n  .bil-panel{padding:16px 18px 16px}.bil-panel h3{margin-bottom:10px}.bil-reglas ul{font-size:13px;line-height:1.36;margin-bottom:12px}.bil-reglas li{margin-bottom:5px}.bil-reglas .bil-grande{min-height:44px;font-size:17px}.bil-spin .bil-panel{max-width:600px;display:grid;grid-template-columns:1fr 200px;column-gap:20px;align-items:center;text-align:left}.bil-spin .bil-bola-grande{grid-column:2;grid-row:1/5;width:180px;height:180px;margin:6px auto}\n  .bil-copa{width:64px;height:64px}.bil-fin .bil-botones,.bil-pausa .bil-botones{display:grid;grid-template-columns:1fr 1fr;gap:12px}.bil-pausa .bil-panel,.bil-fin .bil-panel,.bil-red{max-width:520px}.bil-reglas{max-width:640px}\n}\n@media (orientation:landscape){\n  .bil-menu{align-items:flex-end;justify-content:center}\n  .bil-pmenu{width:min(54%,460px);max-width:none;margin:0;height:100%;justify-content:center;padding:calc(var(--sat,0px) + 62px) calc(var(--der) + 22px) calc(var(--sab,0px) + 14px) 74px;background:linear-gradient(90deg,rgba(5,7,11,0),rgba(5,7,11,.8) 70px,rgba(5,7,11,.94) 50%);overflow-y:auto;scrollbar-width:none}\n}\n@media (orientation:landscape) and (max-height:430px){.bil-pmenu{gap:7px;padding-top:calc(var(--sat,0px) + 58px)}.bil-pmenu .bil-botones{gap:8px}.bil-pmenu .bil-grande{min-height:42px;font-size:15.5px;padding-bottom:9px}.bil-op{height:44px;gap:3px}.bil-op i{height:16px}.bil-op[data-taco] i{margin:3px 0 4px}.bil-campo input{height:36px}}\n@media (min-width:700px) and (min-height:621px){.bil-jug{height:66px}.bil-btn{min-width:58px;height:58px}.bil-salir{height:auto}.bil-efecto{width:62px;height:62px}.bil-msg{font-size:16px}.bil-fuerza{width:62px}.bil-fz-barra{width:44px}.bil-jug b{font-size:16px}.bil-mini{grid-template-columns:repeat(7,minmax(0,20px))}}\n";
