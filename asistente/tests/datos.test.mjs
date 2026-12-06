import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chunkDocument, parseFrontMatter, loadKnowledgeBase } from '../lib/chunk.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('la base de conocimiento tiene las mismas secciones en español e inglés, con enlace', async () => {
  const secciones = await loadKnowledgeBase(join(root, 'kb'));
  const es = secciones.filter((s) => s.lang === 'es');
  const en = secciones.filter((s) => s.lang === 'en');
  assert.ok(es.length > 10);
  assert.equal(es.length, en.length, 'cada sección debería existir en los dos idiomas');
  for (const s of secciones) {
    assert.ok(s.url.startsWith('#'), `sin enlace (url) en el front-matter: ${s.id}`);
    assert.ok(s.body.length > 20, `sección casi vacía: ${s.id}`);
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
