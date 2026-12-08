// Divide los documentos Markdown de la base de conocimiento en trozos ("chunks").
// Cada sección "## Título" es un trozo. El título del documento y de la sección
// se anteponen al texto para que el embedding tenga contexto.

import { readdir, readFile } from 'node:fs/promises';
import { join, basename } from 'node:path';

export const LANGS = ['es', 'en'];

/** Lee el front-matter sencillo (clave: valor) del principio del archivo. */
export function parseFrontMatter(raw) {
  const meta = {};
  let body = raw.replace(/^﻿/, '');
  const m = body.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (m) {
    for (const line of m[1].split(/\r?\n/)) {
      const kv = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
      if (kv) meta[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
    }
    body = body.slice(m[0].length);
  }
  return { meta, body };
}

export function slugify(s) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** Convierte un documento en trozos, uno por sección "##". */
export function chunkDocument(raw, { lang, file }) {
  const { meta, body } = parseFrontMatter(raw);
  const docTitle = meta.title || basename(file, '.md');
  const url = meta.url || '';
  const chunks = [];
  const parts = body.split(/^##\s+/m);
  // parts[0] es el texto antes de la primera sección (si lo hay)
  const intro = parts.shift().trim();
  if (intro) parts.unshift(`${docTitle}\n${intro}`);
  for (const part of parts) {
    const nl = part.indexOf('\n');
    const heading = (nl === -1 ? part : part.slice(0, nl)).trim();
    let content = (nl === -1 ? '' : part.slice(nl + 1)).trim();
    // Otras formas de preguntar lo mismo, ocultas: <!-- también: ¿Funciona en Mac? | ¿Y en el móvil? -->
    const alt = [];
    content = content
      .replace(/<!--\s*(?:también|tambien|also)\s*:([\s\S]*?)-->/gi, (_, lista) => {
        lista.split(/[|\n]/).map((x) => x.trim()).filter(Boolean).forEach((x) => alt.push(x));
        return '';
      })
      .trim();
    if (!content) continue;
    chunks.push({
      id: `${lang}/${basename(file, '.md')}#${slugify(heading)}`,
      lang,
      doc: docTitle,
      title: heading,
      url,
      body: content,
      alt,
      text: `${docTitle} › ${heading}\n\n${content}`,
    });
  }
  return chunks;
}

/** Lee kb/<idioma>/*.md (ignorando archivos que empiezan por "_") y devuelve todos los trozos. */
export async function loadKnowledgeBase(kbDir) {
  const all = [];
  for (const lang of LANGS) {
    let files = [];
    try {
      files = (await readdir(join(kbDir, lang))).filter((f) => f.endsWith('.md') && !f.startsWith('_')).sort();
    } catch {
      continue;
    }
    for (const file of files) {
      const raw = await readFile(join(kbDir, lang, file), 'utf8');
      all.push(...chunkDocument(raw, { lang, file }));
    }
  }
  const ids = new Set();
  for (const c of all) {
    if (ids.has(c.id)) throw new Error(`Sección repetida en la base de conocimiento: ${c.id}`);
    ids.add(c.id);
  }
  return all;
}
