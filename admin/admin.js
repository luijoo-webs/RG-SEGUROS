/* RG Asesorías y Seguros — Panel del equipo (admin y asesores).
   Todos los datos pasan por funciones del servidor (panel_*) que validan el rol.
   El texto de clientes se inserta siempre como texto (nunca como HTML). */
(function () {
  'use strict';

  var C = window.RG_CONFIG || {};
  var app = document.getElementById('app');
  var ico = window.RGIcon || function () { return null; };
  var saludo = window.RGSaludo || function () { return 'Hola'; };
  var ESTADOS = { nueva: 'Nueva', en_gestion: 'En gestión', cotizada: 'Cotizada', ganada: 'Ganada', perdida: 'Perdida' };
  var TIPOS = {
    solicitud_creada: 'Nueva solicitud', mensaje_cliente: 'Mensaje del cliente', mensaje_asesor: 'Respuesta al cliente',
    nota_interna: 'Nota interna', estado: 'Cambio de estado', asignacion: 'Asignación', contacto: 'Contacto', atendida: 'Atendida',
    equipo: 'Equipo', eliminada: 'Eliminada', reclamada: 'Caso reclamado', soltada: 'Devuelta a la bandeja', cerrada: 'Caso cerrado',
    venta_manual: 'Venta registrada', gasto: 'Gasto', gasto_eliminado: 'Gasto eliminado', ia: 'RG AI'
  };
  var SEGUROS = ['Seguro de Movilidad', 'Seguro de Hogar', 'Seguro de Salud', 'Seguro de Vida', 'Seguro Educativo', 'Seguro de Accidentes Personales',
    'Seguro Empresarial Multirriesgo', 'Seguro de Responsabilidad Civil', 'Seguro de Cumplimiento', 'Seguro de Transporte', 'Vida Grupo', 'ARL', 'Otro'];
  var CATEGORIAS = ['Arriendo', 'Nómina', 'Servicios', 'Publicidad', 'Transporte', 'Papelería', 'Impuestos', 'Tecnología', 'Otros'];

  // ---------- Utilidades DOM (texto seguro) ----------
  function el(tag, attrs) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var h = arguments[i];
      (Array.isArray(h) ? h : [h]).forEach(function (x) { if (x != null && x !== false) n.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
    }
    return n;
  }
  function vaciar(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function fecha(iso, corta) {
    if (!iso) return '—';
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) iso += 'T12:00:00Z'; // un día sin hora se leería como medianoche UTC = día anterior en Colombia
    return new Date(iso).toLocaleString('es-CO', corta ? { day: 'numeric', month: 'short', timeZone: 'America/Bogota' } : { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' });
  }
  function hace(iso) {
    var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'ahora';
    if (m < 60) return 'hace ' + m + ' min';
    if (m < 1440) return 'hace ' + Math.round(m / 60) + ' h';
    return 'hace ' + Math.round(m / 1440) + ' d';
  }
  function pill(estado) { return el('span', { class: 'pill pill--' + estado, text: ESTADOS[estado] || estado }); }
  var toastTimer;
  function toast(texto) {
    var t = document.querySelector('.toast') || document.body.appendChild(el('div', { class: 'toast', role: 'status' }));
    t.textContent = texto; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 5000);
  }
  function telefonoWa(t) {
    var d = String(t || '').replace(/\D/g, '');
    if (d.length === 10 && d.charAt(0) === '3') return '57' + d;
    return d;
  }
  var COP = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
  function plata(n, corta) {
    if (n == null) return '—';
    n = Number(n);
    if (corta && Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' M';
    return COP.format(n);
  }
  function horas(h) { return h == null ? '—' : h < 48 ? Math.round(h) + ' h' : Math.round(h / 24) + ' d'; }
  function hbars(lista, etiqueta, valor, fmt) {
    var tope = Math.max.apply(null, [1].concat(lista.map(function (x) { return Number(x[valor]) || 0; })));
    return lista.length ? lista.map(function (x) {
      var barra = el('i'); barra.style.width = ((Number(x[valor]) || 0) / tope * 100) + '%';
      return el('div', { class: 'hbar' }, el('span', { text: x[etiqueta] }), el('div', {}, barra), el('b', { text: fmt ? fmt(x[valor], true) : String(x[valor]) }));
    }) : el('p', { class: 'muted', text: 'Sin datos en el periodo.' });
  }
  function stat(n, texto, cls, icono) {
    return el('div', { class: 'stat' + (cls ? ' ' + cls : '') }, icono ? el('span', { class: 'stat__ico' }, ico(icono)) : null,
      el('b', { text: n == null ? '—' : String(n) }), el('span', { text: texto }));
  }
  function casoUrl(token) { return new URL('../caso/#' + token, location.href).href; }

  // ---------- Sin configuración ----------
  if (!C.supabaseUrl || !C.supabaseKey || !window.supabase) {
    vaciar(app).appendChild(el('div', { class: 'login' }, el('div', { class: 'login__box' },
      el('p', { class: 'eyebrow', text: 'Configuración pendiente' }),
      el('h1', { class: 'h1', text: 'Panel no conectado' }),
      el('p', { class: 'muted', text: 'Falta la URL y la clave pública de Supabase en config.js (ver supabase/INSTRUCCIONES.md).' }))));
    return;
  }

  var sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });
  var yo = null, equipo = [], vista = null, seleccion = null, canal = null;
  var filtros = { estado: 'abiertas', asignado: '', q: '' };
  var main, nav = {};

  function rpc(fn, args) {
    return sb.rpc(fn, args || {}).then(function (r) {
      if (r.error) {
        if (/NO_AUTORIZADO|JWT|not authenticated/i.test(r.error.message)) toast('Tu sesión no tiene permisos para esta acción.');
        throw r.error;
      }
      return r.data;
    });
  }
  var ERRORES = {
    TERMINA_TU_CASO: 'Primero cotiza o cierra tu caso activo; luego reclama el siguiente.',
    YA_RECLAMADA: 'Otra persona reclamó ese caso primero. Toma el siguiente de la bandeja.',
    USA_CERRAR: 'Para cerrar un caso usa «Cerrar con venta» o «Cerrar sin venta».',
    NO_ES_TU_CASO: 'Este caso lo tiene otra persona del equipo.',
    PRIMA_INVALIDA: 'Escribe la prima anual en pesos (mayor que cero).',
    COMISION_INVALIDA: 'La comisión debe estar entre 0 y el valor de la prima.',
    FALTA_ASEGURADORA: 'Indica la aseguradora que emite la póliza.',
    FALTA_MOTIVO: 'Elige el motivo por el que no hubo venta.',
    NO_AUTORIZADO: 'Tu usuario no tiene permiso para esta acción.',
    NO_EXISTE: 'Ese registro ya no existe.',
    FALTA_NOMBRE: 'Escribe el nombre del cliente.',
    FALTA_SEGURO: 'Elige el seguro vendido.',
    CORREO_INVALIDO: 'El correo no es válido (puedes dejarlo vacío).',
    FECHA_INVALIDA: 'Revisa la fecha.',
    FALTA_CONCEPTO: 'Escribe el concepto del gasto.',
    VALOR_INVALIDO: 'Escribe el valor en pesos (mayor que cero).',
    ASESOR_INVALIDO: 'Elige un asesor del equipo.'
  };
  function mensajeError(e) {
    var m = (e && e.message) || '';
    var k = Object.keys(ERRORES).filter(function (x) { return m.indexOf(x) >= 0; })[0];
    return k ? ERRORES[k] : 'Ocurrió un error: ' + (m || 'inténtalo de nuevo') + '.';
  }
  function falla(e) { console.error(e); toast(mensajeError(e)); }

  // ---------- Inicio de sesión ----------
  function pantallaLogin(mensaje) {
    if (canal) { sb.removeChannel(canal); canal = null; }
    var err = el('p', { class: 'alert alert--error', role: 'alert', hidden: !mensaje, text: mensaje || '' });
    var correo = el('input', { class: 'input', id: 'l-correo', type: 'email', autocomplete: 'username', required: true });
    var clave = el('input', { class: 'input', id: 'l-clave', type: 'password', autocomplete: 'current-password', required: true });
    var boton = el('button', { class: 'btn', type: 'submit', text: 'Entrar' });
    var form = el('form', {
      onsubmit: function (e) {
        e.preventDefault(); err.hidden = true; boton.disabled = true;
        sb.auth.signInWithPassword({ email: correo.value.trim(), password: clave.value }).then(function (r) {
          if (r.error) { err.textContent = 'Correo o contraseña incorrectos.'; err.hidden = false; return; }
          return iniciar();
        }).catch(falla).then(function () { boton.disabled = false; });
      }
    },
      el('div', {}, el('label', { class: 'label', for: 'l-correo', text: 'Correo' }), correo),
      el('div', {}, el('label', { class: 'label', for: 'l-clave', text: 'Contraseña' }), clave),
      err, boton);
    vaciar(app).appendChild(el('div', { class: 'login' }, el('div', { class: 'login__box' },
      el('img', { src: '../assets/logo-rg.png', alt: '' }),
      el('p', { class: 'eyebrow', text: 'RG Asesorías y Seguros' }),
      el('h1', { class: 'h1', text: 'Panel del equipo' }),
      el('p', { class: 'muted', text: 'Acceso privado para la administración y los asesores.' }),
      form,
      el('p', { style: 'margin:16px 0 0;font-size:.85rem' }, el('a', { href: '../', text: '← Volver al sitio' })))));
    correo.focus();
  }

  function iniciar() {
    return rpc('panel_yo').then(function (p) {
      yo = p;
      if (!yo || (yo.rol !== 'admin' && yo.rol !== 'asesor')) {
        vaciar(app).appendChild(el('div', { class: 'login' }, el('div', { class: 'login__box' },
          el('h1', { class: 'h1', text: 'Sin permisos' }),
          yo && yo.rol === 'cliente'
            ? el('p', { class: 'muted', text: 'Este panel es solo para el equipo de RG. Tus solicitudes están en Mi cuenta.' })
            : el('p', { class: 'muted', text: 'Tu cuenta aún no tiene un rol asignado. Pide a la administración que te dé acceso de asesor.' }),
          yo && yo.rol === 'cliente' ? el('a', { class: 'btn', href: '../cuenta/', text: 'Ir a Mi cuenta' }) : null,
          el('button', { class: yo && yo.rol === 'cliente' ? 'btn btn--line' : 'btn', type: 'button', text: 'Cerrar sesión', onclick: salir }))));
        return;
      }
      return rpc('panel_equipo').then(function (e) { equipo = e; armarShell(); contarCola(); cargarNotifs(); ir(yo.rol === 'admin' ? 'resumen' : 'solicitudes'); escucharCambios(); });
    }).catch(function (e) { falla(e); pantallaLogin('No se pudo validar tu sesión. Ingresa de nuevo.'); });
  }
  function salir() { sb.auth.signOut().then(function () { pantallaLogin(); }); }

  // ---------- Estructura del panel ----------
  var badge, live, avisos, campana, notifs = { sin_leer: 0, items: [] };
  function armarShell() {
    var side = el('aside', { class: 'adm__side', 'aria-label': 'Menú del panel' });
    side.appendChild(el('a', { class: 'adm__brand', href: '../' }, el('img', { src: '../assets/logo-rg.png', alt: '' }),
      el('span', {}, el('b', { text: 'RG Seguros' }), el('small', { text: 'Panel del equipo' }))));
    // Búsqueda global: tecla "/" desde cualquier parte del panel
    var buscar = el('input', { type: 'search', placeholder: 'Buscar cliente…', title: 'Nombre, correo, teléfono o código', 'aria-label': 'Buscar solicitudes por nombre, correo, teléfono o código', autocomplete: 'off' });
    side.appendChild(el('form', { class: 'adm__search', role: 'search', onsubmit: function (e) {
      e.preventDefault(); var v = buscar.value.trim(); if (!v) return;
      side.classList.remove('is-open'); seleccion = null; buscar.blur(); ir('solicitudes', { q: v });
    } }, ico('buscar'), buscar, el('kbd', { 'aria-hidden': 'true', text: '/' })));
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); buscar.focus(); }
    });
    var grupos = [
      ['Día a día', [['solicitudes', 'Solicitudes', 'solicitudes'], ['clientes', 'Clientes', 'clientes'], ['actividad', 'Actividad', 'actividad']]],
      ['Administración', [['resumen', 'Resumen', 'inicio', true], ['finanzas', 'Finanzas', 'finanzas', true], ['supervisar', 'Supervisar', 'supervisar', true], ['equipo', 'Equipo', 'equipo', true]]]
    ];
    badge = el('span', { class: 'badge', hidden: true, title: 'Solicitudes por reclamar' });
    grupos.forEach(function (g) {
      var items = g[1].filter(function (it) { return !it[3] || yo.rol === 'admin'; });
      if (!items.length) return;
      side.appendChild(el('p', { class: 'adm__grupo', text: g[0] }));
      items.forEach(function (it) {
        nav[it[0]] = el('button', { class: 'adm__nav', type: 'button', onclick: function () { side.classList.remove('is-open'); ir(it[0]); } },
          ico(it[2]), el('span', { text: it[1] }), it[0] === 'solicitudes' ? badge : null);
        side.appendChild(nav[it[0]]);
      });
    });
    side.appendChild(el('button', { class: 'adm__nav adm__nav--accion', type: 'button', onclick: function () { side.classList.remove('is-open'); dialogoVenta(); } }, ico('mas'), el('span', { text: 'Registrar venta' })));
    campana = el('button', { class: 'icon-btn campana', type: 'button', 'aria-label': 'Notificaciones', 'aria-expanded': 'false', onclick: abrirNotifs }, ico('campana'), el('span', { class: 'campana__n', hidden: true }));
    live = el('span', { class: 'live' }, el('i'), el('span', { text: 'Conectando…' }));
    avisos = 'Notification' in window ? el('button', { class: 'adm__avisos', type: 'button', onclick: function () {
      Notification.requestPermission().then(pintarAvisos);
    } }) : null;
    pintarAvisos();
    var nombreYo = yo.nombre || yo.email;
    side.appendChild(el('div', { class: 'adm__me' },
      el('div', { class: 'adm__who' },
        el('span', { class: 'adm__avatar', 'aria-hidden': 'true', text: nombreYo.charAt(0).toUpperCase() }),
        el('div', {}, el('b', { text: nombreYo }), el('small', { text: yo.rol === 'admin' ? 'Administración' : 'Asesor' }))),
      live, avisos,
      el('button', { class: 'adm__salir', type: 'button', onclick: salir }, ico('salir'), 'Cerrar sesión')));
    main = el('main', { class: 'adm__main', id: 'contenido' });
    var burger = el('button', { class: 'adm__burger', type: 'button', 'aria-label': 'Abrir menú', onclick: function () { side.classList.toggle('is-open'); } }, el('span'), el('span'), el('span'));
    main.burger = burger;
    vaciar(app).appendChild(el('div', { class: 'adm' }, side, main));
  }
  function cabecera(eyebrow, titulo, extra) {
    return el('div', { class: 'adm__head' }, el('div', {}, main.burger, el('p', { class: 'eyebrow', text: eyebrow }), el('h1', { class: 'h1', text: titulo })), el('div', { class: 'adm__head-extra' }, extra || null, campana));
  }
  function pintarAvisos() {
    if (!avisos) return;
    var p = Notification.permission;
    vaciar(avisos).appendChild(ico('campana'));
    avisos.appendChild(document.createTextNode(p === 'granted' ? 'Avisos activados' : p === 'denied' ? 'Avisos bloqueados' : 'Activar avisos'));
    avisos.disabled = p !== 'default';
    avisos.title = p === 'denied' ? 'Permítelos desde la configuración del navegador' : p === 'default' ? 'Te avisamos en el escritorio cuando llegue una solicitud o un mensaje' : '';
  }
  // Aviso en pantalla y, si la pestaña está en segundo plano, notificación de escritorio
  function avisar(texto) {
    toast(texto);
    if (document.hidden && window.Notification && Notification.permission === 'granted') {
      try { new Notification('RG · Panel del equipo', { body: texto, icon: '../assets/logo-rg.png', tag: 'rg-panel' }); } catch (e) { /* algunos navegadores solo permiten notificar desde un service worker */ }
    }
  }
  // Contador de la bandeja en el menú y en el título de la pestaña
  function contarCola(n) {
    if (n == null) return rpc('panel_solicitudes', { p_estado: 'abiertas', p_asignado: 'sin_asignar', p_limite: 100 }).then(function (r) { contarCola(r.items.length); }).catch(function () {});
    badge.textContent = String(n); badge.hidden = !n;
    document.title = (n ? '(' + n + ') ' : '') + 'Panel del equipo | RG Asesorías y Seguros';
  }
  function copiar(texto, boton) {
    var ok = function () { toast('Copiado: ' + texto); };
    (navigator.clipboard ? navigator.clipboard.writeText(texto) : Promise.reject()).then(ok, function () { window.prompt('Copia este dato:', texto); });
    if (boton) boton.blur();
  }
  function copiable(texto) {
    return el('button', { class: 'copiable', type: 'button', title: 'Copiar', onclick: function () { copiar(texto, this); } }, texto, ico('copiar'));
  }
  function ir(v, opciones) {
    vista = v;
    Object.keys(nav).forEach(function (k) { if (k === v) nav[k].setAttribute('aria-current', 'page'); else nav[k].removeAttribute('aria-current'); });
    vaciar(main).appendChild(el('p', { class: 'muted', text: 'Cargando…' }));
    var vistas = { resumen: verResumen, finanzas: verFinanzas, supervisar: verSupervisar, solicitudes: verSolicitudes, clientes: verClientes, actividad: verActividad, equipo: verEquipo };
    return (vistas[v] || verSolicitudes)(opciones).catch(falla);
  }

  // ---------- Resumen (solo admin) ----------
  var dias = 30;
  function verResumen() {
    return Promise.all([rpc('panel_resumen', { p_dias: dias }), rpc('panel_solicitudes', { p_estado: 'abiertas', p_limite: 300 })]).then(function (rr) {
      var r = rr[0], abiertas = rr[1].items;
      var sel = el('select', { class: 'select', 'aria-label': 'Periodo', onchange: function () { dias = Number(this.value); ir('resumen'); } },
        [7, 30, 90, 365].map(function (d) { return el('option', { value: d, selected: d === dias, text: 'Últimos ' + d + ' días' }); }));
      vaciar(main).appendChild(cabecera(saludo() + ', ' + String(yo.nombre || '').split(' ')[0], 'Resumen del negocio', sel));
      main.appendChild(el('div', { class: 'stats' },
        stat(r.sin_responder, 'Clientes esperan respuesta', r.sin_responder > 0 ? 'stat--alert' : '', 'chat'),
        stat(r.en_cola, 'En la bandeja sin reclamar', r.en_cola > 0 ? 'stat--alert' : '', 'solicitudes'),
        stat(r.tasa_cierre == null ? null : r.tasa_cierre + ' %', 'Tasa de cierre', 'stat--azul', 'meta'),
        stat(plata(r.comisiones, true), 'Comisiones del periodo', 'stat--oro', 'dinero')));
      var mini = function (n, t) { return el('div', { class: 'stat' }, el('b', { text: n == null ? '—' : String(n) }), el('span', { text: t })); };
      main.appendChild(el('div', { class: 'stats stats--mini' },
        mini(r.total, 'Solicitudes del periodo'), mini(r.abiertas, 'Abiertas ahora'),
        mini(r.primera_respuesta_horas == null ? null : r.primera_respuesta_horas + ' h', 'Tiempo 1.ª respuesta'),
        mini(horas(r.resolucion_horas), 'Tiempo hasta el cierre'),
        mini(r.clientes, 'Clientes'), mini(r.cuentas, 'Cuentas creadas'), mini(r.rg_ai, 'Consultas a RG AI')));

      // Lo que hay que atender ya: clientes esperando respuesta y casos sin reclamar, del más antiguo al más nuevo
      var desde = function (s) { return new Date(s.asignado_a ? s.ultimo_mensaje_at : s.created_at); };
      var urgentes = abiertas.filter(function (s) { return s.pendiente_equipo || !s.asignado_a; })
        .sort(function (a, b) { return desde(a) - desde(b); });
      var atencion = el('section', { class: 'card' },
        el('div', { class: 'card__head' }, el('h2', {}, ico('alerta'), 'Atención ahora'),
          urgentes.length ? el('button', { class: 'btn btn--line btn--sm', type: 'button', text: 'Ir a la bandeja', onclick: function () { modo = 'bandeja'; seleccion = null; ir('solicitudes'); } }) : null),
        urgentes.length ? el('ul', { class: 'urg' }, urgentes.slice(0, 6).map(function (s) {
          var espera = !s.asignado_a;
          return el('li', {}, el('button', { type: 'button', onclick: function () { modo = 'bandeja'; seleccion = s.id; ir('solicitudes'); } },
            el('span', { class: 'urg__ini ' + (espera ? 'urg__ini--cola' : 'urg__ini--alerta'), 'aria-hidden': 'true', text: (s.nombre || '?').charAt(0).toUpperCase() }),
            el('span', {}, el('b', { text: s.nombre + ' ' + s.apellido }),
              el('small', { text: s.codigo + ' · ' + (espera ? 'Nueva, sin reclamar' : 'Espera respuesta de ' + (s.asignado_nombre || 'su asesor')) })),
            el('time', { text: hace(espera ? s.created_at : s.ultimo_mensaje_at).replace('hace ', '') })));
        }).concat(urgentes.length > 6 ? [el('li', { class: 'muted', style: 'font-size:.82rem;padding:4px 2px', text: 'y ' + (urgentes.length - 6) + ' más…' })] : []))
          : el('div', { class: 'aldia' }, ico('check'), el('span', { text: 'Todo al día: ningún cliente espera respuesta.' })));

      // Serie diaria (solicitudes y RG AI)
      var mapa = {}, mapaAi = {};
      r.por_dia.forEach(function (x) { mapa[x.dia] = x.n; });
      r.rg_ai_por_dia.forEach(function (x) { mapaAi[x.dia] = x.n; });
      var dd = [], hoy = new Date();
      for (var i = Math.min(dias, 90) - 1; i >= 0; i--) { var d = new Date(hoy); d.setDate(d.getDate() - i); dd.push(d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })); }
      var max = Math.max(1, Math.max.apply(null, dd.map(function (k) { return Math.max(mapa[k] || 0, mapaAi[k] || 0); })));
      var barras = function (m, cls) {
        return el('div', { class: 'bars', role: 'img', 'aria-label': 'Por día' }, dd.map(function (k) {
          var b = el('i', { class: cls || '', title: k + ': ' + (m[k] || 0) }); b.style.height = ((m[k] || 0) / max * 100) + '%'; return b;
        }));
      };
      var leyenda = el('div', { class: 'bars-legend' }, el('span', { text: fecha(dd[0], true) }), el('span', { text: fecha(dd[dd.length - 1], true) }));
      var estados = Object.keys(ESTADOS).map(function (k) { return { estado: ESTADOS[k], n: r.por_estado[k] || 0 }; });
      var asesores = el('table', { class: 'table' }, el('thead', {}, el('tr', {}, ['Asesor', 'Activos', 'Asignadas', 'Ganadas', '1.ª respuesta'].map(function (t) { return el('th', { text: t }); }))),
        el('tbody', {}, r.por_asesor.map(function (a) {
          return el('tr', {}, el('td', { text: a.nombre || '—' }), el('td', { text: String(a.activos == null ? '—' : a.activos) }), el('td', { text: String(a.asignadas) }), el('td', { text: String(a.ganadas) }), el('td', { text: a.respuesta_horas == null ? '—' : a.respuesta_horas + ' h' }));
        })));
      main.appendChild(el('div', { class: 'grid2' },
        atencion,
        el('section', { class: 'card' }, el('h2', {}, ico('tendencia'), 'Solicitudes por día'), barras(mapa), leyenda),
        el('section', { class: 'card' }, el('h2', {}, ico('doc'), 'Seguros más solicitados'), hbars(r.por_seguro, 'seguro', 'n')),
        el('section', { class: 'card' }, el('h2', {}, ico('robot'), 'Consultas a RG AI por día'), barras(mapaAi, 'ai'), leyenda.cloneNode(true)),
        el('section', { class: 'card' }, el('h2', {}, ico('solicitudes'), 'Solicitudes por estado'), hbars(estados, 'estado', 'n')),
        el('section', { class: 'card' }, el('h2', {}, ico('supervisar'), 'Rendimiento por asesor'), el('div', { class: 'table-wrap' }, asesores))));
    });
  }

  // ---------- Solicitudes: bandeja por reclamar y búsqueda ----------
  // Cada persona reclama un caso de la bandeja, lo resuelve (cotiza o cierra) y reclama el siguiente.
  var lista, detalle, zona, modo = 'bandeja';
  var ABIERTOS = ['nueva', 'en_gestion', 'cotizada'];
  function esAbierto(s) { return ABIERTOS.indexOf(s.estado) >= 0; }
  function esMio(s) { return s.asignado_a === yo.id; }
  function puedoGestionar(s) { return yo.rol === 'admin' || esMio(s); }
  function chips(seguros) {
    return el('div', { class: 'chips' }, (seguros.length ? seguros : ['Asesoría general']).map(function (x) { return el('span', { class: 'chip', text: x.replace(/^Seguro (de |)/, '') }); }));
  }
  function espera(iso) {
    var h = (Date.now() - new Date(iso).getTime()) / 3600000;
    return h >= 24 ? 'q--critica' : h >= 2 ? 'q--urgente' : '';
  }

  function verSolicitudes(opciones) {
    if (opciones && opciones.q != null) { modo = 'todas'; filtros.q = opciones.q; filtros.estado = ''; filtros.asignado = ''; }
    var tabs = el('div', { class: 'seg', role: 'tablist', 'aria-label': 'Vista de solicitudes' },
      [['bandeja', 'Bandeja'], ['todas', 'Buscar en todas']].map(function (t) {
        return el('button', { type: 'button', role: 'tab', 'aria-selected': String(modo === t[0]), text: t[1], onclick: function () { modo = t[0]; seleccion = null; ir('solicitudes'); } });
      }));
    vaciar(main).appendChild(cabecera('Gestión', 'Solicitudes', tabs));
    zona = main.appendChild(el('div'));
    lista = null;
    if (modo === 'bandeja') return seleccion ? abrirDetalle(seleccion) : pintarBandeja();
    return pintarTodas();
  }

  function reclamar(id) {
    return rpc('panel_reclamar', { p_id: id || null }).then(function (r) {
      if (!r.ok) { toast('La bandeja está vacía. ¡Buen trabajo!'); return pintarBandeja(); }
      toast('Caso reclamado: ahora es tuyo.');
      modo = 'bandeja';
      return abrirDetalle(r.id);
    }).catch(function (e) { falla(e); if (modo === 'bandeja' && !seleccion) pintarBandeja(); });
  }

  function pintarBandeja(aviso) {
    return Promise.all([
      rpc('panel_solicitudes', { p_estado: 'abiertas', p_asignado: 'mias', p_limite: 50 }),
      rpc('panel_solicitudes', { p_estado: 'abiertas', p_asignado: 'sin_asignar', p_limite: 100 }),
      rpc('panel_solicitudes', { p_estado: 'abiertas', p_asignado: 'equipo', p_limite: 100 })
    ]).then(function (r) {
      if (vista !== 'solicitudes' || modo !== 'bandeja' || seleccion) return;
      var mios = r[0].items, otros = r[2].items;
      var cola = r[1].items.slice().sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); });
      var activo = mios.filter(function (s) { return s.estado !== 'cotizada'; })[0];
      var esperando = mios.filter(function (s) { return s.estado === 'cotizada'; });
      var bloqueado = Boolean(activo) && yo.rol !== 'admin';
      contarCola(cola.length);
      vaciar(zona);

      if (aviso) zona.appendChild(el('div', { class: 'celebra' + (aviso === 'ganada' ? ' celebra--venta' : '') },
        el('b', { text: aviso === 'ganada' ? '¡Venta registrada!' : 'Caso cerrado' }),
        el('span', { text: cola.length ? 'Hay ' + cola.length + (cola.length === 1 ? ' solicitud esperando' : ' solicitudes esperando') + ' en la bandeja.' : 'No quedan solicitudes en la bandeja.' })));

      var kpi = function (n, t, icono, alerta) { return el('div', { class: 'kpi' + (alerta ? ' kpi--alerta' : '') }, ico(icono), el('div', {}, el('b', { text: String(n) }), el('span', { text: t }))); };
      zona.appendChild(el('div', { class: 'kpis' },
        kpi(cola.length, 'Por reclamar', 'solicitudes', cola.length > 0),
        kpi(mios.length, 'Mis casos', 'usuario'),
        kpi(esperando.length, 'Cotizados, esperan al cliente', 'reloj'),
        kpi(otros.length, 'En manos del equipo', 'supervisar')));

      // Mi caso activo (o invitación a reclamar el siguiente)
      if (activo) {
        zona.appendChild(el('section', { class: 'activo', 'aria-label': 'Mi caso activo' },
          el('div', {},
            el('p', { class: 'activo__eyebrow', text: 'Tu caso activo · ' + activo.codigo }),
            el('h2', { class: 'activo__nombre', text: activo.nombre + ' ' + activo.apellido }),
            chips(activo.seguros),
            el('p', { class: 'activo__meta', text: 'Lo reclamaste ' + hace(activo.reclamada_at || activo.ultimo_mensaje_at) + (activo.pendiente_equipo ? ' · el cliente espera tu respuesta' : '') })),
          el('button', { class: 'btn btn--yellow btn--grande', type: 'button', onclick: function () { abrirDetalle(activo.id); } }, 'Continuar el caso', ico('flecha'))));
      } else {
        zona.appendChild(el('section', { class: 'activo activo--libre', 'aria-label': 'Reclamar' },
          el('div', {},
            el('p', { class: 'activo__eyebrow', text: 'Sin caso activo' }),
            el('h2', { class: 'activo__nombre', text: cola.length ? 'Toma el siguiente caso' : 'La bandeja está al día' }),
            el('p', { class: 'activo__meta', text: cola.length ? 'Se asigna la solicitud que lleva más tiempo esperando: ' + cola[0].codigo + ', recibida ' + hace(cola[0].created_at) + '.' : 'Cuando entre una solicitud nueva te avisaremos aquí.' })),
          el('button', { class: 'btn btn--yellow btn--grande', type: 'button', disabled: !cola.length, onclick: function () { this.disabled = true; reclamar(null); } }, ico('rayo'), 'Reclamar siguiente')));
      }

      // Bandeja
      var grid = el('div', { class: 'qgrid' });
      if (!cola.length) grid.appendChild(el('div', { class: 'empty', text: 'No hay solicitudes por reclamar.' }));
      cola.forEach(function (s) {
        grid.appendChild(el('article', { class: 'q ' + espera(s.created_at) },
          el('div', { class: 'q__top' }, el('b', { text: s.codigo }), el('span', { class: 'q__espera' }, ico('reloj'), hace(s.created_at).replace('hace ', ''))),
          el('h3', { class: 'q__nombre', text: s.nombre + ' ' + s.apellido }),
          chips(s.seguros),
          s.mensaje ? el('p', { class: 'q__msg', text: '“' + s.mensaje + (s.mensaje.length >= 180 ? '…' : '') + '”' }) : null,
          el('div', { class: 'q__acciones' },
            el('button', { class: 'btn btn--sm', type: 'button', disabled: bloqueado, title: bloqueado ? 'Primero cotiza o cierra tu caso activo' : null, text: 'Reclamar', onclick: function () { this.disabled = true; reclamar(s.id); } }),
            el('button', { class: 'btn btn--line btn--sm', type: 'button', text: 'Ver', onclick: function () { abrirDetalle(s.id); } }))));
      });
      zona.appendChild(el('section', { class: 'bloque' },
        el('div', { class: 'bloque__head' }, el('h2', { text: 'Bandeja por reclamar' }),
          bloqueado ? el('span', { class: 'muted', text: 'Termina tu caso activo para reclamar otro.' }) : null),
        grid));

      if (esperando.length) zona.appendChild(el('section', { class: 'bloque' }, el('div', { class: 'bloque__head' }, el('h2', { text: 'Mis cotizaciones en espera' })), tablaCasos(esperando, false)));
      if (otros.length) zona.appendChild(el('section', { class: 'bloque' }, el('div', { class: 'bloque__head' }, el('h2', { text: 'En manos del equipo' })), tablaCasos(otros, true)));
    });
  }

  function tablaCasos(items, conAsesor) {
    return el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
      el('thead', {}, el('tr', {}, ['Código', 'Cliente', 'Estado'].concat(conAsesor ? ['A cargo de'] : [], ['Movimiento']).map(function (t) { return el('th', { scope: 'col', text: t }); }))),
      el('tbody', {}, items.map(function (s) {
        return el('tr', { class: 'click', tabindex: 0, onclick: function () { abrirDetalle(s.id); }, onkeydown: function (e) { if (e.key === 'Enter') abrirDetalle(s.id); } },
          el('td', {}, s.pendiente_equipo ? el('span', { class: 'dot', title: 'Espera respuesta' }) : null, ' ', el('b', { text: s.codigo })),
          el('td', {}, el('div', { text: s.nombre + ' ' + s.apellido }), el('small', { class: 'muted', text: s.seguros.join(', ') || 'Asesoría general' })),
          el('td', {}, pill(s.estado)),
          conAsesor ? el('td', { class: 'muted', text: s.asignado_nombre || '—' }) : null,
          el('td', { class: 'muted', text: hace(s.ultimo_mensaje_at) }));
      }))));
  }

  function pintarTodas() {
    var q = el('input', { class: 'input', type: 'search', placeholder: 'Buscar por nombre, correo, teléfono, código o seguro', value: filtros.q, 'aria-label': 'Buscar' });
    var tq;
    q.addEventListener('input', function () { clearTimeout(tq); tq = setTimeout(function () { filtros.q = q.value.trim(); cargarLista(); }, 300); });
    var est = el('select', { class: 'select', 'aria-label': 'Estado', onchange: function () { filtros.estado = this.value; cargarLista(); } },
      [['abiertas', 'Abiertas'], ['', 'Todas']].concat(Object.keys(ESTADOS).map(function (k) { return [k, ESTADOS[k]]; }))
        .map(function (o) { return el('option', { value: o[0], selected: filtros.estado === o[0], text: o[1] }); }));
    var asg = el('select', { class: 'select', 'aria-label': 'Asignación', onchange: function () { filtros.asignado = this.value; cargarLista(); } },
      [['', 'Todo el equipo'], ['mias', 'Mis casos'], ['sin_asignar', 'En la bandeja'], ['equipo', 'De otros asesores']].map(function (o) { return el('option', { value: o[0], selected: filtros.asignado === o[0], text: o[1] }); }));
    lista = el('div');
    detalle = el('div');
    zona.appendChild(el('div', { class: 'toolbar' }, q, est, asg));
    zona.appendChild(el('div', { class: 'split' }, lista, detalle));
    if (seleccion) abrirDetalle(seleccion);
    else detalle.appendChild(el('div', { class: 'empty', text: 'Selecciona una solicitud para ver el caso.' }));
    return cargarLista();
  }

  function cargarLista() {
    if (!lista) return Promise.resolve();
    return rpc('panel_solicitudes', { p_estado: filtros.estado || null, p_busqueda: filtros.q || null, p_asignado: filtros.asignado || null, p_limite: 100, p_offset: 0 })
      .then(function (r) {
        vaciar(lista);
        if (!r.items.length) { lista.appendChild(el('div', { class: 'empty', text: 'No hay solicitudes con estos filtros.' })); return; }
        lista.appendChild(el('p', { class: 'muted', style: 'margin:0 0 8px;font-size:.82rem', text: r.total + (r.total === 1 ? ' solicitud' : ' solicitudes') }));
        lista.appendChild(tablaCasos(r.items, true));
        Array.prototype.forEach.call(lista.querySelectorAll('tr.click'), function (tr, i) { tr.dataset.id = r.items[i].id; tr.classList.toggle('is-sel', r.items[i].id === seleccion); });
      });
  }

  function abrirDetalle(id) {
    seleccion = id;
    if (vista !== 'solicitudes') return ir('solicitudes');
    if (lista) Array.prototype.forEach.call(lista.querySelectorAll('tr.click'), function (tr) { tr.classList.toggle('is-sel', tr.dataset.id === id); });
    return rpc('panel_solicitud', { p_id: id }).then(function (s) {
      if (seleccion !== id) return;
      if (modo === 'bandeja') {
        if (!detalle || !zona.contains(detalle) || detalle.dataset.id !== id) {
          vaciar(zona).appendChild(el('button', { class: 'link-btn volver', type: 'button', text: '← Volver a la bandeja', onclick: function () { seleccion = null; pintarBandeja(); } }));
          detalle = zona.appendChild(el('div', { class: 'detalle-full' }));
        }
      }
      pintarDetalle(s);
    }).catch(function (e) {
      if (/NO_EXISTE/.test(e.message)) { seleccion = null; toast('La solicitud ya no existe.'); ir('solicitudes'); } else falla(e);
    });
  }

  function registrar(id, canalContacto) { rpc('panel_registrar_contacto', { p_id: id, p_canal: canalContacto }).catch(falla); }

  var RAPIDAS = [
    ['Saludo', 'Hola {nombre}, soy {asesor} de RG Asesorías y Seguros. Recibí tu solicitud {codigo} y ya la estoy revisando. ¿En qué horario te queda mejor que te llame?', 'chat'],
    ['Pedir información', 'Hola {nombre}, para preparar tu cotización de {seguro} necesito algunos datos adicionales. ¿Me escribes por WhatsApp al 316 526 8039 para enviártelos? Por seguridad, no compartas documentos ni datos bancarios por este medio.', 'doc'],
    ['Cotización lista', 'Hola {nombre}, tu cotización ya está lista. Te la envié para que la revises con calma. Si quieres, comparamos opciones o resolvemos dudas por llamada.', 'escudo'],
    ['Seguimiento', 'Hola {nombre}, te escribo para saber si pudiste revisar la propuesta de tu solicitud {codigo}. Quedo pendiente de cualquier duda.', 'reloj'],
    ['Agradecer', 'Gracias por confiar en RG Asesorías y Seguros, {nombre}. Cualquier cosa que necesites, aquí estamos para acompañarte.', 'check']
  ];
  var MOTIVOS = ['Precio', 'Eligió otra aseguradora o agencia', 'El cliente no respondió', 'Ya no lo necesita', 'No cumple los requisitos', 'Otro'];
  function dialogoCierre(s, resultado) {
    var venta = resultado === 'ganada';
    var err = el('p', { class: 'alert alert--error', role: 'alert', hidden: true });
    var aseg = el('input', { class: 'input', id: 'c-aseg', maxlength: 80, required: true, autocomplete: 'off', placeholder: 'Ej.: la compañía que emite la póliza' });
    var prima = el('input', { class: 'input', id: 'c-prima', type: 'number', min: 1, step: 1, required: true, inputmode: 'numeric' });
    var comision = el('input', { class: 'input', id: 'c-comision', type: 'number', min: 0, step: 1, required: true, inputmode: 'numeric' });
    var pct = el('small', { class: 'muted' });
    var calc = function () { var p = Number(prima.value), c = Number(comision.value); pct.textContent = p > 0 && c >= 0 ? plata(c) + ' = ' + (c / p * 100).toFixed(1).replace('.', ',') + ' % de ' + plata(p) : ''; };
    prima.addEventListener('input', calc); comision.addEventListener('input', calc);
    var motivo = el('select', { class: 'select', id: 'c-motivo', required: true }, [el('option', { value: '', text: 'Elige un motivo' })].concat(MOTIVOS.map(function (m) { return el('option', { value: m, text: m }); })));
    var nota = el('textarea', { class: 'textarea', id: 'c-nota', maxlength: 240, placeholder: 'Detalle (opcional)' });
    var dlg = el('dialog', { class: 'modal', 'aria-labelledby': 'c-titulo' });
    var enviar = el('button', { class: venta ? 'btn btn--yellow' : 'btn', type: 'submit', text: venta ? 'Registrar venta' : 'Cerrar sin venta' });
    dlg.appendChild(el('form', { class: 'modal__form', onsubmit: function (e) {
      e.preventDefault(); err.hidden = true; enviar.disabled = true;
      var args = venta ? { p_id: s.id, p_resultado: 'ganada', p_prima: Number(prima.value), p_comision: Number(comision.value), p_aseguradora: aseg.value }
        : { p_id: s.id, p_resultado: 'perdida', p_motivo: motivo.value + (nota.value.trim() ? ' – ' + nota.value.trim() : '') };
      sb.rpc('panel_cerrar', args).then(function (r) {
        if (r.error) { err.textContent = mensajeError(r.error); err.hidden = false; enviar.disabled = false; return; }
        dlg.close(); seleccion = null; modo = 'bandeja';
        ir('solicitudes').then(function () { return pintarBandeja(resultado); });
      });
    } },
      el('p', { class: 'eyebrow', text: s.codigo + ' · ' + s.nombre + ' ' + s.apellido }),
      el('h2', { class: 'h1', id: 'c-titulo', style: 'font-size:1.3rem', text: venta ? 'Cerrar con venta' : 'Cerrar sin venta' }),
      venta ? el('div', { class: 'modal__campos' },
        el('div', {}, el('label', { class: 'label', for: 'c-aseg', text: 'Aseguradora' }), aseg),
        el('div', {}, el('label', { class: 'label', for: 'c-prima', text: 'Prima anual (COP)' }), prima),
        el('div', {}, el('label', { class: 'label', for: 'c-comision', text: 'Comisión de RG (COP)' }), comision, pct))
        : el('div', { class: 'modal__campos' },
          el('div', {}, el('label', { class: 'label', for: 'c-motivo', text: 'Motivo' }), motivo),
          el('div', {}, el('label', { class: 'label', for: 'c-nota', text: 'Detalle' }), nota)),
      err,
      el('div', { class: 'modal__acciones' },
        el('button', { class: 'btn btn--line', type: 'button', text: 'Cancelar', onclick: function () { dlg.close(); } }), enviar)));
    dlg.addEventListener('close', function () { dlg.remove(); });
    document.body.appendChild(dlg);
    dlg.showModal();
    (venta ? aseg : motivo).focus();
  }

  var PASOS = [['nueva', 'Recibida'], ['en_gestion', 'En gestión'], ['cotizada', 'Cotizada'], ['cerrada', 'Cerrada']];
  function pintarDetalle(s) {
    var mismo = detalle.dataset.id === s.id;
    var borrador = mismo && detalle.querySelector('#d-texto') ? detalle.querySelector('#d-texto').value : '';
    detalle.dataset.id = s.id;
    var url = casoUrl(s.token);
    var firma = (yo.nombre || 'el equipo') + ' de RG Asesorías y Seguros';
    var textoContacto = 'Hola ' + s.nombre + ', te escribe ' + firma + ' sobre tu solicitud ' + s.codigo + '. También puedes ver y responder aquí: ' + url;
    var abierto = esAbierto(s), mio = esMio(s), gestiono = puedoGestionar(s);
    var recargar = function () { abrirDetalle(s.id); };

    var contacto = el('div', { class: 'detail__actions' },
      el('a', { class: 'btn btn--sm btn--wa', href: 'https://wa.me/' + telefonoWa(s.telefono) + '?text=' + encodeURIComponent(textoContacto), target: '_blank', rel: 'noopener', onclick: function () { registrar(s.id, 'whatsapp'); } }, ico('chat'), 'WhatsApp'),
      el('a', { class: 'btn btn--line btn--sm', href: 'tel:+' + telefonoWa(s.telefono), onclick: function () { registrar(s.id, 'llamada'); } }, ico('telefono'), 'Llamar'),
      el('a', { class: 'btn btn--line btn--sm', href: 'mailto:' + s.email + '?subject=' + encodeURIComponent('Tu solicitud ' + s.codigo + ' · RG Asesorías y Seguros') + '&body=' + encodeURIComponent(textoContacto), onclick: function () { registrar(s.id, 'correo'); } }, ico('correo'), 'Correo'),
      el('button', { class: 'btn btn--line btn--sm', type: 'button', onclick: function () {
        var b = this;
        (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { b.lastChild.textContent = 'Enlace copiado'; registrar(s.id, 'enlace'); }, function () { window.prompt('Enlace del caso:', url); });
      } }, ico('copiar'), el('span', { text: 'Enlace del caso' })));

    // Pasos del caso
    var actual = abierto ? s.estado : 'cerrada', llegado = true;
    var pasos = el('ol', { class: 'pasos' }, PASOS.map(function (p) {
      var cls = p[0] === actual ? 'is-actual' : llegado ? 'is-hecho' : '';
      if (p[0] === actual) llegado = false;
      return el('li', { class: cls }, el('i'), el('span', { text: p[0] === 'cerrada' && !abierto ? ESTADOS[s.estado] : p[1] }));
    }));

    // Acciones principales según quién mira y en qué punto va el caso
    var principales = el('div', { class: 'hero__acciones' });
    if (abierto && !s.asignado_a) {
      principales.appendChild(el('button', { class: 'btn btn--yellow btn--grande', type: 'button', text: 'Reclamar este caso', onclick: function () { this.disabled = true; reclamar(s.id); } }));
    } else if (abierto && gestiono) {
      if (s.estado !== 'cotizada') principales.appendChild(el('button', { class: 'btn btn--white', type: 'button', text: 'Marcar como cotizada', onclick: function () {
        rpc('panel_actualizar', { p_id: s.id, p_estado: 'cotizada' }).then(function () { toast('Caso cotizado. Ya puedes reclamar otro mientras el cliente decide.'); recargar(); }).catch(falla);
      } }));
      principales.appendChild(el('button', { class: 'btn btn--yellow', type: 'button', text: 'Cerrar con venta', onclick: function () { dialogoCierre(s, 'ganada'); } }));
      principales.appendChild(el('button', { class: 'btn btn--ghost', type: 'button', text: 'Cerrar sin venta', onclick: function () { dialogoCierre(s, 'perdida'); } }));
      principales.appendChild(el('button', { class: 'link-btn link-btn--claro', type: 'button', text: 'Devolver a la bandeja', onclick: function () {
        if (!window.confirm('¿Devolver ' + s.codigo + ' a la bandeja para que otra persona la reclame?')) return;
        rpc('panel_soltar', { p_id: s.id }).then(function () { toast('Caso devuelto a la bandeja.'); seleccion = null; ir('solicitudes'); }).catch(falla);
      } }));
    } else if (!abierto) {
      principales.appendChild(el('div', { class: 'cierre' + (s.estado === 'ganada' ? ' cierre--venta' : '') },
        s.estado === 'ganada'
          ? [el('b', { text: 'Venta con ' + (s.aseguradora || '—') }), el('span', { text: 'Prima ' + plata(s.prima) + ' · Comisión ' + plata(s.comision) })]
          : [el('b', { text: 'Sin venta' }), el('span', { text: s.motivo_cierre || '' })]));
      if (gestiono) principales.appendChild(el('button', { class: 'link-btn link-btn--claro', type: 'button', text: 'Reabrir caso', onclick: function () {
        if (!window.confirm('¿Reabrir ' + s.codigo + '? Se borrarán los datos del cierre.')) return;
        rpc('panel_actualizar', { p_id: s.id, p_estado: 'en_gestion' }).then(function () { toast('Caso reabierto.'); recargar(); }).catch(falla);
      } }));
    }

    var quien = s.asignado_a ? (mio ? 'ti' : s.asignado_nombre || 'otro asesor') : null;
    var hero = el('div', { class: 'hero hero--' + s.estado },
      el('div', { class: 'hero__top' },
        el('p', { class: 'hero__eyebrow', text: s.codigo + ' · recibida ' + fecha(s.created_at) }),
        s.pendiente_equipo && abierto ? el('span', { class: 'hero__alerta' }, ico('chat'), 'El cliente espera respuesta') : null),
      el('h2', { class: 'hero__nombre', text: s.nombre + ' ' + s.apellido }),
      chips(s.seguros),
      el('p', { class: 'hero__meta', text: quien ? 'A cargo de ' + quien + (s.reclamada_at ? ' · desde ' + hace(s.reclamada_at) : '') : 'En la bandeja · esperando ' + hace(s.created_at).replace('hace ', '') }),
      pasos, principales);

    // Solo la administración reasigna
    var asignar = yo.rol === 'admin' ? el('select', { class: 'select', id: 'd-asignado', onchange: function () {
      var v = this.value;
      rpc('panel_actualizar', v ? { p_id: s.id, p_asignado_a: v } : { p_id: s.id, p_quitar_asignacion: true })
        .then(function () { toast('Asignación actualizada.'); recargar(); }).catch(falla);
    } }, [el('option', { value: '', text: 'En la bandeja (sin asignar)' })].concat(equipo.filter(function (p) { return p.rol !== 'ninguno'; })
      .map(function (p) { return el('option', { value: p.id, selected: p.id === s.asignado_a, text: p.nombre || p.email }); }))) : null;

    var hilo = el('div', { class: 'thread' });
    if (!s.mensajes.length) hilo.appendChild(el('p', { class: 'muted', text: 'Sin mensajes todavía.' }));
    s.mensajes.forEach(function (m) {
      hilo.appendChild(el('div', { class: 'msg msg--' + (m.interno ? 'interno' : m.autor) + (m.ia && !m.interno ? ' msg--ia' : '') }, m.texto,
        el('small', { text: (m.interno ? 'Nota interna · ' : '') + (m.autor === 'cliente' ? s.nombre : m.ia ? 'RG AI' : (m.por || 'Equipo')) + ' · ' + fecha(m.fecha) })));
    });

    // RG AI: qué está haciendo en este caso y el interruptor para el equipo
    var IA_TXT = { activa: 'RG AI está tomando los datos del cliente', completa: 'RG AI recogió los datos: lista para cotizar', humano: 'RG AI pasó el caso a un asesor', apagada: 'RG AI apagada en este caso' };
    var ia = abierto && s.ia_estado ? el('div', { class: 'ia-caja ia-caja--' + s.ia_estado },
      el('p', { class: 'ia-caja__top' }, ico(s.ia_estado === 'humano' ? 'alerta' : s.ia_estado === 'completa' ? 'check' : 'robot'), el('strong', { text: IA_TXT[s.ia_estado] || s.ia_estado }),
        el('button', { class: 'link-btn', type: 'button', onclick: function () {
          var activa = s.ia_estado !== 'activa';
          rpc('panel_ia', { p_id: s.id, p_activa: activa }).then(function () { toast(activa ? 'RG AI activada en este caso.' : 'RG AI apagada en este caso.'); recargar(); }).catch(falla);
        } }, s.ia_estado === 'activa' ? 'Apagar RG AI' : 'Activar RG AI')),
      s.ia_resumen ? el('p', { class: 'ia-caja__res', text: s.ia_resumen }) : null,
      s.ia_estado === 'activa' ? el('small', { class: 'muted', text: 'Si respondes al cliente, RG AI se retira sola.' }) : null) : null;

    var texto = el('textarea', { class: 'textarea', id: 'd-texto', maxlength: 4000, placeholder: 'Escribe tu respuesta al cliente…', 'aria-label': 'Mensaje' });
    texto.value = borrador;
    texto.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); composer.requestSubmit ? composer.requestSubmit() : enviar.click(); } });
    var interno = el('input', { type: 'checkbox', id: 'd-interno' });
    var enviar = el('button', { class: 'btn', type: 'submit', text: 'Enviar' });
    // Respuestas rápidas: se insertan con los datos del caso y se pueden editar antes de enviar
    var datosPlantilla = { nombre: s.nombre, asesor: yo.nombre || 'tu asesor', codigo: s.codigo, seguro: (s.seguros[0] || 'tu seguro').replace(/^Seguro (de |)/, '').toLowerCase() };
    var rapidas = el('div', { class: 'rapidas', role: 'group', 'aria-label': 'Respuestas rápidas' }, el('span', { text: 'Rápidas' }), RAPIDAS.map(function (r) {
      return el('button', { type: 'button', title: 'Insertar: ' + r[1].slice(0, 80) + '…', onclick: function () {
        var t = r[1].replace(/\{(\w+)\}/g, function (_, k) { return datosPlantilla[k] || ''; });
        texto.value = texto.value.trim() ? texto.value.replace(/\s+$/, '') + '\n\n' + t : t;
        if (interno.checked) { interno.checked = false; interno.dispatchEvent(new Event('change')); }
        texto.focus(); texto.setSelectionRange(texto.value.length, texto.value.length);
      } }, ico(r[2]), r[0]);
    }));
    interno.addEventListener('change', function () { texto.placeholder = interno.checked ? 'Nota interna para el equipo (el cliente no la ve)…' : 'Escribe tu respuesta al cliente…'; enviar.textContent = interno.checked ? 'Guardar nota' : 'Enviar'; });
    var composer = el('form', { class: 'composer', onsubmit: function (e) {
      e.preventDefault();
      var t = texto.value.trim(); if (!t) { texto.focus(); return; }
      var esNota = interno.checked;
      enviar.disabled = true;
      rpc('panel_enviar_mensaje', { p_id: s.id, p_texto: t, p_interno: esNota }).then(function (r) {
        texto.value = '';
        if (esNota) { toast('Nota interna guardada.'); return; }
        return sb.functions.invoke('notificar-cliente', { body: { mensaje_id: r.mensaje_id } }).then(function (n) {
          var d = n.data || {};
          if (d.ok) toast('Mensaje enviado. El cliente recibió un correo con el enlace a su caso.');
          else if (d.motivo === 'smtp_no_configurado') toast('Mensaje guardado en el caso. El correo automático no está configurado: avísale por WhatsApp o copia el enlace del caso.');
          else toast('Mensaje guardado en el caso, pero el correo no se pudo enviar. Avísale por WhatsApp o copia el enlace.');
        });
      }).catch(falla).then(function () { enviar.disabled = false; texto.value = ''; recargar(); });
    } },
      rapidas,
      texto,
      el('div', { class: 'composer__row' },
        el('div', { style: 'display:grid;gap:2px' },
          el('label', { class: 'check', for: 'd-interno' }, interno, 'Nota interna (el cliente no la ve)'),
          el('span', { class: 'composer__hint', text: 'Ctrl + Enter para enviar' })),
        el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' },
          s.pendiente_equipo ? el('button', { class: 'btn btn--line btn--sm', type: 'button', text: 'Marcar atendida', onclick: function () {
            rpc('panel_marcar_atendida', { p_id: s.id }).then(recargar).catch(falla);
          } }) : null,
          enviar)));

    var actividad = el('details', { style: 'margin-top:18px' }, el('summary', { class: 'label', style: 'cursor:pointer', text: 'Historial del caso (' + s.actividad.length + ')' }),
      el('ul', { class: 'timeline' }, s.actividad.map(function (a) {
        return el('li', {}, el('time', { text: fecha(a.fecha) }), el('b', { text: TIPOS[a.tipo] || a.tipo }), ' ', a.detalle ? '· ' + a.detalle : '', a.por ? ' · ' + a.por : '');
      })));

    var eliminar = yo.rol === 'admin' ? el('button', { class: 'btn btn--danger btn--sm', type: 'button', onclick: function () {
      if (!window.confirm('¿Eliminar definitivamente la solicitud ' + s.codigo + ' de ' + s.nombre + ' ' + s.apellido + ', con su conversación y su historial? No se puede deshacer.')) return;
      rpc('panel_eliminar_solicitud', { p_id: s.id }).then(function () { seleccion = null; toast('Solicitud eliminada.'); ir('solicitudes'); }).catch(falla);
    } }, ico('basura'), 'Eliminar solicitud') : null;

    vaciar(detalle).appendChild(el('section', { class: 'detail', 'aria-label': 'Solicitud ' + s.codigo },
      hero,
      el('div', { class: 'detail__body' },
        el('div', { class: 'detail__grid' },
          el('div', { class: 'kv' }, el('span', { text: 'Correo' }), copiable(s.email)),
          el('div', { class: 'kv' }, el('span', { text: 'Teléfono' }), copiable(s.telefono)),
          el('div', { class: 'kv' }, el('span', { text: 'Autorización de datos' }), fecha(s.autorizacion_at)),
          s.otras > 0 ? el('div', { class: 'kv' }, el('span', { text: 'Historial' }), el('a', { href: '#', text: s.otras + ' solicitud(es) más de este cliente', onclick: function (e) { e.preventDefault(); seleccion = null; ir('solicitudes', { q: s.email }); } })) : null,
          asignar ? el('div', {}, el('label', { class: 'label', for: 'd-asignado', text: 'Asignar (administración)' }), asignar) : null),
        contacto,
        el('h3', { class: 'detail__sec' }, ico('chat'), 'Conversación'), ia, hilo, actividad,
        eliminar ? el('div', { style: 'margin-top:18px' }, eliminar) : null),
      composer));
    var body = detalle.querySelector('.detail__body');
    if (!mismo) body.scrollTop = body.scrollHeight;
  }

  // ---------- Finanzas (solo admin) ----------
  var diasFin = 365;
  function verFinanzas() {
    return rpc('panel_finanzas', { p_dias: diasFin }).then(function (f) {
      var sel = el('select', { class: 'select', 'aria-label': 'Periodo', onchange: function () { diasFin = Number(this.value); ir('finanzas'); } },
        [[30, 'Últimos 30 días'], [90, 'Últimos 90 días'], [365, 'Último año'], [730, 'Últimos 2 años']].map(function (d) { return el('option', { value: d[0], selected: d[0] === diasFin, text: d[1] }); }));
      var csv = el('button', { class: 'btn btn--line btn--sm', type: 'button', disabled: !f.lista.length, onclick: function () { exportarCsv(f.lista); } }, ico('descargar'), 'Exportar ventas');
      var nuevaVenta = el('button', { class: 'btn btn--yellow btn--sm', type: 'button', onclick: function () { dialogoVenta(); } }, ico('mas'), 'Registrar venta');
      var nuevoGasto = el('button', { class: 'btn btn--sm', type: 'button', onclick: function () { dialogoGasto(); } }, ico('mas'), 'Añadir gasto');
      vaciar(main).appendChild(cabecera('Ventas, gastos y comisiones', 'Finanzas', [nuevaVenta, nuevoGasto, sel, csv]));
      var utilidad = (Number(f.comisiones) || 0) - (Number(f.gastos) || 0);
      main.appendChild(el('div', { class: 'stats' },
        stat(plata(f.comisiones, true), 'Comisiones de RG', 'stat--oro', 'dinero'),
        stat(plata(f.gastos, true), 'Gastos', '', 'doc'),
        stat(plata(utilidad, true), utilidad < 0 ? 'Pérdida (comisiones − gastos)' : 'Utilidad (comisiones − gastos)', utilidad < 0 ? 'stat--rojo' : 'stat--azul', 'tendencia'),
        stat(f.ventas, 'Pólizas vendidas', '', 'escudo')));
      var mini = function (n, t) { return el('div', { class: 'stat' }, el('b', { text: n == null ? '—' : String(n) }), el('span', { text: t })); };
      main.appendChild(el('div', { class: 'stats stats--mini' },
        mini(plata(f.ticket, true), 'Prima promedio'),
        mini(f.pct_comision == null ? null : String(f.pct_comision).replace('.', ',') + ' %', 'Comisión promedio'),
        mini(plata(f.primas, true), 'Primas vendidas'),
        mini(f.tasa_cierre == null ? null : String(f.tasa_cierre).replace('.', ',') + ' %', 'Tasa de cierre'),
        mini(f.cotizadas, 'Cotizaciones abiertas'),
        mini(f.perdidas, 'Cerradas sin venta')));
      if (!f.ventas) main.appendChild(el('div', { class: 'empty', style: 'margin-bottom:18px', text: 'Aún no hay ventas en este periodo. Aparecen cuando un asesor cierra un caso con venta o cuando registras una venta con «Registrar venta».' }));

      var tope = Math.max.apply(null, [1].concat(f.por_mes.map(function (m) { return Number(m.comisiones) || 0; })));
      var meses = el('div', { class: 'mbars', role: 'img', 'aria-label': 'Comisiones por mes' }, f.por_mes.map(function (m) {
        var b = el('i'); b.style.height = ((Number(m.comisiones) || 0) / tope * 100) + '%';
        var nombre = new Date(m.mes + '-15T12:00:00Z').toLocaleDateString('es-CO', { month: 'short', timeZone: 'America/Bogota' });
        return el('div', { title: m.mes + ': ' + plata(m.comisiones) + ' en ' + m.ventas + ' venta(s)' }, el('small', { text: m.comisiones > 0 ? plata(m.comisiones, true) : '' }), el('span', {}, b), el('em', { text: nombre }));
      }));
      var asesores = el('table', { class: 'table' }, el('thead', {}, el('tr', {}, ['Asesor', 'Ventas', 'Sin venta', 'Primas', 'Comisiones', 'Resolución'].map(function (t) { return el('th', { scope: 'col', text: t }); }))),
        el('tbody', {}, f.por_asesor.length ? f.por_asesor.map(function (a) {
          return el('tr', {}, el('td', { text: a.nombre || '—' }), el('td', { text: String(a.ventas) }), el('td', { text: String(a.perdidas) }), el('td', { text: plata(a.primas) }), el('td', {}, el('b', { text: plata(a.comisiones) })), el('td', { text: a.resolucion_horas == null ? '—' : horas(a.resolucion_horas) }));
        }) : el('tr', {}, el('td', { colspan: 6, class: 'muted', text: 'Sin cierres en el periodo.' }))));
      var ventas = el('table', { class: 'table' }, el('thead', {}, el('tr', {}, ['Fecha', 'Código', 'Cliente', 'Seguro', 'Aseguradora', 'Prima', 'Comisión', 'Asesor'].map(function (t) { return el('th', { scope: 'col', text: t }); }))),
        el('tbody', {}, f.lista.slice(0, 50).map(function (v) {
          return el('tr', {}, el('td', { text: fecha(v.fecha, true) }), el('td', {}, el('b', { text: v.codigo }), v.origen === 'manual' ? el('small', { class: 'muted', text: ' · panel' }) : null), el('td', { text: v.cliente }), el('td', { class: 'muted', text: (v.seguros || []).join(', ') }),
            el('td', { text: v.aseguradora || '—' }), el('td', { text: plata(v.prima) }), el('td', {}, el('b', { text: plata(v.comision) })), el('td', { class: 'muted', text: v.asesor || '—' }));
        })));
      main.appendChild(el('div', { class: 'grid2' },
        el('section', { class: 'card', style: 'grid-column:1/-1' }, el('h2', { text: 'Comisiones por mes (últimos 12 meses)' }), meses),
        el('section', { class: 'card' }, el('h2', { text: 'Comisiones por aseguradora' }), hbars(f.por_aseguradora, 'aseguradora', 'comisiones', plata)),
        el('section', { class: 'card' }, el('h2', { text: 'Ventas por tipo de seguro' }), hbars(f.por_seguro, 'seguro', 'n')),
        el('section', { class: 'card' }, el('h2', { text: 'Por qué se pierden casos' }), hbars(f.motivos, 'motivo', 'n')),
        el('section', { class: 'card' }, el('h2', { text: 'Resultado por asesor' }), el('div', { class: 'table-wrap' }, asesores)),
        f.lista.length ? el('section', { class: 'card', style: 'grid-column:1/-1' }, el('h2', { text: 'Últimas ventas' }), el('div', { class: 'table-wrap' }, ventas)) : null,
        el('section', { class: 'card', style: 'grid-column:1/-1' },
          el('div', { class: 'card__head' }, el('h2', { text: 'Gastos del periodo' }), el('button', { class: 'btn btn--line btn--sm', type: 'button', onclick: function () { dialogoGasto(); } }, ico('mas'), 'Añadir gasto')),
          f.gastos_lista.length ? el('div', { class: 'grid2' },
            el('div', {}, hbars(f.gastos_por_categoria, 'categoria', 'valor', plata)),
            el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
              el('thead', {}, el('tr', {}, ['Fecha', 'Concepto', 'Categoría', 'Valor', ''].map(function (t) { return el('th', { scope: 'col', text: t }); }))),
              el('tbody', {}, f.gastos_lista.map(function (g) {
                return el('tr', {}, el('td', { text: fecha(g.fecha + 'T12:00:00-05:00', true) }), el('td', { text: g.concepto }), el('td', { class: 'muted', text: g.categoria }),
                  el('td', {}, el('b', { text: plata(g.valor) })),
                  el('td', {}, el('button', { class: 'icon-btn icon-btn--danger', type: 'button', title: 'Eliminar gasto', 'aria-label': 'Eliminar gasto ' + g.concepto, onclick: function () {
                    if (!window.confirm('¿Eliminar el gasto «' + g.concepto + '» de ' + plata(g.valor) + '?')) return;
                    rpc('panel_gasto_eliminar', { p_id: g.id }).then(function () { toast('Gasto eliminado.'); ir('finanzas'); }).catch(falla);
                  } }, ico('basura'))));
              })))))
            : el('div', { class: 'empty', text: 'Sin gastos registrados en este periodo. Usa «Añadir gasto» para llevar arriendo, nómina, publicidad y demás.' }))));
    });
  }

  // ---------- Registrar venta y gasto (ventanas) ----------
  function ventana(titulo, eyebrow, campos, textoBoton, enviarFn, claseBoton) {
    var err = el('p', { class: 'alert alert--error', role: 'alert', hidden: true });
    var dlg = el('dialog', { class: 'modal', 'aria-labelledby': 'v-titulo' });
    var enviar = el('button', { class: 'btn ' + (claseBoton || ''), type: 'submit', text: textoBoton });
    dlg.appendChild(el('form', { class: 'modal__form', onsubmit: function (e) {
      e.preventDefault(); err.hidden = true; enviar.disabled = true;
      enviarFn().then(function () { dlg.close(); }).catch(function (x) { err.textContent = mensajeError(x); err.hidden = false; enviar.disabled = false; });
    } },
      el('p', { class: 'eyebrow', text: eyebrow }),
      el('h2', { class: 'h1', id: 'v-titulo', style: 'font-size:1.3rem', text: titulo }),
      el('div', { class: 'modal__campos' }, campos), err,
      el('div', { class: 'modal__acciones' }, el('button', { class: 'btn btn--line', type: 'button', text: 'Cancelar', onclick: function () { dlg.close(); } }), enviar)));
    dlg.addEventListener('close', function () { dlg.remove(); });
    document.body.appendChild(dlg);
    dlg.showModal();
    var primero = dlg.querySelector('input, select'); if (primero) primero.focus();
  }
  function campo(id, etiqueta, control) { control.id = id; return el('div', {}, el('label', { class: 'label', for: id, text: etiqueta }), control); }
  function hoy() { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }); }

  function dialogoVenta() {
    var nombre = el('input', { class: 'input', maxlength: 100, required: true, autocomplete: 'off' });
    var apellido = el('input', { class: 'input', maxlength: 100, autocomplete: 'off' });
    var tel = el('input', { class: 'input', type: 'tel', maxlength: 20, inputmode: 'tel', autocomplete: 'off' });
    var mail = el('input', { class: 'input', type: 'email', maxlength: 150, autocomplete: 'off', placeholder: 'Opcional' });
    var seguro = el('select', { class: 'select', required: true }, [el('option', { value: '', text: 'Elige el seguro' })].concat(SEGUROS.map(function (x) { return el('option', { value: x, text: x }); })));
    var aseg = el('input', { class: 'input', maxlength: 80, required: true, autocomplete: 'off', placeholder: 'Compañía que emite la póliza' });
    var prima = el('input', { class: 'input', type: 'number', min: 1, step: 1, required: true, inputmode: 'numeric' });
    var comision = el('input', { class: 'input', id: 'v-com', type: 'number', min: 0, step: 1, required: true, inputmode: 'numeric' });
    var pct = el('small', { class: 'muted' });
    var calc = function () { var p = Number(prima.value), c = Number(comision.value); pct.textContent = p > 0 && c >= 0 ? (c / p * 100).toFixed(1).replace('.', ',') + ' % de la prima' : ''; };
    prima.addEventListener('input', calc); comision.addEventListener('input', calc);
    var dia = el('input', { class: 'input', type: 'date', required: true, value: hoy(), max: hoy() });
    var asesor = yo.rol === 'admin' ? el('select', { class: 'select' }, equipo.filter(function (p) { return p.rol === 'admin' || p.rol === 'asesor'; })
      .map(function (p) { return el('option', { value: p.id, selected: p.id === yo.id, text: (p.nombre || p.email) + (p.id === yo.id ? ' (yo)' : '') }); })) : null;
    ventana('Registrar venta', 'Venta fuera de la web: oficina, referido o renovación', [
      campo('v-nombre', 'Nombre del cliente', nombre), campo('v-apellido', 'Apellido', apellido),
      campo('v-tel', 'Teléfono', tel), campo('v-mail', 'Correo', mail),
      campo('v-seguro', 'Seguro', seguro), campo('v-aseg', 'Aseguradora', aseg),
      campo('v-prima', 'Prima anual (COP)', prima), el('div', {}, el('label', { class: 'label', for: 'v-com', text: 'Comisión de RG (COP)' }), comision, pct),
      campo('v-fecha', 'Fecha de la venta', dia), asesor ? campo('v-asesor', 'Asesor que vendió', asesor) : null
    ], 'Registrar venta', function () {
      return rpc('panel_venta_manual', { p_nombre: nombre.value, p_apellido: apellido.value, p_telefono: tel.value, p_email: mail.value, p_seguro: seguro.value,
        p_aseguradora: aseg.value, p_prima: Number(prima.value), p_comision: Number(comision.value), p_fecha: dia.value || null, p_asesor: asesor ? asesor.value : null })
        .then(function (r) { toast('¡Venta registrada! ' + r.codigo); if (vista === 'finanzas' || vista === 'resumen' || vista === 'actividad') ir(vista); });
    }, 'btn--yellow');
  }

  function dialogoGasto() {
    var concepto = el('input', { class: 'input', maxlength: 160, required: true, autocomplete: 'off', placeholder: 'Ej.: arriendo de diciembre' });
    var cat = el('select', { class: 'select' }, CATEGORIAS.map(function (c) { return el('option', { value: c, text: c }); }));
    var valor = el('input', { class: 'input', type: 'number', min: 1, step: 1, required: true, inputmode: 'numeric' });
    var dia = el('input', { class: 'input', type: 'date', required: true, value: hoy() });
    ventana('Añadir gasto', 'Gastos de la agencia', [
      campo('g-concepto', 'Concepto', concepto), campo('g-cat', 'Categoría', cat), campo('g-valor', 'Valor (COP)', valor), campo('g-fecha', 'Fecha', dia)
    ], 'Guardar gasto', function () {
      return rpc('panel_gasto_crear', { p_concepto: concepto.value, p_valor: Number(valor.value), p_categoria: cat.value, p_fecha: dia.value || null })
        .then(function () { toast('Gasto guardado.'); if (vista === 'finanzas') ir('finanzas'); });
    });
  }

  // ---------- Notificaciones ----------
  var TIPO_NOTIF = { nueva: 'solicitudes', mensaje: 'chat', venta: 'dinero', asignacion: 'usuario', cotizar: 'check', humano: 'alerta' };
  function cargarNotifs() {
    return rpc('panel_notificaciones').then(function (n) { notifs = n; pintarCampana(); }).catch(function () {});
  }
  function pintarCampana() {
    if (!campana) return;
    var c = campana.lastChild;
    c.textContent = notifs.sin_leer > 9 ? '9+' : String(notifs.sin_leer);
    c.hidden = !notifs.sin_leer;
    campana.setAttribute('aria-label', 'Notificaciones' + (notifs.sin_leer ? ': ' + notifs.sin_leer + ' sin leer' : ''));
  }
  function abrirNotifs() {
    var previo = document.querySelector('.notif');
    if (previo) { previo.cerrar(); return; }
    var lista = el('div', { class: 'notif', role: 'dialog', 'aria-label': 'Notificaciones' });
    var cerrar = function () { lista.remove(); campana.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', fuera, true); document.removeEventListener('keydown', esc); };
    var fuera = function (e) { if (!lista.contains(e.target) && !campana.contains(e.target)) cerrar(); };
    var esc = function (e) { if (e.key === 'Escape') { cerrar(); campana.focus(); } };
    lista.cerrar = cerrar;
    var pintar = function () {
      vaciar(lista).appendChild(el('div', { class: 'notif__head' }, el('b', { text: 'Notificaciones' }),
        notifs.sin_leer ? el('button', { class: 'link-btn', type: 'button', text: 'Marcar todas como leídas', onclick: function () {
          rpc('panel_notificaciones_leer', {}).then(cargarNotifs).then(pintar).catch(falla);
        } }) : null));
      if (!notifs.items.length) { lista.appendChild(el('p', { class: 'notif__vacio', text: 'No tienes notificaciones. Aquí te avisamos de solicitudes nuevas, mensajes de clientes, casos asignados y ventas.' })); return; }
      lista.appendChild(el('ul', {}, notifs.items.map(function (n) {
        return el('li', {}, el('button', { class: 'notif__item' + (n.leida ? '' : ' is-new'), type: 'button', onclick: function () {
          cerrar();
          (n.leida ? Promise.resolve() : rpc('panel_notificaciones_leer', { p_id: n.id }).then(cargarNotifs)).catch(function () {});
          if (n.solicitud_id) ir('solicitudes').then(function () { abrirDetalle(n.solicitud_id); });
        } }, el('span', { class: 'notif__ico notif__ico--' + n.tipo }, ico(TIPO_NOTIF[n.tipo] || 'campana')),
          el('span', {}, el('b', { text: n.titulo }), n.texto ? el('small', { text: n.texto }) : null, el('time', { text: hace(n.fecha) }))));
      })));
    };
    pintar();
    campana.parentNode.appendChild(lista);
    campana.setAttribute('aria-expanded', 'true');
    setTimeout(function () { document.addEventListener('click', fuera, true); document.addEventListener('keydown', esc); }, 0);
    cargarNotifs().then(function () { if (lista.isConnected) pintar(); });
  }
  function exportarCsv(lista) {
    descargarCsv('ventas-rg', [['Fecha', 'Código', 'Cliente', 'Seguros', 'Aseguradora', 'Prima', 'Comisión', 'Asesor']].concat(lista.map(function (v) {
      return [String(v.fecha).slice(0, 10), v.codigo, v.cliente, (v.seguros || []).join(', '), v.aseguradora, v.prima, v.comision, v.asesor];
    })));
  }
  // CSV con ";" y BOM para que Excel en español lo abra con tildes y columnas correctas
  function descargarCsv(nombre, filas) {
    var c = function (x) { x = x == null ? '' : String(x); if (/^[=+\-@]/.test(x)) x = "'" + x; return /[;"\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    var blob = new Blob(['﻿' + filas.map(function (f) { return f.map(c).join(';'); }).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = el('a', { href: URL.createObjectURL(blob), download: nombre + '-' + new Date().toISOString().slice(0, 10) + '.csv' });
    document.body.appendChild(a); a.click(); a.remove();
  }

  // ---------- Supervisar al equipo (solo admin) ----------
  var diasSup = 30;
  function verSupervisar() {
    return Promise.all([
      rpc('panel_resumen', { p_dias: diasSup }), rpc('panel_finanzas', { p_dias: diasSup }),
      rpc('panel_solicitudes', { p_estado: 'abiertas', p_limite: 300 }), rpc('panel_equipo')
    ]).then(function (r) {
      var res = r[0], fin = r[1], abiertas = r[2].items;
      var miembros = r[3].filter(function (m) { return m.rol === 'admin' || m.rol === 'asesor'; });
      // shortcut: resumen y finanzas agrupan por nombre (no traen id); dos asesores con el mismo nombre se mezclarían.
      var porNombre = function (lista) { var o = {}; lista.forEach(function (x) { o[x.nombre || ''] = x; }); return o; };
      var rs = porNombre(res.por_asesor), fs = porNombre(fin.por_asesor);
      var cola = abiertas.filter(function (s) { return !s.asignado_a; }).length;
      var sel = el('select', { class: 'select', 'aria-label': 'Periodo', onchange: function () { diasSup = Number(this.value); ir('supervisar'); } },
        [7, 30, 90, 365].map(function (d) { return el('option', { value: d, selected: d === diasSup, text: 'Últimos ' + d + ' días' }); }));
      vaciar(main).appendChild(cabecera('Tu equipo en tiempo real', 'Supervisar', sel));
      var datos = miembros.map(function (m) {
        var casos = abiertas.filter(function (s) { return s.asignado_a === m.id; });
        var activo = casos.filter(function (s) { return s.estado !== 'cotizada'; })[0];
        return { m: m, casos: casos, activo: activo, a: rs[m.nombre || ''] || {}, f: fs[m.nombre || ''] || {} };
      });
      var conCaso = datos.filter(function (d) { return d.activo; }).length;
      var kpi = function (n, t, icono, alerta) { return el('div', { class: 'kpi' + (alerta ? ' kpi--alerta' : '') }, ico(icono), el('div', {}, el('b', { text: String(n) }), el('span', { text: t }))); };
      main.appendChild(el('div', { class: 'kpis' },
        kpi(miembros.length, 'Personas en el equipo', 'supervisar'),
        kpi(conCaso, 'Trabajando un caso', 'rayo'),
        kpi(miembros.length - conCaso, 'Libres', 'check'),
        kpi(cola, 'En la bandeja sin reclamar', 'solicitudes', cola > 0)));
      var grid = el('div', { class: 'sup' });
      datos.sort(function (x, y) { return (y.a.asignadas || 0) - (x.a.asignadas || 0); }).forEach(function (d) {
        var nombre = d.m.nombre || d.m.email;
        var largo = d.activo && d.activo.reclamada_at && (Date.now() - new Date(d.activo.reclamada_at)) > 864e5;
        var estado = d.activo
          ? el('p', { class: 'sup__estado' + (largo ? ' is-alerta' : ' is-ocupado') }, (largo ? 'Más de un día con ' : 'Trabajando en ') + d.activo.codigo + ' · ' + hace(d.activo.reclamada_at || d.activo.ultimo_mensaje_at))
          : el('p', { class: 'sup__estado' }, 'Libre para reclamar');
        var num = function (n, t) { return el('div', {}, el('b', { text: n == null ? '—' : String(n) }), el('span', { text: t })); };
        grid.appendChild(el('article', { class: 'sup__card' },
          el('div', { class: 'sup__top' },
            el('span', { class: 'adm__avatar', 'aria-hidden': 'true', text: nombre.charAt(0).toUpperCase() }),
            el('div', {}, el('b', { text: nombre }), el('small', { class: 'muted', text: d.m.rol === 'admin' ? 'Administración' : 'Asesor' }))),
          estado,
          el('div', { class: 'sup__nums' },
            num(d.a.asignadas, 'Reclamadas'), num(d.casos.length, 'Abiertas ahora'),
            num(d.f.ventas, 'Ventas'), num(d.f.perdidas, 'Sin venta'),
            num(plata(d.f.comisiones, true), 'Comisiones'), num(d.a.respuesta_horas == null ? null : d.a.respuesta_horas + ' h', '1.ª respuesta'),
            num(horas(d.f.resolucion_horas), 'Resolución')),
          d.casos.length ? el('div', { class: 'chips' }, d.casos.map(function (s) {
            return el('button', { class: 'chip chip--btn', type: 'button', title: s.nombre + ' ' + s.apellido + ' · ' + ESTADOS[s.estado], text: s.codigo + ' · ' + ESTADOS[s.estado],
              onclick: function () { modo = 'bandeja'; seleccion = s.id; ir('solicitudes'); } });
          })) : null));
      });
      main.appendChild(miembros.length ? grid : el('div', { class: 'empty', text: 'Aún no hay asesores. Créalos en Equipo.' }));
    });
  }

  // ---------- Clientes ----------
  function verClientes() {
    var q = el('input', { class: 'input', type: 'search', placeholder: 'Buscar cliente', 'aria-label': 'Buscar cliente' });
    var cont = el('div');
    var ultimos = [];
    var exportar = el('button', { class: 'btn btn--line btn--sm', type: 'button', disabled: true, onclick: function () {
      descargarCsv('clientes-rg', [['Cliente', 'Correo', 'Teléfono', 'Solicitudes', 'Ganadas', 'Última solicitud', 'Último estado']].concat(ultimos.map(function (x) {
        return [x.nombre, x.email, x.telefono, x.solicitudes, x.ganadas, String(x.ultima || '').slice(0, 10), ESTADOS[x.ultimo_estado] || x.ultimo_estado];
      })));
    } }, ico('descargar'), 'Exportar');
    var cargar = function () {
      return rpc('panel_clientes', { p_busqueda: q.value.trim() || null }).then(function (c) {
        ultimos = c; exportar.disabled = !c.length;
        vaciar(cont);
        if (!c.length) { cont.appendChild(el('div', { class: 'empty', text: q.value.trim() ? 'Ningún cliente coincide con la búsqueda.' : 'Sin clientes todavía.' })); return; }
        var abrir = function (x) { seleccion = null; ir('solicitudes', { q: x.email }); };
        cont.appendChild(el('p', { class: 'muted', style: 'margin:0 0 8px;font-size:.82rem', text: c.length + (c.length === 1 ? ' cliente' : ' clientes') }));
        cont.appendChild(el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
          el('thead', {}, el('tr', {}, ['Cliente', 'Contacto', 'Solicitudes', 'Ganadas', 'Última', 'Estado', ''].map(function (t) { return el('th', { scope: 'col', text: t }); }))),
          el('tbody', {}, c.map(function (x) {
            var para = function (e) { e.stopPropagation(); };
            return el('tr', { class: 'click', tabindex: 0, onclick: function () { abrir(x); }, onkeydown: function (e) { if (e.key === 'Enter' && e.target === this) abrir(x); } },
              el('td', {}, el('b', { text: x.nombre })), el('td', {}, el('div', { text: x.email }), el('small', { class: 'muted', text: x.telefono })),
              el('td', { text: String(x.solicitudes) }), el('td', { text: String(x.ganadas) }), el('td', { class: 'muted', text: fecha(x.ultima, true) }), el('td', {}, pill(x.ultimo_estado)),
              el('td', { style: 'white-space:nowrap;text-align:right' },
                x.telefono ? el('a', { class: 'icon-btn icon-btn--wa', href: 'https://wa.me/' + telefonoWa(x.telefono), target: '_blank', rel: 'noopener', title: 'WhatsApp', 'aria-label': 'WhatsApp a ' + x.nombre, onclick: para }, ico('chat')) : null, ' ',
                el('a', { class: 'icon-btn', href: 'mailto:' + x.email, title: 'Correo', 'aria-label': 'Correo a ' + x.nombre, onclick: para }, ico('correo'))));
          })))));
      });
    };
    var t;
    q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { cargar().catch(falla); }, 300); });
    vaciar(main).appendChild(cabecera('Cartera', 'Clientes', exportar));
    main.appendChild(el('div', { class: 'toolbar' }, q));
    main.appendChild(cont);
    return cargar();
  }

  // ---------- Actividad ----------
  function verActividad() {
    return rpc('panel_actividad', { p_limite: 150 }).then(function (a) {
      var borrarTodo = yo.rol === 'admin' && a.length ? el('button', { class: 'btn btn--danger btn--sm', type: 'button', onclick: function () {
        if (!window.confirm('¿Borrar todo el registro de actividad? No se puede deshacer. Las solicitudes, clientes y ventas no se tocan.')) return;
        rpc('panel_actividad_eliminar', { p_todo: true }).then(function (r) { toast('Registro borrado (' + r.borradas + ').'); ir('actividad'); }).catch(falla);
      } }, ico('basura'), 'Borrar todo') : null;
      vaciar(main).appendChild(cabecera('Registro', 'Actividad', borrarTodo));
      if (!a.length) { main.appendChild(el('div', { class: 'empty', text: 'Sin actividad todavía.' })); return; }
      main.appendChild(el('div', { class: 'card' }, el('ul', { class: 'timeline' }, a.map(function (x) {
        return el('li', {}, el('time', { text: fecha(x.fecha) }), el('b', { text: TIPOS[x.tipo] || x.tipo }),
          x.codigo ? el('span', {}, ' · ', el('a', { href: '#', text: x.codigo + ' ' + (x.cliente || ''), onclick: function (e) { e.preventDefault(); ir('solicitudes').then(function () { abrirDetalle(x.solicitud_id); }); } })) : null,
          x.detalle ? ' · ' + x.detalle : '', x.por ? ' · ' + x.por : '',
          yo.rol === 'admin' ? el('button', { class: 'icon-btn icon-btn--danger timeline__borrar', type: 'button', title: 'Borrar esta entrada', 'aria-label': 'Borrar esta entrada', onclick: function () {
            var li = this.closest('li');
            rpc('panel_actividad_eliminar', { p_id: x.id }).then(function () { li.remove(); toast('Entrada borrada.'); }).catch(falla);
          } }, ico('basura')) : null);
      }))));
    });
  }

  // ---------- Equipo (solo admin) ----------
  var MOTIVOS_USUARIO = { ya_existe: 'Ese correo ya tiene una cuenta. Si es de un cliente, usa otro correo para el equipo.', datos: 'Revisa el nombre y el correo.', no_autorizado: 'Solo la administración puede crear usuarios.' };
  // Pide a la Edge Function el código de activación; la contraseña la elige cada persona
  function pedirEnlace(cuerpo) {
    return sb.functions.invoke('crear-usuario', { body: cuerpo }).then(function (r) {
      var d = r.data || {};
      if (!d.ok) throw new Error(MOTIVOS_USUARIO[d.motivo] || 'No se pudo generar el acceso. Inténtalo de nuevo');
      return { email: d.email, url: new URL('../cuenta/', location.href).href + '#activar=' + d.tipo + ':' + d.codigo };
    });
  }
  function cajaEnlace(enlace) {
    var campo = el('input', { class: 'input', readonly: true, value: enlace.url, 'aria-label': 'Enlace de activación' });
    return el('section', { class: 'card', style: 'margin-bottom:16px' },
      el('h2', { text: 'Enlace para ' + enlace.email }),
      el('p', { class: 'muted', text: 'Envíaselo solo a esa persona: con él elige su contraseña y entra al panel. Sirve una vez y vence en 24 horas. No lo abras en este navegador.' }),
      campo,
      el('div', { class: 'detail__actions' },
        el('button', { class: 'btn btn--sm', type: 'button', text: 'Copiar enlace', onclick: function () {
          campo.select();
          navigator.clipboard.writeText(enlace.url).then(function () { toast('Enlace copiado.'); }, function () { toast('Selecciona el enlace y cópialo.'); });
        } }),
        el('a', { class: 'btn btn--sm btn--line', href: 'https://wa.me/?text=' + encodeURIComponent('Hola, este es tu acceso al panel de RG Asesorías y Seguros. Ábrelo para crear tu contraseña: ' + enlace.url), target: '_blank', rel: 'noopener', text: 'Enviar por WhatsApp' })));
  }

  function verEquipo(enlace) {
    return rpc('panel_equipo').then(function (lista) {
      equipo = lista;
      vaciar(main).appendChild(cabecera('Accesos', 'Equipo'));
      if (enlace) main.appendChild(cajaEnlace(enlace));
      var nuevoNombre = el('input', { class: 'input', id: 'u-nombre', required: true, maxlength: 120, autocomplete: 'off' });
      var nuevoCorreo = el('input', { class: 'input', id: 'u-correo', type: 'email', required: true, autocomplete: 'off' });
      var nuevoRol = el('select', { class: 'select', id: 'u-rol' }, [['asesor', 'Asesor: solicitudes y clientes'], ['admin', 'Administración: todo, con estadísticas']].map(function (o) { return el('option', { value: o[0], text: o[1] }); }));
      var crear = el('button', { class: 'btn btn--sm', type: 'submit', text: 'Crear usuario' });
      main.appendChild(el('section', { class: 'card', style: 'margin-bottom:16px' }, el('h2', { text: 'Crear usuario' }),
        el('form', { class: 'caso__form', onsubmit: function (e) {
          e.preventDefault(); crear.disabled = true;
          pedirEnlace({ nombre: nuevoNombre.value, email: nuevoCorreo.value, rol: nuevoRol.value })
            .then(function (x) { toast('Usuario creado.'); return verEquipo(x); }).catch(falla).then(function () { crear.disabled = false; });
        } },
          el('label', { class: 'label', for: 'u-nombre', text: 'Nombre' }), nuevoNombre,
          el('label', { class: 'label', for: 'u-correo', text: 'Correo' }), nuevoCorreo,
          el('label', { class: 'label', for: 'u-rol', text: 'Rol' }), nuevoRol,
          el('div', {}, crear))));
      main.appendChild(el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
        el('thead', {}, el('tr', {}, ['Nombre', 'Correo', 'Rol', ''].map(function (t) { return el('th', { scope: 'col', text: t }); }))),
        el('tbody', {}, lista.map(function (p) {
          var nombre = el('input', { class: 'input', value: p.nombre, 'aria-label': 'Nombre de ' + p.email, maxlength: 120 });
          var rol = el('select', { class: 'select', 'aria-label': 'Rol de ' + p.email, disabled: p.id === yo.id },
            [['asesor', 'Asesor'], ['admin', 'Administración'], ['ninguno', 'Sin acceso']].map(function (o) { return el('option', { value: o[0], selected: o[0] === p.rol, text: o[1] }); }));
          return el('tr', {}, el('td', {}, nombre), el('td', { text: p.email }), el('td', {}, rol),
            el('td', {}, el('button', { class: 'btn btn--sm', type: 'button', text: 'Guardar', onclick: function () {
              rpc('panel_cambiar_rol', { p_usuario: p.id, p_rol: rol.value, p_nombre: nombre.value }).then(function () { toast('Cambios guardados.'); verEquipo(); }).catch(falla);
            } }), ' ', p.id === yo.id ? null : el('button', { class: 'btn btn--sm btn--line', type: 'button', text: 'Enlace de acceso', title: 'Para quien no activó a tiempo u olvidó su contraseña', onclick: function () {
              pedirEnlace({ usuario_id: p.id }).then(function (x) { return verEquipo(x); }).catch(falla);
            } })));
        })))));
    });
  }

  // ---------- Tiempo real y respaldo por consulta periódica ----------
  var refrescoTimer;
  function refrescar() {
    clearTimeout(refrescoTimer);
    refrescoTimer = setTimeout(function () {
      if (document.querySelector('dialog[open]')) return; // no interrumpir un cierre a medio escribir
      if (!(vista === 'solicitudes' && modo === 'bandeja' && !seleccion)) contarCola();
      if (vista === 'solicitudes') {
        if (seleccion) abrirDetalle(seleccion);
        if (modo === 'bandeja' && !seleccion) pintarBandeja().catch(falla); else cargarLista().catch(falla);
      } else if (vista === 'resumen' || vista === 'actividad' || vista === 'finanzas' || vista === 'supervisar') ir(vista);
    }, 400);
  }
  function escucharCambios() {
    canal = sb.channel('panel-rg')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'solicitudes' }, refrescar)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensajes' }, refrescar)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notificaciones', filter: 'para=eq.' + yo.id }, function (p) {
        if (p.new) avisar(p.new.titulo + (p.new.texto ? ' — ' + p.new.texto : ''));
        cargarNotifs();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'solicitudes' }, refrescar)
      .subscribe(function (estado) {
        var on = estado === 'SUBSCRIBED';
        live.classList.toggle('on', on);
        live.lastChild.textContent = on ? 'En vivo' : 'Actualización cada minuto';
      });
    setInterval(function () { if (!document.hidden && !live.classList.contains('on')) { refrescar(); cargarNotifs(); } }, 60000);
  }

  // ---------- Arranque ----------
  sb.auth.onAuthStateChange(function (evento) { if (evento === 'SIGNED_OUT') pantallaLogin(); });
  sb.auth.getSession().then(function (r) { if (r.data && r.data.session) iniciar(); else pantallaLogin(); }).catch(function () { pantallaLogin(); });
})();
