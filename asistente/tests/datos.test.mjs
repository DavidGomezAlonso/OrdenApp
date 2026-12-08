import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { datos as leerDatos, generar, SALIDA } from '../scripts/build.mjs';
import { chunkDocument, parseFrontMatter } from '../lib/chunk.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('widget/ordenapp-chat.js está al día con kb/ y src/ (si falla: npm run build)', async () => {
  const actual = await readFile(SALIDA, 'utf8').catch(() => '');
  assert.ok(actual === (await generar()), 'Ejecuta «npm run build» y vuelve a subir los cambios');
});

test('la base de conocimiento tiene las mismas secciones en español e inglés, con enlace', async () => {
  const { secciones } = await leerDatos();
  const es = secciones.filter((s) => s.lang === 'es');
  const en = secciones.filter((s) => s.lang === 'en');
  assert.ok(es.length > 10);
  assert.equal(es.length, en.length, 'cada sección debería existir en los dos idiomas');
  for (const s of secciones) {
    assert.ok(s.url.startsWith('#'), `sin enlace (url) en el front-matter: ${s.id}`);
    assert.ok(s.body.length > 20, `sección casi vacía: ${s.id}`);
  }
  assert.ok(!secciones.some((s) => /Información que falta/.test(s.body)), '_PENDIENTE.md no debe publicarse');
});

test('los enlaces de kb/ apuntan a secciones que existen en index.html (si está en el repo)', async () => {
  const html = await readFile(join(root, '..', 'index.html'), 'utf8').catch(() => null);
  if (!html) return; // fuera del repo de la web no se puede comprobar
  const { secciones } = await leerDatos();
  for (const url of new Set(secciones.map((s) => s.url))) {
    assert.ok(html.includes(`id="${url.slice(1)}"`), `index.html no tiene ninguna sección con id="${url.slice(1)}"`);
  }
});

test('front-matter y trozos por sección', () => {
  const raw = '---\ntitle: Doc\nurl: "#x"\n---\nIntro breve.\n\n## Uno\nTexto uno.\n\n## Dos\nTexto dos.\n\n## Vacía\n';
  assert.deepEqual(parseFrontMatter(raw).meta, { title: 'Doc', url: '#x' });
  const chunks = chunkDocument(raw, { lang: 'es', file: 'doc.md' });
  assert.equal(chunks.length, 3);
  assert.equal(chunks[1].id, 'es/doc#uno');
  assert.equal(chunks[1].body, 'Texto uno.');
});
