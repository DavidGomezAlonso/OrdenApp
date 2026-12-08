// Calidad del buscador: preguntas reales y la sección que deberían encontrar.
// Si cambias kb/ o los sinónimos y alguna falla, usa «npm run probar -- "la pregunta"» para ver por qué.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { datos as leerDatos, generar, SALIDA } from '../scripts/build.mjs';
import { crearBuscador, normalizar, parecido, palabras } from '../src/buscador.js';

const datos = await leerDatos();
const buscador = crearBuscador(datos);

// [idioma de la página, pregunta, resultado esperado]
// El resultado es una parte del id de la sección (archivo#seccion), o 'nada', 'saludo', 'gracias'.
const CASOS = [
  // Español: preguntas de la FAQ y variantes
  ['es', '¿Se pueden perder mis fotos?', '#se-pueden-perder-mis-fotos'],
  ['es', '¿Puedo perder alguna foto?', '#se-pueden-perder-mis-fotos'],
  ['es', '¿Cómo sabe qué fotos son de un viaje?', '#como-sabe-que-fotos-son-de-un-viaje'],
  ['es', '¿Cómo detecta los viajes?', 'viaje'],
  ['es', '¿Funciona en mi ordenador?', '#que-ordenador-necesitas'],
  ['es', '¿Funciona en Mac?', '#que-ordenador-necesitas'],
  ['es', '¿Lo puedo usar en el móvil?', '#que-ordenador-necesitas'],
  ['es', '¿Qué es OrdenApp?', '#que-es-ordenapp'],
  ['es', '¿Cómo se usa?', '#como-se-usa-ordenapp-paso-a-paso'],
  ['es', '¿Cómo funciona?', '#como-se-usa-ordenapp-paso-a-paso'],
  ['es', 'He borrado una foto sin querer, ¿la puedo recuperar?', '#nada-se-pierde-de-golpe-la-papelera'],
  ['es', '¿Dónde van las fotos que elimino?', 'papelera|eliminar-una-foto'],
  ['es', 'como cambio el nombre de un viaje', 'nombre-de-un-viaje'],
  ['es', 'renombrar viaje', 'nombre-de-un-viaje'],
  ['es', 'fotos repetidas', '#quitar-fotos-repetidas'],
  ['es', 'tengo muchas fotos duplicadas', '#quitar-fotos-repetidas'],
  ['es', 'fotos borrosas', '#quitar-fotos-poco-importantes'],
  ['es', 'tiques y facturas', '#quitar-fotos-poco-importantes'],
  ['es', '¿Dónde elijo mi ciudad?', '#como-elegir-tu-ciudad'],
  ['es', 'quiero ver las fotos en grande', '#ver-cada-foto-en-grande'],
  ['es', '¿Puedo ver mis viajes en un mapa?', '#tus-viajes-en-el-mapa'],
  ['es', '¿Es difícil de usar?', 'informatica'],
  ['es', '¿Hace falta saber informática?', '#necesito-saber-mucho-de-informatica'],
  ['es', '¿Qué diferencia hay entre ver mis fotos y ordenar mis fotos?', '#diferencia-entre-ver-mis-fotos-y-ordenar-mis-fotos'],
  ['es', '¿Mirar las fotos las cambia de sitio?', 'mirar-no-cambia-nada|diferencia|se-pueden-perder'],
  ['es', '¿Me pregunta antes de borrar?', '#tu-tienes-la-ultima-palabra'],
  ['es', 'papelera', 'papelera|poco-importantes|eliminar-una-foto'],
  ['es', 'papelra', 'papelera|poco-importantes'], // errata
  // Respuestas nuevas y lo que no está en la documentación (debe decir que no lo sabe)
  ['es', '¿Ordena también los vídeos?', '#que-fotos-y-videos-admite|#videos|#ordenar-en-carpetas'],
  ['es', '¿Sirve con las fotos de mi iPhone?', '#que-fotos-y-videos-admite'],
  ['es', '¿Mueve mis fotos o las copia?', '#copiar-o-mover'],
  ['es', '¿Mis fotos originales se quedan donde estaban?', '#copiar-o-mover'],
  ['es', 'tengo fotos antiguas escaneadas que no tienen fecha', '#fotos-sin-fecha'],
  ['en', 'Does it sort videos?', '#which-photos-and-videos-it-supports|#videos|#sort-into-folders'],
  ['en', 'Will it move my photos?', '#copy-or-move'],
  ['en', 'What about photos without a date?', '#photos-without-a-date'],
  ['es', '¿Cuánto cuesta?', '#cuanto-cuesta'],
  ['es', '¿Es gratis?', '#cuanto-cuesta'],
  ['es', '¿Hay que pagar todos los meses?', '#cuanto-cuesta'],
  ['es', '¿Dónde lo descargo?', '#donde-descargar-ordenapp'],
  ['es', '¿Cómo se instala?', '#como-instalar-ordenapp'],
  ['es', 'Me sale «Windows protegió su PC»', '#como-instalar-ordenapp'],
  ['es', '¿Cómo lo desinstalo?', '#como-desinstalar-ordenapp'],
  ['en', 'How do I install it?', '#how-to-install-ordenapp'],
  ['es', 'mi nieto me lo ha instalado, ¿cómo empiezo?', '#como-se-usa-ordenapp-paso-a-paso'],
  ['es', '¿Qué formatos admite?', '#que-fotos-y-videos-admite'],
  ['es', '¿Mis fotos se suben a internet?', '#internet-y-privacidad'],
  ['es', '¿Necesito internet?', '#internet-y-privacidad'],
  ['es', '¿Funciona en Windows 7?', '#que-ordenador-necesitas'],
  ['es', '¿Qué tiempo hace mañana?', 'nada'],
  ['es', 'asdfgh', 'nada'],
  ['es', '?', 'nada'],
  // Conversación
  ['es', 'Hola', 'saludo'],
  ['es', '¡Buenos días!', 'saludo'],
  ['es', 'Muchas gracias', 'gracias'],
  // Inglés
  ['en', 'Could I lose my photos?', '#could-i-lose-my-photos'],
  ['en', 'Can I rename a trip?', 'rename-a-trip'],
  ['en', 'Where do deleted photos go?', 'recycle-bin'],
  ['en', 'How do I get back a photo I deleted?', 'recycle-bin'],
  ['en', 'does it work on my laptop', '#which-computer-you-need'],
  ['en', 'Does it work on Mac?', '#which-computer-you-need'],
  ['en', 'how do I remove duplicates', '#remove-duplicate-photos'],
  ['en', 'How do I set my home town?', '#how-to-choose-your-home-town'],
  ['en', 'How does it know which photos are from a trip?', '#how-does-it-know-which-photos-belong-to-a-trip'],
  ['en', 'show my trips on a map', '#your-trips-on-the-map'],
  ['en', 'How much does it cost?', '#how-much-it-costs'],
  ['en', 'Is it free?', '#how-much-it-costs'],
  ['en', 'Do I need the internet?', '#internet-and-privacy'],
  ['en', 'Where can I download it?', '#where-to-download-ordenapp'],
  ['en', 'thanks', 'gracias'],
  ['en', 'Hi', 'saludo'],
  // Pregunta en el otro idioma de la página: también la encuentra
  ['en', '¿Se pueden perder mis fotos?', 'es/seguridad-y-preguntas#se-pueden-perder-mis-fotos'],
  ['es', 'How do I remove duplicates?', 'en/features#remove-duplicate-photos'],
];

for (const [lang, pregunta, esperado] of CASOS) {
  test(`[${lang}] ${pregunta} → ${esperado}`, () => {
    const r = buscador.buscar(pregunta, { lang });
    const detalle = buscador
      .puntuar(pregunta, r.lang || lang)
      .slice(0, 3)
      .map((x) => `${x.puntuacion.toFixed(2)} ${x.seccion.id}`)
      .join('\n   ');
    if (['nada', 'saludo', 'gracias'].includes(esperado)) {
      assert.equal(r.tipo, esperado, `obtenido: ${r.tipo} ${r.mejor ? r.mejor.seccion.id : ''}\n   ${detalle}`);
    } else {
      assert.equal(r.tipo, 'respuesta', `no encontró nada\n   ${detalle}`);
      assert.match(r.mejor.seccion.id, new RegExp(esperado), `obtenido: ${r.mejor.seccion.id}\n   ${detalle}`);
    }
  });
}

test('las sugerencias son otras secciones distintas, como mucho 2', () => {
  const r = buscador.buscar('¿Dónde van las fotos que borro?', { lang: 'es' });
  assert.equal(r.tipo, 'respuesta');
  assert.ok(r.sugerencias.length <= 2);
  assert.ok(r.sugerencias.every((s) => s.seccion.id !== r.mejor.seccion.id && s.seccion.lang === r.lang));
});

test('no sugiere una sección que dice lo mismo que la respuesta', () => {
  for (const [lang, q] of [['en', 'Could I lose my photos?'], ['es', '¿Dónde van las fotos que borro?']]) {
    const r = buscador.buscar(q, { lang });
    for (const s of r.sugerencias) assert.notEqual(s.seccion.body, r.mejor.seccion.body);
  }
});

test('normalizar y comparar palabras', () => {
  assert.equal(normalizar('¿Cómo AÑADO fotos?'), 'como anado fotos');
  assert.deepEqual(palabras('¿Cómo se usa el programa?', 'es'), ['usa', 'programa']);
  assert.equal(parecido('foto', 'fotos'), 0.85);
  assert.equal(parecido('borrar', 'borrada'), 0.75);
  assert.equal(parecido('papelra', 'papelera'), 0.7);
  assert.equal(parecido('suben', 'saben'), 0, 'palabras cortas: sin tolerancia a erratas');
  assert.equal(parecido('forma', 'formatos'), 0);
  assert.equal(parecido('ordenapp', 'ordenar'), 0);
});
