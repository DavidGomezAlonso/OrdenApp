#!/usr/bin/env node
// Genera widget/ordenapp-chat.js: UN solo archivo con el chat (src/chat.js), el buscador (src/buscador.js)
// y la información de kb/. Es el único archivo que necesita la web, y funciona tanto en GitHub Pages
// como abriendo index.html con doble clic.
//
//   node scripts/build.mjs            → genera el archivo
//   node scripts/build.mjs --check    → falla si el archivo no está al día con kb/ y src/

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadKnowledgeBase } from '../lib/chunk.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SALIDA = join(root, 'widget', 'ordenapp-chat.js');

/** Los datos del asistente: secciones de kb/ y grupos de sinónimos. */
export async function datos() {
  const chunks = await loadKnowledgeBase(join(root, 'kb'));
  if (!chunks.length) throw new Error('No hay documentos en kb/es ni kb/en');
  const sin = JSON.parse(await readFile(join(root, 'kb', 'sinonimos.json'), 'utf8'));
  for (const lang of ['es', 'en']) {
    if (!Array.isArray(sin[lang]) || sin[lang].some((g) => !Array.isArray(g) || g.some((w) => typeof w !== 'string'))) {
      throw new Error(`kb/sinonimos.json: "${lang}" debe ser una lista de listas de palabras`);
    }
  }
  return {
    secciones: chunks.map(({ id, lang, doc, title, url, body, alt }) => ({ id, lang, doc, title, url, body, alt })),
    sinonimos: { es: sin.es, en: sin.en },
  };
}

/** El contenido completo de widget/ordenapp-chat.js. */
export async function generar() {
  const buscador = (await readFile(join(root, 'src', 'buscador.js'), 'utf8')).replace(/^export /gm, '');
  if (/^\s*(import|export)\b/m.test(buscador)) throw new Error('src/buscador.js no puede usar import/export (salvo "export " delante de declaraciones)');
  const chat = await readFile(join(root, 'src', 'chat.js'), 'utf8');
  const json = JSON.stringify(await datos()).replace(/</g, '\\u003c');
  return [
    '/*! Asistente de OrdenApp. ARCHIVO GENERADO por scripts/build.mjs a partir de src/ y kb/. No lo edites a mano.',
    ' *  Uso, antes de </body>:  <script src="asistente/widget/ordenapp-chat.js" defer></script>  */',
    '(function () {',
    "'use strict';",
    '',
    '// ===== src/buscador.js =====',
    buscador.trim(),
    '',
    '// ===== Datos de kb/ =====',
    `var DATOS = ${json};`,
    '',
    '// ===== src/chat.js =====',
    chat.trim(),
    '})();',
    '',
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const contenido = await generar();
  if (process.argv.includes('--check')) {
    const actual = await readFile(SALIDA, 'utf8').catch(() => '');
    if (actual !== contenido) {
      console.error('widget/ordenapp-chat.js no está al día. Ejecuta: npm run build');
      process.exit(1);
    }
    console.log('widget/ordenapp-chat.js está al día.');
  } else {
    await mkdir(dirname(SALIDA), { recursive: true });
    await writeFile(SALIDA, contenido);
    const n = (await datos()).secciones.length;
    console.log(`Generado widget/ordenapp-chat.js: ${n} secciones, ${(contenido.length / 1024).toFixed(1)} KB`);
  }
}
