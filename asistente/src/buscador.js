// Buscador del asistente de OrdenApp. Funciona en el navegador, sin servidor ni Internet.
//
// Cómo decide la respuesta:
//   1. Limpia la pregunta (minúsculas, sin tildes, sin palabras vacías como «el», «de», «cómo»).
//   2. Puntúa cada sección de kb/ con BM25 (el título cuenta doble).

const STOP = {
  es: 'a al algo hace hacer algun alguna alguno algunos ante como con cual cuales cuando cuanto cuanta de del desde donde el ella ellas ellos en entre era es esa ese eso esta este esto estas estos fue ha haber han has hay la las le les lo los me mas mi mis mucho mucha muchos muchas muy nada ni no nos o os otra otro para pero poco por porque puede pueden puedes puedo que quien se sea ser si sin sobre son su sus tambien te tengo tiene tienen tu tus un una uno unos unas usted vez y ya yo por favor hola',
  en: 'a about all also am an and any are as at be been but by can could did do does doing for from get had has have how i if in into is it its just me my need no not of on or our please should so some than that the their them then there these they this to too us was we what when where which who why will with would you your much many lot hello hi',
};
const STOPSETS = { es: new Set(STOP.es.split(' ')), en: new Set(STOP.en.split(' ')) };

const K1 = 1.2;
const B = 0.75;
const PESO_TITULO = 2;
/** Todavía no hay mínimo: se enseña la mejor sección que coincida en algo. */
export const UMBRAL = 0;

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

/** Cuánto se parecen dos palabras ya normalizadas: por ahora, solo si son iguales. */
export function parecido(q, d) {
  return q === d ? 1 : 0;
}

export function crearBuscador(datos) {
  const porIdioma = {};
  for (const lang of Object.keys(STOPSETS)) {
    const secciones = datos.secciones.filter((s) => s.lang === lang);
    const docs = secciones.map((s) => {
      const tf = new Map();
      const add = (w, n) => tf.set(w, (tf.get(w) || 0) + n);
      palabras(s.title, lang).forEach((w) => add(w, PESO_TITULO));
      palabras(s.body, lang).forEach((w) => add(w, 1));
      let len = 0;
      tf.forEach((n) => (len += n));
      return { seccion: s, tf, len };
    });
    const vocab = new Set();
    docs.forEach((d) => d.tf.forEach((_, w) => vocab.add(w)));
    const media = docs.reduce((a, d) => a + d.len, 0) / (docs.length || 1);
    porIdioma[lang] = { docs, vocab: [...vocab], media };
  }

  /** Términos de búsqueda con su peso: las palabras importantes de la pregunta. */
  function terminos(pregunta, lang) {
    const base = palabras(pregunta, lang);
    const pesos = new Map(base.map((w) => [w, 1]));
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
    return idx.docs
      .map((d, i) => ({ seccion: d.seccion, puntuacion: puntos[i] }))
      .filter((r) => r.puntuacion > 0)
      .sort((a, b) => b.puntuacion - a.puntuacion);
  }

  /**
   * Busca la mejor respuesta.
   * Devuelve { tipo: 'respuesta' | 'nada', lang, mejor?, sugerencias? }
   * Busca primero en el idioma de la página; si no encuentra nada, prueba en el otro idioma.
   */
  function buscar(pregunta, { lang = 'es' } = {}) {
    lang = STOPSETS[lang] ? lang : 'es';
    const limpia = normalizar(pregunta);
    if (!limpia) return { tipo: 'nada', lang };

    const orden = [lang, ...Object.keys(STOPSETS).filter((l) => l !== lang)];
    for (const l of orden) {
      const res = puntuar(pregunta, l);
      if (res.length && res[0].puntuacion >= UMBRAL) {
        const mejor = res[0];
        const sugerencias = [];
        return { tipo: 'respuesta', lang: l, mejor, sugerencias };
      }
    }
    return { tipo: 'nada', lang };
  }

  return { buscar, puntuar, terminos };
}
