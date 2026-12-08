/*! Asistente de OrdenApp. ARCHIVO GENERADO por scripts/build.mjs a partir de src/ y kb/. No lo edites a mano.
 *  Uso, antes de </body>:  <script src="asistente/widget/ordenapp-chat.js" defer></script>  */
(function () {
'use strict';

// ===== src/buscador.js =====
// Buscador del asistente de OrdenApp. Funciona en el navegador, sin servidor ni Internet.
//
// Cómo decide la respuesta:
//   1. Limpia la pregunta (minúsculas, sin tildes, sin palabras vacías como «el», «de», «cómo»).
//   2. Añade sinónimos de kb/sinonimos.json («borrar» → «quitar», «papelera»…).
//   3. Puntúa cada sección de kb/ con BM25, aceptando plurales y formas parecidas
//      («foto»/«fotos», «borrar»/«borradas») y pequeñas erratas («papelra»).
//   4. Si la mejor sección no llega a un mínimo, responde que no ha encontrado nada.

const STOP = {
  es: 'a al algo hace hacer algun alguna alguno algunos ante como con cual cuales cuando cuanto cuanta de del desde donde el ella ellas ellos en entre era es esa ese eso esta este esto estas estos fue ha haber han has hay la las le les lo los me mas mi mis mucho mucha muchos muchas muy nada ni no nos o os otra otro para pero poco por porque puede pueden puedes puedo que quien se sea ser si sin sobre son su sus tambien te tengo tiene tienen tu tus un una uno unos unas usted vez y ya yo por favor hola',
  en: 'a about all also am an and any are as at be been but by can could did do does doing for from get had has have how i if in into is it its just me my need no not of on or our please should so some than that the their them then there these they this to too us was we what when where which who why will with would you your much many lot hello hi',
};
const STOPSETS = { es: new Set(STOP.es.split(' ')), en: new Set(STOP.en.split(' ')) };

const SALUDOS = /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hello|hi|hey|good (morning|afternoon|evening))$/;
const GRACIAS = /^(muchas gracias|gracias|vale gracias|ok gracias|perfecto gracias|genial gracias|thanks|thank you|thanks a lot|thank you very much|ok thanks|great thanks)$/;

const K1 = 1.2;
const B = 0.75;
const PESO_SINONIMO = 0.5;
const PESO_TITULO = 2;
/** Premio extra si las palabras de la pregunta están en el título de la sección (las preguntas suelen parecerse a los títulos). */
const PREMIO_TITULO = 1.5;
/** Premio grande si la pregunta tiene las mismas palabras que el título o que una «otra forma de preguntar»:
 *  así, añadir una pregunta a su sección (<!-- también: … -->) siempre la arregla. */
const PREMIO_EXACTA = 4;
/** Puntuación mínima para dar una respuesta. Súbela si responde cosas que no vienen a cuento; bájala si dice «no he encontrado» demasiado. */
const UMBRAL = 1.6;

function normalizar(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function palabras(texto, lang) {
  const stop = STOPSETS[lang] || STOPSETS.es;
  return normalizar(texto)
    .split(' ')
    .filter((w) => w.length >= 2 && !stop.has(w));
}

function distancia(a, b, max) {
  // Levenshtein con corte: devuelve max+1 si se pasa.
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let minFila = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < minFila) minFila = cur[j];
    }
    if (minFila > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Cuánto se parecen dos palabras ya normalizadas (0 = nada, 1 = iguales). */
/** Palabras que solo cuentan si se escriben igual (nombres propios que se parecen a palabras normales). */
const EXACTAS = new Set(['ordenapp']);
/** Raíces que no deben confundirse con palabras parecidas: «ordenador» no es «ordenar». */
const FALSOS_AMIGOS = ['ordenador'];

function parecido(q, d) {
  if (q === d) return 1;
  if (EXACTAS.has(q) || EXACTAS.has(d)) return 0;
  for (const r of FALSOS_AMIGOS) if (q.startsWith(r) !== d.startsWith(r)) return 0;
  const min = Math.min(q.length, d.length);
  const extra = Math.abs(q.length - d.length);
  // Una es el principio de la otra: «foto»/«fotos», «viaje»/«viajes».
  if (min >= 4 && (d.startsWith(q) || q.startsWith(d))) return extra <= 2 ? 0.85 : min >= 6 && extra <= 4 ? 0.75 : 0;
  // Misma raíz: «borrar»/«borradas», «ordeno»/«ordenar».
  let p = 0;
  while (p < min && q[p] === d[p]) p++;
  const resto = p >= 6 ? 3 : 2;
  if (p >= 5 && q.length - p <= resto && d.length - p <= resto) return 0.75;
  // Erratas: una letra de diferencia en palabras de 6 o más letras, dos en las de 9 o más.
  if (min >= 6) {
    const max = min >= 9 ? 2 : 1;
    const dist = distancia(q, d, max);
    if (dist <= max) return dist === 1 ? 0.7 : 0.6;
  }
  return 0;
}

/** Idioma de la pregunta según sus palabras vacías («how», «do», «the» frente a «cómo», «el», «de»), o null si no está claro. */
function detectarIdioma(limpia) {
  const ws = limpia.split(' ');
  const cuenta = (lang) => ws.filter((w) => STOPSETS[lang].has(w) && !(STOPSETS.es.has(w) && STOPSETS.en.has(w))).length;
  const es = cuenta('es');
  const en = cuenta('en');
  if (en >= 2 && en > es * 2) return 'en';
  if (es >= 2 && es > en * 2) return 'es';
  return null;
}

/** Parte de las palabras del texto más corto que también están en el otro (0 = nada en común, 1 = todo). */
function solape(a, b, lang) {
  const A = new Set(palabras(a, lang));
  const B2 = new Set(palabras(b, lang));
  if (!A.size || !B2.size) return 0;
  let n = 0;
  A.forEach((w) => B2.has(w) && n++);
  return n / Math.min(A.size, B2.size);
}

function crearBuscador(datos) {
  const porIdioma = {};
  for (const lang of Object.keys(STOPSETS)) {
    const secciones = datos.secciones.filter((s) => s.lang === lang);
    const docs = secciones.map((s) => {
      const tf = new Map();
      const add = (w, n) => tf.set(w, (tf.get(w) || 0) + n);
      palabras(s.title, lang).forEach((w) => add(w, PESO_TITULO));
      // Cada palabra de las «otras formas de preguntar» cuenta una sola vez, aunque se repita.
      new Set((s.alt || []).flatMap((a) => palabras(a, lang))).forEach((w) => add(w, PESO_TITULO));
      // El título y cada «otra forma de preguntar» cuentan como títulos para el premio.
      const titulos = [s.title, ...(s.alt || [])].map((x) => palabras(x, lang)).filter((x) => x.length);
      palabras(s.body, lang).forEach((w) => add(w, 1));
      let len = 0;
      tf.forEach((n) => (len += n));
      return { seccion: s, tf, len, titulos };
    });
    const vocab = new Set();
    docs.forEach((d) => d.tf.forEach((_, w) => vocab.add(w)));
    const media = docs.reduce((a, d) => a + d.len, 0) / (docs.length || 1);
    // Palabras que aparecen en más del 30 % de las secciones: no sirven para distinguir títulos.
    const comunes = new Set(
      [...vocab].filter((w) => docs.filter((d) => d.tf.has(w)).length > docs.length * 0.3)
    );
    const grupos = ((datos.sinonimos && datos.sinonimos[lang]) || []).map((g) => g.map(normalizar).filter(Boolean));
    porIdioma[lang] = { docs, vocab: [...vocab], media, grupos, comunes };
  }

  /** Términos de búsqueda con su peso: los de la pregunta (1) y sus sinónimos (0,6). */
  function terminos(pregunta, lang) {
    const base = palabras(pregunta, lang);
    const pesos = new Map();
    const poner = (w, p) => pesos.set(w, Math.max(pesos.get(w) || 0, p));
    base.forEach((w) => poner(w, 1));
    const { grupos } = porIdioma[lang];
    for (const w of base) {
      for (const g of grupos) {
        if (g.some((s) => parecido(w, s) >= 0.75)) g.forEach((s) => palabras(s, lang).forEach((t) => poner(t, PESO_SINONIMO)));
      }
    }
    return { base, pesos };
  }

  function puntuar(pregunta, lang) {
    const idx = porIdioma[lang];
    if (!idx || !idx.docs.length) return [];
    const { pesos } = terminos(pregunta, lang);
    const N = idx.docs.length;
    const puntos = new Array(N).fill(0);
    pesos.forEach((pesoTermino, q) => {
      const coinciden = [];
      for (const d of idx.vocab) {
        const p = parecido(q, d);
        if (p > 0) coinciden.push([d, p]);
      }
      if (!coinciden.length) return;
      const tfs = idx.docs.map((doc) => coinciden.reduce((a, [d, p]) => a + (doc.tf.get(d) || 0) * p, 0));
      const df = tfs.filter((x) => x > 0).length;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      tfs.forEach((tf, i) => {
        if (!tf) return;
        const norm = tf + K1 * (1 - B + (B * idx.docs[i].len) / idx.media);
        puntos[i] += pesoTermino * idf * ((tf * (K1 + 1)) / norm);
      });
    });
    // Premio si las palabras importantes de la pregunta están en el título de la sección
    // («¿Qué es OrdenApp?» ≈ «Qué es OrdenApp»). No cuentan las palabras que salen en casi todas
    // las secciones («fotos»), ni se premia a secciones que no coinciden en nada más.
    const todas = palabras(pregunta, lang);
    const raras = todas.filter((q) => !idx.comunes.has(q));
    const base = raras.length ? raras : todas;
    idx.docs.forEach((doc, i) => {
      if (!puntos[i] || !base.length) return;
      let mejor = 0;
      let exacta = false;
      for (const titulo of doc.titulos) {
        const n = base.filter((q) => titulo.some((t) => parecido(q, t) >= 0.85)).length;
        mejor = Math.max(mejor, n / base.length + n / titulo.length);
        // La pregunta dice lo mismo que el título o que una de sus «otras formas de preguntar»
        if (todas.length && todas.every((q) => titulo.some((t) => parecido(q, t) >= 0.85)) &&
            titulo.every((t) => todas.some((q) => parecido(q, t) >= 0.85))) exacta = true;
      }
      puntos[i] += PREMIO_TITULO * mejor + (exacta ? PREMIO_EXACTA : 0);
    });
    return idx.docs
      .map((d, i) => ({ seccion: d.seccion, puntuacion: puntos[i] }))
      .filter((r) => r.puntuacion > 0)
      .sort((a, b) => b.puntuacion - a.puntuacion);
  }

  /**
   * Busca la mejor respuesta.
   * Devuelve { tipo: 'respuesta' | 'saludo' | 'gracias' | 'nada', lang, mejor?, sugerencias? }
   * Busca primero en el idioma de la página; si no encuentra nada, prueba en el otro idioma.
   */
  function buscar(pregunta, { lang = 'es' } = {}) {
    lang = STOPSETS[lang] ? lang : 'es';
    const limpia = normalizar(pregunta);
    if (!limpia) return { tipo: 'nada', lang };
    if (GRACIAS.test(limpia)) return { tipo: 'gracias', lang };
    if (SALUDOS.test(limpia)) return { tipo: 'saludo', lang };

    // Si la pregunta está claramente en el otro idioma, se busca primero en ese.
    // Si el idioma está claro, solo se busca en ese (si no, «much» en inglés se confundiría con «muchas» en español).
    const detectado = detectarIdioma(limpia);
    const orden = detectado ? [detectado] : [lang, ...Object.keys(STOPSETS).filter((l) => l !== lang)];
    for (const l of orden) {
      const res = puntuar(pregunta, l);
      if (res.length && res[0].puntuacion >= UMBRAL) {
        const mejor = res[0];
        const sugerencias = res
          .slice(1)
          .filter((r) => r.puntuacion >= Math.max(UMBRAL, mejor.puntuacion * 0.45))
          .filter((r) => solape(r.seccion.body, mejor.seccion.body, l) < 0.6) // no repetir lo mismo con otras palabras
          .slice(0, 2);
        return { tipo: 'respuesta', lang: l, mejor, sugerencias };
      }
    }
    return { tipo: 'nada', lang };
  }

  return { buscar, puntuar, terminos };
}

// ===== Datos de kb/ =====
var DATOS = {"secciones":[{"id":"es/como-se-usa#como-se-usa-ordenapp-paso-a-paso","lang":"es","doc":"Cómo se usa OrdenApp","title":"Cómo se usa OrdenApp, paso a paso","url":"#como","body":"1. Abre OrdenApp: haz doble clic en el icono de OrdenApp en tu ordenador.\n2. Elige qué quieres hacer: «Ver mis fotos» para mirarlas, u «Ordenar mis fotos» para colocarlas en carpetas.\n3. Disfruta de tus recuerdos: pulsa un viaje y verás todas sus fotos.","alt":["¿Cómo funciona?","Ya lo tengo instalado, ¿cómo empiezo?","¿Cómo empiezo?","¿Por dónde empiezo?","¿Qué tengo que hacer?","¿Cómo lo abro?","Instrucciones"]},{"id":"es/como-se-usa#la-primera-pantalla","lang":"es","doc":"Cómo se usa OrdenApp","title":"La primera pantalla","url":"#como","body":"La primera pantalla de OrdenApp pregunta «¿Qué quieres hacer?» y muestra solo dos opciones, bien grandes: «Ver mis fotos» y «Ordenar mis fotos».","alt":["¿Qué sale al abrirlo?","¿Qué veo al empezar?","¿Qué opciones tiene al principio?"]},{"id":"es/como-se-usa#diferencia-entre-ver-mis-fotos-y-ordenar-mis-fotos","lang":"es","doc":"Cómo se usa OrdenApp","title":"Diferencia entre «Ver mis fotos» y «Ordenar mis fotos»","url":"#como","body":"- «Ver mis fotos» sirve para mirar tus fotos: tus viajes, tus fotos por fechas, el mapa, tus favoritas y «Un día como hoy». No mueve ni cambia ninguna foto de su sitio. Desde ahí también puedes buscar fotos repetidas y poco importantes para borrarlas.\n- «Ordenar mis fotos» coloca tus fotos en carpetas por año, por mes y por viaje. Antes de tocar nada te enseña cómo quedarán.","alt":["¿Qué hace «Ver mis fotos»?","¿Qué hace «Ordenar mis fotos»?","¿Qué botón tengo que pulsar?","¿Mirar las fotos las cambia de sitio?","¿Qué opción elijo?"]},{"id":"es/como-se-usa#como-empezar-con-ver-mis-fotos","lang":"es","doc":"Cómo se usa OrdenApp","title":"Cómo empezar con «Ver mis fotos»","url":"#como","body":"La primera vez que pulsas «Ver mis fotos»:\n\n1. Pulsa «Elegir carpeta de fotos» y elige la carpeta donde guardas tus fotos. Con «Añadir otra carpeta» puedes elegir más. También se ven las fotos que están en carpetas dentro de ellas.\n2. En «¿Dónde vives?», escribe tu ciudad o pulsa «Usar mi ubicación».\n3. Pulsa «Ver mis fotos».\n\nOrdenApp se acuerda de tus carpetas y de tu ciudad, así que las próximas veces se abre directamente. Para cambiarlas, pulsa «Carpetas y ciudad».","alt":["¿Cómo uso «Ver mis fotos»?","¿Qué carpetas elijo para ver mis fotos?","Es la primera vez que entro en «Ver mis fotos»","¿Cómo cambio las carpetas de fotos?"]},{"id":"es/como-se-usa#ordenar-mis-fotos-paso-a-paso","lang":"es","doc":"Cómo se usa OrdenApp","title":"Ordenar mis fotos, paso a paso","url":"#como","body":"Con «Ordenar mis fotos» solo tienes que responder 3 preguntas:\n\n1. ¿Dónde están tus fotos? Pulsa «Elegir carpeta de fotos». Puedes añadir más con «Añadir otra carpeta» y marcar «Incluir también las fotos que están en carpetas dentro de esta».\n2. ¿Dónde vives? Escribe tu ciudad.\n3. ¿Qué hacemos con tus fotos? Elige «Hacer una copia ordenada» o «Mover y ordenar».\n\nDespués OrdenApp mira la fecha y el lugar de cada foto y te enseña «Así quedarán tus fotos». Todavía no se ha tocado nada: si te parece bien, pulsa «Ordenar mis fotos». Al terminar, «Abrir mis fotos ordenadas» abre la carpeta.","alt":["¿Cómo ordeno mis fotos en carpetas?","¿Qué preguntas hace para ordenar?","¿Cómo funciona «Ordenar mis fotos»?","¿Me enseña cómo quedará antes de ordenar?"]},{"id":"es/como-se-usa#como-elegir-tu-ciudad","lang":"es","doc":"Cómo se usa OrdenApp","title":"Cómo elegir tu ciudad","url":"#como","body":"OrdenApp necesita saber dónde vives para separar las fotos de tus viajes. Escribe el nombre de tu ciudad y elígela de la lista, o pulsa «Usar mi ubicación».\n\nEn «Ver mis fotos», OrdenApp recuerda tu ciudad; para cambiarla, pulsa «Carpetas y ciudad». En «Ordenar mis fotos», la ciudad se pregunta cada vez.","alt":["¿Dónde elijo mi ciudad?","¿Dónde pongo mi ciudad?","¿Para qué sirve «Carpetas y ciudad»?","¿Cómo cambio mi ciudad?","Me he mudado de ciudad","¿Para qué quiere saber dónde vivo?","¿Qué hace «Usar mi ubicación»?"]},{"id":"es/como-se-usa#hasta-donde-cuenta-como-casa","lang":"es","doc":"Cómo se usa OrdenApp","title":"Hasta dónde cuenta como casa","url":"#como","body":"Al ordenar puedes elegir hasta dónde cuenta como «casa»:\n\n- «Solo la ciudad»: una excursión a un pueblo cercano ya cuenta como viaje.\n- «La ciudad y sus alrededores» (recomendado): unos 10 kilómetros a la redonda.\n- «Toda la comarca»: solo cuentan como viaje los sitios a más de 25 kilómetros.","alt":["¿Una excursión cerca cuenta como viaje?","¿A partir de cuántos kilómetros es un viaje?","Las fotos de un pueblo cercano salen como viaje","¿Qué es «Toda la comarca»?"]},{"id":"es/como-se-usa#donde-se-guardan-las-fotos-ordenadas","lang":"es","doc":"Cómo se usa OrdenApp","title":"Dónde se guardan las fotos ordenadas","url":"#como","body":"Las fotos ordenadas se guardan en una carpeta nueva llamada «Fotos clasificadas», dentro de la carpeta de fotos que elegiste. Antes de ordenar puedes elegir otro sitio con «Cambiar el sitio». Al terminar, «Abrir mis fotos ordenadas» te lleva a esa carpeta.","alt":["¿Dónde quedan las fotos ordenadas?","¿En qué carpeta se guardan?","¿Puedo elegir dónde se guardan?","¿Dónde está la carpeta «Fotos clasificadas»?"]},{"id":"es/como-se-usa#que-carpetas-puedo-elegir","lang":"es","doc":"Cómo se usa OrdenApp","title":"Qué carpetas puedo elegir","url":"#como","body":"Puedes elegir una o varias carpetas con «Elegir carpeta de fotos» y «Añadir otra carpeta», también las de un disco externo o una memoria USB conectada. Si un disco se desconecta, sus fotos no se ven hasta que lo vuelvas a conectar.\n\nEn «Ver mis fotos» se ven también las fotos de las carpetas que hay dentro. Al ordenar, marca «Incluir también las fotos que están en carpetas dentro de esta» si quieres incluirlas.","alt":["¿Puedo elegir varias carpetas?","¿Funciona con un disco externo?","¿Y con una memoria USB?","Tengo las fotos repartidas en varias carpetas","Mis fotos están en subcarpetas"]},{"id":"es/como-se-usa#cambiar-los-nombres-de-las-carpetas","lang":"es","doc":"Cómo se usa OrdenApp","title":"Cambiar los nombres de las carpetas","url":"#como","body":"En «Ajustes» puedes elegir cómo se llaman las carpetas nuevas:\n\n- los meses: «12 - Diciembre» (recomendado, porque los meses salen en orden), «Diciembre», «12» o «A mi manera»;\n- los viajes: «Viaje a Roma», solo «Roma» u otro texto delante del sitio.\n\nLos nombres salen en el idioma que elijas. Las carpetas que ya existen no cambian de nombre.","alt":["¿Puedo cambiar cómo se llaman las carpetas?","No quiero que ponga «Viaje a»","Quiero que los meses salgan solo con el nombre","¿Cómo se llaman las carpetas de los meses?"]},{"id":"es/como-se-usa#ajustes-idioma-tamano-de-la-letra-y-colores","lang":"es","doc":"Cómo se usa OrdenApp","title":"Ajustes: idioma, tamaño de la letra y colores","url":"#como","body":"En «Ajustes» puedes:\n\n- elegir el idioma, español o inglés, en «General» › «Idioma»;\n- cambiar el tamaño de la letra en «Accesibilidad» › «Tamaño de la letra», desde «Pequeña» hasta «Enorme»;\n- elegir el «Modo claro» o el «Modo oscuro», que cansa menos la vista por la noche;\n- poner el fondo «Con dibujos» o «Liso».","alt":["¿Puedo poner la letra más grande?","¿Cómo pongo la letra más grande?","Quiero aumentar el tamaño de la letra","¿Se puede poner en inglés?","¿Tiene modo oscuro?","Veo mal la letra","¿Cómo cambio el idioma?"]},{"id":"es/funciones#ordenar-en-carpetas","lang":"es","doc":"Funciones de OrdenApp","title":"Ordenar en carpetas","url":"#que-hace","body":"Con «Ordenar mis fotos», OrdenApp coloca todas tus fotos y vídeos en carpetas por año, por mes y por viaje. Tú solo respondes 3 preguntas; lo demás lo hace el programa.","alt":["¿Cómo ordeno mis fotos?","¿Cómo pongo las fotos en carpetas?","¿Lo hace solo?"]},{"id":"es/funciones#tus-fotos-por-ano-y-por-viaje","lang":"es","doc":"Funciones de OrdenApp","title":"Tus fotos por año y por viaje","url":"#que-hace","body":"En «Ver mis fotos» tienes tres pestañas:\n\n- «Viajes»: todos tus viajes, del más reciente al más antiguo, con sus fechas y cuántas fotos tiene cada uno.\n- «Por fechas»: todas tus fotos, por año y por mes.\n- «Buscar»: para encontrar fotos por lugar, por fechas o por tipo.","alt":["¿Puedo ver las fotos por fechas?","¿Dónde veo todos mis viajes?","¿Qué hay en «Ver mis fotos»?","¿Cómo veo las fotos de un mes?"]},{"id":"es/funciones#buscar-fotos","lang":"es","doc":"Funciones de OrdenApp","title":"Buscar fotos","url":"#que-hace","body":"En «Ver mis fotos», pulsa la pestaña «Buscar». Puedes buscar:\n\n- por lugar: escribe una ciudad o una zona, por ejemplo «Sevilla» o «Andalucía» (te sugiere los sitios donde tienes fotos);\n- por fechas: «Días concretos» o «Años enteros», desde y hasta (puedes dejar uno vacío);\n- por tipo: «Fotos y vídeos», «Solo fotos» o «Solo vídeos»;\n- y marcar «Solo mis favoritas».\n\nDespués pulsa «Buscar». «Borrar filtros» lo deja todo como al principio.","alt":["¿Cómo busco una foto?","No encuentro una foto","¿Puedo buscar las fotos de un sitio?","¿Cómo encuentro las fotos de un año?","Quiero ver solo los vídeos"]},{"id":"es/funciones#tus-viajes-en-el-mapa","lang":"es","doc":"Funciones de OrdenApp","title":"Tus viajes en el mapa","url":"#que-hace","body":"Pulsa «Ver todos en el mapa» y verás cada viaje en el mapa del mundo con una de sus fotos. Elige un año arriba y pulsa un viaje para ver todas sus fotos. Si hay varios viajes cerca, se juntan: pulsa el grupo para acercarte.\n\nDentro de cada viaje, la pestaña «Mapa» enseña dónde se hizo cada foto y el camino que hiciste día a día («Día 1», «Día 2»…).","alt":["¿Puedo ver dónde hice las fotos?","¿Dónde estuve de viaje?","¿Cómo veo el mapa?","¿Se ve el camino del viaje?"]},{"id":"es/funciones#ver-cada-foto-en-grande","lang":"es","doc":"Funciones de OrdenApp","title":"Ver cada foto en grande","url":"#que-hace","body":"Pulsa una foto para verla en grande. Puedes ampliarla y reducirla con los botones «Ampliar» y «Reducir», con la rueda del ratón o con las teclas + y −, y arrastrarla para moverte por ella. «Ver entera» la vuelve a enseñar completa.","alt":["¿Cómo amplío una foto?","¿Puedo hacer zoom?","¿Cómo veo una foto a pantalla completa?"]},{"id":"es/funciones#tus-favoritas","lang":"es","doc":"Funciones de OrdenApp","title":"Tus favoritas","url":"#que-hace","body":"Para marcar una foto como favorita, ábrela en grande y pulsa el corazón («Favorita») o la tecla F. Las favoritas llevan un corazón, tienen su propia tarjeta («Tus favoritas»), se pueden buscar con «Solo mis favoritas» y nunca se proponen para borrar.","alt":["¿Cómo marco una foto como favorita?","¿Puedo marcar las fotos que más me gustan?","¿Para qué sirve el corazón?","¿Dónde veo mis favoritas?"]},{"id":"es/funciones#un-dia-como-hoy","lang":"es","doc":"Funciones de OrdenApp","title":"Un día como hoy","url":"#que-hace","body":"«Un día como hoy» te enseña fotos hechas estos mismos días en años anteriores. Solo enseña recuerdos: no salen capturas de pantalla, documentos ni demás fotos poco importantes.","alt":["¿Qué es «Un día como hoy»?","Recuerdos de otros años","¿Qué fotos salen en «Un día como hoy»?"]},{"id":"es/funciones#quitar-fotos-poco-importantes","lang":"es","doc":"Funciones de OrdenApp","title":"Quitar fotos poco importantes","url":"#que-hace","body":"En «Ver mis fotos», el botón «Fotos poco importantes» separa lo que no suele ser un recuerdo, para que puedas borrarlo: capturas de pantalla, fotos de documentos (tiques, facturas, apuntes, carteles…), fotos movidas o desenfocadas, fotos a oscuras o hechas sin querer, vídeos bajados de internet y vídeos recibidos por WhatsApp u otras aplicaciones.\n\nLo que está claro ya sale marcado para la papelera; lo dudoso lleva la marca «Dudosa» y sale sin marcar. Las fotos con personas y tus favoritas no se proponen, y los vídeos recibidos nunca salen marcados. Revisa y cambia lo que quieras: no se borra nada hasta que pulses «Enviar a la papelera».","alt":["¿Cómo quito las fotos que no sirven?","¿Qué son las fotos poco importantes?","Tengo fotos de tiques y papeles","¿Detecta las fotos borrosas?","¿Detecta capturas de pantalla?","¿Qué significa «Dudosa»?"]},{"id":"es/funciones#quitar-fotos-repetidas","lang":"es","doc":"Funciones de OrdenApp","title":"Quitar fotos repetidas","url":"#que-hace","body":"En «Ver mis fotos», el botón «Fotos repetidas» encuentra fotos iguales o muy parecidas, aunque una sea más pequeña, se haya enviado por WhatsApp o esté retocada. En cada grupo se conserva la de mejor calidad: las copias quedan marcadas para la papelera y las que solo se parecen, para conservar. En las ráfagas (muchas fotos hechas en unos segundos) se conserva la más nítida, o tu favorita.\n\nSiempre se conserva al menos una de cada grupo. Puedes cambiarlo en cada foto con «Conservar» o «A la papelera», y «No son repetidas» hace que ese grupo no vuelva a salir. No se borra nada hasta que pulses «Enviar a la papelera».","alt":["Tengo fotos duplicadas","¿Cómo quito las fotos repetidas?","Tengo muchas fotos iguales","¿Encuentra fotos parecidas?","¿Qué hace con las ráfagas?","Fotos que me enviaron por WhatsApp repetidas"]},{"id":"es/funciones#cambiar-el-nombre-de-un-viaje","lang":"es","doc":"Funciones de OrdenApp","title":"Cambiar el nombre de un viaje","url":"#que-hace","body":"En «Ver mis fotos», abre el viaje y pulsa «Cambiar nombre» para llamarlo como prefieras. Si no le pones nombre, OrdenApp usa el del sitio que más fotos tiene (por ejemplo, «Viaje a Sevilla»), el de dos sitios («Sevilla y Córdoba») o el de la región si pasaste por varios sitios.","alt":["¿Puedo cambiar el nombre de un viaje?","¿Cómo renombro un viaje?","¿Puedo poner otro nombre a un viaje?","¿Cómo elige el nombre de los viajes?"]},{"id":"es/funciones#eliminar-una-foto","lang":"es","doc":"Funciones de OrdenApp","title":"Eliminar una foto","url":"#que-hace","body":"Para borrar una foto o un vídeo, ábrelo en grande y pulsa «Eliminar». Va a la papelera de reciclaje de Windows, desde donde puedes recuperarlo. Si es una foto en movimiento del iPhone, se elimina también su vídeo.","alt":["¿Cómo borro una foto?","¿Cómo elimino un vídeo?","Quiero quitar una foto"]},{"id":"es/funciones#que-fotos-y-videos-admite","lang":"es","doc":"Funciones de OrdenApp","title":"Qué fotos y vídeos admite","url":"#que-hace","body":"OrdenApp admite fotos en formato JPG, PNG, HEIC (las del iPhone), TIFF y WEBP, y vídeos MP4, MOV, AVI, MKV y otros formatos habituales. Funciona con las fotos y los vídeos de móviles Android y de iPhone.","alt":["¿Qué formatos admite?","¿Ordena también los vídeos?","¿Sirven las fotos del iPhone?","¿Y las fotos de un móvil Android?","¿Admite fotos HEIC?","¿Funciona con fotos PNG?"]},{"id":"es/funciones#videos","lang":"es","doc":"Funciones de OrdenApp","title":"Vídeos","url":"#que-hace","body":"Los vídeos se ven y se ordenan igual que las fotos: por su fecha y su lugar, dentro de sus viajes. Los vídeos del iPhone grabados en «Alta eficiencia» tardan unos segundos la primera vez que se abren; después se abren al momento. Si un vídeo no se puede reproducir dentro de OrdenApp, pulsa «Abrir con el reproductor de Windows».","alt":["¿Ordena los vídeos?","¿Se pueden ver los vídeos?","Un vídeo no se reproduce","Los vídeos del iPhone tardan en abrirse","¿Dónde salen los vídeos?"]},{"id":"es/funciones#fotos-en-movimiento-del-iphone-live-photos","lang":"es","doc":"Funciones de OrdenApp","title":"Fotos en movimiento del iPhone (Live Photos)","url":"#que-hace","body":"Las fotos en movimiento del iPhone (Live Photos) se tratan como una sola foto: llevan la marca «Live» y, al verlas en grande, el botón «En movimiento» las reproduce. Al ordenar, su vídeo va a la misma carpeta que la foto, y al eliminar la foto se elimina también su vídeo.","alt":["¿Qué pasa con las Live Photos?","Mis fotos del iPhone se mueven","¿Por qué hay fotos que se mueven?","¿Qué significa la marca «Live»?","Fotos en movimiento del iPhone"]},{"id":"es/funciones#copiar-o-mover-las-fotos-al-ordenarlas","lang":"es","doc":"Funciones de OrdenApp","title":"Copiar o mover las fotos al ordenarlas","url":"#que-hace","body":"Al ordenar, OrdenApp pregunta qué hacer con tus fotos:\n\n- «Hacer una copia ordenada» (recomendado): tus fotos originales se quedan como están. Ocupa más espacio en el ordenador.\n- «Mover y ordenar»: las fotos salen de su sitio actual y pasan a las carpetas nuevas. No ocupa espacio extra.\n\nSi en una carpeta ya hay una foto con el mismo nombre, no se sustituye: a la nueva se le añade (1), (2)…","alt":["¿Va a mover mis fotos?","¿Qué pasa si hay dos fotos con el mismo nombre?","¿Mueve mis fotos o las copia?","¿Se quedan las fotos originales?","¿Qué pasa con mis carpetas de antes?","¿Se borra algo al ordenar las fotos?","¿Puedo conservar las fotos donde estaban?","¿Ocupa más espacio?"]},{"id":"es/funciones#fotos-sin-fecha","lang":"es","doc":"Funciones de OrdenApp","title":"Fotos sin fecha","url":"#que-hace","body":"Las fotos que no tienen fecha no se pierden: al ordenar, van a una carpeta aparte llamada «Sin fecha». Allí van también las fotos que no se pueden leer bien, por ejemplo porque están dañadas.","alt":["¿Y las fotos sin fecha?","¿Qué pasa con las fotos sin fecha?","Tengo fotos sin fecha","¿Dónde van las fotos que no tienen fecha?","Tengo fotos escaneadas sin fecha","¿Qué es la carpeta «Sin fecha»?"]},{"id":"es/funciones#fotos-sin-ubicacion","lang":"es","doc":"Funciones de OrdenApp","title":"Fotos sin ubicación","url":"#que-hace","body":"Algunas fotos no guardan dónde se hicieron, por ejemplo si el móvil tenía la ubicación apagada. Al ordenar, esas fotos se quedan en la carpeta de su mes, sin carpeta de viaje. En «Ver mis fotos» no forman parte de ningún viaje, pero las ves en «Por fechas».","alt":["¿Qué pasa con las fotos que no tienen GPS?","Una foto no sale en su viaje","¿Y si el móvil tenía la ubicación apagada?","Fotos sin lugar"]},{"id":"es/que-es-ordenapp#que-es-ordenapp","lang":"es","doc":"Qué es OrdenApp","title":"Qué es OrdenApp","url":"#inicio","body":"OrdenApp es un programa que pone en orden las fotos y los vídeos de toda una vida, de forma sencilla y sin quitar nada que tú no quieras. Al abrirlo eliges entre dos cosas:\n\n- «Ver mis fotos»: ves tus viajes, todas tus fotos por fechas y tus fotos en el mapa, sin mover nada.\n- «Ordenar mis fotos»: coloca tus fotos en carpetas por año, por mes y por viaje.","alt":["¿Qué es OrdenApp?","¿Para qué sirve?","¿Qué es este programa?","¿Para qué vale OrdenApp?","¿Qué puedo hacer con OrdenApp?"]},{"id":"es/que-es-ordenapp#que-ordenador-necesitas","lang":"es","doc":"Qué es OrdenApp","title":"Qué ordenador necesitas","url":"#inicio","body":"OrdenApp es un programa para ordenadores con Windows 10 o Windows 11. Se abre haciendo doble clic en el icono de OrdenApp en el ordenador.\n\nPróximamente también estará disponible para Mac y Linux.","alt":["¿Funciona en mi ordenador?","¿Funciona en Mac?","¿Funciona en el móvil o en la tablet?","¿Qué necesito para usarlo?","¿Sirve para Windows 10 o Windows 11?","¿Funciona en un portátil?","¿Hay versión para iPhone o Android?","¿Funciona en Linux?","¿Cuándo saldrá para Mac?","¿Funciona en Windows 7?"]},{"id":"es/que-es-ordenapp#como-quedan-ordenadas-las-fotos","lang":"es","doc":"Qué es OrdenApp","title":"Cómo quedan ordenadas las fotos","url":"#inicio","body":"Con «Ordenar mis fotos», tus fotos quedan dentro de una carpeta nueva llamada «Fotos clasificadas»:\n\n- una carpeta por cada año, por ejemplo «2024»;\n- dentro, una carpeta por cada mes, por ejemplo «07 - Julio», con las fotos hechas en tu ciudad;\n- dentro del mes, una carpeta por cada viaje, por ejemplo «Viaje a Sevilla»;\n- y las fotos sin fecha, en una carpeta aparte llamada «Sin fecha».","alt":["¿Cómo organiza las fotos?","¿Qué carpetas crea?","¿Las ordena por fechas?","¿Cómo quedan las carpetas?","¿Cómo se llaman las carpetas?"]},{"id":"es/que-es-ordenapp#para-quien-es","lang":"es","doc":"Qué es OrdenApp","title":"Para quién es","url":"#inicio","body":"OrdenApp está pensada para personas que no saben mucho de informática. Al abrirla, pregunta qué se quiere hacer y lo explica con palabras sencillas. Todos los botones son grandes y llevan su nombre escrito.","alt":["¿Es para personas mayores?","¿A quién va dirigido?","¿Lo pueden usar mis padres?"]},{"id":"es/que-es-ordenapp#cuanto-cuesta","lang":"es","doc":"Qué es OrdenApp","title":"Cuánto cuesta","url":"#inicio","body":"OrdenApp se paga una sola vez: es un pago único, no una suscripción. No tienes que pagar cada mes ni cada año.","alt":["¿Cuánto cuesta?","¿Es gratis?","¿Hay que pagar?","¿Cuál es el precio?","¿Es una suscripción?","¿Tengo que pagar cada mes?"]},{"id":"es/que-es-ordenapp#donde-descargar-ordenapp","lang":"es","doc":"Qué es OrdenApp","title":"Dónde descargar OrdenApp","url":"#inicio","body":"OrdenApp todavía no se puede descargar: estará disponible próximamente.","alt":["¿Dónde lo descargo?","¿Cómo lo consigo?","¿Dónde lo compro?","¿Cuándo estará disponible?","¿Ya está disponible?"]},{"id":"es/que-es-ordenapp#como-instalar-ordenapp","lang":"es","doc":"Qué es OrdenApp","title":"Cómo instalar OrdenApp","url":"#inicio","body":"1. Haz doble clic en el instalador de OrdenApp (un archivo llamado «OrdenApp_…_x64-setup.exe»).\n2. Si Windows enseña el aviso «Windows protegió su PC», pulsa «Más información» y después «Ejecutar de todas formas». Sale porque OrdenApp todavía no lleva firma digital.\n3. Sigue los pasos del instalador pulsando «Siguiente» hasta que termine.\n4. OrdenApp aparece en el menú Inicio y en el escritorio. Ábrelo con doble clic en su icono.\n\nNo hace falta instalar nada más: todo lo que necesita va dentro del instalador.","alt":["¿Cómo se instala?","¿Cómo lo instalo?","Instrucciones de instalación","Windows protegió su PC","Me sale «Windows protegió su PC»","Me sale un aviso de Windows al instalar","¿Es seguro instalarlo?"]},{"id":"es/que-es-ordenapp#como-desinstalar-ordenapp","lang":"es","doc":"Qué es OrdenApp","title":"Cómo desinstalar OrdenApp","url":"#inicio","body":"Abre la «Configuración» de Windows, entra en «Aplicaciones», busca OrdenApp y pulsa «Desinstalar». Tus fotos no se borran: OrdenApp nunca las guarda dentro del programa.","alt":["¿Cómo lo quito del ordenador?","¿Cómo se desinstala?","Quiero borrar el programa","¿Se borran mis fotos si lo desinstalo?"]},{"id":"es/que-es-ordenapp#hay-que-instalar-algo-mas","lang":"es","doc":"Qué es OrdenApp","title":"¿Hay que instalar algo más?","url":"#inicio","body":"No. Todo lo que OrdenApp necesita va dentro del programa, también lo necesario para los vídeos del iPhone. En Windows 10 y 11 no hay que instalar nada más.","alt":["¿Necesito instalar otros programas?","¿Hace falta instalar algo para los vídeos?","¿Necesito algún programa más?"]},{"id":"es/seguridad-y-preguntas#mirar-no-cambia-nada","lang":"es","doc":"Seguridad de tus fotos y preguntas frecuentes","title":"Mirar no cambia nada","url":"#preguntas","body":"Con «Ver mis fotos» recorres tus viajes con calma: ninguna foto se mueve de su sitio.","alt":["¿«Ver mis fotos» mueve algo?","¿Puedo mirar sin cambiar nada?"]},{"id":"es/seguridad-y-preguntas#tu-tienes-la-ultima-palabra","lang":"es","doc":"Seguridad de tus fotos y preguntas frecuentes","title":"Tú tienes la última palabra","url":"#preguntas","body":"OrdenApp sugiere qué fotos sobran, pero solo se quitan cuando tú pulsas el botón para confirmarlo («Enviar a la papelera»).","alt":["¿Me pregunta antes de borrar?","¿Borra fotos sin preguntar?","¿Puedo decidir qué fotos se quitan?"]},{"id":"es/seguridad-y-preguntas#nada-se-pierde-de-golpe-la-papelera","lang":"es","doc":"Seguridad de tus fotos y preguntas frecuentes","title":"Nada se pierde de golpe: la papelera","url":"#preguntas","body":"Las fotos que quitas van a la papelera de reciclaje de Windows, desde donde aún puedes recuperarlas.","alt":["¿Dónde van las fotos que borro?","¿Puedo recuperar una foto borrada?","¿Cómo recupero una foto?","Borré una foto por error","¿Se borran para siempre?"]},{"id":"es/seguridad-y-preguntas#necesito-saber-mucho-de-informatica","lang":"es","doc":"Seguridad de tus fotos y preguntas frecuentes","title":"¿Necesito saber mucho de informática?","url":"#preguntas","body":"No. Al abrirla, OrdenApp te pregunta qué quieres hacer y te lo explica con palabras sencillas. Todos los botones son grandes y llevan su nombre escrito.","alt":["¿Es difícil de usar?","¿Es complicado?","No sé usar bien el ordenador","Soy mayor, ¿podré usarlo?"]},{"id":"es/seguridad-y-preguntas#se-pueden-perder-mis-fotos","lang":"es","doc":"Seguridad de tus fotos y preguntas frecuentes","title":"¿Se pueden perder mis fotos?","url":"#preguntas","body":"«Ver mis fotos» no mueve ni cambia nada. Al ordenar, lo recomendado es «Hacer una copia ordenada», que deja tus fotos originales como están. Y las fotos que decides quitar van a la papelera del ordenador, solo cuando tú lo confirmas.","alt":["¿Es seguro?","¿Corro algún riesgo?","¿Puede estropear mis fotos?"]},{"id":"es/seguridad-y-preguntas#como-sabe-que-fotos-son-de-un-viaje","lang":"es","doc":"Seguridad de tus fotos y preguntas frecuentes","title":"¿Cómo sabe qué fotos son de un viaje?","url":"#preguntas","body":"OrdenApp mira la fecha y el lugar que guarda cada foto, y tu ciudad.\n\n- En «Ver mis fotos», un viaje son los días seguidos con fotos hechas fuera de tu ciudad, aunque pases por varios sitios. Si pasan varios días sin fotos, o vuelves a casa, empieza otro viaje.\n- Al ordenar, las fotos hechas fuera de tu ciudad van a una carpeta con el nombre del sitio (por ejemplo «Viaje a Sevilla»), dentro de la carpeta de su mes.","alt":["¿Cómo decide qué fotos son de un viaje?","¿Cómo detecta los viajes?","¿Cómo agrupa las fotos de un viaje?","¿Qué es un viaje para OrdenApp?"]},{"id":"es/seguridad-y-preguntas#internet-y-privacidad-tus-fotos-no-salen-de-tu-ordenador","lang":"es","doc":"Seguridad de tus fotos y preguntas frecuentes","title":"Internet y privacidad: tus fotos no salen de tu ordenador","url":"#preguntas","body":"Tus fotos y vídeos nunca se suben a internet ni a ninguna nube: todo se hace en tu ordenador, también la búsqueda de fotos repetidas y poco importantes. OrdenApp funciona sin internet. Solo lo usa para esto:\n\n- Los mapas con detalle se descargan de OpenStreetMap. Sin conexión ves un mapa básico del mundo y, con detalle, las zonas que ya habías mirado antes.\n- Si al ordenar marcas «Buscar los lugares con internet (máxima precisión)», en «Opciones avanzadas», se consulta a OpenStreetMap dónde está cada foto: se envía el lugar, nunca la foto. Viene sin marcar.\n- «Usar mi ubicación» pregunta a Windows dónde estás; si Windows no lo sabe, lo calcula de forma aproximada por tu conexión a internet.","alt":["¿Necesito Internet?","¿Funciona sin conexión?","¿Mis fotos se suben a Internet?","¿Se suben a la nube?","¿Es privado?","¿Envía mis fotos a algún sitio?","¿Para qué usa internet?"]},{"id":"es/seguridad-y-preguntas#se-puede-deshacer-una-ordenacion","lang":"es","doc":"Seguridad de tus fotos y preguntas frecuentes","title":"¿Se puede deshacer una ordenación?","url":"#preguntas","body":"OrdenApp no tiene un botón para deshacer una ordenación. Por eso, antes de tocar nada te enseña cómo quedarán tus fotos, y lo recomendado es «Hacer una copia ordenada»: así tus fotos originales se quedan como están. Mientras ordena, puedes pulsar «Detener».","alt":["¿Puedo deshacer lo que ha ordenado?","Me he equivocado al ordenar","¿Cómo vuelvo a dejar las fotos como estaban?","¿Puedo parar a mitad?"]},{"id":"es/seguridad-y-preguntas#cuanto-tarda","lang":"es","doc":"Seguridad de tus fotos y preguntas frecuentes","title":"¿Cuánto tarda?","url":"#preguntas","body":"Depende de cuántas fotos tengas. Al ordenar, una barra te enseña cuánto falta; no apagues el ordenador hasta que termine.\n\nEn «Ver mis fotos», la primera vez OrdenApp lee todas tus fotos; las siguientes, solo las nuevas o cambiadas. Las fotos repetidas y poco importantes las busca poco a poco, sin que tengas que esperar: puedes seguir usando el programa y, si lo cierras, sigue por donde iba.","alt":["¿Tarda mucho?","Tengo muchísimas fotos","¿Puedo usarlo mientras busca?","¿Por qué dice «Buscando fotos nuevas»?"]},{"id":"en/features#sort-into-folders","lang":"en","doc":"OrdenApp features","title":"Sort into folders","url":"#que-hace","body":"With \"Sort my photos\", OrdenApp puts all your photos and videos into folders by year, by month and by trip. You just answer 3 questions; the program does the rest.","alt":["How do I sort my photos?","How do I put my photos into folders?","Does it do it by itself?"]},{"id":"en/features#your-photos-by-year-and-by-trip","lang":"en","doc":"OrdenApp features","title":"Your photos by year and by trip","url":"#que-hace","body":"In \"View my photos\" there are three tabs:\n\n- \"Trips\": all your trips, from the newest to the oldest, with their dates and how many photos each one has.\n- \"By date\": all your photos, by year and by month.\n- \"Search\": to find photos by place, by date or by type.","alt":["Can I see my photos by date?","Where can I see all my trips?","What is in \"View my photos\"?","How do I see the photos from one month?"]},{"id":"en/features#searching-for-photos","lang":"en","doc":"OrdenApp features","title":"Searching for photos","url":"#que-hace","body":"In \"View my photos\", click the \"Search\" tab. You can search:\n\n- by place: type a town or an area, for example \"Sevilla\" or \"Andalucía\" (it suggests the places where you have photos);\n- by date: \"Specific days\" or \"Whole years\", from and to (you can leave one empty);\n- by type: \"Photos and videos\", \"Photos only\" or \"Videos only\";\n- and tick \"My favourites only\".\n\nThen click \"Search\". \"Clear filters\" puts everything back as it was.","alt":["How do I search for a photo?","I can't find a photo","Can I search for photos from a place?","How do I find the photos from one year?","I only want to see the videos"]},{"id":"en/features#your-trips-on-the-map","lang":"en","doc":"OrdenApp features","title":"Your trips on the map","url":"#que-hace","body":"Click \"See all on the map\" and you'll see every trip on the world map with one of its photos. Choose a year at the top and click on a trip to see all its photos. If several trips are close together, they are grouped: click the group to zoom in.\n\nInside each trip, the \"Map\" tab shows where each photo was taken and the route you followed day by day (\"Day 1\", \"Day 2\"…).","alt":["Can I see where I took my photos?","Where have I travelled?","How do I see the map?","Can I see the route of a trip?"]},{"id":"en/features#see-every-photo-full-size","lang":"en","doc":"OrdenApp features","title":"See every photo full size","url":"#que-hace","body":"Click on a photo to see it large. You can zoom in and out with the \"Zoom in\" and \"Zoom out\" buttons, with the mouse wheel or with the + and − keys, and drag it to move around. \"Fit to screen\" shows the whole photo again.","alt":["How do I enlarge a photo?","Can I zoom in?","How do I see a photo full screen?"]},{"id":"en/features#your-favourites","lang":"en","doc":"OrdenApp features","title":"Your favourites","url":"#que-hace","body":"To mark a photo as a favourite, open it large and click the heart (\"Favourite\") or press the F key. Favourites have a heart, their own card (\"Your favourites\"), can be found with \"My favourites only\" and are never suggested for deleting.","alt":["How do I mark a photo as a favourite?","Can I mark the photos I like most?","What is the heart for?","Where can I see my favourites?"]},{"id":"en/features#on-this-day","lang":"en","doc":"OrdenApp features","title":"On this day","url":"#que-hace","body":"\"On this day\" shows you photos taken on these same days in previous years. It only shows memories: no screenshots, documents or other unimportant photos.","alt":["What is \"On this day\"?","Memories from other years","Which photos appear in \"On this day\"?"]},{"id":"en/features#remove-unimportant-photos","lang":"en","doc":"OrdenApp features","title":"Remove unimportant photos","url":"#que-hace","body":"In \"View my photos\", the \"Unimportant photos\" button separates what usually isn't a memory, so you can delete it: screenshots, photos of documents (receipts, invoices, notes, posters…), blurry or out-of-focus photos, dark photos or ones taken by accident, videos downloaded from the internet, and videos received through WhatsApp or other apps.\n\nThe clear cases are already marked for the Recycle Bin; doubtful ones are labelled \"Doubtful\" and left unmarked. Photos with people and your favourites aren't suggested, and received videos are never marked. Check and change whatever you like: nothing is deleted until you click \"Send to Recycle Bin\".","alt":["How do I remove photos I don't need?","What are unimportant photos?","I have photos of receipts and papers","Does it find blurry photos?","Does it detect screenshots?","What does \"Doubtful\" mean?"]},{"id":"en/features#remove-duplicate-photos","lang":"en","doc":"OrdenApp features","title":"Remove duplicate photos","url":"#que-hace","body":"In \"View my photos\", the \"Duplicate photos\" button finds identical or very similar photos, even if one is smaller, was sent through WhatsApp or has been edited. In each group the best-quality photo is kept: copies are marked for the Recycle Bin, and photos that are only similar are marked to keep. In bursts (lots of photos taken within a few seconds), the sharpest one, or your favourite, is kept.\n\nAt least one photo from each group is always kept. You can change it for each photo with \"Keep\" or \"To Recycle Bin\", and \"Not duplicates\" stops that group from appearing again. Nothing is deleted until you click \"Send to Recycle Bin\".","alt":["I have duplicate photos","How do I remove repeated photos?","I have lots of identical photos","Does it find similar photos?","What does it do with bursts?","Photos sent to me on WhatsApp are repeated"]},{"id":"en/features#rename-a-trip","lang":"en","doc":"OrdenApp features","title":"Rename a trip","url":"#que-hace","body":"In \"View my photos\", open the trip and click \"Rename\" to call it whatever you like. If you don't name it, OrdenApp uses the place with the most photos (for example \"Trip to Sevilla\"), two places (\"Sevilla and Córdoba\") or the region if you visited several places.","alt":["Can I rename a trip?","How do I rename a trip?","Can I give a trip another name?","How does it choose the names of trips?"]},{"id":"en/features#delete-a-photo","lang":"en","doc":"OrdenApp features","title":"Delete a photo","url":"#que-hace","body":"To delete a photo or a video, open it large and click \"Delete\". It goes to the Windows Recycle Bin, where you can still get it back. If it is an iPhone Live Photo, its video is deleted too.","alt":["How do I delete a photo?","How do I delete a video?","I want to remove a photo"]},{"id":"en/features#which-photos-and-videos-it-supports","lang":"en","doc":"OrdenApp features","title":"Which photos and videos it supports","url":"#que-hace","body":"OrdenApp supports photos in JPG, PNG, HEIC (iPhone photos), TIFF and WEBP format, and MP4, MOV, AVI, MKV and other common video formats. It works with photos and videos from Android phones and iPhones.","alt":["Which formats does it support?","Does it sort videos too?","Does it work with iPhone photos?","What about photos from an Android phone?","Does it support HEIC photos?","Does it work with PNG photos?"]},{"id":"en/features#videos","lang":"en","doc":"OrdenApp features","title":"Videos","url":"#que-hace","body":"Videos are shown and sorted just like photos: by their date and place, inside their trips. iPhone videos recorded in \"High Efficiency\" take a few seconds the first time they are opened; after that they open straight away. If a video can't be played inside OrdenApp, click \"Open with the Windows player\".","alt":["Does it sort videos?","Can I watch videos?","A video won't play","iPhone videos take a while to open","Where do videos appear?"]},{"id":"en/features#iphone-live-photos","lang":"en","doc":"OrdenApp features","title":"iPhone Live Photos","url":"#que-hace","body":"iPhone Live Photos are treated as a single photo: they have the \"Live\" label and, when you view them large, the \"Live\" button plays them. When sorting, their video goes into the same folder as the photo, and deleting the photo also deletes its video.","alt":["What happens to Live Photos?","My iPhone photos move","Why do some photos move?","What does the \"Live\" label mean?","Moving photos from my iPhone"]},{"id":"en/features#copy-or-move-your-photos-when-sorting","lang":"en","doc":"OrdenApp features","title":"Copy or move your photos when sorting","url":"#que-hace","body":"When sorting, OrdenApp asks what to do with your photos:\n\n- \"Make a sorted copy\" (recommended): your original photos stay as they are. It takes up more space on your computer.\n- \"Move and sort\": the photos leave their current place and go into the new folders. It takes up no extra space.\n\nIf a folder already has a photo with the same name, it is not replaced: (1), (2)… is added to the new one.","alt":["Will it move my photos?","What if two photos have the same name?","Does it move my photos or copy them?","Do my original photos stay where they are?","What happens to my old folders?","Does sorting delete anything?","Can I keep my photos where they were?","Does it take up more space?"]},{"id":"en/features#photos-without-a-date","lang":"en","doc":"OrdenApp features","title":"Photos without a date","url":"#que-hace","body":"Photos that have no date are not lost: when sorting, they go into a separate folder called \"No date\". Photos that can't be read properly, for example because they are damaged, go there too.","alt":["What about photos without a date?","What happens to photos without a date?","I have photos with no date","Where do photos without a date go?","I have scanned photos with no date","What is the \"No date\" folder?"]},{"id":"en/features#photos-without-a-location","lang":"en","doc":"OrdenApp features","title":"Photos without a location","url":"#que-hace","body":"Some photos don't record where they were taken, for example if location was turned off on the phone. When sorting, these photos stay in their month's folder, without a trip folder. In \"View my photos\" they aren't part of any trip, but you can see them in \"By date\".","alt":["What happens to photos without GPS?","A photo isn't in its trip","What if location was turned off on the phone?","Photos with no place"]},{"id":"en/how-to-use#how-to-use-ordenapp-step-by-step","lang":"en","doc":"How to use OrdenApp","title":"How to use OrdenApp, step by step","url":"#como","body":"1. Open OrdenApp: double-click the OrdenApp icon on your computer.\n2. Choose what you want to do: \"View my photos\" to look at them, or \"Sort my photos\" to put them into folders.\n3. Enjoy your memories: click on a trip and you'll see all its photos.","alt":["How does it work?","It's already installed, how do I start?","How do I start?","Where do I begin?","What do I have to do?","How do I open it?","Instructions"]},{"id":"en/how-to-use#the-first-screen","lang":"en","doc":"How to use OrdenApp","title":"The first screen","url":"#como","body":"OrdenApp's first screen asks \"What would you like to do?\" and shows just two options, nice and big: \"View my photos\" and \"Sort my photos\".","alt":["What do I see when I open it?","What options are there at the start?"]},{"id":"en/how-to-use#difference-between-view-my-photos-and-sort-my-photos","lang":"en","doc":"How to use OrdenApp","title":"Difference between \"View my photos\" and \"Sort my photos\"","url":"#como","body":"- \"View my photos\" is for looking at your photos: your trips, your photos by date, the map, your favourites and \"On this day\". It doesn't move or change any photo. From there you can also find duplicate and unimportant photos to delete them.\n- \"Sort my photos\" puts your photos into folders by year, by month and by trip. Before touching anything, it shows you how they will look.","alt":["What does \"View my photos\" do?","What does \"Sort my photos\" do?","Which button should I press?","Does looking at photos move them?","Which option should I choose?"]},{"id":"en/how-to-use#getting-started-with-view-my-photos","lang":"en","doc":"How to use OrdenApp","title":"Getting started with \"View my photos\"","url":"#como","body":"The first time you click \"View my photos\":\n\n1. Click \"Choose photo folder\" and choose the folder where you keep your photos. With \"Add another folder\" you can choose more. Photos in folders inside them are shown too.\n2. Under \"Where do you live?\", type your town or click \"Use my location\".\n3. Click \"View my photos\".\n\nOrdenApp remembers your folders and your town, so next time it opens straight away. To change them, click \"Folders and town\".","alt":["How do I use \"View my photos\"?","Which folders should I choose to view my photos?","It's my first time in \"View my photos\"","How do I change the photo folders?"]},{"id":"en/how-to-use#sorting-your-photos-step-by-step","lang":"en","doc":"How to use OrdenApp","title":"Sorting your photos, step by step","url":"#como","body":"With \"Sort my photos\" you only have to answer 3 questions:\n\n1. Where are your photos? Click \"Choose photo folder\". You can add more with \"Add another folder\" and tick \"Also include photos in folders inside this one\".\n2. Where do you live? Type your town.\n3. What shall we do with your photos? Choose \"Make a sorted copy\" or \"Move and sort\".\n\nThen OrdenApp reads the date and place of each photo and shows you \"This is how your photos will look\". Nothing has been touched yet: if you're happy, click \"Sort my photos\". When it finishes, \"Open my sorted photos\" opens the folder.","alt":["How do I sort my photos into folders?","What questions does it ask to sort?","How does \"Sort my photos\" work?","Does it show me the result before sorting?"]},{"id":"en/how-to-use#how-to-choose-your-home-town","lang":"en","doc":"How to use OrdenApp","title":"How to choose your home town","url":"#como","body":"OrdenApp needs to know where you live to separate the photos from your trips. Type the name of your town and choose it from the list, or click \"Use my location\".\n\nIn \"View my photos\", OrdenApp remembers your town; to change it, click \"Folders and town\". In \"Sort my photos\", it asks for your town each time.","alt":["Where do I put my city?","What is \"Folders and town\" for?","How do I change my town?","I have moved to another city","Why does it want to know where I live?","What does \"Use my location\" do?"]},{"id":"en/how-to-use#how-far-counts-as-home","lang":"en","doc":"How to use OrdenApp","title":"How far counts as home","url":"#como","body":"When sorting, you can choose how far counts as \"home\":\n\n- \"Just the town\": a day trip to a nearby village already counts as a trip.\n- \"The town and its surroundings\" (recommended): about 10 kilometres around.\n- \"The whole area\": only places more than 25 kilometres away count as a trip.","alt":["Does a day trip nearby count as a trip?","How many kilometres away is a trip?","Photos from a nearby village show up as a trip","What is \"The whole area\"?"]},{"id":"en/how-to-use#where-your-sorted-photos-are-saved","lang":"en","doc":"How to use OrdenApp","title":"Where your sorted photos are saved","url":"#como","body":"Your sorted photos are saved in a new folder called \"Sorted photos\", inside the photo folder you chose. Before sorting, you can choose another place with \"Change location\". When it finishes, \"Open my sorted photos\" takes you to that folder.","alt":["Where do my sorted photos end up?","Which folder are they saved in?","Can I choose where they are saved?","Where is the \"Sorted photos\" folder?"]},{"id":"en/how-to-use#which-folders-you-can-choose","lang":"en","doc":"How to use OrdenApp","title":"Which folders you can choose","url":"#como","body":"You can choose one or several folders with \"Choose photo folder\" and \"Add another folder\", including folders on an external drive or a connected USB stick. If a drive is disconnected, its photos aren't shown until you connect it again.\n\nIn \"View my photos\", photos in the folders inside are shown too. When sorting, tick \"Also include photos in folders inside this one\" if you want to include them.","alt":["Can I choose several folders?","Does it work with an external drive?","What about a USB stick?","My photos are spread over several folders","My photos are in subfolders"]},{"id":"en/how-to-use#changing-the-folder-names","lang":"en","doc":"How to use OrdenApp","title":"Changing the folder names","url":"#como","body":"In \"Settings\" you can choose what the new folders are called:\n\n- months: \"12 - December\" (recommended, because the months appear in order), \"December\", \"12\" or \"My own way\";\n- trips: \"Trip to Rome\", just \"Rome\", or other text before the place.\n\nThe names are in the language you choose. Folders that already exist keep their names.","alt":["Can I change what the folders are called?","I don't want it to say \"Trip to\"","I want the months to show only the name","What are the month folders called?"]},{"id":"en/how-to-use#settings-language-text-size-and-colours","lang":"en","doc":"How to use OrdenApp","title":"Settings: language, text size and colours","url":"#como","body":"In \"Settings\" you can:\n\n- choose the language, Spanish or English, in \"General\" › \"Language\";\n- change the text size in \"Accessibility\" › \"Text size\", from \"Small\" to \"Huge\";\n- choose \"Light mode\" or \"Dark mode\", which is easier on the eyes at night;\n- set the background \"With drawings\" or \"Plain\".","alt":["Can I make the text bigger?","How do I make the letters bigger?","I want to increase the text size","Can I use it in Spanish?","Is there a dark mode?","I can't read the text well","How do I change the language?"]},{"id":"en/safety-and-faq#looking-changes-nothing","lang":"en","doc":"Keeping your photos safe and FAQ","title":"Looking changes nothing","url":"#preguntas","body":"With \"View my photos\" you can browse your trips at your own pace: no photo is moved.","alt":["Does \"View my photos\" move anything?","Can I look without changing anything?"]},{"id":"en/safety-and-faq#you-have-the-final-say","lang":"en","doc":"Keeping your photos safe and FAQ","title":"You have the final say","url":"#preguntas","body":"OrdenApp suggests which photos you don't need, but they are only removed when you press the button to confirm (\"Send to Recycle Bin\").","alt":["Does it ask before deleting?","Does it delete photos without asking?","Can I decide which photos are removed?"]},{"id":"en/safety-and-faq#nothing-is-lost-for-good-the-recycle-bin","lang":"en","doc":"Keeping your photos safe and FAQ","title":"Nothing is lost for good: the Recycle Bin","url":"#preguntas","body":"The photos you remove go to the Windows Recycle Bin, where you can still get them back.","alt":["Where do deleted photos go?","Can I get back a photo I deleted?","How do I recover a photo?","I deleted a photo by mistake","Are they deleted forever?"]},{"id":"en/safety-and-faq#do-i-need-to-know-a-lot-about-computers","lang":"en","doc":"Keeping your photos safe and FAQ","title":"Do I need to know a lot about computers?","url":"#preguntas","body":"No. When you open it, OrdenApp asks what you want to do and explains everything in plain words. All the buttons are large and clearly labelled.","alt":["Is it hard to use?","Is it complicated?","I'm not good with computers","I'm older, will I be able to use it?"]},{"id":"en/safety-and-faq#could-i-lose-my-photos","lang":"en","doc":"Keeping your photos safe and FAQ","title":"Could I lose my photos?","url":"#preguntas","body":"\"View my photos\" doesn't move or change anything. When sorting, the recommended option is \"Make a sorted copy\", which leaves your original photos as they are. And the photos you choose to remove go to your computer's Recycle Bin, only once you confirm.","alt":["Is it safe?","Is there any risk?","Can it damage my photos?"]},{"id":"en/safety-and-faq#how-does-it-know-which-photos-belong-to-a-trip","lang":"en","doc":"Keeping your photos safe and FAQ","title":"How does it know which photos belong to a trip?","url":"#preguntas","body":"OrdenApp looks at the date and place saved in each photo, and at your home town.\n\n- In \"View my photos\", a trip is the run of consecutive days with photos taken away from your town, even if you visit several places. If several days go by without photos, or you go back home, a new trip starts.\n- When sorting, photos taken away from your town go into a folder named after the place (for example \"Trip to Sevilla\"), inside their month's folder.","alt":["How does it know which photos are from a trip?","How does it decide which photos are from a trip?","How does it detect trips?","How does it group the photos of a trip?","What counts as a trip?"]},{"id":"en/safety-and-faq#internet-and-privacy-your-photos-never-leave-your-computer","lang":"en","doc":"Keeping your photos safe and FAQ","title":"Internet and privacy: your photos never leave your computer","url":"#preguntas","body":"Your photos and videos are never uploaded to the internet or to any cloud: everything happens on your computer, including the search for duplicate and unimportant photos. OrdenApp works without the internet. It only uses it for this:\n\n- Detailed maps are downloaded from OpenStreetMap. Offline you see a basic world map and, in detail, the areas you had already looked at before.\n- If, when sorting, you tick \"Look up places online (most accurate)\" in \"Advanced options\", OpenStreetMap is asked where each photo is: the place is sent, never the photo. It is unticked by default.\n- \"Use my location\" asks Windows where you are; if Windows doesn't know, it works it out roughly from your internet connection.","alt":["Do I need the Internet?","Does it work offline?","Are my photos uploaded to the Internet?","Are they uploaded to the cloud?","Is it private?","Does it send my photos anywhere?","What does it use the internet for?"]},{"id":"en/safety-and-faq#can-i-undo-sorting","lang":"en","doc":"Keeping your photos safe and FAQ","title":"Can I undo sorting?","url":"#preguntas","body":"OrdenApp doesn't have a button to undo sorting. That's why, before touching anything, it shows you how your photos will look, and the recommended option is \"Make a sorted copy\": that way your original photos stay as they are. While it is sorting, you can click \"Stop\".","alt":["Can I undo what it sorted?","I made a mistake when sorting","How do I put my photos back the way they were?","Can I stop halfway?"]},{"id":"en/safety-and-faq#how-long-does-it-take","lang":"en","doc":"Keeping your photos safe and FAQ","title":"How long does it take?","url":"#preguntas","body":"It depends on how many photos you have. When sorting, a bar shows how much is left; don't turn off the computer until it finishes.\n\nIn \"View my photos\", the first time OrdenApp reads all your photos; after that, only new or changed ones. It looks for duplicate and unimportant photos little by little, without making you wait: you can keep using the program and, if you close it, it carries on where it left off.","alt":["Does it take long?","I have a huge number of photos","Can I use it while it searches?","Why does it say it's looking for new photos?"]},{"id":"en/what-is-ordenapp#what-ordenapp-is","lang":"en","doc":"What OrdenApp is","title":"What OrdenApp is","url":"#inicio","body":"OrdenApp is a program that puts a lifetime of photos and videos in order, the easy way, without removing anything you want to keep. When you open it, you choose between two things:\n\n- \"View my photos\": see your trips, all your photos by date and your photos on the map, without moving anything.\n- \"Sort my photos\": put your photos into folders by year, by month and by trip.","alt":["What is OrdenApp?","What is it for?","What is this program?","What can I do with OrdenApp?"]},{"id":"en/what-is-ordenapp#which-computer-you-need","lang":"en","doc":"What OrdenApp is","title":"Which computer you need","url":"#inicio","body":"OrdenApp is a program for computers with Windows 10 or Windows 11. You open it by double-clicking the OrdenApp icon on your computer.\n\nIt will soon also be available for Mac and Linux.","alt":["Will it work on my computer?","Does it work on a Mac?","Does it work on a phone or tablet?","What do I need to use it?","Does it work on Windows 10 or Windows 11?","Does it work on a laptop?","Is there an iPhone or Android version?","Does it work on Linux?","When will it be available for Mac?","Does it work on Windows 7?"]},{"id":"en/what-is-ordenapp#how-your-photos-end-up-organised","lang":"en","doc":"What OrdenApp is","title":"How your photos end up organised","url":"#inicio","body":"With \"Sort my photos\", your photos end up inside a new folder called \"Sorted photos\":\n\n- one folder for each year, for example \"2024\";\n- inside it, one folder for each month, for example \"07 - July\", with the photos taken in your town;\n- inside the month, one folder for each trip, for example \"Trip to Sevilla\";\n- and photos without a date go in a separate folder called \"No date\".","alt":["How does it organise my photos?","What folders does it create?","Does it sort them by date?","What are the folders called?"]},{"id":"en/what-is-ordenapp#who-it-is-for","lang":"en","doc":"What OrdenApp is","title":"Who it is for","url":"#inicio","body":"OrdenApp is designed for people who don't know much about computers. When you open it, it asks what you want to do and explains everything in plain words. All the buttons are large and clearly labelled.","alt":["Is it for older people?","Who is it aimed at?","Can my parents use it?"]},{"id":"en/what-is-ordenapp#how-much-it-costs","lang":"en","doc":"What OrdenApp is","title":"How much it costs","url":"#inicio","body":"You pay for OrdenApp just once: it is a one-off payment, not a subscription. You don't have to pay every month or every year.","alt":["How much does it cost?","Is it free?","Do I have to pay?","What is the price?","Is it a subscription?","Do I have to pay every month?"]},{"id":"en/what-is-ordenapp#where-to-download-ordenapp","lang":"en","doc":"What OrdenApp is","title":"Where to download OrdenApp","url":"#inicio","body":"OrdenApp can't be downloaded yet: it will be available soon.","alt":["Where can I download it?","How do I get it?","Where can I buy it?","When will it be released?","Is it available yet?"]},{"id":"en/what-is-ordenapp#how-to-install-ordenapp","lang":"en","doc":"What OrdenApp is","title":"How to install OrdenApp","url":"#inicio","body":"1. Double-click the OrdenApp installer (a file called \"OrdenApp_…_x64-setup.exe\").\n2. If Windows shows the warning \"Windows protected your PC\", click \"More info\" and then \"Run anyway\". It appears because OrdenApp doesn't have a digital signature yet.\n3. Follow the installer's steps until it finishes. The installer is in Spanish: «Siguiente» means Next, «Instalar» means Install and «Terminar» means Finish.\n4. OrdenApp appears in the Start menu and on the desktop. Open it by double-clicking its icon.\n\nYou don't need to install anything else: everything it needs comes inside the installer.","alt":["How is it installed?","How do I install it?","Installation instructions","Windows protected your PC","I get \"Windows protected your PC\"","I get a Windows warning when installing","Is it safe to install?"]},{"id":"en/what-is-ordenapp#how-to-uninstall-ordenapp","lang":"en","doc":"What OrdenApp is","title":"How to uninstall OrdenApp","url":"#inicio","body":"Open Windows \"Settings\", go to \"Apps\", find OrdenApp and click \"Uninstall\". Your photos are not deleted: OrdenApp never keeps them inside the program.","alt":["How do I remove it from my computer?","How is it uninstalled?","I want to delete the program","Will my photos be deleted if I uninstall it?"]},{"id":"en/what-is-ordenapp#do-i-need-to-install-anything-else","lang":"en","doc":"What OrdenApp is","title":"Do I need to install anything else?","url":"#inicio","body":"No. Everything OrdenApp needs comes inside the program, including what it needs for iPhone videos. On Windows 10 and 11 you don't need to install anything else.","alt":["Do I need other programs?","Do I need to install anything for videos?","Do I need any extra software?"]}],"sinonimos":{"es":[["borrar","eliminar","quitar","suprimir","tirar","papelera","borrada","borradas","quito"],["recuperar","restaurar","devolver","deshacer","rescatar","recupero"],["perder","perdida","pierdo","desaparecer","desaparecen","peligro","riesgo","seguras","seguro","salvo"],["viaje","viajes","vacaciones","excursion","escapada","salida","visita"],["nombre","renombrar","llamar","titulo","cambiar"],["ordenador","ordenadores","pc","computadora","portatil","equipo","windows","mac","macbook","apple","linux","movil","telefono","tablet","ipad","compatible","sistema"],["repetidas","duplicadas","duplicados","iguales","parecidas","dobles","repetida"],["borrosas","desenfocadas","movidas","malas","feas","importantes","sobran","sobrantes","basura"],["tiques","tickets","ticket","recibos","facturas","papeles","documentos","capturas"],["mapa","mundo","ubicacion","localizacion","lugar","gps","sitio"],["ciudad","casa","hogar","pueblo","domicilio","vivo"],["ampliar","zoom","grande","agrandar","aumentar","reducir","completa"],["carpeta","carpetas","directorio","ordenar","organizar","clasificar","colocar"],["informatica","facil","dificil","sencillo","complicado","experto","mayor","mayores"],["abrir","iniciar","arrancar","empezar","comenzar","usar","usa","utilizar","pasos"],["buscar","encontrar","localizar"],["ver","mirar","enseñar","visor"],["fecha","fechas","dia","dias","mes","meses","año","años"],["ordenapp","programa","aplicacion","app"],["elegir","elijo","eliges","elige","escoger","seleccionar","configurar","indicar","poner"]],"en":[["delete","deleted","remove","removed","erase","trash","bin","recycle","discard","get rid"],["recover","restore","undo","back","undelete","retrieve"],["lose","lost","losing","disappear","safe","safely","risk","danger"],["trip","trips","holiday","holidays","vacation","travel","journey","visit"],["rename","name","call","title","change"],["computer","computers","pc","laptop","windows","mac","macbook","apple","linux","phone","tablet","ipad","compatible","system"],["duplicate","duplicates","similar","same","identical","repeated"],["blurry","blurred","unfocused","bad","unimportant","unwanted","junk"],["receipts","receipt","tickets","invoices","documents","papers","screenshots"],["map","world","location","place","gps","where"],["city","home","town","hometown","live"],["zoom","bigger","enlarge","larger","full","size"],["folder","folders","directory","sort","organise","organize","arrange"],["computers","easy","hard","difficult","simple","tech","expert","elderly"],["open","start","launch","begin","use","using","steps"],["search","find","look"],["view","see","look","watch"],["date","dates","day","days","month","months","year","years"],["ordenapp","program","application","app","software"],["choose","pick","select","set","setting","settings","configure"]]}};

// ===== src/chat.js =====
/*
 * Interfaz del chat (fuente). NO se carga directamente: scripts/build.mjs la junta con src/buscador.js
 * y los datos de kb/ en un único archivo, widget/ordenapp-chat.js, que es el que usa la web.
 * Así funciona igual en GitHub Pages que abriendo index.html con doble clic (file://).
 *
 * En este fragmento ya existen crearBuscador() (de src/buscador.js) y DATOS (de kb/).
 */
  if (window.__ordenappChat) return;
  window.__ordenappChat = true;

  var script = document.currentScript || document.querySelector('script[src*="ordenapp-chat"]');
  var CONTACTO = (script && script.getAttribute('data-contacto')) || '';
  var MAX_LEN = 300;

  var T = {
    es: {
      launcher: '¿Dudas? Pregúntame',
      launcherAria: 'Abrir el asistente de OrdenApp',
      title: 'Asistente de OrdenApp',
      subtitle: 'Te ayudo con tus dudas sobre el programa',
      close: 'Cerrar el asistente',
      welcome: '¡Hola! Escribe tu duda sobre OrdenApp con tus palabras y te enseño la respuesta. Por ejemplo: «recuperar fotos borradas».',
      suggestionsLabel: 'Preguntas de ejemplo',
      suggestions: ['¿Se pueden perder mis fotos?', '¿Cómo sabe qué fotos son de un viaje?', '¿Funciona en mi ordenador?'],
      placeholder: 'Escribe tu pregunta…',
      inputLabel: 'Tu pregunta',
      send: 'Enviar',
      seePage: 'Ver en la página',
      alsoLabel: 'También te puede interesar:',
      notFound: 'No he encontrado nada sobre eso en la información de OrdenApp. Prueba a escribirlo con otras palabras, o mira las preguntas frecuentes.',
      contact: 'Si sigues con dudas, ',
      faq: 'Ver preguntas frecuentes',
      hello: '¡Hola! ¿En qué te puedo ayudar?',
      thanks: '¡De nada! Si tienes otra duda, aquí estoy.',
      tooLong: 'La pregunta es muy larga. Intenta escribirla con menos palabras.',
      loadError: 'No he podido cargar el asistente. Recarga la página o mira las preguntas frecuentes.',
      note: 'Las respuestas salen de la información de esta web. Lo que escribes no sale de tu ordenador.',
      you: 'Tú',
      bot: 'Asistente',
    },
    en: {
      launcher: 'Questions? Ask me',
      launcherAria: 'Open the OrdenApp assistant',
      title: 'OrdenApp assistant',
      subtitle: "I'll help with your questions about the program",
      close: 'Close the assistant',
      welcome: 'Hello! Type your question about OrdenApp in your own words and I\'ll show you the answer. For example: "recover deleted photos".',
      suggestionsLabel: 'Example questions',
      suggestions: ['Could I lose my photos?', 'How does it know which photos belong to a trip?', 'Will it work on my computer?'],
      placeholder: 'Type your question…',
      inputLabel: 'Your question',
      send: 'Send',
      seePage: 'See it on the page',
      alsoLabel: 'You might also be interested in:',
      notFound: "I couldn't find anything about that in the OrdenApp information. Try saying it in other words, or see the FAQ.",
      contact: 'If you still have questions, ',
      faq: 'See the FAQ',
      hello: 'Hello! How can I help you?',
      thanks: "You're welcome! If you have another question, I'm here.",
      tooLong: 'The question is too long. Please try using fewer words.',
      loadError: "I couldn't load the assistant. Please reload the page or see the FAQ.",
      note: 'Answers come from the information on this website. What you type never leaves your computer.',
      you: 'You',
      bot: 'Assistant',
    },
  };

  function lang() {
    var l = (document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
    return T[l] ? l : 'es';
  }
  function t(key, l) { return T[l || lang()][key]; }

  var CSS = [
    ':host{all:initial}',
    '*{box-sizing:border-box}',
    '.root{font-family:"Atkinson Hyperlegible",system-ui,-apple-system,"Segoe UI",sans-serif;font-size:18px;line-height:1.5;color:#1F1B16}',
    'button,textarea{font:inherit}',
    'button{cursor:pointer}',
    ':focus-visible{outline:4px solid #F2B33D;outline-offset:2px}',
    '.launcher{position:fixed;right:20px;bottom:20px;z-index:2147483000;display:flex;align-items:center;gap:10px;padding:14px 22px;border:0;border-radius:999px;background:#1D4A8A;color:#fff;font-weight:700;font-size:18px;box-shadow:0 6px 20px rgba(22,58,109,.35)}',
    '.launcher:hover{background:#163A6D}',
    '.launcher svg{flex:none}',
    '.panel{position:fixed;right:20px;bottom:20px;z-index:2147483001;width:410px;max-width:calc(100vw - 40px);height:min(640px,calc(100vh - 40px));display:flex;flex-direction:column;background:#F7F2EA;border:1px solid #E6DCCD;border-radius:18px;box-shadow:0 12px 40px rgba(31,27,22,.25);overflow:hidden}',
    '[hidden]{display:none!important}',
    '.head{display:flex;align-items:flex-start;gap:12px;padding:16px 16px 14px 20px;background:#1D4A8A;color:#fff}',
    '.head h2{margin:0;font-size:20px;line-height:1.25}',
    '.head p{margin:2px 0 0;font-size:15px;opacity:.9}',
    '.head .txt{flex:1}',
    '.x{flex:none;width:44px;height:44px;border-radius:12px;border:2px solid rgba(255,255,255,.6);background:transparent;color:#fff;display:flex;align-items:center;justify-content:center}',
    '.x:hover{background:rgba(255,255,255,.15)}',
    '.log{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:12px}',
    '.msg{max-width:92%;padding:12px 14px;border-radius:14px;overflow-wrap:anywhere}',
    '.msg p{margin:0 0 .5em}.msg p:last-child{margin-bottom:0}',
    '.msg ol,.msg ul{margin:.2em 0 .5em;padding-left:1.3em}.msg li{margin:.15em 0}',
    '.msg h3{margin:0 0 .35em;font-size:18px;line-height:1.3;color:#163A6D}',
    '.bot{align-self:flex-start;background:#fff;border:1px solid #E6DCCD}',
    '.user{align-self:flex-end;background:#E6EEF9;color:#163A6D}',
    '.err{border-color:#E2A0A0;background:#FFF4F4}',
    '.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
    '.foot{margin-top:10px;padding-top:8px;border-top:1px solid #E6DCCD;font-size:15px;color:#554B3F}',
    '.foot a{color:#1D4A8A;font-weight:700}',
    '.chips{display:flex;flex-direction:column;align-items:flex-start;gap:8px}',
    '.chips-label{font-size:15px;color:#554B3F;margin:0}',
    '.chip{text-align:left;padding:10px 14px;border-radius:12px;border:2px solid #1D4A8A;background:#fff;color:#1D4A8A;font-weight:700;font-size:16px}',
    '.chip:hover{background:#E6EEF9}',
    '.form{display:flex;gap:8px;align-items:flex-end;padding:12px 12px 6px;border-top:1px solid #E6DCCD;background:#fff}',
    'textarea{flex:1;resize:none;min-height:52px;max-height:140px;padding:12px 14px;border:2px solid #B8AC9A;border-radius:12px;font-size:17px;color:#1F1B16;background:#fff}',
    'textarea:focus{border-color:#1D4A8A}',
    '.send{flex:none;height:52px;padding:0 18px;border:0;border-radius:12px;background:#1D4A8A;color:#fff;font-weight:700;font-size:17px}',
    '.note{margin:0;padding:4px 14px 10px;background:#fff;font-size:14px;color:#554B3F}',
    '@media (max-width:560px){.panel{right:0;bottom:0;width:100vw;max-width:100vw;height:100%;border-radius:0;border:0}.launcher{right:12px;bottom:12px;padding:12px 18px}}',
  ].join('\n');

  var ICON_CHAT = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.6-.8 1.1v.5"/><path d="M12 16.5h.01"/></svg>';
  var ICON_X = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  var host = document.createElement('div');
  host.id = 'ordenapp-chat';
  var shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML =
    '<style>' + CSS + '</style>' +
    '<div class="root">' +
    '  <button type="button" class="launcher" aria-haspopup="dialog" aria-expanded="false">' + ICON_CHAT + '<span data-t="launcher"></span></button>' +
    '  <section class="panel" role="dialog" aria-modal="false" aria-labelledby="oc-title" hidden>' +
    '    <div class="head"><div class="txt"><h2 id="oc-title" data-t="title"></h2><p data-t="subtitle"></p></div>' +
    '      <button type="button" class="x">' + ICON_X + '</button></div>' +
    '    <div class="log" role="log" aria-live="polite" aria-relevant="additions"></div>' +
    '    <form class="form" novalidate>' +
    '      <label class="sr" for="oc-input" data-t="inputLabel"></label>' +
    '      <textarea id="oc-input" rows="1" maxlength="' + MAX_LEN + '"></textarea>' +
    '      <button type="submit" class="send" data-t="send"></button>' +
    '    </form>' +
    '    <p class="note" data-t="note"></p>' +
    '  </section>' +
    '</div>';

  var $ = function (s) { return shadow.querySelector(s); };
  var launcher = $('.launcher'), panel = $('.panel'), closeBtn = $('.x'), log = $('.log');
  var form = $('.form'), input = $('textarea');

  var conversacion = false; // ¿ha escrito ya algo el visitante?
  var buscador = null;      // se crea la primera vez que hace falta

  function obtenerBuscador() {
    if (!buscador) buscador = crearBuscador(DATOS);
    return buscador;
  }

  function applyTexts() {
    shadow.querySelectorAll('[data-t]').forEach(function (el) { el.textContent = t(el.getAttribute('data-t')); });
    launcher.setAttribute('aria-label', t('launcherAria'));
    closeBtn.setAttribute('aria-label', t('close'));
    input.setAttribute('placeholder', t('placeholder'));
    if (!conversacion) renderWelcome();
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  // Markdown mínimo y seguro: párrafos, listas y **negrita**. Primero se escapa todo el HTML.
  function renderMarkdown(text) {
    var lines = escapeHtml(text).split(/\r?\n/);
    var html = '', list = null, para = [];
    function flushPara() { if (para.length) { html += '<p>' + para.join('<br>') + '</p>'; para = []; } }
    function closeList() { if (list) { html += '</' + list + '>'; list = null; } }
    lines.forEach(function (raw) {
      var line = raw.trim();
      var ol = line.match(/^\d+[.)]\s+(.*)$/), ul = line.match(/^[-*•]\s+(.*)$/);
      if (ol || ul) {
        flushPara();
        var type = ol ? 'ol' : 'ul';
        if (list !== type) { closeList(); html += '<' + type + '>'; list = type; }
        html += '<li>' + (ol || ul)[1] + '</li>';
      } else if (!line) {
        flushPara(); closeList();
      } else {
        closeList(); para.push(line);
      }
    });
    flushPara(); closeList();
    return html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }

  function addMessage(role, html, extraClass) {
    var div = document.createElement('div');
    div.className = 'msg ' + role + (extraClass ? ' ' + extraClass : '');
    var who = document.createElement('span');
    who.className = 'sr';
    who.textContent = (role === 'user' ? t('you') : t('bot')) + ': ';
    var body = document.createElement('div');
    body.innerHTML = html;
    div.appendChild(who);
    div.appendChild(body);
    log.appendChild(div);
    wireLinks(div);
    return body;
  }

  function addChips(labelText, items) {
    var chips = document.createElement('div');
    chips.className = 'chips';
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', labelText);
    if (labelText !== t('suggestionsLabel')) {
      var p = document.createElement('p');
      p.className = 'chips-label';
      p.textContent = labelText;
      chips.appendChild(p);
    }
    items.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = it.label;
      b.addEventListener('click', it.onClick);
      chips.appendChild(b);
    });
    log.appendChild(chips);
  }

  function quitarChips() {
    log.querySelectorAll('.chips').forEach(function (c) { c.remove(); });
  }

  function chipsDeEjemplo() {
    addChips(t('suggestionsLabel'), t('suggestions').map(function (q) {
      return { label: q, onClick: function () { ask(q); } };
    }));
  }

  function renderWelcome() {
    log.innerHTML = '';
    addMessage('bot', renderMarkdown(t('welcome')));
    chipsDeEjemplo();
  }

  function wireLinks(container) {
    container.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function () { if (window.innerWidth <= 560) close(); });
    });
  }

  function scrollTo(el) {
    // Lleva al principio de la respuesta, para que se lea desde el título.
    log.scrollTop = Math.max(0, el.offsetTop - log.offsetTop - 8);
  }

  function enlaceFaq(l) {
    return '<div class="foot"><a href="#preguntas">' + escapeHtml(t('faq', l)) + '</a></div>';
  }

  function mostrarSeccion(seccion, l) {
    var html = '<h3>' + escapeHtml(seccion.title) + '</h3>' + renderMarkdown(seccion.body);
    if (seccion.url) {
      html += '<div class="foot"><a href="' + escapeHtml(seccion.url) + '">' + escapeHtml(t('seePage', l)) + '</a> · ' + escapeHtml(seccion.doc) + '</div>';
    }
    return addMessage('bot', html).parentNode;
  }

  function responder(resultado) {
    var l = resultado.lang || lang();
    var el;
    if (resultado.tipo === 'saludo') {
      el = addMessage('bot', renderMarkdown(t('hello', l))).parentNode;
      chipsDeEjemplo();
    } else if (resultado.tipo === 'gracias') {
      el = addMessage('bot', renderMarkdown(t('thanks', l))).parentNode;
    } else if (resultado.tipo === 'respuesta') {
      el = mostrarSeccion(resultado.mejor.seccion, l);
      if (resultado.sugerencias && resultado.sugerencias.length) {
        addChips(t('alsoLabel', l), resultado.sugerencias.map(function (s) {
          return {
            label: s.seccion.title,
            onClick: function () {
              quitarChips();
              addMessage('user', renderMarkdown(s.seccion.title));
              scrollTo(mostrarSeccion(s.seccion, l));
            },
          };
        }));
      }
    } else {
      var texto = t('notFound', l) + (CONTACTO ? '\n\n' + t('contact', l) + CONTACTO + '.' : '');
      el = addMessage('bot', renderMarkdown(texto) + enlaceFaq(l), 'err').parentNode;
    }
    scrollTo(el);
  }

  function ask(question) {
    question = (question || '').trim();
    if (!question) return;
    conversacion = true;
    quitarChips();
    input.value = '';
    autosize();
    addMessage('user', renderMarkdown(question));
    if (question.length > MAX_LEN) {
      scrollTo(addMessage('bot', renderMarkdown(t('tooLong')), 'err').parentNode);
      return;
    }
    var resultado;
    try {
      resultado = obtenerBuscador().buscar(question, { lang: lang() });
    } catch (e) {
      scrollTo(addMessage('bot', renderMarkdown(t('loadError')) + enlaceFaq(), 'err').parentNode);
      return;
    }
    responder(resultado);
  }

  function open() {
    panel.hidden = false;
    launcher.hidden = true;
    launcher.setAttribute('aria-expanded', 'true');
    setTimeout(obtenerBuscador, 0);
    setTimeout(function () { input.focus(); }, 30);
  }
  function close() {
    panel.hidden = true;
    launcher.hidden = false;
    launcher.setAttribute('aria-expanded', 'false');
    launcher.focus();
  }

  function autosize() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight + 4, 140) + 'px';
  }

  launcher.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); ask(input.value); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(input.value); }
  });
  input.addEventListener('input', autosize);

  // Cambia los textos del widget cuando la página cambia de idioma.
  new MutationObserver(applyTexts).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  function mount() { document.body.appendChild(host); applyTexts(); }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
