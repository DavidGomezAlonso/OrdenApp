#!/usr/bin/env node
// Lee las fichas de kb/ (es y en) y las prepara para el buscador.
//
//   node scripts/build.mjs    → dice cuántas secciones hay en cada idioma

import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadKnowledgeBase } from '../lib/chunk.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Los datos del asistente: las secciones de kb/. */
export async function datos() {
  const chunks = await loadKnowledgeBase(join(root, 'kb'));
  if (!chunks.length) throw new Error('No hay documentos en kb/es ni kb/en');
  return {
    secciones: chunks.map(({ id, lang, doc, title, url, body }) => ({ id, lang, doc, title, url, body })),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { secciones } = await datos();
  const es = secciones.filter((s) => s.lang === 'es').length;
  console.log(`kb/: ${secciones.length} secciones (${es} en español, ${secciones.length - es} en inglés)`);
}
