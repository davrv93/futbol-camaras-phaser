// partido.js — La simulación del partido, sin nada de dibujo.
// Trabaja en metros y en pasos fijos de 1/60 s. El dibujo (escena Mundo) solo lee
// el estado; por eso la repetición puede volver a dibujar cualquier instante.

const NOMBRES = [
  ['Quispe', 'Rojas', 'Huamán', 'Flores', 'Vargas', 'Torres', 'Mendoza', 'Castillo', 'Ramos', 'Salas', 'Paredes'],
  ['Navarro', 'Cruz', 'Rivera', 'Soto', 'Medina', 'Herrera', 'Campos', 'Silva', 'Ortiz', 'Vega', 'Luna'],
];
// 4-3-3 para el equipo que ataca hacia +x (su arco está en -x)
const FORMACION = [
  { rol: 'POR', x: -50, y: 0, n: 1 },
  { rol: 'DEF', x: -36, y: -22, n: 2 }, { rol: 'DEF', x: -39, y: -8, n: 4 }, { rol: 'DEF', x: -39, y: 8, n: 5 }, { rol: 'DEF', x: -36, y: 22, n: 3 },
  { rol: 'MED', x: -22, y: -14, n: 8 }, { rol: 'MED', x: -25, y: 0, n: 6 }, { rol: 'MED', x: -22, y: 14, n: 10 },
  { rol: 'DEL', x: -8, y: -21, n: 7 }, { rol: 'DEL', x: -4, y: 0, n: 9 }, { rol: 'DEL', x: -8, y: 21, n: 11 },
];
const ROLES = { POR: 'Arquero', DEF: 'Defensa', MED: 'Volante', DEL: 'Delantero' };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

class Partido {
  constructor(semilla = 1) {
    this.rnd = ARTE.azar(semilla);
    this.goles = [0, 0];
    this.reloj = 0;          // segundos de partido (corre 6 veces más rápido que el real)
    this.t = 0;              // segundos reales de simulación
    this.estado = 'saque';   // juego | gol | saque | reanudar
    this.timer = 1.5;
    this.oyentes = {};
    this.jugadores = [];
    for (let eq = 0; eq < 2; eq++) {
      const dir = eq === 0 ? 1 : -1;
      FORMACION.forEach((f, i) => {
        const j = {
          eq, dir, rol: f.rol, n: f.n, nombre: NOMBRES[eq][i], i: this.jugadores.length,
          base: { x: f.x * dir, y: f.y * dir }, x: f.x * dir, y: f.y * dir, vx: 0, vy: 0,
          ang: eq === 0 ? 0 : Math.PI, fase: this.rnd(), pose: POSE_QUIETO, patadaT: 0, estirada: 0, ladoEstirada: 1,
          velMax: f.rol === 'POR' ? 6 : 7.2 + this.rnd() * 0.8,
          piel: (this.rnd() * 3) | 0, pelo: (this.rnd() * 4) | 0, decideT: 0, bloqueo: 0,
        };
        this.jugadores.push(j);
      });
    }
    this.balon = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, giro: 0, dueno: null, ultimo: null, receptor: null, tiro: false };
    this.saqueDeEquipo = 0;
    this.colocarSaque(0);
  }

  on(ev, fn) { (this.oyentes[ev] ||= []).push(fn); }
  emitir(ev, datos) { (this.oyentes[ev] || []).forEach((fn) => fn(datos)); }

  arcoRival(j) { return { x: j.dir * MEDIO_L, y: 0 }; }
  companeros(j) { return this.jugadores.filter((o) => o.eq === j.eq && o !== j); }
  rivales(j) { return this.jugadores.filter((o) => o.eq !== j.eq); }
  arquero(eq) { return this.jugadores[eq * 11]; }

  colocarSaque(eq) {
    this.saqueDeEquipo = eq;
    for (const j of this.jugadores) {
      j.x = j.base.x * 0.9; j.y = j.base.y; j.vx = j.vy = 0; j.estirada = 0;
      j.ang = j.dir > 0 ? 0 : Math.PI;
    }
    const b = this.balon;
    Object.assign(b, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, dueno: null, receptor: null, tiro: false });
    const saca = this.jugadores[eq * 11 + 9];
    saca.x = -saca.dir * 0.5; saca.y = 0;
    const apoyo = this.jugadores[eq * 11 + 6];
    apoyo.x = -apoyo.dir * 9; apoyo.y = 2;
    this.estado = 'saque'; this.timer = 1.6;
    b.dueno = saca;
  }

  // ------------------------------------------------------------------ paso
  paso(dt) {
    this.t += dt;
    if (this.estado !== 'gol') this.reloj += dt * 6;
    const b = this.balon;

    if (this.estado === 'saque' || this.estado === 'reanudar') {
      this.timer -= dt;
      this.moverJugadores(dt, true);
      if (b.dueno) this.pegarBalon(b.dueno, dt);
      if (this.timer <= 0) {
        this.estado = 'juego';
        if (b.dueno) b.dueno.decideT = 0;
      }
      return;
    }
    if (this.estado === 'gol') {
      this.timer -= dt;
      this.moverCelebracion(dt);
      this.fisicaBalon(dt);
      if (this.timer <= 0) this.emitir('finGol');
      return;
    }

    this.moverJugadores(dt, false);
    if (b.dueno) { this.decidir(b.dueno, dt); if (b.dueno) this.pegarBalon(b.dueno, dt); }
    else this.fisicaBalon(dt);
    this.arqueros(dt);
    this.recoger();
    this.quites(dt);
    this.fueraDeJuego();
  }

  pegarBalon(j, dt) {
    const b = this.balon;
    const tx = j.x + Math.cos(j.ang) * 0.6, ty = j.y + Math.sin(j.ang) * 0.6;
    const k = Math.min(1, dt * 14);
    const nx = b.x + (tx - b.x) * k, ny = b.y + (ty - b.y) * k;
    b.vx = (nx - b.x) / dt; b.vy = (ny - b.y) / dt;
    b.giro += Math.hypot(b.vx, b.vy) * dt / 0.11;
    b.x = nx; b.y = ny; b.z = j.rol === 'POR' ? 1.0 : 0; b.vz = 0;
  }

  fisicaBalon(dt) {
    const b = this.balon;
    if (b.z > 0 || b.vz > 0) {
      b.vz -= 9.8 * dt; b.z += b.vz * dt;
      if (b.z <= 0) {
        b.z = 0;
        if (b.vz < -1.8) { b.vz = -b.vz * 0.48; b.vx *= 0.82; b.vy *= 0.82; } else b.vz = 0;
      }
      const k = Math.exp(-0.06 * dt); b.vx *= k; b.vy *= k;
    } else {
      const k = Math.exp(-0.75 * dt); b.vx *= k; b.vy *= k;
      if (Math.hypot(b.vx, b.vy) < 0.15) b.vx = b.vy = 0;
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.giro += Math.hypot(b.vx, b.vy) * dt / 0.11;
  }

  // ------------------------------------------------------------------ decisiones del que tiene el balón
  decidir(j, dt) {
    j.decideT -= dt;
    if (j.decideT > 0) return;
    j.decideT = 0.25 + this.rnd() * 0.35;
    const arco = this.arcoRival(j);
    const dArco = dist(j, arco);
    const rivales = this.rivales(j);
    const presion = Math.min(...rivales.map((r) => dist(r, j)));

    if (j.rol === 'POR') { this.patearLargo(j); return; }

    if (dArco < 24 && Math.abs(j.y) < 20 && (presion > 1.6 || this.rnd() < 0.55)) { this.tirar(j, presion); return; }

    // evalúa cada pase: avance, espacio del receptor y si el carril está libre
    let mejor = null, mejorNota = (presion > 5 ? 3 : 0);
    for (const c of this.companeros(j)) {
      if (c.rol === 'POR') continue;
      const d = dist(j, c);
      if (d < 7 || d > 38) continue;
      const avance = (c.x - j.x) * j.dir;
      const espacio = Math.min(...rivales.map((r) => dist(r, c)));
      let carril = 99;
      for (const r of rivales) carril = Math.min(carril, distSegmento(r, j, c));
      if (carril < 1.6) continue;
      const nota = avance * 0.5 + Math.min(espacio, 8) * 1.1 - d * 0.08 + this.rnd() * 3 + (Math.abs(c.x - arco.x) < 25 ? 2 : 0);
      if (nota > mejorNota) { mejorNota = nota; mejor = c; }
    }
    if (mejor && (presion < 5 || this.rnd() < 0.5)) { this.pasar(j, mejor); return; }
  }

  patear(j, vx, vy, vz) {
    const b = this.balon;
    b.dueno = null; b.vx = vx; b.vy = vy; b.vz = vz; b.z = Math.max(b.z, 0.05);
    b.ultimo = j; j.bloqueo = 0.35; j.patadaT = 0.28; b.tiro = false; b.receptor = null;
    j.ang = Math.atan2(vy, vx);
  }

  pasar(j, c) {
    const d = dist(j, c);
    const largo = d > 26;
    const vel = largo ? clamp(d * 0.62 + 6, 14, 24) : clamp(d * 0.95 + 5, 9, 21);
    const tiempo = d / vel;
    const tx = c.x + c.vx * tiempo * 0.9 + c.dir * 1.5, ty = c.y + c.vy * tiempo * 0.9;
    const a = Math.atan2(ty - j.y, tx - j.x);
    this.patear(j, Math.cos(a) * vel, Math.sin(a) * vel, largo ? 7 + this.rnd() * 2 : 0);
    this.balon.receptor = c;
    this.emitir('pase', { de: j, a: c });
  }

  tirar(j, presion) {
    const arco = this.arcoRival(j);
    const ty = (this.rnd() * 2 - 1) * 3.1;
    const ruido = (this.rnd() - 0.5) * (presion < 2 ? 0.22 : 0.12);
    const a = Math.atan2(ty - j.y, arco.x - j.x) + ruido;
    const vel = 23 + this.rnd() * 6;
    const d = Math.hypot(arco.x - j.x, ty - j.y), t = d / vel;
    const zt = 0.2 + this.rnd() * 2.0;
    const vz = (zt + 0.5 * 9.8 * t * t) / t;
    this.patear(j, Math.cos(a) * vel, Math.sin(a) * vel, vz);
    this.balon.tiro = true;
    this.emitir('tiro', { de: j, eq: j.eq });
  }

  patearLargo(j) {
    // el arquero busca a un compañero libre o la saca larga
    const libres = this.companeros(j).filter((c) => c.rol !== 'POR')
      .map((c) => ({ c, esp: Math.min(...this.rivales(j).map((r) => dist(r, c))) }))
      .sort((a, b) => b.esp - a.esp);
    const c = libres[(this.rnd() * 3) | 0].c;
    this.pasar(j, c);
  }

  // ------------------------------------------------------------------ movimiento
  moverJugadores(dt, quietos) {
    const b = this.balon;
    const futuro = { x: b.x + b.vx * 0.35, y: b.y + b.vy * 0.35 };
    const cazador = [null, null];
    if (!quietos) {
      for (let eq = 0; eq < 2; eq++) {
        if (b.dueno && b.dueno.eq === eq) continue;
        let mejor = null, md = 1e9;
        for (const j of this.jugadores) {
          if (j.eq !== eq || j.rol === 'POR') continue;
          const d = dist(j, futuro);
          if (d < md) { md = d; mejor = j; }
        }
        cazador[eq] = mejor;
      }
    }
    const posesion = b.dueno ? b.dueno.eq : (b.ultimo ? b.ultimo.eq : -1);

    for (const j of this.jugadores) {
      j.bloqueo = Math.max(0, j.bloqueo - dt);
      j.patadaT = Math.max(0, j.patadaT - dt);
      if (j.rol === 'POR' && !quietos) continue; // los arqueros tienen su propia lógica
      let tx, ty, vel = j.velMax;
      if (j === b.dueno) {
        if (quietos) { tx = j.x; ty = j.y; vel = 0; }
        else {
          // conduce hacia el arco esquivando al rival más cercano
          const arco = this.arcoRival(j);
          let dx = arco.x - j.x, dy = (arco.y - j.y) * 0.6;
          let rc = null, rd = 99;
          for (const r of this.rivales(j)) { const d = dist(r, j); if (d < rd) { rd = d; rc = r; } }
          if (rc && rd < 6) { const ex = j.x - rc.x, ey = j.y - rc.y; const k = (6 - rd) * 2.2; dx += ex * k; dy += ey * k; }
          const n = Math.hypot(dx, dy) || 1;
          tx = j.x + dx / n * 5; ty = j.y + dy / n * 5; vel = j.velMax * 0.86;
        }
      } else if (!quietos && b.receptor === j && !b.dueno) {
        tx = futuro.x; ty = futuro.y;
      } else if (!quietos && cazador[j.eq] === j) {
        tx = futuro.x; ty = futuro.y;
      } else {
        // posición de formación: se corre con el balón y se adelanta si su equipo la tiene
        const ataque = posesion === j.eq ? 7 : -4;
        tx = j.base.x * 0.7 + b.x * 0.42 + j.dir * ataque;
        ty = j.base.y * 0.85 + b.y * 0.22;
        if (j.rol === 'DEF') tx = j.dir > 0 ? Math.min(tx, b.x - 4) : Math.max(tx, b.x + 4);
        if (j.rol === 'DEL' && posesion === j.eq) tx += j.dir * 4;
        tx = clamp(tx, -MEDIO_L + 3, MEDIO_L - 3); ty = clamp(ty, -MEDIO_A + 2, MEDIO_A - 2);
        if (quietos && this.estado === 'saque') { tx = j.base.x * 0.9; ty = j.base.y; if (j === this.jugadores[this.saqueDeEquipo * 11 + 6]) { tx = j.x; ty = j.y; } }
        // separación entre compañeros
        for (const o of this.jugadores) {
          if (o === j || o.eq !== j.eq) continue;
          const d = dist(o, j);
          if (d < 5 && d > 0.01) { tx += (j.x - o.x) / d * (5 - d); ty += (j.y - o.y) / d * (5 - d); }
        }
        vel = j.velMax * 0.75;
      }
      this.dirigir(j, tx, ty, vel, dt);
    }
  }

  dirigir(j, tx, ty, vel, dt) {
    const dx = tx - j.x, dy = ty - j.y, d = Math.hypot(dx, dy);
    const v = Math.min(vel, d * 1.6);
    const dvx = d > 0.05 ? dx / d * v : 0, dvy = d > 0.05 ? dy / d * v : 0;
    const acc = 11 * dt;
    const ax = clamp(dvx - j.vx, -acc, acc), ay = clamp(dvy - j.vy, -acc, acc);
    j.vx += ax; j.vy += ay;
    j.x += j.vx * dt; j.y += j.vy * dt;
    const rapidez = Math.hypot(j.vx, j.vy);
    // mira hacia donde corre; si está casi quieto, mira el balón
    const objetivo = rapidez > 0.8 ? Math.atan2(j.vy, j.vx) : Math.atan2(this.balon.y - j.y, this.balon.x - j.x);
    let da = objetivo - j.ang; da = Math.atan2(Math.sin(da), Math.cos(da));
    j.ang += da * Math.min(1, dt * 9);
    j.fase = (j.fase + rapidez * dt * 0.42) % 1;
    j.pose = j.patadaT > 0 ? POSE_PATADA : j.estirada > 0 ? POSE_ESTIRADA : rapidez < 0.4 ? POSE_QUIETO : Math.floor(j.fase * 8) % 8;
  }

  arqueros(dt) {
    const b = this.balon;
    for (let eq = 0; eq < 2; eq++) {
      const g = this.arquero(eq);
      const lineaX = -g.dir * MEDIO_L;
      g.estirada = Math.max(0, g.estirada - dt);
      if (b.dueno === g) { this.dirigir(g, lineaX + g.dir * 6, 0, 3, dt); continue; }
      let tx = lineaX + g.dir * 1.2, ty = clamp(b.y * 0.3, -2.8, 2.8);
      const haciaMi = (b.vx * -g.dir) > 8 && !b.dueno;
      if (haciaMi) {
        const t = (lineaX - b.x) / b.vx;
        if (t > 0 && t < 1.4) {
          const yc = b.y + b.vy * t;
          if (Math.abs(yc) < 5) {
            ty = clamp(yc, -3.4, 3.4);
            if (g.estirada <= 0 && Math.abs(yc - g.y) > 0.9 && t < 0.5) {
              g.estirada = 0.7; g.ladoEstirada = yc > g.y ? 1 : -1;
              g.vy = g.ladoEstirada * 6.5;
            }
          }
        }
      } else if (Math.abs(b.x - lineaX) < 18 && !b.dueno && b.ultimo && b.ultimo.eq !== eq) {
        tx = lineaX + g.dir * 3;
      }
      if (g.estirada > 0) {
        g.y += g.vy * dt; g.vy *= Math.exp(-2.5 * dt);
        g.ang = g.dir > 0 ? 0 : Math.PI;
        g.pose = POSE_ESTIRADA;
      } else this.dirigir(g, tx, ty, g.velMax, dt);
      // atajada
      const alcance = g.estirada > 0 ? 1.9 : 1.1;
      if (!b.dueno && g.bloqueo <= 0 && b.z < 2.4 && Math.hypot(b.x - g.x, b.y - g.y) < alcance) {
        const rapido = Math.hypot(b.vx, b.vy);
        const pAtajar = b.tiro ? clamp(0.96 - (rapido - 20) * 0.03 - (g.estirada > 0 ? 0.08 : 0), 0.6, 0.95) : 1;
        if (this.rnd() < pAtajar) {
          if (b.tiro && this.rnd() < 0.5) {
            // rechazo
            this.patear(g, -b.vx * 0.3 + g.dir * 3, b.vy * 0.4 + (this.rnd() - 0.5) * 12, 2.5);
            this.emitir('atajada', { arquero: g, rechazo: true });
          } else {
            b.dueno = g; b.tiro = false; b.vx = b.vy = 0; g.decideT = 1.4;
            this.emitir('atajada', { arquero: g, rechazo: false });
          }
        } else g.bloqueo = 0.4;
      }
    }
  }

  recoger() {
    const b = this.balon;
    if (b.dueno || b.z > 0.8) return;
    let mejor = null, md = 0.75;
    for (const j of this.jugadores) {
      if (j.bloqueo > 0 || j.rol === 'POR') continue;
      const d = Math.hypot(j.x - b.x, j.y - b.y);
      if (d < md) { md = d; mejor = j; }
    }
    if (!mejor) return;
    // un tiro muy fuerte pasa entre las piernas de los defensas
    if (b.tiro && Math.hypot(b.vx, b.vy) > 18 && this.rnd() < 0.8) { mejor.bloqueo = 0.25; return; }
    b.dueno = mejor; b.ultimo = mejor; b.receptor = null; b.tiro = false; mejor.decideT = 0.15 + this.rnd() * 0.3;
  }

  quites(dt) {
    const b = this.balon, d0 = b.dueno;
    if (!d0 || d0.rol === 'POR') return;
    for (const r of this.rivales(d0)) {
      if (r.rol === 'POR' || r.bloqueo > 0) continue;
      if (dist(r, d0) < 1.0 && this.rnd() < 0.7 * dt) {
        const a = this.rnd() * Math.PI * 2;
        this.patear(r, Math.cos(a) * 5 + r.dir * 2, Math.sin(a) * 5, 0.5);
        d0.bloqueo = 0.7; r.patadaT = 0.3;
        this.emitir('quite', { de: r, a: d0 });
        return;
      }
    }
  }

  fueraDeJuego() {
    const b = this.balon;
    if (b.dueno) { b.dueno.x = clamp(b.dueno.x, -MEDIO_L + 0.5, MEDIO_L - 0.5); b.dueno.y = clamp(b.dueno.y, -MEDIO_A + 0.5, MEDIO_A - 0.5); return; }
    if (Math.abs(b.x) > MEDIO_L) {
      const lado = Math.sign(b.x);
      if (Math.abs(b.y) < 3.66 && b.z < 2.44) {
        const eq = lado > 0 ? 0 : 1;
        this.goles[eq]++;
        const autor = b.ultimo && b.ultimo.eq === eq ? b.ultimo : this.jugadores[eq * 11 + 9];
        this.estado = 'gol'; this.timer = 3.6; this.goleador = autor; this.ladoGol = lado;
        b.vx *= 0.15; b.vy *= 0.15; b.vz = 0; b.z = Math.min(b.z, 1);
        b.x = lado * (MEDIO_L + 1.2);
        this.emitir('gol', { eq, autor, minuto: Math.floor(this.reloj / 60) + 1 });
        return;
      }
      // saque de arco: el arquero la pone en juego
      const defensor = lado > 0 ? 1 : 0;
      const g = this.arquero(defensor);
      this.reanudar(g, lado * (MEDIO_L - 5.5), 0);
      return;
    }
    if (Math.abs(b.y) > MEDIO_A) {
      const eq = b.ultimo ? 1 - b.ultimo.eq : 0;
      const y = Math.sign(b.y) * (MEDIO_A - 0.3), x = clamp(b.x, -MEDIO_L + 2, MEDIO_L - 2);
      let mejor = null, md = 1e9;
      for (const j of this.jugadores) if (j.eq === eq && j.rol !== 'POR') { const d = Math.hypot(j.x - x, j.y - y); if (d < md) { md = d; mejor = j; } }
      this.reanudar(mejor, x, y);
    }
  }

  reanudar(j, x, y) {
    const b = this.balon;
    j.x = x; j.y = y; j.vx = j.vy = 0;
    j.ang = Math.atan2(-y * 0.5, j.dir * 10);
    Object.assign(b, { x, y, z: 0, vx: 0, vy: 0, vz: 0, dueno: j, receptor: null, tiro: false });
    b.ultimo = j;
    this.estado = 'reanudar'; this.timer = 1.0;
  }

  moverCelebracion(dt) {
    const g = this.goleador;
    const esquina = { x: this.ladoGol * (MEDIO_L - 2), y: (g.y >= 0 ? 1 : -1) * (MEDIO_A - 2) };
    for (const j of this.jugadores) {
      j.bloqueo = 1; j.estirada = Math.max(0, j.estirada - dt);
      if (j === g) this.dirigir(j, esquina.x, esquina.y, 7.5, dt);
      else if (j.eq === g.eq && j.rol !== 'POR') this.dirigir(j, g.x - (g.x - esquina.x) * 0.1 + (j.i % 3 - 1) * 1.5, g.y + ((j.i % 4) - 1.5) * 1.4, 7, dt);
      else this.dirigir(j, j.x, j.y, 0, dt);
    }
  }

  // Foto del instante: lo que se dibuja y lo que guarda la repetición.
  foto(out) {
    const b = this.balon;
    out[0] = b.x; out[1] = b.y; out[2] = b.z; out[3] = b.giro; out[4] = b.dueno ? b.dueno.i : -1;
    let k = 5;
    for (const j of this.jugadores) {
      out[k++] = j.x; out[k++] = j.y; out[k++] = j.ang; out[k++] = j.pose; out[k++] = j.ladoEstirada; out[k++] = Math.hypot(j.vx, j.vy);
    }
    return out;
  }
}
Partido.TAM_FOTO = 5 + 22 * 6;

function distSegmento(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1);
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}
