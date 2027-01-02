/* ================= Juegos en 3D de la Sección 80 · motor común =================
   Lo usan Rintin Blast, Estiba y Sudoku (rintin.js, estiba.js y sudoku.js). Todo se arma con código: no hay modelos ni
   texturas de otros juegos. Usa three.js (three.min.js, licencia MIT, la misma del billar).
   - Pantalla completa: la escena llega hasta arriba; la franja de la hora se pinta del color de la orilla de la escena.
   - La calidad se ajusta sola: si el teléfono se traba baja la resolución y quita sombras; si no hay 3D se usa la versión sencilla. */
(() => {
  'use strict';
  const T = window.THREE, M = window.S80M3 = {};
  M.ambiente = { value: new T.Color(1, 1, 1) };                                // luz del día sobre el paisaje (cambia con el nivel en Estiba)
  M.reloj = { value: 0 };                                                     // tiempo del juego (lo leen los materiales que se mueven)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mez = (a, b, t) => a + (b - a) * t;
  M.clamp = clamp; M.mez = mez;
  M.suave = p => p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  M.sale = p => 1 - Math.pow(1 - p, 3);                                       // empieza rápido y frena
  M.rebota = p => { const c = 1.70158 * 1.2; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };   // se pasa tantito y regresa
  M.azar = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const col = c => new T.Color(c);
  const lin = c => col(c).convertSRGBToLinear();
  M.lin = lin;

  /* ---------- preferencias y calidad ---------- */
  const ALM = 's80_j3d';
  M.pref = () => { try { return Object.assign({ cal: 'auto' }, JSON.parse(localStorage.getItem(ALM) || '{}')); } catch (e) { return { cal: 'auto' }; } };
  M.guardarPref = o => { try { localStorage.setItem(ALM, JSON.stringify(Object.assign(M.pref(), o))); } catch (e) {} };

  /* ---------- luz de estudio precalculada (matcap) ----------
     R = luz suave (sombra → luz), G = reflejos nítidos de las lámparas, B = orilla. Cada figura la tiñe de su color,
     así se ve como dulce o esmalte brillante sin cargar al teléfono. */
  let MC = {};
  M.estudio = (tipo = 'dulce') => {
    if (MC[tipo]) return MC[tipo];
    const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data;
    const nor = a => { const l = Math.hypot(...a); return a.map(x => x / l); }, pun = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const clave = nor([-.45, .75, .62]), relleno = nor([.8, .15, .45]), suelo = nor([.1, -1, .25]);
    // ventana de luz: rectángulo redondeado en la dirección reflejada
    const caja = (R, dir, arriba, w, h, suav) => { const z = pun(R, dir); if (z <= 0) return 0; const der = nor([dir[2], 0, -dir[0]]), up = [dir[1] * der[2] - dir[2] * der[1], dir[2] * der[0] - dir[0] * der[2], dir[0] * der[1] - dir[1] * der[0]];
      const x = pun(R, der) / z, y = pun(R, up) / z, q = Math.pow(Math.pow(Math.abs(x) / w, 4) + Math.pow(Math.abs(y) / h, 4), .25); return 1 - sm(1 - suav, 1 + suav, q); };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let x = (i + .5) / n * 2 - 1, y = 1 - (j + .5) / n * 2, r = Math.hypot(x, y); if (r > .985) { x *= .985 / r; y *= .985 / r; r = .985; }
      const z = Math.sqrt(1 - x * x - y * y), N = [x, y, z], R = [2 * z * x, 2 * z * y, 2 * z * z - 1];   // reflejo de la vista (0,0,1)
      const fr = Math.pow(1 - z, 3);
      let dif, esp, ori;
      if (tipo === 'metal') {
        const cielo = sm(-.25, .9, R[1]), franja = sm(.1, .0, Math.abs(R[1] + .08));
        dif = .12 + .62 * cielo + .1 * Math.max(0, pun(N, clave)) - .25 * franja; esp = .95 * caja(R, nor([-.5, .75, .55]), 0, .34, .5, .25) + .5 * caja(R, nor([.85, .2, .5]), 0, .12, .8, .3) + .1 * cielo; ori = fr;
      } else {
        const k = Math.max(0, pun(N, clave) * .62 + .38), f = Math.max(0, pun(N, relleno)), s = Math.max(0, pun(N, suelo));
        dif = .1 + .78 * Math.pow(k, 1.25) + .12 * f + .13 * s; dif *= mez(1, .82, fr);
        esp = .92 * caja(R, nor([-.52, .78, .5]), 0, .3, .42, .16) + .34 * caja(R, nor([.72, .62, .45]), 0, .1, .34, .3) + .12 * caja(R, nor([.15, -.85, .55]), 0, .9, .16, .6) + .22 * fr * sm(-.1, .8, R[1]);
        ori = fr;
      }
      const o = (j * n + i) * 4; d[o] = clamp(dif, 0, 1) * 255; d[o + 1] = clamp(esp, 0, 1) * 255; d[o + 2] = clamp(ori, 0, 1) * 255; d[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const t = new T.CanvasTexture(c); t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true;
    return (MC[tipo] = t);
  };

  /* material «dulce»: color por uniforme, por vértice o por copia (instancias); `tinte` mezcla hacia otro color (destellos) */
  const VS = `
    varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vA; varying vec3 vP;
    #ifdef CON_DATO
      attribute vec2 dato; varying vec2 vD;   // x = destello, y = opacidad
    #endif
    #ifdef CON_COLOR
      attribute vec3 tono; attribute float tine;   // tine: 1 = esa parte toma el color de la copia
    #endif
    #ifdef GEMA
      varying vec3 vO; varying vec3 vE;
    #endif
    uniform vec3 color3;
    #ifdef VIENTO
      uniform float reloj; uniform float viento;
    #endif
    #ifdef NIEBLA
      varying float vF; uniform vec2 niebla;
    #endif
    void main() {
      vec4 p = vec4(position, 1.0); vec3 n = normal;
      #ifdef VIENTO
        #ifdef USE_INSTANCING
          float fa = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .4;
        #else
          float fa = 0.0;
        #endif
        float ha = max(0.0, position.y); p.x += sin(reloj * 1.7 + fa + position.y * .6) * viento * ha * ha; p.z += cos(reloj * 1.3 + fa * 1.3) * viento * .6 * ha * ha;
      #endif
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; mat3 im = mat3(instanceMatrix); n = im * (n / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])));
      #endif
      vec3 c = color3;
      #ifdef CON_COLOR
        c *= tono;
      #endif
      #ifdef USE_INSTANCING_COLOR
        #ifdef CON_COLOR
          c = mix(c, c * instanceColor, tine);
        #else
          c *= instanceColor;
        #endif
      #endif
      #ifdef GEMA
        mat4 mo = modelViewMatrix;
        #ifdef USE_INSTANCING
          mo = modelViewMatrix * instanceMatrix;
        #endif
        vO = position; vec3 tr = -mo[3].xyz; vE = vec3(dot(mo[0].xyz, tr), dot(mo[1].xyz, tr), dot(mo[2].xyz, tr)) / dot(mo[0].xyz, mo[0].xyz);
      #endif
      vC = c; vP = position;
      #ifdef CON_DATO
        vD = dato;
      #endif
      vec4 mv = modelViewMatrix * p; vV = -mv.xyz; vN = normalMatrix * n; gl_Position = projectionMatrix * mv;
      #ifdef NIEBLA
        vF = smoothstep(niebla.x, niebla.y, -mv.z);
      #endif
    }`;
  const FS = `
    precision highp float;
    varying vec3 vN; varying vec3 vV; varying vec3 vC; varying vec3 vP;
    #ifdef CON_DATO
      varying vec2 vD;
    #endif
    #ifdef NIEBLA
      varying float vF; uniform vec3 nieblaCol;
    #endif
    #ifdef AMBIENTE
      uniform vec3 ambiente;
    #endif
    #ifdef MADERA
      uniform sampler2D veta; uniform vec3 corte;
    #endif
    uniform sampler2D mc; uniform float brillo; uniform float opaco; uniform float luz; uniform vec3 luzCol; uniform float orilla; uniform vec3 destCol; uniform float dest; uniform float hondo; uniform float propio;
    #ifdef GEMA
      varying vec3 vO; varying vec3 vE;
      // rayo que entra a la gema, rebota en las caras del fondo y sale: de ahí salen los destellos de adentro
      vec3 cara(int i) { float a = float(i) * 0.7853982; bool q = (i - (i / 2) * 2) == 1; return q ? normalize(vec3(cos(a), sin(a), -0.62)) : normalize(vec3(cos(a), sin(a), -1.05)); }
    #endif
    void main() {
      vec3 v = normalize(vV), n = normalize(vN);
      #ifdef DOBLE
        if (!gl_FrontFacing) n = -n;
      #endif
      #ifdef PLANO
        n = normalize(cross(dFdx(vV), dFdy(vV))); if (dot(n, v) < 0.0) n = -n;
      #endif
      vec3 x = normalize(vec3(v.z, 0.0, -v.x)), y = cross(v, x);
      vec3 m = texture2D(mc, vec2(dot(x, n), dot(y, n)) * 0.493 + 0.5).rgb;
      vec3 b = vC;
      #ifdef MADERA
        b *= pow(texture2D(veta, corte.z > 0.5 ? vec2(vP.z, vP.y * 0.8 + vP.x) * corte.xy : vec2(vP.x, vP.y * 0.8 + vP.z) * corte.xy).rgb, vec3(2.2));
      #endif
      float d = clamp(m.r * luz, 0.0, 1.4);
      vec3 som = b * mix(vec3(0.42), b, hondo) * 0.62, cla = mix(b, vec3(1.0), 0.1) * 1.16;   // sombra más saturada, luz más clara
      vec3 c = d < 0.66 ? mix(som, b, d / 0.66) : mix(b, cla, (d - 0.66) / 0.34);
      #ifdef GEMA
        vec3 no = normalize(cross(dFdx(vO), dFdy(vO))), ve = normalize(vO - vE); if (dot(no, ve) > 0.0) no = -no;
        vec3 ra = refract(ve, no, 0.5), po = vO; vec3 me = vec3(0.0); float br = 0.0;
        for (int k = 0; k < 2; k++) { float tm = 9.0; vec3 nm = vec3(0.0, 0.0, 1.0);
          for (int i = 0; i < 8; i++) { vec3 pn = cara(i); float de = dot(ra, pn); if (de > 0.001) { float t = (0.52 - dot(po, pn)) / de; if (t > 0.002 && t < tm) { tm = t; nm = pn; } } }
          if (ra.z > 0.001) { float t = (0.44 - po.z) / ra.z; if (t > 0.002 && t < tm) { tm = t; nm = vec3(0.0, 0.0, 1.0); } }
          po += ra * min(tm, 3.0); ra = reflect(ra, nm); float l = ra.y * 0.5 + 0.5 + ra.x * 0.22; br += smoothstep(0.35, 0.95, l) * (k == 0 ? 0.75 : 0.45); me += nm; }
        c = mix(b * b * 0.8, mix(b, vec3(0.35, 0.85, 1.0), 0.28) * 1.1, clamp(br * 0.85, 0.0, 1.0)); c += (b * 0.7 + 0.3) * pow(clamp(br - 0.7, 0.0, 1.0), 2.0) * 0.8; c *= 0.66 + d * 0.5;
      #endif
      c = mix(c, b, propio);
      c += b * m.b * orilla + luzCol * m.g * brillo;
      #ifdef AMBIENTE
        c *= ambiente;
      #endif
      float a = opaco;
      #ifdef CON_DATO
        c = mix(c, destCol, clamp(vD.x, 0.0, 1.0)); a *= vD.y;
      #endif
      c = mix(c, destCol, dest);
      #ifdef NIEBLA
        c = mix(c, nieblaCol, vF);
      #endif
      #ifdef VIDRIO
        a = clamp(a + m.b * 0.5 + m.g * 0.9, 0.0, 1.0);
      #endif
      gl_FragColor = vec4(c, a);
      #include <encodings_fragment>
    }`;
  M.dulce = (o = {}) => {
    const m = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, defines: {}, extensions: { derivatives: !!(o.plano || o.gema) },
      uniforms: { mc: { value: M.estudio(o.estudio || 'dulce') }, color3: { value: lin(o.color || '#ffffff') }, brillo: { value: o.brillo != null ? o.brillo : .95 }, opaco: { value: o.opaco != null ? o.opaco : 1 }, luz: { value: o.luz || 1 },
        luzCol: { value: lin(o.luzCol || '#ffffff') }, orilla: { value: o.orilla != null ? o.orilla : .55 }, destCol: { value: lin(o.destCol || '#ffffff') }, dest: { value: 0 }, hondo: { value: o.hondo != null ? o.hondo : .75 }, propio: { value: o.propio || 0 }, reloj: M.reloj, ambiente: M.ambiente, viento: { value: o.viento || 0 }, niebla: { value: new T.Vector2(...(o.niebla || [50, 200])) }, nieblaCol: { value: lin(o.nieblaCol || '#bfe4ff') } } });
    if (o.tonos) m.defines.CON_COLOR = 1;
    if (o.datos) m.defines.CON_DATO = 1;
    if (o.plano) m.defines.PLANO = 1;
    if (o.gema) m.defines.GEMA = 1;
    if (o.viento) m.defines.VIENTO = 1;
    if (o.ambiente) m.defines.AMBIENTE = 1;
    if (o.madera) { m.defines.MADERA = 1; m.uniforms.veta = { value: o.madera }; m.uniforms.corte = { value: new T.Vector3(...(o.corte || [.1, .1, 0])) }; }   // veta: textura de madera; corte: escala y sentido
    if (o.niebla) m.defines.NIEBLA = 1;
    if (o.vidrio) m.defines.VIDRIO = 1;
    if (o.doble) { m.defines.DOBLE = 1; m.side = T.DoubleSide; }
    if (o.opaco != null && o.opaco < 1 || o.vidrio || o.transp) { m.transparent = true; m.depthWrite = !!o.escribe; }
    return m;
  };

  /* ---------- geometría ---------- */
  // junta varias geometrías en una (cada parte puede llevar su color en `tono`)
  M.juntar = partes => {
    let n = 0, k = 0; const gs = partes.map(p => { const g = p.g.index ? p.g : (() => { const a = p.g.clone(); a.setIndex([...Array(a.attributes.position.count).keys()]); return a; })(); n += g.attributes.position.count; k += g.index.count; return { g, c: p.c ? lin(p.c) : new T.Color(1, 1, 1), m: p.m, t: p.t ? 1 : 0 }; });
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), K = new Float32Array(n), U = new Float32Array(n * 2), I = new (n > 65535 ? Uint32Array : Uint16Array)(k); let o = 0, oi = 0; const v = new T.Vector3(), nm = new T.Matrix3();
    gs.forEach(({ g, c, m, t }) => {
      const p = g.attributes.position, q = g.attributes.normal, u = g.attributes.uv; if (m) nm.getNormalMatrix(m);
      const espejo = m && m.determinant() < 0, tn = g.attributes.tono, ti = g.attributes.tine;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); v.toArray(P, (o + i) * 3); v.fromBufferAttribute(q, i); if (m) v.applyMatrix3(nm).normalize(); v.toArray(N, (o + i) * 3); C[(o + i) * 3] = c.r * (tn ? tn.getX(i) : 1); C[(o + i) * 3 + 1] = c.g * (tn ? tn.getY(i) : 1); C[(o + i) * 3 + 2] = c.b * (tn ? tn.getZ(i) : 1); K[o + i] = t || (ti ? ti.getX(i) : 0); if (u) { U[(o + i) * 2] = u.getX(i); U[(o + i) * 2 + 1] = u.getY(i); } }
      for (let i = 0; i < g.index.count; i += 3) { const a = g.index.getX(i) + o, b = g.index.getX(i + 1) + o, e = g.index.getX(i + 2) + o; I[oi++] = a; I[oi++] = espejo ? e : b; I[oi++] = espejo ? b : e; }
      o += p.count;
    });
    const r = new T.BufferGeometry(); r.setAttribute('position', new T.BufferAttribute(P, 3)); r.setAttribute('normal', new T.BufferAttribute(N, 3)); r.setAttribute('tono', new T.BufferAttribute(C, 3)); r.setAttribute('tine', new T.BufferAttribute(K, 1)); r.setAttribute('uv', new T.BufferAttribute(U, 2)); r.setIndex(new T.BufferAttribute(I, 1)); return r;
  };
  M.mat = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
  // suaviza una orilla cerrada de puntos (redondea puntas)
  M.redondear = (pts, n, pasadas) => {
    const L = [0]; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    let r = []; for (let k = 0; k < n; k++) { const s = k / n * L[pts.length]; let i = 0; while (L[i + 1] < s) i++; const t = (s - L[i]) / (L[i + 1] - L[i]), a = pts[i], b = pts[(i + 1) % pts.length]; r.push([mez(a[0], b[0], t), mez(a[1], b[1], t)]); }
    for (let q = 0; q < pasadas; q++) r = r.map((p, i) => { const a = r[(i + n - 1) % n], b = r[(i + 1) % n]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
    return r;
  };
  // figura inflada: de la orilla hacia el centro sube como almohada; adelante y atrás
  M.inflar = (orilla, { c = [0, 0], alto = .3, atras = alto * .8, m = 10, a = 2.2, b = 2.1, filo = .0, centro = null } = {}) => {
    const n = orilla.length, P = [], I = [], f = t => Math.pow(Math.max(0, 1 - Math.pow(t, a)), 1 / b);
    const anillo = (lado) => { const base = P.length / 3; P.push(c[0], c[1], lado * (lado > 0 ? alto : atras) * (centro ? centro(0) : 1));
      for (let j = 1; j <= m; j++) { const t = Math.sin(j / m * Math.PI / 2), z = (f(t) * (1 - filo) + filo * (j < m ? 1 : 0)) * (centro ? centro(t) : 1); for (let i = 0; i < n; i++) P.push(mez(c[0], orilla[i][0], t), mez(c[1], orilla[i][1], t), lado * (lado > 0 ? alto : atras) * (j === m ? 0 : z)); }
      const at = (j, i) => base + 1 + (j - 1) * n + (i % n);
      for (let i = 0; i < n; i++) { lado > 0 ? I.push(base, at(1, i), at(1, i + 1)) : I.push(base, at(1, i + 1), at(1, i)); for (let j = 1; j < m; j++) { const q = at(j, i), w = at(j, i + 1), e = at(j + 1, i), r = at(j + 1, i + 1); lado > 0 ? I.push(q, e, r, q, r, w) : I.push(q, r, e, q, w, r); } } };
    // la orilla debe ir en sentido contrario al reloj
    let ar = 0; for (let i = 0; i < n; i++) { const p = orilla[i], q = orilla[(i + 1) % n]; ar += p[0] * q[1] - q[0] * p[1]; } if (ar < 0) orilla = orilla.slice().reverse();
    anillo(1); anillo(-1);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    // la orilla de adelante y la de atrás comparten normal (sin costura)
    const N = g.attributes.normal, h = P.length / 6, v = new T.Vector3(), w = new T.Vector3(); for (let i = 0; i < n; i++) { const p = 1 + (m - 1) * n + i, q = h + p; v.fromBufferAttribute(N, p); w.fromBufferAttribute(N, q); v.add(w).normalize(); N.setXYZ(p, v.x, v.y, v.z); N.setXYZ(q, v.x, v.y, v.z); }
    return g;
  };
  // caja con orillas redondas
  M.caja = (w, h, d, r = .1, s = 3) => {
    const k = s * 2 + 1, g = new T.BoxGeometry(1, 1, 1, k, k, k), p = g.attributes.position, N = g.attributes.normal, v = new T.Vector3(), q = new T.Vector3(), m = .5 / k; r = Math.min(r, w / 2, h / 2, d / 2);
    const b = [w / 2 - r, h / 2 - r, d / 2 - r], sg = x => x < 0 ? -1 : 1;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); q.set(v.x - sg(v.x) * m, v.y - sg(v.y) * m, v.z - sg(v.z) * m).normalize();
      p.setXYZ(i, b[0] * sg(v.x) + q.x * r, b[1] * sg(v.y) + q.y * r, b[2] * sg(v.z) + q.z * r); N.setXYZ(i, q.x, q.y, q.z);
    }
    g.computeBoundingSphere(); return g;
  };
  // perfil girado (barril, botella, globo)
  M.curva = (pts, n) => new T.SplineCurve(pts.map(p => new T.Vector2(...p))).getPoints(n).map(p => [Math.max(0, p.x), p.y]);
  M.torno = (pts, n = 24) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), n);
})();

/* Juegos en 3D · pantalla completa, calidad, tiempo, efectos de luz, migas, letreros, ventanas y sonido (lo usan los tres juegos) */
(() => {
  'use strict';
  const T = window.THREE, M = window.S80M3, doc = document, clamp = M.clamp, mez = M.mez;
  const E = (t, c, h) => { const e = doc.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  M.el = E;
  M.num = n => Math.round(n).toLocaleString('es-MX');

  // la franja de la hora (iPhone) y la pantalla completa (Android) las maneja ui.js; un juego puede cambiar el color a medio juego
  M.franja = c => { if (window.__franja) window.__franja(c); };

  /* estilos y letras de los juegos: se ponen una sola vez */
  let FU = null;
  M.fuentes = () => FU || (FU = (async () => {
    if (M.css) { const e = E('style'); e.textContent = M.css; doc.head.append(e); }
    if (doc.fonts && doc.fonts.load) await Promise.race([Promise.all(['400 20px "Lilita One"', '700 20px "Baloo 2"', '400 20px "Russo One"'].map(f => doc.fonts.load(f).catch(() => 0))), new Promise(r => setTimeout(r, 2500))]);
  })());

  /* ---------- ¿qué tan bueno es el teléfono? ---------- */
  M.adivina = ren => {
    let gpu = ''; try { const g = ren.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); gpu = x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; } catch (e) {}
    const mem = navigator.deviceMemory || 8, nuc = navigator.hardwareConcurrency || 4;
    if (/swiftshader|llvmpipe|software|mali-4|mali-t|adreno \(tm\) [34]|powervr sgx|vivante|videocore/i.test(gpu) || mem <= 2) return 'baja';
    if (/adreno \(tm\) 5|adreno \(tm\) 6[01]|mali-g5|mali-g3|powervr/i.test(gpu) || mem <= 4 || nuc <= 4 && /android/i.test(navigator.userAgent)) return 'media';
    return 'alta';
  };
  const TOPE = { alta: 3, media: 1.75, baja: 1.15 }, HORNOS = new WeakMap();   // HORNOS: las texturas que se dibujan en el teléfono, para volver a hacerlas

  /* ---------- abrir la pantalla de un juego ---------- */
  M.abrir = o => {
    const raiz = E('div', 'j3 ' + (o.clase || ''), '<canvas class="j3-cv"></canvas><div class="j3-letras" aria-hidden="true"></div><div class="j3-hud"></div><div class="j3-capas"></div>');
    raiz.style.backgroundColor = o.franja; doc.body.append(raiz); if (window.S80SinGestos) S80SinGestos(raiz.querySelector('.j3-cv'));
    const cv = raiz.querySelector('.j3-cv'), pref = M.pref();
    const J = { raiz, cv, hud: raiz.querySelector('.j3-hud'), letras: raiz.querySelector('.j3-letras'), capas: raiz.querySelector('.j3-capas'), t: 0, w: 0, h: 0, escala: 1, vivo: true, pausa: false };
    let ren;
    try { ren = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' }); }
    catch (e) { raiz.remove(); throw e; }
    ren.outputEncoding = T.sRGBEncoding; ren.sortObjects = true; J.ren = ren;
    J.auto = pref.cal === 'auto'; J.cal = !J.auto ? pref.cal : Date.now() - (pref.ligero || 0) < 2592e5 ? 'baja' : M.adivina(ren);   // ligero: hace menos de 3 días el teléfono cerró la app al abrir un juego
    if (M.forzarCal) { J.cal = M.forzarCal; J.auto = false; }
    J.escena = new T.Scene(); J.cam = new T.PerspectiveCamera(o.fov || 30, 1, .5, o.lejos || 400);
    M.reloj.value = 0;
    const r0 = () => Math.min(window.devicePixelRatio || 1, TOPE[J.cal]);
    const puntos = () => { let r = r0() * J.escala; const max = J.cal === 'alta' ? 3.6e6 : J.cal === 'media' ? 1.7e6 : 8e5; r = Math.min(r, Math.sqrt(max / (J.w * J.h))); return Math.max(.7, r); };
    J.medir = () => {
      const w = raiz.clientWidth, h = raiz.clientHeight; if (!w || !h) return;
      J.w = w; J.h = h; J.ancho = w > h * 1.08;   // pantalla acostada
      const s = getComputedStyle(doc.documentElement), n = k => parseFloat(getComputedStyle(raiz).getPropertyValue(k)) || 0;
      const pr = J.hud; J.sat = parseFloat(getComputedStyle(pr).paddingTop) || 0; J.sab = parseFloat(getComputedStyle(pr).paddingBottom) || 0; J.sal = parseFloat(getComputedStyle(pr).paddingLeft) || 0; J.sar = parseFloat(getComputedStyle(pr).paddingRight) || 0;
      raiz.classList.toggle('j3-ancho', J.ancho); raiz.classList.toggle('j3-baja', h < 620);
      ren.setPixelRatio(puntos()); ren.setSize(w, h, false); J.cam.aspect = w / h; J.cam.clearViewOffset(); J.cam.updateProjectionMatrix();
      if (o.medir) o.medir(J); J.sucio = true;
    };
    let espM = 0; const alMedir = () => { J.medir(); clearTimeout(espM); espM = setTimeout(() => J.vivo && J.medir(), 380); };
    addEventListener('resize', alMedir); addEventListener('orientationchange', alMedir);

    /* tiempo del juego: todo lo animado va con este reloj (si la app se esconde, se detiene solo) */
    const tar = []; J.tareas = tar;
    J.tras = (ms, fn) => { const k = { t: J.t + ms / 1000, fn }; tar.push(k); return k; };
    J.quita = k => { const i = tar.indexOf(k); if (i >= 0) tar.splice(i, 1); };
    J.anima = (ms, fn, { espera = 0, ease = null } = {}) => new Promise(res => { tar.push({ t: J.t + espera / 1000, d: ms / 1000, a: fn, e: ease, res }); });
    J.esp = ms => new Promise(res => J.tras(ms, res));
    const correr = () => {
      for (let i = 0; i < tar.length; i++) { const k = tar[i]; if (J.t < k.t) continue;
        if (k.a) { const p = Math.min(1, (J.t - k.t) / k.d); k.a(k.e ? k.e(p) : p, p); if (p < 1) continue; tar.splice(i--, 1); k.res(); }
        else { tar.splice(i--, 1); k.fn(); } }
    };
    let raf = 0, ult = 0, n = 0, suma = 0, js = 0, sonda = null, sondeo = -1e9;
    const baja = p => { if (J.escala > .5) { J.escala *= p > 34 ? .72 : .86; ren.setPixelRatio(puntos()); ren.setSize(J.w, J.h, false); } else if (!J.sencilla) { J.sencilla = true; if (o.sencilla) o.sencilla(J); } };
    /* si el teléfono no alcanza, baja la resolución por pasos; si aun así va lento, quita adornos. Con el ahorro de batería el iPhone solo deja 30 cuadros por segundo
       (S80Ritmo): eso no es lentitud. Si aparece a media partida se comprueba dejando de pintar 9 cuadros: si siguen saliendo 30, el límite es del teléfono. */
    const medidor = ms => {
      if (!J.auto || ms > 300 || J.t < 2.2 || doc.hidden) return; n++; suma += ms; if (n < 50) return;
      const p = suma / n, c = js / n; n = suma = js = 0; J.ms = p; if (p <= (window.S80Ritmo ? 42 : 23)) return;
      if (!window.S80Ritmo && p > 30 && p < 37 && c < 14 && performance.now() - sondeo > 2e4) { sonda = []; return; }
      baja(p);
    };
    const sondear = ms => { sonda.push(ms); if (sonda.length < 9) return; const s = sonda.slice(2).sort((a, b) => a - b)[3]; sonda = null; sondeo = performance.now(); js = 0; if (s > 30.5 && s < 36.5) window.S80Ritmo = 33.3; else baja(33); };
    const paso = t => {
      if (!J.vivo) return; raf = requestAnimationFrame(paso);
      const real = t - ult; if (real < 11) return; ult = t;   // pantallas de 120 Hz: con 60 basta y gasta menos pila
      if (doc.hidden || J.pausa || J.caido) return;
      const c0 = performance.now(), dt = clamp(real / 1000, 0, .05); J.t += dt; M.reloj.value = J.t; correr(); if (!J.vivo) return;
      const pinta = o.paso(dt, J.t, J); if (sonda) { J.sucio = true; return sondear(real); } if (pinta === false && !J.sucio) return; J.sucio = false;
      if (!M.sinPintar) ren.render(J.escena, J.cam); js += performance.now() - c0; medidor(real);   // sinPintar: solo lo usan las pruebas
    };
    J.pinta = () => ren.render(J.escena, J.cam); M.actual = J;
    J.andar = () => { J.medir(); ult = performance.now(); raf = requestAnimationFrame(paso); };
    /* si el teléfono le quita la tarjeta gráfica al juego (pasa al volver de otra app) el juego queda en pausa, se arma otra vez y sigue donde iba;
       si no regresa en 3 segundos, se abre de nuevo */
    let espG = 0; const esperaG = () => { clearTimeout(espG); if (!doc.hidden) espG = setTimeout(() => { if (J.vivo && J.caido && o.perdido) o.perdido(); }, 3000); };
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!J.vivo) return; J.caido = true; if (raf && o.alVer) o.alVer(false); esperaG(); });
    cv.addEventListener('webglcontextrestored', () => {
      if (!J.vivo) return; J.caido = false; clearTimeout(espG); if (!raf) return o.perdido && o.perdido();   // se fue mientras cargaba
      try { (HORNOS.get(ren) || []).forEach(f => f()); J.medir(); J.sucio = true; } catch (x) { console.error(x); if (o.perdido) o.perdido(); }
    });

    /* de la escena a la pantalla y al revés */
    const v = new T.Vector3(), ray = new T.Raycaster(), pun = new T.Vector2();
    J.px = (x, y, z, obj) => { v.set(x, y, z); if (obj) obj.localToWorld(v); v.project(J.cam); return [(v.x + 1) / 2 * J.w, (1 - v.y) / 2 * J.h]; };
    J.rayo = (x, y) => { pun.set(x / J.w * 2 - 1, 1 - y / J.h * 2); ray.setFromCamera(pun, J.cam); return ray; };
    // punto del mundo que se ve en (x,y) de la pantalla a la distancia d de la cámara
    J.mundo = (x, y, d, out = new T.Vector3()) => { out.set(x / J.w * 2 - 1, 1 - y / J.h * 2, .5).unproject(J.cam).sub(J.cam.position).normalize(); const f = new T.Vector3(); J.cam.getWorldDirection(f); return out.multiplyScalar(d / out.dot(f)).add(J.cam.position); };

    /* letreros (puntos, ¡Genial!…) */
    J.letrero = (txt, x, y, clase = '', ms = 1100) => { if (J.letras.childElementCount > 14) J.letras.firstChild.remove(); const e = E('div', 'j3-l ' + clase); const s = E('span'); s.textContent = txt; e.append(s); e.style.left = clamp(x, 8, J.w - 8) + 'px'; e.style.top = y + 'px'; J.letras.append(e);
      const a = e.offsetWidth / 2 + 6, xx = clamp(x, a, J.w - a); if (a * 2 < J.w) e.style.left = xx + 'px';
      if (/^rb-l/.test(clase)) {   // dos letreros que salen juntos no se enciman: el segundo se acomoda arriba o abajo del primero
        const h = e.offsetHeight, otros = [...J.letras.children].filter(q => q !== e && q.sitio); let yy = y, dir = 0;
        for (let k = 0; k < 6; k++) { const q = otros.map(q => q.sitio).find(([X, Y, A, H]) => Math.abs(X - xx) < A + a - 8 && Math.abs(Y - yy) < (H + h) * .5); if (!q) break; dir = dir || (yy >= q[1] ? 1 : -1); yy = q[1] + dir * (q[3] + h) * .54; }
        e.sitio = [xx, yy, a, h]; e.style.top = yy + 'px';
      }
      e.style.animationDuration = ms + 'ms'; J.tras(ms, () => e.remove()); return e; };

    /* ventanas (niveles, reglas, fin…); con una ventana abierta la franja de la hora también se oscurece, para que empate */
    J.franja = o.franja; const sobre = (c, k, a) => { const x = new T.Color(c), y = new T.Color(k); return '#' + x.lerp(y, a).getHexString(); };
    const tinte = () => { let c = J.franja; [...J.capas.children].forEach(f => { if (!f.ido) c = f.classList.contains('entera') ? f.dataset.color || J.franja : sobre(c, '#0C0A34', f.classList.contains('clara') ? .3 : .58); }); M.franja(c); }; J.tinte = tinte;
    J.capa = (nodo, { clase = '', fuera = true, alCerrar = null } = {}) => {
      const f = E('div', 'j3-capa ' + clase); f.append(nodo); J.capas.append(f); requestAnimationFrame(() => f.classList.add('ver')); tinte();
      f.cerrar = () => { if (f.ido) return; f.ido = true; f.classList.remove('ver'); tinte(); setTimeout(() => f.remove(), 240); if (alCerrar) alCerrar(); };
      f.addEventListener('click', ev => { if (fuera && ev.target === f || ev.target.closest('[data-cerrar]')) f.cerrar(); });
      return f;
    };
    J.cerrarCapas = () => [...J.capas.children].forEach(f => f.cerrar ? f.cerrar() : f.remove());

    /* retratos: la misma figura 3D como imagen para los botones y las ventanas */
    J.retrato = (obj, { px = 160, cam = null, luz = null } = {}) => {
      const z = px * 2, rt = new T.WebGLRenderTarget(z, z, { encoding: T.sRGBEncoding }), es = new T.Scene(); es.add(obj);
      const c = cam || (() => { const k = new T.PerspectiveCamera(24, 1, .1, 50); k.position.z = 5.6; return k; })();
      const ca = ren.getClearAlpha(), cc = ren.getClearColor(new T.Color()); ren.setClearColor(0, 0); ren.setRenderTarget(rt); ren.clear(); ren.render(es, c);
      const b = new Uint8Array(z * z * 4); ren.readRenderTargetPixels(rt, 0, 0, z, z, b); ren.setRenderTarget(null); ren.setClearColor(cc, ca); rt.dispose();
      const k = doc.createElement('canvas'); k.width = k.height = z; const g = k.getContext('2d'), im = g.createImageData(z, z);
      for (let y = 0; y < z; y++) for (let x = 0; x < z; x++) { const i = (y * z + x) * 4, j = ((z - 1 - y) * z + x) * 4, a = b[j + 3]; const s = a ? 255 / a : 0; im.data[i] = Math.min(255, b[j] * s); im.data[i + 1] = Math.min(255, b[j + 1] * s); im.data[i + 2] = Math.min(255, b[j + 2] * s); im.data[i + 3] = a; }
      g.putImageData(im, 0, 0); const q = doc.createElement('canvas'); q.width = q.height = px; const h = q.getContext('2d'); h.imageSmoothingQuality = 'high'; h.drawImage(k, 0, 0, px, px); return q.toDataURL('image/png');
    };

    /* que no se apague la pantalla mientras juega */
    let luz = null; const prende = async () => { try { if (navigator.wakeLock && J.vivo && !doc.hidden) { luz = await navigator.wakeLock.request('screen'); if (!J.vivo) luz.release(); } } catch (e) {} };
    const alVer = () => { ult = performance.now(); if (!doc.hidden) prende(); if (J.caido) esperaG(); if (o.alVer) o.alVer(!doc.hidden); }; doc.addEventListener('visibilitychange', alVer); prende();

    J.cerrar = () => {
      if (!J.vivo) return; J.vivo = false; cancelAnimationFrame(raf); clearTimeout(espG); removeEventListener('resize', alMedir); removeEventListener('orientationchange', alMedir); doc.removeEventListener('visibilitychange', alVer);
      try { if (luz) luz.release(); } catch (e) {} if (o.alCerrar) o.alCerrar(); tar.length = 0;
      J.escena.traverse(x => { if (x.geometry) x.geometry.dispose(); const m = x.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(q => { if (q.map) q.map.dispose(); q.dispose(); }); });
      raiz.classList.add('j3-sale');
      setTimeout(() => { raiz.remove(); try { ren.dispose(); ren.forceContextLoss(); } catch (e) {} }, 220);
    };
    return J;
  };

  /* ---------- cielo y fondos lisos: van al fondo de todo, en colores exactos (la fila de arriba empata con la franja) ---------- */
  M.fondo = (frag, uni = {}) => {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 1, 3, -1, 1, -1, 3, 1], 3));
    const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: Object.assign({ reloj: M.reloj, asp: { value: 1 } }, uni), vertexShader: 'varying vec2 q; void main(){ q = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: 'precision highp float; varying vec2 q; uniform float reloj; uniform float asp;\n' + frag });
    const f = new T.Mesh(g, m); f.frustumCulled = false; f.renderOrder = -100; return f;
  };

  /* ---------- luces: destellos, humo, estrellitas, rayos y estelas, todo en un solo dibujo ---------- */
  let ATL = null;
  const atlas = () => {
    if (ATL) return ATL; const z = 128, c = doc.createElement('canvas'); c.width = z * 4; c.height = z * 2; const g = c.getContext('2d');
    // rojo = blancura del centro, alfa = forma
    const pon = (i, f) => { const im = g.createImageData(z, z); for (let y = 0; y < z; y++) for (let x = 0; x < z; x++) { const u = (x + .5) / z * 2 - 1, v = (y + .5) / z * 2 - 1, [a, w] = f(u, v), k = (y * z + x) * 4; im.data[k] = clamp(w, 0, 1) * 255; im.data[k + 3] = clamp(a, 0, 1) * 255; } g.putImageData(im, (i % 4) * z, Math.floor(i / 4) * z); };
    const s = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    pon(0, (u, v) => { const r = Math.hypot(u, v), k = Math.max(0, 1 - r); return [k * k * (1 + k) * .5 + Math.pow(k, 6) * .5, Math.pow(k, 3)]; });                                 // resplandor
    pon(1, (u, v) => { const r = Math.hypot(u, v), k = Math.max(0, 1 - r), e = Math.exp(-Math.abs(u) * 26) * Math.max(0, 1 - Math.abs(v)) + Math.exp(-Math.abs(v) * 26) * Math.max(0, 1 - Math.abs(u)); return [Math.min(1, e * Math.pow(k, .6) + Math.pow(k, 5)), Math.min(1, e * .8 + Math.pow(k, 4))]; });   // destello de 4 puntas
    pon(2, (u, v) => { const r = Math.hypot(u, v); return [s(.62, .86, r) * (1 - s(.88, .98, r)), s(.78, .88, r) * .7]; });                                                   // anillo
    pon(3, (u, v) => { const a = Math.atan2(v, u), r = Math.hypot(u, v) * (1 + .09 * Math.sin(a * 5) + .06 * Math.sin(a * 9 + 1)); return [(1 - s(.45, .95, r)) * .9, s(.9, -.3, v) * .5]; });       // humo
    pon(4, (u, v) => { const k = Math.exp(-v * v * 14) * (1 - Math.pow(Math.abs(u), 6)); return [k, Math.exp(-v * v * 70)]; });                                                // haz
    pon(5, (u, v) => { const a = Math.atan2(u, -v), r = Math.hypot(u, v), q = ((a / (Math.PI * 2) * 5) % 1 + 1) % 1, t = Math.abs(q - .5) * 2, lim = mez(.4, .92, Math.pow(t, 1.35)); return [1 - s(lim - .07, lim, r), .35 + .5 * (1 - r)]; });   // estrellita
    pon(6, (u, v) => { const r = Math.hypot(u, v); return [(1 - s(.8, .9, r)) * .35 + s(.6, .84, r) * (1 - s(.84, .93, r)) * .65 + (Math.hypot(u + .35, v + .4) < .16 ? .8 : 0), .8]; });   // burbuja
    pon(7, (u, v) => { const r = Math.hypot(u, v), a = Math.atan2(v, u); return [Math.max(0, 1 - r) * (0.35 + .65 * Math.pow(Math.abs(Math.cos(a * 6)), 3)) * (1 - s(.7, 1, r)) * 1.2, Math.pow(Math.max(0, 1 - r), 4)]; });   // rayos de sol
    const t = new T.CanvasTexture(c); t.premultiplyAlpha = false; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; return (ATL = t);
  };
  M.TIPO = { luz: 0, destello: 1, anillo: 2, humo: 3, haz: 4, estrella: 5, burbuja: 6, sol: 7 };
  M.luces = (max = 500, { tapar = false, orden = 50 } = {}) => {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n, k) => { const a = new T.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    const pa = mk(3, 'pa'), pb = mk(3, 'pb'), cl = mk(4, 'cl'), da = mk(4, 'da'), ad = mk(1, 'ad');
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: tapar, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { at: { value: atlas() } },
      vertexShader: `attribute vec3 pa; attribute vec3 pb; attribute vec4 cl; attribute vec4 da; attribute float ad; varying vec2 u; varying vec4 c; varying float w;
        void main(){ vec4 A = modelViewMatrix * vec4(pa, 1.), B = modelViewMatrix * vec4(pb, 1.); vec2 d = B.xy - A.xy; float L = length(d); vec2 x = L > 1e-3 ? d / L : vec2(cos(da.z), sin(da.z)), y = vec2(-x.y, x.x);
          vec2 o = x * position.x * (L + da.x) + y * position.y * da.y; gl_Position = projectionMatrix * vec4((A.xyz + B.xyz) * .5 + vec3(o, 0.), 1.); float k = da.w; u = (vec2(mod(k, 4.), 1. - floor(k / 4.)) + position.xy * .97 + .5) * vec2(.25, .5); c = cl; w = ad; }`,
      fragmentShader: 'precision highp float; uniform sampler2D at; varying vec2 u; varying vec4 c; varying float w; void main(){ vec4 t = texture2D(at, u); float a = t.a * c.a; gl_FragColor = vec4(mix(c.rgb, vec3(1.), t.r) * a, a * (1. - w)); }' });
    const malla = new T.Mesh(g, m); malla.frustumCulled = false; malla.renderOrder = orden;
    const L = [], tmp = new T.Color(), cols = {}; const color = c => cols[c] || (cols[c] = (tmp.set(c), [tmp.r, tmp.g, tmp.b]));
    let n = 0; const pone = (ax, ay, az, bx, by, bz, sx, sy, r, k, c, a, w) => { if (n >= max || a <= .004) return; let i = n * 3; pa.array[i] = ax; pa.array[i + 1] = ay; pa.array[i + 2] = az; pb.array[i] = bx; pb.array[i + 1] = by; pb.array[i + 2] = bz; i = n * 4; cl.array[i] = c[0]; cl.array[i + 1] = c[1]; cl.array[i + 2] = c[2]; cl.array[i + 3] = a; da.array[i] = sx; da.array[i + 1] = sy; da.array[i + 2] = r; da.array[i + 3] = k; ad.array[n] = w; n++; };
    const S = { malla, L, color,
      // partícula con vida propia
      nueva: o => { if (L.length > max * .9) L.splice(0, 20); const p = { k: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, fr: 0, s: .5, s1: null, an: 1, r: 0, vr: 0, vida: .6, a: 1, ad: 1, t: -(o.espera || 0), sube: .12, ...o, c: color(o.c || '#ffffff') }; L.push(p); return p; },
      // dibujo de un solo cuadro (resplandores fijos, haces, rayos)
      una: (x, y, z, s, k, c, a = 1, r = 0, w = 1, an = 1) => pone(x, y, z, x, y, z, s, s * an, r, k, color(c), a, w),
      haz: (a, b, ancho, c, al = 1, k = 4, w = 1) => pone(a[0], a[1], a[2], b[0], b[1], b[2], 0, ancho, 0, k, color(c), al, w),
      empieza: () => { n = 0; },
      paso: dt => {
        for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.t += dt; if (p.t < 0) continue; const q = p.t / p.vida; if (q >= 1) { L.splice(i, 1); continue; }
          if (p.fr) { const f = Math.exp(-p.fr * dt); p.vx *= f; p.vy *= f; p.vz *= f; } p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.vr * dt;
          const s = p.s1 == null ? p.s * (1 - q * q) : mez(p.s, p.s1, 1 - (1 - q) * (1 - q)), a = p.a * Math.min(1, q / p.sube) * (p.s1 == null ? 1 : 1 - q * q); pone(p.x, p.y, p.z, p.x, p.y, p.z, s, s * p.an, p.r, p.k, p.c, a, p.ad); }
        g.instanceCount = n; [pa, pb, cl, da, ad].forEach(a => { a.updateRange.count = n * a.itemSize; a.needsUpdate = true; });
      } };
    return S;
  };

  /* ---------- copias: muchas figuras iguales en un solo dibujo ---------- */
  M.copias = (geo, mat, max) => {
    const g = geo.clone ? geo : geo, m = new T.InstancedMesh(g, mat, max); m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); m.instanceColor.setUsage(T.DynamicDrawUsage);
    let dato = null; if (mat.defines && mat.defines.CON_DATO) { dato = new T.InstancedBufferAttribute(new Float32Array(max * 2), 2); dato.setUsage(T.DynamicDrawUsage); g.setAttribute('dato', dato); }
    let n = 0; const c1 = new T.Color(1, 1, 1);
    return { malla: m, empieza: () => { n = 0; }, pon: (mx, c, dest = 0, op = 1) => { if (n >= max) return; mx.toArray(m.instanceMatrix.array, n * 16); (c || c1).toArray(m.instanceColor.array, n * 3); if (dato) { dato.array[n * 2] = dest; dato.array[n * 2 + 1] = op; } n++; },
      fin: () => { m.count = n; m.visible = n > 0; if (!n) return; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; if (dato) dato.needsUpdate = true; }, cuantas: () => n };
  };

  /* ---------- migas: pedazos que salen volando, giran, rebotan y caen ---------- */
  M.migas = (geo, mat, max = 160) => {
    const K = M.copias(geo, mat, max), L = [], mx = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), s = new T.Vector3(), cols = {};
    const col = c => cols[c] || (cols[c] = M.lin(c));
    return { malla: K.malla, L, nueva: o => { if (L.length >= max) L.shift(); L.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 18, rx: Math.random() * 6, ry: Math.random() * 6, rz: 0, wx: (Math.random() - .5) * 16, wy: (Math.random() - .5) * 16, wz: (Math.random() - .5) * 10, s: .12, an: 1, vida: 1, piso: null, t: -(o.espera || 0), ...o, c: col(o.c || '#ffffff') }); },
      paso: dt => { K.empieza(); for (let i = L.length - 1; i >= 0; i--) { const o = L[i]; o.t += dt; if (o.t < 0) continue; const k = o.t / o.vida; if (k >= 1) { L.splice(i, 1); continue; }
        o.vy -= o.g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.gz) o.vz -= o.gz * dt; if (o.piso != null && o.y < o.piso && o.vy < 0) { o.y = o.piso; o.vy *= -.42; o.vx *= .7; o.vz *= .7; o.wx *= .5; o.wz *= .5; } if (o.fondo != null && o.z < o.fondo && o.vz < 0) { o.z = o.fondo; o.vz *= -.4; }
        o.rx += o.wx * dt; o.ry += o.wy * dt; o.rz += o.wz * dt; const z = o.s * (k > .7 ? (1 - k) / .3 : 1); mx.compose(p.set(o.x, o.y, o.z), q.setFromEuler(e.set(o.rx, o.ry, o.rz)), s.set(z, z * o.an, z * (o.fl || 1))); K.pon(mx, o.c); } K.fin(); } };
  };

  /* ---------- sombra suave pegada al piso (muchas a la vez) ---------- */
  let SOM = null;
  /* ---------- texturas hechas aquí con la tarjeta gráfica (madera, papel…): se dibujan una vez y se repiten sin costura ---------- */
  M.RUIDO = `float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); } float n(vec2 p, vec2 P){ vec2 i = floor(p), f = fract(p), a = mod(i, P), b = mod(i + 1., P); f = f * f * (3. - 2. * f); return mix(mix(h(a), h(vec2(b.x, a.y)), f.x), mix(h(vec2(a.x, b.y)), h(b), f.x), f.y); } float fb(vec2 p, vec2 P){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n(p, P); p *= 2.; P *= 2.; a *= .5; } return s; }
    vec3 madera(vec2 q, float se, vec3 o, vec3 c){ float w = fb(q * vec2(3., 6.) + se, vec2(3., 6.)), an = .5 + .5 * sin(6.28318 * (q.y * 12. + w * 6.)), fi = fb(q * vec2(6., 150.) + se * 2., vec2(6., 150.)), po = smoothstep(.55, .7, fb(q * vec2(22., 290.) + se * 3., vec2(22., 290.))); vec3 k = mix(o, c, clamp(.18 + an * .55 + w * .35, 0., 1.)); return k * (.78 + .44 * fi) * (1. - po * .26); }\n`;
  M.cocer = (ren, f) => { f(); HORNOS.set(ren, [...(HORNOS.get(ren) || []), f]); };   // se dibuja una vez y se repite si el teléfono le quita la tarjeta gráfica al juego
  M.horno = (ren, frag, w, h = w) => {
    const rt = new T.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, depthBuffer: false, stencilBuffer: false }), es = new T.Scene(), ca = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'precision highp float; varying vec2 q;\n' + M.RUIDO + frag }), g = new T.PlaneGeometry(2, 2); es.add(new T.Mesh(g, m)); es.children[0].frustumCulled = false;
    const cocer = () => { const a = ren.getRenderTarget(); ren.setRenderTarget(rt); ren.render(es, ca); ren.setRenderTarget(a); g.dispose(); m.dispose(); }; cocer(); HORNOS.set(ren, [...(HORNOS.get(ren) || []), cocer]); rt.texture.anisotropy = Math.min(8, ren.capabilities.getMaxAnisotropy()); return rt.texture;
  };
  M.sombras = (max, { color = '#0a1030', a = .5, cuadro = 0 } = {}) => {
    const k = cuadro ? 'c' : 'r'; SOM = SOM || {};
    if (!SOM[k]) { const z = 64, c = doc.createElement('canvas'); c.width = c.height = z; const g = c.getContext('2d'), im = g.createImageData(z, z); for (let y = 0; y < z; y++) for (let x = 0; x < z; x++) { const u = Math.abs((x + .5) / z * 2 - 1), v = Math.abs((y + .5) / z * 2 - 1), r = cuadro ? Math.pow(Math.pow(u, 5) + Math.pow(v, 5), .2) : Math.hypot(u, v), t = clamp((1 - r) / (cuadro ? .34 : .95), 0, 1); im.data[(y * z + x) * 4 + 3] = t * t * (3 - 2 * t) * 255; } g.putImageData(im, 0, 0); SOM[k] = new T.CanvasTexture(c); }
    const m = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: SOM[k], color: M.lin(color), transparent: true, opacity: a, depthWrite: false }), max); m.frustumCulled = false; m.count = 0; let n = 0; m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.material.map = SOM[k]; const disp = m.material.dispose.bind(m.material); m.material.dispose = () => { m.material.map = null; disp(); };   // la textura se reutiliza
    return { malla: m, empieza: () => { n = 0; }, pon: mx => { if (n < max) mx.toArray(m.instanceMatrix.array, n++ * 16); }, fin: () => { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; } };
  };

  /* ---------- sonido hecho con el sintetizador del teléfono ---------- */
  /* ---------- música hecha aquí: un secuenciador chico. Cada compás es [acorde, 16 pasos de melodía con «.» de silencio] ---------- */
  const SEMI = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, ALT = { '#': 1, b: -1 }, ACO = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 10], maj7: [0, 4, 11], m7: [0, 3, 10], sus: [0, 5, 7] };
  M.hz = s => 440 * Math.pow(2, (s - 9) / 12);   // semitonos desde el do central
  const nota = n => { const m = /^([a-g])([#b]?)(\d)$/.exec(n); return m ? SEMI[m[1]] + (ALT[m[2]] || 0) + (m[3] - 4) * 12 : null; };
  M.musica = (A, { ppm, vol = .3, compases, toca, swing = .08 }) => {
    const C = compases.map(([ac, me]) => { const m = /^([A-G])([#b]?)(.*)$/.exec(ac); return { raiz: SEMI[m[1].toLowerCase()] + (ALT[m[2]] || 0), ac: ACO[m[3]], me: me.trim().split(/\s+/).map(nota) }; }); let p = 0, t = 0, g = null;
    return { C, paso: (on, rapido = 1) => { if (!on || !A.cx || A.cx.state !== 'running') { t = 0; if (!on) p &= ~15; return; } if (!g) { g = A.cx.createGain(); g.gain.value = vol; g.connect(A.sal); } const d = 60 / (ppm * rapido) / 4; if (t < A.t) t = A.t + .06; while (t < A.t + .3) { const k = p & 15; toca({ A, g, t, d, k, n: p >> 4, c: C[(p >> 4) % C.length] }); t += d * (k % 2 ? 1 - swing : 1 + swing); p++; } } };
  };
  M.sonido = () => {
    let cx = null, sal = null, rui = null; const ult = {};
    const A = { vol: .5,
      act: () => { if (!cx) { try { cx = new (window.AudioContext || window.webkitAudioContext)(); sal = cx.createGain(); sal.gain.value = A.vol; const co = cx.createDynamicsCompressor(); sal.connect(co); co.connect(cx.destination); const n = cx.sampleRate; rui = cx.createBuffer(1, n, n); const d = rui.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } catch (e) { cx = null; } } if (cx && cx.state === 'suspended') cx.resume(); return cx; },
      get t() { return cx ? cx.currentTime : 0; }, get cx() { return cx; }, get sal() { return sal; },
      tono: (tipo, f0, f1, t, dur, vol, at = .004, dest = sal) => { const o = cx.createOscillator(), g = cx.createGain(); o.type = tipo; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .03); },
      soplo: (t, dur, vol, tipo, f0, f1 = f0, q = 1, at = .004, dest = sal) => { const s = cx.createBufferSource(), f = cx.createBiquadFilter(), g = cx.createGain(); s.buffer = rui; f.type = tipo; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * .4); s.stop(t + dur + .03); },
      libre: (k, s = .04) => { const t = A.t; if (ult[k] && t - ult[k] < s) return false; ult[k] = t; return true; },
      cerrar: () => { try { if (cx) cx.close(); } catch (e) {} cx = null; } };
    return A;
  };
  const vib = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
  M.vibra = vib;
})();

/* Rintin Blast 3D · figuras, poderes y obstáculos (modelos hechos con código) */
(() => {
  'use strict';
  const T = window.THREE, M = window.S80M3, mat = M.mat;
  const PI = Math.PI;
  const P3 = M.rintin = M.rintin || {};
  P3.COL = ['#F0103A', '#FFBE08', '#0F78F5', '#16AE2C', '#A424EE', '#FF7A00'];   // colores de cada figura
  P3.CLARO = ['#FF7A90', '#FFF08A', '#8FD8FF', '#9CF08A', '#EBA8FF', '#FFD07A'];
  const fino = () => P3.fino !== false;
  const esf = (r, a = 18, b = 12) => new T.SphereGeometry(r, fino() ? a : Math.round(a * .65), fino() ? b : Math.round(b * .65));
  const cil = (r1, r2, h, n = 20) => new T.CylinderGeometry(r1, r2, h, fino() ? n : Math.round(n * .7));
  const corazon = n => { const pts = []; for (let i = 0; i < 120; i++) { const a = i / 120 * PI * 2, s = Math.sin(a); pts.push([16 * s * s * s / 17.2, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2.2) / 16.4]); } return M.redondear(pts, n, 2); };
  const estrella = (n, r1 = 1.08, r2 = .56, p = 5) => { const pts = []; for (let i = 0; i < 10; i++) { const a = PI / 2 + i * PI / 5, r = i % 2 ? r2 : r1; pts.push([Math.cos(a) * r, Math.sin(a) * r - .05]); } return M.redondear(pts, n, p); };

  /* ---------- las seis figuras (miden cerca de 2 de lado; la casilla las achica) ---------- */
  P3.figura = (t, N = fino() ? 52 : 34, m = fino() ? 8 : 5) => {
    const c = P3.COL[t];
    if (t === 0) return M.juntar([{ g: M.inflar(corazon(N).map(([x, y]) => [x * .92, y * .92]), { c: [0, .12], alto: .46, m, a: 2.3, b: 2 }), c }]);
    if (t === 1) return M.juntar([{ g: M.inflar(estrella(N + 8), { c: [0, -.05], alto: .48, m, a: 1.5, b: 1.55 }), c }]);
    if (t === 2) return M.juntar([{ g: diamante(), c }]);
    if (t === 3) {   // trébol: tres hojas de corazón y tallo
      const h = M.inflar(corazon(Math.round(N * .62)).map(([x, y]) => [x * .56, y * .5]), { c: [0, .07], alto: .36, m: Math.max(5, m - 3), a: 2.3, b: 2 });
      const pon = (ang, d) => mat(Math.cos(ang) * d, Math.sin(ang) * d + .1, 0, 0, 0, ang - PI / 2);
      const curva = new T.CatmullRomCurve3([new T.Vector3(0, .1, -.05), new T.Vector3(.02, -.42, -.03), new T.Vector3(.11, -.72, 0), new T.Vector3(.26, -.95, .02)]);
      return M.juntar([{ g: h, m: pon(PI / 2, .46), c }, { g: h, m: pon(PI / 2 + PI * 2 / 3, .5), c }, { g: h, m: pon(PI / 2 - PI * 2 / 3, .5), c }, { g: new T.TubeGeometry(curva, 10, .115, 8, false), c: '#0E8A22' }, { g: esf(.125, 10, 8), m: mat(.26, -.95, .02), c: '#0E8A22' }]);
    }
    if (t === 4) {   // flor: cinco pétalos y centro amarillo
      const pet = []; for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2; pet.push([Math.cos(a) * .42, Math.sin(a) * .47]); }
      const p = M.inflar(pet, { alto: .34, m: fino() ? 5 : 3, a: 2.3, b: 2 }), partes = [];
      for (let i = 0; i < 5; i++) { const a = PI / 2 + i * PI * 2 / 5; partes.push({ g: p, m: mat(Math.cos(a) * .55, Math.sin(a) * .55, 0, 0, 0, a - PI / 2), c }); }
      partes.push({ g: esf(.31), m: mat(0, 0, .13, 0, 0, 0, 1, 1, .95), c: '#FFC414' });
      return M.juntar(partes);
    }
    // sol: centro y doce rayos
    const ray = M.inflar(M.redondear([[-.23, 0], [.23, 0], [0, .48]], fino() ? 15 : 9, 1), { c: [0, .13], alto: .17, m: 3, a: 1.8, b: 1.7 }), partes = [];
    for (let i = 0; i < 12; i++) { const a = i * PI / 6; partes.push({ g: ray, m: mat(Math.cos(a) * .6, Math.sin(a) * .6, 0, 0, 0, a - PI / 2, i % 2 ? .92 : 1.05), c: '#FFA30A' }); }
    partes.push({ g: esf(.69, 24, 14), m: mat(0, 0, 0, 0, 0, 0, 1, 1, .62), c });
    return M.juntar(partes);
  };
  function diamante() {   // gema tallada: mesa, corona de triángulos y fondo en punta
    const A8 = (r, z, k, gira = 0) => { const L = []; for (let i = 0; i < 8; i++) { const a = i * PI / 4 + gira, q = i % 2 ? k : 1; L.push([Math.cos(a) * r * q, Math.sin(a) * r * q, z]); } return L; };
    const mesa = A8(.56, .44, .8), med = A8(.84, .28, .86, PI / 8).map((p, i) => p), cint = A8(1.04, .07, .82), cin2 = cint.map(p => [p[0], p[1], -.02]), P = [], tri = (a, b, c) => P.push(...a, ...b, ...c);
    const medio = med.map((p, i) => { const a = i * PI / 4 + PI / 8; return [Math.cos(a) * .76, Math.sin(a) * .76, .29]; });
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, h = (i + 7) % 8;
      tri(mesa[i], medio[i], mesa[j]);                                   // estrella
      tri(mesa[i], medio[h], cint[i]); tri(mesa[i], cint[i], medio[i]);   // bisel
      tri(medio[i], cint[i], cint[j]);                                   // orilla
      tri(cint[i], cin2[i], cin2[j]); tri(cint[i], cin2[j], cint[j]);
      tri(cin2[i], [0, 0, -.52], cin2[j]);
    }
    for (let i = 1; i < 7; i++) tri(mesa[0], mesa[i], mesa[i + 1]);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
  }

  /* ---------- poderes ---------- */
  P3.poder = {
    // cohete acostado (apunta a la derecha); el parado es el mismo girado
    cohete() {
      const cuerpo = new T.LatheGeometry([[0, -.72], [.3, -.72], [.36, -.62], [.4, -.3], [.41, .1], [.39, .34]].map(p => new T.Vector2(...p)), fino() ? 26 : 16);
      const punta = new T.LatheGeometry([[.4, .34], [.37, .52], [.3, .72], [.18, .92], [.06, 1.02], [0, 1.04]].map(p => new T.Vector2(...p)), fino() ? 26 : 16);
      const aro = (r, y, h) => ({ g: new T.CylinderGeometry(r, r, h, fino() ? 26 : 16, 1, true), m: mat(0, y, 0) });
      const aleta = new T.ExtrudeGeometry((() => { const s = new T.Shape(); s.moveTo(.3, -.2); s.quadraticCurveTo(.66, -.42, .72, -.95); s.quadraticCurveTo(.5, -.84, .3, -.76); s.closePath(); return s; })(), { depth: .07, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 2, curveSegments: 8 }); aleta.translate(0, 0, -.035);
      const L = [{ g: cuerpo, c: '#FFFFFF' }, { g: punta, c: '#FFFFFF', t: 1 }, { ...aro(.425, .3, .09), c: '#FFC21A' }, { ...aro(.418, -.02, .17), c: '#FFFFFF', t: 1 }, { ...aro(.405, -.4, .17), c: '#FFFFFF', t: 1 }, { g: cil(.24, .32, .2), m: mat(0, -.8, 0), c: '#4A5068' }];
      for (let i = 0; i < 4; i++) L.push({ g: aleta, m: mat(0, 0, 0, 0, i * PI / 2 + PI / 4, 0), c: '#FFFFFF', t: 1 });
      L.push({ g: esf(.15, 14, 10), m: mat(0, .12, .36, 0, 0, 0, 1, 1, .5), c: '#9BE4FF' }, { g: new T.TorusGeometry(.16, .04, 8, 18), m: mat(0, .12, .385), c: '#FFC21A' });
      const g = M.juntar(L); g.applyMatrix4(mat(0, 0, 0, 0, 0, -PI / 2)); return g;
    },
    barril() {   // barril con aros de metal y mecha
      const per = []; for (let i = 0; i <= 12; i++) { const y = i / 12 * 2 - 1; per.push([.56 + .2 * Math.cos(y * PI / 2 * .92), y * .8]); }
      const g0 = new T.LatheGeometry(per.map(p => new T.Vector2(...p)), fino() ? 28 : 18); const L = [{ g: g0, c: '#FFFFFF', t: 1 }];
      const r = y => .575 + .2 * Math.cos(y / .8 * PI / 2 * .92);
      [-.62, -.3, .3, .62].forEach(y => L.push({ g: new T.TorusGeometry(r(y), .05, 8, fino() ? 32 : 20), m: mat(0, y, 0, PI / 2), c: '#FFD24A' }));
      L.push({ g: cil(.56, .56, .06, 24), m: mat(0, .78, 0), c: '#8A5A22' }, { g: cil(.56, .56, .06, 24), m: mat(0, -.78, 0), c: '#8A5A22' }, { g: cil(.1, .12, .14, 12), m: mat(0, .86, 0), c: '#5A6078' });
      const cu = new T.CatmullRomCurve3([new T.Vector3(0, .88, 0), new T.Vector3(.02, 1.02, 0), new T.Vector3(.16, 1.1, .02), new T.Vector3(.26, 1.04, .05)]); L.push({ g: new T.TubeGeometry(cu, 10, .045, 7), c: '#F4E6C8' });
      L.push({ g: M.inflar(M.redondear([[0, .3], [.07, .08], [.3, .06], [.11, -.06], [.19, -.28], [0, -.13], [-.19, -.28], [-.11, -.06], [-.3, .06], [-.07, .08]], 40, 1), { alto: .07, m: 4 }), m: mat(0, 0, .765, 0, 0, 0, .9), c: '#FFF3B0' });
      return M.juntar(L);
    },
    bomba() {   // bola de espejos de colores
      const L = [], cs = P3.COL, n = fino() ? 8 : 6; L.push({ g: esf(.8, 22, 14), c: '#171430' });
      const q = M.caja(1, 1, 1, .22, 1);
      for (let i = 0; i < n; i++) { const la = (i + .5) / n * PI - PI / 2, k = Math.max(3, Math.round(Math.cos(la) * n * 2)); for (let j = 0; j < k; j++) { const lo = j / k * PI * 2 + i * .3, w = PI * 2 * Math.cos(la) * .84 / k * .86, h = PI / n * .84 * .86; L.push({ g: q, m: new T.Matrix4().makeRotationFromEuler(new T.Euler(-la, lo, 0, 'YXZ')).multiply(mat(0, 0, .82, 0, 0, 0, w, h, .12)), c: cs[(i * 2 + j) % 6] }); } }
      return M.juntar(L);
    },
    estrella() {   // estrella mágica: arcoíris
      const g = M.inflar(estrella(fino() ? 70 : 40), { c: [0, -.05], alto: .5, m: fino() ? 9 : 5, a: 1.5, b: 1.55 }), r = M.juntar([{ g }]), p = r.attributes.position, c = r.attributes.tono;
      const ar = ['#FF2E4C', '#FF8A00', '#FFD60A', '#2ECC40', '#18A0FF', '#A432F0'].map(M.lin);
      for (let i = 0; i < p.count; i++) { const a = (Math.atan2(p.getY(i) + .05, p.getX(i)) / (PI * 2) + 1) * 6 % 6, k = Math.floor(a), t = a - k, q = ar[k % 6].clone().lerp(ar[(k + 1) % 6], t), w = Math.max(0, 1 - Math.hypot(p.getX(i), p.getY(i) + .05) * 2.4); q.lerp(new T.Color(1, 1, 1), w * .8); c.setXYZ(i, q.r, q.g, q.b); }
      return r;
    },
    rayo() {
      const pts = [[.28, 1.04], [-.56, -.1], [-.06, -.1], [-.3, -1.04], [.62, .22], [.1, .22], [.46, 1.04]];
      const s = new T.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); s.closePath();
      const g = new T.ExtrudeGeometry(s, { depth: .26, bevelEnabled: true, bevelSize: .1, bevelThickness: .12, bevelSegments: fino() ? 4 : 2 }); g.translate(0, 0, -.13);
      return M.juntar([{ g, c: '#FFFFFF', t: 1 }]);
    }
  };

  /* ---------- obstáculos (llenan la casilla: 1 de lado) ---------- */
  P3.caja = (rota = 0) => {   // caja de madera con marcos; rota = con una tabla zafada
    const L = [], mad = '#C98440', osc = '#9A5B22', cl = '#E2A65E', cla = '#F2D9A0';
    L.push({ g: M.caja(.8, .8, .62, .04, 1), c: '#7A4416' });
    for (let i = 0; i < 4; i++) L.push({ g: M.caja(.19, .8, .07, .025, 1), m: mat(-.315 + i * .21, rota && i === 1 ? -.03 : 0, .3, 0, 0, rota && i === 1 ? .1 : 0), c: i % 2 ? mad : cl });
    [[0, .375], [0, -.375]].forEach(([x, y], k) => L.push({ g: M.caja(.94, .17, .13, .035, 1), m: mat(x, y + (rota && k ? -.02 : 0), .33, 0, 0, rota && k ? -.06 : 0), c: osc }));
    [[-.385, 0], [.385, 0]].forEach(([x, y]) => L.push({ g: M.caja(.17, .94, .12, .035, 1), m: mat(x, y, .315), c: mad }));
    if (!rota) L.push({ g: M.caja(.9, .14, .1, .03, 1), m: mat(0, 0, .345, 0, 0, PI / 4), c: cl });
    else L.push({ g: M.caja(.4, .14, .1, .03, 1), m: mat(-.2, -.2, .36, .1, -.2, PI / 4 + .15), c: cl }, { g: M.caja(.28, .14, .1, .03, 1), m: mat(.25, .22, .37, -.2, .25, PI / 4 - .25), c: cl });
    [[-.385, .375], [.385, .375], [-.385, -.375], [.385, -.375]].forEach(([x, y]) => L.push({ g: new T.SphereGeometry(.035, 8, 6), m: mat(x, y, .4, 0, 0, 0, 1, 1, .6), c: cla }));
    return M.juntar(L);
  };
  P3.hielo = () => M.juntar([{ g: M.caja(.93, .93, .62, .13, fino() ? 3 : 2), c: '#7FD6FF' }]);
  P3.hieloAdentro = () => {   // copo de nieve y burbujas dentro del cubo
    const L = [], b = M.caja(1, 1, 1, .3, 1), R = M.azar(7), B = (x, y, l, a, w = .055) => L.push({ g: b, m: mat(x, y, .3, 0, 0, a, l, w, .05), c: '#FFFFFF' });
    for (let i = 0; i < 6; i++) { const a = i * PI / 3 + PI / 6, c = Math.cos(a), s = Math.sin(a); B(c * .155, s * .155, .31, a); [.17, .25].forEach((d, k) => [1, -1].forEach(q => { const e = a + q * .95, l = k ? .09 : .12; B(c * d + Math.cos(e) * l / 2, s * d + Math.sin(e) * l / 2, l, e, .042); })); }
    for (let i = 0; i < 7; i++) { const a = R() * 6.28, d = .3 + R() * .1; L.push({ g: new T.SphereGeometry(.022 + R() * .02, 6, 4), m: mat(Math.cos(a) * d, Math.sin(a) * d, .1 + R() * .1), c: '#EAF9FF' }); }
    return M.juntar(L);
  };
  P3.cadena = () => {   // dos cadenas cruzadas y candado dorado
    const L = [], es = new T.TorusGeometry(.085, .03, fino() ? 8 : 6, fino() ? 16 : 12);
    for (const d of [1, -1]) for (let i = 0; i < 8; i++) { const t = (i + .5) / 8 - .5; if (Math.abs(t) < .13) continue; L.push({ g: es, m: new T.Matrix4().makeRotationZ(d * PI / 4).multiply(mat(t * 1.2, 0, .02 * d, i % 2 ? PI / 2 : 0, 0, 0, 1.15, .8, 1)), c: i % 2 ? '#C4CCDA' : '#A9B3C6' }); }
    L.push({ g: M.caja(.3, .25, .15, .05, 2), m: mat(0, -.03, .06), c: '#FFC21A' }, { g: new T.TorusGeometry(.095, .03, 8, 16, PI), m: mat(0, .09, .06), c: '#D7DCE8' }, { g: new T.SphereGeometry(.035, 10, 8), m: mat(0, -.01, .135, 0, 0, 0, 1, 1, .5), c: '#6A3E00' }, { g: M.caja(.028, .08, .03, .01, 1), m: mat(0, -.05, .135), c: '#6A3E00' });
    return M.juntar(L);
  };
  P3.gelatina = () => M.juntar([{ g: M.caja(.95, .95, .2, .1, 3), c: '#FF4FA8' }]);
})();

/* Rintin Blast 3D · la feria: cielo, pasto, carpa, rueda de la fortuna, globo, árboles y el puesto que sostiene el tablero */
(() => {
  'use strict';
  const T = window.THREE, M = window.S80M3, mat = M.mat, PI = Math.PI, P3 = M.rintin;
  const CIELO = P3.CIELO = '#1B7FE3';   // color exacto de la orilla de arriba (también pinta la franja de la hora)
  const PISO = P3.PISO = -6.25;
  const NIE = { niebla: [58, 190], nieblaCol: '#CDEBFF' };

  // gajos de colores alternados alrededor de un eje (carpa, globo, sombrilla)
  const gajos = P3.gajos = (perfil, n, cols, seg = 2) => { const L = [], pts = perfil.map(p => new T.Vector2(...p)); for (let i = 0; i < n; i++) L.push({ g: new T.LatheGeometry(pts, seg, i / n * PI * 2, PI * 2 / n), c: cols[i % cols.length] }); return M.juntar(L); };

  P3.feria = (J, nivelDetalle) => {
    const F = { grupo: new T.Group(), anim: [] }, G = F.grupo, fino = nivelDetalle === 'alta', R = M.azar(21);
    const S = (o = {}) => M.dulce({ tonos: true, ...NIE, ...o });
    const mete = (g, m, x = 0, y = 0, z = 0) => { const q = new T.Mesh(g, m); q.position.set(x, y, z); G.add(q); return q; };
    const opaco = S({ brillo: .12, orilla: .25, hondo: .35, luz: 1.12 }), liso = S({ brillo: .5, orilla: .4, hondo: .5, luz: 1.08 });

    /* cielo: degradado, sol con rayos que giran despacio */
    const sol = { value: new T.Vector2(.2, .8) }, hor = { value: .5 };
    F.cielo = M.fondo(`uniform vec2 sol; uniform float hor; void main(){ float y = clamp((q.y - hor) / (1. - hor), 0., 1.); vec3 a = vec3(${[...lin3(CIELO)].join(',')}), b = vec3(.40,.76,.985), c = vec3(.87,.965,1.);
      vec3 k = y > .5 ? mix(b, a, smoothstep(.5, .97, y)) : mix(c, b, smoothstep(0., .5, y));
      vec2 d = (q - sol) * vec2(asp, 1.); float r = length(d), an = atan(d.y, d.x), ra = .5 + .5 * sin(an * 13. + reloj * .12); ra = smoothstep(.35, .95, ra) * smoothstep(.95, .1, r) * .16; float l = exp(-r * 5.) * .55; float tapa = 1. - smoothstep(.9, .985, q.y);
      k += (vec3(1., .96, .8) - k) * clamp((ra + l) * tapa, 0., 1.); gl_FragColor = vec4(k, 1.); }`, { sol, hor }); G.add(F.cielo);
    F.sol = sol; F.hor = hor;

    /* pasto con camino de piedra (se pinta por cálculo, sin imágenes) */
    const pg = new T.PlaneGeometry(240, 210, 1, 1); pg.rotateX(-PI / 2); pg.translate(0, 0, 3);
    const pasto = new T.Mesh(pg, new T.ShaderMaterial({ uniforms: { reloj: M.reloj }, vertexShader: 'varying vec3 w; varying float pr; void main(){ vec4 a = modelMatrix * vec4(position, 1.); w = a.xyz; vec4 m = viewMatrix * a; pr = -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: `precision highp float; varying vec3 w; varying float pr; uniform float reloj;
        float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
        void main(){ vec2 p = w.xz; float a = n(p * .22), b = n(p * 1.7), c = n(p * vec2(9., 5.)); float fr = smoothstep(.3, .7, abs(fract((p.x * .35 + p.y * .9) * .075) * 2. - 1.));
          vec3 k = mix(vec3(.22, .62, .13), vec3(.50, .84, .22), clamp(.18 + a * .45 + fr * .28 + b * .22, 0., 1.)); float e1 = n(p * vec2(34., 12.)) - .5; k *= .86 + c * .24 + e1 * .22 * smoothstep(46., 18., pr);
          float ce = sin(p.y * .17 + .9) * 1.1 + 1.2, an = 2.15 + .25 * sin(p.y * .5), d = abs(p.x - ce) / an + (b - .5) * .16;
          ${fino ? `if (d < 1.15) { vec2 z = p * vec2(1.05, 1.0), iz = floor(z), fz = fract(z); float m1 = 9., m2 = 9.; float id = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = vec2(h(iz + g), h(iz + g + 17.3)) * .62 + .19; float e = length(g + o - fz); if (e < m1) { m2 = m1; m1 = e; id = h(iz + g + 5.1); } else if (e < m2) m2 = e; }
            float bo = smoothstep(.04, .17, m2 - m1); vec3 pi = mix(vec3(.80, .70, .56), vec3(.95, .88, .74), id) * (.9 + .14 * smoothstep(.1, .5, m2 - m1)) * (.95 + c * .08); vec3 ju = vec3(.40, .62, .22); k = mix(k, mix(ju, pi, bo), 1. - smoothstep(.86, 1.02, d)); k *= 1. - .22 * smoothstep(.2, 0., abs(d - 1.)); }`
            : 'k = mix(k, vec3(.90, .81, .66) * (.93 + c * .1), 1. - smoothstep(.82, .98, d));'}
          vec2 so = (p - vec2(0., -.4)) / vec2(5.6, 1.9); float s = 1. - smoothstep(.35, 1.15, length(so)); k *= 1. - s * .42;
          k = mix(k, vec3(.80, .925, .97), smoothstep(40., 130., pr)); gl_FragColor = vec4(k, 1.); }` })); pasto.position.y = PISO; G.add(pasto); F.pasto = pasto;

    /* lomas */
    { const e = new T.SphereGeometry(1, fino ? 30 : 18, fino ? 14 : 9), L = []; [[-26, -62, 34, 13, '#4DB84A'], [22, -70, 40, 15, '#5CC653'], [-4, -84, 46, 18, '#45AE55'], [52, -66, 30, 12, '#52BC4C'], [-58, -72, 36, 15, '#5AC24F'], [6, -104, 70, 25, '#6CCB7A']].forEach(([x, z, a, h, c]) => L.push({ g: e, m: mat(x, 0, z, 0, 0, 0, a, h, 16), c })); mete(M.juntar(L), opaco, 0, PISO - 1, 0); }

    /* nubes esponjosas */
    { const e = new T.SphereGeometry(1, fino ? 14 : 10, fino ? 9 : 7), hz = k => { const L = [], r = M.azar(k); [[0, 0, 2.3], [-2.2, -.4, 1.6], [2.3, -.35, 1.75], [-3.7, -.8, 1], [3.9, -.8, 1.1], [1, .9, 1.5], [-1.1, .8, 1.35]].forEach(([x, y, s]) => L.push({ g: e, m: mat(x + r() * .4, y, r() * .8, 0, 0, 0, s, s * .86, s) })); return M.juntar(L); };
      const m = M.dulce({ tonos: true, color: '#ffffff', brillo: .1, orilla: .12, hondo: .0, luz: 1.35, luzCol: '#ffffff' }); m.uniforms.color3.value.setRGB(1.02, 1.05, 1.1); F.nubes = [];
      [[-13, 15, -62, 1.25], [10, 19, -70, 1.5], [26, 14, -58, 1.1], [-31, 20, -72, 1.6], [0, 25, -88, 1.8], [44, 22, -80, 1.7], [-50, 14, -66, 1.3]].forEach(([x, y, z, s], i) => { const q = mete(hz(i + 3), m, x, y, z); q.scale.setScalar(s); F.nubes.push([q, x, .25 + R() * .25]); }); }

    /* carpa de circo */
    { const g = new T.Group(); g.position.set(-7.5, PISO, -37); G.add(g); F.carpa = g;
      const rj = '#E8203A', bl = '#FFF6E6'; const pared = gajos([[7.1, 0], [7.1, 5.9]], 20, [rj, bl]); const techo = gajos([[8.0, 5.75], ...M.curva([[7.95, 6.25], [6.4, 7.5], [4.4, 9.3], [2.6, 11.5], [1.2, 13.6], [.25, 15.4]], fino ? 14 : 7)], 20, [rj, bl]);
      const olan = []; for (let i = 0; i < 40; i++) { const a = (i + .5) / 40 * PI * 2; olan.push({ g: new T.SphereGeometry(.66, 10, 6), m: mat(Math.sin(a) * 7.95, 5.72, Math.cos(a) * 7.95, 0, a, 0, 1, .95, .28), c: Math.floor(i / 2) % 2 ? bl : rj }); }
      g.add(new T.Mesh(M.juntar([{ g: pared }, { g: techo }].map(p => p)), sinTono(S({ brillo: .2, orilla: .25, hondo: .4, luz: 1.15, doble: true }))), new T.Mesh(M.juntar([...olan, { g: new T.TorusGeometry(7.98, .13, 8, 60), m: mat(0, 6.22, 0, PI / 2), c: '#FFC21A' }, { g: new T.CylinderGeometry(.1, .1, 3, 8), m: mat(0, 16.6, 0), c: '#FFC21A' }, { g: new T.SphereGeometry(.34, 12, 8), m: mat(0, 18.2, 0), c: '#FFC21A' },
        { g: new T.SphereGeometry(1, 16, 12), m: mat(0, 1.4, 6.85, 0, 0, 0, 1.55, 2.5, .5), c: '#3A1030' }, { g: new T.SphereGeometry(1, 14, 10), m: mat(-1.35, 1.5, 7.15, 0, 0, .12, .5, 2.6, .35), c: '#FFC21A' }, { g: new T.SphereGeometry(1, 14, 10), m: mat(1.35, 1.5, 7.15, 0, 0, -.12, .5, 2.6, .35), c: '#FFC21A' }]), liso));
      const b = M.inflar(M.redondear([[0, .55], [2.6, 0], [0, -.55]], 30, 1), { c: [.8, 0], alto: .12, m: 4 }); const ban = new T.Mesh(M.juntar([{ g: b, c: '#1684F8' }]), liso); ban.position.set(.08, 17.5, 0); g.add(ban); F.anim.push(t => { ban.rotation.y = Math.sin(t * 1.6) * .45; ban.rotation.z = Math.sin(t * 2.3) * .08; }); }

    /* rueda de la fortuna */
    { const g = new T.Group(); g.position.set(11.2, PISO + 11.2, -47); g.rotation.y = -.32; G.add(g); const ra = 9, n = 12, L = [], cil = new T.CylinderGeometry(.11, .11, ra, 6); [-.75, .75].forEach(z => { L.push({ g: new T.TorusGeometry(ra, .17, 7, fino ? 56 : 32), m: mat(0, 0, z), c: '#FFFFFF' }, { g: new T.TorusGeometry(ra * .55, .1, 6, 40), m: mat(0, 0, z), c: '#FFC21A' }); for (let i = 0; i < n; i++) { const a = i / n * PI * 2; L.push({ g: cil, m: mat(Math.sin(a) * ra / 2, Math.cos(a) * ra / 2, z, 0, 0, -a), c: i % 2 ? '#F0305A' : '#FFFFFF' }); } });
      L.push({ g: new T.CylinderGeometry(.9, .9, 2.2, 18), m: mat(0, 0, 0, PI / 2), c: '#FFC21A' }); const gira = new T.Mesh(M.juntar(L), liso); g.add(gira);
      const pa = new T.CylinderGeometry(.24, .34, 13, 8); g.add(new T.Mesh(M.juntar([[-3.1, 1.5], [3.1, 1.5], [-3.1, -1.5], [3.1, -1.5]].map(([x, z]) => ({ g: pa, m: mat(x, -5.9, z, 0, 0, x > 0 ? .5 : -.5), c: '#2E6FE0' }))), liso));
      const cab = M.copias(M.juntar([{ g: M.torno([[0, -1], [.75, -.95], [.95, -.4], [.95, -.25], [0, -.25]], 14), c: '#FFFFFF', t: 1 }, { g: M.torno([[1.1, .62], [.75, .95], [0, 1.15]], 14), c: '#FFFFFF', t: 1 }, { g: new T.CylinderGeometry(.06, .06, 1, 5), m: mat(.75, .2, 0), c: '#FFFFFF' }, { g: new T.CylinderGeometry(.06, .06, 1, 5), m: mat(-.75, .2, 0), c: '#FFFFFF' }]), liso, n); g.add(cab.malla); const cc = P3.COL.map(M.lin);
      F.anim.push(t => { const a = t * .1; gira.rotation.z = a; cab.empieza(); for (let i = 0; i < n; i++) { const b = a + i / n * PI * 2; cab.pon(mat(-Math.sin(b) * ra, Math.cos(b) * ra - .9, 0, 0, 0, Math.sin(t * 1.2 + i) * .06), cc[i % 6]); } cab.fin(); }); }

    /* globo aerostático */
    { const g = new T.Group(); G.add(g); const L = [{ g: gajos(M.curva([[.9, -3.3], [1.55, -2.6], [2.65, -1.1], [3.1, .6], [2.7, 2.1], [1.6, 3.1], [0, 3.45]], fino ? 22 : 12), 18, ['#F0103A', '#FFBE08', '#1684F8', '#16AE2C', '#A424EE', '#FF7A00'], fino ? 3 : 2) }];
      const a = new T.Mesh(L[0].g, liso), c = new T.Mesh(M.juntar([{ g: M.torno([[.9, -3.35], [1.02, -3.3], [1.02, -3.1], [.9, -3.05]], 20), c: '#FFF1C8' }, { g: M.caja(1.15, .85, 1.15, .14, 2), m: mat(0, -5.3, 0), c: '#A9652B' }, { g: M.caja(1.28, .18, 1.28, .08, 1), m: mat(0, -4.9, 0), c: '#6E3B14' }, ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ g: new T.CylinderGeometry(.035, .035, 1.7, 5), m: mat(x * .6, -4.1, z * .6, z * .12, 0, -x * .12), c: '#F4E6C8' }))]), liso); g.add(a, c);
      F.globo = g; F.anim.push(t => { g.position.set(3.4 + Math.sin(t * .16) * 1.6, 11.6 + Math.sin(t * .5) * .5, -27); g.rotation.set(0, t * .12, Math.sin(t * .6) * .03); }); }

    /* árboles y arbustos */
    { const e = new T.SphereGeometry(1, fino ? 14 : 9, fino ? 10 : 6); const ar = M.juntar([{ g: new T.CylinderGeometry(.24, .4, 3.2, 8), m: mat(0, 1.6, 0), c: '#8A5226' }, { g: e, m: mat(0, 4.5, 0, 0, 0, 0, 1.9), c: '#FFFFFF', t: 1 }, { g: e, m: mat(-1.25, 3.6, .3, 0, 0, 0, 1.25), c: '#F2FFE6', t: 1 }, { g: e, m: mat(1.3, 3.75, .2, 0, 0, 0, 1.3), c: '#EAFBE0', t: 1 }, { g: e, m: mat(.3, 5.8, .1, 0, 0, 0, 1.2), c: '#FFFFFF', t: 1 }]);
      const K = M.copias(ar, S({ brillo: .16, orilla: .3, hondo: .3, luz: 1.16 }), 30), vs = ['#3FB53A', '#63C93E', '#2FA24A', '#F58BC0', '#8BD346'].map(M.lin); K.empieza();
      [[-15, -20], [-12, -28, 1.2], [14, -19], [17.5, -26, 1.25], [-20, -16], [21, -14], [-26, -28, 1.4], [28, -30, 1.3], [-34, -20], [36, -20], [-17, -42, 1.3], [22, -52, 1.4], [3, -52, 1.25], [-24, -52, 1.5], [33, -50, 1.5], [-9.5, -11, .8], [10.5, -12, .85]].forEach(([x, z, s = 1], i) => K.pon(mat(x, PISO, z, 0, R() * 6, 0, s * (.9 + R() * .3)), vs[i % 5])); K.fin(); G.add(K.malla);
      const ab = M.juntar([{ g: e, m: mat(0, .45, 0, 0, 0, 0, .95, .8, .8), t: 1 }, { g: e, m: mat(-.85, .3, .1, 0, 0, 0, .65, .55, .6), t: 1, c: '#F2FFE6' }, { g: e, m: mat(.9, .32, .05, 0, 0, 0, .7, .6, .6), t: 1, c: '#EAFBE0' }, ...[[-.3, 1, .6, '#FFFFFF'], [.45, .85, .68, '#FF5A8A'], [-.9, .62, .6, '#FFC21A'], [.95, .6, .6, '#FFFFFF'], [.1, .5, .85, '#FFC21A']].map(([x, y, z, c]) => ({ g: new T.SphereGeometry(.12, 8, 6), m: mat(x, y, z), c }))]);
      const B = M.copias(ab, S({ brillo: .16, orilla: .3, hondo: .3, luz: 1.14 }), 24); B.empieza(); [[-5.7, -1.2], [5.8, -1.4], [-7.6, -3.5, 1.2], [7.9, -3.8, 1.3], [-10, -7, 1.5], [11, -8, 1.5], [-4.2, 7.5, .7], [4.9, 8.6, .75], [-7.5, 4, 1], [8, 5, 1], [-13, -2, 1.4], [14, -2, 1.5]].forEach(([x, z, s = 1], i) => B.pon(mat(x, PISO, z, 0, R() * .8 - .4, 0, s), vs[[0, 2, 1][i % 3]])); B.fin(); G.add(B.malla); }

    /* flores y matas de pasto que se mecen con el aire */
    { const pet = new T.SphereGeometry(.13, 7, 5), fl = M.juntar([{ g: new T.CylinderGeometry(.025, .035, .7, 5), m: mat(0, .35, 0), c: '#2F9A30' }, ...[0, 1, 2, 3, 4].map(i => ({ g: pet, m: mat(Math.cos(i * PI * .4) * .15, .75 + Math.sin(i * PI * .4) * .15, 0, 0, 0, i * PI * .4, 1.15, .8, .5), t: 1 })), { g: new T.SphereGeometry(.1, 8, 6), m: mat(0, .75, .06), c: '#FFC21A' }, { g: pet, m: mat(.13, .25, 0, 0, 0, .7, 1.3, .45, .5), c: '#39A93A' }]);
      const n = fino ? 54 : 22, K = M.copias(fl, S({ brillo: .35, orilla: .35, hondo: .5, luz: 1.1, viento: .1 }), n), cc = ['#FFFFFF', '#FF4F8B', '#FFD21F', '#B14BFF', '#FF7A2E'].map(M.lin); K.empieza();
      for (let i = 0, k = 0; k < n && i < 900; i++) { const z = mez3(R, -5, 15.5), x = (R() - .5) * (z > 4 ? 15 : 30), ce = Math.sin(z * .17 + .9) * 1.1 + 1.2; if (Math.abs(x - ce) < 2.7 || z < 1.2 && Math.abs(x) < 5.2) continue; K.pon(mat(x, PISO, z, 0, (R() - .5) * .9, 0, .75 + R() * .55), cc[Math.floor(R() * 5)]); k++; } K.fin(); G.add(K.malla);
      const ho = (x, a, h) => ({ g: (() => { const g = new T.ConeGeometry(.045, h, 3, 2); g.translate(0, h / 2, 0); return g; })(), m: mat(x, 0, 0, 0, 0, a) }), ma = M.juntar([ho(0, 0, .55), ho(-.07, .22, .45), ho(.08, -.25, .48), ho(-.13, .48, .32), ho(.14, -.5, .34)].map((p, i) => ({ ...p, c: ['#6CCB36', '#4DB52E', '#82D848', '#3FA52A', '#5CC034'][i] })));
      const nn = fino ? 260 : 80, Q = M.copias(ma, S({ brillo: .1, orilla: .2, hondo: .3, luz: 1.15, viento: .22 }), nn); Q.empieza(); for (let k = 0; k < nn; k++) { const z = mez3(R, -9, 16), x = (R() - .5) * (z > 4 ? 17 : 32), ce = Math.sin(z * .17 + .9) * 1.1 + 1.2; if (Math.abs(x - ce) < 2.35) continue; Q.pon(mat(x, PISO, z, 0, R() * 3, 0, .7 + R() * .8)); } Q.fin(); G.add(Q.malla); }

    F.paso = t => { F.anim.forEach(f => f(t)); F.nubes.forEach(([q, x, v]) => { q.position.x = ((x + t * v + 60) % 120 + 120) % 120 - 60; }); };
    return F;
  };
  const mez3 = (R, a, b) => a + (b - a) * R();
  function lin3(c) { const k = new T.Color(c); return [k.r, k.g, k.b].map(x => x.toFixed(6)); }   // color tal cual (sin corrección), para los fondos
  function sinTono(m) { return m; }

  /* ---------- el puesto: marco de focos, tablero de casillas, olán y patas ---------- */
  P3.puesto = (N, nivelDetalle) => {
    const B = { grupo: new T.Group(), mesa: new T.Group() }, G = B.grupo, Me = B.mesa, h = N / 2, fino = nivelDetalle !== 'baja'; G.add(Me);
    const S = o => M.dulce({ tonos: true, ...o });
    // respaldo azul marino y casillas hundidas
    Me.add(new T.Mesh(M.juntar([{ g: M.caja(N + .5, N + .5, .7, .3, 4), m: mat(0, 0, -.68), c: '#1D2A78' }]), S({ brillo: .35, orilla: .5 })));
    const cas = M.copias(M.juntar([{ g: M.caja(.95, .95, .2, .1, fino ? 2 : 1), c: '#FFFFFF', t: 1 }]), S({ brillo: .28, orilla: .9, hondo: .9, luz: .92 }), N * N); const a = M.lin('#3247B8'), b = M.lin('#2A3CA3'); cas.empieza();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) cas.pon(mat(c - h + .5, h - .5 - r, -.36), (r + c) % 2 ? a : b); cas.fin(); Me.add(cas.malla); B.casillas = cas;
    // marco blanco y dorado
    const anillo = (w, gr, r, z, prof, bis) => { const e = w / 2, s = new T.Shape(), q = (s, e, r) => { s.moveTo(-e + r, -e); s.lineTo(e - r, -e); s.absarc(e - r, -e + r, r, -PI / 2, 0); s.lineTo(e, e - r); s.absarc(e - r, e - r, r, 0, PI / 2); s.lineTo(-e + r, e); s.absarc(-e + r, e - r, r, PI / 2, PI); s.lineTo(-e, -e + r); s.absarc(-e + r, -e + r, r, PI, PI * 1.5); }; q(s, e, r); const ho = new T.Path(); q(ho, e - gr, Math.max(.05, r - gr * .6)); s.holes.push(ho);
      const g = new T.ExtrudeGeometry(s, { depth: prof, bevelEnabled: true, bevelSize: bis, bevelThickness: bis, bevelSegments: fino ? 5 : 2, curveSegments: fino ? 10 : 5 }); g.translate(0, 0, z); return g; };
    Me.add(new T.Mesh(M.juntar([{ g: anillo(N + .88, .34, .5, -.62, .78, .08), c: '#FFB81C' }, { g: anillo(N + .73, .19, .42, -.3, .62, .05), c: '#FFF3DC' }, { g: anillo(N + .25, .08, .26, -.5, .72, .035), c: '#FF9E0D' }]), S({ brillo: .9, orilla: .5, hondo: .8 })));
    // focos alrededor
    const fo = []; const e = h + .272, n = 15; for (let i = 0; i < n; i++) { const t = -e + i / (n - 1) * 2 * e; fo.push([t, e], [e, -t], [-t, -e], [-e, t]); } const vistos = new Set(), focos = fo.filter(([x, y]) => { const k = x.toFixed(2) + y.toFixed(2); if (vistos.has(k)) return false; vistos.add(k); return true; }).sort((p, q) => Math.atan2(p[0], p[1]) - Math.atan2(q[0], q[1]));
    const K = M.copias(new T.SphereGeometry(.088, fino ? 10 : 7, fino ? 7 : 5), M.dulce({ brillo: 1, orilla: .6, propio: .55 }), focos.length); Me.add(K.malla); const on = M.lin('#FFF2A8'), off = M.lin('#E08A1E'), tmp = new T.Color(); B.focos = focos;
    B.pintaFocos = (t, modo, luz) => { K.empieza(); focos.forEach(([x, y], i) => { let v; if (modo === 'fiesta') v = Math.sin(t * 16 + i * 2.4) > 0 ? 1 : 0; else { const q = (i - t * 5) % 4; v = ((q + 4) % 4) < 2 ? 1 : 0; } const s = B.fv[i] = B.fv[i] + (v - B.fv[i]) * .25; K.pon(mat(x, y, .44, 0, 0, 0, 1 + s * .08), tmp.copy(off).lerp(on, s)); if (luz && s > .2) luz.una(x, y, .5, .56, 0, '#FFC64A', s * .5); }); K.fin(); };
    B.fv = focos.map(() => 0);
    // olán de rayas, cortina y patas
    const L = [], nt = 14, an = (N + .84) / nt; for (let i = 0; i < nt; i++) { const x = -(N + .84) / 2 + an * (i + .5); L.push({ g: M.caja(an * .99, .62, .12, .05, 2), m: mat(x, -h - .72, .28), c: i % 2 ? '#FFF6E6' : '#E8203A' }, { g: new T.CylinderGeometry(an / 2 * .99, an / 2 * .99, .12, fino ? 18 : 10, 1, false, -PI / 2, PI), m: mat(x, -h - 1.02, .28, PI / 2, 0, 0), c: i % 2 ? '#FFF6E6' : '#E8203A' }); }
    L.push({ g: M.caja(N + .95, .16, .22, .07, 2), m: mat(0, -h - .46, .28), c: '#FFB81C' });
    G.add(new T.Mesh(M.juntar(L), S({ brillo: .35, orilla: .35, hondo: .5, luz: 1.06 })));
    const alto = -h - .7 - PISO, cg = new T.PlaneGeometry(N + .3, alto, fino ? 120 : 48, 1), p = cg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(x * 7.2) * .17 + Math.sin(x * 3.1 + 1) * .08); } cg.computeVertexNormals();
    const co = M.juntar([{ g: cg, m: mat(0, -h - .7 - alto / 2, -.35), c: '#7A2BD6' }]), cc = co.attributes.tono, cp = co.attributes.position; for (let i = 0; i < cc.count; i++) { const k = cp.getY(i) < PISO + .1 ? .42 : .8; cc.setXYZ(i, cc.getX(i) * k, cc.getY(i) * k, cc.getZ(i) * k); } G.add(new T.Mesh(co, S({ brillo: .25, orilla: .3, doble: true })));
    const pl = []; [-1, 1].forEach(s => { const x = s * (h + .26), al = h * .2 - PISO; for (let i = 0; i < 9; i++) pl.push({ g: new T.CylinderGeometry(.2, .2, al / 9, fino ? 16 : 8), m: mat(x, PISO + al / 9 * (i + .5), -.55), c: i % 2 ? '#FFF6E6' : '#E8203A' }); pl.push({ g: new T.SphereGeometry(.38, 16, 10), m: mat(x, PISO + .18, -.55, 0, 0, 0, 1, .6, 1), c: '#FFB81C' }); }); G.add(new T.Mesh(M.juntar(pl), S({ brillo: .6, orilla: .4 })));
    return B;
  };
})();

/* Rintin Blast 3D · el juego. Las reglas, niveles y puntos están en ui.js (una sola copia para la versión 3D y la sencilla);
   aquí va todo lo que se ve: la feria, el tablero, los golpes, las explosiones, el marcador y las ventanas. */
(() => {
  'use strict';
  const T = window.THREE, M = window.S80M3, P3 = M.rintin, E = M.el, mat = M.mat, clamp = M.clamp, mez = M.mez, PI = Math.PI, TP = M.TIPO;
  M.juegos = M.juegos || {};
  const ICO = {
    atras: '<path d="M15 5l-7 7 7 7"/>', menu: '<path d="M5 7h14M5 12h14M5 17h14"/>', son: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>', nson: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    mus: '<path d="M9 18V6l10-2v11"/><circle cx="6.8" cy="18" r="2.4" fill="currentColor"/><circle cx="16.8" cy="15.4" r="2.4" fill="currentColor"/>', map: '<path d="M9 4L3.5 6.5v13L9 17l6 2.5 5.5-2.5v-13L15 6.500 9 4zM9 4v13M15 6.500v13"/>', reg: '<path d="M9 9a3 3 0 1 1 4.200 2.700c-.9.500-1.200 1-1.200 2.100"/><circle cx="12" cy="17.500" r=".6" fill="currentColor"/>', otra: '<path d="M20 11a8 8 0 1 0-2.300 6.200"/><path d="M20 5v6h-6"/>', sal: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>' };
  const svg = (k, z = 24) => `<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k]}</svg>`;
  P3.svg = svg;

  M.juegos.rintin = async (api, { salir, sencilla, perdido, carga }) => {
    const N = api.N, H = N / 2, COL = P3.COL, CLARO = P3.CLARO, linC = COL.map(M.lin), linCl = CLARO.map(M.lin), blanco = M.lin('#ffffff');
    const quedo = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let F, B, D = 34, cy = 0, cx0 = 0, pxu = 40, intro = null, sac = 0, sacT = 0, fiesta = 0, listo = false;
    const J = M.abrir({ clase: 'j3-rb', franja: P3.CIELO, medir, paso, sencilla: J => { F.grupo.children.forEach(x => { if (x.isInstancedMesh && x.count > 40) x.count = Math.floor(x.count / 3); }); }, perdido, alVer: v => { if (!v && listo && !api.G.fin && !J.capas.childElementCount) pausa(); }, alCerrar: () => {} });
    const { raiz, hud, cv } = J;
    P3.fino = J.cal !== 'baja';
    await carga(.45);

    /* ---------- escena ---------- */
    J.ren.setClearColor('#4DB42E'); F = P3.feria(J, J.cal); J.escena.add(F.grupo); await carga(.62);
    B = P3.puesto(N, J.cal); B.mesa.rotation.x = -.13; J.escena.add(B.grupo); const me = B.mesa;
    const S = o => M.dulce({ tonos: true, datos: true, ...o }), capM = N * N + 36;
    const KF = [0, 1, 2, 3, 4, 5].map(t => M.copias(P3.figura(t), S(t === 2 ? { gema: true, plano: true, brillo: .6 } : { brillo: 1, orilla: .6 }), capM)); await carga(.78);
    const KP = {}; ['cohete', 'barril', 'bomba', 'estrella', 'rayo'].forEach(k => { KP[k] = M.copias(P3.poder[k](), S(k === 'rayo' ? { brillo: 1.1, orilla: 1.1, luz: 1.25 } : { brillo: 1.05, orilla: .6 }), capM); });
    const KO = { caja: M.copias(P3.caja(0), S({ brillo: .22, orilla: .35, hondo: .5 }), N * N), rota: M.copias(P3.caja(1), S({ brillo: .22, orilla: .35, hondo: .5 }), N * N), hielo0: M.copias(P3.hieloAdentro(), S({ brillo: .4, propio: .6 }), N * N), cad: M.copias(P3.cadena(), S({ estudio: 'metal', brillo: 1, orilla: .5 }), N * N) };
    const KT = { gel: M.copias(P3.gelatina(), S({ opaco: .72, brillo: .9, orilla: .8, luz: 1.15 }), N * N), hielo: M.copias(P3.hielo(), S({ vidrio: true, opaco: .6, brillo: 1.15, orilla: 1.5, luz: 1.4, hondo: .5 }), N * N), moneda: M.copias(new T.CylinderGeometry(.19, .19, .07, 22).rotateX(PI / 2), M.dulce({ datos: true, brillo: .7, orilla: .4, luz: 1.2 }), N * N) };
    const som = M.sombras(N * N + 8, { color: '#070d3a', a: .55 }); som.malla.renderOrder = 1; me.add(som.malla);
    KT.gel.malla.renderOrder = 2; KT.hielo.malla.renderOrder = 6;
    const todas = [...KF, ...Object.values(KP), ...Object.values(KO), ...Object.values(KT)]; todas.forEach(k => me.add(k.malla));
    const baja = J.cal === 'baja', atras = M.luces(260, { tapar: true, orden: 4 }), frente = M.luces(baja ? 320 : 700, { orden: 60 }); me.add(atras.malla, frente.malla);
    const migD = M.migas(M.caja(1, .8, .7, .26, 2), M.dulce({ brillo: 1, orilla: .6 }), baja ? 110 : 300), migM = M.migas(M.caja(1, .26, .16, .05, 1), M.dulce({ brillo: .2, orilla: .3, hondo: .5 }), 90), migH = M.migas(new T.OctahedronGeometry(.6, 0), M.dulce({ plano: true, brillo: 1.2, orilla: .8, luz: 1.25 }), 110), migA = M.migas(new T.TorusGeometry(.5, .18, 7, 14), M.dulce({ estudio: 'metal', brillo: 1, color: '#C4CCDA' }), 50), conf = M.migas(new T.PlaneGeometry(1, .6), M.dulce({ doble: true, brillo: .5, orilla: .3, luz: 1.2 }), baja ? 80 : 220);
    [migD, migM, migH, migA, conf].forEach(k => me.add(k.malla));
    await carga(.9);

    /* ---------- retratos de las figuras (para el marcador y las ventanas) ---------- */
    const IMG = {}; { const caja = (g, o, tin, esc = 1, gi = [0, 0, 0]) => { const m = new T.InstancedMesh(g, M.dulce({ tonos: true, ...o }), 1); m.setMatrixAt(0, mat(0, 0, 0, ...gi, esc)); m.setColorAt(0, M.lin(tin || '#ffffff')); m.frustumCulled = false; const u = J.retrato(m, { px: 132 }); m.material.dispose(); return u; };
      for (let t = 0; t < 6; t++) IMG[t] = caja(KF[t].malla.geometry, t === 2 ? { gema: true, plano: true } : {}, null, .96, [.06, -.12, 0]);
      IMG.ch = caja(KP.cohete.malla.geometry, {}, COL[0], 1.02, [0, 0, .5]); IMG.cv = caja(KP.cohete.malla.geometry, {}, COL[2], 1.02, [0, 0, PI / 2]); IMG.barril = caja(KP.barril.malla.geometry, {}, COL[3], 1, [.2, -.2, 0]); IMG.bomba = caja(KP.bomba.malla.geometry, {}, null, 1.12, [.3, .3, .2]); IMG.estrella = caja(KP.estrella.malla.geometry, {}, null, .98, [.05, -.15, 0]); IMG.rayo = caja(KP.rayo.malla.geometry, {}, COL[4], 1, [.1, -.25, 0]);
      IMG.caja = caja(KO.caja.malla.geometry, { brillo: .2 }, null, 1.95, [.16, -.22, 0]); IMG.cad = caja(KO.cad.malla.geometry, { estudio: 'metal' }, null, 2.05); IMG.gel = caja(KT.gel.malla.geometry, { brillo: .8, orilla: .7 }, null, 1.9, [.2, -.3, 0]); IMG.hielo = caja(KT.hielo.malla.geometry, { luz: 1.2, orilla: 1 }, null, 1.9, [.2, -.3, 0]); }
    P3.IMG = IMG; await carga(.97);

    /* ---------- marcador ---------- */
    hud.innerHTML = `<div class="rb-arr"><button type="button" class="j3-b" data-x="sal" aria-label="Salir de Rintin Blast">${svg('atras')}</button><img class="rb-logo" src="rb_logo.webp" alt="Rintin Blast"><button type="button" class="j3-b" data-x="menu" aria-label="Pausa y opciones">${svg('menu')}</button></div>
      <div class="rb-pan"><div class="rb-obj"><small class="rb-obj-t">Objetivo</small><div class="rb-metas"></div></div><div class="rb-mov"><b>0</b><small>movimientos</small></div><div class="rb-pts"><small>Nivel <span class="rb-niv">1</span></small><b class="rb-num">0</b><div class="rb-bar"><i></i><em style="left:33%">★</em><em style="left:66%">★</em><em style="left:97%">★</em></div></div></div>
      <div class="rb-abajo"><img class="rb-logo2" src="rb_logo.webp" alt="" aria-hidden="true"><canvas class="rb-pay" width="250" height="398" aria-hidden="true"></canvas><div class="rb-globo" aria-live="polite"><span></span></div></div>`;
    const q$ = s => hud.querySelector(s), movB = q$('.rb-mov b'), ptsB = q$('.rb-num'), metas = q$('.rb-metas'), pay = q$('.rb-pay'), globo = q$('.rb-globo');
    hud.classList.add('fuera');
    api.PAY.cv = pay; api.PAY.g = pay.getContext('2d'); api.PAY.c = null; api.PAY.prev = null;
    let tGlobo = null; const di = (txt, ms = 3200) => { globo.firstChild.textContent = txt; globo.classList.add('ver'); J.quita(tGlobo); tGlobo = J.tras(ms, () => globo.classList.remove('ver')); };
    const alza = a => a[Math.floor(Math.random() * a.length)];

    /* ---------- cámara: el tablero cabe siempre en el espacio libre, en cualquier pantalla ---------- */
    const libre = { x: 0, y: 0, w: 0, h: 0 };
    function medir(J) {
      if (!B || !J.hud.firstChild) return; const b = n => { const e = J.hud.querySelector(n); return { bottom: e.offsetTop + e.offsetHeight, right: e.offsetLeft + e.offsetWidth }; };
      const sab = J.sab; if (J.ancho) { const iz = Math.max(b('.rb-pan').right, 200) + 10, der = J.w - J.sar - 8; libre.x = iz; libre.w = der - iz; libre.y = J.sat - 8; libre.h = J.h - libre.y - sab - Math.max(14, J.h * .03); }
      else { const ar = b('.rb-pan').bottom + 8, pz = J.w >= 700 ? clamp(J.h * .125, 96, 200) : clamp(J.h * .2, 96, 250);   // en tableta el tablero va a todo lo ancho y el payaso se queda con lo que sobra abajo
        libre.x = J.sal + 2; libre.w = J.w - J.sal - J.sar - 4; libre.y = ar; libre.h = J.h - ar - sab - pz; }
      const tan = Math.tan(J.cam.fov * PI / 360), an = N + 1.08, al = N + 1.04, inc = Math.sin(.13) * (N / 2 + .5);
      const cabe = D => { const p = J.h / (2 * tan * D); return an * p * D / (D - inc) <= libre.w && al * p <= libre.h; }; let a = 8, z = 260; for (let i = 0; i < 40; i++) { const m = (a + z) / 2; cabe(m) ? z = m : a = m; } D = z; pxu = J.h / (2 * tan * D);
      const alto = al * pxu; cx0 = libre.x + libre.w / 2; cy = J.ancho ? libre.y + libre.h / 2 : libre.y + Math.min(alto / 2 + (libre.h - alto) * .3, libre.h / 2); J.ofx = J.w / 2 - cx0; J.ofy = J.h / 2 - cy;
      raiz.style.setProperty('--rb-base', Math.round(cy + alto / 2) + 'px'); raiz.style.setProperty('--rb-celda', pxu.toFixed(1) + 'px');
      F.cielo.material.uniforms.asp.value = J.w / J.h; const hp = J.ancho ? .5 : clamp(1 - cy / J.h, .3, .72); F.hor.value = hp; F.sol.value.set(J.ancho ? .12 : .17, J.ancho ? .9 : .93);
      camara(0); api.medirPayaso();
    }
    const ojo = new T.Vector3(), mira = new T.Vector3();
    function camara(t) {
      const q = quedo ? 0 : 1; ojo.set(Math.sin(t * .37) * .75 * q, Math.sin(t * .29 + 1) * .4 * q + .2, D); mira.set(0, 0, 0);
      if (intro) { const p = M.suave(intro.p), k = 1 - p; ojo.x += -15 * k * Math.cos(p * 1.4); ojo.y += 5 * k; ojo.z += 26 * k * k + 4 * Math.sin(p * PI); mira.set(-4.5 * k, 5.5 * k, -22 * k); }
      if (sac > 0) { sacT += .9; ojo.x += Math.sin(sacT * 7.3) * sac * .5; ojo.y += Math.cos(sacT * 8.9) * sac * .5; }
      J.cam.position.copy(ojo); J.cam.lookAt(mira); const k = intro ? M.suave(intro.p) : 1; J.cam.setViewOffset(J.w, J.h, J.ofx * k + (sac ? Math.sin(sacT * 9.7) * sac * 5 : 0), J.ofy * k + (sac ? Math.cos(sacT * 11.3) * sac * 5 : 0), J.w, J.h); J.cam.updateMatrixWorld();
    }
    const sacude = a => { if (!quedo) sac = Math.max(sac, a); };

    /* ---------- dibujo de cada cuadro ---------- */
    const px = c => c - H + .5, py = r => H - .5 - r, mx = new T.Matrix4(), pv = new T.Vector3(), qu = new T.Quaternion(), eu = new T.Euler(0, 0, 0, 'ZYX'), es = new T.Vector3(), tc = new T.Color();
    const pon = (K, x, y, z, rx, ry, rz, sx, sy, sz, c, d = 0) => { eu.set(rx, ry, rz); K.pon(mx.compose(pv.set(x, y, z), qu.setFromEuler(eu), es.set(sx, sy, sz)), c, d); };
    let gel = [], obs = [], vuelos = 0, enVuelo = {}, ptsVis = 0, cadena3 = 0, ultTic = 0;
    const vis = x => x.v3 || (x.v3 = { sq: 0, vs: 0, f: Math.random() * 6.28, ox: 0, oy: 0, z: 0, g: 0, vg: 0 });
    const ROT = { ch: 0, cv: PI / 2 };
    function pieza(x, r, c, t, dt) {
      if (x.ent && !(x.v > 0) && x.y < 0) return;   // todavía no empieza a caer
      const v = vis(x); let X = px(c) + x.dx, fr = r + x.y + x.dy, Y = py(0) - fr, Z = 0, k = x.k == null ? 1 : x.k, dest = 0, op = .42;
      if (x.reb) { v.vs = -Math.min(7.5, 3.5 + (x.vc || 6) * .28); x.reb = 0; x.ent = 0; if (t - ultTic > .045) { ultTic = t; api.sfx('tic'); } }
      v.vs += (-620 * v.sq - 20 * v.vs) * dt; v.sq += v.vs * dt; v.sq = clamp(v.sq, -.34, .3);
      const q = Math.abs(x.dx) + Math.abs(x.dy); if (q > .001 && q < 1) Z += Math.sin(q * PI) * (x.arr ? .62 : .05);
      const esSel = api.sel && api.sel[0] === r && api.sel[1] === c; v.z = mez(v.z, esSel ? .5 : 0, 1 - Math.exp(-dt * 16)); Z += v.z; k *= 1 + v.z * .24;
      if (!arr || arr.x !== x) { v.ox *= Math.exp(-dt * 18); v.oy *= Math.exp(-dt * 18); } X += v.ox; Y += v.oy;
      let rx = Math.sin(t * 1.25 + r * .7 + c * .45) * .1 - .02, ry = Math.sin(t * 1.05 + c * .8 + r * .35) * .2, rz = 0;
      if (esSel) { ry += Math.sin(t * 5) * .4; rz += Math.sin(t * 9) * .05; }
      if (v.ox || v.oy) { ry += v.ox * .9; rx -= v.oy * .9; }
      if (x.y < 0) { if (x.ent) { Z += Math.min(1, -x.y) * .95; rz = Math.sin(v.f + x.y * .55) * .5; ry += x.y * .22; } else if (fr < -.3) { const e = clamp((fr + 1.15) / .85, 0, 1); if (e <= 0) return; k *= .35 + .65 * e; Z -= (1 - e) * .8; } }
      if (x.sac) { const e = (t - x.sac) / .28; if (e < 1) X += Math.sin(e * PI * 5) * .1 * (1 - e); else x.sac = 0; }
      if (api.pista && !api.anim) { const i = api.pista.findIndex(p => p[0] === r && p[1] === c); if (i >= 0) { const o = api.pista[1 - i], e = Math.max(0, Math.sin(t * 5.2)); X += (o[1] - c) * e * .16; Y -= (o[0] - r) * e * .16; Z += e * .3; k *= 1 + e * .08; dest = e * .14; atras.una(X, Y, -.12, 1.55, TP.luz, '#FFFFFF', .28 + e * .3); } }
      if (fiesta) { const e = Math.max(0, Math.sin(t * 7 - (r + c) * .6)); Y += e * .1; Z += e * .35; }
      let p = x.p; if (v.pp && t < v.pp) p = null; else if (v.pp) { v.pp = 0; v.vs = 9; brillos(X, Y, COL[x.t] || '#fff', 6); }
      // se está rompiendo
      if (x.rom) { const e = t - x.rom.t;
        if (e >= 0) { if (x.rom.hecho) return;
          if (x.rom.j) { const u = Math.min(1, e / .17), w = u * u; X = mez(X, px(x.rom.j[1]), w); Y = mez(Y, py(x.rom.j[0]), w); Z += Math.sin(u * PI) * .5 + .1; k *= 1 - u * .5; dest = u * .75; if (u >= 1) { x.rom.hecho = 1; return; } }
          else { const u = Math.min(1, e / .085); k *= 1 + u * .24; Z += u * .25; dest = u * .85; if (u >= 1) { x.rom.hecho = 1; estalla(x, r, c, X, Y); return; } } }
        else if (e > -.14 && x.rom.por) { X += Math.sin(t * 90 + v.f) * .035; k *= 1.05; dest = .2; } }
      const s = op * k, sy = s * (1 + v.sq), sx = s * (1 - v.sq * .6);
      if (fr > -.35) som.pon(mx.compose(pv.set(X + .05 + Z * .12, Y - .1 - Z * .2, -.245), qu.set(0, 0, 0, 1), es.set(1.02 * k * (1 + Z * .25), .98 * k * (1 + Z * .25), 1)));
      const c1 = x.t >= 0 ? linC[x.t] : blanco;
      if (!p) { if (x.t === 3) ry *= .8; pon(KF[x.t], X, Y, Z, rx, ry, rz, sx, sy, s, null, dest); }
      else {
        const co = x.t >= 0 ? COL[x.t] : '#FFFFFF', lat = .5 + .5 * Math.sin(t * 4 + v.f);
        atras.una(X, Y, -.14, 1.72 + lat * .16, TP.luz, p === 'bomba' ? '#FFFFFF' : p === 'estrella' ? '#FFF2A0' : CLARO[x.t] || '#FFFFFF', .62 + lat * .22);
        if (p === 'ch' || p === 'cv') { const a = ROT[p], dx = Math.cos(a), dy = Math.sin(a), tr = Math.sin(t * 38 + v.f) * .012; pon(KP.cohete, X + tr + dx * Math.sin(t * 3 + v.f) * .03, Y + dy * Math.sin(t * 3 + v.f) * .03, Z + .04, Math.sin(t * 1.6 + v.f) * .35 * (p === 'ch' ? 1 : 0), p === 'cv' ? Math.sin(t * 1.6 + v.f) * .35 : 0, a, sx * 1.02, sy * 1.02, s * 1.02, c1, dest); const fl = .2 + Math.random() * .14; frente.haz([X - dx * .36, Y - dy * .36, Z + .1], [X - dx * (.44 + fl), Y - dy * (.44 + fl), Z + .1], .34, '#FF7A10', .95); frente.una(X - dx * .43, Y - dy * .43, Z + .1, .3, TP.luz, '#FFC23A', .9); }
        if (p === 'barril') { pon(KP.barril, X, Y - .02, Z, .16 + rx * .6, ry * 1.2, Math.sin(t * 2.2 + v.f) * .07, sx, sy, s, c1, dest); const cx = X + .12, cy2 = Y + .43; frente.una(cx, cy2, Z + .2, .26 + Math.random() * .16, TP.destello, '#FFC94A', 1, t * 9); if (Math.random() < .12) frente.nueva({ x: cx, y: cy2, z: Z + .2, vx: (Math.random() - .5) * 1.4, vy: Math.random() * 1.2, g: 4, k: TP.luz, s: .1, vida: .35, c: '#FFD86A' }); }
        if (p === 'bomba') { pon(KP.bomba, X, Y, Z + .05, .35, t * 1.5 + v.f, .25, sx * 1.14, sy * 1.14, s * 1.14, null, dest); if (Math.random() < .14) { const a = Math.random() * 6.3, d = Math.random() * .36; frente.nueva({ x: X + Math.cos(a) * d, y: Y + Math.sin(a) * d, z: Z + .5, k: TP.destello, s: .1, s1: .34, r: Math.random(), vida: .34, c: alza(CLARO), a: .95 }); } }
        if (p === 'estrella') { pon(KP.estrella, X, Y, Z + .06, rx, ry * 2.4, Math.sin(t * 1.9 + v.f) * .14, sx * 1.1, sy * 1.1, s * 1.1, null, dest); if (x.t >= 0) { pon(KT.moneda, X + .27, Y - .27, Z + .44, 0, 0, 0, k, k, k, null, 0); pon(KF[x.t], X + .27, Y - .27, Z + .52, 0, 0, 0, .135 * k, .135 * k, .1 * k, null, 0); } if (Math.random() < .1) { const a = Math.random() * 6.3; frente.nueva({ x: X + Math.cos(a) * .4, y: Y + Math.sin(a) * .4, z: Z + .4, vy: .5, k: TP.estrella, s: .16, r: Math.random() * 3, vr: 3, vida: .6, c: alza(COL), ad: .2 }); } }
        if (p === 'rayo') { pon(KP.rayo, X, Y, Z + .05, rx, ry * 2, Math.sin(t * 2.4 + v.f) * .06, sx * (1 + lat * .05), sy * (1 + lat * .05), s * 1.1, c1, dest + lat * .12); if (Math.random() < .2) { const a = Math.random() * 6.3; chasq(X + Math.cos(a) * .12, Y + Math.sin(a) * .12, X + Math.cos(a) * .47, Y + Math.sin(a) * .47, Z + .3, CLARO[x.t] || '#CFF', .05); } }
      }
      if (x.lock) { const e = x.sacC ? Math.max(0, 1 - (t - x.sacC) / .35) : 0; pon(KO.cad, X, Y, Z + .34, 0, 0, Math.sin(t * 40) * .06 * e, 1, 1, 1); }
    }
    // rayito en zigzag de un solo cuadro
    function chasq(x0, y0, x1, y1, z, c, an, al = 1) { let a = [x0, y0, z]; const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) * 2.2)), nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1; for (let i = 1; i <= n; i++) { const p = i / n, j = i < n ? (Math.random() - .5) * Math.min(.55, l * .5) : 0, b = [mez(x0, x1, p) + nx / l * j, mez(y0, y1, p) + ny / l * j, z]; frente.haz(a, b, an * 3.4, c, .55 * al); frente.haz(a, b, an, '#FFFFFF', al); a = b; } }
    function brillos(x, y, c, n = 5, z = .5, rad = .5) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 1.2 + Math.random() * 2.6; frente.nueva({ x: x + Math.cos(a) * rad * .3, y: y + Math.sin(a) * rad * .3, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, fr: 3.5, k: Math.random() < .5 ? TP.destello : TP.estrella, s: .2 + Math.random() * .22, r: Math.random() * 3, vr: (Math.random() - .5) * 8, vida: .45 + Math.random() * .35, c, ad: .75 }); } }
    let mucho = 0;
    function estalla(x, r, c, X, Y) {   // la figura revienta: pedazos de dulce, destello y, si es del objetivo, se va volando al marcador
      const co = COL[x.t] || '#FFFFFF', cl = CLARO[x.t] || '#FFFFFF', n = mucho > 24 ? 3 : mucho > 12 ? 5 : 8;
      frente.nueva({ x: X, y: Y, z: .5, k: TP.luz, s: .7, s1: 1.9, vida: .26, c: cl, a: .9, sube: .05 }); frente.nueva({ x: X, y: Y, z: .5, k: TP.anillo, s: .45, s1: 1.55, vida: .32, c: cl, a: .8, sube: .05 });
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 2 + Math.random() * 3.6; migD.nueva({ x: X + Math.cos(a) * .2, y: Y + Math.sin(a) * .2, z: .25, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 2.2, vz: 2 + Math.random() * 5, g: 17, gz: 9, fondo: -.15, s: .1 + Math.random() * .14, an: .7 + Math.random() * .5, vida: .65 + Math.random() * .4, c: Math.random() < .35 ? cl : co }); }
      brillos(X, Y, cl, mucho > 20 ? 1 : 3); if (x.rom.meta) vuela(x.t, X, Y);
      if (gel[r][c].n > gel[r][c].meta) { gel[r][c].n--; for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28; frente.nueva({ x: X + Math.cos(a) * .3, y: Y + Math.sin(a) * .3, z: .1, vx: Math.cos(a) * 1.8, vy: Math.sin(a) * 1.8 + 1, g: 6, k: TP.burbuja, s: .24 + Math.random() * .2, vida: .6, c: '#FF6AB8', ad: .1 }); } pintaMetas(); }
    }
    function obstaculo(r, c, t, dt) {
      const g = gel[r][c]; if (g.n > 0) { const w = Math.sin(t * 2.6 + r * .8 + c * .6) * .018; g.k = mez(g.k, g.n > 1 ? 1.5 : 1, 1 - Math.exp(-dt * 12)); KT.gel.pon(mx.compose(pv.set(px(c), py(r), -.2 + g.k * .05), qu.set(0, 0, 0, 1), es.set(1 + w, 1 - w, g.k)), g.n > 1 ? tc.setRGB(.62, .2, .55) : blanco, 0, 1); }
      const o = obs[r][c]; if (!o) return; o.g *= Math.exp(-dt * 9); const e = o.g, z = Math.sin(t * 50) * .05 * e, k = (1 + e * .12) * .985;
      if (o.k === 'caja') { pon(o.hp > 1 ? KO.caja : KO.rota, px(c) + z, py(r), .02, 0, 0, z * .8, k, k, k); som.pon(mx.compose(pv.set(px(c) + .06, py(r) - .1, -.245), qu.set(0, 0, 0, 1), es.set(1.25, 1.22, 1))); }
      else { pon(KO.hielo0, px(c), py(r), 0, 0, 0, 0, k, k, k); pon(KT.hielo, px(c) + z, py(r), .02, 0, 0, z * .5, k, k, k, null, e * .35); som.pon(mx.compose(pv.set(px(c) + .05, py(r) - .09, -.245), qu.set(0, 0, 0, 1), es.set(1.2, 1.18, 1))); if (Math.random() < .004) frente.nueva({ x: px(c) + (Math.random() - .5) * .7, y: py(r) + (Math.random() - .5) * .7, z: .5, k: TP.destello, s: .1, s1: .4, vida: .5, c: '#FFFFFF' }); }
    }

    /* cohetes, relámpagos y cometas en vuelo */
    const act = []; const nuevo = (espera, dur, fn, al) => act.push({ t: J.t + espera / 1000, d: dur / 1000, fn, al });
    const cohete = (r, c, dx, dy, tm, co) => { const d = dx > 0 ? N - c : dx < 0 ? c + 1 : dy > 0 ? r + 1 : N - r, dur = (d + 1.6) * PASO.cohete, ang = Math.atan2(dy, dx);
      nuevo(tm, dur, (p, t) => { const s = p * (d + 1.6), X = px(c) + dx * s, Y = py(r) + dy * s; pon(KP.cohete, X, Y, .75, t * 14, 0, ang, .5, .5, .5, co); frente.una(X, Y, .7, 1.5, TP.luz, '#FFC24A', .5); frente.una(X - dx * .7, Y - dy * .7, .75, .95, TP.luz, '#FF8A1E', .95); frente.haz([X - dx * .5, Y - dy * .5, .7], [X - dx * Math.min(s, 2.6), Y - dy * Math.min(s, 2.6), .6], .55, '#FFB03A', .8);
        for (let i = 0; i < 2; i++) frente.nueva({ x: X - dx * .7 + (Math.random() - .5) * .2, y: Y - dy * .7 + (Math.random() - .5) * .2, z: .6, vx: -dx * 2 + (Math.random() - .5) * 2, vy: -dy * 2 + (Math.random() - .5) * 2, fr: 2, k: Math.random() < .55 ? TP.humo : TP.estrella, s: .3, s1: Math.random() < .55 ? .62 : .1, r: Math.random() * 6, vr: 3, vida: .42, c: alza(['#FFE08A', '#FFFFFF', '#FFB03A', '#FFD3E0']), ad: .25, a: .7 }); }); };
    const PASO = { cohete: 42, rayo: 20 };
    function explosion(x, y, rad, tm = 0, c = '#FFC64A') { J.tras(tm, () => { const X = px(x), Y = py(y); sacude(Math.min(1.6, .35 + rad * .28)); frente.nueva({ x: X, y: Y, z: .7, k: TP.luz, s: rad * 1.4, s1: rad * 3.6, vida: .34, c: '#FFF1B0', a: 1, sube: .04 }); frente.nueva({ x: X, y: Y, z: .7, k: TP.anillo, s: .6, s1: rad * 2.9, vida: .46, c, a: 1, sube: .03 }); frente.nueva({ x: X, y: Y, z: .7, k: TP.anillo, s: .3, s1: rad * 2.2, vida: .6, c: '#FFFFFF', a: .6, sube: .03, espera: .06 });
      const n = Math.round(6 + rad * 4); for (let i = 0; i < n; i++) { const a = i / n * 6.28 + Math.random() * .5, v = rad * (2 + Math.random() * 2.2); frente.nueva({ x: X, y: Y, z: .5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, fr: 4.2, k: TP.humo, s: .5, s1: 1.1 + Math.random() * .6, r: Math.random() * 6, vr: (Math.random() - .5) * 3, vida: .65 + Math.random() * .35, c: alza(['#FFD9A0', '#FFF3DC', '#FF9A4A', '#FFC0A0']), a: .75, ad: .1 }); frente.nueva({ x: X, y: Y, z: .7, vx: Math.cos(a) * v * 1.9, vy: Math.sin(a) * v * 1.9 + 1, g: 6, fr: 2, k: TP.luz, s: .26, vida: .5 + Math.random() * .3, c: alza(['#FFD24A', '#FF8A2A', '#FFFFFF']) }); } }); }
    const relampago = (x0, y0, x1, y1, tm, c, dur = 340) => nuevo(tm, dur, p => { const a = 1 - p * p; chasq(x0, y0, x1, y1, .7, c, .1, a); if (p < .7) chasq(x0, y0, x1, y1, .7, '#FFFFFF', .045, a * .8); frente.haz([x0, y0, .6], [x1, y1, .6], .9 * a, c, .5 * a); });

    const V = {
      tras: (ms, fn) => J.tras(ms, fn), esp: ms => J.esp(ms),
      efecto: e => { const tm = e.tm || 0;
        if (e.k === 'fila' || e.k === 'col') { const f = e.k === 'fila', r = e.r, c = e.c != null ? e.c : H, co = linC[e.t] || linC[0];
          if (e.cohete) { J.tras(tm, () => { brillos(px(c), py(r), '#FFE08A', 8); sacude(.3); }); if (f) { cohete(r, c, 1, 0, tm, co); cohete(r, c, -1, 0, tm, co); } else { cohete(r, c, 0, 1, tm, co); cohete(r, c, 0, -1, tm, co); } }
          else { const cc = e.t >= 0 ? CLARO[e.t] : '#8FE8FF', X = px(c), Y = py(r); J.tras(tm, () => { sacude(.45); frente.nueva({ x: X, y: Y, z: .7, k: TP.luz, s: 1, s1: 3.4, vida: .3, c: cc, sube: .05 }); }); if (f) { relampago(X, Y, H + .1, Y, tm, cc); relampago(X, Y, -H - .1, Y, tm, cc); } else { relampago(X, Y, X, H + .1, tm, cc); relampago(X, Y, X, -H - .1, tm, cc); } } }
        if (e.k === 'anillo') explosion(e.x, e.y, e.rad, tm);
        if (e.k === 'chispazo') { const X0 = px(e.x0), Y0 = py(e.y0), X1 = px(e.x1), Y1 = py(e.y1), vu = Math.min(170, tm), L = Math.hypot(X1 - X0, Y1 - Y0); nuevo(tm - vu, Math.max(60, vu), p => { const u = M.sale(p), h = Math.sin(u * PI) * Math.min(1.2, L * .2), X = mez(X0, X1, u), Y = mez(Y0, Y1, u) + h * .4, Z = .6 + h; frente.una(X, Y, Z, .8, TP.destello, e.c, 1, p * 8); frente.una(X, Y, Z, .7, TP.luz, e.c, .9); frente.nueva({ x: X, y: Y, z: Z, k: TP.luz, s: .34, vida: .3, c: e.c }); chasq(X0, Y0, X, Y, .6, e.c, .045, .75); }, () => brillos(X1, Y1, e.c, 3)); }
      },
      letrero: (x, y, t, v, tm) => J.tras(tm || 0, () => { const [X, Y] = J.px(x - H, H - y, .6, me), gr = v > 1.2; J.letrero(t, gr ? cx0 : X, gr ? cy - pxu * .5 : Y, 'rb-l' + (gr ? ' gr' : /comb|casc/i.test(t) ? ' me' : ''), gr ? 1700 : 1050); }),
      danar: (r, c, k, hp, tm = 0) => J.tras(tm, () => { const o = obs[r][c]; if (!o) return; o.hp = hp; o.g = 1; const X = px(c), Y = py(r);
        if (k === 'hielo') { for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, v = 1.5 + Math.random() * 3; migH.nueva({ x: X + Math.cos(a) * .25, y: Y + Math.sin(a) * .25, z: .3, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 1.6, vz: 2 + Math.random() * 4, g: 17, gz: 9, fondo: -.15, s: .16 + Math.random() * .22, an: 1.3, vida: .8 + Math.random() * .3, c: alza(['#E6F8FF', '#A6DFFF', '#FFFFFF', '#7CC6F5']) }); } frente.nueva({ x: X, y: Y, z: .5, k: TP.luz, s: .8, s1: 1.9, vida: .3, c: '#BFEFFF' }); brillos(X, Y, '#FFFFFF', 4); }
        else { for (let i = 0; i < (hp > 0 ? 5 : 12); i++) { const a = Math.random() * 6.28, v = 1.4 + Math.random() * 3; migM.nueva({ x: X + Math.cos(a) * .25, y: Y + Math.sin(a) * .25, z: .4, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 2, vz: 2 + Math.random() * 4.5, g: 18, gz: 9, fondo: -.12, s: .22 + Math.random() * .34, vida: .9 + Math.random() * .3, c: alza(['#C98440', '#E2A65E', '#9A5B22']) }); } for (let i = 0; i < 4; i++) frente.nueva({ x: X + (Math.random() - .5) * .5, y: Y + (Math.random() - .5) * .5, z: .5, vy: .6, k: TP.humo, s: .4, s1: .95, r: Math.random() * 6, vida: .5, c: '#E8CFA4', a: .6, ad: 0 }); }
        if (hp <= 0) { obs[r][c] = null; sacude(.18); } pintaMetas(); }),
      cadenaRota: (r, c, x, tm = 0) => { x.lock = true; J.tras(tm, () => { x.lock = false; x.v3 && (x.v3.vs = 8); const X = px(c), Y = py(r); for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28, v = 1.6 + Math.random() * 2.6; migA.nueva({ x: X + Math.cos(a) * .3, y: Y + Math.sin(a) * .3, z: .5, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 1.8, vz: 2.5 + Math.random() * 3, g: 18, gz: 9, fondo: -.1, s: .2, vida: .9, c: '#FFFFFF' }); } brillos(X, Y, '#FFE08A', 6); pintaMetas(); }); },
      nace: (r, c, x) => { const X = px(c), Y = py(r), co = x.t >= 0 ? CLARO[x.t] : '#FFFFFF'; vis(x).vs = 10; frente.nueva({ x: X, y: Y, z: .6, k: TP.luz, s: .9, s1: 2.5, vida: .36, c: co, sube: .05 }); frente.nueva({ x: X, y: Y, z: .6, k: TP.sol, s: 1.1, s1: 2.5, r: Math.random(), vr: 2.5, vida: .55, c: '#FFF3B0', a: .9, sube: .1 }); brillos(X, Y, co, 9); },
      convierte: (x, tm) => { vis(x).pp = J.t + tm / 1000; },
      romper: (L, nuevos) => { mucho = L.length; const j = new Map(); nuevos.forEach(([d, , , , cel]) => (cel || []).forEach(([a, b]) => j.set(a * N + b, d))); let fin = 0; L.forEach(o => { const d = o.tm ? null : j.get(o.r * N + o.c); const mt = o.x.t >= 0 && metaDe(o.x.t); if (mt) enVuelo[o.x.t] = (enVuelo[o.x.t] || 0) + 1; o.x.rom = { t: J.t + o.tm / 1000, j: d, por: o.tm > 0, meta: mt && !d }; if (d && mt) vuela(o.x.t, px(o.c), py(o.r), 40); fin = Math.max(fin, o.tm); }); return J.esp(fin + (j.size ? 185 : 105)); },
      arriba: x => { x.arr = 1; J.tras(260, () => { x.arr = 0; }); },
      niega: x => { x.sac = J.t; if (x.lock) x.sacC = J.t; },
      datos: pintaDatos,
      combo: n => { if (n < 2) return; const P = ['¡Bien!', '¡Genial!', '¡Fantástico!', '¡Increíble!', '¡Explosivo!', '¡Espectacular!'], t = P[Math.min(P.length - 1, n - 2)]; if (n >= 3 || n === 2) { J.letrero(t, cx0, cy - pxu * 1.2, 'rb-l elogio c' + Math.min(5, n), 1250); if (n >= 3) di(alza(['¡Qué cascada!', '¡Eso es!', '¡Sigue así!', '¡Qué jugada!'])); } },
      revolver: () => { J.letrero('Sin jugadas: revolviendo', cx0, cy, 'rb-l gr', 1500); },
      nivel, sobran, fin: terminar
    };

    /* ---------- objetivos ---------- */
    const metaDe = t => { const G = api.G; return G && G.L.tipo === 'recoger' && G.L.need[t] !== undefined; };
    function vuela(t, X, Y, espera = 0) {   // la figura juntada vuela a su lugar en el marcador
      const des = metas.querySelector(`[data-t="${t}"] img`); if (!des) { enVuelo[t]--; return; }
      const [x0, y0] = J.px(X, Y, .3, me), im = E('img', 'rb-vu'); im.src = IMG[t]; im.alt = ''; im.style.width = im.style.height = pxu * .95 + 'px'; J.letras.append(im); const lado = (Math.random() - .5) * 2, d = 520 + Math.random() * 180 + vuelos * 28; vuelos++;
      im.style.transform = `translate(${x0 - pxu * .475}px,${y0 - pxu * .475}px)`;
      J.anima(d, (p) => { const b = des.getBoundingClientRect(), x1 = b.left + b.width / 2, y1 = b.top + b.height / 2, u = p * p * (3 - 2 * p) * .35 + p * p * .65, mxx = (x0 + x1) / 2 + lado * 90, my = Math.max(y0, y1) + 46, X = (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * mxx + u * u * x1, Y = (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * my + u * u * y1, k = mez(1 + Math.sin(Math.min(1, p * 2.4) * PI) * .3, b.width / (pxu * .95), u); im.style.transform = `translate(${X - pxu * .475}px,${Y - pxu * .475}px) rotate(${lado * 260 * p}deg) scale(${k})`; }, { espera }).then(() => { im.remove(); vuelos--; enVuelo[t]--; const c = des.parentNode; c.classList.remove('toma'); void c.offsetWidth; c.classList.add('toma'); api.sfx('mete'); pintaMetas(); });
    }
    function pintaMetas() {
      const G = api.G; if (!G) return; const L = G.L, item = (k, img, n, ok, t = null) => { let e = metas.querySelector(`[data-k="${k}"]`); if (!e) { e = E('div', 'rb-meta', `<img alt=""><b></b>`); e.dataset.k = k; if (t != null) e.dataset.t = t; e.firstChild.src = img; metas.append(e); } const tx = ok ? '✓' : M.num(n), b = e.lastChild; if (b.textContent !== tx) b.textContent = tx; e.classList.toggle('ok', ok); };
      if (L.tipo === 'recoger') Object.keys(L.need).forEach(t => { const f = Math.max(0, L.need[t] - (G.prog[t] || 0) + (enVuelo[t] || 0)); item('f' + t, IMG[t], Math.min(L.need[t], f), f <= 0, t); });
      else if (L.tipo === 'puntos') { let e = metas.querySelector('.rb-meta'); if (!e) { e = E('div', 'rb-meta pts', '<b></b><small>puntos</small>'); metas.append(e); } e.firstChild.textContent = G.pts >= L.meta && ptsVis >= L.meta ? '✓' : M.num(L.meta); e.classList.toggle('ok', ptsVis >= L.meta); }
      else if (L.tipo === 'gelatina') { const n = gel.flat().reduce((a, g) => a + g.n, 0); item('gel', IMG.gel, n, !n); }
      else { const n = k => obs.flat().filter(o => o && o.k === k).length, cad = G.g.flat().filter(x => x && x.lock).length; if (L.hielo.length) item('hielo', IMG.hielo, n('hielo'), !n('hielo')); if (L.caja.length) item('caja', IMG.caja, n('caja'), !n('caja')); if (L.cad.length) item('cad', IMG.cad, cad, !cad); }
      metas.classList.toggle('tres', metas.childElementCount > 2);
    }
    const TXT = { recoger: 'Recoge', puntos: 'Llega a', gelatina: 'Quita la gelatina', obst: 'Rompe todo' };
    let ultMov = null;
    function pintaDatos() {
      const G = api.G; if (!G) return; const m = Math.max(0, G.mov); movB.textContent = m; const c = q$('.rb-mov'); c.classList.toggle('pocos', m <= 5 && !G.fin); if (ultMov !== null && m < ultMov) { c.classList.remove('baja'); void c.offsetWidth; c.classList.add('baja'); if (m === 3) di('¡Te quedan 3 movimientos!'); } ultMov = m; pintaMetas();
    }
    function puntosVivos(dt) {
      const G = api.G; if (!G) return; if (ptsVis !== G.pts) { const d = G.pts - ptsVis; ptsVis = Math.abs(d) < 2 ? G.pts : ptsVis + d * (1 - Math.exp(-dt * 7)); ptsB.textContent = M.num(ptsVis); const L = G.L, t = L.s3, p = L.tipo === 'puntos' ? L.meta : 0;
        const pos = ptsVis <= L.s2 ? ptsVis / L.s2 * .66 : .66 + Math.min(1, (ptsVis - L.s2) / (L.s3 - L.s2)) * .34; q$('.rb-bar i').style.width = clamp(pos * 100, 0, 100) + '%'; const e = [p ? ptsVis >= p : !api.restante(), ptsVis >= L.s2, ptsVis >= L.s3]; hud.querySelectorAll('.rb-bar em').forEach((x, i) => { if (e[i] && !x.classList.contains('on') && i) { x.classList.add('on'); api.sfx('estrellita'); } else x.classList.toggle('on', !!e[i]); }); if (p) pintaMetas(); }
    }

    /* ---------- empezar un nivel ---------- */
    let primera = true;
    async function nivel(G) {
      J.cerrarCapas(); J.letras.replaceChildren(); act.length = 0; enVuelo = {}; vuelos = 0; fiesta = 0; ptsVis = G.sigue ? G.pts : 0; ptsB.textContent = M.num(ptsVis); ultMov = null; q$('.rb-bar i').style.width = '0'; hud.querySelectorAll('.rb-bar em').forEach(x => x.classList.remove('on'));
      metas.replaceChildren(); q$('.rb-niv').textContent = G.n; q$('.rb-obj-t').textContent = TXT[G.L.tipo];
      gel = G.fx.map(f => f.map(o => ({ n: o.jel, k: o.jel ? .2 : 0, get meta() { return o.jel; } }))); obs = G.fx.map(f => f.map(o => o.blk ? { k: o.blk.k, hp: o.blk.hp, g: 1 } : null));
      G.g.forEach((f, r) => f.forEach((x, c) => { if (x) { x.ent = 1; x.w = .05 + (N - 1 - r) * .055 + Math.abs(c - H + .5) * .035; x.y = -(N + 3.5 - r * .2); } }));
      pintaDatos(); J.medir();
      if (primera && !P3.sinIntro) { primera = false; await new Promise(res => { intro = { p: 0, res }; J.anima(quedo ? 200 : 2500, p => { if (intro) intro.p = Math.max(intro.p, p); }).then(finIntro); }); }
      hud.classList.remove('fuera');
      const L = G.L, lis = L.tipo === 'recoger' ? Object.keys(L.need).map(t => `<span><img src="${IMG[t]}" alt="">${L.need[t]}</span>`).join('') : L.tipo === 'puntos' ? `<span>${M.num(L.meta)} puntos</span>` : L.tipo === 'gelatina' ? `<span><img src="${IMG.gel}" alt="">${L.jel.reduce((a, g) => a + g[2], 0)}</span>` : [['hielo', L.hielo.length], ['caja', L.caja.length], ['cad', L.cad.length]].filter(x => x[1]).map(([k, n]) => `<span><img src="${IMG[k]}" alt="">${n}</span>`).join('');
      const c = E('div', 'rb-cartel', `<small>Nivel ${G.n}</small><b>${TXT[L.tipo]}</b><div>${lis}</div>${G.sigue ? '<em>Sigues donde te quedaste</em>' : G.ayuda ? `<em>+${G.ayuda} movimientos de ayuda</em>` : ''}`); c.style.top = cy + 'px'; c.style.left = cx0 + 'px'; hud.append(c); api.sfx('nace'); J.tras(1500, () => c.classList.add('ido')); J.tras(1950, () => c.remove());
      J.tras(900, () => di(G.sigue ? '¡Qué bueno que volviste!' : G.n === 1 ? 'Desliza una figura para juntar 3 iguales' : alza(['¡Combina, explota y disfruta!', `¡Vamos por el nivel ${G.n}!`, 'Junta 4 y haces un cohete', 'Junta 5 en línea y sale la estrella mágica'])));
      return J.esp(650);
    }
    function finIntro() { if (!intro) return; const r = intro.res; intro = null; r(); }

    /* ---------- final del nivel ---------- */
    async function sobran(n, pts) {   // los movimientos que sobran salen del marcador y truenan sobre el tablero (cada uno da sus puntos)
      fiesta = 1; J.letrero('¡Nivel superado!', cx0, cy - pxu * .6, 'rb-l gr', 1700); di('¡Lo lograste!'); await J.esp(700); const G = api.G, L = []; G.g.forEach((f, r) => f.forEach((x, c) => { if (x && !x.rom) L.push([r, c, x]); })); L.sort(() => Math.random() - .5);
      const k = Math.min(n, L.length, 18), paso = Math.min(150, 1500 / k); let v = n; for (let i = 0; i < k; i++) J.tras(i * paso, () => { const [r, c, x] = L[i], b = q$('.rb-mov').getBoundingClientRect(), o = new T.Vector3(); J.mundo(b.left + b.width / 2, b.bottom, D - .5, o); me.worldToLocal(o); v = Math.max(0, n - Math.round((i + 1) / k * n)); movB.textContent = v; api.sfx('mete'); const X1 = px(c), Y1 = py(r);
        nuevo(0, 300, p => { const X = mez(o.x, X1, p), Y = mez(o.y, Y1, p * p), Z = mez(1.5, .6, p); frente.una(X, Y, Z, 1, TP.destello, '#FFF3A0', 1, p * 7); frente.una(X, Y, Z, .9, TP.luz, CLARO[x.t] || '#FFFFFF', 1); frente.nueva({ x: X, y: Y, z: Z, k: TP.estrella, s: .24, r: Math.random() * 3, vida: .4, c: alza(CLARO), ad: .3 }); }, () => { x.rom = { t: J.t, por: 1 }; mucho = 6; explosion(c, r, .9); api.sfx('pop', i % 9); J.letrero('+120', ...J.px(X1, Y1, .6, me), 'rb-l', 900); }); });
      await J.esp(k * paso + 900);
    }
    const fuegos = (n = 7) => { for (let i = 0; i < n; i++) J.tras(i * 330, () => { const X = (Math.random() - .5) * (J.ancho ? 16 : 7.5), Y = (Math.random() - .1) * 5.5, c = alza(COL), cl = alza(CLARO); api.sfx('cuete'); frente.nueva({ x: X, y: Y, z: 2, k: TP.luz, s: 1, s1: 4.4, vida: .4, c: cl, sube: .03 }); for (let j = 0; j < 26; j++) { const a = j / 26 * 6.28, v = 4.4 + (j % 2) * 2 + Math.random(); frente.nueva({ x: X, y: Y, z: 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 3.4, fr: 1.9, k: j % 3 ? TP.luz : TP.destello, s: .36, vida: 1 + Math.random() * .4, c: j % 2 ? c : cl }); } }); };
    const papelitos = (n = 90) => { for (let i = 0; i < n; i++) conf.nueva({ x: (Math.random() - .5) * (J.ancho ? 20 : 10), y: 7 + Math.random() * 7, z: 1.5 + Math.random() * 4, vx: (Math.random() - .5) * 2.4, vy: -1 - Math.random() * 2, g: 1.6, s: .24 + Math.random() * .16, vida: 4.5 + Math.random() * 1.5, c: alza(COL), espera: Math.random() * 1.4 }); };
    function terminar({ gano, e, nuevoRec }) {
      const G = api.G; fiesta = gano ? 1 : 0; if (gano) { papelitos(baja ? 50 : 130); fuegos(baja ? 4 : 9); }
      const c = E('div', 'j3-caja rb-fin ' + (gano ? 'gana' : 'pierde'), `<div class="j3-cinta">${gano ? '¡Nivel superado!' : 'Sin movimientos'}</div>` + (gano
        ? `<div class="rb-est3">${[1, 2, 3].map(i => `<i class="${i <= e ? 'on' : ''}" style="animation-delay:${.35 + i * .32}s">★</i>`).join('')}</div><img class="rb-fin-pj" src="sb_pay_baila.webp" alt=""><p class="rb-fin-n">Nivel ${G.n}</p><p class="rb-fin-p">${M.num(G.pts)}<small>puntos${nuevoRec ? ' · ¡nuevo récord!' : ''}</small></p><div class="j3-bts"><button type="button" class="j3-bt ver" data-a="sig">Siguiente nivel</button><div class="j3-par"><button type="button" class="j3-bt az" data-a="otra">Repetir</button><button type="button" class="j3-bt az" data-a="mapa">Niveles</button></div></div>`
        : `<img class="rb-fin-pj" src="sb_pay_sentado.webp" alt=""><p class="rb-fin-t">${api.faltaTxt()}</p><div class="j3-bts">${G.extra ? '' : '<button type="button" class="j3-bt ver" data-a="mas">+5 movimientos y sigue</button>'}<button type="button" class="j3-bt ${G.extra ? 'ver' : 'az'}" data-a="otra">Intentar otra vez</button><button type="button" class="j3-bt az" data-a="mapa">Niveles</button></div>${G.extra ? '<p class="rb-nota">La próxima vez tendrás 3 movimientos más.</p>' : ''}`));
      J.tras(gano ? 900 : 500, () => { const f = J.capa(c, { clase: 'rb-vent' + (gano ? ' clara' : ''), fuera: false }); if (gano) for (let i = 1; i <= e; i++) J.tras(350 + i * 320, () => api.sfx('estrellita', i));
        c.addEventListener('click', ev => { const b = ev.target.closest('[data-a]'); if (!b) return; M.vibra(8); const a = b.dataset.a; if (a === 'mapa') return mapa(f); f.cerrar(); if (a === 'mas') return api.mas5(); cambia(a === 'sig' ? G.n + 1 : G.n); }); });
    }
    const cambia = n => { J.capas.querySelectorAll('.j3-capa').forEach(f => f.cerrar && f.cerrar()); api.nuevoNivel(n); };

    /* ---------- ventanas ---------- */
    function pausa() {
      const o = api.sonidos, pr = M.pref(), c = E('div', 'j3-caja rb-menu', `<div class="j3-cinta">Pausa</div><button type="button" class="j3-x" data-cerrar aria-label="Cerrar">✕</button><div class="rb-tog"><button type="button" data-a="son" class="${o.son ? 'on' : ''}">${svg(o.son ? 'son' : 'nson', 28)}<span>Sonidos</span></button><button type="button" data-a="mus" class="${o.mus ? 'on' : ''}">${svg('mus', 28)}<span>Música</span></button></div>
        <div class="j3-bts"><button type="button" class="j3-bt ver" data-cerrar>Seguir jugando</button><button type="button" class="j3-bt az" data-a="mapa">${svg('map', 20)}Niveles</button><button type="button" class="j3-bt az" data-a="reglas">${svg('reg', 20)}Reglas</button><button type="button" class="j3-bt az" data-a="otra">${svg('otra', 20)}Reiniciar el nivel</button><button type="button" class="j3-bt ro" data-a="sal">${svg('sal', 20)}Salir del juego</button></div>
        <div class="j3-cal"><span>Gráficos</span>${[['auto', 'Automático'], ['alta', 'Altos'], ['baja', 'Ligeros'], ['2d', 'Sin 3D']].map(([k, t]) => `<button type="button" data-cal="${k}" class="${pr.cal === k || k === 'baja' && pr.cal === 'media' ? 'on' : ''}">${t}</button>`).join('')}</div>`);
      const f = J.capa(c, { clase: 'rb-vent' });
      c.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; M.vibra(8); const a = b.dataset.a;
        if (b.dataset.cal) { const k = b.dataset.cal; if (k === M.pref().cal) return; M.guardarPref({ cal: k }); return k === '2d' ? sencilla() : api.reabrir(); }
        if (a === 'son' || a === 'mus') { const v = !api.sonidos[a]; api.sonidos[a] = v; b.classList.toggle('on', v); if (a === 'son') b.querySelector('svg').outerHTML = svg(v ? 'son' : 'nson', 28); return; }
        if (a === 'mapa') return mapa(f); if (a === 'reglas') return reglas(); if (a === 'sal') return salir(); if (a === 'otra') { if (api.anim) return; f.cerrar(); cambia(api.G.n); } });
    }
    function mapa(antes) {   // camino de niveles: se sube por la feria
      const d = api.leer(), hasta = Math.max(d.max || 1, 1), n = hasta + 6, paso = 92, alto = n * paso + 150, X = i => 50 + Math.sin(i * .9) * 29, Y = i => alto - 90 - i * paso;
      let pa = `M ${X(0)} ${Y(0)}`; for (let i = 1; i < n; i++) pa += ` C ${X(i - 1)} ${Y(i - 1) - paso * .5}, ${X(i)} ${Y(i) + paso * .5}, ${X(i)} ${Y(i)}`;
      const ador = Array.from({ length: Math.ceil(n * .9) }, (_, i) => { const y = alto - 60 - i * paso * 1.08, s = X(Math.max(0, (alto - 90 - y) / paso)); return `<img src="${IMG[i % 6]}" alt="" style="left:${s > 50 ? 13 + (i * 37 % 9) : 87 - (i * 31 % 9)}%;top:${y}px;--d:${(i * .37 % 2).toFixed(2)}s">`; }).join('');
      const c = E('div', 'rb-mapa', `<div class="rb-mapa-cab"><b>Niveles</b><small>Récord: ${M.num(d.rec || 0)} puntos</small><button type="button" class="j3-x" data-cerrar aria-label="Cerrar">✕</button></div><div class="rb-mapa-l j3-rueda"><div style="height:${alto}px"><svg viewBox="0 0 100 ${alto}" preserveAspectRatio="none" aria-hidden="true"><path d="${pa}" class="b"/><path d="${pa}" class="a"/></svg>${ador}${Array.from({ length: n }, (_, i) => { const k = i + 1, e = d.est[k] || 0, cer = k > hasta; return `<button type="button" ${cer ? 'disabled' : ''} data-n="${k}" class="${cer ? 'cer' : e ? 'ya' : ''}${k === hasta ? ' aqui' : ''}" style="left:${X(i)}%;top:${Y(i)}px" aria-label="Nivel ${k}${cer ? ', cerrado' : ''}"><b>${cer ? '🔒' : k}</b>${cer ? '' : `<small>${[1, 2, 3].map(j => `<i class="${j <= e ? 'on' : ''}">★</i>`).join('')}</small>`}${k === hasta ? `<img class="yo${X(i) < 50 ? ' de' : ''}" src="sb_payaso.webp" alt="">` : ''}</button>`; }).join('')}</div></div>`);
      const f = J.capa(c, { clase: 'rb-vent entera' }), l = c.querySelector('.rb-mapa-l'), ver = () => { l.scrollTop = Y(hasta - 1) - l.clientHeight * .55; }; ver(); requestAnimationFrame(ver);
      c.addEventListener('click', ev => { const b = ev.target.closest('[data-n]'); if (!b || b.disabled || api.anim && !api.G.fin) return; M.vibra(8); cambia(+b.dataset.n); });
    }
    function reglas() {
      const ic = k => `<img src="${IMG[k]}" alt="">`, esp = [['ch', 'Cohete', '4 en línea', 'Se lleva toda la fila o la columna.'], ['barril', 'Barril explosivo', '4 en cuadrado', 'Explota y se lleva lo de alrededor (3×3).'], ['bomba', 'Bomba de color', '5 en forma de T o L', 'Cámbiala por una figura y truenan todas las de ese tipo.'], ['estrella', 'Estrella mágica', '5 en línea', 'Se lleva todas las figuras del tipo con que se creó.'], ['rayo', 'Rayo poderoso', '5 en forma de cruz', 'Se lleva la fila y la columna completas.']];
      const av = [['ch', 'cv', 'Doble cohete', 'Fila y columna completas.'], ['ch', 'barril', 'Cohete explosivo', 'Tres filas y tres columnas.'], ['bomba', 'ch', 'Bomba + cohete', 'Las figuras de un tipo se vuelven cohetes y explotan.'], ['bomba', 'estrella', 'Bomba + estrella', 'Elimina dos tipos de figuras.'], ['estrella', 'barril', 'Estrella + barril', 'Un tipo completo y lo que está alrededor.'], ['bomba', 'rayo', 'Bomba + rayo', 'Las figuras de un tipo se vuelven rayos.'], ['estrella', 'estrella', 'Estrella + estrella', 'Limpia todas las figuras normales.']];
      const c = E('div', 'j3-caja rb-reglas', `<div class="j3-cinta">Reglas</div><button type="button" class="j3-x" data-cerrar aria-label="Cerrar">✕</button><div class="j3-rueda rb-rg"><p>Desliza una figura hacia un lado para juntar <b>3 o más iguales</b>. Cada nivel tiene un objetivo y movimientos limitados.</p><h3>Poderes</h3>${esp.map(([k, t, como, hace]) => `<div class="rb-rg-f">${ic(k)}<div><b>${t}</b><em>${como}</em><p>${hace}</p></div></div>`).join('')}<h3>Junta dos poderes</h3><div class="rb-rg-av">${av.map(([a, b, t, d]) => `<div><span>${ic(a)}<i>+</i>${ic(b)}</span><b>${t}</b><p>${d}</p></div>`).join('')}</div><p>Cambiar de lugar dos poderes que estén juntos cuenta como un solo movimiento. Si un poder alcanza a otro, también explota.</p>
        <h3>Obstáculos</h3>${[['hielo', 'Hielo', 'Se rompe con combinaciones de al lado o con poderes.'], ['caja', 'Caja', 'Igual que el hielo, pero aguanta dos golpes.'], ['cad', 'Cadena', 'La figura no se mueve hasta que una combinación o un poder rompa la cadena.'], ['gel', 'Gelatina', 'Se quita con combinaciones encima; la oscura necesita dos.']].map(([k, t, d]) => `<div class="rb-rg-f ch">${ic(k)}<div><b>${t}</b><p>${d}</p></div></div>`).join('')}
        <h3>Puntos</h3><ul><li>Línea de 3: 60 · de 4: 100 · de 5 o más: 200 y más. En cascada cada vuelta suma 50 extra.</li><li>Cohete 150, barril 200, rayo 250, bomba 300, estrella mágica 350, y 60 más por cada figura extra con la que lo hiciste.</li><li>Cada figura que revienta un poder vale de 30 a 45. Si juntas dos poderes, 60 por figura y 500 de la combinación.</li><li>Hielo 40, caja 20 por golpe y 60 al romperse, cadena 30.</li><li>Cada movimiento que te sobre da 120 puntos.</li></ul>
        <h3>Estrellas</h3><p>Cumplir el objetivo da 1 estrella; con más puntos ganas la segunda y la tercera. Si te quedas sin movimientos puedes seguir con 5 más, y cada vez que pierdas un nivel la siguiente vez tendrás 3 movimientos más.</p></div>`);
      J.capa(c, { clase: 'rb-vent' });
    }

    /* ---------- dedo y teclado ---------- */
    let arr = null; const inv = new T.Matrix4(), ro = new T.Vector3(), rd = new T.Vector3();
    const casilla = (x, y) => { const ra = J.rayo(x, y).ray; inv.copy(me.matrixWorld).invert(); ro.copy(ra.origin).applyMatrix4(inv); rd.copy(ra.direction).transformDirection(inv); const k = (.15 - ro.z) / rd.z, X = ro.x + rd.x * k, Y = ro.y + rd.y * k; return [Math.floor(H - Y), Math.floor(X + H), X, Y]; };
    const ok = (r, c) => r >= 0 && c >= 0 && r < N && c < N;
    cv.addEventListener('pointerdown', e => {
      if (intro) { finIntro(); return; } e.preventDefault(); if (!listo || api.anim || api.G.fin) return; const [r, c, X, Y] = casilla(e.clientX, e.clientY); if (!ok(r, c)) { api.sel = null; return; } try { cv.setPointerCapture(e.pointerId); } catch (x) {} api.quieto = performance.now(); api.pista = null; const s = api.sel, G = api.G;
      if (s && Math.abs(s[0] - r) + Math.abs(s[1] - c) === 1) { api.sel = null; api.intercambiar(s, [r, c]); return; }
      const x = G.g[r][c]; if (!x) { api.sel = null; if (obs[r][c]) { obs[r][c].g = .6; api.sfx('no'); } return; } if (x.lock) { V.niega(x); api.sfx('no'); return; } arr = { k: [r, c], x, X, Y, id: e.pointerId }; api.sel = [r, c]; api.sfx('toca');
    });
    cv.addEventListener('pointermove', e => { if (!arr || arr.id !== e.pointerId) return; const [, , X, Y] = casilla(e.clientX, e.clientY), dx = X - arr.X, dy = Y - arr.Y, h = Math.abs(dx) > Math.abs(dy), v = vis(arr.x), lim = .34; v.ox = h ? clamp(dx, -lim, lim) * .8 : 0; v.oy = h ? 0 : clamp(dy, -lim, lim) * .8;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < lim) return; const d = h ? [0, Math.sign(dx)] : [-Math.sign(dy), 0], a = arr.k, b = [a[0] + d[0], a[1] + d[1]]; arr = null; api.sel = null; if (ok(...b)) api.intercambiar(a, b); });
    const suelta = () => { arr = null; }; cv.addEventListener('pointerup', suelta); cv.addEventListener('pointercancel', suelta);
    hud.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; M.vibra(8); if (intro) finIntro(); if (b.dataset.x === 'sal') salir(); else if (listo) pausa(); });

    /* ---------- cada cuadro ---------- */
    function paso(dt, t) {
      F.paso(t); sac = Math.max(0, sac - dt * 3.2); camara(t); todas.forEach(k => k.empieza()); som.empieza(); atras.empieza(); frente.empieza();
      const G = api.G; if (G && G.g.length && gel.length) { if (!api.anim && !G.fin && !api.pista && !api.sel && performance.now() - api.quieto > 6000) api.pista = api.hayJugada(); for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { obstaculo(r, c, t, dt); const x = G.g[r][c]; if (x) pieza(x, r, c, t, dt); } }
      for (let i = act.length - 1; i >= 0; i--) { const a = act[i], p = (t - a.t) / a.d; if (p < 0) continue; if (p >= 1) { act.splice(i, 1); if (a.al) a.al(); continue; } a.fn(p, t); }
      B.pintaFocos(t, fiesta ? 'fiesta' : '', baja ? null : atras); todas.forEach(k => k.fin()); som.fin(); [migD, migM, migH, migA, conf].forEach(k => k.paso(dt)); atras.paso(dt); frente.paso(dt); puntosVivos(dt); api.pasoPayaso(performance.now());
    }
    P3._J = J; P3._V = V; P3._api = api; P3.pausa = pausa; P3.mapa = mapa; P3.reglas = reglas; P3._px = (r, c) => J.px(px(c), py(r), .15, me);
    await carga(1); J.andar(); listo = true;
    return { V, cerrar: () => J.cerrar(), atras: () => { const f = J.capas.lastElementChild; if (f && f.cerrar && !f.ido && !f.querySelector('.rb-fin')) { f.cerrar(); return true; } return false; } };
  };
})();

/* Estiba · el fondo: el ingenio y el cerro de las fotos que mandó Edgar (1 de enero de 2027), con cañaverales al frente y sin el camino del medio.
   - El cerro es el de su foto de verdad (juegos/estiba/es_cerro.webp): se le quitaron el cielo, la fábrica y los árboles de enfrente; las antenas van en 3D.
   - La fábrica está hecha con las formas, los colores y las medidas de esa foto: los cuatro tubos oscuros con tapas blancas, la chimenea oscura,
     la nave clara de lámina con su anexo, la chimenea corta y la alta con su espiral. 1 pixel de la foto = .183 unidades.
   - Las nubes (es_nubes.webp) y los árboles (es_arboles.webp) se hicieron aquí mismo; la caña de atrás se dibuja una vez al abrir y se repite en tiras.
   El cielo cambia con el nivel, como siempre. Unidades: 1 = un bloque del juego. */
(() => {
  'use strict';
  const T = window.THREE, M = window.S80M3, mat = M.mat, mez = M.mez, PI = Math.PI, TP = M.TIPO, PISO = -1, ZF = -99;

  /* la hora del día cambia con el nivel. Cielo: a arriba, m en medio, h horizonte; nubes: nl con sol, ns en sombra, nu cuántas; n neblina; l luz del patio;
     s sol y c cielo sobre el paisaje (rojo, verde, azul), d de dónde viene el sol; sx, sy el sol en el cielo; no noche 0..1 */
  const HORAS = [
    { a: '#2F80CC', m: '#84BCE6', h: '#DCEAF1', nl: '#FFFFFF', ns: '#AEBFD3', nu: .92, n: '#C3D7E4', l: '#FFFFFF', s: [1.16, 1.07, .90], c: [.47, .55, .64], d: [-.42, .62, .66], sx: .16, sy: .86, no: 0 },
    { a: '#1E6FC6', m: '#6BAFE5', h: '#CFE5F3', nl: '#FFFFFF', ns: '#A3B8D2', nu: .78, n: '#BCD6E8', l: '#FFFCF2', s: [1.24, 1.18, 1.05], c: [.47, .55, .64], d: [-.25, .80, .55], sx: .1, sy: .92, no: 0 },
    { a: '#6685A8', m: '#D3BE97', h: '#FFE2A0', nl: '#FFE8B8', ns: '#87898F', nu: 1, n: '#E3CDA0', l: '#FFE2B4', s: [1.34, .90, .46], c: [.50, .47, .46], d: [-.66, .36, .66], sx: .06, sy: .78, no: 0 },
    { a: '#3B3D7C', m: '#D3747C', h: '#FFB25E', nl: '#FFB07A', ns: '#6B5580', nu: 1, n: '#D48A74', l: '#FFB694', s: [1.18, .54, .27], c: [.40, .32, .42], d: [-.78, .22, .59], sx: .05, sy: .745, no: .25 },
    { a: '#171B49', m: '#513F87', h: '#DB7A8B', nl: '#C88AA2', ns: '#39336A', nu: .85, n: '#6A5084', l: '#A08AD6', s: [.34, .20, .30], c: [.24, .20, .38], d: [-.74, .32, .59], sx: .07, sy: .62, no: .7 },
    { a: '#060A20', m: '#10204D', h: '#284680', nl: '#566FA8', ns: '#131E44', nu: .6, n: '#1B2E5C', l: '#6079BC', s: [.11, .155, .29], c: [.045, .066, .145], d: [-.40, .74, .54], sx: .15, sy: .86, no: 1 },
    { a: '#31508C', m: '#B08FB3', h: '#FFCBA0', nl: '#FFD6BA', ns: '#7D7AA3', nu: .95, n: '#C4A6AE', l: '#C9A8CC', s: [.92, .58, .46], c: [.38, .34, .46], d: [-.72, .30, .62], sx: .07, sy: .735, no: .3 }];

  /* manchas suaves al azar, siempre iguales */
  const azar2 = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }, sua = t => t * t * (3 - 2 * t);
  const rui = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = sua(x - i), g = sua(y - j); return mez(mez(azar2(i, j), azar2(i + 1, j), f), mez(azar2(i, j + 1), azar2(i + 1, j + 1), f), g); };
  const nubla = (x, y, n = 4) => { let a = .5, s = 0, k = 0; for (let i = 0; i < n; i++) { s += a * rui(x, y); k += a; a *= .5; x = x * 2.03 + 11.7; y = y * 2.03 + 5.3; } return s / k; };

  /* ---------- la caña ---------- */
  // hoja: sube, se dobla y cuelga; en canal, con su nervio claro en medio (uv.x = 0) y la punta que amarillea
  const hoja = (largo, ancho, a0, a1, seg) => {
    const P = [], N = [], C = [], U = [], I = []; let x = 0, y = 0; const be = .42, cb = Math.cos(be), sb = Math.sin(be);
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, th = a0 + (a1 - a0) * Math.pow(t, 1.35), w = ancho / 2 * (t < .2 ? .45 + .55 * t / .2 : Math.pow(Math.max(0, 1 - (t - .2) / .8), .72)), nx = -Math.cos(th), ny = Math.sin(th), al = w * .45;
      const v = mez(.2, 1, Math.min(1, t * 1.9)), r = v * (1 + .34 * t * t), g = v * (1 + .16 * t * t), b = v * (1 - .15 * t);
      [[-1, 1, 1.06], [0, 1, 1.1], [0, -1, 1], [1, -1, .92]].forEach(([s, q, l]) => { const e = Math.abs(s); P.push(x + nx * al * e, y + ny * al * e, s * w); const m = Math.hypot(nx * cb, ny * cb + .3, sb * q); N.push(nx * cb / m, (ny * cb + .3) / m, sb * q / m); C.push(r * l, g * l, b * l); U.push(s, t); });
      if (k) { const o = k * 4; I.push(o - 4, o - 3, o + 1, o - 4, o + 1, o, o - 2, o - 1, o + 3, o - 2, o + 3, o + 2); }
      x += largo / seg * Math.sin(th); y += largo / seg * Math.cos(th);
    }
    const g = new T.BufferGeometry(), at = (n, a, k) => g.setAttribute(n, new T.Float32BufferAttribute(a, k)); at('position', P, 3); at('normal', N, 3); at('tono', C, 3); at('uv', U, 2); g.setIndex(I); return g;
  };
  const VERDES = ['#5F9A2C', '#77AE38', '#4E8A26', '#8DBB45', '#3F7821', '#6AA332', '#558F29', '#82B23E', '#4A8425', '#70A834', '#A7BE52', '#93A04A'];
  // mata de caña: det 0 = de cerca (con tallos y hojas secas abajo), 1 = más sencilla
  const mata = (det, sem) => {
    const r = M.azar(sem), L = [], n = det ? 10 : 15, seg = det ? 3 : 5, an = det ? .5 : .4;
    if (!det) { [[-.3, .12], [.32, -.06], [.02, .36]].forEach(([x, z], i) => { L.push({ g: new T.CylinderGeometry(.075, .1, 2.5, 5), m: mat(x, 1.25, z, 0, i, x * .2), c: ['#7A4B33', '#8A8440', '#6B3E30'][i] }); [.5, 1.05, 1.6].forEach(y => L.push({ g: new T.CylinderGeometry(.108, .108, .06, 5), m: mat(x * (1 - y * .03), y, z), c: '#B59A68' })); });
      for (let i = 0; i < 3; i++) L.push({ g: hoja(1.7 + r() * .7, .24, 1.1 + r() * .5, 2.9, 3), m: mat((r() - .5) * .4, 1.3 + r() * .6, (r() - .5) * .4, 0, i * 2.1 + r(), 0), c: i % 2 ? '#B79B62' : '#9C8350', t: 1 }); }
    for (let i = 0; i < n; i++) {
      const q = i / n, k = q < .38 ? 0 : q < .68 ? 1 : 2, [y0, l, a0, a1] = [[2.1 + r() * .7, 3.5 + r() * .9, .05 + r() * .18, .5 + r() * .75], [1.7 + r() * .7, 3.1 + r() * .8, .3 + r() * .25, 1.65 + r() * .6], [.8 + r() * .9, 2.3 + r() * .8, .5 + r() * .35, 2.2 + r() * .6]][k];
      L.push({ g: hoja(l, an * (.8 + r() * .4), a0, a1, seg), m: mat((r() - .5) * .5, y0, (r() - .5) * .5, 0, i * 2.39996 + r() * .6, 0), c: VERDES[(i * 5 + sem) % 12], t: 1 });
    }
    return M.juntar(L);
  };
  const pasto = sem => { const r = M.azar(sem), L = []; for (let i = 0; i < 9; i++) L.push({ g: hoja(.6 + r() * .6, .1, .1 + r() * .45, .9 + r() * .9, 2), m: mat((r() - .5) * .5, 0, (r() - .5) * .3, 0, i * 2.4 + r(), 0), c: ['#5B8A30', '#7C9C40', '#47732A', '#A39A55'][i % 4], t: 1 }); return M.juntar(L); };

  const RUI = 'float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }\n';
  const SAL = 'gl_FragColor = vec4(c, 1.);\n#include <encodings_fragment>\n';

  M.campo = J => {
    const F = { grupo: new T.Group(), anim: [], horas: HORAS }, G = F.grupo, fino = J.cal === 'alta', baja = J.cal === 'baja', R = M.azar(8), mats = [], h0 = HORAS[0];
    const S = (o = {}) => { const m = M.dulce({ tonos: true, niebla: [110, 620], ambiente: true, ...o }); mats.push(m); return m; };
    const mete = (g, m, x = 0, y = 0, z = 0, orden = 0) => { const q = new T.Mesh(g, m); q.position.set(x, y, z); q.renderOrder = orden; G.add(q); return q; };
    const cajaR = (w, h, d, r = .2) => M.caja(w, h, d, r, 1), cil = (a, b, h, n = 16) => new T.CylinderGeometry(a, b, h, fino ? n : Math.max(8, Math.round(n * .6)));
    const c3 = c => { const k = new T.Color(c); return new T.Vector3(k.r, k.g, k.b); }, v3 = a => new T.Vector3(...a), geo = (P, U, I, C) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); if (U) g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); if (C) g.setAttribute('tono', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; };
    // luz que comparten todos los materiales del paisaje
    const lz = F.luz = { sol: { value: v3(h0.s) }, cie: { value: v3(h0.c) }, dir: { value: v3(h0.d).normalize() }, nc: { value: M.lin(h0.n) } };

    /* imágenes: se esperan antes de enseñar el juego; en teléfonos sencillos se guardan a la mitad */
    const esp = [], foto = (src, rep) => { const t = new T.Texture(); t.wrapS = rep ? T.RepeatWrapping : T.ClampToEdgeWrapping; t.anisotropy = fino ? 4 : 1; esp.push(new Promise(ok => { const im = new Image(); im.onload = () => { let q = im; if (baja) { q = document.createElement('canvas'); q.width = im.width >> 1; q.height = im.height >> 1; q.getContext('2d').drawImage(im, 0, 0, q.width, q.height); } t.image = q; t.needsUpdate = true; ok(1); }; im.onerror = () => ok(0); im.src = src; })); return t; };
    const tCerro = foto('es_cerro.webp'), tNubes = foto('es_nubes.webp', 1), tArbol = foto('es_arboles.webp'); [tCerro, tArbol].forEach(t => { t.premultiplyAlpha = false; });
    F.lista = Promise.race([Promise.all(esp), new Promise(r => setTimeout(r, 9000))]);

    /* ---------- cielo: degradado, sol o luna, estrellas y nubes ---------- */
    const u = F.u = { ca: { value: c3(h0.a) }, cm: { value: c3(h0.m) }, ch: { value: c3(h0.h) }, nl: { value: c3(h0.nl) }, ns: { value: c3(h0.ns) }, nu: { value: h0.nu }, sol: { value: new T.Vector2(h0.sx, h0.sy) }, no: { value: 0 }, hor: { value: .7 }, nub: { value: tNubes } };
    F.cielo = M.fondo(`uniform vec3 ca, cm, ch, nl, ns; uniform vec2 sol; uniform float no, hor, nu; uniform sampler2D nub; float hs(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      void main(){ float y = clamp((q.y - hor) / (1. - hor), 0., 1.); vec3 k = y > .45 ? mix(cm, ca, smoothstep(.45, .96, y)) : mix(ch, cm, smoothstep(0., .45, y)); float tapa = 1. - smoothstep(.9, .985, q.y);
        vec2 g = vec2(q.x * asp, q.y) * 52., i = floor(g); float e = hs(i), b = smoothstep(.13, .0, length(fract(g) - vec2(.2 + .6 * hs(i + 3.1), .2 + .6 * hs(i + 7.7)))) * step(.9, e) * (.6 + .4 * sin(reloj * 2. + e * 90.)); k += b * no * tapa * smoothstep(.05, .3, y) * (.4 + .6 * hs(i + 1.7));
        vec2 d = (q - sol) * vec2(asp, 1.); float r = length(d) * .95; vec3 ls = mix(mix(ch, vec3(1., .97, .88), .72), vec3(.86, .91, 1.), no); k += (ls - k) * tapa * clamp(exp(-r * mix(7.5, 12., no)) * .7, 0., 1.);
        vec3 disco = mix(vec3(1., .99, .93), vec3(.95, .97, 1.) * (.70 + .34 * texture2D(nub, d * 3.2 + vec2(.62, .30)).r), no); k = mix(k, disco, tapa * smoothstep(mix(.040, .034, no), mix(.010, .031, no), r));
        vec4 t = texture2D(nub, vec2(q.x * asp / (2.3 * (1. - hor)) + reloj * .0016 + .33, .03 + .97 * y)); float al = smoothstep(.02, .9, t.a) * nu * tapa; vec3 c = mix(ns, nl, smoothstep(.34, .97, t.r)); c += (ls - c) * exp(-r * 5.) * .55 * (1. - no * .6) * (1. - .5 * t.a);
        k = mix(k, c, al); gl_FragColor = vec4(k, 1.); }`, u); F.cielo.material.depthTest = true; F.cielo.renderOrder = 10; G.add(F.cielo);   // se pinta al final, solo donde nada lo tapa

    /* ---------- suelo: patio de concreto al frente; atrás, tierra entre los surcos, el patio del ingenio y más parcelas ---------- */
    const pg = new T.PlaneGeometry(900, 460); pg.rotateX(-PI / 2); pg.translate(0, 0, -170);
    mete(pg, new T.ShaderMaterial({ uniforms: { luz: M.ambiente, ...lz }, vertexShader: 'varying vec3 w; varying float pr; void main(){ vec4 a = modelMatrix * vec4(position, 1.); w = a.xyz; vec4 m = viewMatrix * a; pr = -m.z; gl_Position = projectionMatrix * m; }', fragmentShader: 'precision highp float; varying vec3 w; varying float pr; uniform vec3 luz, nc, sol, cie;\n' + RUI + `
      void main(){ vec2 p = w.xz; float a = n2(p * .5), b = n2(p * 3.1); vec3 c;
        if (p.y > -7.3) { float lej = smoothstep(120., 40., pr), m = n2(p * .23 + 7.);      // patio: losas, juntas, manchas y la raya de la zona de carga
          c = mix(vec3(.68, .66, .615), vec3(.79, .765, .715), a) * (.93 + b * .1) * (.92 + .16 * m); c *= 1. - .10 * lej * n2(p * 11.); c = mix(c, c * vec3(.80, .78, .76), smoothstep(.62, .8, n2(p * .9 + 31.)) * .7); vec2 l = abs(fract(p / 5.) - .5); c *= 1. - .30 * lej * smoothstep(.487, .5, max(l.x, l.y));
          vec2 z = abs(p - vec2(0., .2)) - vec2(8.2, 3.9); float d = max(z.x, z.y); c = mix(c, mix(vec3(.90, .66, .09), vec3(.14, .145, .17), step(.5, fract((p.x + p.y) * .42))) * (.86 + .18 * b), smoothstep(.05, .0, abs(d) - .28) * (.93 - .3 * smoothstep(.55, .8, n2(p * 4.))));
          c *= mix(1., .55, smoothstep(-6.6, -7.3, p.y)); c *= 1. - (1. - smoothstep(.45, 1.15, length((p - vec2(.4, .3)) / vec2(8.6, 3.4)))) * .5; c = pow(c, vec3(2.2)) * luz; }
        else { c = mix(vec3(.13, .15, .06), vec3(.22, .22, .10), a) * (.8 + .3 * b);                                                // tierra con hoja seca, a la sombra de la caña
          vec2 ce = floor(vec2(p.x / 34. + .5 * step(.5, fract(p.y / 52.)), p.y / 26.)); float q = h(ce + 3.7); vec3 par = mix(vec3(.28, .43, .17), vec3(.52, .58, .28), q); par *= .84 + .2 * smoothstep(.2, .8, abs(fract((q > .5 ? p.x : p.x + p.y * .6) * .55) - .5) * 2.); par *= .88 + .24 * a; c = mix(c, par, smoothstep(-112., -122., p.y));
          vec3 ya = mix(vec3(.50, .43, .32), vec3(.62, .55, .42), a) * (.9 + .16 * b); c = mix(c, ya, smoothstep(5., 0., max(abs(p.x + 8.) - 34., abs(p.y + 101.) - 8.)) * .9); c = pow(c, vec3(2.2)) * (cie + sol * .62); }
        c = mix(c, nc, smoothstep(170., 640., pr) * .74); gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), 1.); }` }), 0, PISO, 0, 7);

    /* ---------- el cerro de la foto ----------
       Cada punto de la foto se pone en el lugar donde la cámara del juego lo ve: la cresta lejos y el pie más cerca, para que el suelo no lo tape. */
    { const f = 1975, pit = Math.asin(.15), cp = Math.cos(pit), sp = Math.sin(pit), D0 = 66, cy = 10 + .15 * D0, cz = D0 * cp, ESC = 1.02, CIMA = 333;
      const punto = (X, Y, lej = 0) => { const px = (X - 690) * ESC + 132, py = CIMA - (Y - 174) * ESC, dy = py / f * cp - sp, dz = py / f * sp + cp, pie = dy < 0 ? (cy - PISO) / -dy * dz * .965 : 1e9, d = lej || Math.min(300, Math.max(178, pie)), k = d / dz; return [px / f * k, cy + dy * k, cz - d]; };
      const P = [], U = [], I = [], nx = 54, ny = 14; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const X = i * 25, Y = 155 + 25 * j, e = Math.max(0, X - 800), t = e / 550; P.push(...punto(e ? 800 + e * 1.22 : X, Y + t * t * 120 + Math.sin(t * 9) * 5 * Math.min(1, t * 4))); U.push((e ? 1600 - X : X) / 800, 1 - j / ny); if (i < nx && j < ny) { const o = j * (nx + 1) + i; I.push(o, o + nx + 1, o + 1, o + 1, o + nx + 1, o + nx + 2); } }
      const ce = mete(geo(P, U, I), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: tCerro }, ...lz }, vertexShader: 'varying vec2 u; varying float al; void main(){ u = uv; al = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'precision highp float; uniform sampler2D t; uniform vec3 sol, cie, nc; varying vec2 u; varying float al; void main(){ vec4 a = texture2D(t, u); if (a.a < .02) discard; vec3 b = pow(a.rgb, vec3(2.2)); float g = texture2D(t, u, 4.5).g, v = clamp(g * g * 5.2, .45, 1.7); vec3 c = b * (cie * 1.02 + sol * .78 * mix(1., v, .75)); c = mix(c, nc, .07 + .13 * smoothstep(14., -1., al)); gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), a.a); }' }), 0, 0, 0, -5); ce.frustumCulled = false;
      // antenas: torres de celosía blancas y rojas, en su lugar de la foto
      const an = []; F.antenas = []; [[520.5, 214, 43, .34], [537, 212, 48, .62], [552.5, 212, 54, .74]].forEach(([X, Y, al, an2]) => { const [x, y, z] = punto(X, Y + 4, 301), h = al * ESC * 301 / f, n = Math.round(h / .62); [-1, 1].forEach(s => an.push({ g: new T.BoxGeometry(.15, h, .15), m: mat(x + s * an2 / 2, y + h / 2, z), c: '#6B5C58' })); for (let i = 0; i < n; i++) { const a = Math.atan2(h / n, an2), c = Math.floor(i / n * 7) % 2 ? '#B9B2AC' : '#A03A2F'; an.push({ g: new T.BoxGeometry(Math.hypot(h / n, an2), .1, .1), m: mat(x, y + h * (i + .5) / n, z, 0, 0, i % 2 ? a : -a), c }); } [.55, .8].forEach((k, i) => an.push({ g: new T.BoxGeometry(an2 + .7, .32, .1), m: mat(x + (i ? .2 : -.2), y + h * k, z + .1), c: '#E4E2DE' })); F.antenas.push([x, y + h, z + .4]); });
      F.anten = an;
      // sierra de lejos, con la textura del mismo monte pero casi borrada por la neblina
      const si = (z, al, fr, s, ha) => { const n = 72, Q = [], V = [], K = []; for (let i = 0; i <= n; i++) { const x = -330 + 660 * i / n, y = al * (.35 + .9 * nubla(x * fr + s, s, 4)), q = Math.abs(((x / 150 + s) % 2 + 2) % 2 - 1) * .5 + .42; Q.push(x, y, z, x, -14, z); V.push(q, .52, q, .1); if (i) { const o = i * 2; K.push(o - 2, o - 1, o, o, o - 1, o + 1); } } mete(geo(Q, V, K), new T.ShaderMaterial({ uniforms: { t: { value: tCerro }, ha: { value: ha }, ...lz }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'precision highp float; uniform sampler2D t; uniform vec3 sol, cie, nc; uniform float ha; varying vec2 u; void main(){ vec3 c = pow(texture2D(t, u).rgb, vec3(2.2)) * (cie + sol * .7); c = mix(c, nc, ha); gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), 1.); }' }), 0, PISO, 0, 9); }; si(-420, 24, .011, 3, .70); si(-340, 13, .016, 9, .48); }

    /* ---------- el ingenio ---------- */
    // lámina pintada y fierro: acanalado, tableros de tono distinto, escurrimientos de mugre y más oscuro cerca del piso (tine = 1: lámina acanalada)
    const mObra = new T.ShaderMaterial({ extensions: { derivatives: true }, uniforms: lz, vertexShader: 'attribute vec3 tono; attribute float tine; varying vec3 k, n, w; varying float la, pr; void main(){ k = tono; la = tine; n = mat3(modelMatrix) * normal; vec4 a = modelMatrix * vec4(position, 1.); w = a.xyz; vec4 m = viewMatrix * a; pr = -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: 'precision highp float; uniform vec3 sol, cie, dir, nc; varying vec3 k, n, w; varying float la, pr;\n' + RUI + `
      void main(){ vec3 N = normalize(n); vec2 t = normalize(vec2(N.z, -N.x) + 1e-4); float u = dot(w.xz, t), y = w.y + 1., pa = 1. - smoothstep(.75, .95, abs(N.y));
        float on = u * 13., at = la * clamp(1.5 - fwidth(on) * .55, 0., 1.); N = normalize(N + vec3(t.x, 0., t.y) * cos(on) * .12 * at); float q = la > .5 ? u : w.x * 1.1 + w.z * .6;
        vec3 b = k; float m = n2(vec2(q * .5, y * .4)), es = n2(vec2(q * 2.1, y * .16 + 3.)); b *= .92 + .13 * m; b *= 1. - .07 * la * h(floor(vec2(u / 1.15, y / 3.3)) + 2.); b = mix(b, b * vec3(.70, .60, .50), smoothstep(.56, .95, es) * .42 * pa); b *= 1. - .07 * at * (.5 - .5 * sin(on));
        float ju = abs(fract(y / 3.3) - .5); b *= 1. - .16 * la * pa * smoothstep(.486, .498, ju);
        float s = max(dot(N, dir), 0.), ao = .58 + .42 * smoothstep(0., 5., y); vec3 c = b * (cie * (.66 + .34 * N.y) * ao + sol * s * (.7 + .3 * ao) + sol * vec3(.09, .11, .04) * (1. - ao * .6) * (1. - N.y));
        c = mix(c, nc, .05 + .5 * smoothstep(150., 480., pr)); ` + SAL + '}' });
    { const L = [], V = [], n = fino ? 22 : 12, pon = (g, m, c, t) => L.push({ g, m, c, t }), caj = (w, h, d, x, y, z, c, ry = 0, rz = 0, t = 0) => pon(new T.BoxGeometry(w, h, d), mat(x, y, z, 0, ry, rz), c, t), tubo = (a, b, y0, y1, x, z, c, q = n) => pon(cil(a, b, y1 - y0, q), mat(x, (y0 + y1) / 2, z), c);
      const perfil = (pts, largo) => { const q = new T.Shape(); pts.forEach(([s, y], i) => i ? q.lineTo(s, y) : q.moveTo(s, y)); q.closePath(); const g = new T.ExtrudeGeometry(q, { depth: largo, bevelEnabled: false }); g.translate(0, 0, -largo / 2); g.rotateY(PI / 2); return g; };   // s = hacia atrás, y = alto, a lo largo de x
      const ox = '#5C4038', gr = '#9FA6A2', ng = ['#2C2827', '#3A322F', '#332D2C', '#423733'];

      // los cuatro tubos oscuros con sus tapas blancas, en su torre de fierro
      { const x0 = -14.3, cy = [[-2.3, -.55], [-.5, 2.3], [.55, -2.3], [2.3, .5]]; cy.forEach(([x, z], i) => { const X = x0 + x, c = ng[i]; tubo(1.14, .78, 12.1, 13.2, X, z, '#DEDDD3'); tubo(1.18, 1.14, 13.2, 13.32, X, z, '#B9B8AE'); tubo(.8, .44, 11.1, 12.1, X, z, c); tubo(.44, .44, 7.7, 11.1, X, z, c); tubo(.48, .48, 9.3, 9.45, X, z, '#5A504B'); tubo(.44, .84, 7.1, 7.7, X, z, c); tubo(.84, .84, 5.7, 7.1, X, z, ng[(i + 1) % 4]); tubo(.84, .24, 3.5, 5.7, X, z, c); tubo(.24, .24, 1.6, 3.5, X, z, c, 8); });
        [[-1.4, .9], [1.45, -.9], [0, 0]].forEach(([x, z], i) => { caj(.34, 1.9, .34, x0 + x, 12.5, z, '#2F2A2A'); tubo(.13, .13, 6.4, 12, x0 + x * .9, z * .8, i ? '#B9C0C1' : '#A7AEB0', 8); });
        const X = [-3.45, 3.45], Z = [2.9, -2.9]; X.forEach(x => Z.forEach(z => { caj(.2, 10.4, .2, x0 + x, 5.2, z, z > 0 ? ox : '#4A3731'); caj(.24, 6.2, .24, x0 + x * 1.2, 3.1, z * 1.1, '#6A3F34'); })); [10.4, 8.3].forEach((y, i) => { Z.forEach(z => caj(7.1, .17, .17, x0, y, z, i ? ox : gr)); X.forEach(x => caj(.17, .17, 5.8, x0 + x, y, 0, i ? ox : gr)); });
        caj(8.5, .2, 6.6, x0, 6.3, 0, '#8D9490'); Z.forEach(z => caj(8.6, .3, .2, x0, 6.15, z * 1.12, '#6A3F34')); for (let i = 0; i <= 10; i++) caj(.06, .95, .06, x0 - 4.1 + i * .82, 6.85, 3.25, gr); [6.95, 7.3].forEach(y => caj(8.3, .06, .06, x0, y, 3.25, gr)); caj(1.5, 1.7, 1.4, x0 - 3.1, 7.2, 1.9, '#7B4A43'); tubo(.3, .3, 6.4, 8.6, x0 - 2.6, 2.2, '#8D5A50', 8);
        [-1, 1].forEach(s => { caj(.13, 7.2, .13, x0 + s * 2.05, 3.2, 3.2, '#6A3F34', 0, s * .74); caj(.13, 3, .13, x0 + s * 1.75, 9.35, 2.9, ox, 0, s * .98); }); caj(8.2, .16, .16, x0, 3.3, 3.2, '#6A3F34');
        F.faros = [[x0 - 3.4, 7.5, 3.4], [x0 + 3.4, 7.5, 3.4], [x0, 10.6, 3]]; }

      // edificios blancos de en medio y la chimenea oscura
      caj(5.4, 3.5, 3.2, -10.9, 1.75, -1.5, '#E6E9EE', 0, 0, 1); caj(5.7, .16, 3.5, -10.9, 3.56, -1.5, '#C3C9CF'); caj(4.9, 3.9, 3.4, -6.4, 1.95, -3, '#E9ECF0', 0, 0, 1); caj(5.2, .16, 3.7, -6.4, 3.96, -3, '#C9CED3'); caj(3, 1.5, 2, -6.1, 4.8, -5, '#9DA3A6'); [[-7.4, .5, 5.2], [-5.4, .36, 5.6], [-4.6, .5, 5]].forEach(([x, r, y]) => tubo(r, r, 3.9, y, x, -3.4, '#AAB0B2', 10)); pon(cil(.3, .3, 3.4, 8), mat(-6.2, 5.3, -3.2, 0, 0, PI / 2), '#8D9498');
      { const c = ['#4C433E', '#463D39', '#51473F']; for (let i = 0; i < 9; i++) tubo(mez(.82, .74, (i + 1) / 9), mez(.82, .74, i / 9), i * 1.3, (i + 1) * 1.3, -9, .8, c[i % 3]); tubo(.82, .82, 11.5, 11.72, -9, .8, '#35302D'); [3.9, 7.8].forEach(y => tubo(.83, .83, y, y + .14, -9, .8, '#342E2B')); caj(.07, 11, .07, -9.3, 5.7, 1.62, '#6E645C'); }

      // la nave clara: se ve de esquina; el costado del frente abre abajo y se ve la tubería
      { const B = mat(2.87, 0, -7, 0, .7, 0), W = 8.6, l = 11.7, nz = W / 2, en = (g, m, c, t) => pon(g, B.clone().multiply(m), c, t), c2 = (w, h, d, x, y, z, c, t = 0, rx = 0, rz = 0) => en(new T.BoxGeometry(w, h, d), mat(x, y, z, rx, 0, rz), c, t), cr = '#DDDCC9', te = '#E9E9DC', fi = '#F0EFE4';
        en(perfil([[-4.3, 3.85], [4.3, 3.85], [4.3, 7], [1.13, 7.8], [1.13, 9.3], [-2.58, 10.45], [-4.3, 10.05]], l), mat(), cr, 1); en(perfil([[-3.9, 0], [4.3, 0], [4.3, 3.9], [-3.9, 3.9]], .5), mat(-l / 2 + .25, 0, 0), cr, 1); en(perfil([[-1, 0], [4.3, 0], [4.3, 3.9], [-1, 3.9]], l - 1), mat(.4, 0, 0), '#3A2C29');
        const techo = (s0, y0, s1, y1, x0 = -l / 2 - .18, x1 = l / 2 + .18, c = te) => { const a = Math.atan2(y1 - y0, s1 - s0), q = Math.hypot(s1 - s0, y1 - y0); en(new T.BoxGeometry(x1 - x0, .15, q + .3), mat((x0 + x1) / 2, (y0 + y1) / 2 + .07, -(s0 + s1) / 2, a), c, 1); }; techo(-4.3, 10.05, -2.58, 10.45); techo(-2.58, 10.45, 1.13, 9.3); techo(1.13, 7.8, 4.3, 7);
        c2(.16, 1.62, .16, -l / 2 - .02, 8.5, -1.13, fi); c2(.14, 6.2, .14, -l / 2 - .02, 6.95, nz + .02, fi); c2(.14, 3.3, .14, -l / 2 - .02, 5.4, -nz, fi);
        // anexo con su techo de un agua; abajo, columnas rojizas, tuberías y lo oscuro de adentro
        const a0 = -2.95, a1 = 6.2, zf = nz + 3.7, ax = (a0 + a1) / 2, al = a1 - a0; en(perfil([[-zf, 3.85], [-nz, 3.85], [-nz, 8.45], [-zf, 7.25]], al), mat(ax, 0, 0), '#D9D8C6', 1); techo(-zf, 7.27, -nz, 8.47, a0 - .2, a1 + .2); c2(al + .1, .2, .14, ax, 3.9, zf + .03, '#8B8B7E'); c2(.12, 3.5, .12, a0 - .03, 5.6, zf + .03, fi); c2(.12, 3.5, .12, a1 + .03, 5.6, zf + .03, fi); c2(l, .22, .14, 0, 3.9, nz + .03, '#8B8B7E');
        c2(l + 1, 3.9, .1, .6, 1.95, nz - 2.9, '#1F1917'); for (let i = 0; i < 8; i++) c2(.24, 3.9, .24, a0 + .15 + i * (al - .3) / 7, 1.95, zf - .25, i % 3 ? '#7A4338' : '#A79E94'); for (let i = 0; i < 6; i++) c2(.2, 3.9, .2, -l / 2 + .6 + i * 1.9, 1.95, nz - .1, '#6E3B33'); [1.5, 2.7].forEach((y, i) => c2(al, .18, .18, ax, y, zf - .3, i ? '#8D4A40' : '#9A9087')); en(cil(.34, .34, 8, 10), mat(ax, 3.1, nz + 1.6, 0, 0, PI / 2), '#8C3F38'); en(cil(.22, .22, 8, 8), mat(ax, 2.2, nz + 2.6, 0, 0, PI / 2), '#B8ADA2'); [-1.6, .8, 3.3].forEach((x, i) => en(cil(.55, .55, 2.4, 12), mat(x, 2.2, nz + .9), ['#7E4A42', '#9A8B7E', '#70423A'][i]));
        for (let i = 0; i < 4; i++) { en(cil(.3, .3, .5, 10), mat(-3.9 + i * 2.6, 10.3 - .1, .9), '#C9C9BC'); en(new T.SphereGeometry(.4, 10, 6), mat(-3.9 + i * 2.6, 10.6, .9, 0, 0, 0, 1, .7, 1), '#B4B5A9'); }
        // luz de noche: lo de abajo de la nave queda prendido
        [[-2, 2.2], [1.4, 2.2], [4.7, 2.2]].forEach(([x, y]) => V.push([B.clone().multiply(mat(x, y, nz - 2.8)), 2.9, 2.6])); F.faros.push([1.3, 9.6, 1.2], [12.2, 7, 1]); }
      // tanque redondo color arena, frente a la nave
      pon(new T.SphereGeometry(1.75, n, 12), mat(9.3, 2.7, 3.6, 0, 0, 0, 1.25, .95, 1), '#C4A48C'); tubo(.3, .3, 3.5, 4.5, 9.3, 3.6, '#8E7A6C', 8); [-1.2, 1.2].forEach(x => caj(.25, 2.4, .25, 9.3 + x, 1.2, 4.6, '#6A4A40'));

      // chimenea corta: crema, con juntas y dos franjas blancas arriba
      { const x = 5.7, z = -12, r = y => mez(1.08, .97, y / 17); for (let i = 0; i < 10; i++) tubo(r(i * 1.5 + 1.5), r(i * 1.5), i * 1.5, i * 1.5 + 1.5, x, z, i % 2 ? '#CDCBBB' : '#C5C3B4'); tubo(r(17) + .04, r(15) + .04, 15, 17, x, z, '#EDECE4'); [14.95, 15.95].forEach(y => tubo(1.06, 1.06, y, y + .16, x, z, '#8B887E')); for (let i = 4; i < 15; i++) tubo(r(i) + .012, r(i) + .012, i, i + .05, x, z, '#A3A193'); tubo(.8, .8, 16.98, 17.03, x, z, '#2D2A28'); }

      // chimenea alta: blanca, con la espiral en la mitad de arriba, su plataforma y las juntas de abajo
      { const x = 15.95, z = 2, H = 20, yp = 10.1, q = fino ? 28 : 14; tubo(1.06, 1.1, 0, yp, x, z, '#DEE5EA', q); tubo(1.15, 1.17, yp, H, x, z, '#EDEDE8', q); for (let i = 1; i < 10; i++) tubo(1.115, 1.115, i * 1.04, i * 1.04 + .05, x, z, '#8D979D', q); [[yp, .05], [14.6, .03], [18.9, .03]].forEach(([y, a]) => tubo(1.19 + a, 1.19 + a, y, y + .12, x, z, '#8F8E88', q));
        const esp1 = k => { const P = [], N = [], I = [], m = fino ? 54 : 30, r = 1.16, s = .17; for (let i = 0; i <= m; i++) { const t = i / m, a = k * PI * 2 / 3 + .5 - t * PI * 2 * 1.05, y = yp + .9 + t * (H - yp - 1.2), c = Math.cos(a), d = Math.sin(a); P.push(c * r, y - .055, d * r, c * (r + s), y - .03, d * (r + s), c * (r + s), y + .03, d * (r + s), c * r, y + .055, d * r); N.push(0, -1, 0, c, -.4, d, c, .4, d, 0, 1, 0); if (i) { const o = i * 4; for (let j = 0; j < 3; j++) I.push(o - 4 + j, o + j, o - 3 + j, o - 3 + j, o + j, o + 1 + j, o - 4 + j, o - 3 + j, o + j, o - 3 + j, o + 1 + j, o + j); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); return g; }; [0, 1, 2].forEach(k => pon(esp1(k), mat(x, 0, z), '#4B4744'));
        for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + .2; caj(.34, .5, .1, x + Math.cos(a) * 1.15, H - .55, z + Math.sin(a) * 1.15, '#37322F', PI / 2 - a); } tubo(1.2, 1.2, H - .14, H, x, z, '#C9C8C0', q); tubo(.95, .95, H - .02, H + .03, x, z, '#2A2725', q);
        pon(new T.CylinderGeometry(1.85, 1.85, .12, q), mat(x, yp, z), '#9A9A94'); for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; caj(.05, .95, .05, x + Math.cos(a) * 1.8, yp + .5, z + Math.sin(a) * 1.8, '#A9AAA4'); } [.55, .98].forEach(h => pon(new T.TorusGeometry(1.8, .035, 4, q), mat(x, yp + h, z, PI / 2), '#A9AAA4')); caj(.34, 9.6, .08, x - .3, 5.2, z + 1.12, '#AEB4B6'); for (let i = 0; i < 16; i++) caj(.34, .05, .14, x - .3, .9 + i * .58, z + 1.16, '#6E7476');
        pon(perfil([[-1.9, 0], [1.9, 0], [1.9, 3.3], [-1.9, 3.3]], 4.2), mat(x - .9, 0, z), '#E8ECEF', 1); { const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(4.1, 0); s.lineTo(1.9, 2.6); s.lineTo(0, 3.3); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: 3.6, bevelEnabled: false }); g.translate(0, 0, -1.8); pon(g, mat(x + 1, 0, z), '#F1F3F4', 1); } caj(3.3, 2.4, 3, x - 4.2, 1.2, z - 2, '#EDEFF1', 0, 0, 1); }
      // tanque de agua en su torre, a la derecha
      { const x = 20.3, z = -12; tubo(1.1, 1.1, 7.6, 9.3, x, z, '#DADAD4', 14); tubo(.1, 1.1, 9.3, 9.8, x, z, '#C4C4BE', 14); [-.8, .8].forEach(a => [-.8, .8].forEach(b => caj(.14, 7.6, .14, x + a, 3.8, z + b, '#8D8F8C'))); [2.4, 5].forEach(y => caj(1.8, .1, .1, x, y, z + .8, '#8D8F8C')); }

      // techos de la izquierda: el café con su frente oscuro y el anaranjado; la banda inclinada, el montón claro y los postes
      { const casa = (x, z, ry, w, l, h, t, mu, te, fr) => { const B = mat(x, 0, z, 0, ry, 0), en = (g, m, c, q) => pon(g, B.clone().multiply(m), c, q); en(perfil([[-w / 2, 0], [w / 2, 0], [w / 2, h], [0, t], [-w / 2, h]], l), mat(), mu, 1); en(perfil([[-w / 2 + .1, 0], [w / 2 - .1, 0], [w / 2 - .1, h - .1], [0, t - .15], [-w / 2 + .1, h - .1]], .1), mat(-l / 2 - .04, 0, 0), fr); const a = Math.atan2(t - h, w / 2), q = Math.hypot(t - h, w / 2) + .7; [1, -1].forEach(s => en(new T.BoxGeometry(l + 1.1, .16, q), mat(0, (t + h) / 2 + .02, s * w / 4 * 1.07, s * a), te, 1)); };
        casa(-24.6, 2, .62, 7.4, 11.5, 2.6, 5.4, '#4F4642', '#8C6B60', '#262120'); casa(-21.9, -8, .62, 6.6, 9.5, 5.2, 6.9, '#AAA9A1', '#DDB07C', '#3A322F'); caj(7, .9, .9, -31, 2.9, 3, '#C79B72', -.5, .5); pon(new T.ConeGeometry(2.6, 3.2, n), mat(-26.5, 1.6, 7), '#E9E6DC'); [[-35.5, 5.6], [-34, 6.4], [-32.6, 5.2], [-36.8, 4.8]].forEach(([x, h], i) => { caj(.14, h, .14, x, h / 2, -3 - i, '#B9BDBB'); caj(1.3, .12, .12, x, h - .6, -3 - i, '#A5AAA8'); }); caj(4.6, 2.2, 2.4, -36.5, 1.5, 4, '#9E3A34'); caj(1.9, 1.9, 2.2, -39.5, 1.4, 4, '#B8423A'); F.faros.push([-27.6, 5, 5]); }

      F.humos = [[-9, 11.8, ZF + .8, .62], [15.95, 20.1, ZF + 2, .9]]; F.altas = [[15.95, 20.5, ZF + 2], [5.7, 17.4, ZF - 12]];
      mete(M.juntar(L), mObra, 0, PISO, ZF, 4); mete(M.juntar(F.anten), mObra, 0, 0, 0, 5); delete F.anten;
      const vm = F.vent = new T.MeshBasicMaterial({ color: '#1F1917' }); mete(M.juntar(V.map(v => ({ g: new T.PlaneGeometry(v[1], v[2]), m: v[0] }))), vm, 0, PISO, ZF, 4); F.faros = F.faros.map(([x, y, z]) => [x, y, ZF + z]); }

    /* ---------- árboles: dibujos con su orilla recortada (0 amarillento, 1 verde, 2 mata amarillenta, 3 mata oscura, 4 delgado, 5 frondoso, 6 mata verde, 7 zacatón) ---------- */
    { const P = [], U = [], C = [], I = [], pon = (x, z, an, k, t = 1, al = 1) => { const o = P.length / 3, f = R() < .5, c = k % 4 * .25, r = k < 4 ? .5 : 0, e = .004, h = an * al, v = (.9 + R() * .2) * t; [[-1, 0], [1, 0], [1, 1], [-1, 1]].forEach(([a, b]) => { P.push(x + a * an / 2, PISO + b * h - .15, z); U.push(c + (((a > 0) !== f) ? .25 - e : e), r + (b ? .5 - e : e)); C.push(v * (.97 + R() * .06), v, v * (.94 + R() * .06)); }); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
      // frente a la fábrica, como en la foto: matas amarillentas junto a la torre, oscuras a media nave y los árboles grandes a la derecha
      [[-18.6, 9, 2], [-15.2, 8, 6], [-11.4, 7.5, 2], [-8.2, 7, 6], [-4.6, 6.5, 3], [-1.2, 7, 7], [3.2, 7.5, 3], [7.2, 7, 6], [11.2, 7.5, 3], [13.9, 5, 7], [18.9, 8.5, 3], [22, 9, 6]].forEach(([x, a, k], i) => pon(x, -89.5 - R() * 3, a, k, [1, .92, .9, .88, .8, .8, .82, .86, .8, .8, .85, .9][i]));
      [[26, 13.5, 0], [33, 15, 5], [40, 14.5, 0], [47, 13, 1], [55, 14, 5], [63, 12, 1], [72, 14, 0], [81, 13, 5], [-30, 8, 6], [-35, 9, 3], [-42, 12, 5], [-49, 10.5, 1], [-56, 12.5, 0], [-64, 11, 5], [-73, 12, 1], [-82, 13, 5]].forEach(([x, a, k]) => pon(x, -91 - R() * 5, a, k, .96));
      // detrás del ingenio, tapando el pie del cerro
      for (let i = 0; i < (baja ? 26 : 40); i++) { const k = [5, 1, 4, 6, 5, 3, 1][i % 7]; pon((i / 39 - .5) * 190 + R() * 4, -106 - R() * 5, [0, 9.5, 0, 9, 9, 10.5, 9][k] || 9, k, .58 + R() * .12, 1); }
      mete(geo(P, U, I, C), new T.ShaderMaterial({ side: T.DoubleSide, alphaToCoverage: !baja, uniforms: { t: { value: tArbol }, reloj: M.reloj, ...lz }, vertexShader: 'attribute vec3 tono; uniform float reloj; varying vec2 u; varying vec3 k; varying float pr; void main(){ u = uv; k = tono; vec4 p = vec4(position, 1.); p.x += sin(reloj * .9 + position.x * .5) * .0035 * (position.y + 1.) * (position.y + 1.); vec4 m = modelViewMatrix * p; pr = -m.z; gl_Position = projectionMatrix * m; }', extensions: { derivatives: true },
        fragmentShader: 'precision highp float; uniform sampler2D t; uniform vec3 sol, cie, nc; varying vec2 u; varying vec3 k; varying float pr; void main(){ vec4 a = texture2D(t, u); float s = clamp((a.a - .42) / max(fwidth(a.a), .0001) + .5, 0., 1.); if (s < .25) discard; vec3 b = pow(a.rgb, vec3(2.2)) * k; vec3 c = b * (cie * 1.05 + sol * .86); c = mix(c, nc, .03 + .5 * smoothstep(140., 420., pr)); gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), s); }' }), 0, 0, 0, 3).frustumCulled = false; }

    /* ---------- cañaverales ---------- */
    // luz en la hoja: le da el sol de frente o la atraviesa (se ve más amarilla), brillo ceroso y el nervio claro
    const mHoja = (lu, o = {}) => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { reloj: M.reloj, viento: { value: o.viento || 0 }, ...lu }, vertexShader: 'attribute vec3 tono; attribute float tine; uniform float reloj, viento; varying vec3 k, n, w, u; void main(){ vec4 p = vec4(position, 1.); float f = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .4, a = max(0., position.y); p.x += sin(reloj * 1.7 + f + position.y * .6) * viento * a * a; p.z += cos(reloj * 1.3 + f * 1.3) * viento * .6 * a * a; p = instanceMatrix * p; n = mat3(instanceMatrix) * normal; k = tono * mix(vec3(1.), instanceColor, tine); u = vec3(uv, tine); w = (modelMatrix * p).xyz; gl_Position = projectionMatrix * modelViewMatrix * p; }',
      fragmentShader: `precision highp float; uniform vec3 sol, cie, dir, nc; varying vec3 k, n, w, u; void main(){ vec3 N = normalize(n); if (!gl_FrontFacing) N = -N; vec3 v = normalize(cameraPosition - w); float s = dot(N, dir), q = u.z * smoothstep(.17, .07, abs(u.x)), e = pow(max(dot(N, normalize(dir + v)), 0.), 22.) * u.z;
        vec3 b = k * (1. + .30 * q); vec3 c = b * (cie * (.72 + .28 * N.y) + sol * max(s, 0.) * .92) + b * vec3(1.25, 1.12, .45) * sol * max(-s, 0.) * .62 * u.z + (sol * .8 + cie * .35) * e * .10 * min(1., k.g * 6.); ${o.sin ? '' : 'c = mix(c, nc, .5 * smoothstep(90., 480., distance(cameraPosition, w)));'} ${SAL}}` });
    const campos = [], siembra = (geom, m, L, orden) => { const K = M.copias(geom, m, L.length); K.malla.renderOrder = orden; G.add(K.malla); campos.push({ K, L }); };
    const tinte = (x, z) => { const q = nubla(x * .06 + 9, z * .07 + 2, 2), c = new T.Color(1, 1, 1), p = z < -64 ? 2 : z < -38 ? 1 : 0, s = x > 24 ? 1 : x < -24 ? 2 : 0; c.setRGB(...[[1, 1, 1], [1.2, 1.06, .78], [.86, .94, .9]][(p + s) % 3]); return c.multiplyScalar(.82 + q * .34 + (R() - .5) * .1); };
    const fila = (z0, z1, dz, dx, qx, qz, filtro) => { const L = []; for (let z = z0, f = 0; z >= z1; z -= dz, f++) for (let x = (f % 2) * dx / 2; x < 46; x += dx) for (const s of x ? [1, -1] : [1]) { const X = s * x + (R() - .5) * qx, Z = z + (R() - .5) * qz; if (filtro && !filtro(X, Z)) continue; L.push([X, Z, mat(X, PISO, Z, (R() - .5) * .14, R() * 6.3, (R() - .5) * .14, .92 + R() * .34), tinte(X, Z)]); } return L; };
    { // de cerca: matas de verdad, solo a los lados (detrás de los bloques van en tira)
      const m = mHoja(lz, { viento: .012 }), cer = fila(-9.9, baja ? -12 : fino ? -18.7 : -15.3, 1.75, baja ? 2.1 : fino ? 1.5 : 1.8, .7, .9, X => Math.abs(X) > 5.4), ge = [mata(baja ? 1 : 0, 3), mata(baja ? 1 : 0, 14)]; ge.forEach((g, k) => siembra(g, m, cer.filter((_, i) => i % 2 === k), 1));
      siembra(pasto(4), mHoja(lz, { viento: .03 }), fila(-7.7, -9.1, baja ? .7 : .55, baja ? 1.2 : fino ? .6 : .85, .4, .4), 1);
      // tira de caña: 24 unidades de surco dibujadas una sola vez con la tarjeta gráfica; se repite sin costura en todos los surcos de atrás
      const ren = J.ren, an = fino ? 2048 : 1024, rt = new T.WebGLRenderTarget(an, an / 4, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, wrapS: T.RepeatWrapping, stencilBuffer: false }); rt.texture.encoding = T.sRGBEncoding; rt.texture.anisotropy = fino ? 4 : 1;
      M.cocer(ren, () => { const es = new T.Scene(), ca = new T.OrthographicCamera(0, 24, 6, 0, -20, 20), q = M.azar(33), lu = { sol: { value: new T.Vector3(.95, .95, .95) }, cie: { value: new T.Vector3(.5, .5, .5) }, dir: { value: new T.Vector3(-.42, .62, .66).normalize() }, nc: { value: new T.Color(0, 0, 0) } }, mt = mHoja(lu, { sin: 1 }), fo = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, blending: T.NoBlending, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(.17, .25, .08, 0.); }' })); fo.frustumCulled = false; fo.renderOrder = -1; es.add(fo);
        const gs = [3, 14, 27].map(s => mata(0, s)), ks = gs.map(g => { const K = M.copias(g, mt, 110); K.empieza(); es.add(K.malla); return K; }), c = new T.Color(); for (let f = 0; f < 3; f++) for (let i = 0; i < 20; i++) { const x = (i + .5 * f + q() * .5) * 1.2, e = .84 + q() * .2, ma = [0, (q() - .5) * .16, q() * 6.3, (q() - .5) * .16], v = [.62, .8, 1][f] * (.88 + q() * .24); c.setRGB(v * (.95 + q() * .14), v, v * .95); [0, -24, 24].forEach(o => { if (x + o > -5 && x + o < 29) ks[(i + f) % 3].pon(mat(x + o, 0, (f - 1) * 1.6, ma[1], ma[2], ma[3], e), c); }); } ks.forEach(K => K.fin());
        const a = ren.getRenderTarget(), cc = ren.getClearColor(new T.Color()), ac = ren.getClearAlpha(); ren.setRenderTarget(rt); ren.setClearColor('#000000', 0); ren.clear(); ren.render(es, ca); ren.setRenderTarget(a); ren.setClearColor(cc, ac); gs.forEach(g => g.dispose()); mt.dispose(); });
      const P = [], U = [], C = [], I = [], surco = (z, x0, x1, al, paso) => { const o = P.length / 3, n = Math.round((x1 - x0) / paso), d = R() * 24, s = R() < .5 ? 1 : -1, e = 24 * al / 6; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, v = al * (.92 + .2 * nubla(x * .22 + z, z * .7, 2)), c = tinte(x, z); [0, 1].forEach(b => { P.push(x, PISO + b * v, z); U.push(s * (x + d) / e / 1.0, b); C.push(c.r, c.g, c.b); }); if (i) { const k = o + i * 2; I.push(k - 2, k, k - 1, k - 1, k, k + 1); } } };
      for (let z = -9.9; z >= -23; z -= baja ? 2.9 : fino ? 1.75 : 2.3) surco(z, -5.6, 5.6, 5.9, 2.8); for (let z = baja ? -13.6 : fino ? -20 : -16.9; z >= -30; z -= baja ? 2.7 : fino ? 1.9 : 2.2) { surco(z, -46, -5.2, 5.9, 3.4); surco(z, 5.2, 46, 5.9, 3.4); if (z < -23) surco(z, -5.3, 5.3, 5.9, 2.7); } for (let z = -41; z >= -62; z -= baja ? 3.4 : fino ? 2.1 : 2.6) surco(z, -52, 52, 4.3, 4); for (let z = -66; z >= -86.5; z -= baja ? 3.4 : fino ? 1.9 : 2.5) surco(z, -64, 64, 2.8, 4);
      mete(geo(P, U, I, C), new T.ShaderMaterial({ side: T.DoubleSide, alphaToCoverage: !baja, extensions: { derivatives: true }, uniforms: { t: { value: rt.texture }, reloj: M.reloj, ...lz }, vertexShader: 'attribute vec3 tono; varying vec2 u; varying vec3 k, w; varying float pr; void main(){ u = uv; k = tono; w = position; vec4 m = modelViewMatrix * vec4(position, 1.); pr = -m.z; gl_Position = projectionMatrix * m; }',
        fragmentShader: 'precision highp float; uniform sampler2D t; uniform float reloj; uniform vec3 sol, cie, nc; varying vec2 u; varying vec3 k, w; varying float pr; void main(){ vec2 q = u; q.x += sin(reloj * 1.5 + w.x * .5 + w.z * .4) * .0032 * u.y * u.y; vec4 a = texture2D(t, q); float s = clamp((a.a - .4) / max(fwidth(a.a), .0001) + .5, 0., 1.); if (s < .25) discard; vec3 c = pow(a.rgb, vec3(2.2)) * k * (cie + sol) * .69; c = mix(c, nc, .02 + .55 * smoothstep(100., 460., pr)); gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), s); }' }), 0, 0, 0, 2).frustumCulled = false; }

    /* camión cañero: pasa por detrás de los primeros surcos y solo se asoma la carga (no se ve ningún camino) */
    { const ru = cil(.95, .95, .6, 16), tr = M.juntar([{ g: cajaR(3.4, 3, 2.6, .35), m: mat(6.4, 2.6, 0), c: '#B8322B' }, { g: cajaR(1.3, 1.1, 2.3, .15), m: mat(7.5, 3.2, 0), c: '#51636E' }, { g: cajaR(1.5, 1.5, 2.5, .25), m: mat(8.6, 1.9, 0), c: '#B8322B' }, { g: cajaR(11, .5, 2.4, .1), m: mat(0, 1.5, 0), c: '#39424F' }, ...[-4.6, -2.3, 0, 2.3, 4.6].map(x => ({ g: cajaR(.22, 4, 2.7, .06), m: mat(x, 3.6, 0), c: '#C98F2E' })), ...Array.from({ length: fino ? 60 : 34 }, (_, i) => ({ g: new T.CylinderGeometry(...(fino ? [.13, .13] : [.23, .23]), 9.8 + R() * 1.3, 5), m: mat((R() - .5) * .9, 2.1 + Math.floor(i / (fino ? 7 : 4)) * (fino ? .42 : .44) + R() * .12, fino ? (i % 7 - 3) * .36 : (i % 4 - 1.5) * .62, 0, 0, PI / 2 + (R() - .5) * .07), c: ['#8E9A46', '#A58B4B', '#76803A', '#B49C5E', '#6F4F3A'][i % 5] })), ...[-4.2, -2.4, 3.9, 7.6].flatMap(x => [1.2, -1.2].map(z => ({ g: ru, m: mat(x, .95, z, PI / 2), c: '#23272E' })))]);
      const ca = mete(tr, new T.ShaderMaterial({ extensions: mObra.extensions, uniforms: lz, vertexShader: mObra.vertexShader.replace('w = a.xyz', 'w = position * 1.6'), fragmentShader: mObra.fragmentShader }), 0, PISO, -36); ca.scale.setScalar(1.3); F.anim.push(t => { const q = (t * 3.2 + 44) % 150 - 75; ca.position.x = q; ca.position.y = PISO + Math.abs(Math.sin(t * 9)) * .06; ca.visible = Math.abs(q) < 74; }); }

    /* patio: tarimas con costales de azúcar y un montacargas */
    { const sc = (() => { const g = new T.SphereGeometry(1, fino ? 16 : 10, fino ? 10 : 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * Math.pow(Math.abs(v), .5); p.setXYZ(i, f(p.getX(i)) * .92, f(p.getY(i)) * .32, f(p.getZ(i)) * .56); } g.computeVertexNormals(); return g; })(), L = [];
      const tarima = (x, z, n, gi = 0) => { const b = mat(x, 0, z, 0, gi, 0), pon = (g, m, c) => L.push({ g, m: b.clone().multiply(m), c }); [-1.2, 0, 1.2].forEach(q => pon(cajaR(.3, .3, 2.5, .04), mat(q, .15, 0), '#8A5C34')); for (let i = 0; i < 5; i++) pon(cajaR(2.9, .14, .42, .04), mat(0, .36, (i - 2) * .52), '#C59A66'); for (let i = 0; i < n; i++) { const f = Math.floor(i / 4), k = i % 4; pon(sc, mat((k % 2 ? .72 : -.72) + (R() - .5) * .08, .76 + f * .58, k < 2 ? .6 : -.6, 0, (f % 2 ? .08 : -.08), 0, .78, 1, .98), i % 3 ? '#F4F1E8' : '#E9E3D3'); pon(cajaR(1.1, .16, 1.14, .05), mat((k % 2 ? .72 : -.72), .76 + f * .58, k < 2 ? .6 : -.6), '#2F74C0'); } };
      tarima(-9.3, -4.6, 16, .1); tarima(9.5, -4.9, 12, -.14); tarima(12.9, -3.2, 20, .05); tarima(-16.2, -5, 20, -.1); tarima(17, -5.3, 8, .2);
      const mx = -12.9, mz = -1.9, k = (w, h, d, r, x, y, z, c) => L.push({ g: cajaR(w, h, d, r), m: mat(mx + x, y, mz + z, 0, 0, 0), c }); k(2.6, 1.1, 1.7, .25, 0, 1.15, 0, '#E07A1C'); k(1, 1.5, 1.6, .3, -1, 1.5, 0, '#E07A1C'); k(.9, .2, 1.2, .08, .1, 1.85, 0, '#23272E'); k(.2, .9, 1.2, .08, -.4, 2.3, 0, '#23272E'); k(2, .14, 1.6, .05, -.1, 3.9, 0, '#23272E'); [[.8, .7], [.8, -.7], [-1, .7], [-1, -.7]].forEach(([x, z]) => k(.12, 2.2, .12, .03, x, 2.8, z, '#23272E')); [.5, -.5].forEach(z => { k(.18, 3.6, .18, .04, 1.5, 2, z, '#3A4556'); k(1.5, .1, .24, .03, 2.3, .55, z, '#3A4556'); }); [[1, .8], [1, -.8], [-.9, .8], [-.9, -.8]].forEach(([x, z]) => L.push({ g: cil(.5, .5, .4, 16), m: mat(mx + x, .5, mz + z, PI / 2), c: '#1B2028' }, { g: cil(.22, .22, .44, 10), m: mat(mx + x, .5, mz + z, PI / 2), c: '#D9B75A' }));
      mete(M.juntar(L), S({ brillo: .18, orilla: .28, hondo: .5, luz: 1.08 }), 0, PISO, 0); }

    /* solo se dibujan las matas que caben en la pantalla; el cielo empieza donde la cámara ve el horizonte */
    F.medir = (J, D) => { const tg = Math.tan(13 * PI / 180) * J.w / J.h * 1.02, cx = Math.abs(J.ofx || 0) / J.h * 2 * Math.tan(13 * PI / 180); campos.forEach(({ K, L }) => { K.empieza(); L.forEach(([x, z, m, c]) => { if (Math.abs(x) < (tg + cx) * (D - z) + 3.6) K.pon(m, c); }); K.fin(); }); u.hor.value = M.clamp(1 - (J.px(0, J.cam.position.y - 13, -232)[1]) / J.h, .2, .86); F.cielo.material.uniforms.asp.value = J.w / J.h; };

    /* ---------- la hora, el humo y las luces de noche ---------- */
    F.humo = M.luces(fino ? 150 : 64, { tapar: true, orden: 0 }); G.add(F.humo.malla); let sig = 0;
    const COL = ['a', 'm', 'h', 'nl', 'ns'], VEC = ['s', 'c', 'd'], NUM = ['sx', 'sy', 'no', 'nu'], de = {}, hacia = {}, llena = (o, h) => { COL.forEach(k => { o[k] = c3(h[k]); }); VEC.forEach(k => { o[k] = v3(h[k]); }); NUM.forEach(k => { o[k] = h[k]; }); o.l = M.lin(h.l); o.n = M.lin(h.n); o.top = new T.Color(h.a); }; llena(de, h0); llena(hacia, h0);
    F.pon = k => { [['ca', 'a'], ['cm', 'm'], ['ch', 'h'], ['nl', 'nl'], ['ns', 'ns']].forEach(([x, y]) => u[x].value.copy(de[y]).lerp(hacia[y], k)); u.no.value = mez(de.no, hacia.no, k); u.nu.value = mez(de.nu, hacia.nu, k); u.sol.value.set(mez(de.sx, hacia.sx, k), mez(de.sy, hacia.sy, k)); lz.sol.value.copy(de.s).lerp(hacia.s, k); lz.cie.value.copy(de.c).lerp(hacia.c, k); lz.dir.value.copy(de.d).lerp(hacia.d, k).normalize(); lz.nc.value.copy(de.n).lerp(hacia.n, k); M.ambiente.value.copy(de.l).lerp(hacia.l, k); mats.forEach(m => m.uniforms.nieblaCol.value.copy(lz.nc.value));
      F.vent.color.set('#1F1917').lerp(new T.Color('#E8A04C'), Math.min(1, u.no.value * 1.5)); J.franja = '#' + de.top.clone().lerp(hacia.top, k).getHexString(); J.raiz.style.setProperty('--fr', J.franja); J.tinte(); };
    F.hora = (h, ya) => { Object.assign(de, { a: u.ca.value.clone(), m: u.cm.value.clone(), h: u.ch.value.clone(), nl: u.nl.value.clone(), ns: u.ns.value.clone(), nu: u.nu.value, s: lz.sol.value.clone(), c: lz.cie.value.clone(), d: lz.dir.value.clone(), l: M.ambiente.value.clone(), n: lz.nc.value.clone(), sx: u.sol.value.x, sy: u.sol.value.y, no: u.no.value, top: new T.Color(J.franja) }); llena(hacia, h); if (ya) { Object.assign(de, hacia); F.pon(1); } else J.anima(2600, p => F.pon(M.suave(p))); };
    // el humo sale derecho y el viento lo va acostando (e = los segundos que lleva en el aire; al abrir el juego ya hay una columna completa)
    const echa = e => { const no = u.no.value, c = '#' + new T.Color(u.nl.value.x, u.nl.value.y, u.nl.value.z).lerp(new T.Color('#D8D6D2'), .45 - no * .4).multiplyScalar(1 - no * .25).getHexString(); F.humos.forEach(([x, y, z, k]) => { const vx = .12 + Math.random() * .62, vy = 2.5 + Math.random() * .8; F.humo.nueva({ x: x + (Math.random() - .5) * .5 + vx * e, y: PISO + y + vy * e - .08 * e * e, z, vx, vy: vy - .16 * e, g: .16, k: TP.humo, s: 1.9 * k, s1: 8 * k, r: Math.random() * 6, vr: (Math.random() - .5) * .5, vida: 7.5, c, a: .42, ad: 0, sube: .07, espera: -e }); }); };
    for (let e = 7.2; e > .05; e -= fino ? .13 : .34) echa(e);
    F.paso = (dt, t) => {
      F.anim.forEach(f => f(t)); F.humo.empieza();
      if (t > sig) { sig = t + (fino ? .13 : .34); echa(0); }
      const no = u.no.value; if (no > .2) { const p = .5 + .5 * Math.sin(t * 2.4); F.altas.forEach(([x, y, z], i) => F.humo.una(x, PISO + y, z + 1.6, 3, TP.luz, '#FF3B2E', no * (i ? 1 - p : p))); F.antenas.forEach(([x, y, z], i) => F.humo.una(x, y, z, 3, TP.luz, '#FF3B2E', no * (.35 + .65 * (.5 + .5 * Math.sin(t * 2.4 + i * 2))))); F.faros.forEach(([x, y, z]) => F.humo.una(x, PISO + y, z, 2.6, TP.luz, '#FFC877', no * .62)); }
      F.humo.paso(dt);
    };
    return F;
  };
})();

/* Estiba 3D · el patio del ingenio: una grúa baja los bloques y tú los acomodas. Las reglas, la velocidad y los puntos siguen en ui.js */
(() => {
  'use strict';
  const T = window.THREE, M = window.S80M3, E = M.el, mat = M.mat, clamp = M.clamp, mez = M.mez, PI = Math.PI, TP = M.TIPO;
  M.juegos = M.juegos || {};
  const VIVO = { '#0068B8': '#0A6BE6', '#F2C200': '#FFC400', '#E53935': '#F01E2C', '#2E9E4B': '#12A838', '#F57C00': '#FF7400', '#3B9BEA': '#2BB3FF', '#8D5A2B': '#A9602A' };   // los colores del escudo, más vivos para el esmalte
  const COLS = Object.values(VIVO), vivo = c => VIVO[c] || c, PISO = -1;
  const SVG = { izq: '<path d="M15 5l-7 7 7 7"/>', der: '<path d="M9 5l7 7-7 7"/>', abajo: '<path d="M5 9l7 7 7-7"/>', caer: '<path d="M6 4l6 6 6-6M6 10l6 6 6-6M5 20.500h14"/>', girar: '<path d="M20 12a8 8 0 1 1-2.300-5.700"/><path d="M20 3.500V9h-5.500"/>', atras: '<path d="M15 5l-7 7 7 7"/>', pausa: '<path d="M8.500 5.500v13M15.500 5.500v13" stroke-width="4"/>' };
  const svg = (k, z = 26) => `<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[k]}</svg>`;

  const hora = niv => Pa.horas[(niv - 1) % Pa.horas.length]; let Pa = null;   // el paisaje está en estiba-fondo.js

  /* ---------- la torre: columnas, riel, tarima y fondo de cristal ---------- */
  function torre(C, Fi, fino) {
    const g = new T.Group(), S = o => M.dulce({ tonos: true, ...o }), b = (w, h, d, r, x, y, z, c, rz = 0) => ({ g: M.caja(w, h, d, r, 1), m: mat(x, y, z, 0, 0, rz), c }), az = '#1C63C0', am = '#FFBE1A', ne = '#1B2130', L = [], h = C / 2;
    // fondo de cristal oscuro con cuadrícula
    const fo = new T.Mesh(new T.PlaneGeometry(C, Fi), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { al: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv * vec2(' + C + '., ' + Fi + '.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'precision highp float; varying vec2 u; uniform float al; void main(){ vec2 f = abs(fract(u) - .5); float l = smoothstep(.455, .5, max(f.x, f.y)); float d = step(.5, fract((floor(u.x) + floor(u.y)) * .5)); vec3 k = mix(vec3(.035, .065, .15), vec3(.05, .09, .2), d); k = mix(k, vec3(.25, .42, .74), l * .42); k += vec3(.5, .03, .03) * al * smoothstep(9., 20., u.y); float v = mix(.80, .30, smoothstep(3., 13., u.y)) * (1. - smoothstep(16., 20., u.y) * (1. - .6 * al)); gl_FragColor = vec4(k, max(v, l * .09)); }' })); fo.position.set(0, Fi / 2, -.56); fo.renderOrder = 1; g.add(fo);
    [-1, 1].forEach(s => { const x = s * (h + .36); L.push(b(.3, Fi + 1.5, 1.3, .06, x, Fi / 2 + .25, 0, az), b(.62, Fi + 1.5, .2, .05, x, Fi / 2 + .25, .6, '#2A7BE0'), b(.62, Fi + 1.5, .2, .05, x, Fi / 2 + .25, -.6, '#174F9C')); for (let i = 0; i < 10; i++) L.push({ g: new T.SphereGeometry(.07, 8, 5), m: mat(x - .17, i * 2.2 + .6, .71, 0, 0, 0, 1, 1, .6), c: '#BFD9FF' }, { g: new T.SphereGeometry(.07, 8, 5), m: mat(x + .17, i * 2.2 + .6, .71, 0, 0, 0, 1, 1, .6), c: '#BFD9FF' }); for (let i = 0; i < 4; i++) L.push(b(.64, .34, .24, .04, x, .2 + i * .36, .6, i % 2 ? ne : am)); });
    // tarima y base
    L.push(b(C + 1.9, .5, 2.6, .1, 0, -.74, 0, '#8C93A0')); for (let i = 0; i < 8; i++) L.push(b((C + 1.2) / 8 - .08, .18, 1.9, .05, -(C + 1.2) / 2 + (C + 1.2) / 8 * (i + .5), -.12, 0, i % 2 ? '#C98B48' : '#DDA45E')); [-h - .1, -h / 3, h / 3, h + .1].forEach(x => L.push(b(.5, .3, 1.9, .05, x, -.35, 0, '#9C6430')));
    // riel de arriba
    L.push(b(C + 2.3, .34, .5, .06, 0, Fi + 1.1, .25, am), b(C + 2.3, .16, .9, .04, 0, Fi + 1.32, .25, '#FFD45A'), b(C + 2.3, .16, 1.02, .04, 0, Fi + .9, .25, '#E89A00')); [-1, 1].forEach(s => L.push(b(.5, .7, .7, .08, s * (h + 1), Fi + 1.1, .25, ne)));
    g.add(new T.Mesh(M.juntar(L), S({ brillo: .55, orilla: .45, hondo: .6 }))); g.fondo = fo; return g;
  }

  M.juegos.estiba = async (api, { salir, sencilla, perdido, carga }) => {
    const { C, F: Fi, P } = api, fila = y => Fi - .5 - y, col = x => x - C / 2 + .5; let To, vent = null, D = 60, listo = false, sac = 0, sacT = 0, golpeY = 0, pxu = 30, cx0 = 0, cy0 = 0, peligro = 0;
    const J = M.abrir({ clase: 'j3-es', franja: '#2487E6', fov: 26, lejos: 1000, medir, paso, perdido, alVer: v => { if (!v && listo) api.pausa(true); } }); const { hud, cv, raiz } = J; J.ren.setClearColor('#9C968D');
    const quedo = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, fino = J.cal !== 'baja'; await carga(.5);
    Pa = M.campo(J); J.escena.add(Pa.grupo); await carga(.6); await Pa.lista; await carga(.7); To = torre(C, Fi, fino); J.escena.add(To);

    /* bloques: cubo de esmalte con su marco hundido al frente y arriba */
    const cubo = (() => { const s = fino ? 2 : 1, L = [{ g: M.caja(.965, .965, .965, .11, s), c: '#FFFFFF', t: 1 }]; const an = (() => { const q = new T.Shape(), e = .3, r = .1, f = (o, e, r) => { o.moveTo(-e + r, -e); o.lineTo(e - r, -e); o.absarc(e - r, -e + r, r, -PI / 2, 0); o.lineTo(e, e - r); o.absarc(e - r, e - r, r, 0, PI / 2); o.lineTo(-e + r, e); o.absarc(-e + r, e - r, r, PI / 2, PI); o.lineTo(-e, -e + r); o.absarc(-e + r, -e + r, r, PI, PI * 1.5); }; f(q, e, r); const h = new T.Path(); f(h, .2, .05); q.holes.push(h); const g = new T.ExtrudeGeometry(q, { depth: .012, bevelEnabled: true, bevelSize: .022, bevelThickness: .022, bevelSegments: 1, curveSegments: fino ? 3 : 1 }); return g; })();
      L.push({ g: an, m: mat(0, 0, .478), c: '#F2F6FF', t: 1 }); return M.juntar(L); })();
    const anillo = (() => { const q = new T.Shape(); q.moveTo(-.46, -.46); q.lineTo(.46, -.46); q.lineTo(.46, .46); q.lineTo(-.46, .46); q.closePath(); const h = new T.Path(); h.moveTo(-.39, -.39); h.lineTo(-.39, .39); h.lineTo(.39, .39); h.lineTo(.39, -.39); h.closePath(); q.holes.push(h); return new T.ShapeGeometry(q); })(), Fb = M.copias(anillo, new T.MeshBasicMaterial({ transparent: true, opacity: .85, depthWrite: false }), 8); Fb.malla.renderOrder = 6; const B = M.copias(cubo, M.dulce({ tonos: true, datos: true, brillo: .85, orilla: .55 }), C * Fi + 40), Fa = M.copias(M.caja(.95, .95, .95, .1, 1), M.dulce({ vidrio: true, opaco: .2, brillo: .25, orilla: 1.6, luz: 1.2 }), 8); Fa.malla.renderOrder = 5; const mig = M.migas(M.caja(1, 1, 1, .2, 1), M.dulce({ brillo: .9, orilla: .5 }), J.cal === 'baja' ? 120 : 420), luz = M.luces(J.cal === 'baja' ? 260 : 620, { orden: 60 }), conf = M.migas(new T.PlaneGeometry(1, .6), M.dulce({ doble: true, brillo: .5, orilla: .3, luz: 1.2 }), 160); J.escena.add(B.malla, Fa.malla, Fb.malla, mig.malla, luz.malla, conf.malla);
    const som = M.sombras(40, { color: '#02040c', a: .5, cuadro: 1 }); som.malla.renderOrder = 2; J.escena.add(som.malla);
    /* grúa */
    const carro = new T.Mesh(M.juntar([{ g: M.caja(1.7, .5, 1.1, .1, 2), c: '#F01E2C' }, { g: M.caja(.8, .4, .7, .08, 1), m: mat(0, .36, 0), c: '#FFFFFF' }, { g: new T.CylinderGeometry(.16, .16, 1.2, 12), m: mat(-.5, .3, .1, PI / 2), c: '#1B2130' }, { g: new T.CylinderGeometry(.16, .16, 1.2, 12), m: mat(.5, .3, .1, PI / 2), c: '#1B2130' }]), M.dulce({ tonos: true, brillo: .7 })), cable = new T.Mesh(new T.CylinderGeometry(.045, .045, 1, 6).translate(0, -.5, 0), M.dulce({ color: '#2B3344', estudio: 'metal' })), iman = new T.Mesh(M.juntar([{ g: new T.CylinderGeometry(.2, .2, .26, 14), m: mat(0, .3, 0), c: '#FFBE1A' }, { g: new T.CylinderGeometry(.56, .62, .2, 22), m: mat(0, .1, 0), c: '#F01E2C' }, { g: new T.CylinderGeometry(.6, .6, .07, 22), c: '#C9D2DE' }]), M.dulce({ tonos: true, brillo: .8 })), foco = new T.Mesh(new T.SphereGeometry(.2, 12, 8), M.dulce({ color: '#FF3B2E', propio: .4, brillo: .8 })); J.escena.add(carro, cable, iman, foco); foco.position.set(0, Fi + 1.72, .25);
    const vn = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ depthWrite: false, transparent: true, uniforms: { as: { value: 1.3 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'precision highp float; varying vec2 u; uniform float as; void main(){ vec2 p = (u - .5) * vec2(as, 1.), b = vec2(as, 1.) * .5 - .2; float d = length(max(abs(p) - b, 0.)) - .2; vec3 k = mix(vec3(.05, .09, .2), vec3(.17, .25, .44), u.y); k += vec3(.1, .16, .3) * (1. - smoothstep(0., .5, length(p - vec2(0., -.08)))); gl_FragColor = vec4(k, smoothstep(.0, -.02, d)); }' })); vn.renderOrder = 7; J.cam.add(vn); J.escena.add(J.cam);
    await carga(.9);

    /* ---------- marcador y botones ---------- */
    hud.innerHTML = `<div class="es-arr"><button type="button" class="j3-b" data-x="sal" aria-label="Salir de Estiba">${svg('atras', 24)}</button><div class="es-p es-niv"><small>Nivel</small><b>1</b><em></em><i><u></u></i></div><div class="es-p es-pts"><small>Puntos</small><b>0</b><em></em></div><div class="es-p es-sig"><small>Sigue</small></div><button type="button" class="j3-b" data-x="pausa" aria-label="Pausa">${svg('pausa', 24)}</button></div>
      <div class="es-ctl"><div><button type="button" data-e="izq" aria-label="Izquierda">${svg('izq', 30)}</button><button type="button" data-e="abajo" aria-label="Bajar">${svg('abajo', 30)}</button><button type="button" data-e="der" aria-label="Derecha">${svg('der', 30)}</button></div><div><button type="button" data-e="caer" class="sec" aria-label="Soltar hasta abajo">${svg('caer', 30)}</button><button type="button" data-e="girar" class="pri" aria-label="Girar">${svg('girar', 34)}</button></div></div>`;
    const q$ = s => hud.querySelector(s), nivB = q$('.es-niv b'), ptsB = q$('.es-pts b'), recB = q$('.es-pts em'), bar = q$('.es-niv u'), sigB = q$('.es-sig');

    /* ---------- sonidos y música (hechos aquí) ---------- */
    const A = M.sonido(); A.vol = .5; const PR = k => { try { return localStorage.getItem('s80_est_' + k) !== '0'; } catch (e) { return true; } }, GP = (k, v) => { try { localStorage.setItem('s80_est_' + k, v ? '1' : '0'); } catch (e) {} }; let son = PR('son'), mus = PR('mus');
    const sfx = (k, n = 0) => { if (!son || !A.act() || !A.libre(k, .03)) return; const t = A.t, { tono, soplo } = A;
      if (k === 'mueve') { tono('triangle', 420, 380, t, .05, .12); } else if (k === 'gira') { soplo(t, .09, .12, 'bandpass', 1400, 2600, 1.4, .01); tono('triangle', 560, 760, t, .07, .1); } else if (k === 'baja') tono('sine', 240, 200, t, .04, .08);
      else if (k === 'pega') { tono('sine', 130, 52, t, .16, .55, .002); soplo(t, .07, .28, 'lowpass', 1400, 300, .8, .002); tono('square', 310, 250, t, .04, .05, .002); } else if (k === 'cae') { soplo(t, .1, .2, 'bandpass', 2600, 500, 1, .004); tono('sine', 110, 38, t + .06, .3, .8, .002); soplo(t + .06, .2, .4, 'lowpass', 900, 160, .8, .002); }
      else if (k === 'linea') { const b = [523, 587, 659, 784][Math.min(3, n - 1)]; [1, 1.25, 1.5, 2].slice(0, n + 1).forEach((m, i) => { tono('triangle', b * m, b * m, t + i * .055, .38, .2); tono('sine', b * m * 2, b * m * 2, t + i * .055, .2, .07); }); soplo(t, .42, .22, 'highpass', 2600, 7000, .6, .01); tono('sine', 150, 48, t, .3, .4); }
      else if (k === 'estiba') { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => { tono('sawtooth', f, f, t + i * .07, .5, .09); tono('triangle', f, f, t + i * .07, .6, .18); }); tono('sine', 95, 30, t, .8, .8); soplo(t, .9, .4, 'lowpass', 2600, 120, .6); }
      else if (k === 'silbato') { [[466, .16], [587, .13], [698, .1]].forEach(([f, v]) => { tono('sawtooth', f * .97, f, t, 1.1, v * .5, .08); tono('sine', f, f, t, 1.1, v, .08); }); soplo(t, 1.1, .13, 'bandpass', 1800, 1700, 1.2, .08); }   // silbato del ingenio: subiste de nivel
      else if (k === 'fin') [392, 349, 311, 262, 196].forEach((f, i) => tono('triangle', f, f * .97, t + i * .17, .42, .2)); else if (k === 'gana') [523, 659, 784, 1047].forEach((f, i) => tono('triangle', f, f, t + i * .1, .5, .2)); else if (k === 'nada') tono('sine', 180, 130, t, .1, .14); };
    // música propia de dos partes: marimba, bajo, guitarra y tambor; va más rápido con el nivel
    const TEMA = M.musica(A, { ppm: 104, vol: .3, compases: [
      ['Am', 'a4 . c5 . e5 . d5 c5 d5 . a4 . g4 . a4 .'], ['F', 'f4 . a4 . c5 . d5 e5 f5 . e5 d5 c5 . d5 .'], ['C', 'g4 . c5 . e5 . g5 e5 d5 . c5 . b4 . c5 .'], ['G', 'd5 . b4 . g4 . b4 d5 e5 . d5 c5 b4 . . .'],
      ['Am', 'a4 . c5 . e5 . d5 c5 d5 . e5 . g5 . e5 .'], ['F', 'f5 . e5 . c5 . a4 c5 d5 . c5 a4 f4 . a4 .'], ['G', 'g4 . b4 . d5 . g5 f5 e5 . d5 . c5 . b4 .'], ['Am', 'a4 . . a4 c5 . b4 . a4 . . . e4 . g4 .'],
      ['F', 'f5 . . f5 e5 . c5 . a4 . c5 . e5 . c5 .'], ['G', 'g5 . . g5 f5 . d5 . b4 . d5 . f5 . d5 .'], ['Em', 'e5 . . e5 d5 . b4 . g4 . b4 . d5 . b4 .'], ['Am', 'c5 . b4 . a4 . . . e5 . d5 . c5 . b4 .'],
      ['F', 'a4 . c5 . f5 . . e5 f5 . g5 . a5 . . .'], ['G', 'g5 . d5 . b4 . . a4 b4 . c5 . d5 . . .'], ['E7', 'e5 . g#4 . b4 . d5 . e5 . d5 . b4 . g#4 .'], ['Am', 'a4 . . . e4 . a4 . . . . . . . . .']],
      toca: ({ A, g, t, d, k, n, c }) => { const m = c.me[k], H = M.hz; if (m != null) { A.tono('sine', H(m), H(m), t, .34, .34, .003, g); A.tono('sine', H(m + 24), H(m + 24), t, .06, .09, .002, g); if (n % 16 > 7) A.tono('triangle', H(m - 12), H(m - 12), t, .2, .09, .004, g); } const r = c.raiz > 6 ? c.raiz - 36 : c.raiz - 24; if ([0, 3, 6, 8, 11, 14].includes(k)) { const f = H(r + (k === 6 || k === 14 ? 7 : k === 11 ? 12 : 0)); A.tono('triangle', f, f, t, .22, .5, .005, g); A.tono('sine', f / 2, f / 2, t, .2, .22, .006, g); } if (k % 4 === 2) c.ac.forEach((s, i) => { const f = H((c.raiz + s) % 12 + (i ? 0 : 0)); A.tono('triangle', f, f, t + i * .006, .11, .09, .004, g); });
        A.soplo(t, k % 4 === 2 ? .06 : .03, k % 4 === 2 ? .1 : .05, 'highpass', 6500, 6500, .6, .002, g); if (k === 0 || k === 8 || k === 10 && n % 2) A.tono('sine', 125, 45, t, .14, .6, .002, g); if (k === 4 || k === 12) { A.soplo(t, .1, .2, 'bandpass', 1900, 1500, .9, .002, g); A.tono('triangle', 210, 150, t, .06, .16, .002, g); } } }), musica = () => TEMA.paso(mus && !!api.G && !api.G.pausa && !api.G.fin && !document.hidden, 1 + Math.min(12, (api.G ? api.G.niv : 1) - 1) * .035);

    /* ---------- cámara ---------- */
    function medir(J) { if (!To || !hud.firstChild) return; const ar = q$('.es-arr'), ct = q$('.es-ctl'), y0 = J.sat - 11, cel = o => Math.min(o.h / o.al, o.w / o.an); let o;
      // lugar libre (x, y, w, h) y cuántos bloques debe caber de alto y de ancho; «so»: lo que mide el riel arriba del tablero. Acostado el tablero llega de arriba a abajo;
      // en tableta parada también (j3-lados): los datos pasan a los lados, donde sobra lugar, y abajo solo quedan los botones
      raiz.classList.remove('j3-lados');
      if (J.ancho) { const a = J.h < 620 ? 205 : 270; o = { x: a, w: J.w - a * 2, y: y0, h: J.h - J.sab + 2 - y0, al: Fi + 2.45, an: C + 1.9, so: 1.95 }; }
      else { const y = ar.offsetTop + ar.offsetHeight - 2; o = { x: 4, w: J.w - 8, y, h: ct.offsetTop - y - 4, al: Fi + 3.1, an: C + 1.9, so: 2.1 }; raiz.classList.add('j3-lados'); const t = { x: 98, w: J.w - 196, y: y0, h: q$('[data-e=izq]').getBoundingClientRect().top - 10 - y0, al: Fi + 1.95, an: C + 1.6, so: 1.95 }; if (cel(t) > cel(o) * 1.05) o = t; else raiz.classList.remove('j3-lados'); }
      const tan = Math.tan(J.cam.fov * PI / 360); pxu = cel(o); D = J.h / (2 * tan * pxu); cx0 = o.x + o.w / 2; cy0 = o.y + (o.so + Fi / 2) * pxu + (o.h - o.al * pxu) / 2; raiz.style.setProperty('--es-lado', Math.round(Math.min(180, (J.w - (C + 1.6) * pxu) / 2 - 16)) + 'px'); J.ofx = J.w / 2 - cx0; J.ofy = J.h / 2 - cy0; raiz.style.setProperty('--es-celda', pxu + 'px'); camara(0); Pa.medir(J, D); const b = sigB.getBoundingClientRect(); const d = D * .9, k = .9 / pxu, lx = (b.left + b.width / 2 - J.w / 2 + J.ofx) * k, ly = -(b.top + b.height / 2 - J.h / 2 + J.ofy) * k; sigE = Math.min(b.width / 4.7, b.height / 3.5) * k; sigP.set(lx, ly - b.height * .1 * k, -d); vn.position.set(lx, ly, -d - 2 * sigE).multiplyScalar((d + 2 * sigE) / d); vn.position.z = -d - 2 * sigE; vn.scale.set((b.width - 3) * k * (d + 2 * sigE) / d, (b.height - 3) * k * (d + 2 * sigE) / d, 1); vn.material.uniforms.as.value = b.width / b.height; }
    const sigP = new T.Vector3(); let sigE = .6, camX = 0;
    function camara(t) { const q = quedo ? 0 : 1; const al = D * .15; J.cam.position.set(camX * .9 * q + Math.sin(t * .31) * .5 * q, Fi / 2 + al + Math.sin(t * .23) * .3 * q, Math.sqrt(D * D - al * al)); J.cam.lookAt(camX * .12 * q, Fi / 2 + golpeY, 0); let ox = J.ofx, oy = J.ofy; if (sac > 0) { sacT += 1; ox += Math.sin(sacT * 9.7) * sac * 7; oy += Math.cos(sacT * 11.3) * sac * 7; } J.cam.setViewOffset(J.w, J.h, ox, oy, J.w, J.h); J.cam.updateMatrixWorld(); }

    /* ---------- lo que se ve de cada bloque ---------- */
    let vis = [], ptsVis = 0, pv = null, rot = 0, gancho = Fi, carX = 0, limpia = null, estela = []; const nuevoVis = () => { vis = Array.from({ length: Fi }, () => Array.from({ length: C }, () => ({ o: 0, v: 0, sq: 0, vs: 0, fl: 0 }))); }; nuevoVis();
    const mx = new T.Matrix4(), v3 = new T.Vector3(), qu = new T.Quaternion(), eu = new T.Euler(), es = new T.Vector3(), cl = {}, lin = c => cl[c] || (cl[c] = M.lin(vivo(c))); const pon = (K, x, y, z, s, sy, c, d = 0, rz = 0, ry = 0) => K.pon(mx.compose(v3.set(x, y, z), qu.setFromEuler(eu.set(0, ry, rz)), es.set(s, sy, s)), c, d); const alza = a => a[Math.floor(Math.random() * a.length)];
    const letra = (txt, c = '', y = cy0 - pxu * 2, ms = 1300) => J.letrero(txt, cx0, y, 'es-l ' + c, ms), sacude = a => { if (!quedo) sac = Math.max(sac, a); };
    const polvo = (x, y, n = 3, k = 1) => { for (let i = 0; i < n; i++) luz.nueva({ x: x + (Math.random() - .5), y, z: .6, vx: (Math.random() - .5) * 3.4 * k, vy: .5 + Math.random() * 1.1, fr: 3, k: TP.humo, s: .4, s1: 1.25 * k, r: Math.random() * 6, vida: .5 + Math.random() * .2, c: '#E6D8BE', a: .55, ad: .05 }); };
    const V = {
      nuevo: () => { nuevoVis(); pv = null; limpia = null; ptsVis = 0; J.cerrarCapas(); Pa.hora(hora(api.G.niv), true); peligro = 0; datos(); },
      movio: dx => { sfx('mueve'); }, giro: () => { rot = PI / 2; sfx('gira'); }, bajo: s => { if (s) sfx('baja'); }, nada: () => sfx('nada'),
      fijo: (cel, n) => { const ab = new Set(cel.map(([x, y]) => x + ',' + (y + 1))); const c0 = api.G.t; cel.forEach(([x, y]) => { if (y < 0) return; const q = vis[y][x]; q.o = n ? n : pv ? clamp(y - (y - api.G.p.y + pv.y), 0, .9) : 0; q.v = n ? -(70 + n * 4) : -4; q.vs = 0; q.fl = .55; q.pega = 1; const pisa = y === Fi - 1 || c0[y + 1][x] && !cel.some(([a, b]) => a === x && b === y + 1); if (pisa) J.tras(n ? 60 + n * 6 : 30, () => polvo(col(x), fila(y) - .5, n > 4 ? 4 : 2, n > 4 ? 1.4 : 1)); });
        if (n > 1) { const por = {}; cel.forEach(([x, y]) => { por[x] = Math.min(por[x] == null ? 99 : por[x], y); }); Object.entries(por).forEach(([x, y]) => estela.push({ x: +x, y0: fila(y - n), y1: fila(y), t: J.t, c: lin(P[api.G.p.k].c), h: vivo(P[api.G.p.k].c) })); sacude(Math.min(.9, .2 + n * .045)); J.tras(50, () => { golpeY = -.25; }); sfx('cae'); M.vibra(18); } else { golpeY = -.1; sfx('pega'); } },
      lineas: fs => { const n = fs.length; limpia = { t: J.t, fs, n, hecho: new Set() }; sfx(n === 4 ? 'estiba' : 'linea', n); sacude([0, .35, .5, .7, 1.4][n]); if (n === 4) { for (let i = 0; i < 90; i++) conf.nueva({ x: (Math.random() - .5) * 11, y: Fi * .5 + Math.random() * 11, z: 1 + Math.random() * 3, vx: (Math.random() - .5) * 5, vy: 2 + Math.random() * 5, g: 7, s: .34 + Math.random() * .22, vida: 2.4 + Math.random(), c: alza(COLS) }); } },
      quita: (fs, n, gana, sube) => { const ve = []; for (let y = 0; y < Fi; y++) if (!fs.includes(y)) ve.push(y); const nv = Array.from({ length: n }, () => Array.from({ length: C }, () => ({ o: 0, v: 0, sq: 0, vs: 0, fl: 0 }))); ve.forEach((y, i) => { const q = vis[y], sh = n + i - y; q.forEach((b, x) => { b.o += sh; b.v = 0; b.w = sh ? Math.random() * .03 : 0; }); nv.push(q); }); vis = nv; limpia = null; const y = fila(Math.max(...fs)); const [, Y] = J.px(0, y + 1, .5); letra(n === 4 ? '¡ESTIBA!' : ['', '¡Línea!', '¡Doble!', '¡Triple!'][n], n === 4 ? 'gr' : 'me', clamp(Y - pxu * 2, J.sat + 120, J.h - 220), n === 4 ? 1900 : 1200); J.tras(140, () => J.letrero('+' + M.num(gana), cx0, clamp(Y, J.sat + 160, J.h - 180), 'es-l', 1100)); J.tras(210, () => { sacude(.25); golpeY = -.12; sfx('pega'); });
        if (sube) J.tras(620, () => { sfx('silbato'); letra('Nivel ' + api.G.niv, 'niv', cy0 - pxu * 3, 1900); Pa.hora(hora(api.G.niv)); }); datos(); },
      sale: () => { pv = null; rot = 0; const al = api.G.t.findIndex(f => f.some(Boolean)); peligro = al >= 0 && al < 6 ? 1 : 0; datos(); }, datos, fin };
    function datos() { const G = api.G; if (!G) return; nivB.textContent = G.niv; bar.style.width = G.lin % 10 * 10 + '%'; recB.textContent = 'Récord ' + M.num(Math.max(api.leerRec(), G.pts)); q$('.es-niv em').textContent = G.lin + (G.lin === 1 ? ' línea' : ' líneas'); raiz.classList.toggle('es-pausa', !!G.pausa && !G.fin); const ab = vent && !vent.ido; if (G.pausa && !G.fin && !ab) vent = pausa(); else if (!G.pausa && ab && vent.sigue) vent.cerrar(); }

    /* ---------- ventanas ---------- */
    function pausa() { const G = api.G, pr = M.pref(), c = E('div', 'j3-caja es-caja', `<div class="j3-cinta">Pausa</div><div class="es-res"><span><b>${M.num(G.pts)}</b>puntos</span><span><b>${G.lin}</b>líneas</span><span><b>${G.niv}</b>nivel</span></div><div class="j3-bts"><button type="button" class="j3-bt ver" data-a="sigue">Seguir jugando</button><div class="j3-par"><button type="button" class="j3-bt az" data-a="son">Sonidos: ${son ? 'sí' : 'no'}</button><button type="button" class="j3-bt az" data-a="mus">Música: ${mus ? 'sí' : 'no'}</button></div><button type="button" class="j3-bt az" data-a="nuevo">Empezar de nuevo</button><button type="button" class="j3-bt ro" data-a="sal">Salir del juego</button></div><p class="es-tip">Toca el tablero para girar, desliza a los lados para mover y hacia abajo para soltar.</p><div class="j3-cal"><span>Gráficos</span>${[['auto', 'Automático'], ['alta', 'Altos'], ['baja', 'Ligeros'], ['2d', 'Sin 3D']].map(([k, t]) => `<button type="button" data-cal="${k}" class="${pr.cal === k || k === 'baja' && pr.cal === 'media' ? 'on' : ''}">${t}</button>`).join('')}</div>`); const f = J.capa(c, { clase: 'es-vent', fuera: false }); let conf2 = false;
      f.sigue = () => { f.cerrar(); api.pausa(false); A.act(); }; c.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; M.vibra(8); const a = b.dataset.a; if (b.dataset.cal) { const k = b.dataset.cal; if (k === M.pref().cal) return; M.guardarPref({ cal: k }); return k === '2d' ? sencilla() : api.reabrir(); } if (a === 'sigue') return f.sigue(); if (a === 'son') { son = !son; GP('son', son); b.textContent = 'Sonidos: ' + (son ? 'sí' : 'no'); return sfx('gira'); } if (a === 'mus') { mus = !mus; GP('mus', mus); b.textContent = 'Música: ' + (mus ? 'sí' : 'no'); return; } if (a === 'sal') return salir(); if (a === 'nuevo') { if (!conf2 && G.pts > 0) { conf2 = true; b.textContent = '¿Borrar esta partida?'; b.classList.replace('az', 'ro'); return; } f.cerrar(); api.nuevo(); } }); return f; }
    function fin({ nuevoRec, rec }) { const G = api.G; sfx('fin'); M.vibra([60, 50, 60]); sacude(1); // los bloques se apagan de abajo hacia arriba
      for (let y = Fi - 1; y >= 0; y--) J.tras((Fi - 1 - y) * 34, () => vis[y].forEach(q => { q.gris = 1; q.fl = .5; }));
      J.tras(1150, () => { if (nuevoRec) { sfx('gana'); for (let i = 0; i < 110; i++) conf.nueva({ x: (Math.random() - .5) * 13, y: Fi + Math.random() * 9, z: 1 + Math.random() * 4, vx: (Math.random() - .5) * 3, vy: -1 - Math.random() * 3, g: 2.4, s: .36 + Math.random() * .2, vida: 4.5, espera: Math.random() * 1.2, c: alza(COLS) }); } const c = E('div', 'j3-caja es-caja', `<div class="j3-cinta">${nuevoRec ? '¡Nuevo récord!' : 'Fin del juego'}</div><p class="es-tot">${M.num(G.pts)}<small>puntos</small></p><div class="es-res"><span><b>${G.lin}</b>líneas</span><span><b>${G.niv}</b>nivel</span><span><b>${M.num(Math.max(rec, G.pts))}</b>récord</span></div><div class="j3-bts"><button type="button" class="j3-bt ver" data-a="otra">Jugar otra vez</button><button type="button" class="j3-bt az" data-a="sal">Salir</button></div>`), f = J.capa(c, { clase: 'es-vent' + (nuevoRec ? ' clara' : ''), fuera: false }); c.addEventListener('click', ev => { const b = ev.target.closest('[data-a]'); if (!b) return; M.vibra(8); if (b.dataset.a === 'sal') return salir(); f.cerrar(); api.nuevo(); }); }); datos(); }

    /* ---------- botones, dedo sobre el tablero y teclado (el teclado va en ui.js) ---------- */
    if (window.S80SinGestos) S80SinGestos(hud.querySelector('.es-ctl')); hud.querySelectorAll('[data-e]').forEach(b => { let rep = null, ini = null; const e = b.dataset.e, una = () => ({ izq: () => api.mover(-1), der: () => api.mover(1), abajo: () => api.bajar(true), girar: api.girar, caer: api.soltar })[e](); b.addEventListener('pointerdown', ev => { ev.preventDefault(); A.act(); b.classList.add('ap'); una(); if (['izq', 'der', 'abajo'].includes(e)) ini = setTimeout(() => { rep = setInterval(una, e === 'abajo' ? 45 : 70); }, 190); }); const alto = () => { b.classList.remove('ap'); clearTimeout(ini); clearInterval(rep); }; ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => b.addEventListener(k, alto)); });
    hud.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; M.vibra(8); if (b.dataset.x === 'sal') return salir(); if (!api.G.fin) api.pausa(true); });
    let g0 = null; cv.addEventListener('pointerdown', e => { A.act(); g0 = { x: e.clientX, y: e.clientY, mx: 0, my: 0, t: performance.now() }; try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
    cv.addEventListener('pointermove', e => { if (!g0) return; const s = Math.max(20, pxu * .92), dx = Math.round((e.clientX - g0.x) / s); while (g0.mx < dx) { api.mover(1); g0.mx++; } while (g0.mx > dx) { api.mover(-1); g0.mx--; } });
    cv.addEventListener('pointerup', e => { if (!g0) return; const dy = e.clientY - g0.y, dx = e.clientX - g0.x; if (dy > 55 && Math.abs(dy) > Math.abs(dx) * 1.4) api.soltar(); else if (Math.abs(dx) < 9 && Math.abs(dy) < 9 && performance.now() - g0.t < 320) api.girar(); g0 = null; }); cv.addEventListener('pointercancel', () => { g0 = null; });

    /* ---------- cada cuadro ---------- */
    const gris = M.lin('#5B6472'), cg = new T.Color(), bco = new T.Color(1, 1, 1);
    function paso(dt, t) {
      const G = api.G; Pa.paso(dt, t); sac = Math.max(0, sac - dt * 3); golpeY *= Math.exp(-dt * 11); camara(t); B.empieza(); Fa.empieza(); Fb.empieza(); som.empieza(); luz.empieza(); musica();
      if (G) {
        const k = 1 - Math.exp(-dt * 26); let cen = 0;
        // bloques acomodados
        for (let y = 0; y < Fi; y++) { const esL = limpia && limpia.fs.includes(y); for (let x = 0; x < C; x++) { const c = G.t[y][x]; if (!c) continue; const q = vis[y][x]; if (q.w > 0) q.w -= dt; else if (q.o > 0 || q.v) { q.v -= 95 * dt; q.o += q.v * dt; if (q.o <= 0) { q.o = 0; q.vs = Math.max(-9, q.v * .16); q.v = 0; } } q.vs += (-700 * q.sq - 22 * q.vs) * dt; q.sq = clamp(q.sq + q.vs * dt, -.25, .25); q.fl *= Math.exp(-dt * 7);
          let z = 0, s = 1, fl = q.fl, co = lin(c); if (q.gris) co = cg.copy(co).lerp(gris, .82);
          if (esL) { const e = t - limpia.t, d = .07 + Math.abs(x - (C - 1) / 2) / (C / 2) * .27, id = y * 100 + x; if (e > d) { if (!limpia.hecho.has(id)) { limpia.hecho.add(id); const X = col(x), Y = fila(y), h = vivo(c), n = J.cal === 'baja' ? 3 : 7; for (let i = 0; i < n; i++) mig.nueva({ x: X + (Math.random() - .5) * .7, y: Y + (Math.random() - .5) * .7, z: .3 + Math.random() * .4, vx: (x - 4.5) * 1.1 + (Math.random() - .5) * 7, vy: 2 + Math.random() * 7, vz: 2 + Math.random() * 9, g: 26, s: .16 + Math.random() * .24, vida: .8 + Math.random() * .4, c: h }); luz.nueva({ x: X, y: Y, z: .7, k: TP.luz, s: 1.1, s1: 2.6, vida: .28, c: h, sube: .04 }); luz.nueva({ x: X, y: Y, z: .8, k: TP.destello, s: .5, s1: 1.9, r: Math.random(), vida: .34, c: '#FFFFFF', sube: .05 }); } continue; } fl = Math.min(1, e / d * 1.1); z = e / d * .25; s = 1 + e / d * .06; }
          pon(B, col(x), fila(y) + q.o + q.sq * .5, z, s * (1 - q.sq * .5), s * (1 + q.sq), co, fl); } }
        // pieza que baja con la grúa
        if (!G.fin && !G.anim && G.p) { const p = G.p; if (!pv) { pv = { x: p.x, y: p.y - 1.3, e: 0 }; } pv.x += (p.x - pv.x) * k; pv.y += (p.y - pv.y) * (1 - Math.exp(-dt * 17)); pv.e = Math.min(1, pv.e + dt * 7); rot *= Math.exp(-dt * 24); if (rot < .002) rot = 0; const n = p.k === 0 ? 4 : p.k === 1 ? 2 : 3, ce = p.k === 1 ? [1.5, .5] : [(n - 1) / 2, (n - 1) / 2], c = lin(P[p.k].c), cs = Math.cos(rot), sn = Math.sin(rot); let gy = p.y; while (!api.choca(p.b, p.x, gy + 1)) gy++; let top = -99, mi = 99, ma = -99;
          p.b.forEach(([i, j]) => { const dx = i - ce[0], dy = -(j - ce[1]), X = col(pv.x + ce[0]) + dx * cs - dy * sn, Y = fila(pv.y + ce[1]) + dx * sn + dy * cs; top = Math.max(top, Y); mi = Math.min(mi, X); ma = Math.max(ma, X); const s = .6 + .4 * M.rebota(pv.e); pon(B, X, Y, .06, s, s, c, 0, rot, (p.x - pv.x) * -.14); if (gy > p.y && gy + j >= 0) { pon(Fa, col(p.x + i), fila(gy + j), 0, 1, 1, c); pon(Fb, col(p.x + i), fila(gy + j), .1, 1, 1, cg.copy(c).lerp(bco, .35)); } som.pon(mx.compose(v3.set(X + .12, Y - .16, -.53), qu.set(0, 0, 0, 1), es.set(1.25, 1.25, 1))); }); cen = (mi + ma) / 2; const sub = top + .58; gancho = mez(gancho, sub, 1 - Math.exp(-dt * (sub > gancho ? 15 : 26))); }
        else { gancho = mez(gancho, Fi + .2, 1 - Math.exp(-dt * 9)); cen = carX; }
        carX = mez(carX, clamp(cen, -C / 2 + .9, C / 2 - .9), 1 - Math.exp(-dt * 18)); camX = mez(camX, carX, 1 - Math.exp(-dt * 3)); carro.position.set(carX, Fi + 1.02, .55); cable.position.set(carX, Fi + .8, .3); cable.scale.y = Math.max(.1, Fi + .8 - gancho - .4); iman.position.set(carX, gancho, .18);
        // la que sigue, en su ventanita
        if (G.sig && !G.fin) { const b = P[G.sig.k].m, xs = b.map(p => p[0]), ys = b.map(p => p[1]), mxx = (Math.min(...xs) + Math.max(...xs)) / 2, myy = (Math.min(...ys) + Math.max(...ys)) / 2, a = Math.sin(t * 1.3) * .45, c = lin(P[G.sig.k].c); b.forEach(([i, j]) => { const X = (i - mxx) * sigE; mx.compose(v3.set(sigP.x + X * Math.cos(a), sigP.y - (j - myy) * sigE, sigP.z - X * Math.sin(a)), qu.setFromEuler(eu.set(.12, a, 0)), es.set(sigE, sigE, sigE)); B.pon(mx.premultiply(J.cam.matrixWorld), c, 0); }); }
        if (ptsVis !== G.pts) { const d = G.pts - ptsVis; ptsVis = Math.abs(d) < 2 ? G.pts : ptsVis + d * (1 - Math.exp(-dt * 9)); ptsB.textContent = M.num(ptsVis); ptsB.classList.toggle('largo', ptsVis >= 999999.5); }
      }
      estela = estela.filter(e => { const p = (t - e.t) / .3; if (p >= 1) return false; luz.haz([col(e.x), e.y0 + .5, .3], [col(e.x), e.y1, .3], .95, e.h, (1 - p) * .8); return true; });
      const al = To.fondo.material.uniforms.al; al.value = mez(al.value, peligro * (.5 + .5 * Math.sin(t * 5)) * .9, 1 - Math.exp(-dt * 8)); foco.material.uniforms.propio.value = peligro ? .5 + .5 * Math.sin(t * 9) : .15; if (peligro && Math.sin(t * 9) > 0) luz.una(0, Fi + 1.72, .5, 2.4, TP.luz, '#FF3B2E', .8);
      B.fin(); Fa.fin(); Fb.fin(); som.fin(); mig.paso(dt); conf.paso(dt); luz.paso(dt);
    }
    M.estiba = { _J: J, _V: V, _api: api, _pa: Pa, pausa }; await carga(1); J.andar(); listo = true;
    return { V, cerrar: () => { A.cerrar(); J.cerrar(); }, atras: () => { const f = J.capas.lastElementChild; if (f && !f.ido && f.sigue) { f.sigue(); return true; } return false; }, act: () => A.act() };
  };
})();

/* Sudoku 3D · una mesa de madera con fichas que se levantan y números en relieve. Las reglas, las pistas y los récords siguen en ui.js */
(() => {
  'use strict';
  const T = window.THREE, M = window.S80M3, E = M.el, mat = M.mat, clamp = M.clamp, mez = M.mez, PI = Math.PI, TP = M.TIPO;
  M.juegos = M.juegos || {};
  // contorno de los números (letra Fredoka, licencia libre OFL)
  const TRAZO = { 1: 'M88 -350Q44 -350 27 -333Q10 -316 10 -272L10 116L-34 76Q-64 50 -88 52Q-111 52 -139 82Q-167 112 -166 139Q-164 166 -129 196L16 324Q23 332 30 336Q37 342 46 344Q53 348 60 348Q72 350 89 350Q132 350 149 333Q166 316 166 270L166 -272Q166 -316 149 -333Q132 -350 88 -350Z', 2: 'M-189 -354Q-221 -354 -244 -330Q-268 -306 -268 -274Q-268 -256 -264 -240Q-261 -224 -254 -208Q-246 -194 -233 -180Q-199 -146 -158 -116Q-116 -88 -74 -62Q-31 -36 4 -10Q40 16 62 46Q83 76 83 112Q83 130 76 150Q68 168 48 182Q27 196 -12 196Q-37 196 -56 189Q-74 182 -86 170Q-97 156 -103 137Q-109 118 -109 94Q-109 74 -113 58Q-117 40 -133 30Q-149 20 -189 20Q-228 20 -244 31Q-261 42 -264 62Q-268 80 -268 100Q-268 148 -250 194Q-233 240 -200 276Q-167 312 -120 333Q-73 354 -13 354Q60 354 118 321Q175 288 208 230Q242 172 242 98Q242 54 228 16Q213 -22 190 -52Q166 -82 138 -106Q109 -130 80 -148Q52 -166 28 -178Q7 -188 -7 -196L189 -196Q210 -196 228 -199Q246 -202 257 -220Q268 -236 268 -276Q268 -314 256 -330Q245 -346 226 -350Q208 -354 187 -354Z', 3: 'M-1 -360Q-55 -360 -102 -342Q-149 -325 -185 -294Q-221 -264 -242 -225Q-262 -186 -263 -144Q-263 -88 -177 -88Q-152 -88 -140 -93Q-127 -97 -119 -109Q-111 -121 -104 -142Q-101 -150 -90 -166Q-80 -181 -58 -193Q-36 -206 0 -206Q32 -206 56 -196Q79 -186 92 -169Q105 -152 105 -129Q105 -105 92 -88Q80 -71 58 -62Q37 -54 9 -54Q-12 -54 -30 -51Q-49 -48 -60 -32Q-72 -17 -72 22Q-72 61 -60 76Q-49 91 -30 94Q-11 96 10 96Q35 96 52 101Q70 107 79 117Q87 128 87 144Q87 163 78 178Q68 192 50 200Q32 208 8 208Q-18 208 -34 201Q-51 195 -62 184Q-73 172 -81 159Q-98 122 -125 115Q-152 108 -190 129Q-226 151 -232 176Q-237 200 -221 233Q-219 235 -213 249Q-206 262 -190 280Q-175 299 -150 317Q-126 335 -88 347Q-51 360 0 360Q60 360 106 341Q152 322 183 291Q214 261 230 223Q247 186 247 148Q247 112 234 86Q221 60 204 44Q186 28 172 21Q186 14 202 0Q218 -13 231 -32Q245 -52 254 -75Q263 -99 263 -127Q263 -194 229 -247Q195 -299 135 -329Q76 -360 -1 -360Z', 4: 'M170 -351Q132 -351 115 -340Q99 -328 95 -310Q91 -291 91 -272L91 -148L-172 -148Q-210 -148 -226 -137Q-243 -125 -247 -107Q-250 -88 -250 -69Q-250 -59 -250 -53Q-249 -46 -247 -39L-162 289Q-150 337 -129 347Q-107 356 -64 346Q-32 338 -14 321Q4 305 -2 281L-75 0L91 0L91 274Q91 293 95 310Q99 327 116 337Q133 348 172 348Q210 348 226 337Q243 326 247 307Q250 289 250 269L250 -273Q250 -293 246 -311Q242 -329 225 -340Q209 -351 170 -351Z', 5: 'M-6 -356Q-49 -356 -83 -347Q-117 -338 -141 -325Q-165 -312 -179 -302Q-193 -291 -197 -288Q-211 -276 -221 -264Q-231 -251 -231 -235Q-231 -221 -223 -207Q-216 -193 -199 -176Q-186 -160 -172 -153Q-159 -145 -145 -145Q-133 -145 -119 -151Q-106 -158 -86 -174Q-83 -177 -75 -182Q-67 -188 -52 -192Q-37 -197 -12 -197Q14 -197 33 -187Q52 -178 62 -161Q72 -144 72 -119Q72 -96 61 -79Q51 -61 33 -51Q14 -41 -9 -41Q-22 -41 -33 -44Q-43 -48 -50 -52Q-57 -57 -60 -60Q-70 -68 -81 -75Q-91 -81 -108 -82Q-122 -83 -136 -79Q-150 -75 -167 -66Q-196 -51 -207 -40Q-218 -28 -218 -13L-180 277Q-178 291 -172 309Q-167 328 -151 342Q-134 356 -100 356L137 355Q157 355 175 351Q192 348 204 331Q215 314 215 274Q215 238 204 222Q194 206 177 202Q160 199 141 199L-31 199L-44 107Q-38 111 -32 112Q-25 114 -19 116Q-13 117 -7 117L-1 117Q44 117 86 99Q128 81 160 49Q193 16 212 -25Q231 -66 231 -112Q231 -182 200 -237Q169 -292 115 -324Q62 -356 -6 -356Z', 6: 'M6 -355Q-70 -355 -126 -322Q-180 -288 -210 -224Q-240 -160 -240 -71Q-240 6 -222 71Q-204 136 -171 188Q-138 241 -90 278Q-42 315 17 335Q76 355 146 355Q164 355 182 352Q198 348 210 332Q220 315 220 276Q220 237 209 220Q198 204 180 200Q162 197 140 197Q94 197 60 184Q24 172 0 152Q-24 133 -39 111Q-54 89 -60 69Q-64 62 -64 57Q-50 65 -30 71Q-10 78 14 78Q78 78 128 50Q180 21 210 -26Q240 -72 240 -129Q240 -193 210 -244Q180 -296 126 -326Q74 -355 6 -355ZM2 -207Q30 -207 48 -199Q66 -191 76 -174Q84 -158 84 -134Q84 -113 76 -98Q66 -82 49 -74Q32 -65 8 -65Q-18 -65 -37 -74Q-56 -82 -66 -97Q-76 -112 -76 -132Q-76 -157 -68 -174Q-60 -191 -42 -199Q-24 -207 2 -207Z', 7: 'M-71 -349Q-109 -349 -125 -341Q-142 -333 -146 -317Q-150 -302 -150 -282Q-150 -228 -136 -177Q-122 -126 -99 -79Q-76 -32 -49 10Q-23 52 1 87Q24 121 41 148Q58 174 61 191L-172 191Q-191 191 -210 196Q-228 200 -239 216Q-250 233 -250 271Q-250 309 -239 326Q-229 342 -212 346Q-195 349 -177 349L172 349Q211 349 227 338Q243 326 246 307Q250 289 250 268Q250 228 233 183Q215 139 188 93Q161 46 130 -2Q98 -50 71 -98Q44 -146 27 -193Q9 -239 9 -284Q9 -303 5 -318Q1 -333 -16 -341Q-33 -349 -71 -349Z', 8: 'M3 -362Q-70 -362 -127 -332Q-184 -302 -218 -250Q-251 -197 -251 -129Q-251 -98 -241 -72Q-231 -45 -217 -25Q-203 -5 -190 8Q-178 20 -172 25Q-179 31 -193 48Q-207 64 -218 90Q-230 116 -230 150Q-230 210 -199 258Q-168 305 -116 334Q-63 362 3 362Q67 362 118 334Q169 305 200 256Q230 208 230 146Q230 124 222 103Q215 82 205 66Q195 49 185 38Q178 29 174 25Q180 20 192 7Q205 -6 218 -26Q232 -46 242 -72Q251 -99 251 -129Q251 -184 229 -228Q207 -271 172 -301Q136 -331 92 -346Q48 -362 3 -362ZM1 -212Q30 -212 50 -202Q70 -193 81 -175Q92 -157 92 -132Q92 -108 81 -90Q70 -72 50 -62Q29 -53 -1 -53Q-29 -53 -50 -62Q-71 -72 -82 -90Q-93 -108 -93 -132Q-93 -157 -82 -175Q-70 -193 -49 -202Q-28 -212 1 -212ZM1 90Q24 90 40 98Q55 105 64 118Q72 132 72 150Q72 169 63 182Q54 195 38 202Q23 210 0 210Q-21 210 -37 202Q-53 195 -62 182Q-70 169 -70 150Q-70 132 -61 118Q-52 105 -36 98Q-20 90 1 90ZM-171 25Q-171 24 -171 24Q-168 22 -168 22Q-167 22 -171 25Z', 9: 'M-148 -355Q-166 -355 -184 -350Q-200 -346 -211 -330Q-222 -313 -222 -275Q-222 -236 -210 -220Q-198 -204 -180 -200Q-162 -197 -140 -197Q-94 -197 -60 -184Q-24 -172 0 -152Q24 -133 38 -110Q54 -88 60 -68Q62 -62 64 -56Q50 -64 30 -70Q8 -77 -14 -77Q-76 -77 -128 -48Q-180 -20 -210 26Q-240 73 -240 129Q-240 194 -210 245Q-180 296 -127 326Q-74 355 -8 355Q70 355 125 322Q180 288 210 224Q240 161 240 71Q240 -5 222 -71Q204 -137 171 -190Q138 -242 90 -279Q42 -316 -18 -336Q-78 -355 -148 -355ZM-8 65Q18 65 38 74Q56 82 66 98Q76 113 76 133Q76 158 68 174Q60 191 42 200Q24 208 -4 208Q-30 208 -49 200Q-68 191 -76 175Q-86 159 -86 135Q-86 115 -76 99Q-66 83 -49 74Q-32 65 -8 65Z' };
  const COL = { ficha: '#FFF7E6', ficha2: '#F3E2C0', zona: '#CFE4FF', igual: '#86BEFF', sel: '#FFC928', mal: '#FFB0A6', reves: '#E2C48F', fija: '#3B2314', mio: '#1261D8', pista: '#158F42', error: '#D5162E', lapiz: '#5A6478' };
  const FIESTA = ['#F01E2C', '#FFC400', '#12A838', '#0A6BE6', '#FF7400', '#E8419B', '#2BB3FF'], G0 = .11, B = 4.5 + G0 + .07, MA = .52;   // separación de las cajas, orilla de adentro y ancho del marco
  const PX = i => (i % 9 - 4) + (Math.floor(i % 9 / 3) - 1) * G0, PZ = i => (Math.floor(i / 9) - 4) + (Math.floor(i / 27) - 1) * G0, CAJA = i => Math.floor(i / 27) * 3 + Math.floor(i % 9 / 3);
  const SVG = { atras: '<path d="M15 5l-7 7 7 7"/>', pausa: '<path d="M8.500 5.500v13M15.500 5.500v13" stroke-width="4"/>', lapiz: '<path d="M4 20l4.200-1L19.500 7.700a2.100 2.100 0 0 0-3-3L5 16z"/><path d="M14.500 6.700l3 3"/>', pista: '<path d="M9 18h6M10 21.200h4"/><path d="M12 2.800a6.200 6.200 0 0 0-3.600 11.200c.6.500 1 1.200 1 2h5.200c0-.8.400-1.500 1-2A6.200 6.200 0 0 0 12 2.800z"/>', nuevo: '<path d="M3.500 12a8.500 8.500 0 1 0 2.600-6.100L3.500 8.200"/><path d="M3.500 3.200v5h5"/>' };
  const svg = (k, z = 26) => `<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[k]}</svg>`;

  /* número en relieve, acostado sobre la ficha (1 de alto, grueso .1) */
  const cifra = (n, fino) => {
    const P = new T.ShapePath(), re = /([MLQZ])([^MLQZ]*)/g; let m; const e = 1 / 710;
    while ((m = re.exec(TRAZO[n]))) { const v = m[2].trim().split(/\s+/).map(x => x * e); if (m[1] === 'M') P.moveTo(v[0], v[1]); else if (m[1] === 'L') P.lineTo(v[0], v[1]); else if (m[1] === 'Q') P.quadraticCurveTo(v[0], v[1], v[2], v[3]); }
    const g = new T.ExtrudeGeometry(P.toShapes(), { depth: .07, bevelEnabled: true, bevelThickness: .045, bevelSize: .03, bevelOffset: -.022, bevelSegments: fino ? 3 : 1, curveSegments: fino ? 5 : 2 }); g.rotateX(-PI / 2); return M.juntar([{ g }]);
  };
  /* hoja con los números planos (notas) y su sombra borrosa */
  const hoja = () => {
    const k = document.createElement('canvas'); k.width = 1024; k.height = 256; const g = k.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = '800 104px "Baloo 2", sans-serif'; for (let i = 1; i <= 9; i++) g.fillText(i, (i + .5) * 102.4, 72);
    const e = 84 / 710; g.save(); g.shadowColor = '#fff'; g.shadowBlur = 15; g.shadowOffsetY = 1000; for (let i = 1; i <= 9; i++) { const p = new Path2D(TRAZO[i].replace(/([MLQZ])/g, ' $1 ')); g.save(); g.setTransform(e, 0, 0, -e, (i + .5) * 102.4, 192 - 1000); for (let q = 0; q < 2; q++) g.fill(p); g.restore(); } g.restore();
    const t = new T.CanvasTexture(k); t.anisotropy = 4; return t;
  };

  function mesa(J, veta) {
    const F = { grupo: new T.Group() }, G = F.grupo, fino = J.cal === 'alta', R = M.azar(5), S = o => M.dulce({ tonos: true, ...o }), c3 = M.lin;
    const planchas = M.horno(J.ren, `void main(){ float f = q.y * 4., i = floor(f), y = fract(f), d = h(vec2(i, 3.7)); vec2 p = vec2(fract(q.x + d), (y + i) * .25); vec3 k = madera(vec2(p.x, fract(p.y + d * .37)), i * 7.3, vec3(.40, .22, .11), vec3(.62, .38, .20)); k *= .86 + .26 * h(vec2(i, 9.1)); float b = smoothstep(.0, .022, y) * smoothstep(1., .978, y), x = fract(q.x * 1. + d * 2.3), j = smoothstep(.0, .0035, abs(x - .5)); k *= mix(.32, 1., b * j); k += .05 * smoothstep(.06, .03, y) * smoothstep(.02, .03, y); gl_FragColor = vec4(k, 1.); }`, fino ? 2048 : 1024);
    const som = F.som = Array.from({ length: 7 }, () => new T.Vector4(0, 0, -9, -9)), sr = F.sr = Array.from({ length: 7 }, () => new T.Vector2(.5, 1)), u = F.u = { tx: { value: planchas }, som: { value: som }, sr: { value: sr }, reloj: M.reloj, hojas: { value: fino ? 1 : 0 } };
    const g = new T.PlaneGeometry(90, 90); g.rotateX(-PI / 2); const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec3 w; void main(){ vec4 a = modelMatrix * vec4(position, 1.); w = a.xyz; gl_Position = projectionMatrix * viewMatrix * a; }', fragmentShader: `precision highp float; varying vec3 w; uniform sampler2D tx; uniform vec4 som[7]; uniform vec2 sr[7]; uniform float reloj, hojas;
      float hoja(vec2 p, float a){ float c = cos(a), s = sin(a); p = mat2(c, -s, s, c) * p; p.x /= 2.1; float d = length(p) + abs(p.y) * .5 * (1. - p.x); return smoothstep(.75, .35, d); }
      void main(){ vec2 p = w.xz; vec3 k = pow(texture2D(tx, p / vec2(17., 17.) + vec2(.13, .31)).rgb, vec3(2.2)); float l = 1.34 - .78 * smoothstep(2., 20., length((p - vec2(-3.4, -5.)) * vec2(1., .8))); vec3 luz = mix(vec3(.72, .78, 1.), vec3(1.08, 1., .86), l * .75) * l;
        if (hojas > .5) { vec2 q = p * .42 + vec2(.35 * sin(reloj * .35), .22 * sin(reloj * .47)) ; float s = 0.; s += hoja(q - vec2(-3.6, -2.4), .5 + .07 * sin(reloj * .8)); s += hoja(q - vec2(-2.4, -3.4), 1.3 + .06 * sin(reloj * .9 + 1.)); s += hoja(q - vec2(-4.4, -.4), -.3 + .08 * sin(reloj * .7 + 2.)); s += hoja(q - vec2(2.9, 3.9), 2.4 + .07 * sin(reloj * .75 + 4.)); s += hoja(q - vec2(4., 2.3), .9 + .06 * sin(reloj * .85 + 3.)); luz *= 1. - .26 * clamp(s, 0., 1.); }
        float so = 1.; for (int i = 0; i < 7; i++) { vec4 a = som[i]; if (a.z < 0.) continue; vec2 o = sr[i]; vec2 d = abs(p - a.xy - o.y * vec2(.34, .30)) - a.zw + o.x; float e = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - o.x; so *= 1. - .62 * (1. - smoothstep(-o.y * .55, o.y * .75, e)); }
        k *= luz * so; gl_FragColor = vec4(pow(k, vec3(1. / 2.2)), 1.); }` })); m.renderOrder = -50; G.add(m);

    /* tablero: charola oscura, marco de madera y separadores */
    const H = B + MA, marco = (gi, c) => M.dulce({ tonos: true, madera: veta, corte: [.13, .24, gi], brillo: .38, orilla: .3, hondo: .55, luz: 1.16, color: c }), L = [], V = [];
    L.push({ g: M.caja(B * 2 + .3, .3, B * 2 + .3, .05, 1), m: mat(0, -.06, 0), c: '#5A3A26' }); [-1, 1].forEach(s => { L.push({ g: M.caja(H * 2, .62, MA, .13, fino ? 3 : 2), m: mat(0, .2, s * (B + MA / 2)), c: '#FFFFFF' }); V.push({ g: M.caja(MA, .6, B * 2 + .12, .13, fino ? 3 : 2), m: mat(s * (B + MA / 2), .2, 0), c: '#FFFFFF' }); });
    const pa = new T.Mesh(M.juntar(L), marco(0, '#F2B878')), pb = new T.Mesh(M.juntar(V), marco(1, '#F2B878')); G.add(pa, pb); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => { const t = new T.Mesh(M.juntar([{ g: new T.CylinderGeometry(.15, .15, .1, 20), c: '#F2C14E' }, { g: new T.SphereGeometry(.12, 16, 8), m: mat(0, .04, 0, 0, 0, 0, 1, .5, 1), c: '#FFDE7A' }]), M.dulce({ tonos: true, estudio: 'metal', brillo: 1 })); t.position.set(x * (B + MA / 2), .52, z * (B + MA / 2)); G.add(t); });
    som[0].set(0, 0, H, H); sr[0].set(.3, 1.5);

    /* jarrito de barro con café, terrones de azúcar, lápiz, concha y flores */
    const barro = S({ brillo: .8, orilla: .4, hondo: .6, luz: 1.08 }), nl = fino ? 40 : 22; F.cosas = {};
    { const pf = M.curva([[0, .03], [.55, .03], [.7, .08], [.86, .34], [1, .78], [.97, 1.16], [.84, 1.5], [.8, 1.72], [.87, 1.9]], 26), de = [[.9, 1.95], [.86, 1.99], [.8, 1.95], [.74, 1.72], [.76, 1.5]], g = M.torno(pf.concat(de), nl), q = M.juntar([{ g, c: '#FFFFFF' }]), t = q.attributes.tono, p = q.attributes.position, bar = c3('#C4562B'), cre = c3('#FFF3DC'), az = c3('#1F62C9'); for (let i = 0; i < p.count; i++) { const y = p.getY(i), c = y > 1.66 ? az : y > 1.4 && y < 1.5 || y > .3 && y < .38 ? cre : bar; t.setXYZ(i, c.r, c.g, c.b); }
      const as = []; for (let i = 0; i <= 14; i++) { const a = -PI * .55 + i / 14 * PI * 1.1; as.push(new T.Vector3(.86 + Math.cos(a) * .52, .98 + Math.sin(a) * .52, 0)); } const L = [{ g: q }, { g: new T.TubeGeometry(new T.CatmullRomCurve3(as), fino ? 22 : 12, .13, fino ? 12 : 7), c: '#C4562B' }, ], pe = new T.SphereGeometry(1, 8, 6); for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2 + .2, Q = new T.Matrix4().makeRotationY(-a).multiply(mat(1, .8, 0, 0, 0, -.06)); for (let j = 0; j < 5; j++) { const b = j / 5 * PI * 2; L.push({ g: pe, m: Q.clone().multiply(mat(0, Math.cos(b) * .1, Math.sin(b) * .1, 0, 0, 0, .035, .066, .066)), c: k % 2 ? '#FFFFFF' : '#FFD24A' }); } L.push({ g: pe, m: Q.clone().multiply(mat(.02, 0, 0, 0, 0, 0, .04, .05, .05)), c: k % 2 ? '#FFC21A' : '#FFFFFF' }); }
      const o = F.cosas.jarro = new T.Mesh(M.juntar(L.filter(Boolean)), barro); o.add(new T.Mesh(M.juntar([{ g: new T.CylinderGeometry(.77, .77, .04, nl), m: mat(0, 1.58, 0), c: '#40200F' }, { g: new T.TorusGeometry(.73, .05, 6, nl), m: mat(0, 1.6, 0, PI / 2), c: '#9A5A2A' }, { g: new T.TorusGeometry(.6, .03, 6, nl), m: mat(.05, 1.6, .04, PI / 2, 0, 0, .9, .75, .4), c: '#6E3A1A' }]), S({ brillo: .12, orilla: .25, hondo: .5, luz: 1.1 }))); G.add(o); }
    { const L = [{ g: M.torno(M.curva([[0, .06], [.8, .06], [1.15, .1], [1.5, .26], [1.56, .32]], 12).concat([[1.5, .33], [1.1, .17]]), nl), c: '#FFF6E2' }, { g: new T.CylinderGeometry(1.12, 1.12, .03, nl), m: mat(0, .165, 0), c: '#2B6AD0' }, { g: new T.TorusGeometry(.8, .03, 6, nl), m: mat(0, .18, 0, PI / 2), c: '#FFFFFF' }, { g: new T.TorusGeometry(1.5, .035, 6, nl), m: mat(0, .32, 0, PI / 2), c: '#1F62C9' }, { g: new T.TorusGeometry(1.15, .022, 6, nl), m: mat(0, .2, 0, PI / 2), c: '#E0A11E' }], t = M.caja(.5, .42, .5, .05, 2); [[-.5, .38, .1, .3], [.1, .38, .5, -.2], [.15, .38, -.35, .7], [-.1, .8, .1, .1], [.68, .4, .1, 1.1]].forEach(([x, y, z, a]) => L.push({ g: t, m: mat(x, y, z, 0, a, 0), c: '#FFFFFF' })); const o = F.cosas.plato = new T.Mesh(M.juntar(L), S({ brillo: .5, orilla: .4, hondo: .35, luz: 1.14 })); G.add(o); }
    { const h = new T.CylinderGeometry(.17, .17, 4.6, 6, 1), L = [{ g: h, m: mat(0, 0, 0), c: '#FFB81A' }, { g: new T.CylinderGeometry(.045, .17, .5, 6), m: mat(0, 2.55, 0), c: '#F3CFA0' }, { g: new T.ConeGeometry(.047, .14, 6), m: mat(0, 2.87, 0), c: '#23262E' }, { g: new T.CylinderGeometry(.175, .175, .34, 14), m: mat(0, -2.45, 0), c: '#C9D2DE' }, { g: M.caja(.34, .36, .34, .1, 2), m: mat(0, -2.76, 0), c: '#F2808F' }], g = M.juntar(L); g.rotateZ(PI / 2); g.translate(0, .17, 0); const o = F.cosas.lapiz = new T.Mesh(g, S({ plano: true, brillo: .7, orilla: .3, hondo: .55 })); G.add(o); }
    { const g = new T.SphereGeometry(1, fino ? 72 : 36, fino ? 36 : 18), q = M.juntar([{ g, c: '#FFFFFF' }]), p = q.attributes.position, t = q.attributes.tono, co = c3('#FFB3C6'), pa = c3('#DB9A4E'); for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const an = Math.atan2(x, z + 1.12 + .25 * x * x), a = Math.abs((an / PI * 7.5 % 1 + 1.5) % 1 - .5) * 2, su = y > .2, gr = su ? clamp((a - .66) * 6, 0, 1) : 1, c = su ? co.clone().lerp(pa, gr) : pa.clone().lerp(M.lin('#A8621F'), clamp(.35 - y, 0, 1)); t.setXYZ(i, c.r, c.g, c.b); const k = 1 + (su ? (1 - gr) * .045 : 0); p.setXYZ(i, x * 1.34 * k, Math.max(y, -.16) * .74 * k + .14, z * 1.34 * k); } q.computeVertexNormals(); const o = F.cosas.concha = new T.Mesh(M.juntar([{ g: q }]), S({ brillo: .06, orilla: .3, hondo: .45, luz: 1.14 })); G.add(o); }
    { const br = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * PI * 2; br.push([Math.sin(a) * .42 * (1 - .28 * Math.cos(a)), -Math.cos(a) * .62]); } const pe = M.inflar(br, { c: [0, 0], alto: .07, atras: .03, m: 5 }), L = [], fl = (x, z, a, e, c) => { for (let k = 0; k < 3; k++) { const Q = mat(x, .14, z, 0, a + k * PI * 2 / 3, 0).multiply(mat(0, .04, .38 * e, -PI / 2 + .5, 0, 0, e * .8)); L.push({ g: pe, m: Q, c }); } for (let k = 0; k < 3; k++) L.push({ g: new T.SphereGeometry(.07 * e, 8, 6), m: mat(x + Math.sin(a + k * 2.1) * .07, .32, z + Math.cos(a + k * 2.1) * .07), c: '#FFF6D0' }); }, ho = (x, z, a, e) => L.push({ g: pe, m: mat(x, .07, z, 0, a, 0).multiply(mat(0, 0, .4, -PI / 2 + .12, 0, 0, e, e * 1.35, e)), c: '#2F9A3C' });
      ho(-.6, .1, 2.2, 1); ho(.5, -.3, -.6, 1.1); ho(.1, .5, 3.6, .95); ho(-.2, -.5, .7, .9); fl(0, 0, .2, 1, '#F0308F'); fl(.78, .42, 1, .86, '#E01F7E'); fl(-.74, .5, 2, .8, '#FF52A6'); const o = F.cosas.flor = new T.Mesh(M.juntar(L), S({ brillo: .3, orilla: .5, hondo: .45, luz: 1.1, doble: true })); G.add(o); }
    F.pon = (k, x, z, e, gi, i, r) => { const o = F.cosas[k]; o.visible = e > 0; if (e <= 0) { som[i].z = -9; return; } o.position.set(x, 0, z); o.scale.setScalar(e); if (gi != null) o.rotation.y = gi; som[i].set(x, z, r[0] * e, r[1] * e); sr[i].set(Math.min(r[0], r[1]) * e * .95, r[2] * e); };
    return F;
  }

  M.juegos.sudoku = async (api, { salir, sencilla, perdido, carga }) => {
    let Me, listo = false, fx = 0, fz = 0, hasta = 99, dedo = null, pausada = false, vent = null, sac = 0;
    const J = M.abrir({ clase: 'j3-sd', franja: '#4A2712', fov: 30, lejos: 160, medir, paso, perdido, alVer: v => { if (!v && listo && !api.G.fin) pausa(); } }); const { hud, cv, raiz } = J; J.ren.setClearColor('#4A2712');
    const quedo = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, fino = J.cal !== 'baja'; await carga(.45);
    const veta = M.horno(J.ren, 'void main(){ gl_FragColor = vec4(madera(q, 2.7, vec3(.60, .38, .20), vec3(.93, .70, .44)), 1.); }', fino ? 1024 : 512); Me = mesa(J, veta); J.escena.add(Me.grupo); await carga(.7);

    /* fichas, números, notas y sombras */
    const fi = M.copias(M.caja(.94, .36, .94, .11, fino ? 3 : 2), M.dulce({ datos: true, destCol: '#FFF4B8', brillo: .5, orilla: .3, hondo: .55, luz: 1.14 }), 100), Ci = {}; for (let n = 1; n <= 9; n++) Ci[n] = M.copias(cifra(n, fino), M.dulce({ datos: true, brillo: .16, orilla: .42, hondo: .85, luz: 1.04, propio: .3 }), 92);
    const pl = new T.PlaneGeometry(1, 1); pl.rotateX(-PI / 2); const PL = M.copias(pl, new T.ShaderMaterial({ transparent: true, depthWrite: false, defines: { CON_DATO: 1 }, uniforms: { at: { value: hoja() } }, vertexShader: 'attribute vec2 dato; varying vec2 u; varying vec4 c; void main(){ u = vec2((mod(dato.x, 10.) + uv.x) / 10., (dato.x < 9.5 ? .5 : 0.) + uv.y * .5); c = vec4(instanceColor, dato.y); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'precision highp float; uniform sampler2D at; varying vec2 u; varying vec4 c; void main(){ float a = texture2D(at, u).a * c.a; if (a < .01) discard; gl_FragColor = vec4(pow(c.rgb, vec3(1. / 2.2)), a); }' }), 720); PL.malla.renderOrder = 4;
    const som = M.sombras(100, { color: '#1A0B02', a: .55, cuadro: 1 }); som.malla.renderOrder = 1; const luz = M.luces(J.cal === 'baja' ? 180 : 420, { orden: 60 }), va = M.luces(40, { orden: 20, tapar: true }), conf = M.migas(new T.PlaneGeometry(1, .6), M.dulce({ doble: true, brillo: .5, orilla: .3, luz: 1.2 }), 200), mig = M.migas(M.caja(1, 1, 1, .2, 1), M.dulce({ brillo: .6, orilla: .5 }), 60); J.escena.add(som.malla, fi.malla, PL.malla, luz.malla, va.malla, conf.malla, mig.malla); Object.values(Ci).forEach(k => J.escena.add(k.malla));
    /* atril de abajo con los números y la goma */
    const atril = new T.Group(); J.escena.add(atril); let base = null, goma = null; const matA = M.dulce({ tonos: true, madera: veta, corte: [.16, .3, 0], brillo: .38, orilla: .3, hondo: .55, luz: 1.12, color: '#E8A766' }), matG = M.dulce({ tonos: true, brillo: .45, orilla: .4, hondo: .5, luz: 1.12 }); await carga(.9);

    /* ---------- marcador ---------- */
    hud.innerHTML = `<div class="sd-arr"><button type="button" class="j3-b" data-x="sal" aria-label="Salir del sudoku">${svg('atras', 24)}</button><div class="sd-p"><small></small><b>0:00</b><em></em></div><button type="button" class="j3-b" data-x="pausa" aria-label="Pausa">${svg('pausa', 24)}</button></div>
      <div class="sd-her"><button type="button" data-h="lapiz" aria-pressed="false">${svg('lapiz')}<span>Notas</span></button><button type="button" data-h="pista">${svg('pista')}<span>Pista</span></button><button type="button" data-h="nuevo">${svg('nuevo')}<span>Nuevo</span></button></div>`;
    const q$ = s => hud.querySelector(s), nivE = q$('.sd-p small'), tieE = q$('.sd-p b'), recE = q$('.sd-p em'), herE = q$('.sd-her');

    /* ---------- sonidos y música (hechos aquí) ---------- */
    const A = M.sonido(); A.vol = .5; const PR = k => { try { return localStorage.getItem('s80_sdk_' + k) !== '0'; } catch (e) { return true; } }, GP = (k, v) => { try { localStorage.setItem('s80_sdk_' + k, v ? '1' : '0'); } catch (e) {} }; let son = PR('son'), mus = PR('mus'); const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
    const kal = (s, t, v = .2, d = .9) => { const f = M.hz(s); A.tono('sine', f, f, t, d, v, .002); A.tono('sine', f * 2.98, f * 2.96, t, d * .25, v * .22, .002); A.soplo(t, .012, v * .5, 'highpass', 3000, 3000, .7, .001); };
    const sfx = (k, n = 0) => { if (!son || !A.act() || !A.libre(k, .035)) return; const t = A.t, { tono, soplo } = A;
      if (k === 'toca') { tono('triangle', 900, 620, t, .05, .16, .002); soplo(t, .02, .16, 'bandpass', 2400, 1800, 1.2, .001); } else if (k === 'pone') { tono('sine', 420, 210, t, .1, .4, .001); tono('triangle', 1250, 820, t, .045, .18, .001); soplo(t, .03, .3, 'bandpass', 1900, 900, 1, .001); kal(PENTA[n % 9] + 12, t + .03, .13, .7); }
      else if (k === 'mal') { tono('triangle', 196, 150, t, .2, .28, .004); tono('sine', 208, 160, t + .05, .22, .22, .004); } else if (k === 'nota') { soplo(t, .09, .13, 'bandpass', 3800, 5200, 1.6, .01); } else if (k === 'borra') { [0, .07, .14].forEach(d => soplo(t + d, .07, .16, 'bandpass', 1500, 2100, 1.3, .015)); }
      else if (k === 'cae') { tono('sine', 300 + n * 14, 170, t, .07, .2, .001); soplo(t, .02, .12, 'bandpass', 1700, 900, 1, .001); } else if (k === 'voltea') soplo(t, .3, .14, 'bandpass', 900, 2600, .8, .06); else if (k === 'linea') { for (let i = 0; i < 6 + n * 2; i++) kal(PENTA[i % 12] + 12, t + i * .055, .17, .8); }
      else if (k === 'pista') { [12, 16, 19, 24, 28].forEach((s, i) => kal(s + 12, t + i * .06, .13, .9)); soplo(t, .5, .05, 'highpass', 6500, 9000, .7, .1); } else if (k === 'gana') { [0, 4, 7, 12, 16, 19, 24, 28, 31, 36].forEach((s, i) => kal(s, t + i * .09, .22, 1.5)); [0, 7, 12, 16].forEach(s => kal(s, t + 1.05, .2, 2.4)); } else if (k === 'nada') tono('sine', 240, 180, t, .07, .12, .003); };
    const TEMA = M.musica(A, { ppm: 66, vol: .26, swing: .03, compases: [
      ['Cmaj7', 'e4 . g4 . b4 . g4 . e5 . . . d5 . . .'], ['Am7', 'c5 . a4 . e4 . g4 . a4 . . . . . . .'], ['Fmaj7', 'f4 . a4 . c5 . e5 . d5 . . . c5 . . .'], ['G', 'b4 . d5 . g4 . a4 . b4 . . . . . . .'], ['Em7', 'g4 . b4 . e5 . d5 . b4 . . . g4 . . .'], ['Am7', 'a4 . c5 . e5 . g5 . e5 . . . . . . .'], ['Dm7', 'f4 . a4 . d5 . c5 . a4 . . . f4 . . .'], ['G', 'g4 . b4 . d5 . . . g4 . . . . . . .'],
      ['Fmaj7', 'a4 . . c5 . . e5 . . . g5 . e5 . . .'], ['Em7', 'g4 . . b4 . . d5 . . . e5 . . . . .'], ['Dm7', 'f4 . . a4 . . c5 . . . d5 . c5 . . .'], ['Cmaj7', 'e4 . . g4 . . b4 . . . c5 . . . . .'], ['Fmaj7', 'c5 . a4 . f4 . a4 . c5 . e5 . . . . .'], ['G', 'd5 . b4 . g4 . b4 . d5 . g5 . . . . .'], ['Am7', 'e5 . c5 . a4 . g4 . a4 . . . . . . .'], ['G', '. . . . g4 . a4 . b4 . d5 . . . . .']],
      toca: ({ A, g, t, d, k, n, c }) => { const m = c.me[k], H = M.hz; if (m != null) { A.tono('sine', H(m), H(m), t, 1.3, .3, .003, g); A.tono('sine', H(m) * 2.98, H(m) * 2.97, t, .22, .05, .002, g); } const r = c.raiz > 7 ? c.raiz - 24 : c.raiz - 12; if (k === 0 || k === 8 && n % 2) { A.tono('sine', H(r - 12), H(r - 12), t, d * 9, .34, .03, g); } if (k === 0) c.ac.forEach((s, i) => { const f = H(r + s + 12); A.tono('triangle', f, f, t + i * .03, d * 15, .055, .5, g); }); if (k % 8 === 4) A.soplo(t, .05, .03, 'highpass', 7000, 7000, .6, .004, g); } });

    /* ---------- acomodo en la pantalla ---------- */
    let ofx = 0, ofy = 0, D = 20, FI = .33, tec = null; const suelo = (x, y, al = 0) => { const r = J.rayo(x, y).ray, k = (al - r.origin.y) / r.direction.y; return [r.origin.x + r.direction.x * k, r.origin.z + r.direction.z * k]; };
    function camara(t) { const q = quedo ? 0 : 1, a = FI + Math.sin(t * .22) * .006 * q; J.cam.position.set(Math.sin(t * .17) * .12 * q, Math.cos(a) * D, Math.sin(a) * D); J.cam.lookAt(0, 0, 0); const s = sac > 0 ? Math.sin(t * 70) * sac * 5 : 0; J.cam.setViewOffset(J.w, J.h, ofx + s, ofy, J.w, J.h); J.cam.updateMatrixWorld(); }
    const encuadra = (S, Hmax) => { ofx = ofy = 0; D = 24; const H = B + MA; for (let k = 0; k < 9; k++) { camara(0); const a = J.px(-H, .5, H), b = J.px(H, .5, H), c = J.px(H, .5, -H); D *= Math.max((b[0] - a[0]) / S, (b[1] - c[1]) / Hmax); } camara(0); const b = J.px(0, 0, H), c = J.px(0, .5, -H); return [c[1], b[1]]; };
    function medir(J) { if (!Me || !hud.firstChild) return; const ar = q$('.sd-arr'), H = B + MA, w = J.w, h = J.h; let rx, ry, rw, rh, co, fl, yT, yB, xC;
      if (!J.ancho) { FI = .3; const top = ar.offsetTop + ar.offsetHeight, baj = h - J.sab, th = herE.offsetHeight, lib = baj - top - th - 22, S = Math.min(w - 8, (lib - 122) / .93), al = S * .945, resto = lib - al - 122, de = clamp(resto * .42, 6, 104); xC = w / 2; yT = top + de; const r = encuadra(S, 9e3); yB = yT + r[1] - r[0]; ofy = r[0] - yT; herE.style.cssText = `top:${yB + 9}px`; ry = yB + 9 + th + 9; rh = baj - ry - 5; rw = Math.min(w - 10, 560); rx = w / 2; co = 5; fl = 2; if (rh > rw * .46) { ry += (rh - rw * .46) * .5; rh = rw * .46; } }
      else { FI = .32; const mi = J.sat - 1, Hm = h - mi - J.sab - 8, r = encuadra(Math.max(w * .5, w - J.sal - J.sar - 168 - 14 - 262), Hm); const S = J.px(H, .5, H)[0] - J.px(-H, .5, H)[0], an = clamp((w - S) * .5, 150, 400); xC = Math.max(w * .47, J.sal + 168 + S / 2); if (xC + S / 2 + an > w - 8) xC = w - 8 - an - S / 2; yT = mi + 2; ofy = r[0] - yT; yB = yT + r[1] - r[0]; herE.style.cssText = ''; co = 3; fl = 4; const li = xC + S / 2, lg = w - J.sar - li; rw = Math.min(lg - 20, Hm * .66); rh = Math.min(rw * 1.4, h - J.sat - J.sab - 12); rx = li + lg / 2 - 2; ry = (h - rh) / 2 + 4; raiz.style.setProperty('--sd-izq', Math.max(150, xC - S / 2 - 10) + 'px'); }
      ofx = w / 2 - xC; camara(0);
      // atril: se acomoda sobre la mesa hasta que, con la perspectiva, llena justo su recuadro de la pantalla
      let [X, Z] = suelo(rx, ry + rh / 2), e = .5; const ui = suelo(rx + 50, ry + rh / 2)[0] - suelo(rx - 50, ry + rh / 2)[0]; e = Math.min(rw * ui / 100 / (co + .36), 3); for (let k = 0; k < 9; k++) { const tx = (co / 2 + .18) * e, tz = (fl / 2 + .18) * e, P = [[-tx, tz], [tx, tz], [-tx, -tz], [tx, -tz]].map(([x, z]) => J.px(X + x, .3 * e, Z + z)), xs = P.map(p => p[0]), ys = P.map(p => p[1]), L = Math.min(...xs), R = Math.max(...xs), A = Math.min(...ys), Q = Math.max(...ys); e *= Math.pow(Math.min(rw / (R - L), rh / (Q - A)), .9); const o = J.px(X, 0, Z); [X, Z] = suelo(o[0] + rx - (L + R) / 2, o[1] + ry + rh / 2 - (A + Q) / 2); }
      const tw = (co + .36) * e, td = (fl + .36) * e; tec = { x: X, z: Z, e, co, fl, tw, td }; if (base) { base.geometry.dispose(); atril.remove(base); } base = new T.Mesh(M.juntar([{ g: M.caja(tw / e, .4, td / e, .14, 3), m: mat(0, .06, 0), c: '#FFFFFF' }, { g: M.caja(co + .08, .1, fl + .08, .05, 2), m: mat(0, .24, 0), c: '#6E4A33' }]), matA); atril.add(base); atril.position.set(tec.x, 0, tec.z); atril.scale.setScalar(e); Me.som[1].set(tec.x, tec.z, tw / 2, td / 2); Me.sr[1].set(.2, 1.1);
      if (goma) { goma.geometry.dispose(); J.escena.remove(goma); } const gw = co === 3 ? 2.92 : .92; goma = new T.Mesh(M.juntar([{ g: M.caja(gw, .44, .86, .13, 3), m: mat(0, 0, 0), c: '#FF8FA3' }, { g: M.caja(gw * .56, .47, .89, .1, 3), m: mat(-gw * .24, 0, 0), c: '#2F7DE8' }, { g: M.caja(gw * .05, .475, .895, .02, 1), m: mat(gw * .02, 0, 0), c: '#FFFFFF' }]), matG); J.escena.add(goma);
      // adornos
      const pon = Me.pon; if (!J.ancho) { const z0 = -H, ar1 = suelo(w * .86, yT)[0], ar0 = suelo(w * .1, yT)[0], k = clamp((yT - ar.offsetTop - ar.offsetHeight) / 62, .55, 1); pon('jarro', ar1 - .1, z0 - 1.45, 1.12, -.5, 2, [1, 1, 1.5]); pon('plato', ar0 + .2, z0 - 1.75, .98, .4, 3, [1.5, 1.5, .7]); pon('lapiz', -.35, z0 - .72, .86 * k, .05, 4, [2.6, .16, .4]); pon('concha', 0, 0, 0, 0, 5); const sb = suelo(w * .5, ry + rh + 30); pon('flor', suelo(w * .96, yB + 30)[0] + .2, suelo(w, yB + 30)[1] + .2, .0, .6, 6, [1, 1, .5]); }
      else { const P = (fx, fy) => suelo(w * fx, h * fy), me = S0(), iz = (xC - me) / w, de = (xC + me) / w, g = iz * w > 260 && h > 560, pn = (k, fx, fy, e, gi, i, r) => { const q = P(fx, fy); pon(k, q[0], q[1], e, gi, i, r); }; pn('jarro', iz * (g ? .4 : .46), g ? .78 : .93, g ? 1.3 : .95, -2.3, 2, [1, 1, 1.5]); pn('plato', (de + 1) / 2 + .01, .1, g ? .92 : .8, .4, 3, [1.5, 1.5, .7]); pn('lapiz', xC / w, .945, g ? .95 : 0, .05, 4, [2.6, .16, .4]); pn('concha', de + (1 - de) * .3, .95, g ? 1 : 0, .8, 5, [1.3, 1.3, .9]); pn('flor', .965, .92, g ? 1.05 : .75, .8, 6, [1, 1, .5]); }
      despierta(.5); }
    const S0 = () => (J.px(B + MA, .5, 0)[0] - J.px(-B - MA, .5, 0)[0]) / 2;

    /* ---------- estado de cada ficha ---------- */
    const lin = {}; Object.entries(COL).forEach(([k, c]) => { lin[k] = M.lin(c); }); const despierta = s => { hasta = Math.max(hasta, J.t + s); };
    const c = Array.from({ length: 81 }, (_, i) => ({ y: 0, v: 0, yo: 0, rx: 0, rz: 0, br: 0, col: lin[CAJA(i) % 2 ? 'ficha2' : 'ficha'].clone(), dig: 0, es: 0, ve: 0, cae: null, gi: null, temb: 0, oculta: true, nn: 0 })), te = Array.from({ length: 11 }, () => ({ y: 0, v: 0, ap: false, op: 1 })), vuelos = []; let hechas = new Set(), sale = true;
    const UNI = []; for (let k = 0; k < 9; k++) { UNI.push([...Array(9).keys()].map(j => k * 9 + j), [...Array(9).keys()].map(j => j * 9 + k), [...Array(81).keys()].filter(i => CAJA(i) === k)); }
    const completas = () => new Set(UNI.map((u, k) => u.every(i => api.G.val[i] === api.G.sol[i]) ? k : -1).filter(k => k >= 0));
    const ola = (is, de, al = 2.4, br = .8) => is.forEach(i => { const d = Math.hypot(PX(i) - PX(de), PZ(i) - PZ(de)); J.tras(d * 52, () => { c[i].v += al; c[i].br = br; if (fino) luz.nueva({ x: PX(i), y: .7, z: PZ(i), vy: 1.2, k: TP.destello, s: .2, s1: .8, r: Math.random(), vida: .5, c: '#FFE58A', a: .9 }); }); });
    const teclaPos = n => { const k = n - 1, co = tec.co, x = n === 10 ? co === 3 ? 0 : 4 - (co - 1) / 2 : k % co - (co - 1) / 2, f = n === 10 && co === 3 ? 3 : Math.floor(k / co); return [tec.x + x * tec.e, tec.z + (f - (tec.fl - 1) / 2) * tec.e]; };
    const chispas = (x, z, co, n = 8, y = .6) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 1 + Math.random() * 2.4; luz.nueva({ x, y, z, vx: Math.cos(a) * r, vy: 1.6 + Math.random() * 2, vz: Math.sin(a) * r, g: 5, k: i % 3 ? TP.luz : TP.destello, s: .16 + Math.random() * .12, vida: .45 + Math.random() * .25, c: co }); } };
    const letra = (txt, x, y, cl = '', ms = 1200) => J.letrero(txt, x, y, 'sd-l ' + cl, ms);

    /* ---------- lo que avisan las reglas ---------- */
    const V = {
      entra: () => { hechas = completas(); c.forEach((q, i) => { const d = (i % 9 + Math.floor(i / 9)) * .045 + Math.random() * .05; q.dig = 0; q.oculta = true; if (quedo) { q.oculta = false; q.dig = api.G.val[i]; q.es = 1; return; } q.cae = J.t + .12 + d; q.y = 7; q.v = 0; }); sale = false; J.tras(quedo ? 50 : 1250, () => { sale = true; api.quieto = false; listo = true; if (!api.G.val.some((v, i) => v && !api.G.fija[i])) J.tras(500, () => { if (api.sel < 0 && !J.capas.childElementCount) letra('Toca una casilla y luego un número', J.w / 2, J.px(0, 0, 0)[1], 'av', 3200); }); }); despierta(3); },
      nuevo: () => { if (!listo) return; J.cerrarCapas(); pausada = false; api.quieto = false; hechas = completas(); vuelos.length = 0; sfx('voltea'); c.forEach((q, i) => { const d = (i % 9 + Math.floor(i / 9)) * .03; q.yo = 0; q.gi = { t: J.t + d, d: .6, a: q.rx % (PI * 2), b: PI * 2, medio: () => { q.dig = api.G.val[i]; q.es = 1; q.ve = 0; q.espera = false; } }; q.espera = true; }); despierta(2); },
      puso: (i, n, antes) => { const G = api.G, bien = n && n === G.sol[i]; if (!n) return V.borro(i, antes); const [x, z] = teclaPos(n); te[n - 1].v = -3; vuelos.push({ n, i, t: J.t, d: quedo ? .01 : .27, x, z, e: tec.e, bien }); c[i].dig = 0; M.vibra(8); despierta(1.4);
        J.tras(quedo ? 15 : 275, () => { const q = c[i]; if (api.G !== G || G.val[i] !== n) return; q.dig = n; q.es = 1.3; q.ve = 0; q.v = -3.2; if (!bien) { q.temb = 1; sfx('mal'); M.vibra([20, 40, 20]); return; } sfx('pone', n); chispas(PX(i), PZ(i), '#FFE27A', fino ? 8 : 4); const ya = completas(), nue = [...ya].filter(k => !hechas.has(k)); hechas = ya; if (nue.length && !G.fin) { sfx('linea', nue.length); M.vibra([15, 30, 15]); nue.forEach(k => ola(UNI[k], i)); } }); },
      nota: (i, n, si) => { sfx('nota'); te[n - 1].v = -2.4; c[i].v = -1.2; M.vibra(6); despierta(.8); }, nada: n => { sfx('nada'); if (n) te[n - 1].v = -1.6; if (api.sel < 0) letra('Primero toca una casilla', J.w / 2, J.px(0, 0, 2)[1], 'av', 1500); else { c[api.sel].temb = .6; } despierta(.8); },
      borro: (i, a) => { sfx('borra'); te[9].v = -3; c[i].dig = 0; c[i].v = -1.5; const ca = lin.mio; for (let k = 0; k < (a ? 9 : 4); k++) mig.nueva({ x: PX(i) + (Math.random() - .5) * .5, y: .5, z: PZ(i) + (Math.random() - .5) * .5, vx: (Math.random() - .5) * 3, vy: 1.5 + Math.random() * 2, vz: (Math.random() - .5) * 3, g: 12, s: .05 + Math.random() * .05, vida: .6, piso: .42, c: k % 2 ? '#FF8FA3' : a ? '#1261D8' : '#FFD0D8' }); despierta(1.2); },
      pista: (i, antes) => { sfx('pista'); M.vibra(12); const r = q$('[data-h=pista]').getBoundingClientRect(), [x, z] = suelo(r.left + r.width / 2, r.top + r.height / 2, 1); c[i].dig = 0; for (let k = 0; k < 16; k++) luz.nueva({ x, y: 1, z, espera: k * .018, k: k % 2 ? TP.estrella : TP.luz, s: .3, vida: .5, c: '#FFE680', vx: (PX(i) - x) / .5, vz: (PZ(i) - z) / .5, vy: 2 - k * .05, g: 7 }); J.tras(480, () => { const q = c[i]; if (!api.G.val[i]) return; q.dig = api.G.val[i]; q.es = .2; q.ve = 0; q.br = 1; chispas(PX(i), PZ(i), '#8CFF9E', 12); const ya = completas(), nue = [...ya].filter(k => !hechas.has(k)); hechas = ya; if (nue.length && !api.G.fin) { sfx('linea', nue.length); nue.forEach(k => ola(UNI[k], i)); } }); despierta(2); },
      tiempo: () => { tieE.textContent = api.fmt(api.G.seg); }, datos, fin };
    function datos() { const G = api.G; if (!G) return; const r = api.rec()[G.nivel]; nivE.textContent = api.NIVEL[G.nivel].nom; tieE.textContent = api.fmt(G.seg); recE.textContent = r ? 'Récord ' + api.fmt(r) : G.val.filter((v, i) => v === G.sol[i]).length + ' de 81'; const b = q$('[data-h=lapiz]'); b.classList.toggle('on', api.lapiz); b.setAttribute('aria-pressed', api.lapiz); despierta(.9); }

    /* ---------- ventanas ---------- */
    const voltea = si => { sfx('voltea'); c.forEach((q, i) => { const d = (i % 9 + Math.floor(i / 9)) * .016; q.gi = { t: J.t + d, d: .34, a: si ? 0 : PI, b: si ? PI : PI * 2 }; }); despierta(1.2); };
    function pausa() { if (pausada || api.G.fin || !listo || vent && !vent.ido) return; pausada = true; api.quieto = true; voltea(true); const G = api.G, pr = M.pref(), b = E('div', 'j3-caja sd-caja', `<div class="j3-cinta">Pausa</div><div class="sd-res"><span><b>${api.NIVEL[G.nivel].nom}</b>nivel</span><span><b>${api.fmt(G.seg)}</b>tiempo</span><span><b>${G.val.filter(v => !v).length}</b>faltan</span></div><div class="j3-bts"><button type="button" class="j3-bt ver" data-a="sigue">Seguir jugando</button><div class="j3-par"><button type="button" class="j3-bt az" data-a="son">Sonidos: ${son ? 'sí' : 'no'}</button><button type="button" class="j3-bt az" data-a="mus">Música: ${mus ? 'sí' : 'no'}</button></div><button type="button" class="j3-bt az" data-a="nuevo">Otro tablero</button><button type="button" class="j3-bt ro" data-a="sal">Salir del juego</button></div><div class="j3-cal"><span>Gráficos</span>${[['auto', 'Automático'], ['alta', 'Altos'], ['baja', 'Ligeros'], ['2d', 'Sin 3D']].map(([k, t]) => `<button type="button" data-cal="${k}" class="${pr.cal === k || k === 'baja' && pr.cal === 'media' ? 'on' : ''}">${t}</button>`).join('')}</div>`), f = vent = J.capa(b, { clase: 'sd-vent', fuera: false });
      f.sigue = () => { f.cerrar(); pausada = false; api.quieto = false; voltea(false); A.act(); }; b.addEventListener('click', ev => { const t = ev.target.closest('button'); if (!t) return; M.vibra(8); const a = t.dataset.a; if (t.dataset.cal) { const k = t.dataset.cal; if (k === M.pref().cal) return; M.guardarPref({ cal: k }); return k === '2d' ? sencilla() : api.reabrir(); } if (a === 'sigue') f.sigue(); else if (a === 'son') { son = !son; GP('son', son); t.textContent = 'Sonidos: ' + (son ? 'sí' : 'no'); sfx('pone', 5); } else if (a === 'mus') { mus = !mus; GP('mus', mus); t.textContent = 'Música: ' + (mus ? 'sí' : 'no'); } else if (a === 'sal') salir(); else if (a === 'nuevo') { f.sigue(); elegir(); } }); return f; }
    function elegir(fin) { const G = api.G, r = api.rec(), emp = !G.fin && G.val.some((v, i) => v && !G.fija[i]); api.quieto = true; const b = E('div', 'j3-caja sd-caja', `<div class="j3-cinta">Tablero nuevo</div>${emp ? '<p class="sd-av">El tablero que estás jugando se cambia por otro.</p>' : ''}<div class="sd-nivs">${Object.entries(api.NIVEL).map(([k, n], i) => `<button type="button" data-niv="${k}" class="n${i}"><b>${n.nom}</b><small>${n.pistas} números puestos</small><em>${r[k] ? 'Récord ' + api.fmt(r[k]) : 'Sin récord'}</em></button>`).join('')}</div><div class="j3-bts"><button type="button" class="j3-bt az" data-a="no">${fin ? 'Salir' : 'Seguir con este'}</button></div>`), f = vent = J.capa(b, { clase: 'sd-vent', fuera: false }); f.sigue = () => { f.cerrar(); api.quieto = false; }; b.addEventListener('click', ev => { const t = ev.target.closest('button'); if (!t) return; M.vibra(8); if (t.dataset.niv) { f.cerrar(); J.tras(40, () => api.iniciar(t.dataset.niv)); } else if (fin) salir(); else f.sigue(); }); }
    function fin({ nuevoRec, rec }) { const G = api.G; listo = false; api.quieto = true; J.tras(330, () => { sfx('gana'); M.vibra([30, 60, 30, 60, 60]); const de = api.sel >= 0 ? api.sel : 40; ola([...Array(81).keys()], de, 4.6, 1); for (let i = 0; i < (fino ? 150 : 60); i++) conf.nueva({ x: (Math.random() - .5) * 11, y: 7 + Math.random() * 6, z: (Math.random() - .5) * 13 - 1, vx: (Math.random() - .5) * 2, vy: -1 - Math.random() * 2, vz: (Math.random() - .5) * 2, g: 1.5, s: .3 + Math.random() * .16, vida: 4.5, espera: Math.random() * 1.4, c: FIESTA[i % 7] }); }); despierta(8);
      J.tras(1900, () => { listo = true; const b = E('div', 'j3-caja sd-caja', `<div class="j3-cinta">¡Lo lograste!</div><p class="sd-tot">${api.fmt(G.seg)}<small>${nuevoRec ? '¡Nuevo récord!' : rec ? 'Tu récord: ' + api.fmt(rec) : 'tiempo'}</small></p><div class="sd-res"><span><b>${api.NIVEL[G.nivel].nom}</b>nivel</span><span><b>${G.pistas}</b>${G.pistas === 1 ? 'pista' : 'pistas'}</span></div><div class="j3-bts"><button type="button" class="j3-bt ver" data-a="otro">Jugar otro</button><button type="button" class="j3-bt az" data-a="niv">Cambiar de nivel</button><button type="button" class="j3-bt az" data-a="sal">Salir</button></div>`), f = vent = J.capa(b, { clase: 'sd-vent clara', fuera: false }); b.addEventListener('click', ev => { const t = ev.target.closest('[data-a]'); if (!t) return; M.vibra(8); if (t.dataset.a === 'sal') return salir(); f.cerrar(); if (t.dataset.a === 'niv') return elegir(true); J.tras(40, () => api.iniciar(G.nivel)); }); }); datos(); }

    /* ---------- dedo: tocar casillas, tocar números o arrastrar un número a su casilla ---------- */
    const enCasilla = (x, y) => { const [a, b] = suelo(x, y, .4); let m = -1, md = .62; for (let i = 0; i < 81; i++) { const d = Math.max(Math.abs(a - PX(i)), Math.abs(b - PZ(i))); if (d < md) { md = d; m = i; } } return m; }, enTecla = (x, y) => { const [a, b] = suelo(x, y, .5 * tec.e), u = (a - tec.x) / tec.e + tec.co / 2, v = (b - tec.z) / tec.e + tec.fl / 2; if (u < -.3 || v < -.3 || u > tec.co + .3 || v > tec.fl + .4) return 0; const k = clamp(Math.floor(v), 0, tec.fl - 1) * tec.co + clamp(Math.floor(u), 0, tec.co - 1); return k >= 9 ? 10 : k + 1; };
    const lleno = n => { const v = api.G.val; return v.filter(x => x === n).length >= 9 && !v.some((x, i) => x === n && api.VEC[i].some(j => v[j] === n)); };
    cv.addEventListener('pointerdown', e => { A.act(); if (!sale || api.G.fin || pausada || !tec) return; despierta(1); const n = enTecla(e.clientX, e.clientY); if (n) { if (n < 10 && lleno(n)) { te[n - 1].v = -1; return sfx('nada'); } te[n - 1].ap = true; dedo = { n, x: e.clientX, y: e.clientY, id: e.pointerId, jala: false }; try { cv.setPointerCapture(e.pointerId); } catch (x) {} return; } const i = enCasilla(e.clientX, e.clientY); if (i >= 0) { c[i].v = -1.8; sfx('toca'); M.vibra(5); api.sel = i; } });
    cv.addEventListener('pointermove', e => { if (!dedo || dedo.id !== e.pointerId) return; if (!dedo.jala && dedo.n < 10 && Math.hypot(e.clientX - dedo.x, e.clientY - dedo.y) > 16) { dedo.jala = true; te[dedo.n - 1].ap = false; } if (dedo.jala) { dedo.cx = e.clientX; dedo.cy = e.clientY - 34; const i = enCasilla(dedo.cx, dedo.cy); dedo.en = i >= 0 && !api.G.fija[i] ? i : -1; despierta(1); } });
    const suelta = (e, si) => { if (!dedo || dedo.id !== e.pointerId) return; const d = dedo; dedo = null; te[d.n - 1].ap = false; despierta(1); if (!si) return; if (!d.jala) { if (d.n === 10) { te[9].v = -3; if (api.sel >= 0 && !api.G.fija[api.sel] && (api.G.val[api.sel] || api.G.notas[api.sel])) api.borrar(); else V.nada(); } else api.poner(d.n); } else if (d.en >= 0) { api.sel = d.en; if (api.G.val[d.en] === d.n && !api.lapiz) return; api.poner(d.n); } }; cv.addEventListener('pointerup', e => suelta(e, true)); cv.addEventListener('pointercancel', e => suelta(e, false));
    hud.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; A.act(); M.vibra(8); if (b.dataset.x === 'sal') return salir(); if (b.dataset.x === 'pausa') return pausa(); if (api.G.fin || !listo) return; const h = b.dataset.h; if (h === 'lapiz') { api.lapiz = !api.lapiz; sfx('nota'); } else if (h === 'pista') api.darPista(); else if (h === 'nuevo') elegir(); });

    /* ---------- cada cuadro ---------- */
    const mx = new T.Matrix4(), m2 = new T.Matrix4(), v3 = new T.Vector3(), es = new T.Vector3(), qu = new T.Quaternion(), eu = new T.Euler(), tm = new T.Color(), neg = M.lin('#1A0B02'); let cu = 0, sigV = 0; const pos = (x, y, z, rx, ry, rz, s, sy = s) => mx.compose(v3.set(x, y, z), qu.setFromEuler(eu.set(rx, ry, rz)), es.set(s, sy, s)), ACO = new T.Quaternion().setFromEuler(new T.Euler(-PI / 2, 0, 0)), plano = (x, y, z, s) => m2.compose(v3.set(x, y, z), ACO, es.set(s, s, 1));
    function paso(dt, t) {
      cu++; TEMA.paso(mus && listo && !pausada && !document.hidden); const vivo = t < hasta || luz.L.length || conf.L.length || mig.L.length || vuelos.length; if (!vivo && (J.cal !== 'alta' || quedo || cu % 3)) return false; if (!vivo) dt *= 3;
      const G = api.G; camara(t); sac = Math.max(0, sac - dt * 3); fi.empieza(); for (let n = 1; n <= 9; n++) Ci[n].empieza(); PL.empieza(); som.empieza(); luz.empieza(); va.empieza();
      if (G && tec) { const val = G.val, sel = api.sel, sv = sel >= 0 ? val[sel] : 0, vec = sel >= 0 ? api.VEC[sel] : [], k1 = 1 - Math.exp(-dt * 14), pi = G.pi || [];
        for (let i = 0; i < 81; i++) { const q = c[i], x = PX(i), z = PZ(i), v = val[i]; if (q.cae != null) { if (t < q.cae) continue; q.oculta = false; q.v -= 60 * dt; q.y += q.v * dt; if (q.y <= 0) { q.y = 0; if (q.v < -5) { q.v *= -.26; if (!q.son) { q.son = 1; sfx('cae', (i % 9) + Math.floor(i / 9)); } } else { q.v = 0; q.cae = null; q.dig = v; q.es = 0; q.ve = 0; } } }
          else { const yo = i === sel && !G.fin && !pausada ? .2 : 0; q.v += ((yo - q.y) * 420 - q.v * 24) * dt; q.y = Math.max(-.1, q.y + q.v * dt); } if (q.oculta) continue;
          if (q.gi) { const g = q.gi, p = clamp((t - g.t) / g.d, 0, 1), e = M.suave(p); q.rx = mez(g.a, g.b, e); q.al = Math.sin(p * PI) * .55; if (p > .5 && g.medio) { g.medio(); g.medio = null; } if (p >= 1) { q.rx = g.b % (PI * 2); q.gi = null; q.al = 0; } }
          q.temb = Math.max(0, q.temb - dt * 2.6); q.br *= Math.exp(-dt * 4.2); const mal = v && (v !== G.sol[i] || api.VEC[i].some(j => val[j] === v)), rev = Math.cos(q.rx) < 0, es0 = rev || pausada ? 'reves' : G.fin ? (CAJA(i) % 2 ? 'ficha2' : 'ficha') : i === sel ? 'sel' : mal && q.dig ? 'mal' : dedo && dedo.jala && dedo.en === i ? 'sel' : sel >= 0 && sv && v === sv && q.dig ? 'igual' : sel >= 0 && vec.includes(i) ? 'zona' : CAJA(i) % 2 ? 'ficha2' : 'ficha'; q.col.lerp(lin[es0], k1);
          const y = .2 + q.y + (q.al || 0), tx = q.temb ? Math.sin(t * 55) * q.temb * .07 : 0; pos(x + tx, y, z, q.rx, 0, 0, 1); const tile = mx.clone(); fi.pon(tile, q.col, q.br); const sa = clamp(1 - q.y * .1, .3, 1); som.pon(plano(x + .05 + q.y * .1, .1, z + .07 + q.y * .12, 1.12 + q.y * .12));
          q.ve += ((1 - q.es) * 380 - q.ve * 20) * dt; q.es = Math.max(0, q.es + q.ve * dt); if (q.dig && !rev) { if (!q.espera) q.dc = mal ? 'error' : pi.includes(i) ? 'pista' : G.fija[i] ? 'fija' : 'mio'; const co = lin[q.dc || 'fija'], s = .62 * q.es; PL.pon(m2.makeTranslation(.03, .186, .045).premultiply(tile).multiply(new T.Matrix4().makeScale(s * 1.2, 1, s * 1.5)), neg, 10 + q.dig, .5); Ci[q.dig].pon(m2.makeTranslation(0, .175, 0).premultiply(tile).multiply(new T.Matrix4().makeScale(s, s, s)), co, 0); }
          else if (!v && G.notas[i] && !rev && !pausada) for (let n = 1; n <= 9; n++) if (G.notas[i] & 1 << n) PL.pon(m2.makeTranslation((n - 1) % 3 * .28 - .28, .187, Math.floor((n - 1) / 3) * .28 - .28).premultiply(tile).multiply(new T.Matrix4().makeScale(.34, 1, .425)), sv === n ? lin.mio : lin.lapiz, n, 1); }
        // números que vuelan del atril a su casilla
        for (let k = vuelos.length - 1; k >= 0; k--) { const f = vuelos[k], p = (t - f.t) / f.d; if (p >= 1) { vuelos.splice(k, 1); continue; } const e = M.suave(p), x = mez(f.x, PX(f.i), e), z = mez(f.z, PZ(f.i), e), y = .5 + Math.sin(p * PI) * 1.9, s = mez(.62 * f.e, .62, e); pos(x, y, z, Math.sin(p * PI) * .5, 0, (1 - p) * Math.sin(p * PI) * .6, s); Ci[f.n].pon(mx, lin.mio); }
        // atril
        const E0 = tec.e, la = api.lapiz; for (let n = 1; n <= 10; n++) { const q = te[n - 1], go = n === 10, ll = !go && lleno(n); q.v += ((q.ap ? -.16 : ll ? -.13 : 0) - q.y) * 520 * dt - q.v * 26 * dt; q.y = clamp(q.y + q.v * dt, -.24, .2); const [x, z] = teclaPos(n), y = (.44 + q.y) * E0; som.pon(plano(x + .05 * E0, .33 * E0, z + .07 * E0, E0 * 1.1)); if (go) { goma.position.set(x, y + .02 * E0, z); goma.scale.setScalar(E0); continue; }
          pos(x, y, z, 0, 0, 0, E0 * .97); const til = mx.clone(); fi.pon(til, ll ? tm.copy(lin.reves).multiplyScalar(.72) : sv === n && !la ? lin.igual : lin.ficha, 0); if (dedo && dedo.jala && dedo.n === n) continue; const s = la ? .4 : .68, f = ll ? .35 : 1; if (!ll) PL.pon(m2.makeTranslation(.03, .186, .05).premultiply(til).multiply(new T.Matrix4().makeScale(s * 1.2, 1, s * 1.5)), neg, 10 + n, .45); Ci[n].pon(m2.makeTranslation(0, .175, 0).premultiply(til).multiply(new T.Matrix4().makeScale(s, s * (ll ? .2 : 1), s)), ll ? tm.copy(lin.reves).multiplyScalar(.5) : la ? lin.lapiz : lin.mio);
          const fa = 9 - val.filter((v, i) => v === n && v === G.sol[i]).length; if (!ll && fa > 0) PL.pon(m2.makeTranslation(.33, .187, .31).premultiply(til).multiply(new T.Matrix4().makeScale(.25, 1, .31)), lin.lapiz, fa, .8); }
        if (dedo && dedo.jala && dedo.cx != null) { const [x, z] = suelo(dedo.cx, dedo.cy, 1.3); pos(x, 1.3, z, .15, 0, Math.sin(t * 6) * .08, .95); Ci[dedo.n].pon(mx, lin.mio); } }
      // vapor del café
      if (fino && !quedo && Me.cosas.jarro.visible) { const j = Me.cosas.jarro, e = j.scale.x; if (t > sigV) { sigV = t + .34; va.nueva({ x: j.position.x + (Math.random() - .5) * .5 * e, y: 1.7 * e, z: j.position.z + (Math.random() - .5) * .4 * e, vx: .1, vy: .75, vz: -.12, k: TP.humo, s: .5 * e, s1: 1.7 * e, r: Math.random() * 6, vr: .5, vida: 2.8, c: '#FFF8EE', a: .2, ad: .3, sube: .3 }); } }
      fi.fin(); for (let n = 1; n <= 9; n++) Ci[n].fin(); PL.fin(); som.fin(); luz.paso(dt); va.paso(dt); conf.paso(dt); mig.paso(dt);
    }
    M.sudoku = { _J: J, _V: V, _api: api, _c: c, pausa, elegir, px: i => J.px(PX(i), .4, PZ(i)), tecla: n => J.px(teclaPos(n)[0], .5 * tec.e, teclaPos(n)[1]) }; await carga(1); J.andar();
    return { V, cerrar: () => { A.cerrar(); J.cerrar(); }, atras: () => { const f = J.capas.lastElementChild; if (f && !f.ido && f.sigue) { f.sigue(); return true; } return false; } };
  };
})();

window.S80M3.css = "@font-face{font-family:'Lilita One';src:url(f_lilitaone.woff2) format('woff2');font-display:swap}\n@font-face{font-family:'Baloo 2';src:url(f_baloo2.woff2) format('woff2');font-weight:600 800;font-display:swap}\n@font-face{font-family:'Russo One';src:url(f_russoone.woff2) format('woff2');font-display:swap}\n.j3{position:fixed;left:0;top:0;width:100%;height:max(100%,min(100lvh,calc(100% + env(safe-area-inset-top,0px))));z-index:80;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;color:#fff;font:700 15px/1.25 'Baloo 2',system-ui,sans-serif;transition:opacity .2s}\n.j3-sale{opacity:0;pointer-events:none}\n.j3,.j3 *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}\n.j3 button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;touch-action:pan-x pan-y}\n.j3 p,.j3 h3,.j3 ul{margin:0}\n.j3-cv{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}\n.j3-hud{position:absolute;inset:0;padding:calc(env(safe-area-inset-top,0px) + 15px) calc(env(safe-area-inset-right,0px) + 8px) calc(env(safe-area-inset-bottom,0px) + 4px) calc(env(safe-area-inset-left,0px) + 8px);pointer-events:none}\n.j3-hud button{pointer-events:auto}\n.j3-letras,.j3-capas{position:absolute;inset:0;pointer-events:none}\n.j3-letras{overflow:hidden;z-index:2}\n.j3-capas{z-index:3}\n.j3-l{position:absolute;white-space:nowrap;transform:translate(-50%,-50%);animation:j3Sube 1s ease-out both}\n.j3-l span{display:block}\n@keyframes j3Sube{0%{opacity:0;transform:translate(-50%,-30%) scale(.4)}16%{opacity:1;transform:translate(-50%,-55%) scale(1.16)}28%{transform:translate(-50%,-58%) scale(1)}72%{opacity:1}100%{opacity:0;transform:translate(-50%,-150%) scale(.96)}}\n.j3-rueda{overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;overscroll-behavior:contain;scrollbar-width:none}\n.j3-rueda::-webkit-scrollbar{display:none}\n/* ventanas y botones con volumen */\n.j3-capa{position:absolute;inset:0;isolation:isolate;display:flex;align-items:center;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 34px) 12px calc(env(safe-area-inset-bottom,0px) + 14px);background:rgba(12,10,52,.58);opacity:0;transition:opacity .22s;pointer-events:auto}\n.j3-capa.clara{background:rgba(12,10,52,.3)}\n.j3-capa.ver{opacity:1}\n.j3-capa>*{transform:translateY(24px) scale(.86);transition:transform .34s cubic-bezier(.2,1.5,.4,1)}\n.j3-capa.ver>*{transform:none}\n.j3-caja{position:relative;width:min(100%,384px);max-height:100%;display:flex;flex-direction:column;padding:40px 18px 18px;border-radius:30px;border:5px solid #FFB81C;background:radial-gradient(120% 70% at 50% 0,#FFFDF4,#FFEFC9 60%,#FFDFA0);box-shadow:inset 0 0 0 3px #FFF6DC,0 7px 0 #B86E00,0 24px 50px rgba(0,0,0,.5);color:#5B2C06;text-align:center}\n.j3-cinta{position:absolute;left:50%;top:-29px;transform:translateX(-50%);min-width:74%;max-width:106%;padding:8px 26px 11px;font:400 25px/1.1 'Lilita One','Baloo 2',sans-serif;color:#fff;text-shadow:0 2px 0 rgba(90,0,20,.55);white-space:nowrap;border-radius:14px;background:linear-gradient(#FF5C73,#E3173A 55%,#C00E2E);border:3px solid #FFE3A0;box-shadow:inset 0 3px 0 rgba(255,255,255,.35),0 5px 0 #8A0A22,0 10px 16px rgba(0,0,0,.3)}\n.j3-x{position:absolute!important;right:-9px;top:-13px;width:44px;height:44px;border-radius:50%;font-size:19px!important;color:#fff!important;background:linear-gradient(#FF7B8B,#DB1638)!important;border:3px solid #fff!important;box-shadow:0 4px 0 #8A0A22,0 8px 12px rgba(0,0,0,.3);z-index:2}\n.j3-par{display:flex;gap:10px}.j3-par>*{flex:1 1 0}\n.j3-bts{display:flex;flex-direction:column;gap:12px;margin-top:14px}\n.j3-bt{position:relative;display:flex;align-items:center;justify-content:center;gap:9px;min-height:52px;padding:8px 16px 10px!important;border-radius:19px;font:400 19px/1.1 'Lilita One','Baloo 2',sans-serif!important;color:#fff!important;text-shadow:0 2px 2px rgba(0,30,0,.4);transition:transform .08s,box-shadow .08s}\n.j3-bt::before,.j3-b::before{content:'';position:absolute;left:8%;right:8%;top:4px;height:36%;border-radius:14px;background:linear-gradient(rgba(255,255,255,.55),rgba(255,255,255,.06));pointer-events:none}\n.j3-bt.ver{background:linear-gradient(#9BE93D,#4DB81B 60%,#3C9C12)!important;box-shadow:inset 0 0 0 2px rgba(255,255,255,.35),0 6px 0 #276B0A,0 12px 16px rgba(0,0,0,.25)}\n.j3-bt.az{background:linear-gradient(#5CC4FF,#1E86F0 60%,#1469CC)!important;box-shadow:inset 0 0 0 2px rgba(255,255,255,.35),0 6px 0 #0B4590,0 12px 16px rgba(0,0,0,.25)}\n.j3-bt.ro{background:linear-gradient(#FF8A8A,#E5233F 60%,#C3122E)!important;box-shadow:inset 0 0 0 2px rgba(255,255,255,.35),0 6px 0 #7E0A1E,0 12px 16px rgba(0,0,0,.25)}\n.j3-bt:active{transform:translateY(5px);box-shadow:inset 0 0 0 2px rgba(255,255,255,.3),0 1px 0 rgba(0,0,0,.5)}\n.j3-b{position:relative;flex:none;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;color:#fff!important;background:linear-gradient(#6CD0FF,#1E86F0 58%,#1467C8)!important;border:3px solid #fff!important;box-shadow:0 4px 0 #0B4590,0 9px 14px rgba(0,20,70,.35);transition:transform .08s,box-shadow .08s}\n.j3-b svg{position:relative;filter:drop-shadow(0 2px 0 rgba(0,30,90,.45))}\n.j3-b:active{transform:translateY(4px);box-shadow:0 0 0 #0B4590,0 3px 6px rgba(0,20,70,.35)}\n.j3-cal{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;margin-top:16px;font-size:13px}\n.j3-cal span{width:100%;opacity:.75}\n.j3-cal button{padding:5px 11px!important;border-radius:99px;background:rgba(91,44,6,.1)!important}\n.j3-cal .on{background:#5B2C06!important;color:#fff!important}\n/* ===== Rintin Blast ===== */\n.j3-rb .j3-hud>*{transition:transform .5s cubic-bezier(.2,1.3,.4,1),opacity .35s}\n.j3-hud.fuera .rb-arr,.j3-hud.fuera .rb-pan{transform:translateY(-260px)}\n.j3-hud.fuera .rb-abajo{opacity:0}\n.rb-arr{display:flex;align-items:center;justify-content:space-between;gap:8px}\n.rb-logo{height:clamp(40px,7.2vh,64px);min-width:0;object-fit:contain;filter:drop-shadow(0 4px 5px rgba(0,20,80,.4))}\n.rb-pan{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 92px minmax(0,1fr);align-items:stretch;margin:9px auto 0;max-width:520px;height:72px;border-radius:24px;border:3px solid #FFD55A;background:linear-gradient(#9A52FF,#6A25D8 55%,#5317B8);box-shadow:inset 0 3px 0 rgba(255,255,255,.35),inset 0 -5px 0 rgba(0,0,0,.18),0 4px 0 #A86400,0 11px 18px rgba(20,0,70,.38)}\n.rb-obj,.rb-pts{min-width:0;padding:5px 8px 6px;height:66px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center}\n.rb-pan small{font-size:12.5px;line-height:1.1;color:#FFE9A8;white-space:nowrap;text-shadow:0 1px 2px rgba(40,0,90,.6)}\n.rb-metas{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;width:100%}\n.rb-meta{position:relative;display:flex;align-items:center;height:42px}\n.rb-meta img{width:38px;height:38px;display:block;filter:drop-shadow(0 2px 2px rgba(30,0,70,.55))}\n.rb-meta b{position:relative;z-index:1;font:400 20px/1 'Lilita One',sans-serif;margin-left:-10px;margin-top:17px;color:#fff;-webkit-text-stroke:4px #43108F;paint-order:stroke fill;text-shadow:0 2px 0 #43108F}\n.rb-metas.tres{gap:9px}.rb-metas.tres .rb-meta{flex-direction:column;height:46px}.rb-metas.tres .rb-meta img{width:32px;height:32px}.rb-metas.tres .rb-meta b{font-size:16px;margin:-5px 0 0}\n.rb-meta.ok b{color:#9CFF5C}\n.rb-meta.pts{flex-direction:column;justify-content:center}.rb-meta.pts b{margin:0;font-size:22px}.rb-meta.pts small{font-size:11px}\n.rb-meta.toma{animation:rbToma .34s ease-out}\n@keyframes rbToma{35%{transform:scale(1.34) rotate(-6deg)}}\n.rb-mov{position:relative;width:92px;height:92px;margin:-13px 0 0;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle at 38% 28%,#fff,#F3EDFF 45%,#CDBBF5);border:5px solid #FFC93A;box-shadow:inset 0 -6px 9px rgba(90,40,190,.28),0 4px 0 #A86400,0 10px 16px rgba(20,0,70,.4);color:#4C14A4}\n.rb-mov b{font:400 40px/.92 'Lilita One',sans-serif;letter-spacing:-.5px}\n.rb-mov small{font-size:10.5px;color:#6A3BC0;text-shadow:none}\n.rb-mov.baja b{animation:rbToma .3s}\n.rb-mov.pocos{background:radial-gradient(circle at 38% 28%,#fff,#FFE0E0 45%,#FF9AA4);color:#C4102F;animation:rbLate .8s ease-in-out infinite}.rb-mov.pocos small{color:#B4102A}\n@keyframes rbLate{50%{transform:scale(1.07)}}\n.rb-num{font:400 21px/1 'Lilita One',sans-serif;text-shadow:0 2px 0 rgba(50,0,110,.7)}\n.rb-bar{position:relative;width:calc(100% - 10px);height:11px;margin-bottom:5px;border-radius:9px;background:#34107A;box-shadow:inset 0 2px 3px rgba(0,0,0,.5),0 1px 0 rgba(255,255,255,.25)}\n.rb-bar i{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:9px;background:linear-gradient(#FFF29A,#FFC21A 50%,#FF9A00);box-shadow:inset 0 1px 0 rgba(255,255,255,.7)}\n.rb-bar em{position:absolute;top:50%;transform:translate(-50%,-54%);font:normal 17px/1 system-ui;color:#8C70C8;text-shadow:0 1px 0 #34107A}\n.rb-bar em.on{color:#FFE95A;text-shadow:0 0 7px #FFB800,0 1px 0 #A05A00;animation:rbToma .5s}\n.rb-abajo{position:absolute;left:0;right:0;top:var(--rb-base,70%);bottom:calc(env(safe-area-inset-bottom,0px) + 2px)}\n.rb-pay{position:absolute;left:4px;bottom:0;height:min(114%,268px);aspect-ratio:250/398;filter:drop-shadow(0 6px 5px rgba(0,40,0,.28))}\n.rb-globo{position:absolute;left:calc(min(114%,268px)*.1 + 128px);right:12px;bottom:46%;display:flex;opacity:0;transform:scale(.5) translateX(-30px);transform-origin:0 80%;transition:opacity .2s,transform .32s cubic-bezier(.2,1.6,.4,1)}\n.rb-globo.ver{opacity:1;transform:none}\n.rb-globo span{position:relative;padding:9px 15px 10px;border-radius:20px;background:#fff;color:#4C14A4;font-weight:800;font-size:15.5px;line-height:1.2;box-shadow:0 4px 0 #C9B7F2,0 9px 16px rgba(0,30,0,.28);text-wrap:balance}\n.rb-globo span::before{content:'';position:absolute;left:-13px;bottom:13px;border:9px solid transparent;border-right-color:#fff;border-left:0;border-width:7px 15px 9px 0}\n.rb-l{font:400 clamp(19px,var(--rb-t,5.2vw),25px)/1 'Lilita One',sans-serif;color:#FFE95A;-webkit-text-stroke:6px #5A159E;paint-order:stroke fill;filter:drop-shadow(0 3px 0 rgba(60,0,110,.55))}\n.rb-l.me{font-size:clamp(20px,5.8vw,28px);color:#fff}\n.rb-l.gr{font-size:clamp(25px,7.4vw,42px);color:#fff}\n.rb-l.elogio{font-size:clamp(38px,11.5vw,66px);-webkit-text-stroke-width:10px}\n.rb-l.elogio span{background:linear-gradient(#FFFBD0,#FFD21F 48%,#FF8A00);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-stroke:0;filter:drop-shadow(0 2px 0 #7A1FC0) drop-shadow(0 -2px 0 #7A1FC0) drop-shadow(2px 0 0 #7A1FC0) drop-shadow(-2px 0 0 #7A1FC0) drop-shadow(0 4px 0 #43108F)}\n.rb-l.elogio.c4 span{background-image:linear-gradient(#E6FFD0,#6BEA3A 48%,#12A53A)}.rb-l.elogio.c5 span{background-image:linear-gradient(#FFE0F4,#FF5FB4 48%,#E0127E)}\n.rb-vu{position:absolute;left:0;top:0;will-change:transform;filter:drop-shadow(0 5px 5px rgba(0,0,40,.4))}\n.rb-cartel{position:absolute;transform:translate(-50%,-50%);width:min(86vw,400px);padding:18px 16px 20px;border-radius:30px;text-align:center;border:4px solid #FFD55A;background:linear-gradient(#9A52FF,#5A1BC6);box-shadow:inset 0 3px 0 rgba(255,255,255,.4),0 6px 0 #A86400,0 24px 40px rgba(20,0,70,.55);animation:rbCartel .55s cubic-bezier(.2,1.5,.4,1) both;transition:transform .4s cubic-bezier(.6,-.3,.8,.6),opacity .35s .05s!important}\n.rb-cartel.ido{transform:translate(-50%,-420%) scale(.4);opacity:0}\n@keyframes rbCartel{0%{transform:translate(-50%,60vh) scale(.6)}}\n.rb-cartel small{display:block;font-size:17px;color:#FFE9A8}\n.rb-cartel b{display:block;font:400 31px/1.1 'Lilita One',sans-serif;text-shadow:0 3px 0 #3A0C88}\n.rb-cartel div{display:flex;justify-content:center;gap:16px;margin-top:9px}\n.rb-cartel span{display:flex;align-items:center;gap:3px;font:400 29px/1 'Lilita One',sans-serif;text-shadow:0 3px 0 #3A0C88}\n.rb-cartel img{width:58px;height:58px;filter:drop-shadow(0 4px 4px rgba(20,0,60,.5))}\n.rb-cartel em{display:block;margin-top:8px;font-style:normal;color:#B9FF7A}\n.rb-fin{padding-top:30px}\n.rb-fin-pj{height:min(25vh,200px);margin:-4px auto 0;display:block;object-fit:contain;filter:drop-shadow(0 6px 5px rgba(90,40,0,.3))}\n.rb-est3{display:flex;justify-content:center;gap:4px;margin:8px 0 -2px;position:relative;z-index:1}\n.rb-est3 i{font:normal 60px/1 system-ui;color:#D9C29A;text-shadow:0 2px 0 #fff}\n.rb-est3 i:nth-child(2){font-size:76px;margin-top:-16px}\n.rb-est3 i.on{color:#FFC21A;text-shadow:0 3px 0 #C47A00,0 0 16px rgba(255,200,0,.7);animation:rbEst .6s cubic-bezier(.2,1.7,.4,1) both}\n@keyframes rbEst{0%{transform:scale(3.6) rotate(-120deg);opacity:0}60%{opacity:1}}\n.rb-fin-n{font-size:16px}\n.rb-fin-p{font:400 38px/1 'Lilita One',sans-serif;color:#D2143A}.rb-fin-p small{display:block;font:700 15px/1.3 'Baloo 2',sans-serif;color:#7A4A14}\n.rb-fin-t{font-size:17px;margin-top:6px!important}\n.rb-nota{font-size:13.5px;margin-top:12px!important}\n.rb-tog{display:flex;justify-content:center;gap:16px}\n.rb-tog button{display:flex;flex-direction:column;align-items:center;gap:2px;width:92px;padding:9px 0 7px!important;border-radius:20px;background:#CDB98F!important;color:#fff!important;box-shadow:0 5px 0 #98825A;font-size:13.5px}\n.rb-tog button.on{background:linear-gradient(#C177FF,#8433E6)!important;box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 5px 0 #4F149E}\n.rb-reglas{padding-left:0;padding-right:0;padding-bottom:0;overflow:visible;height:100%}\n.rb-rg{text-align:left;padding:2px 18px 26px;font-size:15px;line-height:1.35;font-weight:600;flex:1;min-height:0}\n.rb-rg h3{margin:20px 0 8px;font:400 21px/1.1 'Lilita One',sans-serif;color:#C4102F}\n.rb-rg p,.rb-rg li{margin-bottom:6px!important}.rb-rg ul{padding-left:18px}\n.rb-rg-f{display:flex;gap:10px;align-items:center;padding:8px;border-radius:18px;background:rgba(255,255,255,.66);margin-bottom:8px;box-shadow:0 2px 0 rgba(170,110,0,.25)}\n.rb-rg-f img{width:62px;height:62px;flex:none}.rb-rg-f.ch img{width:48px;height:48px}\n.rb-rg-f b{font-weight:800;font-size:16.5px}.rb-rg-f em{display:inline-block;margin-left:6px;padding:0 8px;border-radius:9px;background:#7A2BD6;color:#fff;font-style:normal;font-size:12.5px;font-weight:700}\n.rb-rg-f p{margin:1px 0 0!important}\n.rb-rg-av{display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:8px;margin-bottom:10px}\n.rb-rg-av div{padding:8px;border-radius:18px;background:rgba(255,255,255,.66);text-align:center;box-shadow:0 2px 0 rgba(170,110,0,.25);font-size:13.5px}\n.rb-rg-av img{width:44px;height:44px}.rb-rg-av span{display:flex;align-items:center;justify-content:center}.rb-rg-av i{font:400 20px/1 'Lilita One',sans-serif;color:#C4102F}\n.rb-rg-av b{font-weight:800;font-size:14.5px}.rb-rg-av p{margin:0!important}\n/* camino de niveles */\n.j3-capa.entera{padding:0;background:#1B7FE3}\n.rb-mapa{width:100%;height:100%;display:flex;flex-direction:column;background:linear-gradient(#1B7FE3,#6CC6F8 30%,#CDEFFF 46%,#8EDB5A 46.2%,#4DB42E)}\n.j3-capa.entera>*{transform:none;border-radius:0}\n.rb-mapa-cab{position:relative;z-index:2;flex:none;padding:calc(env(safe-area-inset-top,0px) + 12px) 64px 12px;text-align:center;background:linear-gradient(#1B7FE3,#1B7FE3 80%,rgba(27,127,227,0))}\n.rb-mapa-cab b{display:block;font:400 28px/1 'Lilita One',sans-serif;text-shadow:0 3px 0 #0B4590}\n.rb-mapa-cab .j3-x{right:12px;top:calc(env(safe-area-inset-top,0px) + 12px)}\n.rb-mapa-l{flex:1;min-height:0}\n.rb-mapa-l>div{position:relative;max-width:460px;margin:0 auto}\n.rb-mapa-l svg{position:absolute;inset:0;width:100%;height:100%}\n.rb-mapa-l path{fill:none;stroke-linecap:round;vector-effect:non-scaling-stroke}\n.rb-mapa-l .b{stroke:#B9854A;stroke-width:34}.rb-mapa-l .a{stroke:#F6DFAE;stroke-width:25}\n.rb-mapa-l>div>img{position:absolute;width:44px;height:44px;transform:translate(-50%,-50%);animation:rbFlota 3s ease-in-out infinite var(--d);filter:drop-shadow(0 7px 4px rgba(0,50,0,.28))}\n@keyframes rbFlota{50%{margin-top:-9px}}\n.rb-mapa-l button{position:absolute;transform:translate(-50%,-50%);width:62px;height:62px;border-radius:50%;color:#fff!important;background:linear-gradient(#FFB54A,#FF7A00)!important;border:4px solid #fff!important;box-shadow:inset 0 4px 0 rgba(255,255,255,.4),0 6px 0 #A84A00,0 13px 14px rgba(0,50,0,.32)}\n.rb-mapa-l button.ya{background:linear-gradient(#C177FF,#8433E6)!important;box-shadow:inset 0 4px 0 rgba(255,255,255,.4),0 6px 0 #4F149E,0 13px 14px rgba(0,50,0,.32)}\n.rb-mapa-l button.cer{background:linear-gradient(#C9D2DE,#8F9CAE)!important;box-shadow:inset 0 4px 0 rgba(255,255,255,.4),0 6px 0 #5C6878,0 13px 14px rgba(0,50,0,.25)}\n.rb-mapa-l button b{display:block;font:400 23px/1 'Lilita One',sans-serif;text-shadow:0 2px 0 rgba(0,0,0,.3)}.rb-mapa-l button.cer b{font-size:17px}\n.rb-mapa-l button small{position:absolute;left:50%;bottom:-17px;transform:translateX(-50%);display:flex;font-size:17px;line-height:1}\n.rb-mapa-l small i{font-style:normal;color:#4E6B2E;text-shadow:0 1px 0 rgba(255,255,255,.4)}.rb-mapa-l small i.on{color:#FFD21F;text-shadow:0 1px 0 #9A5600,0 0 5px #fff}\n.rb-mapa-l button.aqui{animation:rbAqui 1s ease-in-out infinite;background:linear-gradient(#9BE93D,#3C9C12)!important;box-shadow:inset 0 4px 0 rgba(255,255,255,.4),0 6px 0 #276B0A,0 0 0 9px rgba(255,255,255,.4),0 13px 14px rgba(0,50,0,.32)}\n@keyframes rbAqui{50%{transform:translate(-50%,-50%) scale(1.08)}}\n.rb-mapa-l button.aqui{z-index:2}.rb-mapa-l button .yo{position:absolute;right:calc(100% + 7px);bottom:-8px;height:98px;max-width:none;filter:drop-shadow(0 5px 4px rgba(0,40,0,.3))}.rb-mapa-l button .yo.de{right:auto;left:calc(100% + 7px)}\n/* pantalla acostada, tableta y computadora */\n.j3-ancho .rb-arr{width:clamp(210px,27vw,330px)}\n.j3-ancho .rb-pan{width:clamp(210px,27vw,330px);margin:12px 0 0;height:auto;grid-template-columns:84px minmax(0,1fr);padding:10px 8px;row-gap:8px}\n.j3-ancho .rb-mov{grid-row:1;grid-column:1;margin:0;width:84px;height:84px}.j3-ancho .rb-obj{grid-row:1;grid-column:2;padding:0 2px}.j3-ancho .rb-pts{grid-column:1/3;gap:5px;padding:0 6px 4px}\n.j3-ancho .rb-abajo{top:auto;height:calc(100% - 250px);width:clamp(210px,27vw,330px);left:env(safe-area-inset-left,0px)}\n.j3-ancho .rb-pay{left:50%;transform:translateX(-50%);height:min(106%,430px)}\n.j3-ancho .rb-globo{left:70%;right:auto;bottom:62%;width:170px}\n.j3-ancho.j3-baja .rb-globo{display:none}\n.j3-ancho.j3-baja .rb-logo{height:42px}\n.j3-ancho .j3-capa:not(.entera)>.j3-caja{width:min(92%,520px)}\n.j3-ancho.j3-baja .j3-caja{overflow:visible;max-height:calc(100% + 10px);padding-top:28px}\n.j3-ancho.j3-baja .j3-bts{flex-flow:row wrap;gap:10px}.j3-ancho.j3-baja .j3-bt{flex:1 1 40%;min-height:44px;font-size:16px!important}.j3-ancho.j3-baja .j3-par{flex:1 1 52%;gap:8px}.j3-ancho.j3-baja .j3-par .j3-bt{flex:1 1 0;white-space:nowrap;font-size:13.5px!important;padding-left:4px!important;padding-right:4px!important}.j3-ancho.j3-baja .j3-bts>.ver:first-child:has(+.j3-par){flex:1 1 38%}\n.j3-ancho.j3-baja .rb-fin-pj{display:none}\n@media (min-width:700px){.j3:not(.j3-baja) .j3-b{width:60px;height:60px}.j3:not(.j3-baja) .j3-b svg{width:31px;height:31px}.j3:not(.j3-baja) .rb-logo{height:82px}.j3:not(.j3-baja) .rb-metas.tres .rb-meta{height:66px}.j3:not(.j3-baja) .rb-metas.tres .rb-meta img{width:46px;height:46px}.j3:not(.j3-baja) .rb-meta img{width:56px;height:56px}.j3:not(.j3-baja) .rb-meta{height:62px}.j3:not(.j3-baja) .rb-meta b{font-size:26px}.j3:not(.j3-baja) .rb-meta.pts b{font-size:33px}.j3:not(.j3-baja) .rb-pan small{font-size:17px}.j3:not(.j3-baja) .rb-meta.pts small,.j3:not(.j3-baja) .rb-mov small{font-size:14.5px}.j3:not(.j3-baja) .rb-num{font-size:31px}.j3:not(.j3-baja) .rb-bar{height:16px}.j3:not(.j3-baja) .rb-bar em{font-size:25px}.j3:not(.j3-baja) .rb-globo span{font-size:20px;padding:13px 20px 14px}\n.j3:not(.j3-ancho) .rb-pan{max-width:700px;height:106px;border-radius:32px;grid-template-columns:minmax(0,1fr) 132px minmax(0,1fr)}.j3:not(.j3-ancho) .rb-obj,.j3:not(.j3-ancho) .rb-pts{height:98px;padding:8px 14px 9px}.j3:not(.j3-ancho) .rb-mov{width:132px;height:132px}.j3:not(.j3-ancho) .rb-mov b{font-size:60px}\n.j3-ancho:not(.j3-baja) .rb-pan{grid-template-columns:118px minmax(0,1fr);padding:14px 12px}.j3-ancho:not(.j3-baja) .rb-mov{width:118px;height:118px}.j3-ancho:not(.j3-baja) .rb-mov b{font-size:54px}.j3-ancho:not(.j3-baja) .rb-obj{height:112px}.j3-ancho:not(.j3-baja) .rb-pts{height:96px}.j3-ancho:not(.j3-baja) .rb-abajo{height:calc(100% - 380px)}}\n/* tableta parada: el marcador va en el mismo renglón que los botones y el letrero pasa abajo, para que el tablero ocupe todo lo ancho */\n.rb-logo2{display:none}\n@media (min-width:700px) and (min-height:760px){.j3 .j3-capa:not(.entera)>.j3-caja{zoom:1.28}}\n@media (min-width:700px){.j3-rb:not(.j3-ancho):not(.j3-baja) .rb-arr{height:106px}.j3-rb:not(.j3-ancho):not(.j3-baja) .rb-arr .rb-logo{display:none}.j3-rb:not(.j3-ancho):not(.j3-baja) .rb-pan{margin:-106px 78px 0;max-width:none}.j3-rb:not(.j3-ancho):not(.j3-baja) .rb-logo2{display:block;position:absolute;right:16px;bottom:8px;height:min(78%,128px);filter:drop-shadow(0 5px 6px rgba(0,30,20,.45))}.j3-rb:not(.j3-ancho):not(.j3-baja) .rb-globo{right:232px}}\n@media (min-width:980px){.j3-rb:not(.j3-ancho):not(.j3-baja) .rb-pan{margin-left:auto;margin-right:auto;width:800px}}\n@media (max-width:359px){.rb-mov{width:80px;height:80px;margin-top:-7px}.rb-pan{grid-template-columns:minmax(0,1fr) 80px minmax(0,1fr)}.rb-meta img{width:32px;height:32px}.rb-mov b{font-size:34px}}\n@media (prefers-reduced-motion:reduce){.rb-mov.pocos,.rb-mapa-l button.aqui,.rb-mapa-l>div>img{animation:none}}\n/* ===== Estiba ===== */\n.es-arr{display:flex;align-items:center;gap:7px;height:66px}\n.es-p{position:relative;height:66px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;border-radius:15px;border:2px solid #6E84AC;background:linear-gradient(#34476C,#17213A 70%);box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 4px 0 #0B1222,0 9px 14px rgba(0,12,45,.35);text-shadow:0 2px 0 rgba(0,0,0,.45)}\n.es-p small{font-size:11.5px;line-height:1;color:#A9CBFF}\n.es-p b{font:400 22px/1 'Russo One',sans-serif}\n.es-p em{font-style:normal;font-size:11px;line-height:1.05;color:#FFDA7A;white-space:nowrap}\n.es-niv{width:66px;padding-bottom:9px}\n.es-niv i{position:absolute;left:7px;right:7px;bottom:5px;height:6px;border-radius:4px;background:#0A1022;box-shadow:inset 0 1px 2px #000;overflow:hidden}\n.es-niv u{display:block;height:100%;width:0;border-radius:4px;background:linear-gradient(#FFE88A,#FFB100);transition:width .35s}\n.es-pts{flex:1;min-width:0}\n.es-pts b{font-size:clamp(20px,6.6vw,31px);letter-spacing:-.3px}.j3 .es-pts b.largo{font-size:clamp(17px,4.9vw,24px)}\n.es-sig{width:88px;justify-content:flex-start;padding-top:5px;background:none}\n.j3-es .j3-hud,.j3-rb .j3-hud{isolation:isolate}\n.j3-rb .j3-hud::before{content:'';position:absolute;left:0;right:0;top:0;height:calc(env(safe-area-inset-top,0px) + 62px);background:linear-gradient(#1B7FE3 24%,rgba(27,127,227,.62) 50%,rgba(27,127,227,0));z-index:-1}.j3-ancho.j3-rb .j3-hud::before{height:calc(env(safe-area-inset-top,0px) + 30px);background:linear-gradient(#1B7FE3,rgba(27,127,227,0))}\n.j3-es .j3-hud::before{content:'';position:absolute;left:0;right:0;top:0;height:calc(env(safe-area-inset-top,0px) + 84px);background:linear-gradient(var(--fr,#2487E6) 18%,transparent);z-index:-1}\n.es-ctl{position:absolute;left:calc(env(safe-area-inset-left,0px) + 10px);right:calc(env(safe-area-inset-right,0px) + 10px);bottom:calc(env(safe-area-inset-bottom,0px) + 14px);display:flex;justify-content:space-between;align-items:flex-end;gap:8px}\n.es-ctl>div{display:flex;align-items:flex-end;gap:clamp(6px,1.9vw,12px)}\n.es-ctl button{--c1:#6CC4FF;--c2:#1E7FE6;--c3:#0C458F;width:clamp(54px,15.4vw,72px);aspect-ratio:1;border-radius:21px;display:grid;place-items:center;color:#fff!important;background:linear-gradient(var(--c1),var(--c2) 62%)!important;box-shadow:inset 0 2px 0 rgba(255,255,255,.5),inset 0 0 0 2px rgba(255,255,255,.16),0 6px 0 var(--c3),0 13px 16px rgba(0,10,40,.35);transition:transform .06s,box-shadow .06s;touch-action:none!important}\n.es-ctl svg{filter:drop-shadow(0 2px 0 rgba(0,20,70,.45));pointer-events:none}\n.es-ctl .sec{--c1:#FFAE5C;--c2:#F26A0A;--c3:#8E3800}\n.es-ctl .pri{--c1:#FF8087;--c2:#E01A36;--c3:#7E0A1E;width:clamp(68px,20vw,92px);border-radius:50%}\n.es-ctl .pri svg{width:44%;height:44%}\n.es-ctl .ap,.es-ctl button:active{transform:translateY(5px);box-shadow:inset 0 2px 0 rgba(255,255,255,.4),inset 0 0 0 2px rgba(255,255,255,.16),0 1px 0 var(--c3),0 4px 6px rgba(0,10,40,.35)}\n.es-l{font:400 30px/1 'Russo One',sans-serif;color:#fff;-webkit-text-stroke:7px #0F2350;paint-order:stroke fill;filter:drop-shadow(0 3px 0 rgba(5,14,40,.6))}\n.es-l.me{font-size:clamp(34px,10vw,52px);color:#FFE45A}\n.es-l.gr{font-size:clamp(46px,14.5vw,84px);color:#FFD21F;-webkit-text-stroke-width:11px;-webkit-text-stroke-color:#A30F22}\n.es-l.niv{font-size:clamp(38px,11.5vw,64px);color:#8DF25A}\n.es-caja{border-color:#FFBE1A;background:radial-gradient(120% 70% at 50% 0,#3B5077,#1B2740 70%);box-shadow:inset 0 0 0 3px rgba(255,255,255,.1),0 7px 0 #8A5B00,0 24px 50px rgba(0,0,0,.55);color:#E4EEFF;padding-top:42px}\n.es-caja .j3-cinta{font-family:'Russo One',sans-serif;font-size:23px;color:#1B2130;text-shadow:0 1px 0 rgba(255,255,255,.45);background:linear-gradient(#FFDD5C,#FFB812 60%,#F09A00);border-color:#fff;box-shadow:inset 0 3px 0 rgba(255,255,255,.5),0 5px 0 #8A5B00,0 10px 16px rgba(0,0,0,.35)}\n.es-caja::after{content:'';position:absolute;left:22px;right:22px;top:25px;height:7px;border-radius:4px;background:repeating-linear-gradient(-45deg,#FFC21A 0 10px,#141B2B 10px 20px);opacity:.9}\n.es-res{display:flex;gap:8px;margin-top:8px}\n.es-res span{flex:1;padding:9px 4px 7px;border-radius:15px;background:rgba(6,12,28,.5);box-shadow:inset 0 2px 3px rgba(0,0,0,.4);font-size:13px;line-height:1.1;color:#A9CBFF}\n.es-res b{display:block;font:400 21px/1.1 'Russo One',sans-serif;color:#fff}\n.es-tot{font:400 46px/1 'Russo One',sans-serif;color:#FFD84A;text-shadow:0 3px 0 #6B3E00;margin:6px 0 4px!important}\n.es-tot small{display:block;font:700 15px/1.2 'Baloo 2',sans-serif;color:#A9CBFF;text-shadow:none}\n.es-tip{font-size:13.5px;line-height:1.3;margin-top:17px!important;color:#BFD3F5}\n.es-caja .j3-bt{font-family:'Russo One',sans-serif!important;font-size:17px!important}\n.es-caja .j3-par .j3-bt{font-size:14.5px!important;padding-left:8px!important;padding-right:8px!important}\n.es-caja .j3-cal button{background:rgba(255,255,255,.13)!important}.es-caja .j3-cal .on{background:#FFC21A!important;color:#1B2130!important}\n.j3-ancho.j3-es .j3-hud::before{height:calc(env(safe-area-inset-top,0px) + 46px)}\n.j3-ancho .es-arr{position:static;height:0;display:block}\n.j3-ancho .es-arr>*{position:absolute}\n.j3-ancho .es-arr [data-x=sal]{left:calc(env(safe-area-inset-left,0px) + 12px);top:calc(env(safe-area-inset-top,0px) + 16px)}\n.j3-ancho .es-arr [data-x=pausa]{right:calc(env(safe-area-inset-right,0px) + 12px);top:calc(env(safe-area-inset-top,0px) + 16px)}\n.j3-ancho .es-pts{left:calc(env(safe-area-inset-left,0px) + 68px);top:calc(env(safe-area-inset-top,0px) + 16px);width:130px}.j3-ancho .es-pts b{font-size:25px}\n.j3-ancho .es-niv{left:calc(env(safe-area-inset-left,0px) + 68px);top:calc(env(safe-area-inset-top,0px) + 92px);width:130px}\n.j3-ancho .es-sig{right:calc(env(safe-area-inset-right,0px) + 68px);top:calc(env(safe-area-inset-top,0px) + 16px);width:112px;height:86px}\n.j3-ancho .es-ctl button{width:58px}.j3-ancho .es-ctl .pri{width:80px}\n@media (min-width:700px) and (min-height:620px){.es-arr{height:88px;gap:12px;max-width:640px;margin:0 auto}.es-p{height:88px;border-radius:20px}.es-p small{font-size:15px}.es-p b{font-size:31px}.es-p em{font-size:14px}.es-pts b{font-size:42px}.es-niv{width:104px;padding-bottom:12px}.es-niv i{height:8px;bottom:7px}.es-sig{width:128px}.es-ctl button{width:92px;border-radius:26px}.es-ctl .pri{width:118px}.es-ctl{left:5vw;right:5vw;bottom:calc(env(safe-area-inset-bottom,0px) + 26px)}\n  .j3-ancho .es-pts{width:190px}.j3-ancho .es-niv{width:190px;top:calc(env(safe-area-inset-top,0px) + 118px)}.j3-ancho .es-sig{width:170px;height:122px}.j3-ancho .es-ctl{left:28px;right:28px}.j3-ancho .es-ctl button{width:74px}.j3-ancho .es-ctl .pri{width:100px}}\n@media (max-width:379px){.es-arr{gap:5px}.es-niv{width:58px}.es-sig{width:76px}.es-p em{font-size:10.5px}.es-pts b{font-size:22px}}\n@media (max-width:345px){.es-arr{gap:4px}.es-arr .j3-b{width:40px;height:40px}.es-niv{width:52px}.es-sig{width:62px}.es-pts b{font-size:19px}.j3 .es-pts b.largo{font-size:16px}.es-pts em{font-size:9.5px;letter-spacing:-.2px}.es-ctl{gap:6px}.es-ctl>div{gap:5px}.es-ctl button{width:50px;border-radius:17px}.es-ctl .pri{width:62px;border-radius:50%}.rb-obj{padding-left:4px;padding-right:4px}.rb-metas.tres{gap:5px}.rb-metas.tres .rb-meta img{width:28px;height:28px}}\n@media (max-height:640px) and (orientation:portrait){.es-arr,.es-p{height:60px}.es-p small{font-size:10.5px}.es-niv b{font-size:19px}.es-niv{padding-bottom:10px;gap:0}.es-pts b{font-size:22px}.es-ctl{bottom:calc(env(safe-area-inset-bottom,0px) + 9px)}.es-ctl button{width:54px}.es-ctl .pri{width:68px}}\n/* tableta parada: el tablero ocupa todo lo alto y los datos van a los lados (--es-lado: lo que queda libre, lo mide estiba.js) */\n.j3-lados.j3-es .j3-hud::before,.j3-ancho.j3-es .j3-hud::before{height:calc(env(safe-area-inset-top,0px) + 14px)}\n.j3-lados .es-arr{position:static;height:0;display:block;max-width:none;margin:0}\n.j3-lados .es-arr>*{position:absolute}\n.j3-lados .es-arr [data-x=sal]{left:calc(env(safe-area-inset-left,0px) + 12px);top:calc(env(safe-area-inset-top,0px) + 10px)}\n.j3-lados .es-arr [data-x=pausa]{right:calc(env(safe-area-inset-right,0px) + 12px);top:calc(env(safe-area-inset-top,0px) + 10px)}\n.j3-lados .es-p{width:var(--es-lado);height:94px;border-radius:20px}\n.j3-lados .es-p small{font-size:15px}.j3-lados .es-p em{font-size:min(14px,calc(var(--es-lado)*.118))}\n.j3-lados .es-pts{left:calc(env(safe-area-inset-left,0px) + 8px);top:calc(env(safe-area-inset-top,0px) + 94px)}\n.j3-lados .es-niv{left:calc(env(safe-area-inset-left,0px) + 8px);top:calc(env(safe-area-inset-top,0px) + 202px);padding-bottom:12px}\n.j3-lados .es-sig{right:calc(env(safe-area-inset-right,0px) + 8px);top:calc(env(safe-area-inset-top,0px) + 94px);height:calc(var(--es-lado)*.84 + 14px)}\n.j3.j3-lados .es-pts b{font-size:calc(var(--es-lado)*.24)}.j3.j3-lados .es-pts b.largo{font-size:calc(var(--es-lado)*.185)}\n.j3-lados .es-ctl{left:calc(env(safe-area-inset-left,0px) + 14px);right:calc(env(safe-area-inset-right,0px) + 14px);bottom:calc(env(safe-area-inset-bottom,0px) + 12px)}\n.j3-lados .es-ctl button{width:84px;border-radius:25px}.j3-lados .es-ctl .pri{width:114px;border-radius:50%}\n/* ===== Sudoku ===== */\n.j3-sd .j3-hud{isolation:isolate}\n.j3-sd .j3-hud::before{content:'';position:absolute;left:0;right:0;top:0;height:calc(env(safe-area-inset-top,0px) + 74px);background:linear-gradient(#4A2712 20%,transparent);z-index:-1}\n.j3-sd .j3-b{background:linear-gradient(#FFE3A6,#E59B3C 58%,#C47722)!important;color:#4A2305!important;border-color:#FFF2D2!important;box-shadow:0 4px 0 #7A4310,0 9px 14px rgba(30,10,0,.4)}\n.j3-sd .j3-b svg{filter:none}\n.sd-arr{display:flex;align-items:center;justify-content:space-between;gap:10px;max-width:640px;margin:0 auto}\n.sd-p{display:grid;grid-template-columns:auto auto;column-gap:12px;align-items:center;min-width:172px;height:54px;padding:4px 18px 6px;border-radius:17px;border:2px solid #FFF2D2;background:linear-gradient(#FFEFC8,#F2C67E 70%,#E3A852);box-shadow:inset 0 2px 0 rgba(255,255,255,.7),0 4px 0 #7A4310,0 9px 14px rgba(30,10,0,.35);color:#4A2305;text-align:left}\n.sd-p small{font-weight:800;font-size:16px;line-height:1.1}\n.sd-p em{grid-row:2;grid-column:1;font-style:normal;font-size:12px;line-height:1.1;opacity:.85;white-space:nowrap}\n.sd-p b{grid-row:1/3;grid-column:2;font:400 27px/1 'Lilita One',sans-serif;font-variant-numeric:tabular-nums;text-align:right}\n.sd-her{position:absolute;left:0;right:0;display:flex;justify-content:center;gap:10px;padding:0 12px}\n.sd-her button{flex:1 1 0;max-width:160px;height:48px;display:flex;align-items:center;justify-content:center;gap:7px;border-radius:16px;font-weight:800;font-size:16px;color:#4A2305!important;border:2px solid #FFF2D2!important;background:linear-gradient(#FFF6E0,#F6DCA9)!important;box-shadow:inset 0 2px 0 #fff,0 4px 0 #8A5320,0 9px 13px rgba(30,10,0,.35);transition:transform .07s,box-shadow .07s}\n.sd-her button:active{transform:translateY(3px);box-shadow:inset 0 2px 0 #fff,0 1px 0 #8A5320,0 3px 5px rgba(30,10,0,.35)}\n.sd-her .on{color:#fff!important;background:linear-gradient(#5CB4FF,#1261D8)!important;box-shadow:inset 0 2px 0 rgba(255,255,255,.45),0 4px 0 #0A3A86,0 9px 13px rgba(30,10,0,.35)}\n.sd-her svg{flex:none}\n.sd-l{font:400 26px/1 'Lilita One',sans-serif;color:#fff;-webkit-text-stroke:6px #4A2305;paint-order:stroke fill}\n.sd-l.av{font-size:clamp(16px,4.5vw,22px);color:#FFF3C9;-webkit-text-stroke:0;padding:12px 20px;border-radius:999px;background:linear-gradient(#6B3A18,#4A2408);box-shadow:inset 0 0 0 2px #E3A65A,0 8px 20px rgba(0,0,0,.45);white-space:nowrap}\n.sd-caja{border-color:#B8702C;background:radial-gradient(120% 70% at 50% 0,#FFFDF6,#FFF2D8 60%,#F8DFB0);box-shadow:inset 0 0 0 3px #FFF8E6,0 7px 0 #6B3A10,0 24px 50px rgba(0,0,0,.5);color:#4A2305}\n.sd-caja .j3-cinta{background:linear-gradient(#4FA6FF,#1261D8 60%,#0D4CAE);border-color:#FFF2D2;text-shadow:0 2px 0 rgba(0,20,70,.5);box-shadow:inset 0 3px 0 rgba(255,255,255,.35),0 5px 0 #0A3478,0 10px 16px rgba(0,0,0,.3)}\n.sd-res{display:flex;gap:8px;margin-top:6px}\n.sd-res span{flex:1;padding:8px 4px 6px;border-radius:15px;background:rgba(184,112,44,.14);font-size:13px;line-height:1.15;font-weight:600}\n.sd-res b{display:block;font:400 21px/1.1 'Lilita One',sans-serif;color:#1261D8}\n.sd-tot{font:400 54px/1 'Lilita One',sans-serif;color:#1261D8;margin:4px 0 8px!important}\n.sd-tot small{display:block;margin-top:4px;font:800 17px/1.2 'Baloo 2',sans-serif;color:#B85A00}\n.sd-av{font-size:14.5px;font-weight:600;margin-bottom:10px!important}\n.sd-nivs{display:flex;flex-direction:column;gap:12px}\n.sd-nivs button{display:grid;grid-template-columns:1fr auto;align-items:center;text-align:left;padding:9px 16px 11px!important;border-radius:19px;color:#fff!important;text-shadow:0 1px 2px rgba(0,0,0,.35)}\n.sd-nivs b{font:400 22px/1.15 'Lilita One',sans-serif}.sd-nivs small{grid-row:2;font-size:13px;line-height:1.15}.sd-nivs em{grid-row:1/3;grid-column:2;font-style:normal;font-weight:800;font-size:14px}\n.sd-nivs .n0{background:linear-gradient(#8FE23E,#4DB81B 60%,#3C9C12)!important;box-shadow:inset 0 2px 0 rgba(255,255,255,.45),0 5px 0 #276B0A}\n.sd-nivs .n1{background:linear-gradient(#FFC94A,#F28A0C 60%,#D97200)!important;box-shadow:inset 0 2px 0 rgba(255,255,255,.45),0 5px 0 #8E4A00}\n.sd-nivs .n2{background:linear-gradient(#FF7B8B,#DE1C3E 60%,#B90F2C)!important;box-shadow:inset 0 2px 0 rgba(255,255,255,.45),0 5px 0 #73081D}\n.sd-nivs button:active{transform:translateY(4px)}\n.j3-ancho .sd-arr{display:grid;grid-template-columns:auto auto 1fr;gap:10px;width:calc(var(--sd-izq,190px) - 8px);margin:0;max-width:260px}\n.j3-ancho .sd-arr [data-x=pausa]{grid-row:1;grid-column:2}\n.j3-ancho .sd-p{grid-row:2;grid-column:1/4;min-width:0;height:60px;padding:4px 13px 6px;column-gap:6px}.j3-ancho .sd-p b{font-size:25px}\n.j3-ancho.j3-sd .j3-hud::before{height:calc(env(safe-area-inset-top,0px) + 30px);background:linear-gradient(#4A2712 45%,transparent)}\n.j3-ancho .sd-her{top:calc(env(safe-area-inset-top,0px) + 148px);right:auto;left:calc(env(safe-area-inset-left,0px) + 8px);width:min(252px,calc(var(--sd-izq,190px) - 8px));flex-direction:column;padding:0}\n.j3-ancho .sd-her button{flex:none;height:46px;max-width:none}\n@media (min-width:700px) and (min-height:620px){.sd-p{height:72px;min-width:240px;border-radius:22px;padding:6px 24px 8px}.sd-p small{font-size:21px}.sd-p em{font-size:15px}.sd-p b{font-size:38px}.sd-her button{height:62px;max-width:210px;font-size:20px;border-radius:20px}.sd-her svg{width:31px;height:31px}.j3-ancho .sd-p{height:76px;padding:6px 18px 8px}.j3-ancho .sd-p b{font-size:32px}.j3-ancho .sd-her{top:calc(env(safe-area-inset-top,0px) + 190px);gap:13px}.j3-ancho .sd-her button{height:58px}}\n";
