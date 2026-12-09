# Asistente de OrdenApp (sin servidor)

Un chat de ayuda para la web de OrdenApp que funciona **entero en el navegador del visitante**:
sin servidor, sin cuentas, sin claves de API, sin Internet y sin coste. Lo que escribe el visitante no sale de su ordenador.
Funciona igual en GitHub Pages que abriendo `index.html` con doble clic.

Cuando alguien pregunta, el asistente busca la sección de `kb/` que mejor encaja y la enseña tal cual,
con un enlace a la parte de la web donde se explica. Si no encuentra nada, lo dice y ofrece las preguntas frecuentes.

```
kb/ + src/ ──(npm run build)──► widget/ordenapp-chat.js  (un solo archivo, ≈ 45 KB: chat + buscador + información)

Pregunta ──► buscador (en el navegador) ──► sección de kb/ más parecida ──► se muestra + «Ver en la página»
                                                                          + «También te puede interesar…»
```

## Ponerlo en la web

El `index.html` que acompaña a esta carpeta ya lleva añadida, justo antes de `</body>`, la única línea necesaria:
```html
<script src="asistente/widget/ordenapp-chat.js" defer></script>
```
1. Copia `index.html`, la carpeta `asistente/` y `.github/workflows/asistente.yml` en la raíz de tu repositorio
   (junto a tus vídeos `video-es.mp4` / `video-en.mp4`).
2. Sube los cambios. GitHub Pages publica el chat con la web.

`index.html` y la carpeta `asistente/` tienen que estar juntos: la web busca el chat en `asistente/widget/`.

Opcional: para sugerir un contacto cuando no encuentra la respuesta, añade `data-contacto` al script:
```html
<script src="asistente/widget/ordenapp-chat.js" data-contacto="escríbenos a hola@ejemplo.com" defer></script>
```

El chat usa el idioma de la página y cambia solo cuando el visitante pulsa «Español» / «English».
Si alguien escribe en inglés con la página en español (o al revés), lo detecta y responde con la sección en ese idioma.

## Probarlo en tu ordenador

Haz doble clic en `index.html`: el chat aparece abajo a la derecha y funciona sin conexión.

Para editar la información y comprobarla necesitas Node.js 22 o posterior (no hay que instalar nada más). Desde `asistente/`:

```bash
npm run build                                  # vuelve a generar widget/ordenapp-chat.js después de cambiar kb/
npm run demo                                   # opcional: la web servida en http://localhost:8080, como en GitHub Pages
npm run probar -- "¿Se pueden perder mis fotos?"   # qué secciones encuentra y con qué puntuación
npm run probar -- --en "Could I lose my photos?"
npm test                                       # pruebas: 62 comprobaciones, casi todas preguntas con su respuesta esperada
```

## Cómo mejorar las respuestas

Todo se hace editando `kb/`. Después ejecuta `npm run build` para que el chat lo incluya (si se te olvida,
la GitHub Action lo hace al subir los cambios; pero para probar con doble clic en tu ordenador sí tienes que ejecutarlo).

**1. Si una pregunta lleva a la sección equivocada (o a «no he encontrado nada»)**, añade esa forma de preguntar
a la sección correcta, en una línea oculta justo debajo del título:
```markdown
## Qué ordenador necesitas

<!-- también: ¿Funciona en Mac? | ¿Funciona en el móvil o en la tablet? -->

OrdenApp es un programa para ordenadores con Windows. …
```
En inglés se escribe `<!-- also: … -->`. Estas líneas no se ven en el chat; solo ayudan a encontrar la sección.

**2. Si el asistente no entiende una palabra**, añádela a un grupo de `kb/sinonimos.json`
(por ejemplo, «portátil» en el grupo de «ordenador»). Cada grupo son palabras que significan lo mismo.

**3. Si falta la información**, escribe una sección nueva (`## Título` + texto) en `kb/es` **y** en `kb/en`.
Cada sección debe entenderse sola, porque se enseña sola. Empieza por la lista de `kb/_PENDIENTE.md`
(precio, descarga, requisitos, formatos…): hoy el asistente responde «no he encontrado nada» a esas preguntas.

**4. Añade la pregunta a las pruebas** (`tests/buscador.test.mjs`, lista `CASOS`) para que no se estropee
sin que te des cuenta cuando cambies otras cosas.

## Qué hay en cada carpeta

| Archivo | Para qué sirve |
|---|---|
| `kb/es/*.md`, `kb/en/*.md` | La información del asistente. Cada `## Título` es una respuesta posible. El `url` del principio es el ancla de la web a la que enlaza. |
| `kb/sinonimos.json` | Grupos de palabras equivalentes («borrar», «eliminar», «quitar»…). |
| `kb/_PENDIENTE.md` | Información que falta en la web. No se publica en el chat. |
| `widget/ordenapp-chat.js` | **Generado.** El único archivo que usa la web: chat + buscador + información. No lo edites a mano. |
| `src/chat.js` | El chat (botón, ventana, textos en español e inglés). |
| `src/buscador.js` | El buscador. `UMBRAL` decide cuándo responde «no he encontrado nada». |
| `scripts/build.mjs` | Junta `src/` y `kb/` en `widget/ordenapp-chat.js`. |
| `scripts/probar.mjs` | Prueba preguntas desde la terminal. |
| `scripts/demo-server.mjs` | Servidor local para ver la web con el chat. |
| `tests/` | Pruebas automáticas. |

## Límites (y cuándo pasar a la versión con Claude)

- No redacta: enseña una sección tal cual. Si la respuesta está repartida en dos secciones, enseña la mejor y sugiere la otra.
- Entiende palabras, no frases: si una pregunta comparte palabras con una sección que no es la suya, puede llevar a esa sección.
- No recuerda la conversación: cada pregunta se busca por separado.

En las pruebas con preguntas nuevas acierta en torno a 8–9 de cada 10, y los fallos suelen llevar a una sección cercana.
Si con el tiempo ves que no basta, la versión con Claude (Worker de Cloudflare) puede usar esta misma carpeta `kb/`.
