#!/usr/bin/env node
// Lee las fichas de kb/ (es y en) y los sinónimos, y los prepara para el buscador.
//
//   node scripts/build.mjs    → dice cuántas secciones hay en cada idioma

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadKnowledgeBase } from '../lib/chunk.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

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
    secciones: chunks.map(({ id, lang, doc, title, url, body }) => ({ id, lang, doc, title, url, body })),
    sinonimos: { es: sin.es, en: sin.en },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { secciones } = await datos();
  const es = secciones.filter((s) => s.lang === 'es').length;
  console.log(`kb/: ${secciones.length} secciones (${es} en español, ${secciones.length - es} en inglés)`);
}
