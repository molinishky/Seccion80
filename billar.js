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

  function abrir(caja, opts) {
    opciones = opts || {}; Red.api = opciones.api || null; intro = null; camPos.p = null; S = null; online = null;
    vista = caja; THREE = window.THREE;
    cfg = Object.assign({ n1: opciones.nombre || 'Jugador 1', n2: 'Jugador 2', taco: 'clasico', mesa: 'azul', son: true, mus: true, gan: 0, jug: 0 }, leer().cfg || {});
    if (!cfg.azul) { cfg.azul = 1; cfg.mesa = 'azul'; }   // la mesa azul es la predeterminada (una vez, también para quien ya tenía otra)
    if (!MESAS.some(m => m.id === cfg.mesa)) cfg.mesa = 'azul';   // quien tenía el paño gris (ya no existe) pasa al azul
    Audio.son = cfg.son;
    caja.innerHTML = plantilla();
    cajaCanvas = $('.bil-lienzo');
    try { iniciar3D(); } catch (e) { console.error('billar', e && e.message, e && e.stack && e.stack.split('\n')[1]); caja.innerHTML = '<div class="bil-error">Este teléfono no puede mostrar el billar en 3D.</div>'; return; }
    enlazar();
    menu();
    if (cfg.mus) { Audio.act(); Audio.musica(true); vista.addEventListener('pointerdown', () => { if (cfg.mus) Audio.musica(true); }, { once: true }); }   // la música empieza con la entrada (o al primer toque)
    if (!opciones.unir) {   // entrada con paneo
      intro = { t: 0, t0: null }; $('.bil-menu').hidden = true;
      cajaCanvas.addEventListener('pointerdown', terminarIntro, { once: true });   // tocar la pantalla lo adelanta
    }
    if (opciones.unir) setTimeout(() => panelRed(), 300);
    cancelAnimationFrame(bucle); reloj = performance.now(); bucle = requestAnimationFrame(cuadro);
  }

  function plantilla() {
    const sw = (lista, k, tipo) => lista.map(x => `<button type="button" class="bil-op${cfg[k] === x.id ? ' on' : ''}" data-${tipo}="${x.id}"><i style="background:${tipo === 'taco' ? `linear-gradient(90deg,${x.vara} 0 55%,${x.anillo} 55% 58%,${x.mango} 58% 90%,${x.puno} 90%)` : `radial-gradient(circle at 50% 45%,${x.pano},${x.pano} 55%,#2e3034 57%)`}"></i><span>${x.nombre}</span></button>`).join('');
    return `<canvas class="bil-lienzo"></canvas>
    <div class="bil-hud" hidden>
      <div class="bil-arriba"><button type="button" class="bil-btn bil-salir" aria-label="Menú del billar">☰</button>
        <div class="bil-jug" data-j="0"><b></b><span class="bil-gr"></span><div class="bil-mini"></div></div>
        <div class="bil-jug" data-j="1"><b></b><span class="bil-gr"></span><div class="bil-mini"></div></div></div>
      <div class="bil-msg"></div>
      <button type="button" class="bil-zoom" hidden></button>
      <div class="bil-cae" aria-live="polite"></div>
      <div class="bil-fuerza" aria-label="Fuerza del golpe: arrastra hacia abajo y suelta"><div class="bil-fz-txt">Fuerza</div><div class="bil-fz-barra"><i></i></div><div class="bil-fz-taco"></div></div>
      <div class="bil-der">
        <div class="bil-grados" hidden></div>
        <button type="button" class="bil-btn bil-efecto" aria-label="Efecto"><i></i></button>
        <button type="button" class="bil-btn bil-vista" aria-label="Cambiar vista">3D</button>
        <button type="button" class="bil-btn bil-fino" data-f="1" aria-label="Apuntar a la izquierda">⟲</button>
        <button type="button" class="bil-btn bil-fino" data-f="-1" aria-label="Apuntar a la derecha">⟳</button>
      </div>
    </div>
    <div class="bil-capa bil-menu" hidden>
      <div class="bil-panel bil-pmenu">
        <button type="button" class="bil-x" aria-label="Salir del billar">‹</button>
        <img src="billar_logo.webp" alt="Bola 8" class="bil-logo">
        <div class="bil-botones">
          <button type="button" class="bil-grande bil-continuar" hidden>Continuar partida</button>
          <button type="button" class="bil-grande" data-m="solo">Vs. El Jaguar</button>
          <button type="button" class="bil-grande bil-volver-red" hidden></button>
          <button type="button" class="bil-grande" data-m="red">Jugar con un compañero</button>
          <div class="bil-aviso-inv" hidden></div>
        </div>
        <label class="bil-campo">Tu nombre<input type="text" maxlength="14" class="bil-n1"></label>
        <div class="bil-elige bil-el-t"><span>Taco</span><div class="bil-ops">${sw(TACOS, 'taco', 'taco')}</div></div>
        <div class="bil-elige bil-el-m"><span>Mesa</span><div class="bil-ops">${sw(MESAS, 'mesa', 'mesa')}</div></div>
        <div class="bil-fila bil-sonidos"><button type="button" class="bil-tog" data-t="son"></button><button type="button" class="bil-tog" data-t="mus"></button><button type="button" class="bil-tog bil-ver-reglas">Reglas</button></div>
        <p class="bil-rec"></p>
      </div>
    </div>
    <div class="bil-capa bil-reglas-capa" hidden><div class="bil-panel chico bil-reglas"><h3>Reglas de Bola 8</h3><ul>
          <li>Se abre con la blanca detrás de la línea de cabecera. Si en el saque entra la 8, regresa a su punto.</li>
          <li>La mesa está abierta hasta que alguien mete una bola después del saque: ese jugador se queda con las lisas (1-7) o las rayadas (9-15).</li>
          <li>Sigues tirando mientras metas bolas de tu grupo sin cometer falta.</li>
          <li>Falta: meter la blanca, no tocar ninguna bola, tocar primero una bola que no es tuya, o que ninguna bola toque banda ni entre. Tu rival tiene bola en mano en toda la mesa.</li>
          <li>Cuando terminas tus 7 bolas vas por la 8: debes elegir la buchaca. Gana quien la mete ahí sin falta.</li>
          <li>Pierdes si metes la 8 antes de tiempo, en otra buchaca o con falta.</li></ul>
          <button type="button" class="bil-grande bil-cerrar-reglas">Entendido</button></div></div>
    <div class="bil-capa bil-sala" hidden><div class="bil-panel chico bil-red"><h3 class="bil-sala-t">Jugar en línea</h3>
      <div class="bil-retos"></div>
      <div class="bil-amigos"></div>
      <div class="bil-nuevo"><input class="bil-ibm-in" inputmode="numeric" maxlength="5" placeholder="Su número IBM"><button type="button" class="bil-grande bil-retar">Retar</button></div>
      <p class="bil-sala-m"></p>
      <div class="bil-botones"><button type="button" class="bil-grande gris bil-sala-no">Cerrar</button></div></div></div>
    <div class="bil-capa bil-pausa" hidden><div class="bil-panel chico"><h3>Pausa</h3><div class="bil-botones">
      <button type="button" class="bil-grande" data-p="seguir">Seguir jugando</button>
      <div class="bil-fila bil-sonidos"><button type="button" class="bil-tog" data-t="son"></button><button type="button" class="bil-tog" data-t="mus"></button></div>
      <button type="button" class="bil-grande gris" data-p="menu">Dejar la partida (menú)</button>
      <button type="button" class="bil-grande gris" data-p="salir">Salir del billar</button></div></div></div>
    <div class="bil-capa bil-spin" hidden><div class="bil-panel chico"><h3>Efecto</h3><p class="bil-ayuda">Toca dónde le pega el taco a la blanca: arriba corre, abajo regresa, a los lados abre en la banda.</p><div class="bil-incl">Inclinación del taco: <b>0°</b><div class="bil-incl-barra" role="slider" aria-label="Inclinación del taco" aria-valuemin="0" aria-valuemax="60" aria-valuenow="0" tabindex="0"><i class="bil-incl-relleno"></i><i class="bil-incl-perilla"></i></div><small>Desliza para levantar el taco: la blanca salta; con efecto de lado hace curva.</small></div><div class="bil-bola-grande"><i></i><div class="bil-lupa" hidden><div class="bil-lupa-in"><i></i></div><b></b></div></div><div class="bil-fila"><button type="button" class="bil-grande b2 gris" data-s="centro">Al centro</button><button type="button" class="bil-grande b2" data-s="listo">Listo</button></div></div></div>
    <div class="bil-capa bil-fin" hidden><div class="bil-panel chico"><img src="billar_logo.webp" alt="" class="bil-logo chico"><h3 class="bil-fin-t"></h3><p class="bil-fin-m"></p><div class="bil-botones"><button type="button" class="bil-grande" data-f="otra">Revancha</button><button type="button" class="bil-grande gris" data-f="menu">Menú</button></div></div></div>`;
  }

  /* ---------- texturas hechas con canvas ---------- */
  function texBola(n) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    if (n === 0) {
      g.fillStyle = '#F7F4EA'; g.fillRect(0, 0, 512, 256);
      g.fillStyle = '#C8202A'; [[128, 128], [384, 128], [256, 40], [256, 216], [0, 128], [512, 128]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, 9, 9 * (y === 40 || y === 216 ? 1 : 1), 0, 0, 7); g.fill(); });
    } else {
      const col = COLOR[n > 8 ? n - 8 : n];
      g.fillStyle = n > 8 ? '#F7F4EA' : col; g.fillRect(0, 0, 512, 256);
      if (n > 8) { g.fillStyle = col; g.fillRect(0, 70, 512, 116); }
      [128, 384].forEach(x => { g.fillStyle = '#F7F4EA'; g.beginPath(); g.ellipse(x, 128, 34, 40, 0, 0, 7); g.fill(); g.fillStyle = '#111'; g.font = 'bold 44px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), x, 131); if (n === 6 || n === 9) g.fillRect(x - 12, 152, 24, 4); });
    }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.encoding = THREE.sRGBEncoding; return t;
  }
  function texPano(color) {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d');
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.encoding = THREE.sRGBEncoding;
    const pinta = logo => {
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.fillStyle = color; g.fillRect(0, 0, 1024, 512);
    const img = g.getImageData(0, 0, 2048, 1024), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const r = (Math.random() - .5) * 14; d[i] += r; d[i + 1] += r; d[i + 2] += r; }
    g.putImageData(img, 0, 0);
    if (logo) {   // logo de Bola 8 impreso en el centro del paño
      const sx0 = 1024 / (L + 2 * D), sy0 = 512 / (W + 2 * D), r = 0.27;
      g.save(); g.globalAlpha = 0.62; g.beginPath(); g.ellipse(512, 256, r * sx0, r * sy0, 0, 0, 7); g.clip(); g.translate(512, 256); g.rotate(Math.PI / 2); g.drawImage(logo, -r * sy0, -r * sx0, 2 * r * sy0, 2 * r * sx0); g.restore();   // se lee de frente desde la cabecera
      g.save(); g.globalAlpha = 0.35; g.strokeStyle = '#f5c542'; g.lineWidth = 2; g.beginPath(); g.ellipse(512, 256, r * sx0, r * sy0, 0, 0, 7); g.stroke(); g.restore();
    }
    const gr = g.createRadialGradient(512, 256, 60, 512, 256, 620); gr.addColorStop(0, 'rgba(255,255,255,.10)'); gr.addColorStop(1, 'rgba(0,0,0,.22)'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
    // línea de cabecera y puntos (en coordenadas de la superficie de juego dentro del paño)
    const sx = 1024 / (L + 2 * D), sy = 512 / (W + 2 * D), px = x => (x + HL + D) * sx, py = y => (HW + D - y) * sy;
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2; g.beginPath(); g.moveTo(px(-L / 4), py(HW)); g.lineTo(px(-L / 4), py(-HW)); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.35)'; [[-L / 4, 0], [L / 4, 0]].forEach(([x, y]) => { g.beginPath(); g.arc(px(x), py(y), 4, 0, 7); g.fill(); });
    t.needsUpdate = true;
    };
    pinta(null);
    const im = new Image(); im.onload = () => pinta(im); im.src = 'billar_logo.webp';
    return t;
  }
  function texMetal() {   // metal cepillado: rayitas finas a lo largo
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#777a7e'; g.fillRect(0, 0, 1024, 128);
    for (let i = 0; i < 900; i++) { const y = Math.random() * 128, v = 100 + Math.random() * 60 | 0; g.strokeStyle = `rgba(${v},${v + 2},${v + 5},${0.08 + Math.random() * 0.12})`; g.lineWidth = 0.6 + Math.random(); g.beginPath(); g.moveTo(Math.random() * 300 - 100, y); g.lineTo(Math.random() * 400 + 700, y + Math.random() * 1.5 - 0.75); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.5, 2); return t;
  }
  function texMadera(color) {
    // veta de madera: líneas finas y largas a lo largo, sin manchas
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, 1024, 256);
    for (let y = 0; y < 256; y++) { const v = Math.sin(y * 0.21) * 0.5 + Math.sin(y * 0.047 + 1.3) * 0.35 + (Math.random() - .5) * 0.5; g.fillStyle = v > 0 ? `rgba(255,236,210,${Math.min(0.06, v * 0.05)})` : `rgba(0,0,0,${Math.min(0.14, -v * 0.1)})`; g.fillRect(0, y, 1024, 1); }
    for (let i = 0; i < 40; i++) { const y = Math.random() * 256; g.strokeStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.07})`; g.lineWidth = 0.6 + Math.random(); g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 1024; x += 64) g.lineTo(x, y + Math.sin(x / 180 + i) * 2.5); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.7, 2.5); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
  }

  /* ---------- escena ---------- */
  const v3 = (x, y, h = R) => new THREE.Vector3(x, h, -y);   // física (x, y) → escena (x, altura, -y)
  function iniciar3D() {
    ren = new THREE.WebGLRenderer({ canvas: cajaCanvas, antialias: true, powerPreference: 'high-performance' });
    pr = Math.min(window.devicePixelRatio || 1, 1.5); ren.setPixelRatio(pr);   // resolución que se ajusta sola si el equipo se traba
    ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFShadowMap;
    ren.outputEncoding = THREE.sRGBEncoding; ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.05;
    esc = new THREE.Scene(); esc.background = new THREE.Color('#0b0f14'); esc.fog = new THREE.Fog('#120d0a', 7, 14);
    cam = new THREE.PerspectiveCamera(50, 1, 0.02, 30); cam.position.set(-2.2, 1.4, 0); cam.lookAt(0, 0, 0);
    esc.add(new THREE.HemisphereLight('#fff6e6', '#1a1410', 0.55));
    const luz = new THREE.DirectionalLight('#fff3df', 0.85); luz.position.set(0.3, 3.2, 0.4); luz.castShadow = true;
    luz.shadow.mapSize.set(1024, 1024); Object.assign(luz.shadow.camera, { left: -1.6, right: 1.6, top: 1, bottom: -1, near: 1, far: 5 }); luz.shadow.bias = -0.0008; esc.add(luz);
    [-0.75, 0.75].forEach(x => { const s = new THREE.SpotLight('#fff1d6', 0.55, 4, 0.75, 0.6, 1.6); s.position.set(x, 1.3, 0); s.target.position.set(x, 0, 0); esc.add(s, s.target); });
    // salón: paredes de madera oscura y anuncios luminosos con el logo de Bola 8
    construirSalon();
    construirMesa();
    // bolas
    malla.bolas = {}; const geo = new THREE.SphereGeometry(R, 40, 28);
    for (let n = 0; n <= 15; n++) { const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: texBola(n), roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 })); m.castShadow = true; m.rotation.y = Math.random() * 6; esc.add(m); malla.bolas[n] = m; }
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
    corregirColores(esc);
    medir();
  }
  function texPared(color) {   // pared acolchada (capitoné) con botones, del color que combina con la mesa
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), P = 128;
    g.fillStyle = color; g.fillRect(0, 0, 512, 512);
    for (let y = -P / 2; y < 512 + P; y += P / 2) for (let x = (y / (P / 2)) % 2 ? P / 2 : 0; x < 512 + P; x += P) {
      const gr = g.createRadialGradient(x - 10, y - 14, 6, x, y, P * 0.62); gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(0.6, 'rgba(255,255,255,.03)'); gr.addColorStop(1, 'rgba(0,0,0,.34)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x, y - P / 2); g.lineTo(x + P / 2, y); g.lineTo(x, y + P / 2); g.lineTo(x - P / 2, y); g.closePath(); g.fill();
    }
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2;
    for (let k = -512; k < 1024; k += P) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 512, 512); g.stroke(); g.beginPath(); g.moveTo(k, 512); g.lineTo(k + 512, 0); g.stroke(); }
    for (let y = 0; y <= 512; y += P / 2) for (let x = (y / (P / 2)) % 2 ? P / 2 : 0; x <= 512; x += P) { g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x - 1.5, y - 1.5, 2, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
  }
  function texAnuncio() {   // anuncio luminoso con el logo de Bola 8 y marco de neón
    const c = document.createElement('canvas'); c.width = 640; c.height = 640; const g = c.getContext('2d');
    const pinta = img => {
      g.fillStyle = '#06080c'; g.fillRect(0, 0, 640, 640);
      if (img) { g.save(); g.beginPath(); g.roundRect ? g.roundRect(40, 40, 560, 560, 46) : g.rect(40, 40, 560, 560); g.clip(); g.drawImage(img, 40, 40, 560, 560); g.restore(); }
      g.strokeStyle = '#ffd54a'; g.lineWidth = 12; g.shadowColor = '#ffb300'; g.shadowBlur = 36;
      g.beginPath(); g.roundRect ? g.roundRect(26, 26, 588, 588, 56) : g.rect(26, 26, 588, 588); g.stroke(); g.stroke(); g.shadowBlur = 0;
    };
    pinta(null);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    const im = new Image(); im.onload = () => { pinta(im); t.needsUpdate = true; }; im.src = 'billar_logo.webp';
    return t;
  }
  let memTex = null;
  let escTex = null;
  function texEscudo() { if (!escTex) { escTex = new THREE.TextureLoader().load('billar_escudo.webp'); escTex.encoding = THREE.sRGBEncoding; escTex.anisotropy = 8; } return escTex; }
  function texMemoria() { if (!memTex) { memTex = new THREE.TextureLoader().load('billar_memorial.webp'); memTex.encoding = THREE.sRGBEncoding; memTex.anisotropy = ren ? ren.capabilities.getMaxAnisotropy() : 8; } return memTex; }
  function texAlfombra(fondo = '#5c1620') {   // alfombra vino con orilla dorada y grecas, que se distingue desde la vista aérea
    const c = document.createElement('canvas'); c.width = 1400; c.height = 1000; const g = c.getContext('2d');
    g.fillStyle = fondo; g.fillRect(0, 0, 1400, 1000);
    const banda = (m, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.strokeRect(m, m, 1400 - 2 * m, 1000 - 2 * m); };
    g.fillStyle = '#121214'; g.fillRect(40, 40, 1320, 920); g.fillStyle = fondo; g.fillRect(110, 110, 1180, 780);
    banda(40, 6, '#c9a14a'); banda(108, 5, '#c9a14a'); banda(124, 2, '#e5c77a');
    g.fillStyle = '#c9a14a'; for (let x = 70; x < 1340; x += 44) { [75, 925].forEach(y => { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-9, -9, 18, 18); g.restore(); }); }
    for (let y = 114; y < 900; y += 44) { [75, 1325].forEach(x => { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-9, -9, 18, 18); g.restore(); }); }
    g.strokeStyle = 'rgba(214,170,90,.35)'; g.lineWidth = 3; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(700, 500, 120 + i * 70, 80 + i * 50, 0, 0, 7); g.stroke(); }
    [[200, 200], [1200, 200], [200, 800], [1200, 800]].forEach(([x, y]) => { g.fillStyle = 'rgba(214,170,90,.45)'; g.beginPath(); g.moveTo(x, y - 50); g.lineTo(x + 50, y); g.lineTo(x, y + 50); g.lineTo(x - 50, y); g.closePath(); g.fill(); });
    const img = g.getImageData(0, 0, 1400, 1000), d = img.data; for (let i = 0; i < d.length; i += 4) { const r = (Math.random() - .5) * 18; d[i] += r; d[i + 1] += r; d[i + 2] += r; } g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
  }
  function construirSalon() {
    const AN = 9, FO = 7, AL = 3.4, PISO = -0.78;
    const M0 = MESAS.find(m => m.id === cfg.mesa) || MESAS[0];
    const pared = new THREE.MeshStandardMaterial({ map: texPared(M0.pared), roughness: 0.75, emissive: '#ffffff', emissiveIntensity: 0.2 }); pared.emissiveMap = pared.map; pared.map.repeat.set(7, 2.6); malla.pared = pared;
    [[0, -FO / 2, 0, AN], [0, FO / 2, Math.PI, AN], [-AN / 2, 0, Math.PI / 2, FO], [AN / 2, 0, -Math.PI / 2, FO]].forEach(([x, z, r, w]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, AL), pared); m.position.set(x, PISO + AL / 2, z); m.rotation.y = r; esc.add(m);
      const zo = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, 0.04), new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.35, metalness: 0.2 })); zo.position.set(x, PISO + 0.25, z); zo.rotation.y = r; zo.translateZ(0.03); esc.add(zo);
      // luces cuadradas empotradas en la pared (arriba), con su resplandor
      const nl = w > 8 ? [-3.3, 3.3] : [-2.6, 2.6];
      nl.forEach(dx => {
        const lg = new THREE.Group(), marco = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.05), new THREE.MeshStandardMaterial({ color: '#1a1a1c', roughness: 0.4, metalness: 0.4 }));
        const foco = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })); foco.position.z = 0.026;
        const hueco = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ color: '#0b0b0c' })); hueco.position.z = 0.027;
        const cl = document.createElement('canvas'); cl.width = cl.height = 128; const gl = cl.getContext('2d'), rg = gl.createRadialGradient(64, 64, 18, 64, 64, 64); rg.addColorStop(0, 'rgba(255,255,255,.75)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); gl.fillStyle = rg; gl.fillRect(0, 0, 128, 128);
        const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cl), color: M0.luz, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 })); halo.position.z = 0.005;
        (malla.halos = malla.halos || []).push(halo);
        lg.add(marco, halo, foco, hueco); lg.position.set(x, PISO + 2.38, z); lg.rotation.y = r; lg.translateX(dx); lg.translateZ(0.03); esc.add(lg);
      });
      // anuncio luminoso con el logo de Bola 8 al centro de cada pared
      const tx = texAnuncio(), an = new THREE.Group();
      const marco = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.06), new THREE.MeshStandardMaterial({ color: '#111', metalness: 0.6, roughness: 0.3, emissive: '#3a2600', emissiveIntensity: 0.6 }));
      const cara = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 1.14), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false })); cara.position.z = 0.032;
      an.add(marco, cara); an.position.set(x, PISO + 1.5, z); an.rotation.y = r; an.translateZ(0.06); esc.add(an);
      // resplandor del anuncio en la pared (sin luz real: así el iPad no se traba)
      const ca = document.createElement('canvas'); ca.width = ca.height = 256; const ga = ca.getContext('2d'), rga = ga.createRadialGradient(128, 128, 40, 128, 128, 128);
      rga.addColorStop(0, 'rgba(255,205,110,0.6)'); rga.addColorStop(0.55, 'rgba(255,180,80,0.22)'); rga.addColorStop(1, 'rgba(255,170,60,0)'); ga.fillStyle = rga; ga.fillRect(0, 0, 256, 256);
      const haloA = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ca), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
      haloA.position.copy(an.position); haloA.rotation.y = r; haloA.translateZ(-0.025); esc.add(haloA);
      // escudo luminoso de la Sección 80 al otro lado del anuncio
      const es = new THREE.Group(), ew = 0.82, eh = 0.82 * 1051 / 800;
      const ce = document.createElement('canvas'); ce.width = ce.height = 256; const ge = ce.getContext('2d'), rge = ge.createRadialGradient(128, 128, 30, 128, 128, 128);
      rge.addColorStop(0, 'rgba(255,240,205,0.75)'); rge.addColorStop(0.5, 'rgba(255,215,150,0.28)'); rge.addColorStop(1, 'rgba(255,200,120,0)'); ge.fillStyle = rge; ge.fillRect(0, 0, 256, 256);
      const brillo = new THREE.Mesh(new THREE.PlaneGeometry(ew * 1.9, eh * 1.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ce), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85 }));
      const placa = new THREE.Mesh(new THREE.PlaneGeometry(ew, eh), new THREE.MeshBasicMaterial({ map: texEscudo(), transparent: true, alphaTest: 0.04, toneMapped: false })); placa.position.z = 0.03;
      es.add(brillo, placa); es.position.set(x, PISO + 1.5, z); es.rotation.y = r; es.translateX(w > 8 ? 1.42 : -1.38); es.translateZ(0.02); esc.add(es);
      // cuadro en memoria de José Luis Molina García (la imagen tal cual), a un lado del anuncio en cada pared
      const cu = new THREE.Group(), fondo = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.8 * 1536 / 1021 + 0.04, 0.04), new THREE.MeshStandardMaterial({ color: '#1a0f08', roughness: 0.6 }));
      // la imagen se muestra tal cual (sin luces ni filtros encima) y con sus proporciones originales
      const foto = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8 * 1536 / 1021), new THREE.MeshBasicMaterial({ map: texMemoria(), toneMapped: false })); foto.position.z = 0.022;
      cu.add(fondo, foto);
      // lámpara de latón sobre el cuadro: brazo, cuerpo y la luz cálida que sale por abajo
      const laton = new THREE.MeshStandardMaterial({ color: '#b8893a', metalness: 0.85, roughness: 0.3 });
      const brazo = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 10), laton); brazo.rotation.x = Math.PI / 2; brazo.position.set(0, 0.68, 0.08);
      const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 20), laton); cuerpo.rotation.z = Math.PI / 2; cuerpo.position.set(0, 0.68, 0.16);
      const foco = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.018), new THREE.MeshBasicMaterial({ color: '#fff3d0', toneMapped: false })); foco.rotation.x = Math.PI / 2; foco.position.set(0, 0.649, 0.16);
      cu.add(brazo, cuerpo, foco);
      cu.position.set(x, PISO + 1.5, z); cu.rotation.y = r; cu.translateX(w > 8 ? -1.6 : 1.45); cu.translateZ(0.04); esc.add(cu); cu.updateMatrixWorld(true);
      // resplandor cálido en la pared alrededor de la lámpara (como la luz que rebota)
      const cr = document.createElement('canvas'); cr.width = cr.height = 256; const gr2 = cr.getContext('2d'), rg = gr2.createRadialGradient(128, 70, 4, 128, 110, 140);
      rg.addColorStop(0, 'rgba(255,214,150,0.95)'); rg.addColorStop(0.35, 'rgba(255,190,110,0.45)'); rg.addColorStop(1, 'rgba(255,170,90,0)'); gr2.fillStyle = rg; gr2.fillRect(0, 0, 256, 256);
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cr), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }));
      halo.position.set(0, 0.25, -0.015); cu.add(halo);
      // la lámpara del cuadro alumbra con su resplandor (halo); sin luz real para que el juego vaya fluido
    });
    const techo = new THREE.Mesh(new THREE.PlaneGeometry(AN, FO), new THREE.MeshStandardMaterial({ color: '#0e0e10', roughness: 1 })); techo.rotation.x = Math.PI / 2; techo.position.y = PISO + AL; esc.add(techo);
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(AN, FO), new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 0.35, metalness: 0.15 })); piso.rotation.x = -Math.PI / 2; piso.position.y = PISO; piso.receiveShadow = true; esc.add(piso); malla.piso = piso;
    // tapete bajo la mesa
    const tap = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 4.0), new THREE.MeshStandardMaterial({ map: texAlfombra(M0.alfombra), roughness: 1 })); tap.rotation.x = -Math.PI / 2; tap.position.y = PISO + 0.004; tap.receiveShadow = true; esc.add(tap); malla.alfombra = tap;
  }
  function colorGuia() {   // en paño claro (gris) la guía va oscura; en paño oscuro va clara
    if (!guia) return; const M = MESAS.find(m => m.id === cfg.mesa) || MESAS[0], c = new THREE.Color(M.pano), claro = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b > 0.5;
    const pon = (m, col, borde, opB) => { m.material.color.set(col); m.children.forEach(o => { o.material.color.set(borde); if (opB != null) o.material.opacity = opB; }); };
    pon(guia.linea, claro ? '#10141a' : '#ffffff', '#000000', claro ? 0 : 0.3); pon(guia.obj, claro ? '#ff5a00' : '#ffe066', '#000000', claro ? 0.55 : 0.45); guia.linea.material.opacity = guia.obj.material.opacity = claro ? 1 : 0.95; guia.sombra.material.opacity = claro ? 0.08 : 0.18;
    pon(guia.blan, claro ? '#0b63ce' : '#38c8ff', claro ? '#ffffff' : '#000000'); pon(guia.rebote, claro ? '#1d2229' : '#ffffff', claro ? '#ffffff' : '#000000');
    guia.punto.material.color.set(claro ? '#1d2229' : '#ffffff'); guia.fantBase = claro ? '#1d2229' : '#ffffff'; guia.fant.material.color.set(guia.fantBase);
  }
  function construirMesa() {
    if (mesaG) { esc.remove(mesaG); mesaG.traverse(o => { if (o.geometry) o.geometry.dispose(); [].concat(o.material || []).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); }); }   // el marco usa dos materiales
    const M = MESAS.find(m => m.id === cfg.mesa) || MESAS[0];
    mesaG = new THREE.Group(); esc.add(mesaG);
    malla.piso && malla.piso.material.color.set(M.piso).convertSRGBToLinear();
    if (malla.pared) { malla.pared.map.dispose(); malla.pared.map = texPared(M.pared); malla.pared.map.repeat.set(7, 2.6); malla.pared.emissiveMap = malla.pared.map; malla.pared.needsUpdate = true; }   // el salón combina con la mesa
    if (malla.alfombra) { malla.alfombra.material.map.dispose(); malla.alfombra.material.map = texAlfombra(M.alfombra); malla.alfombra.material.needsUpdate = true; }
    (malla.halos || []).forEach(h => h.material.color.set(M.luz));
    const pano = new THREE.Mesh(new THREE.PlaneGeometry(L + 2 * D, W + 2 * D), new THREE.MeshStandardMaterial({ map: texPano(M.pano), roughness: 0.92 }));
    pano.rotation.x = -Math.PI / 2; pano.receiveShadow = true; mesaG.add(pano);
    const panoBanda = new THREE.MeshStandardMaterial({ color: new THREE.Color(M.pano).multiplyScalar(0.82), roughness: 0.9 });
    POLIS.forEach(p => {
      const sh = new THREE.Shape(); sh.moveTo(p[0][0], p[0][1]); p.slice(1).forEach(q => sh.lineTo(q[0], q[1])); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.042, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.0015, bevelSegments: 2 });
      const m = new THREE.Mesh(g, panoBanda); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; mesaG.add(m);
    });
    // marco de metal cepillado gris oxford con filo plateado (siempre igual, solo cambia el paño)
    const metal = new THREE.MeshStandardMaterial({ map: texMetal(), color: '#3a3c40', roughness: 0.38, metalness: 0.45, emissive: '#0c0d0e', emissiveIntensity: 0.6 });
    const ex = HL + D, ey = HW + D, A = 0.13;
    const sh = new THREE.Shape(); sh.moveTo(-ex - A, -ey - A); sh.lineTo(ex + A, -ey - A); sh.lineTo(ex + A, ey + A); sh.lineTo(-ex - A, ey + A); sh.closePath();
    const hueco = new THREE.Path(); hueco.moveTo(-ex, -ey); hueco.lineTo(-ex, ey); hueco.lineTo(ex, ey); hueco.lineTo(ex, -ey); hueco.closePath(); sh.holes.push(hueco);
    const filo = new THREE.MeshStandardMaterial({ color: '#cfcac2', metalness: 0.7, roughness: 0.25, emissive: '#4a4844', emissiveIntensity: 0.45 });
    const marco = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 }), [metal, filo]);   // arriba cepillado, el canto plateado
    marco.rotation.x = -Math.PI / 2; marco.receiveShadow = true; mesaG.add(marco);
    // filo plateado alrededor de la orilla de afuera
    const fx = ex + A + 0.006, fy = ey + A + 0.006;
    [[0, fy, 2 * fx, 0.012], [0, -fy, 2 * fx, 0.012], [fx, 0, 0.012, 2 * fy], [-fx, 0, 0.012, 2 * fy]].forEach(([x, y, a, b]) => { const t = new THREE.Mesh(new THREE.BoxGeometry(a + 0.012, 0.012, b + 0.012), filo); t.position.copy(v3(x, y, 0.052)); mesaG.add(t); });
    // buchacas: boca negra y cuero alrededor
    const cuero = new THREE.MeshStandardMaterial({ color: '#2b1a10', roughness: 0.6 }), negro = new THREE.MeshBasicMaterial({ color: '#030303' });
    BUCH.forEach(([x, y, r]) => {
      const c = new THREE.Mesh(new THREE.CircleGeometry(r + 0.018, 32), cuero); c.rotation.x = -Math.PI / 2; c.position.copy(v3(x, y, 0.0006)); mesaG.add(c);
      const h = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.9, 0.12, 32, 1, true), negro); h.position.copy(v3(x, y, -0.06)); mesaG.add(h);
      const t = new THREE.Mesh(new THREE.CircleGeometry(r, 32), negro); t.rotation.x = -Math.PI / 2; t.position.copy(v3(x, y, 0.0012)); mesaG.add(t);
    });
    // tapas cromadas sobre las buchacas (como las mesas de torneo)
    const cromo = new THREE.MeshStandardMaterial({ color: '#d7dbe0', metalness: 0.75, roughness: 0.22, emissive: '#3a3d42', emissiveIntensity: 0.35 });
    BUCH.forEach(([x, y, r], k) => {
      const esquina = k < 4, t = new THREE.Mesh(new THREE.TorusGeometry(r + 0.028, 0.016, 10, 28, esquina ? Math.PI * 1.1 : Math.PI), cromo);
      t.rotation.x = -Math.PI / 2; t.position.copy(v3(x, y, 0.058));
      const hacia = Math.atan2(y, x);   // la tapa abraza la buchaca por el lado de afuera
      t.rotation.z = esquina ? hacia - Math.PI * 0.55 : (y > 0 ? 0 : Math.PI);
      mesaG.add(t);
    });
    // cuerpo: faldón recto y debajo una base en V que se angosta hasta el piso (estilo moderno)
    const lx = ex + A, ly = ey + A, cuerpoMat = new THREE.MeshStandardMaterial({ map: texMetal(), color: '#45474b', roughness: 0.35, metalness: 0.45, emissive: '#151618', emissiveIntensity: 0.9 });
    const faldon = new THREE.Mesh(new THREE.BoxGeometry(2 * lx, 0.16, 2 * ly), cuerpoMat); const lin = new THREE.Mesh(new THREE.BoxGeometry(2 * lx + 0.004, 0.008, 2 * ly + 0.004), filo); lin.position.y = -0.03; mesaG.add(lin); faldon.position.y = -0.085; faldon.receiveShadow = true; mesaG.add(faldon);
    const alto = 0.78 - 0.165 - 0.03, g = new THREE.CylinderGeometry(1, 1, alto, 4, 1); g.rotateY(Math.PI / 4);
    const pos = g.attributes.position, s2 = Math.SQRT1_2;
    for (let i = 0; i < pos.count; i++) { const abajo = pos.getY(i) < 0; pos.setX(i, pos.getX(i) / s2 * (abajo ? lx * 0.62 : lx * 0.97)); pos.setZ(i, pos.getZ(i) / s2 * (abajo ? ly * 0.2 : ly * 0.97)); }
    g.computeVertexNormals();
    const base = new THREE.Mesh(g, cuerpoMat); base.position.y = -0.165 - alto / 2; base.receiveShadow = true; mesaG.add(base);
    // hueco oscuro en V en cada cabecera (como el corte de la mesa de la foto)
    const sombra = new THREE.MeshBasicMaterial({ color: '#0c0c0d', side: THREE.DoubleSide }), yA = -0.185, yB = -0.165 - alto * 0.85, t = 0.85;
    [-1, 1].forEach(sx => {
      const xa = sx * (lx * (0.97 - 0.35 * (0.02 / alto)) + 0.004), xb = sx * (lx * (0.97 + (0.62 - 0.97) * t) + 0.004), za = ly * 0.97 * 0.78;
      const gt = new THREE.BufferGeometry(); gt.setAttribute('position', new THREE.Float32BufferAttribute([xa, yA, -za, xa, yA, za, xb, yB, 0], 3));
      mesaG.add(new THREE.Mesh(gt, sombra));
    });
    // regatones al piso
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.03, 16), filo); r.position.set(sx * lx * 0.55, -0.765, sz * ly * 0.14); mesaG.add(r); });
    corregirColores(mesaG); colorGuia();
  }
  function construirTaco() {
    if (taco) { esc.remove(taco); taco.traverse(o => { if (o.geometry) o.geometry.dispose(); [].concat(o.material || []).forEach(m => m.dispose()); }); }
    const T = TACOS.find(t => t.id === cfg.taco) || TACOS[0], LT = 1.47;
    taco = new THREE.Group(); const cuerpo = new THREE.Group(); taco.add(cuerpo); taco.cuerpo = cuerpo;
    const parte = (r0, r1, largo, desde, color, rough = 0.4, metal = 0) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, largo, 24), new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })); m.rotation.z = Math.PI / 2; m.position.x = -(desde + largo / 2); m.castShadow = true; cuerpo.add(m); };
    parte(0.0062, 0.0062, 0.008, 0, '#2c5aa0', 0.9);           // suela azul (tiza)
    parte(0.0063, 0.0064, 0.022, 0.008, '#F4F1E8', 0.3);       // casquillo
    parte(0.0064, 0.0095, 0.68, 0.03, T.vara, 0.35);           // vara
    parte(0.0096, 0.0098, 0.012, 0.71, T.anillo, 0.2, 0.6);    // unión
    parte(0.0098, 0.0125, 0.36, 0.722, T.mango, 0.3, 0.1);     // mango
    parte(0.0126, 0.0134, 0.27, 1.082, T.puno, 0.8);           // puño
    parte(0.0135, 0.0142, 0.11, 1.352, T.mango, 0.3, 0.1);
    parte(0.0143, 0.0143, 0.008, LT - 0.008, '#111', 0.6);
    corregirColores(taco); esc.add(taco);
  }
  // los colores escritos aquí son sRGB: se pasan a lineal una sola vez para que se vean como deben (no deslavados)
  function corregirColores(raiz) {
    raiz.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; ms.forEach(m => { if (m.__lin) return; m.__lin = true; if (m.color && !m.map) m.color.convertSRGBToLinear(); if (m.emissive) m.emissive.convertSRGBToLinear(); }); });
  }
  const medida = { w: 0, h: 0 };
  let pr = 1, prT = 0, prN = 0;
  function ajustarCalidad(dt) {   // cada ~1.5 s: si los cuadros tardan, baja la resolución; si sobra, la sube (hasta 2x)
    prT += dt; prN++; if (prT < 1.5) return;
    const ms = prT / prN * 1000, max = Math.min(window.devicePixelRatio || 1, 2); prT = 0; prN = 0;
    let n = pr; if (ms > 21 && pr > 1) n = Math.max(1, pr - 0.25); else if (ms < 14 && pr < max) n = Math.min(max, pr + 0.25);
    if (n !== pr) { pr = n; ren.setPixelRatio(pr); medir(); }
  }
  function medir() {
    if (!ren || !vista) return;
    const w = cajaCanvas.clientWidth || vista.clientWidth || innerWidth, h = cajaCanvas.clientHeight || vista.clientHeight || innerHeight; medida.w = cajaCanvas.clientWidth; medida.h = cajaCanvas.clientHeight;
    ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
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
  // vista aérea: un poco inclinada (como desde arriba de la lámpara) para que la mesa se vea en 3D, con la alfombra alrededor
  function aerea() {
    const asp = cam.aspect, ta = Math.tan(cam.fov * Math.PI / 360), el = 1.2, vertical = asp < 1;
    const largo = (L + 1.1) / 2, ancho = (W + 1.0) / 2;
    const dist = vertical ? Math.max(largo * 1.02 / ta, ancho / (ta * asp)) : Math.max(ancho * 1.05 / ta, largo / (ta * asp));
    const P = vertical ? new THREE.Vector3(-dist * Math.cos(el), dist * Math.sin(el), 0) : new THREE.Vector3(0, dist * Math.sin(el), dist * Math.cos(el));
    return [P, new THREE.Vector3(vertical ? 0.06 : 0, -0.05, vertical ? 0 : -0.04)];
  }
  let intro = null;
  function introCam(dt) {   // un solo movimiento continuo (curva suave) por el anuncio, el cuadro y hasta la vista aérea
    intro.t0 = intro.t0 || 1; intro.t += Math.min(dt, 0.034);   // si un cuadro tarda (al cargar), el paseo no se brinca partes
    if (!intro.curva) {
      // escudo de la Sección 80 → anuncio de Bola 8 → cuadro en memoria → vista aérea
      const esc8 = new THREE.Vector3(4.48, 0.72, -1.38), anu = new THREE.Vector3(4.44, 0.72, 0), mem = new THREE.Vector3(4.46, 0.72, 1.45), [pa, tA] = aerea();
      intro.curva = new THREE.CatmullRomCurve3([new THREE.Vector3(2.7, 0.9, -2.3), new THREE.Vector3(3.25, 0.8, -1.42), new THREE.Vector3(3.1, 0.8, -0.05), new THREE.Vector3(3.3, 0.8, 1.42), new THREE.Vector3(2.2, 1.6, 0.9), pa], false, 'centripetal');
      intro.mira = new THREE.CatmullRomCurve3([esc8.clone().add(new THREE.Vector3(0, 0, -0.3)), esc8, anu, mem, new THREE.Vector3(1.2, 0, 0.3), tA], false, 'centripetal');
    }
    if (!intro.tabla) {   // velocidad del paseo: arranca y llega despacio, y va más lento frente al cuadro en memoria
      const lento = (t, c, w, k) => 1 - k * Math.exp(-(((t - c) / w) ** 2));   // frena frente al escudo, el anuncio y (más) el cuadro
      const N = 400, vel = t => (0.18 + 0.82 * Math.sin(Math.PI * t)) * lento(t, 0.2, 0.06, 0.65) * lento(t, 0.4, 0.06, 0.65) * lento(t, 0.6, 0.075, 0.78), tab = [0];
      for (let i = 1; i <= N; i++) tab.push(tab[i - 1] + 1 / vel((i - 0.5) / N));
      intro.tabla = tab.map(v => v / tab[N]);
    }
    const DUR = 16, x = Math.min(1, intro.t / DUR), tb = intro.tabla; let k = 0; while (k < tb.length - 2 && tb[k + 1] < x) k++;
    const e = Math.min(1, (k + (x - tb[k]) / Math.max(1e-6, tb[k + 1] - tb[k])) / (tb.length - 1));
    const r = [intro.curva.getPoint(e), intro.mira.getPoint(e)];
    if (x >= 1) terminarIntro();
    return r;
  }
  function terminarIntro() { if (!intro) return; intro = null; const m = $('.bil-menu'); if (m && modo === 'menu') m.hidden = false; }
  function camara(dt) {
    const c = S && bolaN(S, 0), asp = cam.aspect, k = 1 - Math.pow(0.0015, dt);
    let P, T, up = new THREE.Vector3(0, 1, 0);
    if (intro) {   // entrada: paneo por el escudo, el anuncio de Bola 8 y el cuadro en memoria, y luego a la vista aérea
      const r = introCam(dt); P = r[0]; T = r[1];
      cam.position.copy(P); cam.up.set(0, 1, 0); cam.lookAt(T); camPos.p = P.clone(); camPos.t = T.clone(); camPos.u = up.clone(); return;
    }
    let tb = null;
    if (camModo === 'arriba' || modo === 'menu' || modo === 'colocar' || (S && S.saque && (modo === 'rodando' || modo === 'evaluando'))) {   // el saque al triángulo se ve desde arriba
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
  }

  /* ---------- turnos, red y estado ---------- */
  const miTurno = () => online ? !!S && S.turno === online.yo : !(S && S.solo && S.turno === 1);
  function empezar(nombres, enLinea, solo) {
    online = enLinea || null;
    S = nuevoEstado(nombres); S.solo = !!solo; ang = 0; efA = efB = 0; pot = 0; log = null; tiroInfo = null;
    $('.bil-menu').hidden = true; $('.bil-fin').hidden = true; $('.bil-hud').hidden = false;
    camModo = 'tercera'; siguiente(); salvarPartida();
  }
  const orb = { yaw: 0, pitch: 0, zoom: 1 };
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
    S.llamada = tiro.llam; S.enMano = null; agarrada = false;
    log = { primera: null, banda: false, metidas: [], ocho0: vaPorLa8(S, S.turno), llamada: tiro.llam, mio };
    tiroInfo = tiro; tiroT = 0.18; modo = 'golpe'; pot = tiro.pot; ang = tiro.ang;
    const V = golpear(S, tiro.ang, tiro.pot, tiro.a, tiro.b, tiro.e || 0);
    // la blanca sale cuando el taco la alcanza (pequeña pausa de animación)
    const guardado = { vx: c.vx, vy: c.vy, vz: c.vz, wx: c.wx, wy: c.wy, wz: c.wz }; c.vx = c.vy = c.vz = c.wx = c.wy = c.wz = 0; tiroInfo.vel = guardado;
    setTimeout(() => { if (!S || modo !== 'golpe') return; Object.assign(c, guardado); Audio.efecto('taco', V); modo = 'rodando'; acum = 0; aros.forEach(a => { a.visible = false; }); seguir = seguirOn ? { dx: Math.cos(tiro.ang), dy: Math.sin(tiro.ang) } : null; caidas = new Set(); botonVista(); hud(); }, 140);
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
    $('.bil-fin-t').textContent = `¡Gana ${S.nombres[f.gana]}!`; $('.bil-fin-m').textContent = f.motivo;
    setTimeout(() => { if ($('.bil-fin')) $('.bil-fin').hidden = false; }, 900);
  }
  // en línea: revisa cada 2.5 s si el rival ya tiró
  function escuchar() {
    clearTimeout(encuesta);
    if (!online || !vista || !vista.isConnected) return;
    if (miTurno() && !S.fin) return;
    encuesta = setTimeout(async () => {
      if (!online || !vista.isConnected) return;
      const r = await Red.pedir({ tipo: 'billar_leer', sala: online.sala });
      if (r && r.n > S.n && r.datos) {
        let d = null; try { d = JSON.parse(r.datos); } catch (e) {}
        if (d && d.por !== online.yo) {
          if (d.de) guardarAmigo(d.de);
          if (d.fin && d.fin.fin && d.fin.fin.abandono) { Object.assign(S, d.fin); return terminar(); }
          online.finRemoto = d.fin; lanzar(d.tiro, false); return;
        }
      }
      escuchar();
    }, 2500);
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
      el.querySelector('.bil-mini').innerHTML = g ? S.bolas.filter(b => deGrupo(b.n, g) || (b.n === 8 && vaPorLa8(S, j))).map(b => `<i class="${b.fuera ? 'fuera' : ''}${b.n > 8 ? ' ray' : ''}" style="--c:${COLOR[b.n > 8 ? b.n - 8 : b.n]}">${b.n}</i>`).join('') : '';
    });
    const ocho = modo === 'apuntar' && vaPorLa8(S, S.turno) && miTurno();
    aros.forEach((a, k) => { a.visible = ocho; a.material.color.set(S.llamada === k ? '#5aff7a' : '#ffd84a'); a.scale.setScalar(S.llamada === k ? 1.25 : 1); });
    $('.bil-fuerza').classList.toggle('off', modo !== 'apuntar' || !miTurno());
    $('.bil-der').classList.toggle('off', modo !== 'apuntar' && modo !== 'colocar');
    $('.bil-vista').textContent = camModo === 'arriba' ? '3D' : 'Arriba';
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
        else { agarrada = false; modo = 'apuntar'; hud(); }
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
  function tog() { vista.querySelectorAll('.bil-tog[data-t]').forEach(b => { const on = cfg[b.dataset.t]; b.classList.toggle('on', on); b.textContent = (b.dataset.t === 'son' ? 'Sonidos: ' : 'Música: ') + (on ? 'sí' : 'no'); }); }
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
    if (!vista || !vista.isConnected) { Audio.musica(false); clearTimeout(encuesta); try { ren.dispose(); ren.forceContextLoss(); } catch (e) {} ren = null; return; }
    bucle = requestAnimationFrame(cuadro);
    const dt = Math.min(0.05, (t - reloj) / 1000); reloj = t;
    if (cajaCanvas.clientWidth !== medida.w || cajaCanvas.clientHeight !== medida.h) medir();
    if (!document.hidden) ajustarCalidad((t - (cuadro.ant || t)) / 1000); cuadro.ant = t;   // al girar la pantalla, sin bolas aplastadas
    if (!qa) { qa = q(); ea = eje(); }
    if (S && modo === 'rodando') {
      acum += dt; let pasos = 0;
      while (acum >= DT && pasos < 120) { pasoFisica(S, log, Audio.efecto); acum -= DT; pasos++; girar(DT); }
      if (!enMovimiento(S) && !S.bolas.some(b => b.cae && b.cae.t < 1)) { modo = 'evaluando'; botonVista(); setTimeout(alParar, 250); }
    }
    if (S) S.bolas.forEach(b => {   // bolas que caen a la buchaca
      const m = malla.bolas[b.n]; if (!m) return;
      if (b.fuera) {
        if (b.cae && b.cae.t < 1 && !caidas.has(b.n) && modo === 'rodando') { caidas.add(b.n); if (avisarDe(b)) anunciarCaida(b); }   // solo la que va cayendo en este tiro
        if (b.cae && b.cae.t < 1) { b.cae.t = Math.min(1, b.cae.t + dt / 0.35); const p = BUCH[b.cae.k], e = b.cae.t; m.visible = true; m.position.copy(v3(b.cae.x0 + (p[0] - b.cae.x0) * Math.min(1, e * 1.6), b.cae.y0 + (p[1] - b.cae.y0) * Math.min(1, e * 1.6), R - e * 0.09)); }
        else m.visible = false;
      } else { m.visible = true; m.position.copy(v3(b.x, b.y, R + (b.z || 0))); }
    });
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
    const fz = vista.querySelector('.bil-fz-barra i'); if (fz) fz.style.height = (pot * 100).toFixed(1) + '%';
    camara(dt);
    ren.render(esc, cam);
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

  window.S80Billar = { abrir, _estado: () => ({ modo, S, malla, esc, intro }), _ang: v => { if (v != null) ang = v; return ang; }, _pant: (x, y) => enPantalla(x, y) };
})();
