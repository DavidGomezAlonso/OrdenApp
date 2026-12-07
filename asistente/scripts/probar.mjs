#!/usr/bin/env node
// Prueba preguntas desde la terminal y mira qué secciones encuentra y con qué puntuación.
// Útil para ajustar kb/ y kb/sinonimos.json.
//
//   npm run probar -- "¿Se pueden perder mis fotos?"
//   npm run probar -- --en "Could I lose my photos?"

import { datos as leerDatos } from './build.mjs';
import { crearBuscador, UMBRAL } from '../src/buscador.js';

const args = process.argv.slice(2);
const lang = args.includes('--en') ? 'en' : 'es';
const preguntas = args.filter((a) => !a.startsWith('--'));
if (!preguntas.length) {
  console.log('Uso: npm run probar -- "tu pregunta"   (añade --en para inglés)');
  process.exit(0);
}

// Usa kb/ tal como está ahora, aunque no hayas ejecutado "npm run build".
const datos = await leerDatos();
const buscador = crearBuscador(datos);

for (const p of preguntas) {
  const r = buscador.buscar(p, { lang });
  console.log(`\n«${p}»  →  ${r.tipo.toUpperCase()}${r.mejor ? `: ${r.mejor.seccion.title} [${r.lang}]` : ''}`);
  const { pesos } = buscador.terminos(p, r.lang || lang);
  console.log(`  palabras buscadas: ${[...pesos].map(([w, x]) => (x < 1 ? `${w}(sin.)` : w)).join(', ') || '(ninguna)'}`);
  buscador
    .puntuar(p, r.lang || lang)
    .slice(0, 5)
    .forEach((x, i) => console.log(`  ${i + 1}. ${x.puntuacion.toFixed(2).padStart(6)}  ${x.seccion.title}  (${x.seccion.id})`));
  console.log(`  (mínimo para responder: ${UMBRAL})`);
}
