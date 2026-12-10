// exportar.mjs — Exporta el juego para compartirlo. Funciona igual en Windows, Mac y Linux.
//
//   node exportar.mjs
//
// Crea la carpeta dist/ con:
//   futbol-camaras.html      un solo archivo con todo adentro (Phaser + tu código).
//                            Se abre con doble clic, sin internet. Sirve para WhatsApp, USB o correo.
//   futbol-camaras-itch.zip  el zip que pide itch.io para juegos HTML5 (index.html en la raíz).
//
// No necesita instalar nada: solo Node 18 o más nuevo.

import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = dirname(fileURLToPath(import.meta.url));
const dist = join(raiz, 'dist');
mkdirSync(dist, { recursive: true });

// 1. Mete cada <script src="..."> adentro del HTML
let html = readFileSync(join(raiz, 'index.html'), 'utf8');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, ruta) => {
  const codigo = readFileSync(join(raiz, ruta), 'utf8').replace(/<\/script/gi, '<\\/script');
  console.log(`  + ${ruta}  (${kb(codigo.length)})`);
  return `<script>/* ${ruta} */\n${codigo}\n</script>`;
});
const unico = join(dist, 'futbol-camaras.html');
writeFileSync(unico, html);

// 2. Arma el zip para itch.io (un zip mínimo escrito a mano, sin librerías)
const zip = crearZip([{ nombre: 'index.html', datos: Buffer.from(html) }]);
const archivoZip = join(dist, 'futbol-camaras-itch.zip');
writeFileSync(archivoZip, zip);

console.log(`\nListo:\n  ${unico}  (${kb(statSync(unico).size)})\n  ${archivoZip}  (${kb(zip.length)})`);
console.log('\nPruébalo: abre dist/futbol-camaras.html con doble clic.');

function kb(n) { return n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' KB'; }

function crearZip(archivos) {
  const tabla = new Uint32Array(256).map((_, n) => {
    let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0;
  });
  const crc32 = (buf) => { let c = ~0; for (const b of buf) c = tabla[(c ^ b) & 255] ^ (c >>> 8); return (~c) >>> 0; };
  const locales = [], centrales = []; let offset = 0;
  for (const { nombre, datos } of archivos) {
    const n = Buffer.from(nombre), comp = deflateRawSync(datos, { level: 9 }), crc = crc32(datos);
    const loc = Buffer.alloc(30); loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(0x0800, 6);
    loc.writeUInt16LE(8, 8); loc.writeUInt32LE(crc, 14); loc.writeUInt32LE(comp.length, 18); loc.writeUInt32LE(datos.length, 22); loc.writeUInt16LE(n.length, 26);
    const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(8, 10); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(datos.length, 24); cen.writeUInt16LE(n.length, 28); cen.writeUInt32LE(offset, 42);
    locales.push(loc, n, comp); centrales.push(cen, n);
    offset += loc.length + n.length + comp.length;
  }
  const central = Buffer.concat(centrales);
  const fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(archivos.length, 8); fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(central.length, 12); fin.writeUInt32LE(offset, 16);
  return Buffer.concat([...locales, central, fin]);
}
