// arte.js — Todo el arte se dibuja con canvas al arrancar el juego.
// No se descarga ni una imagen: por eso el juego pesa poco y funciona sin internet.
// Cada función crea una textura de Phaser a partir de un <canvas>.

const PX = 10;                       // píxeles de mundo por metro
const CAMPO = { L: 105, A: 68 };     // medidas reglamentarias (metros)
const MEDIO_L = CAMPO.L / 2, MEDIO_A = CAMPO.A / 2;
const SOL = { x: 0.55, y: 0.75 };    // hacia dónde caen las sombras (tarde, sol arriba a la izquierda)

const KITS = {
  local:  { camiseta: '#1f7a99', brillo: '#56b7d6', sombra: '#0f4558', short: '#f3f1ea', media: '#1f7a99', guante: null },
  visita: { camiseta: '#e5713a', brillo: '#ffab7a', sombra: '#9c4118', short: '#24242c', media: '#e5713a', guante: null },
  arqL:   { camiseta: '#c9d62b', brillo: '#eef37a', sombra: '#7d8612', short: '#1d1d22', media: '#c9d62b', guante: '#f6f6f6' },
  arqV:   { camiseta: '#7a5bd4', brillo: '#ab95f0', sombra: '#43308a', short: '#1d1d22', media: '#7a5bd4', guante: '#ffd23f' },
};
const KIT_ORDEN = ['local', 'visita', 'arqL', 'arqV'];
const PIELES = ['#f0c6a0', '#c68b5e', '#7b4c2f'];
const PELOS = ['#1b1410', '#4b2f1c', '#2d2d2d', '#8b5a2b'];

// Poses del cuerpo: 0–7 carrera, 8 quieto, 9 patada, 10 estirada del arquero
const POSES = 11;
const POSE_QUIETO = 8, POSE_PATADA = 9, POSE_ESTIRADA = 10;

const ARTE = {
  // Un número pseudoaleatorio con semilla: el estadio sale igual en cada carga.
  azar(semilla) {
    let s = semilla >>> 0;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  },

  lienzo(escena, clave, w, h) {
    const t = escena.textures.createCanvas(clave, w, h);
    return { t, ctx: t.getContext() };
  },

  // ---------------------------------------------------------------- cuerpo
  // Cuadros de 128 px = 1,6 m (80 px por metro). El jugador mira hacia +x.
  cuerpos(escena) {
    const F = 128, M = 80;
    const cols = POSES, filas = KIT_ORDEN.length * PIELES.length;
    const { t, ctx } = ARTE.lienzo(escena, 'cuerpos', cols * F, filas * F);

    const capsula = (x1, y1, x2, y2, ancho, color) => {
      ctx.strokeStyle = color; ctx.lineWidth = ancho; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    };

    KIT_ORDEN.forEach((kn, ki) => {
      const kit = KITS[kn];
      PIELES.forEach((piel, pi) => {
        const fila = ki * PIELES.length + pi;
        for (let p = 0; p < POSES; p++) {
          ctx.save();
          ctx.translate(p * F + F / 2, fila * F + F / 2);
          ctx.scale(M, M); // desde aquí todo va en metros

          let s = 0, giro = 0;
          if (p < 8) { s = Math.sin(p / 8 * Math.PI * 2); giro = s * 0.14; }

          // --- piernas (debajo del tronco)
          const pierna = (lado, avance) => {
            const hy = lado * 0.105, fx = avance, fy = lado * 0.12;
            capsula(0, hy, fx * 0.45, hy + (fy - hy) * 0.45, 0.13, kit.short);
            capsula(fx * 0.4, hy + (fy - hy) * 0.4, fx * 0.75, hy + (fy - hy) * 0.75, 0.1, piel);
            capsula(fx * 0.7, hy + (fy - hy) * 0.7, fx, fy, 0.095, kit.media);
            // botín: elipse oscura con brillo
            ctx.save(); ctx.translate(fx + 0.06, fy);
            ctx.fillStyle = '#121216';
            ctx.beginPath(); ctx.ellipse(0, 0, 0.12, 0.055, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.25)';
            ctx.beginPath(); ctx.ellipse(0.03, -0.015, 0.05, 0.018, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          };
          if (p === POSE_PATADA) { pierna(-1, -0.18); pierna(1, 0.52); }
          else if (p === POSE_ESTIRADA) { pierna(-1, -0.35); pierna(1, -0.2); }
          else { pierna(-1, s * 0.34); pierna(1, -s * 0.34); }

          // --- brazos
          const brazo = (lado, mx, my) => {
            const sy = lado * 0.2;
            capsula(0, sy, mx * 0.35, sy + (my - sy) * 0.35, 0.1, kit.camiseta);
            capsula(mx * 0.3, sy + (my - sy) * 0.3, mx, my, 0.075, piel);
            ctx.fillStyle = kit.guante || piel;
            ctx.beginPath(); ctx.arc(mx, my, kit.guante ? 0.065 : 0.045, 0, Math.PI * 2); ctx.fill();
          };
          if (p === POSE_ESTIRADA) { brazo(-1, 0.25, -0.75); brazo(1, 0.05, -0.62); }
          else if (p === POSE_PATADA) { brazo(-1, 0.18, -0.36); brazo(1, -0.22, 0.34); }
          else { brazo(-1, -s * 0.24 + 0.02, -0.27); brazo(1, s * 0.24 + 0.02, 0.27); }

          // --- tronco: hombros con volumen (degradado radial) y un leve giro
          ctx.save(); ctx.rotate(giro);
          const g = ctx.createRadialGradient(-0.02, -0.03, 0.02, 0, 0, 0.26);
          g.addColorStop(0, kit.brillo); g.addColorStop(0.55, kit.camiseta); g.addColorStop(1, kit.sombra);
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.ellipse(0, 0, 0.14, 0.24, 0, 0, Math.PI * 2); ctx.fill();
          // vivos en los hombros y cuello
          ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.018;
          ctx.beginPath(); ctx.ellipse(0, 0, 0.12, 0.215, 0, -0.5, 0.5); ctx.stroke();
          ctx.beginPath(); ctx.ellipse(0, 0, 0.12, 0.215, 0, Math.PI - 0.5, Math.PI + 0.5); ctx.stroke();
          ctx.fillStyle = kit.sombra;
          ctx.beginPath(); ctx.ellipse(0.075, 0, 0.035, 0.07, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
          ctx.restore();
        }
      });
    });
    t.refresh();
    for (let f = 0; f < filas; f++) for (let p = 0; p < POSES; p++) t.add(`c${f}_${p}`, 0, p * F, f * F, F, F);
  },

  // ---------------------------------------------------------------- cabeza
  // 64 px = 0,8 m. Pelo atrás, cara adelante (+x), orejas a los lados.
  cabezas(escena) {
    const F = 64, M = 80;
    const { t, ctx } = ARTE.lienzo(escena, 'cabezas', PIELES.length * PELOS.length * F, F);
    let i = 0;
    PIELES.forEach((piel) => PELOS.forEach((pelo) => {
      ctx.save(); ctx.translate(i * F + F / 2, F / 2); ctx.scale(M, M);
      // orejas
      ctx.fillStyle = piel;
      ctx.beginPath(); ctx.ellipse(0.005, -0.1, 0.025, 0.02, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0.005, 0.1, 0.025, 0.02, 0, 0, Math.PI * 2); ctx.fill();
      // cara con volumen
      const g = ctx.createRadialGradient(0.03, -0.02, 0.01, 0.01, 0, 0.12);
      g.addColorStop(0, '#ffffff22'); g.addColorStop(0.15, piel); g.addColorStop(1, ARTE.oscurecer(piel, 0.35));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0.015, 0, 0.105, 0.09, 0, 0, Math.PI * 2); ctx.fill();
      // nariz
      ctx.fillStyle = ARTE.oscurecer(piel, 0.12);
      ctx.beginPath(); ctx.ellipse(0.115, 0, 0.022, 0.016, 0, 0, Math.PI * 2); ctx.fill();
      // pelo: casquete que cubre la parte de atrás
      const gp = ctx.createRadialGradient(-0.03, -0.02, 0.01, -0.01, 0, 0.12);
      gp.addColorStop(0, ARTE.aclarar(pelo, 0.25)); gp.addColorStop(1, pelo);
      ctx.fillStyle = gp;
      ctx.beginPath(); ctx.ellipse(-0.012, 0, 0.1, 0.088, 0, Math.PI * 0.38, Math.PI * 1.62); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0.01, 0, 0.085, 0.084, 0, Math.PI * 0.6, Math.PI * 1.4); ctx.fill();
      ctx.restore();
      t.add(`h${i}`, 0, i * F, 0, F, F);
      i++;
    }));
    t.refresh();
  },

  // ---------------------------------------------------------------- sombra suave
  sombra(escena) {
    const { t, ctx } = ARTE.lienzo(escena, 'sombra', 64, 64);
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(8,20,10,0.55)'); g.addColorStop(0.6, 'rgba(8,20,10,0.25)'); g.addColorStop(1, 'rgba(8,20,10,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); t.refresh();
  },

  // ---------------------------------------------------------------- balón
  // 4 cuadros con los paneles corridos: al alternarlos parece que rueda.
  balon(escena) {
    const F = 64;
    const { t, ctx } = ARTE.lienzo(escena, 'balon', F * 4, F);
    for (let k = 0; k < 4; k++) {
      ctx.save(); ctx.translate(k * F + 32, 32);
      ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.save(); ctx.clip();
      ctx.fillStyle = '#f7f7f2'; ctx.fillRect(-30, -30, 60, 60);
      ctx.fillStyle = '#1e2430';
      const desp = k * 9;
      for (let a = -2; a < 4; a++) for (let b = -1; b < 2; b++) {
        const cx = a * 18 + desp - 18 + (b & 1 ? 9 : 0), cy = b * 17;
        ctx.beginPath();
        for (let v = 0; v < 5; v++) {
          const an = v / 5 * Math.PI * 2 - Math.PI / 2;
          const px = cx + Math.cos(an) * 6.5, py = cy + Math.sin(an) * 6.5;
          v ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.fill();
      }
      const g = ctx.createRadialGradient(-10, -10, 2, 0, 0, 30);
      g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = g; ctx.fillRect(-30, -30, 60, 60);
      ctx.restore(); ctx.restore();
      t.add(`b${k}`, 0, k * F, 0, F, F);
    }
    t.refresh();
  },

  // ---------------------------------------------------------------- césped
  // 20 px por metro: corte en franjas, grano, desgaste en las áreas y líneas con halo.
  cesped(escena) {
    const R = 20, W = 120, H = 82; // metros (incluye la franja fuera de la cancha)
    const { t, ctx } = ARTE.lienzo(escena, 'cesped', W * R, H * R);
    const rnd = ARTE.azar(7);
    const X = (m) => (m + W / 2) * R, Y = (m) => (m + H / 2) * R;

    // franjas de corte
    const franja = CAMPO.L / 20;
    for (let i = -12; i < 12; i++) {
      ctx.fillStyle = i & 1 ? '#3b8a37' : '#347c31';
      ctx.fillRect(X(i * franja), 0, franja * R + 1, H * R);
    }
    // borde exterior un poco más oscuro
    ctx.fillStyle = 'rgba(10,40,12,0.28)';
    ctx.fillRect(0, 0, W * R, Y(-MEDIO_A - 1.5));
    ctx.fillRect(0, Y(MEDIO_A + 1.5), W * R, H * R);
    ctx.fillRect(0, 0, X(-MEDIO_L - 1.5), H * R);
    ctx.fillRect(X(MEDIO_L + 1.5), 0, W * R, H * R);

    // desgaste: el pasto se gasta frente a los arcos y en el centro
    const gasto = (mx, my, r, a) => {
      const g = ctx.createRadialGradient(X(mx), Y(my), 0, X(mx), Y(my), r * R);
      g.addColorStop(0, `rgba(120,98,52,${a})`); g.addColorStop(1, 'rgba(120,98,52,0)');
      ctx.fillStyle = g; ctx.fillRect(X(mx - r), Y(my - r), r * 2 * R, r * 2 * R);
    };
    gasto(-50, 0, 7, 0.28); gasto(50, 0, 7, 0.28); gasto(0, 0, 6, 0.12);
    gasto(-41, 0, 4, 0.14); gasto(41, 0, 4, 0.14);

    // grano: una variación pequeña por píxel
    const img = ctx.getImageData(0, 0, W * R, H * R), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() - 0.5) * 16 + ((i >> 2) % 7 === 0 ? 5 : 0);
      d[i] += n * 0.6; d[i + 1] += n; d[i + 2] += n * 0.4;
    }
    ctx.putImageData(img, 0, 0);

    // líneas: primero un halo suave, después la línea nítida
    const lineas = (ancho, color, blur) => {
      ctx.save();
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = ancho * R;
      ctx.shadowColor = 'rgba(255,255,255,0.5)'; ctx.shadowBlur = blur;
      const rect = (x, y, w, h) => ctx.strokeRect(X(x), Y(y), w * R, h * R);
      rect(-MEDIO_L, -MEDIO_A, CAMPO.L, CAMPO.A);
      ctx.beginPath(); ctx.moveTo(X(0), Y(-MEDIO_A)); ctx.lineTo(X(0), Y(MEDIO_A)); ctx.stroke();
      ctx.beginPath(); ctx.arc(X(0), Y(0), 9.15 * R, 0, Math.PI * 2); ctx.stroke();
      for (const s of [-1, 1]) {
        const gx = s * MEDIO_L;
        rect(s < 0 ? gx : gx - 16.5, -20.16, 16.5, 40.32);
        rect(s < 0 ? gx : gx - 5.5, -9.16, 5.5, 18.32);
        const px = gx - s * 11, ang = Math.acos(5.5 / 9.15);
        ctx.beginPath();
        if (s < 0) ctx.arc(X(px), Y(0), 9.15 * R, -ang, ang);
        else ctx.arc(X(px), Y(0), 9.15 * R, Math.PI - ang, Math.PI + ang);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(X(px), Y(0), 0.2 * R, 0, Math.PI * 2); ctx.fill();
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          const cy = sy * MEDIO_A, a0 = s < 0 ? (sy < 0 ? 0 : -Math.PI / 2) : (sy < 0 ? Math.PI / 2 : Math.PI);
          ctx.arc(X(gx), Y(cy), 1 * R, a0, a0 + Math.PI / 2); ctx.stroke();
        }
      }
      ctx.beginPath(); ctx.arc(X(0), Y(0), 0.25 * R, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    lineas(0.12, 'rgba(255,255,255,0.9)', 6);

    // vallas publicitarias alrededor (texto propio, sin marcas reales)
    const textos = ['JMD LEARNING', 'READY SET GO', 'HECHO CON PHASER', 'HACKATHON JMD', 'TU JUEGO AQUÍ'];
    const colores = [['#0d2b45', '#2ec4b6'], ['#2a0f3d', '#ffbe0b'], ['#10261a', '#8ac926'], ['#3a0d0d', '#ff6b35']];
    const valla = (x, y, w, h, rot, k) => {
      ctx.save(); ctx.translate(X(x), Y(y)); ctx.rotate(rot);
      const [fondo, letra] = colores[k % colores.length];
      const g = ctx.createLinearGradient(0, -h * R / 2, 0, h * R / 2);
      g.addColorStop(0, ARTE.aclarar(fondo, 0.25)); g.addColorStop(1, fondo);
      ctx.fillStyle = g; ctx.fillRect(-w * R / 2, -h * R / 2, w * R, h * R);
      ctx.fillStyle = letra; ctx.font = `800 ${h * R * 0.62}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(textos[k % textos.length], 0, 1);
      ctx.restore();
    };
    let k = 0;
    for (let x = -51; x < 52; x += 12) { valla(x + 6, -MEDIO_A - 4.6, 11.6, 0.9, 0, k++); valla(x + 6, MEDIO_A + 4.6, 11.6, 0.9, 0, k++); }
    for (let y = -28; y < 29; y += 12) { valla(-MEDIO_L - 4.6, y + 6, 11.6, 0.9, -Math.PI / 2, k++); valla(MEDIO_L + 4.6, y + 6, 11.6, 0.9, Math.PI / 2, k++); }
    // sombra de las vallas sobre el pasto
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(X(-MEDIO_L + 0.5), Y(MEDIO_A + 5.05), CAMPO.L * R, 0.5 * R);
    t.refresh();
    return { w: W, h: H };
  },

  // ---------------------------------------------------------------- tribunas
  // 10 px por metro. Gradas con escalones, techo y dos cuadros de hinchada
  // (sentada y saltando) que se alternan cuando hay emoción.
  tribunas(escena) {
    const R = 10, W = 170, H = 128;
    const X = (m) => (m + W / 2) * R, Y = (m) => (m + H / 2) * R;
    const rnd = ARTE.azar(42);
    const { t, ctx } = ARTE.lienzo(escena, 'tribunas', W * R, H * R);
    // estructura
    ctx.fillStyle = '#23272e'; ctx.fillRect(0, 0, W * R, H * R);
    const ix = 60, iy = 41, ex = 80, ey = 60; // borde interior y exterior de la grada
    for (let f = 0; f < 22; f++) {
      const d = f * 0.85;
      const tono = 60 + (f % 2) * 8 + f * 1.2;
      ctx.strokeStyle = `rgb(${tono},${tono + 4},${tono + 12})`; ctx.lineWidth = 0.85 * R;
      ctx.strokeRect(X(-ix - d - 0.4), Y(-iy - d - 0.4), (2 * (ix + d) + 0.8) * R, (2 * (iy + d) + 0.8) * R);
    }
    // escaleras que cortan la grada
    ctx.fillStyle = 'rgba(200,200,205,0.18)';
    for (let x = -54; x <= 54; x += 18) { ctx.fillRect(X(x - 0.6), Y(-ey), 1.2 * R, (ey - iy) * R); ctx.fillRect(X(x - 0.6), Y(iy), 1.2 * R, (ey - iy) * R); }
    for (let y = -36; y <= 36; y += 18) { ctx.fillRect(X(-ex), Y(y - 0.6), (ex - ix) * R, 1.2 * R); ctx.fillRect(X(ix), Y(y - 0.6), (ex - ix) * R, 1.2 * R); }
    // techo con sombra hacia adentro
    const techo = ctx.createLinearGradient(0, Y(-ey), 0, Y(-ey + 6));
    techo.addColorStop(0, 'rgba(5,8,12,0.85)'); techo.addColorStop(1, 'rgba(5,8,12,0)');
    ctx.fillStyle = techo; ctx.fillRect(0, Y(-ey), W * R, 6 * R);
    // banco de suplentes
    for (const s of [-1, 1]) {
      ctx.fillStyle = 'rgba(180,200,220,0.35)'; ctx.fillRect(X(s * 9 - 4), Y(iy - 0.2), 8 * R, 2.2 * R);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(X(s * 9 - 4), Y(iy - 0.2), 8 * R, 2.2 * R);
    }
    // torres de luz en las esquinas
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      ctx.fillStyle = '#3a3f48'; ctx.fillRect(X(sx * 74 - 3), Y(sy * 54 - 1.5), 6 * R, 3 * R);
      ctx.fillStyle = '#e9edf2';
      for (let i = 0; i < 4; i++) ctx.fillRect(X(sx * 74 - 2.6 + i * 1.4), Y(sy * 54 - 1), 1 * R, 2 * R);
    }
    ctx.clearRect(X(-ix + 0.2), Y(-iy + 0.2), (2 * ix - 0.4) * R, (2 * iy - 0.4) * R);
    t.refresh();

    // hinchada: dos cuadros
    const hinch = escena.textures.createCanvas('hinchada', W * R, H * R * 2);
    const hc = hinch.getContext();
    const camisetas = ['#1f7a99', '#56b7d6', '#f3f1ea', '#1f7a99', '#e5713a', '#ffab7a', '#2d2d2d', '#c43c3c', '#f0d43a', '#3d5a80'];
    const personas = [];
    for (let f = 0; f < 21; f++) {
      const d = f * 0.85 + 0.45;
      const perim = [];
      for (let x = -ix - d; x < ix + d; x += 0.6) { perim.push([x, -iy - d]); perim.push([x, iy + d]); }
      for (let y = -iy - d; y < iy + d; y += 0.6) { perim.push([-ix - d, y]); perim.push([ix + d, y]); }
      for (const [x, y] of perim) {
        if (rnd() < 0.14) continue;
        // los de la mitad local van más de celeste, los de la otra mitad más de naranja
        let c = camisetas[(rnd() * camisetas.length) | 0];
        if (rnd() < 0.45) c = x < 0 ? '#1f7a99' : '#e5713a';
        personas.push({ x, y, c, piel: PIELES[(rnd() * 3) | 0], pelo: PELOS[(rnd() * 4) | 0], salta: rnd() < 0.55 });
      }
    }
    for (let cuadro = 0; cuadro < 2; cuadro++) {
      const oy = cuadro * H * R;
      for (const p of personas) {
        const arriba = cuadro === 1 && p.salta;
        const px = X(p.x), py = Y(p.y) + oy - (arriba ? 1.5 : 0);
        hc.fillStyle = p.c; hc.fillRect(px - 2.5, py - 1.4, 5, 2.8);
        if (arriba) { hc.fillStyle = p.piel; hc.fillRect(px - 3.4, py - 3.5, 1.2, 2.4); hc.fillRect(px + 2.2, py - 3.5, 1.2, 2.4); }
        hc.fillStyle = p.pelo; hc.fillRect(px - 1.2, py - 1.2, 2.4, 2.4);
      }
    }
    hinch.refresh();
    hinch.add('h0', 0, 0, 0, W * R, H * R);
    hinch.add('h1', 0, 0, H * R, W * R, H * R);
    return { w: W, h: H };
  },

  // ---------------------------------------------------------------- arco
  // 40 px por metro. Red con cuadrícula, postes y travesaño con volumen.
  arco(escena) {
    const R = 40, prof = 2.4, ancho = 7.32 + 0.24;
    const w = Math.ceil((prof + 0.3) * R), h = Math.ceil((ancho + 0.4) * R);
    const { t, ctx } = ARTE.lienzo(escena, 'arco', w, h);
    // el arco del dibujo mira hacia +x: la línea de gol está a la derecha
    const lx = w - 0.15 * R, y0 = 0.2 * R, y1 = h - 0.2 * R;
    ctx.fillStyle = 'rgba(240,240,240,0.08)'; ctx.fillRect(lx - prof * R, y0, prof * R, y1 - y0);
    ctx.strokeStyle = 'rgba(245,245,245,0.55)'; ctx.lineWidth = 1.2;
    for (let x = lx - prof * R; x <= lx; x += 0.22 * R) { ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); }
    for (let y = y0; y <= y1; y += 0.22 * R) { ctx.beginPath(); ctx.moveTo(lx - prof * R, y); ctx.lineTo(lx, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3;
    ctx.strokeRect(lx - prof * R, y0, prof * R, y1 - y0);
    // travesaño (más alto que todos: se dibuja encima de los jugadores)
    const g = ctx.createLinearGradient(lx - 6, 0, lx + 6, 0);
    g.addColorStop(0, '#9aa0a6'); g.addColorStop(0.45, '#ffffff'); g.addColorStop(1, '#b9bec4');
    ctx.fillStyle = g; ctx.fillRect(lx - 5, y0 - 4, 10, y1 - y0 + 8);
    t.refresh();
    return { w: w / R, h: h / R, lineaX: lx / R };
  },

  // sombra de la tribuna sobre la cancha (se pone por encima de los jugadores)
  sombraTribuna(escena) {
    const R = 4, W = 130, H = 26;
    const { t, ctx } = ARTE.lienzo(escena, 'sombraTribuna', W * R, H * R);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(W * R, 0); ctx.lineTo(W * R, 13 * R); ctx.lineTo(0, 22 * R); ctx.closePath();
    ctx.fillStyle = 'rgba(10,22,48,0.32)';
    ctx.filter = 'blur(6px)'; ctx.fill(); ctx.filter = 'none';
    t.refresh();
    return { w: W, h: H };
  },

  banderin(escena) {
    const { t, ctx } = ARTE.lienzo(escena, 'banderin', 48, 48);
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(24, 24); ctx.lineTo(44, 14); ctx.lineTo(42, 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(24, 24, 3, 0, Math.PI * 2); ctx.fill();
    t.refresh();
  },

  oscurecer(hex, k) { return ARTE.mezclar(hex, '#000000', k); },
  aclarar(hex, k) { return ARTE.mezclar(hex, '#ffffff', k); },
  mezclar(a, b, k) {
    const pa = parseInt(a.slice(1, 7), 16), pb = parseInt(b.slice(1, 7), 16);
    const c = (s) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
    return '#' + ((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1);
  },
};
