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
export const UMBRAL = 1.6;

export function normalizar(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function palabras(texto, lang) {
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

export function parecido(q, d) {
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
export function detectarIdioma(limpia) {
  const ws = limpia.split(' ');
  const cuenta = (lang) => ws.filter((w) => STOPSETS[lang].has(w) && !(STOPSETS.es.has(w) && STOPSETS.en.has(w))).length;
  const es = cuenta('es');
  const en = cuenta('en');
  if (en >= 2 && en > es * 2) return 'en';
  if (es >= 2 && es > en * 2) return 'es';
  return null;
}

/** Parte de las palabras del texto más corto que también están en el otro (0 = nada en común, 1 = todo). */
export function solape(a, b, lang) {
  const A = new Set(palabras(a, lang));
  const B2 = new Set(palabras(b, lang));
  if (!A.size || !B2.size) return 0;
  let n = 0;
  A.forEach((w) => B2.has(w) && n++);
  return n / Math.min(A.size, B2.size);
}

export function crearBuscador(datos) {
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
