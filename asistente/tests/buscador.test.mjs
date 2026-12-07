// Calidad del buscador: preguntas reales y la sección que deberían encontrar.
// Si cambias kb/ o los sinónimos y alguna falla, usa «npm run probar -- "la pregunta"» para ver por qué.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { datos as leerDatos } from '../scripts/build.mjs';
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
  ['es', '¿Funciona en Mac?', '#que-ordenador-necesitas'],
  ['es', '¿Cómo se usa?', '#como-se-usa-ordenapp-paso-a-paso'],
  ['es', 'como cambio el nombre de un viaje', 'nombre-de-un-viaje'],
  ['es', 'renombrar viaje', 'nombre-de-un-viaje'],
  ['es', 'fotos repetidas', '#quitar-fotos-repetidas'],
  ['es', 'tiques y facturas', '#quitar-fotos-poco-importantes'],
  ['es', '¿Dónde elijo mi ciudad?', '#como-elegir-tu-ciudad'],
  ['es', 'quiero ver las fotos en grande', '#ver-cada-foto-en-grande'],
  ['es', '¿Puedo ver mis viajes en un mapa?', '#tus-viajes-en-el-mapa'],
  ['es', '¿Hace falta saber informática?', '#necesito-saber-mucho-de-informatica'],
  ['es', '¿Qué diferencia hay entre ver mis fotos y ordenar mis fotos?', '#diferencia-entre-ver-mis-fotos-y-ordenar-mis-fotos'],
  ['es', '¿Mirar las fotos las cambia de sitio?', 'mirar-no-cambia-nada|diferencia|se-pueden-perder'],
  ['es', 'papelera', 'papelera|poco-importantes|eliminar-una-foto'],
  // Respuestas nuevas y lo que no está en la documentación (debe decir que no lo sabe)
  ['es', 'tengo fotos antiguas escaneadas que no tienen fecha', '#fotos-sin-fecha'],
  ['en', 'Does it sort videos?', '#which-photos-and-videos-it-supports|#videos|#sort-into-folders'],
  ['en', 'Will it move my photos?', '#copy-or-move'],
  ['en', 'What about photos without a date?', '#photos-without-a-date'],
  ['es', '¿Cuánto cuesta?', '#cuanto-cuesta'],
  ['es', 'Me sale «Windows protegió su PC»', '#como-instalar-ordenapp'],
  ['es', '¿Qué formatos admite?', '#que-fotos-y-videos-admite'],
  ['es', '¿Mis fotos se suben a internet?', '#internet-y-privacidad'],
  ['es', '¿Qué tiempo hace mañana?', 'nada'],
  ['es', 'asdfgh', 'nada'],
  ['es', '?', 'nada'],
  // Inglés
  ['en', 'Could I lose my photos?', '#could-i-lose-my-photos'],
  ['en', 'Can I rename a trip?', 'rename-a-trip'],
  ['en', 'Does it work on Mac?', '#which-computer-you-need'],
  ['en', 'how do I remove duplicates', '#remove-duplicate-photos'],
  ['en', 'How do I set my home town?', '#how-to-choose-your-home-town'],
  ['en', 'How does it know which photos are from a trip?', '#how-does-it-know-which-photos-belong-to-a-trip'],
  ['en', 'show my trips on a map', '#your-trips-on-the-map'],
  ['en', 'Do I need the internet?', '#internet-and-privacy'],
  ['en', 'Where can I download it?', '#where-to-download-ordenapp'],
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

test('normalizar y separar palabras', () => {
  assert.equal(normalizar('¿Cómo AÑADO fotos?'), 'como anado fotos');
  assert.deepEqual(palabras('¿Cómo se usa el programa?', 'es'), ['usa', 'programa']);
  assert.equal(parecido('foto', 'foto'), 1);
  assert.equal(parecido('foto', 'fotos'), 0);
});
