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
