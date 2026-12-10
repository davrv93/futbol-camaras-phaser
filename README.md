# Fútbol con múltiples cámaras · Phaser 3

Una transmisión de fútbol hecha con Phaser 3.90. Hay **cinco cámaras sobre el mismo mundo**: TV principal, al hombro, detrás del arco, táctica cenital y dron. Hay director automático y repetición en cámara lenta.

Todo el arte (césped, tribunas, hinchada, jugadores y balón) se dibuja con `canvas` al arrancar. El juego no carga ni una imagen: pesa 1,3 MB y funciona sin internet.

![Cinco cámaras sobre el mismo partido](docs/captura.png)

**Jugar en línea:** https://davrv93.github.io/futbol-camaras-phaser/

**Guía paso a paso (PDF):** [docs/guia-paso-a-paso.pdf](docs/guia-paso-a-paso.pdf)

## Abrirlo

Descarga el repo y abre `index.html` con doble clic. No hace falta servidor ni instalar nada.

```bash
git clone https://github.com/davrv93/futbol-camaras-phaser.git
```

| Tecla | Qué hace |
|---|---|
| 1 a 5 o clic en una cámara pequeña | La pone en grande |
| D | Director automático: corta solo al arco en cada remate y a la repetición tras el gol |
| R | Repetición de los últimos 5 segundos |
| P | Pausa |
| Q | Apaga los efectos de imagen (para PCs modestas) |

## Cómo está hecho

| Archivo | Qué tiene |
|---|---|
| `src/arte.js` | El arte dibujado con canvas: jugadores con 11 poses, cabezas, balón, césped, tribunas, arcos |
| `src/partido.js` | La simulación en metros: pases, tiros, quites, arqueros, saques, goles. No dibuja nada |
| `src/main.js` | Escena `Mundo` con las 5 cámaras y escena `Hud` con el marcador y las etiquetas |
| `exportar.mjs` | Exporta el juego a un solo HTML y al zip de itch.io |

La clave de las cámaras en Phaser:

```js
const cam = this.cameras.add(x, y, ancho, alto); // otra cámara, con su propio rectángulo
cam.setZoom(3);                                  // cuánto se acerca
cam.centerOn(balon.x, balon.y);                  // a dónde mira
cam.setRotation(-Math.PI / 2 - angulo);          // gira la vista (cámara al hombro)
cam.ignore(capaTactica);                         // esta cámara no dibuja esa capa
```

## Exportar tu juego

```bash
node exportar.mjs
```

Crea `dist/futbol-camaras.html` (un solo archivo, se comparte por WhatsApp o USB) y `dist/futbol-camaras-itch.zip` (para subir a itch.io). Funciona en Windows, Mac y Linux con Node 18 o más nuevo.

## Licencia

MIT. Phaser es de Phaser Studio Inc., también con licencia MIT (`vendor/phaser.min.js`).
