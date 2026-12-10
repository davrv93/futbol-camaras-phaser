// main.js — Escena Mundo (cancha + 5 cámaras) y escena Hud (marcador, etiquetas, ayuda).
// La idea central: en Phaser una escena puede tener VARIAS cámaras. Cada cámara mira el
// mismo mundo con su propio encuadre, zoom y giro, y se dibuja en su propio rectángulo.

const VISTAS = [
  { id: 'tv',      nombre: 'TV principal',    tecla: '1' },
  { id: 'hombro',  nombre: 'Al hombro',       tecla: '2' },
  { id: 'arco',    nombre: 'Detrás del arco', tecla: '3' },
  { id: 'tactica', nombre: 'Táctica cenital', tecla: '4' },
  { id: 'dron',    nombre: 'Dron',            tecla: '5' },
];
const PASO = 1 / 60;
const SEG_REPE = 8;
const ESC_J = 1.4; // los jugadores se dibujan un poco más grandes que en la realidad: se leen mejor
const EQUIPOS = [{ sigla: 'JMD', color: '#1f7a99' }, { sigla: 'AND', color: '#e5713a' }];

class Mundo extends Phaser.Scene {
  constructor() { super('Mundo'); }

  create() {
    this.cameras.main.setBackgroundColor('#101418');
    // ---------- arte (todo se dibuja aquí, sin archivos de imagen)
    ARTE.cuerpos(this); ARTE.cabezas(this); ARTE.sombra(this); ARTE.balon(this); ARTE.banderin(this);
    const tri = ARTE.tribunas(this), ces = ARTE.cesped(this), arco = ARTE.arco(this), st = ARTE.sombraTribuna(this);

    this.add.image(0, 0, 'tribunas').setScale(PX / 10).setDepth(0);
    this.hinchada = this.add.image(0, 0, 'hinchada', 'h0').setScale(PX / 10).setDepth(1);
    this.add.image(0, 0, 'cesped').setScale(PX / 20).setDepth(2);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) this.add.image(sx * MEDIO_L * PX, sy * MEDIO_A * PX, 'banderin').setScale(1.2 * PX / 48).setDepth(14);
    this.arcos = [-1, 1].map((s) => this.add.image(s * MEDIO_L * PX, 0, 'arco')
      .setOrigin(arco.lineaX / arco.w, 0.5).setScale(s * PX / 40, PX / 40).setDepth(15));
    this.add.image(0, -41 * PX, 'sombraTribuna').setOrigin(0.5, 0).setScale(PX / 4).setDepth(18);

    // ---------- jugadores y balón
    this.partido = new Partido(Date.now() & 0xffff);
    this.sprites = this.partido.jugadores.map((j) => {
      const kit = j.rol === 'POR' ? 2 + j.eq : j.eq;
      return {
        fila: kit * PIELES.length + j.piel,
        sombra: this.add.image(0, 0, 'sombra').setDepth(5),
        cuerpo: this.add.image(0, 0, 'cuerpos', 'c0_8').setScale(ESC_J * 1.6 * PX / 128).setDepth(10),
        cabeza: this.add.image(0, 0, 'cabezas', `h${j.piel * PELOS.length + j.pelo}`).setScale(ESC_J * 0.8 * PX / 64).setDepth(11),
      };
    });
    this.sombraBalon = this.add.image(0, 0, 'sombra').setDepth(6);
    this.balon = this.add.image(0, 0, 'balon', 'b0').setDepth(12);
    this.balonAng = 0;

    // capa táctica: solo la ve la cámara cenital
    this.tactica = this.add.graphics().setDepth(25);

    // ---------- cámaras: una por vista
    this.camaras = {};
    VISTAS.forEach((v, i) => {
      const cam = i === 0 ? this.cameras.main : this.cameras.add(0, 0, 10, 10);
      cam.setBackgroundColor('#101418');
      cam.vista = v; cam.rot = 0; cam.cx = 0; cam.cy = 0; cam.zoomSuave = 1;
      cam.rect = { x: 0, y: 0, w: 10, h: 10 }; cam.meta = { x: 0, y: 0, w: 10, h: 10 };
      if (v.id !== 'tactica') cam.ignore(this.tactica);
      this.camaras[v.id] = cam;
    });
    this.slots = ['tv', 'hombro', 'arco', 'tactica'];   // [principal, pip1, pip2, pip3]; 'dron' empieza oculta
    this.calidad = this.renderer.type === Phaser.WEBGL;
    this.aplicarEfectos();
    this.reordenar(true);
    this.scale.on('resize', () => this.reordenar(true));

    // ---------- estado de transmisión
    this.fotos = Array.from({ length: SEG_REPE * 60 }, () => new Float32Array(Partido.TAM_FOTO));
    this.iFoto = 0; this.nFotos = 0;
    this.foto = new Float32Array(Partido.TAM_FOTO); this.fotoPrev = new Float32Array(Partido.TAM_FOTO);
    this.partido.foto(this.foto); this.fotoPrev.set(this.foto);
    this.acum = 0; this.pausa = false; this.repe = null; this.director = true; this.dirHasta = 0;
    this.emocion = 0; this.ladoArco = 1;

    const p = this.partido;
    p.on('tiro', (d) => {
      this.emocion = Math.max(this.emocion, 1.4);
      if (this.director) { this.ladoArco = d.de.dir; this.alPrincipal('arco'); this.dirHasta = p.t + 2.6; }
      this.events.emit('aviso', `Remate de ${d.de.nombre}`);
    });
    p.on('atajada', (d) => this.events.emit('aviso', d.rechazo ? `¡Rechaza ${d.arquero.nombre}!` : `Atrapa ${d.arquero.nombre}`));
    p.on('gol', (d) => {
      this.emocion = 6; this.ladoArco = p.ladoGol; this.iGol = this.iFoto;
      this.tweens.add({ targets: this.arcos[p.ladoGol > 0 ? 1 : 0], scaleX: (p.ladoGol > 0 ? 1 : -1) * PX / 40 * 1.25, duration: 160, yoyo: true, repeat: 1 });
      this.camaras.tv.shake(350, 0.006);
      if (this.director) { this.alPrincipal('arco'); this.time.delayedCall(1300, () => this.director && this.alPrincipal('hombro')); }
      this.events.emit('gol', d);
    });
    p.on('finGol', () => this.empezarRepe(true));

    // ---------- teclado
    const kb = this.input.keyboard;
    VISTAS.forEach((v) => kb.on(`keydown-${['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'][+v.tecla - 1]}`, () => { this.director = false; this.alPrincipal(v.id); }));
    kb.on('keydown-D', () => { this.director = !this.director; if (this.director) this.alPrincipal('tv'); this.events.emit('director', this.director); });
    kb.on('keydown-R', () => this.empezarRepe(false));
    kb.on('keydown-P', () => { this.pausa = !this.pausa; });
    kb.on('keydown-Q', () => { this.calidad = !this.calidad; this.aplicarEfectos(); this.events.emit('aviso', this.calidad ? 'Efectos de imagen: sí' : 'Efectos de imagen: no (más liviano)'); });
    this.scene.launch('Hud');
    window.JUEGO = this; // para probar desde la consola
  }

  // Efectos de transmisión: viñeta y un leve contraste. Se apagan con Q en PCs modestas.
  aplicarEfectos() {
    if (this.renderer.type !== Phaser.WEBGL) return;
    for (const cam of Object.values(this.camaras)) {
      cam.postFX.clear();
      if (!this.calidad) continue;
      cam.postFX.addVignette(0.5, 0.5, 0.92, 0.28);
      const cm = cam.postFX.addColorMatrix();
      cm.saturate(0.12); cm.contrast(0.06, true);
    }
  }

  // ---------- reparto de cámaras en pantalla
  alPrincipal(id) {
    const i = this.slots.indexOf(id);
    if (i === 0) return;
    if (i > 0) this.slots[i] = this.slots[0]; // intercambia con la principal
    this.slots[0] = id;
    this.reordenar(false);
    this.camaras[id].flash(160, 255, 255, 255, true);
    this.events.emit('vistas');
  }

  rectangulos() {
    const W = this.scale.width, H = this.scale.height, m = Math.round(Math.min(W, H) * 0.02);
    const r = [{ x: 0, y: 0, w: W, h: H }];
    if (W >= H) {
      const pw = Math.round(W * 0.235), ph = Math.round(pw * 9 / 16);
      for (let i = 0; i < 3; i++) r.push({ x: W - pw - m, y: m + i * (ph + m), w: pw, h: ph });
    } else {
      const pw = Math.round((W - m * 4) / 3), ph = Math.round(pw * 3 / 4);
      for (let i = 0; i < 3; i++) r.push({ x: m + i * (pw + m), y: H - ph - m - 34, w: pw, h: ph });
    }
    return r;
  }

  reordenar(inmediato) {
    const r = this.rectangulos();
    for (const v of VISTAS) {
      const cam = this.camaras[v.id], s = this.slots.indexOf(v.id);
      cam.setVisible(s >= 0);
      if (s < 0) continue;
      cam.meta = { ...r[s] };
      if (inmediato) cam.rect = { ...r[s] };
    }
    // la principal se dibuja primero y las pequeñas encima
    const lista = this.cameras.cameras;
    lista.sort((a, b) => this.slots.indexOf(a.vista.id) - this.slots.indexOf(b.vista.id));
    const ocultas = lista.filter((c) => this.slots.indexOf(c.vista.id) < 0);
    this.cameras.cameras = lista.filter((c) => this.slots.indexOf(c.vista.id) >= 0).concat(ocultas);
  }

  // ---------- repetición
  empezarRepe(trasGol) {
    if (this.repe || this.nFotos < 120) return;
    const total = Math.min(this.nFotos, SEG_REPE * 60);
    const fin = trasGol ? this.iGol + 20 : this.iFoto;
    const largo = trasGol ? 4.2 * 60 : Math.min(total, 5 * 60);
    const minimo = this.iFoto - Math.min(this.nFotos, this.fotos.length) + 1; // no leer fotos que aún no existen
    const desde = Math.max(fin - largo, minimo);
    this.repe = { desde, hasta: fin, pos: desde, trasGol };
    if (this.director || trasGol) this.alPrincipal(trasGol ? 'dron' : 'arco');
    this.events.emit('repe', true);
  }

  terminarRepe() {
    const trasGol = this.repe.trasGol;
    this.repe = null;
    if (trasGol) {
      const p = this.partido;
      p.colocarSaque(p.ladoGol > 0 ? 1 : 0); // saca el que recibió el gol
    }
    if (this.director || trasGol) {
      this.slots = ['tv', 'hombro', 'arco', 'tactica']; // vuelve al reparto de siempre
      this.reordenar(false);
      this.camaras.tv.flash(160, 255, 255, 255, true);
    }
    this.events.emit('repe', false);
  }

  fotoDe(i) { const n = this.fotos.length; return this.fotos[((i % n) + n) % n]; }

  // ---------- bucle
  update(_, ms) {
    const dt = Math.min(ms / 1000, 0.1);
    this.fotoPrev.set(this.foto);
    if (this.repe) {
      this.repe.pos += dt * 60 * 0.5; // cámara lenta
      if (this.repe.pos >= this.repe.hasta) this.terminarRepe();
      else this.foto.set(this.fotoDe(Math.floor(this.repe.pos)));
    } else if (!this.pausa) {
      this.acum += dt;
      while (this.acum >= PASO) {
        this.acum -= PASO;
        this.partido.paso(PASO);
        this.partido.foto(this.fotoDe(this.iFoto));
        this.iFoto++; this.nFotos++;
      }
      this.foto.set(this.fotoDe(this.iFoto - 1));
      if (this.director && this.dirHasta && this.partido.t > this.dirHasta && this.partido.estado === 'juego') {
        this.dirHasta = 0; this.alPrincipal('tv');
      }
    }
    if (this.partido.reloj >= 90 * 60) { this.partido.reloj = 0; this.partido.goles = [0, 0]; this.events.emit('aviso', 'Empieza un partido nuevo'); }

    this.emocion = Math.max(0, this.emocion - dt);
    this.hinchada.setFrame(this.emocion > 0 && (this.time.now / 180 | 0) % 2 ? 'h1' : 'h0');
    this.dibujar(dt);
    this.moverCamaras(dt);
  }

  dibujar(dt) {
    const f = this.foto, fp = this.fotoPrev;
    const bx = f[0], by = f[1], bz = f[2];
    const mvx = bx - fp[0], mvy = by - fp[1];
    if (Math.hypot(mvx, mvy) > 0.002) this.balonAng = Math.atan2(mvy, mvx);
    const esc = 0.44 * PX / 56 * (1 + bz * 0.07);
    this.balon.setPosition(bx * PX, by * PX).setScale(esc).setRotation(this.balonAng)
      .setFrame(`b${Math.floor(f[3] * 0.7) & 3}`).setDepth(bz > 1.9 ? 22 : 12);
    this.sombraBalon.setPosition((bx + SOL.x * bz * 0.8) * PX, (by + SOL.y * bz * 0.8) * PX)
      .setScale(0.42 * PX / 64 * (1 + bz * 0.12)).setAlpha(Math.max(0.25, 0.9 - bz * 0.15));

    for (let i = 0; i < 22; i++) {
      const k = 5 + i * 6, s = this.sprites[i];
      const x = f[k], y = f[k + 1], ang = f[k + 2], pose = f[k + 3], lado = f[k + 4], vel = f[k + 5];
      let ox = 0, oy = 0, flip = false;
      if (pose === POSE_ESTIRADA) {
        flip = Math.sign(-Math.cos(ang)) !== lado;
        oy = lado * 0.25 * ESC_J;
      }
      s.cuerpo.setPosition((x + ox) * PX, (y + oy) * PX).setRotation(ang).setFrame(`c${s.fila}_${pose}`).setFlipY(flip);
      const bob = pose < 8 ? Math.abs(Math.sin(pose / 8 * Math.PI * 2)) * 0.03 : 0;
      const cx = x + Math.cos(ang) * (0.02 + bob) * ESC_J, cy = y + Math.sin(ang) * (0.02 + bob) * ESC_J + oy * 1.6;
      s.cabeza.setPosition(cx * PX, cy * PX).setRotation(ang);
      s.sombra.setPosition((x + SOL.x * 0.5 * ESC_J) * PX, (y + oy + SOL.y * 0.5 * ESC_J) * PX)
        .setRotation(Math.atan2(SOL.y, SOL.x)).setScale(ESC_J * (1.25 + vel * 0.02) * PX / 64, ESC_J * 0.6 * PX / 64);
    }
    this.dibujarTactica(f);
  }

  dibujarTactica(f) {
    const g = this.tactica;
    g.clear();
    if (this.slots.indexOf('tactica') < 0) return;
    const p = this.partido;
    for (let eq = 0; eq < 2; eq++) {
      const color = Phaser.Display.Color.HexStringToColor(EQUIPOS[eq].color).color;
      for (const rol of ['DEF', 'MED', 'DEL']) {
        const linea = p.jugadores.filter((j) => j.eq === eq && j.rol === rol)
          .map((j) => ({ x: f[5 + j.i * 6] * PX, y: f[6 + j.i * 6] * PX })).sort((a, b) => a.y - b.y);
        g.lineStyle(PX * 0.35, color, 0.75);
        g.strokePoints(linea);
      }
      for (const j of p.jugadores) if (j.eq === eq) {
        g.fillStyle(color, 1); g.fillCircle(f[5 + j.i * 6] * PX, f[6 + j.i * 6] * PX, PX * 0.9);
        g.lineStyle(PX * 0.25, 0xffffff, 0.9); g.strokeCircle(f[5 + j.i * 6] * PX, f[6 + j.i * 6] * PX, PX * 0.9);
      }
    }
    const b = p.balon;
    if (!this.repe && b.receptor && !b.dueno) {
      g.lineStyle(PX * 0.3, 0xffffff, 0.8);
      g.lineBetween(f[0] * PX, f[1] * PX, b.receptor.x * PX, b.receptor.y * PX);
    }
    g.fillStyle(0xffffff, 1); g.fillCircle(f[0] * PX, f[1] * PX, PX * 0.7);
  }

  // El jugador que sigue la cámara «al hombro»
  foco() {
    const f = this.foto, p = this.partido;
    if (!this.repe && p.estado === 'gol') return p.goleador.i;
    if (f[4] >= 0) return f[4];
    let mejor = 0, md = 1e9;
    for (let i = 0; i < 22; i++) {
      const d = Math.hypot(f[5 + i * 6] - f[0], f[6 + i * 6] - f[1]);
      if (d < md) { md = d; mejor = i; }
    }
    return mejor;
  }

  moverCamaras(dt) {
    const f = this.foto, fp = this.fotoPrev;
    const bx = f[0], by = f[1];
    const vx = (f[0] - fp[0]) / Math.max(dt, 1e-3), vy = (f[1] - fp[1]) / Math.max(dt, 1e-3);
    const suave = (k) => 1 - Math.exp(-dt * k);
    const girar = (cam, meta, k) => { let d = meta - cam.rot; d = Math.atan2(Math.sin(d), Math.cos(d)); cam.rot += d * suave(k); };

    for (const v of VISTAS) {
      const cam = this.camaras[v.id];
      if (this.slots.indexOf(v.id) < 0) continue;
      // el rectángulo se desliza hacia su lugar (animación al cambiar de cámara)
      const r = cam.rect, m = cam.meta, kk = suave(14);
      r.x += (m.x - r.x) * kk; r.y += (m.y - r.y) * kk; r.w += (m.w - r.w) * kk; r.h += (m.h - r.h) * kk;
      cam.setViewport(Math.round(r.x), Math.round(r.y), Math.max(8, Math.round(r.w)), Math.max(8, Math.round(r.h)));
      const alto = (metros) => cam.height / (metros * PX);
      let zx = 0, zy = 0, zoom = 1, rot = 0, kPos = 4;

      if (v.id === 'tv') {
        // la cámara de televisión: va un poco adelante del balón y abre el plano si el balón vuela
        const rapido = Math.hypot(vx, vy);
        zx = bx + clampV(vx, 12) * 0.5; zy = by * 0.85 + clampV(vy, 12) * 0.3;
        zoom = alto(rapido > 15 ? 34 : 27); kPos = 2.6; rot = 0;
        const medioW = cam.width / zoom / PX / 2, medioH = cam.height / zoom / PX / 2;
        zx = Phaser.Math.Clamp(zx, -64 + medioW, 64 - medioW); zy = Phaser.Math.Clamp(zy, -46 + medioH, 46 - medioH);
      } else if (v.id === 'hombro') {
        const i = this.foco(), k = 5 + i * 6, ang = f[k + 2];
        zx = f[k] + Math.cos(ang) * 3; zy = f[k + 1] + Math.sin(ang) * 3;
        zoom = alto(9); kPos = 6;
        rot = -Math.PI / 2 - ang; // gira para que el jugador siempre corra «hacia arriba»
        this.focoHombro = i;
      } else if (v.id === 'arco') {
        if (!this.repe && this.partido.estado === 'juego') {
          const d = this.partido.balon.dueno;
          const lado = d ? d.dir : Math.abs(vx) > 4 ? Math.sign(vx) : Math.sign(bx) || 1;
          if (lado !== this.ladoArco && (!this.director || this.slots[0] !== 'arco')) this.ladoArco = lado;
        }
        const s = this.ladoArco;
        zx = s * (MEDIO_L - 11) + (bx - s * (MEDIO_L - 11)) * 0.15; zy = by * 0.45;
        zoom = alto(30); kPos = 3;
        rot = -Math.PI / 2 - (s > 0 ? Math.PI : 0); // el arco queda abajo y la cancha hacia arriba
        if (Math.abs(Math.atan2(Math.sin(rot - cam.rot), Math.cos(rot - cam.rot))) > 1) { cam.rot = rot; cam.cx = zx; cam.cy = zy; }
      } else if (v.id === 'tactica') {
        zx = 0; zy = 0; zoom = Math.min(cam.width / (114 * PX), cam.height / (78 * PX)); kPos = 50;
      } else if (v.id === 'dron') {
        zx = bx; zy = by; zoom = alto(20 + Math.sin(this.time.now / 3000) * 3); kPos = 1.6;
        rot = cam.rot + dt * 0.12; cam.rot = rot;
      }
      cam.cx += (zx - cam.cx) * suave(kPos); cam.cy += (zy - cam.cy) * suave(kPos);
      cam.zoomSuave += (zoom - cam.zoomSuave) * suave(3);
      if (v.id !== 'dron') girar(cam, rot, v.id === 'hombro' ? 3 : 6);
      cam.setZoom(cam.zoomSuave).setRotation(cam.rot).centerOn(cam.cx * PX, cam.cy * PX);
    }
  }
}

function clampV(v, m) { return v > m ? m : v < -m ? -m : v; }

// ------------------------------------------------------------------ HUD
class Hud extends Phaser.Scene {
  constructor() { super('Hud'); }

  create() {
    this.mundo = this.scene.get('Mundo');
    const fuente = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    this.marcos = this.add.graphics();
    this.marcador = this.add.graphics();
    this.txtMarcador = this.add.text(0, 0, '', { fontFamily: fuente, fontSize: '20px', fontStyle: '700', color: '#ffffff' });
    this.txtVivo = this.add.text(0, 0, 'EN VIVO', { fontFamily: fuente, fontSize: '13px', fontStyle: '700', color: '#ffffff' });
    this.punto = this.add.graphics();
    this.etiquetas = VISTAS.map(() => this.add.text(0, 0, '', { fontFamily: fuente, fontSize: '13px', fontStyle: '600', color: '#ffffff', backgroundColor: 'rgba(10,14,20,0.72)', padding: { x: 7, y: 3 } }));
    this.txtAyuda = this.add.text(0, 0, '', { fontFamily: fuente, fontSize: '13px', color: '#e8edf2', backgroundColor: 'rgba(10,14,20,0.6)', padding: { x: 10, y: 6 } });
    this.txtAviso = this.add.text(0, 0, '', { fontFamily: fuente, fontSize: '16px', fontStyle: '600', color: '#ffffff', backgroundColor: 'rgba(10,14,20,0.75)', padding: { x: 12, y: 6 } }).setAlpha(0);
    this.banda = this.add.container(0, 0).setAlpha(0);
    const fondo = this.add.graphics();
    this.txtGol = this.add.text(24, 12, '', { fontFamily: fuente, fontSize: '34px', fontStyle: '800', color: '#ffffff' });
    this.txtGol2 = this.add.text(24, 56, '', { fontFamily: fuente, fontSize: '17px', color: '#d6f3ff' });
    this.banda.add([fondo, this.txtGol, this.txtGol2]); this.fondoBanda = fondo;
    this.enRepe = false;

    this.mundo.events.on('aviso', (t) => this.avisar(t));
    this.mundo.events.on('director', (on) => this.avisar(on ? 'Director automático: sí' : 'Director automático: no'));
    this.mundo.events.on('repe', (on) => { this.enRepe = on; });
    this.mundo.events.on('gol', (d) => this.gol(d));

    this.input.on('pointerdown', (p) => {
      const m = this.mundo;
      for (let s = 1; s < m.slots.length; s++) {
        const r = m.camaras[m.slots[s]].meta;
        if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) { m.director = false; m.alPrincipal(m.slots[s]); return; }
      }
    });
  }

  avisar(t) {
    this.txtAviso.setText(t);
    this.tweens.killTweensOf(this.txtAviso);
    this.txtAviso.setAlpha(1);
    this.tweens.add({ targets: this.txtAviso, alpha: 0, delay: 1800, duration: 500 });
  }

  gol(d) {
    const W = this.scale.width, H = this.scale.height;
    this.txtGol.setText('¡GOOOL!');
    this.txtGol2.setText(`${d.autor.nombre} · ${d.autor.n} · ${EQUIPOS[d.eq].sigla}  minuto ${d.minuto}`);
    const w = Math.max(this.txtGol2.width, 220) + 48;
    this.fondoBanda.clear().fillStyle(Phaser.Display.Color.HexStringToColor(EQUIPOS[d.eq].color).color, 0.94).fillRoundedRect(0, 0, w, 92, 10);
    this.banda.setPosition(-w, H - 170).setAlpha(1);
    this.tweens.add({ targets: this.banda, x: 24, duration: 420, ease: 'Back.out' });
    this.tweens.add({ targets: this.banda, alpha: 0, delay: 3600, duration: 400 });
  }

  update() {
    const m = this.mundo, p = m.partido, W = this.scale.width, H = this.scale.height;
    // marcos de las cámaras pequeñas
    this.marcos.clear();
    VISTAS.forEach((v, i) => {
      const s = m.slots.indexOf(v.id), et = this.etiquetas[i];
      if (s < 0) { et.setVisible(false); return; }
      const c = m.camaras[v.id];
      const x = c.x, y = c.y, w = c.width, h = c.height;
      if (s > 0) {
        this.marcos.lineStyle(4, 0x000000, 0.35).strokeRect(x - 2, y - 2, w + 4, h + 4);
        this.marcos.lineStyle(2, 0xffffff, 0.9).strokeRect(x, y, w, h);
      }
      let extra = '';
      if (v.id === 'hombro' && m.focoHombro != null) { const j = p.jugadores[m.focoHombro]; extra = ` · ${j.n} ${j.nombre}`; }
      et.setVisible(true).setText(`${v.tecla}  ${v.nombre}${extra}`).setFontSize(s === 0 ? 15 : 12);
      if (s === 0) et.setPosition(16, 62); else et.setPosition(x + 6, y + 6);
    });

    // marcador
    const min = Math.floor(p.reloj / 60), seg = Math.floor(p.reloj % 60);
    this.txtMarcador.setText(`${EQUIPOS[0].sigla}  ${p.goles[0]} – ${p.goles[1]}  ${EQUIPOS[1].sigla}    ${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`);
    const mw = this.txtMarcador.width + 36;
    this.marcador.clear().fillStyle(0x0b1220, 0.86).fillRoundedRect(16, 14, mw, 40, 8)
      .fillStyle(Phaser.Display.Color.HexStringToColor(EQUIPOS[0].color).color, 1).fillRect(16, 14, 6, 40)
      .fillStyle(Phaser.Display.Color.HexStringToColor(EQUIPOS[1].color).color, 1).fillRect(16 + mw - 6, 14, 6, 40);
    this.txtMarcador.setPosition(34, 23);
    const vivo = this.enRepe ? 'REPETICIÓN' : m.pausa ? 'PAUSA' : 'EN VIVO';
    this.txtVivo.setText(vivo).setPosition(16 + mw + 28, 26).setColor(this.enRepe ? '#ffd23f' : '#ffffff');
    this.punto.clear();
    if ((this.time.now / 500 | 0) % 2 || this.enRepe) this.punto.fillStyle(this.enRepe ? 0xffd23f : 0xff3b30, 1).fillCircle(16 + mw + 17, 34, 5);

    this.txtAyuda.setText(W >= H
      ? `1–5 o clic: cambiar cámara   D: director automático (${m.director ? 'sí' : 'no'})   R: repetición   P: pausa   Q: efectos`
      : 'Toca una cámara pequeña para verla en grande');
    this.txtAyuda.setPosition(W >= H ? 16 : 10, H - this.txtAyuda.height - (W >= H ? 12 : 6));
    this.txtAviso.setPosition(W / 2 - this.txtAviso.width / 2, 70);
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'juego',
  backgroundColor: '#0b0f14',
  scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
  scene: [Mundo, Hud],
});
